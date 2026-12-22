import pb from '@/lib/pocketbase/client'
import type {
  Aviso,
  Cliente,
  Configuracoes,
  Documento,
  GrupoFilho,
  Lead,
  Notificacao,
  PoliticaComissao,
  Produto,
  TabelaPreco,
  Unidade,
  Vendedor,
} from '@/types'
import type { CondicaoPagamento } from '@/types'
import type { RecordModel } from 'pocketbase'

/**
 * Camada de dados PocketBase ↔ tipos do Portal Solar.
 * Chaves de negócio são texto livre (ex.: clienteId guarda o `codigo` do cliente),
 * seguindo exatamente as convenções do seed. Campos json podem chegar já
 * parseados (objeto/array) OU como string crua — os helpers tratam os dois.
 */

export interface SolarData {
  produtos: Produto[]
  clientes: Cliente[]
  vendedores: Vendedor[]
  politicas: PoliticaComissao[]
  gruposFilhos: GrupoFilho[]
  condicoes: CondicaoPagamento[]
  documentos: Documento[]
  leads: Lead[]
  notificacoes: Notificacao[]
  avisos: Aviso[]
  configuracoes: Configuracoes
  sequencias: { orcamento: number; pedido: number; bonificacao: number }
  /** Tabelas de preço lidas da coleção tabelasPreco (ordenadas por `ordem`). */
  tabelas: TabelaPreco[]
  /** Id do registro singleton de configurações (usado nas atualizações). */
  configId?: string
}

const texto = (valor: unknown, padrao = ''): string =>
  typeof valor === 'string' ? valor : valor == null ? padrao : String(valor)

const numero = (valor: unknown, padrao = 0): number =>
  typeof valor === 'number' && Number.isFinite(valor) ? valor : padrao

const bool = (valor: unknown, padrao = false): boolean =>
  typeof valor === 'boolean' ? valor : padrao

const json = <T>(valor: unknown, padrao: T): T => {
  // PocketBase devolve campos json JÁ parseados (array/objeto); só interpreta string crua
  if (valor == null || valor === '') return padrao
  if (typeof valor !== 'string') return valor as T
  if (!valor.trim()) return padrao
  try {
    return JSON.parse(valor) as T
  } catch {
    return padrao
  }
}

const dataIso = (valor: unknown): string => {
  if (typeof valor === 'string' && valor) {
    // campos date do PocketBase podem vir como "2006-01-02 15:04:05.000Z"
    const convertido = new Date(valor.replace(' ', 'T'))
    if (!Number.isNaN(convertido.getTime())) return convertido.toISOString()
    return valor
  }
  return new Date().toISOString()
}

/**
 * Lê TODAS as páginas de uma coleção (paginação expandida, 200 por página).
 * - desempate por id: sort só por campo (ex. -created) agrupa registros criados
 *   no mesmo milissegundo (importação CSV em lote) e o OFFSET pula linhas —
 *   com `-created,id` cada página é determinística e não há buracos;
 * - para quando uma página volta incompleta OU sem itens novos (defesa contra
 *   empate de contagem: itens duplicados entre páginas não devem travar o loop);
 * - deduplifica por id no final, porque itens repetidos entre páginas não podem
 *   vazar para a listagem (é ele que alimenta busca, categoria e exportação).
 */
export const listarTudo = async <T>(
  colecao: string,
  mapear: (r: RecordModel) => T,
  filtro?: string,
  ordenar?: string,
): Promise<T[]> => {
  const acumulado: T[] = []
  const vistos = new Set<string>()
  const acumular = (resultado: { items: RecordModel[] }) => {
    for (const item of resultado.items) {
      if (vistos.has(item.id)) continue
      vistos.add(item.id)
      acumulado.push(mapear(item))
    }
  }
  const opcoes = {
    filter: filtro,
    // desempate por id: cada página é determinística (sem buracos/itens repetidos
    // entre páginas quando registros empatam no sort)
    sort: ordenar ? `${ordenar},id` : 'id',
  }
  // página 1 primeiro: dela sai o total de páginas; as DEMAIS vão em PARALELO
  // (antes eram em série — ~5 round-trips só o catálogo de produtos atrasava o
  // primeiro desenho da página de categoria)
  const primeira = await pb.collection(colecao).getList(1, 200, opcoes)
  acumular(primeira)
  const totalPaginas = Math.ceil(primeira.totalItems / 200)
  if (totalPaginas > 1) {
    const restantes = await Promise.all(
      Array.from({ length: totalPaginas - 1 }, (_, i) =>
        pb.collection(colecao).getList(i + 2, 200, opcoes),
      ),
    )
    for (const pagina of restantes) acumular(pagina)
  }
  return acumulado
}

