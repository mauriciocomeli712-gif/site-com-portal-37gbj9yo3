import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import pb from '@/lib/pocketbase/client'
import {
  carregarTudo,
  carregarProdutosEGrupos,
  carregarColecaoSecundaria,
  mapearConfiguracoes,
  type ColecaoSecundaria,
  type SolarData,
} from '@/lib/pb-data'
import { lerCacheBanco, salvarCacheBanco } from '@/store/cache-banco'
import { agendarEscritaCache } from '@/store/cache-escrita'
import { chaveCodigo, ehViolacaoCodigoUnico, produtosPorCodigo } from '@/lib/duplicidade'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { garantirAuthPb } from '@/lib/pocketbase/auth'
import { moeda } from '@/lib/format'
import {
  montarMensagemAprovacao,
  type AlteracaoDocumento,
  type AlteracaoItem,
} from '@/lib/aprovacao'
import type {
  AlteracaoGestor,
  Aviso,
  Cliente,
  CondicaoPagamento,
  Documento,
  ItemDocumento,
  Lead,
  Notificacao,
  Perfil,
  PoliticaComissao,
  ProdutoVendedor,
  Sessao,
  SolarDatabase,
  StatusDocumento,
  TabelaPreco,
  TipoDocumento,
  Vendedor,
  Configuracoes,
} from '@/types'

/**
 * Store central do Portal Solar: carrega a base do PocketBase, mantém a
 * sessão (admin/vendedor com expiração de 8h) e sincroniza toda mutação do
 * "rascunho" de volta para o banco (criação, atualização E exclusão de
 * registros — o rascunho é a fonte da verdade entre carregamentos).
 */

/**
 * Sessão do portal derivada do authStore do PocketBase (login real em users
 * com role/vendedorId — migration 0017/0020): nada de credenciais ou sessão
 * em localStorage; o próprio authStore persiste o token (localStorage padrão)
 * e o F5 mantém a sessão enquanto o token for válido.
 */
const chaveSessao = (): Sessao | null => {
  const record = pb.authStore.record
  if (!record) return null
  const role = String((record as unknown as Record<string, unknown>).role ?? '')
  if (role !== 'admin' && role !== 'vendedor') return null
  const email = String((record as unknown as Record<string, unknown>).email ?? '')
  return {
    perfil: role as Perfil,
    usuarioId:
      role === 'admin'
        ? 'admin'
        : String((record as unknown as Record<string, unknown>).vendedorId ?? ''),
    nome: String((record as unknown as Record<string, unknown>).name ?? email),
  }
}

/**
 * Campos-lista do banco que o render consulta direto (.filter/.map/.length).
 */
const CAMPOS_LISTA: (keyof SolarDatabase)[] = [
  'produtos',
  'clientes',
  'vendedores',
  'politicas',
  'gruposFilhos',
  'tabelas',
  'condicoes',
  'documentos',
  'leads',
  'notificacoes',
  'avisos',
]

/**
 * Garante a FORMA do banco para o RENDER: coleção ausente (cache antigo ou
 * envenenado por um build intermediário, aplicação parcial de fetch) vira
 * lista vazia — a tela mostra vazio, nunca crasha em .filter de undefined
 * (telas do painel em branco, v0.0.101).
 */
const normalizarBanco = (origem: SolarDatabase): SolarDatabase => {
  const seguro = { ...origem } as unknown as Record<string, unknown>
  if (!seguro.configuracoes) seguro.configuracoes = bancoVazio().configuracoes
  if (!seguro.sequencias) seguro.sequencias = { orcamento: 0, pedido: 0, bonificacao: 0 }
  for (const campo of CAMPOS_LISTA) {
    if (!Array.isArray(seguro[campo])) seguro[campo] = []
  }
  return seguro as unknown as SolarDatabase
}

/** Coleções sincronizadas pelo atualizarBanco, na ordem de escrita. */
const COLECOES = [
  { colecao: 'produtos', campo: 'produtos' },
  { colecao: 'clientes', campo: 'clientes' },
  { colecao: 'vendedores', campo: 'vendedores' },
  { colecao: 'politicasComissao', campo: 'politicas' },
  { colecao: 'gruposFilhos', campo: 'gruposFilhos' },
  { colecao: 'condicoesPagamento', campo: 'condicoes' },
  { colecao: 'tabelasPreco', campo: 'tabelas' },
  { colecao: 'documentos', campo: 'documentos' },
  { colecao: 'leads', campo: 'leads' },
  { colecao: 'notificacoes', campo: 'notificacoes' },
  { colecao: 'avisos', campo: 'avisos' },
] as const

type NomeColecao = (typeof COLECOES)[number]['colecao']
type NomeCampo = (typeof COLECOES)[number]['campo']

const jsonTexto = (valor: unknown): string | null =>
  valor == null ? null : typeof valor === 'string' ? valor : JSON.stringify(valor)

type Registro = Record<string, unknown>

/** Converte um item do rascunho no payload da coleção PocketBase. */
const payloadDe = (colecao: NomeColecao, item: Registro): Registro => {
  const copia: Registro = { ...item }
  // o id local do rascunho (ex. "local-...", "v-...") NUNCA vai no payload: o
  // PocketBase só aceita id de exatamente 15 caracteres no create e devolve
  // 400 "Failed to create record." com qualquer outro formato. O id real é
  // adotado no rascunho depois, a partir da resposta do create (sincronizar).
  delete copia.id
  // `usuario` é obrigatório na coleção vendedores — o create/update precisa
  // levar o login do vendedor (o login da store casa com ele).
  // Campos file nativos: não são gravados pelo payload de texto (a logo vai
  // pelo salvarLogo e a imagem do grupo pelo salvarImagemGrupo). Sem isso o
  // create devolve 400 "Failed to create record." e a gravação inteira falha.
  if (colecao === 'gruposFilhos') delete copia.imagem
  if (colecao === 'documentos') {
    copia.itens = jsonTexto(item.itens) ?? '[]'
    copia.comissaoSnapshot = jsonTexto(item.comissaoSnapshot)
    copia.alteracoesGestor = jsonTexto(item.alteracoesGestor)
    copia.acrescimoFinanceiro = jsonTexto(item.acrescimoFinanceiro)
  }
  if (colecao === 'tabelasPreco') {
    copia.faixas = jsonTexto(item.faixas) ?? '[]'
    copia.margensGrupo = jsonTexto(item.margensGrupo) ?? '{}'
  }
  if (colecao === 'politicasComissao') copia.percTabelas = jsonTexto(item.percTabelas) ?? '{}'
  // campos derivados (URLs resolvidas) não existem nas coleções
  delete copia.imagemUrl
  delete copia.imagemThumbUrl
  delete copia.logo
  delete copia.logoArquivo
  // imagemArquivo é campo FILE nativo de produtos: nunca no payload de texto
  // (a gravação do arquivo vai pelo salvarImagemProduto, mesmo padrão da logo)
  if (colecao === 'produtos') delete copia.imagemArquivo
  return copia
}

/**
 * Payload da coleção configuracoesSite a partir das Configuracoes do rascunho.
 * `logo` (URL derivada) e `logoArquivo` (campo file, tratado só pelo salvarLogo)
 * nunca vão no payload de texto.
 */
const payloadConfiguracoes = (config: Configuracoes): Registro => {
  const { logo: _logo, logoArquivo: _logoArquivo, ...campos } = config
  return { ...campos }
}

/** Produtos ativos com preço por tabela (regra compartilhada vendedor/admin). */
export const produtosComPrecos = (banco: SolarDatabase): ProdutoVendedor[] =>
  banco.produtos
    .filter((produto) => produto.ativo)
    .map((produto) => {
      const { custo: _custo, precoOferta: _precoOferta, ...resto } = produto
      const precos: Record<string, number> = {}
      for (const tabela of banco.tabelas) {
        if (!tabela.ativo) continue
        const margem =
          tabela.margensGrupo?.[produto.grupoFilho] ||
          tabela.margensGrupo?.[produto.grupoPai] ||
          tabela.margem
        precos[tabela.id] = Math.round(produto.custo * (1 + margem / 100) * 100) / 100
      }
      return { ...resto, precos }
    })

