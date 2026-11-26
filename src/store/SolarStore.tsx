import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { ClientResponseError } from 'pocketbase'
import pb from '@/lib/pocketbase/client'
import {
  carregarTudo,
  mapearAviso,
  mapearLead,
  mapearNotificacao,
  type SolarData,
} from '@/lib/pb-data'
import { calcularPreco, comissaoDoDocumento } from '@/lib/comissao'
import { somenteDigitos } from '@/lib/format'
import type {
  Aviso,
  Cliente,
  CondicaoPagamento,
  Configuracoes,
  Documento,
  GrupoFilho,
  Lead,
  Notificacao,
  PoliticaComissao,
  Produto,
  ProdutoVendedor,
  Sessao,
  SolarDatabase,
  StatusDocumento,
  TabelaPreco,
  Vendedor,
} from '@/types'

const DURACAO_SESSAO_MS = 8 * 3600000

export const CONFIG_PADRAO: Configuracoes = {
  nomeFantasia: 'Solar Atacado da Construção',
  razaoSocial: 'Solar Distribuidora de Materiais de Construção Ltda.',
  cnpj: '12.345.678/0001-90',
  corPrimaria: '#0F2A47',
  corAcento: '#EA580C',
  telefones: '(19) 3512-4400 · (19) 3512-4401',
  whatsapp: '5519999994400',
  emailGestor: 'gestor@solaratacado.com.br',
  endereco: 'Rodovia dos Bandeirantes, km 72',
  numero: '1000',
  bairro: 'Distrito Industrial',
  cidade: 'Campinas',
  uf: 'SP',
  cep: '13054-000',
  heroTitulo: 'A força que abastece a sua obra',
  heroSubtitulo:
    'Mix completo, grandes marcas e atendimento consultivo para lojas, construtoras e profissionais.',
  instagram: 'https://instagram.com/solaratacado',
  facebook: 'https://facebook.com/solaratacado',
  avisoTopo: 'Atendimento B2B em todo o interior de São Paulo · Fale com seu vendedor',
  textoRodape: 'Distribuição profissional com agilidade, confiança e parceria de verdade.',
  margemMinima: 15,
  pisoNegociacaoPercentual: 8,
  limiteBonificacao: 1500,
  diasSemCompra: 60,
}

const BANCO_VAZIO: SolarData = {
  produtos: [],
  clientes: [],
  vendedores: [],
  politicas: [],
  gruposFilhos: [],
  condicoes: [],
  documentos: [],
  leads: [],
  notificacoes: [],
  avisos: [],
  configuracoes: CONFIG_PADRAO,
  sequencias: { orcamento: 0, pedido: 0, bonificacao: 0 },
  tabelas: [],
}

/** Preços por tabela calculados a partir do custo + margem (grupo → global) de cada tabela. */
export const produtosSegurosParaVendedor = (dados: {
  produtos: SolarData['produtos']
  tabelas: SolarData['tabelas']
}): ProdutoVendedor[] =>
  dados.produtos
    .filter((produto) => produto.ativo)
    .map((produto) => {
      const { custo, precoOferta, ...resto } = produto
      void custo
      void precoOferta
      const precos: Record<string, number> = {}
      for (const tabela of dados.tabelas) precos[tabela.id] = calcularPreco(produto, tabela)
      return { ...resto, precos }
    })

/** Alias do gerador de catálogo do vendedor (nome usado nas páginas). */
export const produtosVendedorDe = produtosSegurosParaVendedor

const mensagemErroInterno = (e: unknown) => {
  if (e instanceof ClientResponseError) {
    if (e.status === 400) {
      const dados = e.response as { message?: string; data?: Record<string, { message?: string }> }
      const campo = dados.data ? Object.values(dados.data)[0]?.message : undefined
      return campo ? `${campo}.` : `${dados.message ?? 'Dados inválidos'}.`
    }
    if (e.status === 404) return 'Serviço não encontrado. Verifique a conexão com o banco.'
    if (e.status === 0) return 'Sem conexão com o banco de dados. Tente novamente.'
    return e.message || 'Erro inesperado no banco.'
  }
  return e instanceof Error ? e.message : 'Erro inesperado.'
}
export const mensagemErro = mensagemErroInterno

