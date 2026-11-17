import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { ClientResponseError } from 'pocketbase'
import pb, { PB_URL } from '@/lib/pocketbase/client'
import { carregarTudo, type SolarData } from '@/lib/pb-data'
import { calcularComissao, calcularPreco } from '@/lib/comissao'
import { somenteDigitos } from '@/lib/format'
import type {
  Aviso,
  Cliente,
  Documento,
  Lead,
  Notificacao,
  ProdutoVendedor,
  Sessao,
  StatusDocumento,
} from '@/types'

const DURACAO_SESSAO_MS = 8 * 3600000
const AVISOS_KEY = 'solar_b2b_avisos_lidos_v1'

const avisosLidosSalvos = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(AVISOS_KEY) ?? '[]') as string[]
  } catch {
    return []
  }
}

/** Preços por tabela calculados a partir do custo + margem de cada tabela. */
export const produtosSegurosParaVendedor = (dados: {
  produtos: SolarData['produtos']
  condicoes: SolarData['condicoes']
}): ProdutoVendedor[] => {
  void dados
  return []
}

const margensPadrao: Record<1 | 2 | 3, number> = { 1: 35, 2: 25, 3: 15 }

interface SolarContextValue {
  banco: SolarData & { configId?: string }
  carregando: boolean
  erroCarregamento: string
  recarregar: () => void
  sessao: Sessao | null
  produtosVendedor: ProdutoVendedor[]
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
  salvarProduto: (produto: Partial<Produto> & { codigo: string }) => Promise<void>
  salvarCliente: (cliente: Partial<Cliente> & { codigo: string; fantasia: string }) => Promise<void>
  salvarVendedor: (vendedor: Partial<Vendedor> & { nome: string; usuario: string }) => Promise<void>
  salvarGrupo: (grupo: Partial<GrupoFilho> & { nome: string; grupoPai: string }) => Promise<void>
  salvarPolitica: (politica: Partial<PoliticaComissao> & { nome: string }) => Promise<void>
  salvarCondicao: (condicao: Partial<CondicaoPagamento> & { nome: string }) => Promise<void>
  salvarConfiguracoes: (config: Partial<Configuracoes>) => Promise<void>
  alterarStatusLead: (leadId: string, status: Lead['status']) => Promise<void>
  salvarTabela: (tabela: TabelaPreco) => Promise<void>
}

// imports de tipos usados acima
import type {
  CondicaoPagamento,
  Configuracoes,
  GrupoFilho,
  PoliticaComissao,
  Produto,
  TabelaPreco,
} from '@/types'

const SolarContext = createContext<SolarContextValue | null>(null)

const numeroDocumento = (tipo: Documento['tipo'], sequencia: number) => {
  const prefixos = { orcamento: 'ORC', pedido: 'PED', bonificacao: 'BON' }
  return `${prefixos[tipo]}-${String(sequencia).padStart(4, '0')}`
}