const lista = listarTudo

/**
 * Sessão PocketBase ANTES de ler (v0.0.112): as coleções do painel têm regras
 * `list: @request.auth.id != ''` (migration 0001). Leitura anônima NÃO devolve
 * 403 — devolve **200 com totalItems 0** — e as telas desenhavam "zero
 * registros" sem erro e sem carregando (o caso dos Clientes: só produtos,
 * grupos e tabelas — coleções públicas — tinham dados). Com `obrigatorio`,
 * a falha de autenticação PROPAGA: a tela cai no estado 'erro' com a mensagem
 * real e "Tentar novamente"; sem ele (catálogo público), a leitura segue
 * mesmo sem sessão — o site público não pode depender da rota de serviço.
 */
async function garantirLeitura(obrigatorio: boolean): Promise<void> {
  if (!obrigatorio) return
  // A sessão vive no pb.authStore (persistida no login). Leituras protegidas
  // sem sessão devolvem 200 com lista vazia — então, com `obrigatorio`, sem
  // sessão é erro: propaga estado 'erro' na tela em vez de "zero registros".
  if (!pb.authStore.isValid) {
    throw new Error('Sessão expirada — recarregue a página (F5) e faça login novamente.')
  }
  // Token presente mas possivelmente vencido: valida/renova (authRefresh).
  // NUNCA limpa o authStore aqui — só 401/403 propagam como erro de tela.
  try {
    await pb.collection('users').authRefresh()
  } catch (e) {
    throw e instanceof Error && e.message
      ? e
      : new Error('Sessão expirada — recarregue a página (F5) e faça login novamente.')
  }
}

export const mapearProduto = (r: RecordModel): Produto => ({
  id: r.id,
  codigo: texto(r.codigo),
  descricao: texto(r.descricao),
  observacao: texto(r.observacao),
  marca: texto(r.marca),
  custo: numero(r.custo),
  unidade: (texto(r.unidade, 'UN') || 'UN') as Unidade,
  multiploVenda: numero(r.multiploVenda, 1),
  pesoUnitario: numero(r.pesoUnitario),
  // embalagem: campos novos (migration 0015) — registro antigo sem o campo, ou
  // vazio/zero, vira undefined e a tela não mostra nada
  quantidadePorCaixa: numero(r.quantidadePorCaixa) > 0 ? numero(r.quantidadePorCaixa) : undefined,
  quantidadePorPallet:
    numero(r.quantidadePorPallet) > 0 ? numero(r.quantidadePorPallet) : undefined,
  refFornecedor: texto(r.refFornecedor),
  precoOferta: r.precoOferta == null ? undefined : numero(r.precoOferta),
  grupoPai: texto(r.grupoPai),
  grupoFilho: texto(r.grupoFilho),
  imagem: texto(r.imagem),
  // imagemArquivo é campo file nativo (foto hospedada no nosso banco). Expo-la
  // como URL pública + thumb 320px (listagens); `imagem` (URL externa) segue
  // como fallback quando não há arquivo — ver lib/imagens-produto.ts.
  imagemArquivo: r.imagemArquivo ? String(r.imagemArquivo) : undefined,
  imagemUrl: r.imagemArquivo ? pb.files.getURL(r, String(r.imagemArquivo)) : undefined,
  imagemThumbUrl: r.imagemArquivo
    ? pb.files.getURL(r, String(r.imagemArquivo), { thumb: '320x0' })
    : undefined,
  ativo: bool(r.ativo, true),
  criadoEm: dataIso(r.criadoEm ?? r.created),
})