interface SolarContextValue {
  banco: SolarData
  carregando: boolean
  erroCarregamento: string
  recarregar: () => void
  sessao: Sessao | null
  produtosVendedor: ProdutoVendedor[]
  atualizarBanco: (mutador: (rascunho: SolarData) => void | Promise<void>) => Promise<void>
  login: (
    usuario: string,
    senha: string,
    lembrar: boolean,
  ) => Promise<{ ok: boolean; mensagem: string; sessao?: Sessao }>
  logout: () => void
  criarLead: (lead: Omit<Lead, 'id' | 'data' | 'status'>) => Promise<Lead>
  criarDocumento: (
    documento: Omit<Documento, 'id' | 'numero' | 'dataCriacao' | 'comissaoSnapshot'>,
  ) => Promise<Documento>
  /** Edita um orçamento ainda aberto (não convertido em pedido) no MESMO registro. */
  editarDocumento: (
    documentoId: string,
    campos: Omit<
      Documento,
      'id' | 'numero' | 'dataCriacao' | 'tipo' | 'comissaoSnapshot' | 'origemBonificacao'
    >,
  ) => Promise<Documento>
  /** CRUD de tabelas de preço (coleção tabelasPreco): grava ou cria pelo id; '' cria novo. */
  salvarTabelaPreco: (tabela: Partial<TabelaPreco> & { nome: string }) => Promise<void>
  excluirTabelaPreco: (tabelaId: string) => Promise<void>
  converterEmPedido: (documentoId: string) => Promise<Documento>
  alterarStatusDocumento: (documentoId: string, status: StatusDocumento) => Promise<void>
  notificarDocumento: (
    documentoId: string,
    evento?: Notificacao['tipoEvento'],
  ) => Promise<Notificacao>
  enviarAviso: (aviso: {
    assunto?: string
    mensagem: string
    documentoId?: string
    documentoNumero?: string
  }) => Promise<Aviso>
  marcarAvisoLido: (avisoId: string) => Promise<void>
  salvarPolitica: (politica: Partial<PoliticaComissao> & { nome: string }) => Promise<void>
  salvarLogo: (arquivo: File | null) => Promise<void>
  /** Upload (File) ou remoção (null) da imagem de um grupo, como arquivo nativo do PocketBase. */
  salvarImagemGrupo: (grupoId: string, arquivo: File | null) => Promise<void>
}

const SolarContext = createContext<SolarContextValue | null>(null)

const numeroDocumento = (tipo: Documento['tipo'], sequencia: number) => {
  const prefixos = { orcamento: 'ORC', pedido: 'PED', bonificacao: 'BON' }
  return `${prefixos[tipo]}-${String(sequencia).padStart(4, '0')}`
}