const bancoVazio = (): SolarDatabase => ({
  schemaVersion: 3,
  atualizadoEm: new Date().toISOString(),
  produtos: [],
  clientes: [],
  vendedores: [],
  politicas: [],
  gruposFilhos: [],
  tabelas: [],
  condicoes: [],
  documentos: [],
  leads: [],
  notificacoes: [],
  avisos: [],
  configuracoes: {
    nomeFantasia: 'Solar Atacado da Construção',
    razaoSocial: '',
    cnpj: '',
    corPrimaria: '#0F2A47',
    corAcento: '#EA580C',
    telefones: '',
    whatsapp: '',
    emailGestor: '',
    endereco: '',
    numero: '',
    bairro: '',
    cidade: '',
    uf: '',
    cep: '',
    heroTitulo: '',
    heroSubtitulo: '',
    instagram: '',
    facebook: '',
    avisoTopo: '',
    textoRodape: '',
    margemMinima: 15,
    pisoNegociacaoPercentual: 8,
    limiteBonificacao: 1500,
    diasSemCompra: 60,
  },
  sequencias: { orcamento: 0, pedido: 0, bonificacao: 0 },
})

/** Reconstrói o "banco" (SolarDatabase) a partir dos dados lidos do PocketBase. */
const bancoDe = (dados: SolarData): SolarDatabase => ({
  schemaVersion: 3,
  atualizadoEm: new Date().toISOString(),
  produtos: dados.produtos,
  clientes: dados.clientes,
  vendedores: dados.vendedores,
  politicas: dados.politicas,
  gruposFilhos: dados.gruposFilhos,
  tabelas: dados.tabelas,
  condicoes: dados.condicoes,
  documentos: dados.documentos,
  leads: dados.leads,
  notificacoes: dados.notificacoes,
  avisos: dados.avisos,
  configuracoes: dados.configuracoes,
  sequencias: dados.sequencias,
})

const PREFIXOS: Record<TipoDocumento, string> = {
  orcamento: 'ORC',
  pedido: 'PED',
  bonificacao: 'BON',
}

/** Coleções secundárias carregáveis sob demanda (chave em SolarDatabase). */
const SECUNDARIAS: ColecaoSecundaria[] = [
  'clientes',
  'vendedores',
  'politicas',
  'condicoes',
  'documentos',
  'leads',
  'notificacoes',
  'avisos',
  'tabelas',
]

interface EstadoColecao {
  itens: unknown[]
  status: 'carregando' | 'pronto' | 'erro'
}

/** Status de busca por coleção secundária — ESTADO reativo (não só no ref):
 * telas desenham skeleton/erro a partir daqui, nunca área em branco.
 * 'ausente': a coleção ainda não foi pedida por nenhuma tela nesta sessão. */
export type StatusColecoes = Record<ColecaoSecundaria, EstadoColecao['status'] | 'ausente'>

const STATUS_COLECOES_INICIAL: StatusColecoes = {
  clientes: 'ausente',
  vendedores: 'ausente',
  politicas: 'ausente',
  condicoes: 'ausente',
  documentos: 'ausente',
  leads: 'ausente',
  notificacoes: 'ausente',
  avisos: 'ausente',
  tabelas: 'ausente',
}

/** Promessas em voo POR COLEÇÃO (dedupe de chamadas concorrentes). */
const promessasColecoes: Map<ColecaoSecundaria, Promise<void>> = new Map()
// promessasColecoes é MODULE-LEVEL de propósito: dedupe entre MONTAGENS do
// ErrorBoundary (remontagem não deve disparar segundo fetch)

const lerSessao = chaveSessao
// chaves antigas (sessão em localStorage/sessionStorage) — limpeza one-shot
for (const storage of [localStorage, sessionStorage]) {
  storage.removeItem('solar-sessao')
}

interface ContextoSolar {
  banco: SolarDatabase
  carregando: boolean
  erro: string | null
  /** Status DA BUSCA por coleção secundária ('ausente' = ainda não pedida). */
  statusColecoes: StatusColecoes
  sessao: Sessao | null
  login: (
    email: string,
    senha: string,
  ) => Promise<{ ok: boolean; mensagem?: string; sessao?: Sessao }>
  logout: () => void
  /** Recarrega a base inteira do PocketBase. */
  recarregar: () => Promise<void>
  /** Carrega coleções secundárias SOB DEMANDA (cache em memória por sessão). */
  carregarColecoes: (colecoes: ColecaoSecundaria[]) => Promise<void>
  /** Mensagem do erro real da última falha de busca, POR coleção (ausente = ok). */
  errosColecoes: Partial<Record<ColecaoSecundaria, string>>
  /**
   * Aplica a mutação num rascunho do banco e sincroniza o resultado com o
   * PocketBase: cria registros novos, atualiza alterados e EXCLUI os que
   * saíram do rascunho. Joga erro com mensagem amigável em caso de falha.
   */
  atualizarBanco: (mutacao: (rascunho: SolarDatabase) => void) => Promise<void>
  /** Emite um documento novo (número, notificação e sequência automáticos). */
  criarDocumento: (
    dados: Partial<Documento> &
      Pick<Documento, 'itens' | 'tipo' | 'status' | 'clienteId' | 'vendedorId'>,
  ) => Promise<Documento>
  /** Grava alterações no MESMO documento (preserva número, data e histórico).
   * Tudo em `dados` — inclusive status e alteracoesGestor — vai no payload do
   * update do PocketBase; nada é setado só no estado local. */
  editarDocumento: (id: string, dados: Partial<Documento>) => Promise<void>
  alterarStatusDocumento: (
    id: string,
    status: StatusDocumento,
    observacoes?: string,
  ) => Promise<void>
  /** Aprova o pedido do vendedor, gravando o resumo item a item das mudanças do gestor. */
  aprovarPedido: (
    id: string,
    mensagemGestor: string,
    alteracoes?: AlteracaoGestor[],
  ) => Promise<void>
  /** Devolve o pedido ao vendedor com o resumo das mudanças (status devolvido). */
  devolverPedido: (
    id: string,
    mensagemGestor: string,
    alteracoes?: AlteracaoGestor[],
  ) => Promise<void>
  /** Registra as alterações feitas pelo gestor numa edição antes de aprovar (snapshot item a item). */
  registrarAlteracoesGestor: (id: string, alteracoes: AlteracaoGestor[]) => Promise<void>
  excluirDocumento: (id: string) => Promise<void>
  /** Registra um lead do site público. */
  criarLead: (
    dados: Omit<Lead, 'id' | 'data' | 'status'> & { status?: Lead['status'] },
  ) => Promise<Lead>
  /** Publica um aviso para o gestor/vendedor (indicador de não lidos). */
  salvarAviso: (dados: Omit<Aviso, 'id' | 'data' | 'lida'> & { lida?: boolean }) => Promise<void>
  marcarAvisoLido: (id: string) => Promise<void>
  /** Registra uma notificação manual sobre um documento (fila de e-mails do gestor). */
  notificarDocumento: (id: string, tipoEvento?: Notificacao['tipoEvento']) => Promise<void>
  /** Salva (create/update) uma política de comissão. */
  salvarPolitica: (politica: PoliticaComissao) => Promise<void>
  /** Salva (create/update) uma tabela de preço. */
  salvarTabelaPreco: (tabela: TabelaPreco) => Promise<void>
  /** Exclui uma tabela de preço pelo id do registro. */
  excluirTabelaPreco: (id: string) => Promise<void>
  /** Envia (ou remove, com null) a logo no campo file `logoArquivo` das configurações. */
  salvarLogo: (arquivo: File | null) => Promise<void>
  /** Envia (ou remove, com null) a imagem de um grupo no campo file `imagem`. */
  salvarImagemGrupo: (grupoId: string, arquivo: File | null) => Promise<void>
  /** Envia (ou remove, com null) a foto de um produto no campo file `imagemArquivo`. */
  salvarImagemProduto: (produtoId: string, arquivo: File | null) => Promise<void>
}