export const mapearCliente = (r: RecordModel): Cliente => ({
  id: r.id,
  codigo: texto(r.codigo),
  fantasia: texto(r.fantasia),
  razaoSocial: texto(r.razaoSocial),
  cnpjCpf: texto(r.cnpjCpf),
  endereco: texto(r.endereco),
  numero: texto(r.numero),
  bairro: texto(r.bairro),
  cidade: texto(r.cidade),
  uf: texto(r.uf),
  cep: texto(r.cep),
  regiao: texto(r.regiao),
  vendedorPrincipal: texto(r.vendedorPrincipal),
  whatsapp: texto(r.whatsapp),
  nomeComprador: texto(r.nomeComprador),
  nomeDono: texto(r.nomeDono),
  email: texto(r.email) || undefined,
  condicaoPagamentoId: texto(r.condicaoPagamentoId) || undefined,
  observacoes: texto(r.observacoes) || undefined,
  cadastradoPor: (texto(r.cadastradoPor) || undefined) as Cliente['cadastradoPor'],
  cadastradoPorNome: texto(r.cadastradoPorNome) || undefined,
  cadastradoEm: r.cadastradoEm ? dataIso(r.cadastradoEm) : undefined,
})

export const mapearVendedor = (r: RecordModel): Vendedor => ({
  id: r.id,
  nome: texto(r.nome),
  politicaComissaoId: texto(r.politicaComissaoId),
  contato: texto(r.contato),
  email: texto(r.email),
  usuario: texto(r.usuario),
  senhaHash: texto(r.senhaHash),
  ativo: bool(r.ativo, true),
  comissionaBonificacao: bool(r.comissionaBonificacao),
  metaMensal: numero(r.metaMensal),
})

export const mapearPolitica = (r: RecordModel): PoliticaComissao => ({
  id: r.id,
  nome: texto(r.nome),
  tipo: texto(r.tipo, 'fixa_venda') as PoliticaComissao['tipo'],
  percentualFixo: r.percentualFixo == null ? undefined : numero(r.percentualFixo),
  percTabela1: r.percTabela1 == null ? undefined : numero(r.percTabela1),
  percTabela2: r.percTabela2 == null ? undefined : numero(r.percTabela2),
  percTabela3: r.percTabela3 == null ? undefined : numero(r.percTabela3),
  // percTabelas: json { idDaTabela: % } — PocketBase pode devolver objeto parseado ou string crua
  percTabelas: json<Record<string, number>>(r.percTabelas, {}),
  ativo: bool(r.ativo, true),
  vigenciaInicio: texto(r.vigenciaInicio),
})

export const mapearTabelaPreco = (r: RecordModel): TabelaPreco => ({
  id: r.id,
  nome: texto(r.nome),
  margem: numero(r.margem),
  // faixas/margensGrupo: json já parseado (array/objeto) ou string crua — json() trata ambos
  faixas: (json<TabelaPreco['faixas']>(r.faixas, []) ?? []) as TabelaPreco['faixas'],
  margensGrupo: (json<TabelaPreco['margensGrupo']>(r.margensGrupo, {}) ??
    {}) as TabelaPreco['margensGrupo'],
  ativo: bool(r.ativo, true),
  ordem: numero(r.ordem),
  legado: texto(r.legado) || undefined,
})

export const mapearGrupo = (r: RecordModel): GrupoFilho => ({
  id: r.id,
  nome: texto(r.nome),
  grupoPai: texto(r.grupoPai),
  percentualComissao: r.percentualComissao == null ? null : numero(r.percentualComissao),
  ordemExibicao: numero(r.ordemExibicao),
  ativo: bool(r.ativo, true),
  // imagem é campo file nativo: exposto como URL pública do PocketBase (padrão da logo)
  imagem: r.imagem ? String(r.imagem) : undefined,
  imagemUrl: r.imagem ? pb.files.getURL(r, String(r.imagem)) : undefined,
})