export function SolarProvider({ children }: { children: React.ReactNode }) {
  const [dados, setDados] = useState<SolarData | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [erroCarregamento, setErroCarregamento] = useState('')
  const [sessao, setSessao] = useState<Sessao | null>(() => {
    try {
      if (!pb.authStore.isValid) return null
      const modelo = pb.authStore.record
      if (!modelo) return null
      return {
        perfil: perfilDe(modelo.email),
        usuarioId: modelo.id,
        nome: String(modelo.name || modelo.email || ''),
        expiraEm: Date.now() + DURACAO_SESSAO_MS,
      }
    } catch {
      return null
    }
  })
  const recarregarToken = useRef(0)

  const carregar = useCallback(async () => {
    setCarregando(true)
    setErroCarregamento('')
    try {
      setDados(await carregarTudo())
    } catch (e) {
      setErroCarregamento(mensagemErroInterno(e))
    } finally {
      setCarregando(false)
    }
  }, [])

  useEffect(() => {
    carregar()
  }, [carregar])

  // mantém cores da marca em sincronia com as configurações do banco
  useEffect(() => {
    if (!dados) return
    document.documentElement.style.setProperty('--brand-primary', dados.configuracoes.corPrimaria)
    document.documentElement.style.setProperty('--brand-accent', dados.configuracoes.corAcento)
  }, [dados])

  // sessão: watcher do authStore do PocketBase + expiração visual de 8h
  useEffect(() => {
    const remover = pb.authStore.onChange(() => {
      if (!pb.authStore.isValid) {
        setSessao(null)
        return
      }
      const modelo = pb.authStore.record
      if (!modelo) return setSessao(null)
      setSessao({
        perfil: perfilDe(modelo.email),
        usuarioId: modelo.id,
        nome: String(modelo.name || modelo.email || ''),
        expiraEm: Date.now() + DURACAO_SESSAO_MS,
      })
    })
    return remover
  }, [])

  useEffect(() => {
    if (!sessao) return
    const intervalo = window.setInterval(() => {
      if (sessao.expiraEm <= Date.now()) {
        pb.authStore.clear()
        setSessao(null)
      }
    }, 30000)
    return () => window.clearInterval(intervalo)
  }, [sessao])

  const recarregar = useCallback(() => {
    recarregarToken.current += 1
    carregar()
  }, [carregar])

  const login = useCallback(async (usuario: string, senha: string, lembrar: boolean) => {
    const usuarioLimpo = usuario.trim().toLowerCase()
    void lembrar
    try {
      const email = usuarioLimpo.includes('@') ? usuarioLimpo : `${usuarioLimpo}@solar.demo`
      const autenticacao = await pb.collection('users').authWithPassword(email, senha)
      const modelo = autenticacao.record
      return {
        ok: true,
        mensagem: 'Login realizado com sucesso.',
        sessao: {
          perfil: perfilDe(modelo.email),
          usuarioId: modelo.id,
          nome: String(modelo.name || modelo.email || ''),
          expiraEm: Date.now() + DURACAO_SESSAO_MS,
        },
      }
    } catch (e) {
      return {
        ok: false,
        mensagem:
          e instanceof ClientResponseError && e.status === 400
            ? 'Usuário ou senha inválidos. Confira os dados e tente novamente.'
            : mensagemErroInterno(e),
      }
    }
  }, [])

  const logout = useCallback(() => {
    pb.authStore.clear()
    setSessao(null)
  }, [])

  const resolverVendedor = () => {
    const modelo = pb.authStore.record
    if (!modelo) return undefined
    return dados?.vendedores.find((v) => v.email === modelo.email)
  }

  const criarLead = useCallback(
    async (campos: Omit<Lead, 'id' | 'data' | 'status'>) => {
      const registro = await pb.collection('leads').create({
        nome: campos.nome,
        empresa: campos.empresa,
        cnpjCpf: campos.cnpjCpf,
        telefone: campos.telefone,
        email: campos.email,
        mensagem: campos.mensagem,
        produtoCodigo: campos.produtoCodigo ?? '',
        status: 'novo',
        data: new Date().toISOString(),
      })
      recarregar()
      return mapearLead(registro)
    },
    [recarregar],
  )

  const registrarNotificacao = useCallback(
    async (documento: Documento, evento: Notificacao['tipoEvento']) => {
      const cliente = dados?.clientes.find((item) => item.codigo === documento.clienteId)
      const assunto = `${documento.numero} — ${evento === 'mudanca_status' ? `status ${documento.status}` : 'novo documento'}`
      const corpo = `Olá, gestor.\n\nO documento ${documento.numero} (${documento.tipo}) de ${cliente?.fantasia ?? documento.clienteId} está com status ${documento.status}.\nTotal registrado: ${documento.total.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}.\n\nPortal Solar Atacado da Construção.`
      const registro = await pb.collection('notificacoes').create({
        documentoId: documento.id,
        documentoNumero: documento.numero,
        tipoEvento: evento,
        destinatario: dados?.configuracoes.emailGestor ?? '',
        assunto,
        corpo,
        status: 'e-mail pretendido',
      })
      return mapearNotificacao(registro)
    },
    [dados],
  )

  const criarDocumento = useCallback(
    async (campos: Omit<Documento, 'id' | 'numero' | 'dataCriacao' | 'comissaoSnapshot'>) => {
      if (!dados) throw new Error('Base ainda carregando, tente de novo.')
      const chave = campos.tipo
      const config = dados.configId
        ? await pb.collection('configuracoesSite').getOne(dados.configId)
        : null
      const sequencia = (dados.sequencias[chave] ?? 0) + 1
      const documento: Documento = {
        ...campos,
        id: '',
        numero: numeroDocumento(campos.tipo, sequencia),
        dataCriacao: new Date().toISOString(),
      }
      const comissao = comissaoDoDocumento(
        documento,
        dados.produtos,
        dados.vendedores,
        dados.politicas,
        dados.tabelas,
        dados.gruposFilhos,
      )
      if (comissao.bloqueio) throw new Error(comissao.bloqueio)
      documento.comissaoSnapshot = comissao

      if (documento.tipo === 'bonificacao') {
        if (!documento.justificativa?.trim())
          throw new Error('Informe a justificativa obrigatória da bonificação.')
        const valorConcedido = documento.itens.reduce(
          (soma, item) =>
            soma + Math.max(0, item.precoTabela - item.precoNegociado) * item.quantidade,
          0,
        )
        if (valorConcedido > dados.configuracoes.limiteBonificacao) {
          throw new Error(
            `A bonificação de ${valorConcedido.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} excede o limite de ${dados.configuracoes.limiteBonificacao.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}.`,
          )
        }
      }

      // tabelaPrecoId: id do registro da tabela padrão do documento (legado 1|2|3
      // quando os itens usam as tabelas antigas); itens guardam a tabela da linha.
      const tabelaPadrao =
        dados.tabelas.find((t) => t.id === documento.tabelaPreco) ??
        dados.tabelas.find((t) => t.legado === documento.tabelaPreco)
      const registro = await pb.collection('documentos').create({
        numero: documento.numero,
        tipo: documento.tipo,
        status: documento.status,
        dataCriacao: documento.dataCriacao,
        clienteId: documento.clienteId,
        vendedorId: documento.vendedorId,
        tabelaPreco: documento.tabelaPreco,
        tabelaPrecoId: documento.tabelaPrecoId ?? tabelaPadrao?.id ?? '',
        condicaoPagamentoId: documento.condicaoPagamentoId,
        itens: JSON.stringify(documento.itens),
        subtotal: documento.subtotal,
        descontoGeral: documento.descontoGeral,
        acrescimoGeral: documento.acrescimoGeral,
        total: documento.total,
        observacoes: documento.observacoes,
        justificativa: documento.justificativa ?? '',
        origemBonificacao: documento.origemBonificacao ?? '',
        pedidoOrigem: documento.pedidoOrigem ?? '',
        comissaoSnapshot: JSON.stringify(documento.comissaoSnapshot),
      })
      // persiste a sequência junto às configurações do site
      if (config) {
        const campo =
          chave === 'orcamento'
            ? { sequenciaOrcamento: sequencia }
            : chave === 'pedido'
              ? { sequenciaPedido: sequencia }
              : { sequenciaBonificacao: sequencia }
        await pb.collection('configuracoesSite').update(config.id, campo)
      }
      await registrarNotificacao({ ...documento, id: registro.id }, 'criacao')
      recarregar()
      return { ...documento, id: registro.id }
    },
    [dados, recarregar, registrarNotificacao],
  )

  /** Edita um orçamento aberto: grava no MESMO registro, preservando número e data de emissão. */
  const editarDocumento = useCallback(
    async (
      documentoId: string,
      campos: Omit<
        Documento,
        'id' | 'numero' | 'dataCriacao' | 'tipo' | 'comissaoSnapshot' | 'origemBonificacao'
      >,
    ) => {
      if (!dados) throw new Error('Base ainda carregando, tente de novo.')
      const atual = dados.documentos.find((item) => item.id === documentoId)
      if (!atual) throw new Error('Documento não localizado.')
      if (atual.tipo !== 'orcamento') throw new Error('Somente orçamentos podem ser editados.')
      if (atual.status === 'cancelado') throw new Error('Orçamento cancelado não pode ser editado.')
      if (dados.documentos.some((item) => item.pedidoOrigem === documentoId))
        throw new Error('Este orçamento já foi convertido em pedido e não pode mais ser editado.')

      const documento: Documento = { ...atual, ...campos, tipo: 'orcamento' }
      const comissao = comissaoDoDocumento(
        documento,
        dados.produtos,
        dados.vendedores,
        dados.politicas,
        dados.tabelas,
        dados.gruposFilhos,
      )
      if (comissao.bloqueio) throw new Error(comissao.bloqueio)
      documento.comissaoSnapshot = comissao

      // tabelaPrecoId segue a tabela padrão informada (id do registro; legado 1|2|3
      // quando os itens usam as tabelas antigas); itens guardam a tabela da linha.
      const tabelaPadrao =
        dados.tabelas.find((t) => t.id === documento.tabelaPreco) ??
        dados.tabelas.find((t) => t.legado === documento.tabelaPreco)
      await pb.collection('documentos').update(documentoId, {
        status: documento.status,
        clienteId: documento.clienteId,
        vendedorId: documento.vendedorId,
        tabelaPreco: documento.tabelaPreco,
        tabelaPrecoId: tabelaPadrao?.id ?? documento.tabelaPrecoId ?? '',
        condicaoPagamentoId: documento.condicaoPagamentoId,
        itens: JSON.stringify(documento.itens),
        subtotal: documento.subtotal,
        descontoGeral: documento.descontoGeral,
        acrescimoGeral: documento.acrescimoGeral,
        total: documento.total,
        observacoes: documento.observacoes,
        justificativa: documento.justificativa ?? '',
        comissaoSnapshot: JSON.stringify(documento.comissaoSnapshot),
      })
      await registrarNotificacao(documento, 'manual')
      recarregar()
      return documento
    },
    [dados, recarregar, registrarNotificacao],
  )

  const converterEmPedido = useCallback(
    async (documentoId: string) => {
      if (!dados) throw new Error('Base ainda carregando, tente de novo.')
      const origem = dados.documentos.find((item) => item.id === documentoId)
      if (!origem || origem.tipo !== 'orcamento')
        throw new Error('Orçamento não localizado para conversão.')
      if (origem.status === 'cancelado')
        throw new Error('Um orçamento cancelado não pode ser convertido.')
      return criarDocumento({
        ...origem,
        tipo: 'pedido',
        status: 'rascunho',
        pedidoOrigem: origem.id,
      })
    },
    [dados, criarDocumento],
  )

  const alterarStatusDocumento = useCallback(
    async (documentoId: string, status: StatusDocumento) => {
      const documento = dados?.documentos.find((item) => item.id === documentoId)
      if (!documento) throw new Error('Documento não localizado.')
      await pb.collection('documentos').update(documentoId, { status })
      await registrarNotificacao({ ...documento, status }, 'mudanca_status')
      recarregar()
    },
    [dados, recarregar, registrarNotificacao],
  )

  const notificarDocumento = useCallback(
    async (documentoId: string, evento: Notificacao['tipoEvento'] = 'manual') => {
      const documento = dados?.documentos.find((item) => item.id === documentoId)
      if (!documento) throw new Error('Documento não localizado.')
      const notificacao = await registrarNotificacao(documento, evento)
      recarregar()
      return notificacao
    },
    [dados, recarregar, registrarNotificacao],
  )

  const enviarAviso = useCallback(
    async (campos: {
      assunto?: string
      mensagem: string
      documentoId?: string
      documentoNumero?: string
    }) => {
      const modelo = pb.authStore.record
      if (!modelo) throw new Error('Sessão expirada. Faça login novamente.')
      const vendedor = resolverVendedor()
      const registro = await pb.collection('avisos').create({
        vendedorId: vendedor?.id ?? modelo.id,
        vendedorNome: vendedor?.nome ?? String(modelo.name || ''),
        documentoId: campos.documentoId ?? '',
        documentoNumero: campos.documentoNumero ?? '',
        assunto: campos.assunto ?? '',
        mensagem: campos.mensagem,
        lida: false,
      })
      recarregar()
      return mapearAviso(registro)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dados, recarregar],
  )

  const marcarAvisoLido = useCallback(
    async (avisoId: string) => {
      await pb.collection('avisos').update(avisoId, { lida: true })
      recarregar()
    },
    [recarregar],
  )

  // ---------- escritas administrativas (upsert por chave de negócio) ----------
  const salvarProduto = useCallback(
    async (produto: Partial<Produto> & { codigo: string }) => {
      const existente = dados?.produtos.find((item) => item.codigo === produto.codigo)
      const carga = {
        codigo: produto.codigo,
        descricao: produto.descricao ?? '',
        observacao: produto.observacao ?? '',
        marca: produto.marca ?? '',
        custo: produto.custo ?? 0,
        unidade: produto.unidade ?? 'UN',
        multiploVenda: produto.multiploVenda ?? 1,
        pesoUnitario: produto.pesoUnitario ?? 0,
        refFornecedor: produto.refFornecedor ?? '',
        precoOferta: produto.precoOferta ?? null,
        grupoPai: produto.grupoPai ?? '',
        grupoFilho: produto.grupoFilho ?? '',
        imagem: produto.imagem ?? '',
        ativo: produto.ativo ?? true,
        criadoEm: produto.criadoEm ?? new Date().toISOString(),
      }
      if (existente) await pb.collection('produtos').update(existente.id, carga)
      else await pb.collection('produtos').create(carga)
      recarregar()
    },
    [dados, recarregar],
  )

  const salvarCliente = useCallback(
    async (cliente: Partial<Cliente> & { codigo: string; fantasia: string }) => {
      const existente = dados?.clientes.find((item) => item.codigo === cliente.codigo)
      const carga = {
        codigo: cliente.codigo,
        fantasia: cliente.fantasia,
        razaoSocial: cliente.razaoSocial ?? '',
        cnpjCpf: cliente.cnpjCpf ?? '',
        endereco: cliente.endereco ?? '',
        numero: cliente.numero ?? '',
        bairro: cliente.bairro ?? '',
        cidade: cliente.cidade ?? '',
        uf: cliente.uf ?? '',
        cep: cliente.cep ?? '',
        regiao: cliente.regiao ?? '',
        vendedorPrincipal: cliente.vendedorPrincipal ?? '',
        whatsapp: cliente.whatsapp ?? '',
        nomeComprador: cliente.nomeComprador ?? '',
        nomeDono: cliente.nomeDono ?? '',
        email: cliente.email ?? '',
        condicaoPagamentoId: cliente.condicaoPagamentoId ?? '',
        observacoes: cliente.observacoes ?? '',
        cadastradoPor: cliente.cadastradoPor ?? 'admin',
        cadastradoPorNome: cliente.cadastradoPorNome ?? '',
        cadastradoEm: cliente.cadastradoEm ?? new Date().toISOString(),
      }
      if (existente) await pb.collection('clientes').update(existente.id, carga)
      else await pb.collection('clientes').create(carga)
      recarregar()
    },
    [dados, recarregar],
  )

  const salvarVendedor = useCallback(
    async (vendedor: Partial<Vendedor> & { nome: string; usuario: string }) => {
      const existente = dados?.vendedores.find((item) => item.usuario === vendedor.usuario)
      const carga = {
        nome: vendedor.nome,
        politicaComissaoId: vendedor.politicaComissaoId ?? '',
        contato: vendedor.contato ?? '',
        email: vendedor.email ?? '',
        usuario: vendedor.usuario,
        senhaHash: vendedor.senhaHash ?? '',
        ativo: vendedor.ativo ?? true,
        comissionaBonificacao: vendedor.comissionaBonificacao ?? false,
        metaMensal: vendedor.metaMensal ?? 0,
      }
      if (existente) await pb.collection('vendedores').update(existente.id, carga)
      else await pb.collection('vendedores').create(carga)
      recarregar()
    },
    [dados, recarregar],
  )

  const salvarGrupo = useCallback(
    async (grupo: Partial<GrupoFilho> & { nome: string; grupoPai: string }) => {
      // preferência por id (renomear um grupo existente não pode criar duplicata);
      // ids gerados no cliente ('gf…') caem na busca por nome
      const existente =
        dados?.gruposFilhos.find((item) => item.id === grupo.id) ??
        dados?.gruposFilhos.find((item) => item.nome === grupo.nome)
      const carga = {
        nome: grupo.nome,
        grupoPai: grupo.grupoPai,
        percentualComissao: grupo.percentualComissao ?? null,
        ordemExibicao: grupo.ordemExibicao ?? 1,
        ativo: grupo.ativo ?? true,
      }
      if (existente) await pb.collection('gruposFilhos').update(existente.id, carga)
      else await pb.collection('gruposFilhos').create(carga)
      recarregar()
    },
    [dados, recarregar],
  )

  const salvarPolitica = useCallback(
    async (politica: Partial<PoliticaComissao> & { nome: string }) => {
      const existente = dados?.politicas.find((item) => item.id === politica.id)
      const carga = {
        nome: politica.nome,
        tipo: politica.tipo ?? 'fixa_venda',
        percentualFixo: politica.percentualFixo ?? null,
        percTabela1: politica.percTabela1 ?? null,
        percTabela2: politica.percTabela2 ?? null,
        percTabela3: politica.percTabela3 ?? null,
        percTabelas: JSON.stringify(politica.percTabelas ?? {}),
        ativo: politica.ativo ?? true,
        vigenciaInicio: politica.vigenciaInicio ?? '',
      }
      if (existente) await pb.collection('politicasComissao').update(existente.id, carga)
      else await pb.collection('politicasComissao').create(carga)
      recarregar()
    },
    [dados, recarregar],
  )

  const salvarCondicao = useCallback(
    async (condicao: Partial<CondicaoPagamento> & { nome: string }) => {
      const existente = dados?.condicoes.find((item) => item.id === condicao.id)
      const carga = {
        nome: condicao.nome,
        prazoDias: condicao.prazoDias ?? 0,
        parcelas: condicao.parcelas ?? 1,
        descontoPercentual: condicao.descontoPercentual ?? 0,
        ativo: condicao.ativo ?? true,
        observacoes: condicao.observacoes ?? '',
      }
      if (existente) await pb.collection('condicoesPagamento').update(existente.id, carga)
      else await pb.collection('condicoesPagamento').create(carga)
      recarregar()
    },
    [dados, recarregar],
  )

  const salvarConfiguracoes = useCallback(
    async (config: Partial<Configuracoes>) => {
      if (!dados?.configId) throw new Error('Configurações ainda não carregadas.')
      // logo/logoArquivo não são gravados aqui: passam pelo upload de arquivo nativo (salvarLogo)
      const { logo: _logo, logoArquivo: _logoArquivo, ...carga } = config
      void _logo
      void _logoArquivo
      await pb.collection('configuracoesSite').update(dados.configId, carga)
      recarregar()
    },
    [dados, recarregar],
  )

  /** Upload da logo como arquivo nativo do PocketBase (FormData), substituindo a anterior. */
  const salvarLogo = useCallback(
    async (arquivo: File | null) => {
      if (!dados?.configId) throw new Error('Configurações ainda não carregadas.')
      const form = new FormData()
      if (arquivo) {
        if (arquivo.size > 2_000_000) throw new Error('A logo deve ter no máximo 2 MB.')
        form.append('logoArquivo', arquivo)
      }
      await pb.collection('configuracoesSite').update(dados.configId, form)
      recarregar()
    },
    [dados, recarregar],
  )

  /** Upload (File) ou remoção (null) da imagem de um grupo (campo file `imagem`, padrão da logo). */
  const salvarImagemGrupo = useCallback(
    async (grupoId: string, arquivo: File | null) => {
      if (!grupoId)
        throw new Error('Grupo ainda não salvo: salve o grupo antes de enviar a imagem.')
      const existente = dados?.gruposFilhos.find((item) => item.id === grupoId)
      if (!existente)
        throw new Error('Grupo não localizado no banco — salve o grupo antes de enviar a imagem.')
      const form = new FormData()
      if (arquivo) {
        if (arquivo.size > 2_000_000) throw new Error('A imagem deve ter no máximo 2 MB.')
        form.append('imagem', arquivo)
      }
      // sem arquivo: limpa o campo file no PocketBase (mesma semântica da remoção da logo)
      await pb.collection('gruposFilhos').update(grupoId, form)
      recarregar()
    },
    [dados, recarregar],
  )

  const alterarStatusLead = useCallback(
    async (leadId: string, status: Lead['status']) => {
      await pb.collection('leads').update(leadId, { status })
      recarregar()
    },
    [recarregar],
  )

  /** CRUD de tabelas de preço: grava na coleção tabelasPreco (id '' cria novo registro). */
  const salvarTabelaPreco = useCallback(
    async (tabela: Partial<TabelaPreco> & { nome: string }) => {
      const carga = {
        nome: tabela.nome,
        margem: tabela.margem ?? 0,
        faixas: JSON.stringify(tabela.faixas ?? []),
        margensGrupo: JSON.stringify(tabela.margensGrupo ?? {}),
        ativo: tabela.ativo ?? true,
        ordem: tabela.ordem ?? 99,
        legado: tabela.legado ?? '',
      }
      if (tabela.id && dados?.tabelas.some((t) => t.id === tabela.id))
        await pb.collection('tabelasPreco').update(tabela.id, carga)
      else await pb.collection('tabelasPreco').create(carga)
      recarregar()
    },
    [dados, recarregar],
  )

  /** Exclui a tabela de verdade no PocketBase (padrão do projeto para exclusões). */
  const excluirTabelaPreco = useCallback(
    async (tabelaId: string) => {
      await pb.collection('tabelasPreco').delete(tabelaId)
      recarregar()
    },
    [recarregar],
  )

  /** mutador persistente: aplica o rascunho nas coleções tocadas, como as páginas admin esperam */
  const atualizarBanco = useCallback(
    async (mutador: (rascunho: SolarData) => void | Promise<void>) => {
      if (!dados) throw new Error('Base ainda carregando, tente de novo.')
      const rascunho: SolarData = {
        ...dados,
        produtos: [...dados.produtos],
        clientes: [...dados.clientes],
        vendedores: [...dados.vendedores],
        politicas: [...dados.politicas],
        gruposFilhos: [...dados.gruposFilhos],
        condicoes: [...dados.condicoes],
        documentos: [...dados.documentos],
        leads: [...dados.leads],
        notificacoes: [...dados.notificacoes],
        avisos: [...dados.avisos],
        configuracoes: { ...dados.configuracoes },
        sequencias: { ...dados.sequencias },
        tabelas: dados.tabelas.map((t) => ({ ...t })),
      }
      await mutador(rascunho)
      // detecta o que a mutação tocou e persiste cada área
      const tarefas: Promise<unknown>[] = []
      const trocou = <T,>(de: T[], para: T[]) => JSON.stringify(de) !== JSON.stringify(para)
      if (trocou(dados.produtos, rascunho.produtos))
        tarefas.push(
          sincronizar<Produto>(
            'produtos',
            'codigo',
            dados.produtos,
            rascunho.produtos,
            salvarProduto,
          ),
        )
      if (trocou(dados.clientes, rascunho.clientes))
        tarefas.push(
          sincronizar<Cliente>(
            'clientes',
            'codigo',
            dados.clientes,
            rascunho.clientes,
            salvarCliente,
          ),
        )
      if (trocou(dados.vendedores, rascunho.vendedores))
        tarefas.push(
          sincronizar<Vendedor>(
            'vendedores',
            'id',
            dados.vendedores,
            rascunho.vendedores,
            salvarVendedor,
          ),
        )
      if (trocou(dados.politicas, rascunho.politicas))
        tarefas.push(
          sincronizar<PoliticaComissao>(
            'politicasComissao',
            'id',
            dados.politicas,
            rascunho.politicas,
            salvarPolitica,
          ),
        )
      if (trocou(dados.gruposFilhos, rascunho.gruposFilhos))
        tarefas.push(
          sincronizar<GrupoFilho>(
            'gruposFilhos',
            'id',
            dados.gruposFilhos,
            rascunho.gruposFilhos,
            salvarGrupo,
          ),
        )
      if (trocou(dados.condicoes, rascunho.condicoes))
        tarefas.push(
          sincronizar<CondicaoPagamento>(
            'condicoesPagamento',
            'id',
            dados.condicoes,
            rascunho.condicoes,
            salvarCondicao,
          ),
        )
      if (trocou(dados.leads, rascunho.leads)) {
        // leads mudam só de status aqui: persiste cada um que divergiu
        for (const lead of rascunho.leads) {
          const antes = dados.leads.find((item) => item.id === lead.id)
          if (antes && antes.status !== lead.status)
            tarefas.push(pb.collection('leads').update(lead.id, { status: lead.status }))
        }
      }
      if (trocou(dados.tabelas, rascunho.tabelas))
        // tabelas agora são registros na coleção tabelasPreco: sincroniza de verdade
        tarefas.push(
          sincronizar<TabelaPreco>(
            'tabelasPreco',
            'id',
            dados.tabelas,
            rascunho.tabelas,
            salvarTabelaPreco,
          ),
        )
      if (JSON.stringify(dados.configuracoes) !== JSON.stringify(rascunho.configuracoes))
        tarefas.push(salvarConfiguracoes(rascunho.configuracoes))
      await Promise.all(tarefas)
      await carregar()
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      dados,
      salvarProduto,
      salvarCliente,
      salvarVendedor,
      salvarPolitica,
      salvarGrupo,
      salvarCondicao,
      salvarConfiguracoes,
      carregar,
    ],
  )

  const base = dados ?? BANCO_VAZIO
  const produtosVendedorMemo = useMemo(() => produtosSegurosParaVendedor(base), [base])
  const valor = useMemo<SolarContextValue>(() => {
    return {
      banco: base,
      carregando,
      erroCarregamento,
      recarregar,
      sessao,
      produtosVendedor: produtosVendedorMemo,
      atualizarBanco,
      login,
      logout,
      criarLead,
      criarDocumento,
      editarDocumento,
      converterEmPedido,
      alterarStatusDocumento,
      notificarDocumento,
      enviarAviso,
      marcarAvisoLido,
      salvarProduto,
      salvarCliente,
      salvarVendedor,
      salvarGrupo,
      salvarPolitica,
      salvarCondicao,
      salvarConfiguracoes,
      salvarLogo,
      salvarImagemGrupo,
      alterarStatusLead,
      salvarTabelaPreco,
      excluirTabelaPreco,
    }
  }, [
    dados,
    carregando,
    erroCarregamento,
    recarregar,
    sessao,
    produtosVendedorMemo,
    atualizarBanco,
    login,
    logout,
    criarLead,
    criarDocumento,
    editarDocumento,
    converterEmPedido,
    alterarStatusDocumento,
    notificarDocumento,
    enviarAviso,
    marcarAvisoLido,
    salvarProduto,
    salvarCliente,
    salvarVendedor,
    salvarGrupo,
    salvarPolitica,
    salvarCondicao,
    salvarConfiguracoes,
    salvarLogo,
    salvarImagemGrupo,
    alterarStatusLead,
    salvarTabelaPreco,
    excluirTabelaPreco,
  ])

  return <SolarContext.Provider value={valor}>{children}</SolarContext.Provider>
}