/** Dados da carteira do vendedor logado, prontos para as telas do painel comercial. */
export interface DadosVendedor {
  vendedor: Vendedor | undefined
  /** Produtos ativos com preço por tabela (sem custo/preço de oferta). */
  produtos: ProdutoVendedor[]
  clientes: Cliente[]
  documentos: Documento[]
  /** Avisos do gestor destinados a ESTE vendedor (aprovação/devolução de pedidos). */
  avisos: Aviso[]
  tabelas: TabelaPreco[]
  condicoes: CondicaoPagamento[]
  configuracaoComercial: {
    pisoNegociacaoPercentual: number
    limiteBonificacao: number
  }
  criarDocumento: ContextoSolar['criarDocumento']
  editarDocumento: ContextoSolar['editarDocumento']
  /** Converte um orçamento em pedido (mantendo vínculo de origem). */
  converterEmPedido: (documentoId: string) => Promise<Documento>
}

const SolarContext = createContext<ContextoSolar | null>(null)

export function SolarProvider({ children }: { children: ReactNode }) {
  // cache lido UMA vez, ANTES do primeiro paint: com cache, o PRIMEIRO desenho
  // já sai completo (sem "tela vazia → tela cheia" logo após o paint — redesenho
  // que trocava todos os textos do shell e colidia com o tradutor do navegador;
  // além de contar como segunda renderização da categoria, v0.0.97)
  const cacheBootRef = useRef<ReturnType<typeof lerCacheBanco>>(undefined)
  if (cacheBootRef.current === undefined) cacheBootRef.current = lerCacheBanco()
  const cacheBoot = cacheBootRef.current
  // normaliza a FORMA (coleção ausente → lista vazia): cache envenenado não
  // crasha o render em .filter de undefined
  const [banco, setBanco] = useState<SolarDatabase>(() =>
    normalizarBanco(cacheBoot?.banco ?? bancoVazio()),
  )
  const [carregando, setCarregando] = useState(!cacheBoot)
  const [erro, setErro] = useState<string | null>(null)
  // status DA BUSCA por coleção secundária, reativo: telas desenham
  // skeleton ('carregando') e erro com "Tentar novamente" a partir daqui,
  // em vez de uma lista vazia sem explicação (área morta em branco)
  const [statusColecoes, setStatusColecoes] = useState<StatusColecoes>(STATUS_COLECOES_INICIAL)
  // Mensagem do ERRO REAL da última falha de busca, POR coleção: as telas
  // exibem a causa (PocketBase/rede) na caixa de erro, não um texto genérico —
  // se ainda falhar, o usuário traz o texto exato do próximo teste.
  const [errosColecoes, setErrosColecoes] = useState<Partial<Record<ColecaoSecundaria, string>>>({})
  const [sessao, setSessao] = useState<Sessao | null>(() => lerSessao())

  // a sessão vive no authStore do PocketBase: qualquer mudança (login, logout,
  // authRefresh, expiração no servidor) reflete aqui sem tocar localStorage
  useEffect(() => {
    return pb.authStore.onChange(() => {
      setSessao(lerSessao())
    })
  }, [])
  // ids reais do PocketBase por coleção + payload serializado do último estado
  // conhecido: é a diferença contra o rascunho que decide create/update/delete
  const idsConhecidos = useRef<Map<NomeColecao, Set<string>>>(new Map())
  const payloads = useRef<Map<NomeColecao, Map<string, string>>>(new Map())
  const configIdRef = useRef<string | undefined>(undefined)
  // espelho SEMPRE atualizado do banco (o `banco` do estado é stale entre
  // renders): toda gravação clona daqui, nunca da closure do render.
  // Nasce DO CACHE (o mesmo que alimentou o useState): sem isso o primeiro
  // carregarColecoes sob demanda aplicava a coleção sobre um banco vazio e
  // ZERAVA o catálogo/configurações que o cache tinha desenhado (v0.0.101)
  const bancoRef = useRef<SolarDatabase>(normalizarBanco(cacheBoot?.banco ?? bancoVazio()))
  // fila que SERIALIZA sincronizações e recarregamentos: nunca duas rodando
  // juntas (duas gravações com clones antigos apagavam o registro que a
  // outra acabava de criar — grupo pai/filho sumindo logo após cadastrar)
  const filaSincronizacao = useRef<Promise<unknown>>(Promise.resolve())

  const indexar = useCallback((dados: SolarData) => {
    configIdRef.current = dados.configId
    for (const { colecao, campo } of COLECOES) {
      const itens = (dados as unknown as Record<string, Registro[]>)[campo] ?? []
      idsConhecidos.current.set(colecao, new Set(itens.map((i) => String(i.id))))
      payloads.current.set(
        colecao,
        new Map(itens.map((i) => [String(i.id), JSON.stringify(payloadDe(colecao, i))])),
      )
    }
  }, [])

  /** true quando o boot desenhou a partir do cache local (retorno do usuário). */
  const comCacheRef = useRef(false)
  /** Posterga a gravação do cache: stringify do banco fora do caminho do paint. */
  const agendarCache = useCallback(() => {
    agendarEscritaCache(() => salvarCacheBanco(bancoRef.current, configIdRef.current))
  }, [])

  const recarregar = useCallback(async () => {
    // entra na MESMA fila das gravações: um recarregar concorrente com uma
    // sincronização indexava o banco antigo e recriava o race de exclusão
    const anterior = filaSincronizacao.current.catch(() => undefined)
    filaSincronizacao.current = anterior.then(async () => {
      const dados = await carregarTudo()
      indexar(dados)
      const novo = bancoDe(dados)
      bancoRef.current = novo
      cacheColecoes.current = new Map(
        SECUNDARIAS.map((c) => [c, { itens: dados[c] as unknown[], status: 'pronto' }]),
      )
      setStatusColecoes((atual) => {
        let mudou = false
        const proximo = { ...atual }
        for (const c of SECUNDARIAS) {
          if (proximo[c] !== 'pronto') {
            proximo[c] = 'pronto'
            mudou = true
          }
        }
        return mudou ? proximo : atual
      })
      setBanco(novo)
      // retry bem-sucedido: o erro do boot anterior não pode prender a tela
      // na caixa "Não foi possível carregar" com os dados já em mãos
      setErro(null)
      setCarregando(false)
    })
    await filaSincronizacao.current
  }, [indexar])

  /**
   * Cache EM MEMÓRIA das coleções secundárias (sob demanda): a primeira tela
   * que usa a coleção dispara o fetch; as próximas (mesma sessão) leem o
   * cache. Gravações invalidam a coleção afetada → próxima leitura revalida.
   */
  const cacheColecoes = useRef<Map<ColecaoSecundaria, EstadoColecao>>(new Map())

  /**
   * Carrega SOB DEMANDA uma ou mais coleções secundárias (paralelas entre si,
   * deduplicadas — duas telas pedindo `clientes` ao mesmo tempo geram UM
   * fetch). Aplica cada coleção NO BANCO REF e notifica o estado.
   * Coleção já pronta na sessão: resolve sem fetch (cache em memória).
   */
  const setStatusColecao = useCallback(
    (colecao: ColecaoSecundaria, status: EstadoColecao['status']) => {
      setStatusColecoes((atual) =>
        atual[colecao] === status ? atual : { ...atual, [colecao]: status },
      )
    },
    [],
  )

  const carregarColecoes = useCallback(
    async (colecoes: ColecaoSecundaria[]) => {
      const aBuscar = colecoes.filter((c) => {
        const estado = cacheColecoes.current.get(c)
        return !estado || estado.status === 'erro'
      })
      if (!aBuscar.length) return
      // POOL de concorrência (3 simultâneas): a fase 2 automática do boot
      // dispara TODAS as coleções de uma vez — 9 listas paginadas em rajada
      // derrubava o rate limit do servidor (429) e deixava tudo em erro;
      // em 3 a 3 o carregamento completo continua rápido sem estourar.
      const fila = [...aBuscar]
      const trabalhadora = async () => {
        for (let colecao = fila.shift(); colecao; colecao = fila.shift()) {
          // dedupe POR COLEÇÃO: duas telas pedindo a mesma coleção ao mesmo
          // tempo (ou a mesma tela remontada pelo ErrorBoundary) aguardam a
          // promessa de quem já está em voo — um único fetch por sessão
          const emVoo = promessasColecoes.get(colecao)
          if (emVoo) {
            await emVoo
            continue
          }
          const exec = (async () => {
            cacheColecoes.current.set(colecao, { itens: [], status: 'carregando' })
            setStatusColecao(colecao, 'carregando')
            try {
              const itens = await carregarColecaoSecundaria(colecao)
              cacheColecoes.current.set(colecao, { itens, status: 'pronto' })
              setStatusColecao(colecao, 'pronto')
              setErrosColecoes((atual) => {
                if (!atual[colecao]) return atual
                const proximo = { ...atual }
                delete proximo[colecao]
                return proximo
              })
              // aplica SEM clonar o banco inteiro: só a coleção muda
              const atual = bancoRef.current
              const novo = { ...atual } as unknown as Record<string, unknown>
              novo[colecao] = itens
              const aplicado = novo as unknown as SolarDatabase
              bancoRef.current = aplicado
              setBanco(aplicado)
              indexar({ ...(aplicado as unknown as SolarData), configId: configIdRef.current })
            } catch (e) {
              cacheColecoes.current.set(colecao, { itens: [], status: 'erro' })
              setStatusColecao(colecao, 'erro')
              const mensagemFalha = getErrorMessage(e)
              setErrosColecoes((atual) => ({ ...atual, [colecao]: mensagemFalha }))
              console.error(
                `[SolarStore] Falha ao carregar a coleção "${colecao}" sob demanda:`,
                e instanceof Error ? `${e.message}\n${e.stack}` : String(e),
              )
            }
          })()
          promessasColecoes.set(colecao, exec)
          try {
            await exec
          } finally {
            promessasColecoes.delete(colecao)
          }
        }
      }
      await Promise.all(Array.from({ length: 3 }, trabalhadora))
    },
    [indexar, setStatusColecao],
  )

  /**
   * Revalida por FASES, sem bloquear o desenho: produtos e grupos primeiro
   * (é o que a home e a página de categoria mostram), o resto logo depois.
   * Cada fase entra na MESMA fila das gravações e grava o cache quando fecha.
   */
  const revalidarEmFases = useCallback(async () => {
    const aplicar = (dados: SolarData) => {
      indexar(dados)
      const novo = bancoDe(dados)
      bancoRef.current = novo
      setBanco(novo)
    }
    try {
      // fase 1: catálogo (produtos + grupos) — desbloqueia a navegação.
      // MESCLA com o que já está desenhado (cache): a fase 1 não lê as
      // coleções secundárias (clientes, documentos…), e substitui-las por
      // vazio apagaria listas que o cache acabou de mostrar.
      const parcial = await carregarProdutosEGrupos(!comCacheRef.current)
      const atual = bancoRef.current
      // catálogo da fase 1 chegou: produtos/gruposFilhos não são 'ColecaoSecundaria'
      // (não passam pelo carregarColecoes) — marco status próprio para telas
      // públicas (CategoryPage) saberem que o catálogo está pronto
      aplicar({
        ...parcial,
        // tabelas: quando a fase 1 as pulou (precisaTabelas=false no retorno
        // com cache), parcial traz [] — preserva as do cache desenhado,
        // senão os preços por tabela somem para sempre na sessão
        tabelas: parcial.tabelas.length ? parcial.tabelas : atual.tabelas,
        clientes: parcial.clientes.length ? parcial.clientes : atual.clientes,
        vendedores: parcial.vendedores.length ? parcial.vendedores : atual.vendedores,
        politicas: parcial.politicas.length ? parcial.politicas : atual.politicas,
        condicoes: parcial.condicoes.length ? parcial.condicoes : atual.condicoes,
        documentos: parcial.documentos.length ? parcial.documentos : atual.documentos,
        leads: parcial.leads.length ? parcial.leads : atual.leads,
        notificacoes: parcial.notificacoes.length ? parcial.notificacoes : atual.notificacoes,
        avisos: parcial.avisos.length ? parcial.avisos : atual.avisos,
      })
      // o que a fase 1 trouxe NÃO volta na fase 2: marco no cache de coleções
      // (senão a fase 2 automática refetcharia tabelas/vendedores que acabaram
      // de chegar — duas listas paginadas a mais a cada boot). O status
      // reativo também é atualizado: telas de tabelas/vendedores desenham
      // "pronto" sem esperar o pool da fase 2
      const prontos: ColecaoSecundaria[] = []
      if (parcial.tabelas.length) prontos.push('tabelas')
      if (parcial.vendedores.length) prontos.push('vendedores')
      for (const pronta of prontos) {
        cacheColecoes.current.set(pronta, { itens: atual[pronta] as unknown[], status: 'pronto' })
        setStatusColecao(pronta, 'pronto')
      }
      agendarCache()
    } catch (e) {
      // só reporta se AINDA não há nada desenhado (cache era vazio/inexistente)
      if (!bancoRef.current.produtos.length) setErro(getErrorMessage(e))
    }
    // fase 2 AUTOMÁTICA (v0.0.110): logo após a fase 1, o store busca SOZINHO
    // TODAS as coleções secundárias em segundo plano — sem esperar nenhuma tela
    // montar. A estratégia sob demanda (v0.0.101, fetch só na montagem da tela
    // via useColecoes) nunca disparava para o usuário: os logs mostravam ZERO
    // chamadas saindo do navegador e as telas do painel ficavam sem dados
    // ("produtos, grupos, tabelas de preço" eram as únicas com conteúdo, por
    // serem a fase 1). Cada coleção que chega é aplicada reativamente pelo
    // carregarColecoes (em pool de 3); as telas continuam só LENDO do store.
    void carregarColecoes(SECUNDARIAS).catch(() => undefined)
    try {
      // o singleton de configurações (sequências de documentos) é uma chamada
      // pequena, roda em paralelo com a fase 2 e não depende das coleções
      const configRegistros = await pb.collection('configuracoesSite').getList(1, 1)
      const configRegistro = configRegistros.items[0]
      if (configRegistro) {
        configIdRef.current = configRegistro.id
        const dados: SolarData = {
          ...(bancoRef.current as unknown as SolarData),
          configuracoes: mapearConfiguracoes(configRegistro),
          sequencias: {
            orcamento: configRegistro.sequenciaOrcamento ?? 0,
            pedido: configRegistro.sequenciaPedido ?? 0,
            bonificacao: configRegistro.sequenciaBonificacao ?? 0,
          },
          configId: configRegistro.id,
        }
        indexar(dados)
      }
    } catch (e) {
      console.warn('Falha ao revalidar configurações do site:', e)
    }
  }, [indexar, agendarCache, carregarColecoes])

  useEffect(() => {
    let ativo = true
    // NADA é re-aplicado aqui: o cache já alimentou o useState ANTES do
    // primeiro paint (cacheBoot, lá em cima) — um segundo setBanco pós-paint
    // redesenhava todo o shell e colidia com o tradutor do navegador
    // (bug da logo remontando, v0.0.97). A indexação dos ids conhecidos
    // também já partiu do cache (abaixo). Só falta revalidar.
    indexar({
      ...(bancoRef.current as unknown as SolarData),
      configId: cacheBootRef.current?.configId,
    })
    if (cacheBootRef.current) comCacheRef.current = true
    // revalida por trás, em fases, sem bloquear a tela
    revalidarEmFases()
      .catch(() => undefined)
      .finally(() => {
        if (ativo) setCarregando(false)
      })
    return () => {
      ativo = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const login = useCallback<ContextoSolar['login']>(async (usuario, senha) => {
    const email = usuario.trim().toLowerCase()
    if (!email || !senha) return { ok: false, mensagem: 'Informe e-mail e senha.' }
    // login real no PocketBase: o que o usuário digita é o E-MAIL do registro
    // em users (sem lookup/resolução em vendedores). O authStore guarda o
    // token — o onChange acima atualiza o estado da sessão.
    try {
      await pb.collection('users').authWithPassword(email, senha)
    } catch (erroAuth) {
      return {
        ok: false,
        mensagem: `E-mail ou senha inválidos — ${getErrorMessage(erroAuth)}`,
      }
    }
    const nova = lerSessao()
    if (!nova) {
      // registro com role vazio (usuário antigo) — não há painel para ele
      pb.authStore.clear()
      return { ok: false, mensagem: 'Este usuário não tem perfil de acesso ao portal.' }
    }
    setSessao(nova)
    return { ok: true, sessao: nova }
  }, [])

  const logout = useCallback(() => {
    pb.authStore.clear()
    setSessao(null)
  }, [])

  const proximoNumero = useCallback((tipo: TipoDocumento, rascunho: SolarDatabase): string => {
    const atual = rascunho.sequencias[tipo] ?? 0
    return `${PREFIXOS[tipo]}-${String(atual + 1).padStart(4, '0')}`
  }, [])

  const criarRegistro = useCallback(
    async <T extends { id: string }>(colecao: NomeColecao, item: T): Promise<T> => {
      const criado = await pb.collection(colecao).create(payloadDe(colecao, item as Registro))
      const novo = { ...item, id: criado.id }
      idsConhecidos.current.get(colecao)?.add(criado.id)
      payloads.current
        .get(colecao)
        ?.set(criado.id, JSON.stringify(payloadDe(colecao, novo as Registro)))
      return novo
    },
    [],
  )

  const atualizarRegistro = useCallback(async (colecao: NomeColecao, item: Registro) => {
    const payload = payloadDe(colecao, item)
    await pb.collection(colecao).update(String(item.id), payload)
    payloads.current.get(colecao)?.set(String(item.id), JSON.stringify(payload))
  }, [])

  /**
   * Grava o rascunho no PocketBase a partir da ORIGEM de onde ele foi clonado
   * (o estado mais recente no momento da mutação). Regras de exclusão:
   * - apaga SOMENTE registro que estava na origem E sumiu do rascunho
   *   (exclusão intencional feita na mutação);
   * - registro que existe no PocketBase mas NÃO estava na origem (criado
   *   por outra tela/gravação entre a origem e aqui) é PRESERVADO — nunca
   *   mais um registro alheio derrubado por clone antigo.
   */
  const sincronizar = useCallback(async (rascunho: SolarDatabase, origem: SolarDatabase) => {
    // toda gravação exige sessão PocketBase (regras @request.auth.id != '')
    await garantirAuthPb()
    for (const { colecao, campo } of COLECOES) {
      const atuais = ((rascunho as unknown as Record<string, Registro[]>)[campo] ??
        []) as Registro[]
      const conhecidos = idsConhecidos.current.get(colecao) ?? new Set<string>()
      const payloadsAnteriores = payloads.current.get(colecao) ?? new Map<string, string>()
      const presentes = new Set<string>()
      // ids que estavam na ORIGEM do rascunho: só eles podem ser apagados
      const naOrigem = new Set(
        (((origem as unknown as Record<string, Registro[]>)[campo] ?? []) as Registro[]).map((i) =>
          String(i.id ?? ''),
        ),
      )
      // ids PB válidos já ocupados por OUTROS itens deste mesmo rascunho: um
      // item sem id não deve atualizar o registro que outro item representa
      const idsValidosNoRascunho = new Set(
        atuais.map((i) => String(i.id ?? '')).filter((i) => i && conhecidos.has(i)),
      )

      for (const item of atuais) {
        const id = String(item.id ?? '')
        const payload = JSON.stringify(payloadDe(colecao, item))
        presentes.add(id)
        if (!id || !conhecidos.has(id)) {
          // produto sem id PB válido: ANTES de criar, procura registro já
          // existente pelo codigo (comparação normalizada) — o item local pode
          // ter perdido o id (clone/importação/reenvio) e criar aqui era o que
          // gerava gêmeos espontâneos (caso 3026/3030). Exatamente um registro
          // → atualiza; dois ou mais (gêmeos pré-existentes) → atualiza o mais
          // recente e não cria nada; nenhum → cria.
          let alvoId: string | null = null
          if (colecao === 'produtos') {
            try {
              const gemeos = await produtosPorCodigo(String(item.codigo ?? ''))
              const livre = gemeos.find((g) => !idsValidosNoRascunho.has(g.id))
              if (livre) alvoId = livre.id
            } catch (e) {
              // busca falhou (rede/regra): não bloqueia — segue o fluxo antigo
              console.warn('Falha ao procurar produto por código no sync:', e)
            }
          }
          if (alvoId) {
            await pb.collection(colecao).update(alvoId, payloadDe(colecao, item))
            item.id = alvoId
            conhecidos.add(alvoId)
            payloadsAnteriores.set(
              alvoId,
              JSON.stringify(payloadDe(colecao, { ...item, id: alvoId })),
            )
          } else if (colecao === 'produtos' && chaveCodigo(String(item.codigo ?? '')) === '') {
            // produto SEM código: o índice único do banco só deixaria UM vazio —
            // sem trava aqui o sync inteiro morre; grava o resto primeiro.
            console.warn('Produto sem código não gravado (código é chave única):', item)
          } else {
            // registro novo: cria no PocketBase e adota o id real no rascunho;
            // o payload usa só os campos de texto (id local e campos file de fora)
            try {
              const criado = await pb.collection(colecao).create(payloadDe(colecao, item))
              item.id = criado.id
              conhecidos.add(criado.id)
              payloadsAnteriores.set(
                criado.id,
                JSON.stringify(payloadDe(colecao, { ...item, id: criado.id })),
              )
            } catch (e) {
              // trava do banco (índice único de codigo): um registro com o mesmo
              // código chegou por outro caminho entre o lookup e o create —
              // reconsulta e ATUALIZA esse registro em vez de falhar
              if (colecao !== 'produtos' || !ehViolacaoCodigoUnico(e)) throw e
              const gemeos = await produtosPorCodigo(String(item.codigo ?? ''))
              const alvo = gemeos.find((g) => !idsValidosNoRascunho.has(g.id))?.id
              if (!alvo) throw e
              await pb.collection(colecao).update(alvo, payloadDe(colecao, item))
              item.id = alvo
              conhecidos.add(alvo)
              payloadsAnteriores.set(
                alvo,
                JSON.stringify(payloadDe(colecao, { ...item, id: alvo })),
              )
            }
          }
        } else if (payload !== payloadsAnteriores.get(id)) {
          await pb.collection(colecao).update(id, payloadDe(colecao, item))
          payloadsAnteriores.set(id, payload)
        }
      }

      // exclusões: estavam na origem do rascunho e saíram dele (exclusão
      // intencional); id criado fora da origem fica fora do loop — preservado
      for (const id of conhecidos) {
        if (presentes.has(id) || !naOrigem.has(id)) continue
        try {
          await pb.collection(colecao).delete(id)
        } catch (e) {
          const status = (e as { status?: number }).status
          if (status !== 404) throw e
          // 404 tem duas causas: registro já removido por outro usuário (ok,
          // só tira do índice local) OU token válido só no formato — a sessão
          // morreu entre o garantirAuthPb e o delete. Renova e tenta DE NOVO
          // antes de aceitar o 404 como "já foi embora".
          pb.authStore.clear()
          await garantirAuthPb()
          try {
            await pb.collection(colecao).delete(id)
          } catch (e2) {
            const status2 = (e2 as { status?: number }).status
            if (status2 !== 404) throw e2
          }
        }
        conhecidos.delete(id)
        payloadsAnteriores.delete(id)
      }
    }

    rascunho.atualizadoEm = new Date().toISOString()
    // configurações do site: atualiza o singleton existente ou CRIA o registro
    // quando ele ainda não existe (em vez de falhar/ignorar silenciosamente)
    const payloadConfig = {
      ...payloadConfiguracoes(rascunho.configuracoes),
      sequenciaOrcamento: rascunho.sequencias.orcamento,
      sequenciaPedido: rascunho.sequencias.pedido,
      sequenciaBonificacao: rascunho.sequencias.bonificacao,
    }
    if (configIdRef.current) {
      await pb.collection('configuracoesSite').update(configIdRef.current, payloadConfig)
    } else {
      const criado = await pb.collection('configuracoesSite').create(payloadConfig)
      configIdRef.current = criado.id
    }
  }, [])

  const atualizarBanco = useCallback<ContextoSolar['atualizarBanco']>(
    async (mutacao) => {
      // o rascunho parte SEMPRE do estado mais recente (bancoRef), não do
      // `banco` da closure do render (stale entre gravações em sequência)
      const origem = bancoRef.current
      const rascunho = structuredClone(origem)
      mutacao(rascunho)
      // gravações são serializadas: nunca duas sincronizações com clones
      // antigos correndo juntas (era o que apagava o grupo recém-criado)
      const anterior = filaSincronizacao.current.catch(() => undefined)
      const exec = anterior.then(async () => {
        try {
          await sincronizar(rascunho, origem)
        } catch (e) {
          throw new Error(getErrorMessage(e))
        }
        bancoRef.current = rascunho
        setBanco(rascunho)
        // coleções tocadas pela mutação ficam VENCIDAS no cache em memória:
        // a próxima tela que as abrir (useColecoes) revalida do PocketBase
        for (const campo of camposTocados(rascunho, origem)) {
          cacheColecoes.current.delete(campo)
        }
      })
      filaSincronizacao.current = exec
      await exec
    },
    [sincronizar],
  )

  const notificar = useCallback(
    async (
      rascunho: SolarDatabase,
      documento: { id: string; numero: string },
      tipoEvento: Notificacao['tipoEvento'],
      assunto: string,
      corpo: string,
    ) => {
      const notificacao: Notificacao = {
        id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        documentoId: documento.id,
        documentoNumero: documento.numero,
        tipoEvento,
        data: new Date().toISOString(),
        destinatario: rascunho.configuracoes.emailGestor,
        assunto,
        corpo,
        status: 'e-mail pretendido',
      }
      rascunho.notificacoes.unshift(notificacao)
    },
    [],
  )

  const criarDocumento = useCallback<ContextoSolar['criarDocumento']>(
    async (dados) => {
      // clone do estado MAIS RECENTE (bancoRef), mesmo padrão do atualizarBanco
      const origem = bancoRef.current
      const rascunho = structuredClone(origem)
      const numero = proximoNumero(dados.tipo, rascunho)
      const doc: Documento = {
        id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        numero,
        tipo: dados.tipo,
        status: dados.status,
        dataCriacao: new Date().toISOString(),
        clienteId: dados.clienteId,
        vendedorId: dados.vendedorId,
        tabelaPreco: dados.tabelaPreco ?? '',
        tabelaPrecoId: dados.tabelaPrecoId,
        condicaoPagamentoId: dados.condicaoPagamentoId ?? '',
        itens: dados.itens as ItemDocumento[],
        subtotal: dados.subtotal ?? dados.itens.reduce((s, i) => s + i.total, 0),
        descontoGeral: dados.descontoGeral ?? 0,
        acrescimoGeral: dados.acrescimoGeral ?? 0,
        total: dados.total ?? 0,
        observacoes: dados.observacoes ?? '',
        justificativa: dados.justificativa,
        origemBonificacao: dados.origemBonificacao,
        acrescimoFinanceiro: dados.acrescimoFinanceiro,
      }
      rascunho.documentos.unshift(doc)
      rascunho.sequencias[dados.tipo] = (rascunho.sequencias[dados.tipo] ?? 0) + 1
      await notificar(
        rascunho,
        doc,
        'criacao',
        `Novo ${dados.tipo} ${numero} emitido`,
        `O documento ${numero} foi emitido e aguarda a análise do gestor.`,
      )
      // gravação serializada na MESMA fila das outras mutações
      const anterior = filaSincronizacao.current.catch(() => undefined)
      const exec = anterior.then(async () => {
        try {
          await sincronizar(rascunho, origem)
        } catch (e) {
          throw new Error(getErrorMessage(e))
        }
        bancoRef.current = rascunho
        setBanco(rascunho)
        // documentos/notificações tocadas: coleções vencidas no cache
        cacheColecoes.current.delete('documentos')
        cacheColecoes.current.delete('notificacoes')
        const salvo = rascunho.documentos.find((d) => d.numero === numero)!
        return salvo
      })
      filaSincronizacao.current = exec
      return await exec
    },
    [notificar, proximoNumero, sincronizar],
  )

  /**
   * Edita o documento numa ÚNICA mutação: gravação e log de notificação na
   * MESMA sincronização. O segundo sincronizar que existia aqui (com a closure
   * `banco` JÁ STALE — sem o status recém-gravado) regravava o documento com o
   * status antigo, revertendo o "aguardando_aprovacao" do reenvio do vendedor:
   * o admin não via nada na fila e o vendedor perdia o status ao voltar.
   */
  const editarDocumento = useCallback<ContextoSolar['editarDocumento']>(
    async (id, dados) => {
      await atualizarBanco((rascunho) => {
        const indice = rascunho.documentos.findIndex((d) => d.id === id)
        if (indice < 0) throw new Error('Documento não encontrado.')
        rascunho.documentos[indice] = { ...rascunho.documentos[indice], ...dados }
        const doc = rascunho.documentos[indice]
        rascunho.notificacoes.unshift({
          id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          documentoId: doc.id,
          documentoNumero: doc.numero,
          tipoEvento: 'mudanca_status',
          data: new Date().toISOString(),
          destinatario: rascunho.configuracoes.emailGestor,
          assunto: `${doc.numero} atualizado`,
          corpo: `O documento ${doc.numero} foi atualizado${dados.status ? ` (status: ${dados.status})` : ' pelo gestor'}.`,
          status: 'e-mail pretendido',
        })
      })
    },
    [atualizarBanco],
  )

  /** Mesmo padrão da edição: status + log numa ÚNICA gravação. */
  const alterarStatusDocumento = useCallback<ContextoSolar['alterarStatusDocumento']>(
    async (id, status, observacoes) => {
      await atualizarBanco((rascunho) => {
        const alvo = rascunho.documentos.find((d) => d.id === id)
        if (!alvo) throw new Error('Documento não encontrado.')
        alvo.status = status
        if (observacoes !== undefined) alvo.observacoes = observacoes
        rascunho.notificacoes.unshift({
          id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          documentoId: alvo.id,
          documentoNumero: alvo.numero,
          tipoEvento: 'mudanca_status',
          data: new Date().toISOString(),
          destinatario: rascunho.configuracoes.emailGestor,
          assunto: `${alvo.numero}: status alterado para ${status}`,
          corpo: `O documento ${alvo.numero} passou para o status "${status}".`,
          status: 'e-mail pretendido',
        })
      })
    },
    [atualizarBanco],
  )

  const excluirDocumento = useCallback<ContextoSolar['excluirDocumento']>(
    async (id) => {
      await atualizarBanco((rascunho) => {
        rascunho.documentos = rascunho.documentos.filter((d) => d.id !== id)
      })
    },
    [atualizarBanco],
  )

  /**
   * Núcleo comum de aprovar/devolver: UMA ÚNICA mutação grava status +
   * mensagemGestor + aviso ao vendedor (o aviso detalhado do que mudou vive na
   * MESMA gravação — um segundo sincronizar com a closure stale podia reverter
   * a decisão). Falha propaga para a UI mostrar o erro.
   */
  const resolverAprovacao = useCallback(
    async (
      id: string,
      novoStatus: StatusDocumento,
      mensagemGestor: string,
      alteracoes?: AlteracaoGestor[],
    ) => {
      // lê do estado MAIS RECENTE (bancoRef): a closure `banco` podia estar
      // stale após outra gravação e derrubar "Documento não encontrado"
      const bancoAtual = bancoRef.current
      const doc = bancoAtual.documentos.find((d) => d.id === id)
      if (!doc) throw new Error('Documento não encontrado.')
      const vendedor = bancoAtual.vendedores.find((v) => v.id === doc.vendedorId)
      const tipoNome = doc.tipo === 'pedido' ? 'Pedido' : 'Orçamento'
      // snapshot do que o gestor alterou: o informado na chamada OU o já gravado
      // na edição (aprovar preserva o relato item a item feito antes de aprovar)
      const snapshot = (alteracoes?.length ? alteracoes : doc.alteracoesGestor) ?? []
      const itensOrdem = (doc.itens ?? []).map((i) => i.codigo)
      const nomesCondicao: Record<string, string> = Object.fromEntries(
        bancoAtual.condicoes.map((c) => [c.id, c.nome]),
      )
      const CAMPOS_ITEM = ['quantidade', 'precoNegociado', 'prazoDias']
      const deItens = snapshot.filter((a) =>
        CAMPOS_ITEM.includes(a.campo),
      ) as unknown as AlteracaoItem[]
      const deDoc = snapshot.filter(
        (a) => !CAMPOS_ITEM.includes(a.campo),
      ) as unknown as AlteracaoDocumento[]
      // aviso ao vendedor SEMPRE: aprovação simples, aprovação com alterações
      // (relato item a item antes → agora) ou devolução — nunca silêncio
      const mensagem = montarMensagemAprovacao({
        numero: doc.numero,
        acao: novoStatus === 'aprovado' ? 'aprovado' : 'devolvido',
        alteracoes: deItens,
        alteracoesDoc: deDoc,
        itensOrdem,
        nomesCondicao,
        comentario: mensagemGestor,
      })
      const sufixo =
        novoStatus === 'devolvido'
          ? 'devolvido'
          : snapshot.length
            ? 'aprovado com alterações'
            : 'aprovado'
      const assunto = `${tipoNome} ${doc.numero} ${sufixo} pelo gestor`
      await atualizarBanco((rascunho) => {
        const alvo = rascunho.documentos.find((d) => d.id === id)
        if (!alvo) throw new Error('Documento não encontrado.')
        alvo.status = novoStatus
        alvo.mensagemGestor = mensagemGestor
        // snapshot item a item do que o gestor alterou: alimenta o banner do
        // vendedor no detalhe (antes → depois de qtde, preço, prazo e totais).
        // Sem alterações explícitas, PRESERVA o snapshot já gravado na edição
        // do gestor (aprovar/devolver nunca apaga o relato item a item).
        alvo.alteracoesGestor = alteracoes
          ? alteracoes.length
            ? alteracoes
            : undefined
          : alvo.alteracoesGestor
        rascunho.avisos = [
          {
            id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            data: new Date().toISOString(),
            lida: false,
            vendedorId: vendedor?.id ?? doc.vendedorId,
            vendedorNome: vendedor?.nome ?? doc.vendedorId,
            documentoId: doc.id,
            documentoNumero: doc.numero,
            assunto,
            mensagem,
          },
          ...(rascunho.avisos ?? []),
        ]
        rascunho.notificacoes.unshift({
          id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          documentoId: doc.id,
          documentoNumero: doc.numero,
          tipoEvento: 'mudanca_status',
          data: new Date().toISOString(),
          destinatario: rascunho.configuracoes.emailGestor,
          assunto,
          corpo: mensagem,
          status: 'e-mail pretendido',
        })
      })
    },
    [atualizarBanco],
  )

  const aprovarPedido = useCallback<ContextoSolar['aprovarPedido']>(
    async (id, mensagemGestor, alteracoes) => {
      await resolverAprovacao(id, 'aprovado', mensagemGestor, alteracoes)
    },
    [resolverAprovacao],
  )

  const devolverPedido = useCallback<ContextoSolar['devolverPedido']>(
    async (id, mensagemGestor, alteracoes) => {
      await resolverAprovacao(id, 'devolvido', mensagemGestor, alteracoes)
    },
    [resolverAprovacao],
  )

  /**
   * Grava SÓ o snapshot das alterações do gestor numa edição antes de aprovar
   * (status preservado). UMA ÚNICA mutação: sem segundo sincronizar com closure
   * stale, que é o que revertia o status gravado (bug do reenvio).
   */
  const registrarAlteracoesGestor = useCallback<ContextoSolar['registrarAlteracoesGestor']>(
    async (id, alteracoes) => {
      await atualizarBanco((rascunho) => {
        const alvo = rascunho.documentos.find((d) => d.id === id)
        if (!alvo) throw new Error('Documento não encontrado.')
        alvo.alteracoesGestor = alteracoes.length ? alteracoes : undefined
      })
    },
    [atualizarBanco],
  )

  const criarLead = useCallback<ContextoSolar['criarLead']>(
    async (dados) => {
      const lead: Lead = {
        id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        data: new Date().toISOString(),
        status: dados.status ?? 'novo',
        nome: dados.nome,
        empresa: dados.empresa,
        cnpjCpf: dados.cnpjCpf,
        telefone: dados.telefone,
        email: dados.email,
        mensagem: dados.mensagem,
        produtoCodigo: dados.produtoCodigo,
      }
      await atualizarBanco((rascunho) => {
        rascunho.leads.unshift(lead)
      })
      return lead
    },
    [atualizarBanco],
  )

  const salvarAviso = useCallback<ContextoSolar['salvarAviso']>(
    async (dados) => {
      await atualizarBanco((rascunho) => {
        rascunho.avisos = [
          {
            id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            data: new Date().toISOString(),
            lida: dados.lida ?? false,
            ...dados,
          },
          ...(rascunho.avisos ?? []),
        ]
      })
    },
    [atualizarBanco],
  )

  const marcarAvisoLido = useCallback<ContextoSolar['marcarAvisoLido']>(
    async (id) => {
      await atualizarBanco((rascunho) => {
        rascunho.avisos = (rascunho.avisos ?? []).map((a) =>
          a.id === id ? { ...a, lida: true } : a,
        )
      })
    },
    [atualizarBanco],
  )

  const salvarPolitica = useCallback<ContextoSolar['salvarPolitica']>(
    async (politica) => {
      await atualizarBanco((rascunho) => {
        const indice = rascunho.politicas.findIndex((p) => p.id === politica.id)
        if (indice >= 0) rascunho.politicas[indice] = politica
        else rascunho.politicas.push(politica)
      })
    },
    [atualizarBanco],
  )

  const salvarTabelaPreco = useCallback<ContextoSolar['salvarTabelaPreco']>(
    async (tabela) => {
      await atualizarBanco((rascunho) => {
        const indice = rascunho.tabelas.findIndex((t) => t.id === tabela.id)
        if (indice >= 0) rascunho.tabelas[indice] = tabela
        else rascunho.tabelas.push(tabela)
      })
    },
    [atualizarBanco],
  )

  const excluirTabelaPreco = useCallback<ContextoSolar['excluirTabelaPreco']>(
    async (idTabela) => {
      await atualizarBanco((rascunho) => {
        rascunho.tabelas = rascunho.tabelas.filter((t) => t.id !== idTabela)
      })
    },
    [atualizarBanco],
  )

  /** Upload nativo do PocketBase: FormData no campo file; null limpa o arquivo. */
  const salvarLogo = useCallback<ContextoSolar['salvarLogo']>(
    async (arquivo) => {
      await garantirAuthPb()
      if (!configIdRef.current) {
        // registro de configurações ausente: cria o singleton com os valores
        // carregados (padrão) em vez de lançar erro
        const criado = await pb
          .collection('configuracoesSite')
          .create(payloadConfiguracoes(banco.configuracoes))
        configIdRef.current = criado.id
      }
      if (arquivo) {
        const form = new FormData()
        form.append('logoArquivo', arquivo)
        await pb.collection('configuracoesSite').update(configIdRef.current, form)
      } else {
        await pb.collection('configuracoesSite').update(configIdRef.current, { logoArquivo: null })
      }
      await recarregar()
    },
    [banco.configuracoes, recarregar],
  )

  const salvarImagemGrupo = useCallback<ContextoSolar['salvarImagemGrupo']>(
    async (grupoId, arquivo) => {
      await garantirAuthPb()
      if (arquivo) {
        const form = new FormData()
        form.append('imagem', arquivo)
        await pb.collection('gruposFilhos').update(grupoId, form)
      } else {
        await pb.collection('gruposFilhos').update(grupoId, { imagem: null })
      }
      await recarregar()
    },
    [recarregar],
  )

  /** Upload nativo do PocketBase: FormData no campo file `imagemArquivo`; null limpa. */
  const salvarImagemProduto = useCallback<ContextoSolar['salvarImagemProduto']>(
    async (produtoId, arquivo) => {
      await garantirAuthPb()
      if (arquivo) {
        const form = new FormData()
        form.append('imagemArquivo', arquivo)
        await pb.collection('produtos').update(produtoId, form)
      } else {
        await pb.collection('produtos').update(produtoId, { imagemArquivo: null })
      }
      await recarregar()
    },
    [recarregar],
  )

  const notificarDocumento = useCallback<ContextoSolar['notificarDocumento']>(
    async (id, tipoEvento = 'manual') => {
      const origem = bancoRef.current
      const doc = origem.documentos.find((d) => d.id === id)
      if (!doc) return
      const rascunho = structuredClone(origem)
      await notificar(
        rascunho,
        doc,
        tipoEvento,
        `Notificação manual: ${doc.numero}`,
        `O documento ${doc.numero} (${doc.tipo}, ${moeda(doc.total)}) foi sinalizado manualmente para o gestor.`,
      )
      // gravação serializada na MESMA fila das outras mutações
      const anterior = filaSincronizacao.current.catch(() => undefined)
      filaSincronizacao.current = anterior.then(async () => {
        try {
          await sincronizar(rascunho, origem)
        } catch (e) {
          throw new Error(getErrorMessage(e))
        }
        bancoRef.current = rascunho
        setBanco(rascunho)
        cacheColecoes.current.delete('notificacoes')
      })
      await filaSincronizacao.current
    },
    [notificar, sincronizar],
  )

  /** Campos (coleções) cujo conteúdo mudou entre origem e rascunho. */
  const camposTocados = (rascunho: SolarDatabase, origem: SolarDatabase): ColecaoSecundaria[] =>
    SECUNDARIAS.filter((campo) => {
      const depois = (rascunho as unknown as Record<string, unknown[]>)[campo] ?? []
      const antes = (origem as unknown as Record<string, unknown[]>)[campo] ?? []
      if (depois.length !== antes.length) return true
      return depois.some((item, i) => item !== antes[i])
    })

  const valor = useMemo<ContextoSolar>(
    () => ({
      banco,
      carregando,
      erro,
      statusColecoes,
      errosColecoes,
      sessao,
      login,
      logout,
      recarregar,
      carregarColecoes,
      atualizarBanco,
      criarDocumento,
      editarDocumento,
      alterarStatusDocumento,
      aprovarPedido,
      devolverPedido,
      registrarAlteracoesGestor,
      excluirDocumento,
      criarLead,
      salvarAviso,
      marcarAvisoLido,
      notificarDocumento,
      salvarPolitica,
      salvarTabelaPreco,
      excluirTabelaPreco,
      salvarLogo,
      salvarImagemGrupo,
      salvarImagemProduto,
    }),
    [
      banco,
      carregando,
      erro,
      statusColecoes,
      errosColecoes,
      sessao,
      login,
      logout,
      recarregar,
      carregarColecoes,
      atualizarBanco,
      criarDocumento,
      editarDocumento,
      alterarStatusDocumento,
      aprovarPedido,
      devolverPedido,
      registrarAlteracoesGestor,
      excluirDocumento,
      criarLead,
      salvarAviso,
      marcarAvisoLido,
      notificarDocumento,
      salvarPolitica,
      salvarTabelaPreco,
      excluirTabelaPreco,
      salvarLogo,
      salvarImagemGrupo,
      salvarImagemProduto,
    ],
  )

  return <SolarContext.Provider value={valor}>{children}</SolarContext.Provider>
}

/** Mensagem amigável para qualquer erro (PocketBase, rede ou Error comum). */
export function mensagemErro(erro: unknown): string {
  return getErrorMessage(erro)
}

/** Gera um link wa.me com mensagem já codificada (vazio quando não há número). */
export function linkWhatsapp(telefone: string, mensagem: string): string {
  const digitos = telefone.replace(/\D/g, '')
  if (!digitos) return ''
  return `https://wa.me/${digitos}?text=${encodeURIComponent(mensagem)}`
}

/** Dados da carteira do vendedor logado (produtos, clientes, documentos, tabelas, condições e ações). */
export function useDadosVendedor(): DadosVendedor {
  const { banco, sessao, atualizarBanco, criarDocumento, editarDocumento } = useSolar()

  return useMemo<DadosVendedor>(() => {
    const vendedor =
      sessao?.perfil === 'vendedor'
        ? banco.vendedores.find((item) => item.id === sessao.usuarioId)
        : undefined
    const clientes = vendedor
      ? banco.clientes.filter((cliente) => cliente.vendedorPrincipal === vendedor.id)
      : []
    const documentos = vendedor
      ? banco.documentos.filter((doc) => doc.vendedorId === vendedor.id)
      : []
    const produtos: ProdutoVendedor[] = vendedor ? produtosComPrecos(banco) : []
    const avisos = vendedor
      ? (banco.avisos ?? []).filter(
          (aviso) => aviso.vendedorId === vendedor.id || aviso.vendedorId === vendedor.usuario,
        )
      : []
    const converterEmPedido = async (documentoId: string): Promise<Documento> => {
      const origem = banco.documentos.find((d) => d.id === documentoId)
      if (!origem) throw new Error('Documento não encontrado.')
      if (origem.tipo !== 'orcamento') throw new Error('Somente orçamentos podem ser convertidos.')
      if (origem.status === 'cancelado')
        throw new Error('Orçamento cancelado não pode ser convertido.')
      const pedido: Documento = {
        ...structuredClone(origem),
        id: '',
        numero: '',
        tipo: 'pedido',
        // todo pedido do vendedor nasce na fila de aprovação do gestor
        status: 'aguardando_aprovacao',
        dataCriacao: new Date().toISOString(),
        origemBonificacao: undefined,
        pedidoOrigem: origem.id,
        mensagemGestor: undefined,
        // o pedido novo não herda o histórico de alterações do orçamento de origem
        alteracoesGestor: undefined,
      }
      let criado: Documento | null = null
      await atualizarBanco((rascunho) => {
        const numero = `PED-${String((rascunho.sequencias.pedido ?? 0) + 1).padStart(4, '0')}`
        pedido.numero = numero
        rascunho.documentos.unshift(pedido)
        rascunho.sequencias.pedido = (rascunho.sequencias.pedido ?? 0) + 1
        rascunho.documentos = rascunho.documentos.map((d) =>
          d.id === origem.id ? { ...d, status: 'aprovado' as const } : d,
        )
        rascunho.notificacoes.unshift({
          id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          documentoId: pedido.id,
          documentoNumero: pedido.numero,
          tipoEvento: 'criacao',
          data: new Date().toISOString(),
          destinatario: rascunho.configuracoes.emailGestor,
          assunto: `Novo pedido ${numero} a partir do orçamento ${origem.numero}`,
          corpo: `O orçamento ${origem.numero} foi convertido no pedido ${numero} e aguarda a análise do gestor.`,
          status: 'e-mail pretendido',
        })
        criado = rascunho.documentos.find((d) => d === pedido) ?? pedido
      })
      return criado ?? pedido
    }
    return {
      vendedor,
      produtos,
      clientes,
      documentos,
      avisos,
      tabelas: banco.tabelas.filter((tabela) => tabela.ativo),
      condicoes: banco.condicoes.filter((condicao) => condicao.ativo),
      configuracaoComercial: {
        pisoNegociacaoPercentual: banco.configuracoes.pisoNegociacaoPercentual,
        limiteBonificacao: banco.configuracoes.limiteBonificacao,
      },
      criarDocumento,
      editarDocumento,
      converterEmPedido,
    }
  }, [banco, sessao, atualizarBanco, criarDocumento, editarDocumento])
}

export const useSolar = (): ContextoSolar => {
  const contexto = useContext(SolarContext)
  if (!contexto) throw new Error('useSolar deve ser usado dentro de <SolarProvider>.')
  return contexto
}