export const mapearCondicao = (r: RecordModel): CondicaoPagamento => ({
  id: r.id,
  nome: texto(r.nome),
  prazoDias: numero(r.prazoDias),
  parcelas: numero(r.parcelas, 1),
  descontoPercentual: numero(r.descontoPercentual),
  ativo: bool(r.ativo, true),
  observacoes: texto(r.observacoes),
  // acréscimo financeiro (0/ausente = sem acréscimo; 'fixo' quando vazio =
  // comportamento de condição sem modo configurado — não soma no mensal)
  acrescimoPercentual: r.acrescimoPercentual == null ? 0 : numero(r.acrescimoPercentual),
  acrescimoModo: (texto(r.acrescimoModo) || 'fixo') as CondicaoPagamento['acrescimoModo'],
})

export const mapearDocumento = (r: RecordModel): Documento => ({
  id: r.id,
  numero: texto(r.numero),
  tipo: texto(r.tipo) as Documento['tipo'],
  status: texto(r.status) as Documento['status'],
  dataCriacao: dataIso(r.dataCriacao ?? r.created),
  clienteId: texto(r.clienteId),
  vendedorId: texto(r.vendedorId),
  tabelaPreco: texto(r.tabelaPreco, '1'),
  tabelaPrecoId: texto(r.tabelaPrecoId) || undefined,
  condicaoPagamentoId: texto(r.condicaoPagamentoId),
  itens: (() => {
    const lidos = json<Documento['itens']>(r.itens, [])
    return Array.isArray(lidos) ? lidos : []
  })(),
  subtotal: numero(r.subtotal),
  descontoGeral: numero(r.descontoGeral),
  acrescimoGeral: numero(r.acrescimoGeral),
  total: numero(r.total),
  observacoes: texto(r.observacoes),
  justificativa: texto(r.justificativa) || undefined,
  origemBonificacao: texto(r.origemBonificacao) || undefined,
  pedidoOrigem: texto(r.pedidoOrigem) || undefined,
  comissaoSnapshot: json<Documento['comissaoSnapshot']>(r.comissaoSnapshot, undefined) || undefined,
  // resumo detalhado (item a item) do que o gestor alterou ao aprovar/devolver
  mensagemGestor: texto(r.mensagemGestor) || undefined,
  // snapshot item a item das alterações do gestor (qtde, preço, prazo, totais)
  alteracoesGestor: json<Documento['alteracoesGestor']>(r.alteracoesGestor, undefined) || undefined,
  // snapshot do acréscimo financeiro aplicado na emissão (json já parseado)
  acrescimoFinanceiro:
    json<Documento['acrescimoFinanceiro']>(r.acrescimoFinanceiro, undefined) || undefined,
})

export const mapearLead = (r: RecordModel): Lead => ({
  id: r.id,
  data: dataIso(r.data ?? r.created),
  nome: texto(r.nome),
  empresa: texto(r.empresa),
  cnpjCpf: texto(r.cnpjCpf),
  telefone: texto(r.telefone),
  email: texto(r.email),
  mensagem: texto(r.mensagem),
  produtoCodigo: texto(r.produtoCodigo) || undefined,
  status: (texto(r.status, 'novo') || 'novo') as Lead['status'],
})

export const mapearNotificacao = (r: RecordModel): Notificacao => ({
  id: r.id,
  documentoId: texto(r.documentoId),
  documentoNumero: texto(r.documentoNumero),
  tipoEvento: texto(r.tipoEvento, 'manual') as Notificacao['tipoEvento'],
  data: dataIso(r.created),
  destinatario: texto(r.destinatario),
  assunto: texto(r.assunto),
  corpo: texto(r.corpo),
  status: texto(r.status, 'e-mail pretendido'),
})

export const mapearAviso = (r: RecordModel): Aviso => ({
  id: r.id,
  vendedorId: texto(r.vendedorId),
  vendedorNome: texto(r.vendedorNome),
  documentoId: texto(r.documentoId) || undefined,
  documentoNumero: texto(r.documentoNumero) || undefined,
  assunto: texto(r.assunto) || undefined,
  mensagem: texto(r.mensagem),
  lida: bool(r.lida),
  data: dataIso(r.created),
})