const perfilDe = (email?: string): Sessao['perfil'] => {
  const e = (email ?? '').trim().toLowerCase()
  if (e.startsWith('admin') || e === 'gestor@solaratacado.com.br') return 'admin'
  return 'vendedor'
}

/** sincroniza uma lista: cria os novos, atualiza os alterados e EXCLUI os removidos do rascunho */
const sincronizar = async <T extends { id: string }>(
  colecao: string,
  chave: 'id' | 'codigo',
  antes: T[],
  depois: T[],
  persistir: (item: T) => Promise<void>,
) => {
  const novos = depois.filter((item) => !antes.some((antigo) => antigo[chave] === item[chave]))
  const alterados = depois.filter((item) => {
    const antigo = antes.find((a) => a[chave] === item[chave])
    return antigo && JSON.stringify(antigo) !== JSON.stringify(item)
  })
  for (const item of novos) await persistir(item)
  for (const item of alterados) {
    if (!novos.includes(item)) await persistir(item)
  }
  // removidos: estavam no banco e sumiram do rascunho — apaga de verdade no PocketBase
  const removidos = antes.filter((item) => !depois.some((novo) => novo[chave] === item[chave]))
  for (const item of removidos) await pb.collection(colecao).delete(item.id)
}

export const useSolar = () => {
  const contexto = useContext(SolarContext)
  if (!contexto) throw new Error('useSolar precisa estar dentro de SolarProvider.')
  return contexto
}