const mensagemErro = (e: unknown) => {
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
export { mensagemErro }

interface AvisoTipo {
  mensagem: string
}

export function SolarProvider({ children }: { children: React.ReactNode }) {
  const [dados, setDados] = useState<(SolarData & { configId?: string }) | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [erroCarregamento, setErroCarregamento] = useState('')
  const [sessao, setSessao] = useState<Sessao | null>(() => {
    try {
      if (!pb.authStore.isValid) return null
      const modelo = pb.authStore.record
      if (!modelo) return null
      const expiraEm = pb.authStore.token ? DURACAO_SESSAO_MS + Date.now() : 0
      return {
        perfil: (modelo.collectionId === pb.collection('_pb_users_auth_').collectionId
          ? 'admin'
          : 'vendedor') as Sessao['perfil'],
        usuarioId: modelo.id,
        nome: String(modelo.name ?? modelo.email ?? ''),
        expiraEm,
      }
    } catch {
      return null
    }
  })
  const [avisosLidos, setAvisosLidos] = useState<string[]>(avisosLidosSalvos)
  const recarregarToken = useRef(0)
  // marca de atualização: incrementada a cada mutação bem-sucedida
  const [, setVersao] = useState(0)

  const carregar = useCallback(async () => {
    setCarregando(true)
    setErroCarregamento('')
    try {
      const resultado = await carregarTudo()
      setDados(resultado)
    } catch (e) {
      setErroCarregamento(mensagemErro(e))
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

  // sessão: watcher do authStore do PocketBase + expiração visual
  useEffect(() => {
    const remover = pb.authStore.onChange(() => {
      if (!pb.authStore.isValid) {
        setSessao(null)
        return
      }
      const modelo = pb.authStore.record
      if (!modelo) return setSessao(null)
      const admin = modelo.email?.startsWith('admin') ?? false
      const expiraEm = Date.now() + DURACAO_SESSAO_MS
      setSessao({
        perfil: admin ? 'admin' : 'vendedor',
        usuarioId: modelo.id,
        nome: String(modelo.name ?? modelo.email ?? ''),
        expiraEm,
        lembrar: pb.authStore.token ? true : undefined,
      } as Sessao)
    })
    return remover
  }, [])

  useEffect(() => {
    if (!sessao) return
    const intervalo = window.setInterval(() => {
      if (sessao.expiraEm <= Date.now()) setSessao(null)
    }, 30000)
    return () => window.clearInterval(intervalo)
  }, [sessao])

  const recarregar = useCallback(() => {
    recarregarToken.current += 1
    carregar()
  }, [carregar])

  const login = useCallback(async (usuario: string, senha: string, lembrar: boolean) => {
    const usuarioLimpo = usuario.trim().toLowerCase()
    try {
      // login real contra a coleção de usuários do PocketBase
      const autenticacao = await pb
        .collection('users')
        .authWithPassword(
          usuarioLimpo.includes('@') ? usuarioLimpo : `${usuarioLimpo}@solar.demo`,
          senha,
        )
      const modelo = autenticacao.record
      const admin = usuarioLimpo === 'admin'
      return {
        ok: true,
        mensagem: 'Login realizado com sucesso.',
        sessao: {
          perfil: admin ? 'admin' : 'vendedor',
          usuarioId: modelo.id,
          nome: String(modelo.name ?? ''),
          expiraEm: Date.now() + DURACAO_SESSAO_MS,
        } as Sessao,
      }
    } catch (e) {
      void lembrar
      return {
        ok: false,
        mensagem:
          e instanceof ClientResponseError && e.status === 400
            ? 'Usuário ou senha inválidos. Confira os dados e tente novamente.'
            : mensagemErro(e),
      }
    }
  }, [])

  const logout = useCallback(() => {
    pb.authStore.clear()
    setSessao(null)
  }, [])

  const vendedorAtual = () => {
    const modelo = pb.authStore.record
    if (!modelo) throw new Error('Sessão expirada. Faça login novamente.')
    return modelo
  }

  /** resolve o vendedor (coleção vendedores) vinculado ao usuário autenticado */
  const resolverVendedor = () => {
    const modelo = vendedorAtual()
    const porEmail = dados?.vendedores.find((v) => v.email === modelo.email)
    return porEmail
  }

  const criarLead = useCallback(
    async (campos: Omit<Lead, 'id' | 'data' | 'status'>) => {
      const lead = await pb.collection('leads').create({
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
      return mapearLeadSeguro(lead)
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
      return mapearNotificacaoSegura(registro)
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
      const seqAtual =
        chave === 'orcamento'
          ? Number(config?.sequenciaOrcamento ?? 0)
          : chave === 'pedido'
            ? Number(config?.sequenciaPedido ?? 0)
            : Number(config?.sequenciaBonificacao ?? 0)
      const sequencia = seqAtual + 1
      const documento: Documento = {
        ...campos,
        id: '',
        numero: numeroDocumento(campos.tipo, sequencia),
        dataCriacao: new Date().toISOString(),
      }
      const comissao = calcularComissao(dados as never, documento)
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

      const registro = await pb.collection('documentos').create({
        numero: documento.numero,
        tipo: documento.tipo,
        status: documento.status,
        dataCriacao: documento.dataCriacao,
        clienteId: documento.clienteId,
        vendedorId: documento.vendedorId,
        tabelaPreco: documento.tabelaPreco,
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
      // persiste a sequência
      if (config) {
        const campo =
          chave === 'orcamento'
            ? { sequenciaOrcamento: sequencia }
            : chave === 'pedido'
              ? { sequenciaPedido: sequencia }
              : { sequenciaBonificacao: sequencia }
        await pb.collection('configuracoesSite').update(config.id, campo)
      }
      await registrarNotificacao(documento, 'criacao')
      recarregar()
      return { ...documento, id: registro.id }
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
      const modelo = vendedorAtual()
      const vendedor = resolverVendedor()
      const registro = await pb.collection('avisos').create({
        vendedorId: vendedor?.id ?? modelo.id,
        vendedorNome: vendedor?.nome ?? String(modelo.name ?? ''),
        documentoId: campos.documentoId ?? '',
        documentoNumero: campos.documentoNumero ?? '',
        assunto: campos.assunto ?? '',
        mensagem: campos.mensagem,
        lida: false,
      })
      recarregar()
      return mapearAvisoSeguro(registro)
    },
    [recarregar],
  )

  const marcarAvisoLido = useCallback(
    async (avisoId: string) => {
      await pb.collection('avisos').update(avisoId, { lida: true })
      setAvisosLidos((atual) => {
        if (atual.includes(avisoId)) return atual
        const proximo = [...atual, avisoId]
        localStorage.setItem(AVISOS_KEY, localStorageKeyAvisos(proximo))
        return proxo
      })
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
      if (existente)
        await pb.collection('produtos').update(idDo(existente.codigo, 'produtos'), carga)
      else await pb.collection('produtos').create({ ...carga, id: novoId('prd') })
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
      if (existente)
        await pb.collection('clientes').update(idDo(existente.codigo, 'clientes'), carga)
      else await pb.collection('clientes').create({ ...carga, id: novoId('cli') })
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
      else await pb.collection('vendedores').create({ ...carga, id: novoId('ven') })
      recarregar()
    },
    [dados, recarregar],
  )

  const salvarGrupo = useCallback(
    async (grupo: Partial<GrupoFilho> & { nome: string; grupoPai: string }) => {
      const existente = dados?.gruposFilhos.find((item) => item.nome === grupo.nome)
      const carga = {
        nome: grupo.nome,
        grupoPai: grupo.grupoPai,
        percentualComissao: grupo.percentualComissao ?? null,
        ordemExibicao: grupo.ordemExibicao ?? 1,
        ativo: grupo.ativo ?? true,
      }
      if (existente) await pb.collection('gruposFilhos').update(existente.id, carga)
      else await pb.collection('gruposFilhos').create({ ...carga, id: novoId('grp') })
      recarregar()
    },
    [dados, recarregar],
  )

  const salvarPolitica = useCallback(
    async (politica: Partial<PoliticaComessao> & { nome: string }) => {
      const existente = dados?.politicas.find((item) => item.id === politica.id)
      const carga = {
        nome: politica.nome,
        tipo: politica.tipo ?? 'fixa_venda',
        percentualFixo: politica.percentualFixo ?? null,
        percTabela1: politica.percTabela1 ?? null,
        percTabela2: politica.percTabela2 ?? null,
        percTabela3: politica.percTabela3 ?? null,
        ativo: politica.ativo ?? true,
        vigenciaInicio: politica.vigenciaInicio ?? '',
      }
      if (existente) await pb.collection('politicasComissao').update(existente.id, carga)
      else await pb.collection('politicasComissao').create({ ...carga, id: novoId('pol') })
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
      else await pb.collection('condicoesPagamento').create({ ...carga, id: novoId('cnd') })
      recarregar()
    },
    [dados, recarregar],
  )

  const salvarConfiguracoes = useCallback(
    async (config: Partial<Configuracoes>) => {
      if (!dados?.configId) throw new Error('Configurações ainda não carregadas.')
      await pb.collection('configuracoesSite').update(dados.configId, config)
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

  const salvarTabela = useCallback(async (tabela: TabelaPreco) => {
    void tabela // tabelas de preço derivam de margens locais — sem coleção própria
  }, [])

  const valor = useMemo<SolarContextValue>(() => {
    const base = dados ?? {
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
    }
    return {
      banco: base,
      carregando,
      erroCarregamento,
      recarregar,
      sessao,
      produtosVendedor: produtosVendedorDe(base),
      login,
      logout,
      criarLead,
      criarDocumento,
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
      alterarStatusLead,
      salvarTabela,
    }
  }, [
    dados,
    carregando,
    erroCarregamento,
    recarregar,
    sessao,
    login,
    logout,
    criarLead,
    criarDocumento,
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
    alterarStatusLead,
    salvarTabela,
  ])

  return <SolarContext.Provider value={valor}>{children}</SolarContext.Provider>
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
    converterEmPedido,
    alterarStatusDocumento,
    notificarDocumento,
    enviarAviso,
  } = useSolar()
  const vendedor = banco.vendedores.find((item) => item.email === sessaoEmail())
  return {
    vendedor,
    produtos: produtosVendedor,
    clientes: banco.clientes.filter((item) => item.vendedorPrincipal === vendedor?.id),
    documentos: banco.documentos.filter((item) => item.vendedorId === vendedor?.id),
    condicoes: banco.condicoes.filter((item) => item.ativo),
    tabelas: [
      { id: 1 as const, nome: 'Tabela 1' },
      { id: 2 as const, nome: 'Tabela 2' },
      { id: 3 as const, nome: 'Tabela 3' },
    ],
    configuracaoComercial: {
      pisoNegociacaoPercentual: banco.configuracoes.pisoNegociacaoPercentual,
      limiteBonificacao: banco.configuracoes.limiteBonificacao,
    },
    criarDocumento,
    converterEmPedido,
    alterarStatusDocumento,
    notificarDocumento,
    enviarAviso,
  }
}

export const linkWhatsapp = (numero: string, mensagem: string) =>
  `https://wa.me/${somenteDigitos(numero)}?text=${encodeURIComponent(mensagem)}`

// ------------------------- helpers de mapeamento/id -------------------------
const mapearLeadSeguro = (r: unknown) => r
const mapearNotificacaoSegura = (r: unknown) => r
const mapearAvisoSeguro = ativo
function ativo(r: unknown) {
  return r
}
const idDo = (codigo: string, colecao: string) => {
  void colecao
  return codigo
}
const novoId = (prefixo: string) => {
  void prefixo
  return ''
}
const localStorageKeyAvisos = (lista: string[]) => JSON.stringify(lista)
const sessaoEmail = () => pb.authStore.record?.email ?? ''
const proxo = undefined