export const mapearConfiguracoes = (r: RecordModel): Configuracoes => ({
  nomeFantasia: texto(r.nomeFantasia),
  razaoSocial: texto(r.razaoSocial),
  cnpj: texto(r.cnpj),
  // logoArquivo é campo file nativo: exposto como URL pública do PocketBase;
  // `logo` (url legado) fica como fallback quando preenchido.
  logo: texto(r.logo) || (r.logoArquivo ? pb.files.getURL(r, String(r.logoArquivo)) : undefined),
  logoArquivo: r.logoArquivo ? String(r.logoArquivo) : undefined,
  corPrimaria: texto(r.corPrimaria, '#0F2A47'),
  corAcento: texto(r.corAcento, '#EA580C'),
  telefones: texto(r.telefones),
  whatsapp: texto(r.whatsapp),
  emailGestor: texto(r.emailGestor),
  endereco: texto(r.endereco),
  numero: texto(r.numero),
  bairro: texto(r.bairro),
  cidade: texto(r.cidade),
  uf: texto(r.uf),
  cep: texto(r.cep),
  heroTitulo: texto(r.heroTitulo),
  heroSubtitulo: texto(r.heroSubtitulo),
  instagram: texto(r.instagram),
  facebook: texto(r.facebook),
  avisoTopo: texto(r.avisoTopo),
  textoRodape: texto(r.textoRodape),
  margemMinima: numero(r.margemMinima),
  pisoNegociacaoPercentual: numero(r.pisoNegociacaoPercentual),
  limiteBonificacao: numero(r.limiteBonificacao),
  diasSemCompra: numero(r.diasSemCompra),
})

const CONFIGURACOES_VAZIAS: Configuracoes = {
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
}

/** Carrega tudo que o portal usa em chamadas paginadas paralelas. */
export async function carregarTudo(): Promise<SolarData> {
  // recarregar() (pós-gravação) e o boot antigo leem TODAS as coleções —
  // a maioria protegida: sem sessão, vinham vazias em silêncio
  await garantirLeitura(true)
  const [
    produtos,
    clientes,
    vendedores,
    politicas,
    gruposFilhos,
    condicoes,
    documentos,
    leads,
    notificacoes,
    avisos,
    tabelas,
    configRegistros,
  ] = await Promise.all([
    lista('produtos', mapearProduto, undefined, '-created'),
    lista('clientes', mapearCliente, undefined, '-created'),
    lista('vendedores', mapearVendedor, undefined, '-created'),
    lista('politicasComissao', mapearPolitica, undefined, '-created'),
    lista('gruposFilhos', mapearGrupo, undefined, 'ordemExibicao'),
    lista('condicoesPagamento', mapearCondicao, undefined, 'prazoDias'),
    lista('documentos', mapearDocumento, undefined, '-created'),
    lista('leads', mapearLead, undefined, '-created'),
    lista('notificacoes', mapearNotificacao, undefined, '-created'),
    lista('avisos', mapearAviso, undefined, '-created'),
    lista('tabelasPreco', mapearTabelaPreco, undefined, 'ordem'),
    pb.collection('configuracoesSite').getList(1, 1),
  ])
  const configRegistro = configRegistros.items[0]
  return {
    tabelas,
    produtos,
    clientes,
    vendedores,
    politicas,
    gruposFilhos,
    condicoes,
    documentos,
    leads,
    notificacoes,
    avisos,
    configuracoes: configRegistro ? mapearConfiguracoes(configRegistro) : CONFIGURACOES_VAZIAS,
    sequencias: {
      orcamento: numero(configRegistro?.sequenciaOrcamento, 0),
      pedido: numero(configRegistro?.sequenciaPedido, 0),
      bonificacao: numero(configRegistro?.sequenciaBonificacao, 0),
    },
    configId: configRegistro?.id,
  }
}

export type SolarDataComId = SolarData

/** Coleções secundárias carregáveis sob demanda (nome lógico → chave em SolarData). */
export type ColecaoSecundaria =
  | 'clientes'
  | 'vendedores'
  | 'politicas'
  | 'condicoes'
  | 'documentos'
  | 'leads'
  | 'notificacoes'
  | 'avisos'
  | 'tabelas'