export const useDadosVendedor = () => {
  const {
    banco,
    sessao,
    produtosVendedor,
    criarDocumento,
    editarDocumento,
    converterEmPedido,
    alterarStatusDocumento,
    notificarDocumento,
    enviarAviso,
  } = useSolar()
  const emailSessao = pb.authStore.record?.email ?? ''
  const vendedor = banco.vendedores.find((item) => item.email === emailSessao)
  return {
    vendedor,
    produtos: produtosVendedor,
    clientes: banco.clientes.filter((item) => item.vendedorPrincipal === vendedor?.id),
    documentos: banco.documentos.filter((item) => item.vendedorId === vendedor?.id),
    condicoes: banco.condicoes.filter((item) => item.ativo),
    tabelas: banco.tabelas,
    configuracaoComercial: {
      pisoNegociacaoPercentual: banco.configuracoes.pisoNegociacaoPercentual,
      limiteBonificacao: banco.configuracoes.limiteBonificacao,
    },
    criarDocumento,
    editarDocumento,
    converterEmPedido,
    alterarStatusDocumento,
    notificarDocumento,
    enviarAviso,
  }
}

export const linkWhatsapp = (numero: string, mensagem: string) =>
  `https://wa.me/${somenteDigitos(numero)}?text=${encodeURIComponent(mensagem)}`