const FONTES_SECUNDARIAS: Record<ColecaoSecundaria, () => Promise<unknown[]>> = {
  clientes: () => lista('clientes', mapearCliente, undefined, '-created'),
  vendedores: () => lista('vendedores', mapearVendedor, undefined, '-created'),
  politicas: () => lista('politicasComissao', mapearPolitica, undefined, '-created'),
  condicoes: () => lista('condicoesPagamento', mapearCondicao, undefined, 'prazoDias'),
  documentos: () => lista('documentos', mapearDocumento, undefined, '-created'),
  leads: () => lista('leads', mapearLead, undefined, '-created'),
  notificacoes: () => lista('notificacoes', mapearNotificacao, undefined, '-created'),
  avisos: () => lista('avisos', mapearAviso, undefined, '-created'),
  tabelas: () => lista('tabelasPreco', mapearTabelaPreco, undefined, 'ordem'),
}

/**
 * Carrega UMA coleção secundária sob demanda (lista completa, paginação
 * paralela de listarTudo). O chamador (SolarStore) mantém o cache em memória,
 * deduplica chamadas concorrentes e invalida na gravação.
 */
export async function carregarColecaoSecundaria<C extends ColecaoSecundaria>(
  colecao: C,
): Promise<SolarData[C]> {
  // fase 2 do boot e telas sob demanda passam aqui: clientes, documentos etc.
  // são protegidos por regra de list — sessão obrigatória antes do primeiro
  // getList, senão 200 vazio (bug da área restrita sem dados, v0.0.112)
  await garantirLeitura(true)
  const itens = (await FONTES_SECUNDARIAS[colecao]()) as unknown as SolarData[C]
  return itens
}

/**
 * Carrega SÓ o catálogo (produtos + grupos de produtos) — fase 1 da
 * revalidação em fases do boot: é o que a home e a página de categoria
 * mostram, e é o que mais demora (produtos paginados em ~1000 itens).
 * As demais coleções seguem na fase 2 (carregarTudo).
 */
export async function carregarProdutosEGrupos(precisaTabelas = true): Promise<SolarData> {
  // fase 1: o catálogo (produtos/grupos/tabelas) é público e o site NÃO pode
  // depender da sessão — auth aqui é best-effort, só para a lista de
  // vendedores (usada no login) sair completa
  await garantirLeitura(false)
  const [produtos, gruposFilhos, tabelas, vendedores, configRegistros] = await Promise.all([
    lista('produtos', mapearProduto, undefined, '-created'),
    lista('gruposFilhos', mapearGrupo, undefined, 'ordemExibicao'),
    // tabelas SÓ na fase 1 quando o cache não as trouxe (primeira visita);
    // no retorno com cache elas já vieram do localStorage — pular aqui evita
    // baixar (e renderizar) o catálogo INTEIRO de novo na fase 2
    precisaTabelas ? lista('tabelasPreco', mapearTabelaPreco, undefined, 'ordem') : [],
    // vendedores: coleção pequena, o LOGIN precisa dela na fase 1 (a fase sob
    // demanda só roda quando uma tela que usa vendedores abre)
    lista('vendedores', mapearVendedor, undefined, '-created'),
    pb.collection('configuracoesSite').getList(1, 1),
  ])
  const configRegistro = configRegistros.items[0]
  return {
    produtos,
    gruposFilhos,
    tabelas,
    vendedores,
    configuracoes: configRegistro ? mapearConfiguracoes(configRegistro) : CONFIGURACOES_VAZIAS,
    sequencias: {
      orcamento: numero(configRegistro?.sequenciaOrcamento, 0),
      pedido: numero(configRegistro?.sequenciaPedido, 0),
      bonificacao: numero(configRegistro?.sequenciaBonificacao, 0),
    },
    // faltam as coleções secundárias: vazias aqui, chegam SOB DEMANDA (hook
    // useColecoes de cada tela) — nada mais é baixado no boot além disto
    clientes: [],
    politicas: [],
    condicoes: [],
    documentos: [],
    leads: [],
    notificacoes: [],
    avisos: [],
    configId: configRegistro?.id,
  }
}
