import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { criarBancoDemo } from '@/data/seed'
import { calcularComissao, calcularPreco } from '@/lib/comissao'
import { hashSenha, id, somenteDigitos } from '@/lib/format'
import type {
  Documento,
  Lead,
  Notificacao,
  ProdutoVendedor,
  Sessao,
  SolarDatabase,
  StatusDocumento,
  TipoDocumento,
} from '@/types'

const DB_KEY = 'solar_b2b_database_v3'
const SESSION_KEY = 'solar_b2b_session_v1'
const SCHEMA_VERSION = 3

const carregarBanco = (): SolarDatabase => {
  try {
    const salvo = localStorage.getItem(DB_KEY)
    if (!salvo) return criarBancoDemo()
    const banco = JSON.parse(salvo) as SolarDatabase
    if (banco.schemaVersion !== SCHEMA_VERSION) {
      const demo = criarBancoDemo()
      return {
        ...demo,
        ...banco,
        configuracoes: { ...demo.configuracoes, ...banco.configuracoes },
        schemaVersion: SCHEMA_VERSION,
        atualizadoEm: new Date().toISOString(),
      }
    }
    return banco
  } catch {
    return criarBancoDemo()
  }
}

const carregarSessao = (): Sessao | null => {
  try {
    const salvo = sessionStorage.getItem(SESSION_KEY) ?? localStorage.getItem(SESSION_KEY)
    if (!salvo) return null
    const sessao = JSON.parse(salvo) as Sessao
    if (sessao.expiraEm <= Date.now()) {
      sessionStorage.removeItem(SESSION_KEY)
      localStorage.removeItem(SESSION_KEY)
      return null
    }
    return sessao
  } catch {
    return null
  }
}

export const produtosSegurosParaVendedor = (banco: SolarDatabase): ProdutoVendedor[] =>
  banco.produtos
    .filter((produto) => produto.ativo)
    .map(({ custo, precoOferta: _precoOferta, ...produto }) => {
      const precos = banco.tabelas.reduce(
        (resultado, tabela) => ({ ...resultado, [tabela.id]: calcularPreco(custo, tabela.margem) }),
        {} as Record<1 | 2 | 3, number>,
      )
      return { ...produto, precos }
    })

interface SolarContextValue {
  banco: SolarDatabase
  sessao: Sessao | null
  produtosVendedor: ProdutoVendedor[]
  definirBanco: (banco: SolarDatabase) => void
  atualizarBanco: (mutacao: (rascunho: SolarDatabase) => void) => void
  login: (
    usuario: string,
    senha: string,
    lembrar: boolean,
  ) => { ok: boolean; mensagem: string; sessao?: Sessao }
  logout: () => void
  criarLead: (lead: Omit<Lead, 'id' | 'data' | 'status'>) => Lead
  criarDocumento: (
    documento: Omit<Documento, 'id' | 'numero' | 'dataCriacao' | 'comissaoSnapshot'>,
    abrirEmail?: boolean,
  ) => Documento
  converterEmPedido: (documentoId: string, abrirEmail?: boolean) => Documento
  alterarStatusDocumento: (
    documentoId: string,
    status: StatusDocumento,
    abrirEmail?: boolean,
  ) => void
  notificarDocumento: (
    documentoId: string,
    evento?: Notificacao['tipoEvento'],
    abrir?: boolean,
  ) => Notificacao
  restaurarDemo: () => void
}

const SolarContext = createContext<SolarContextValue | null>(null)

const numeroDocumento = (tipo: TipoDocumento, sequencia: number) => {
  const prefixos = { orcamento: 'ORC', pedido: 'PED', bonificacao: 'BON' }
  return `${prefixos[tipo]}-${String(sequencia).padStart(4, '0')}`
}

export function SolarProvider({ children }: { children: React.ReactNode }) {
  const [banco, setBanco] = useState<SolarDatabase>(carregarBanco)
  const [sessao, setSessao] = useState<Sessao | null>(carregarSessao)

  useEffect(() => {
    localStorage.setItem(DB_KEY, JSON.stringify(banco))
    document.documentElement.style.setProperty('--brand-primary', banco.configuracoes.corPrimaria)
    document.documentElement.style.setProperty('--brand-accent', banco.configuracoes.corAcento)
  }, [banco])

  useEffect(() => {
    if (!sessao) return
    const intervalo = window.setInterval(() => {
      if (sessao.expiraEm <= Date.now()) {
        setSessao(null)
        sessionStorage.removeItem(SESSION_KEY)
        localStorage.removeItem(SESSION_KEY)
      }
    }, 30000)
    return () => window.clearInterval(intervalo)
  }, [sessao])

  const definirBanco = (novoBanco: SolarDatabase) => {
    setBanco({
      ...novoBanco,
      schemaVersion: SCHEMA_VERSION,
      atualizadoEm: new Date().toISOString(),
    })
  }

  const atualizarBanco = (mutacao: (rascunho: SolarDatabase) => void) => {
    setBanco((atual) => {
      const proximo = structuredClone(atual)
      mutacao(proximo)
      proximo.atualizadoEm = new Date().toISOString()
      return proximo
    })
  }

  const login = (usuario: string, senha: string, lembrar: boolean) => {
    const usuarioLimpo = usuario.trim().toLowerCase()
    let novaSessao: Sessao | undefined
    if (usuarioLimpo === 'admin' && hashSenha(senha) === hashSenha('Solar@2025')) {
      novaSessao = {
        perfil: 'admin',
        usuarioId: 'admin',
        nome: 'Gestor Solar',
        expiraEm: Date.now() + 8 * 3600000,
      }
    } else {
      const vendedor = banco.vendedores.find(
        (item) =>
          item.ativo &&
          item.usuario.toLowerCase() === usuarioLimpo &&
          item.senhaHash === hashSenha(senha),
      )
      if (vendedor) {
        novaSessao = {
          perfil: 'vendedor',
          usuarioId: vendedor.id,
          nome: vendedor.nome,
          expiraEm: Date.now() + 8 * 3600000,
        }
      }
    }
    if (!novaSessao)
      return {
        ok: false,
        mensagem: 'Usuário ou senha inválidos. Confira os dados e tente novamente.',
      }
    setSessao(novaSessao)
    const armazenamento = lembrar ? localStorage : sessionStorage
    localStorage.removeItem(SESSION_KEY)
    sessionStorage.removeItem(SESSION_KEY)
    armazenamento.setItem(SESSION_KEY, JSON.stringify(novaSessao))
    return { ok: true, mensagem: 'Login realizado com sucesso.', sessao: novaSessao }
  }

  const logout = () => {
    setSessao(null)
    sessionStorage.removeItem(SESSION_KEY)
    localStorage.removeItem(SESSION_KEY)
  }

  const criarLead = (dados: Omit<Lead, 'id' | 'data' | 'status'>) => {
    const lead: Lead = { ...dados, id: id('lead'), data: new Date().toISOString(), status: 'novo' }
    atualizarBanco((rascunho) => rascunho.leads.unshift(lead))
    return lead
  }

  const criarNotificacao = (
    base: SolarDatabase,
    documento: Documento,
    evento: Notificacao['tipoEvento'],
  ) => {
    const cliente = base.clientes.find((item) => item.codigo === documento.clienteId)
    const assunto = `${documento.numero} — ${evento === 'mudanca_status' ? `status ${documento.status}` : 'novo documento'}`
    const corpo = `Olá, gestor.\n\nO documento ${documento.numero} (${documento.tipo}) de ${cliente?.fantasia ?? documento.clienteId} está com status ${documento.status}.\nTotal registrado: ${documento.total.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}.\n\nPortal Solar Atacado da Construção.`
    return {
      id: id('not'),
      documentoId: documento.id,
      documentoNumero: documento.numero,
      tipoEvento: evento,
      data: new Date().toISOString(),
      destinatario: base.configuracoes.emailGestor,
      assunto,
      corpo,
      status: 'e-mail pretendido' as const,
    }
  }

  const abrirMailto = (notificacao: Notificacao) => {
    const url = `mailto:${encodeURIComponent(notificacao.destinatario)}?subject=${encodeURIComponent(notificacao.assunto)}&body=${encodeURIComponent(notificacao.corpo)}`
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  const criarDocumento = (
    dados: Omit<Documento, 'id' | 'numero' | 'dataCriacao' | 'comissaoSnapshot'>,
    abrirEmail = true,
  ) => {
    const chave = dados.tipo
    const sequencia = banco.sequencias[chave] + 1
    const documento: Documento = {
      ...dados,
      id: id('doc'),
      numero: numeroDocumento(dados.tipo, sequencia),
      dataCriacao: new Date().toISOString(),
    }
    const comissao = calcularComissao(banco, documento)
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
      if (valorConcedido > banco.configuracoes.limiteBonificacao) {
        throw new Error(
          `A bonificação de ${valorConcedido.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} excede o limite de ${banco.configuracoes.limiteBonificacao.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}.`,
        )
      }
    }

    const notificacao = criarNotificacao(banco, documento, 'criacao')
    atualizarBanco((rascunho) => {
      rascunho.sequencias[chave] = sequencia
      rascunho.documentos.unshift(documento)
      rascunho.notificacoes.unshift(notificacao)
    })
    if (abrirEmail) abrirMailto(notificacao)
    return documento
  }

  const converterEmPedido = (documentoId: string, abrirEmail = true) => {
    const origem = banco.documentos.find((item) => item.id === documentoId)
    if (!origem || origem.tipo !== 'orcamento')
      throw new Error('Orçamento não localizado para conversão.')
    if (origem.status === 'cancelado')
      throw new Error('Um orçamento cancelado não pode ser convertido.')
    return criarDocumento(
      {
        ...origem,
        tipo: 'pedido',
        status: 'rascunho',
        pedidoOrigem: origem.id,
      },
      abrirEmail,
    )
  }

  const alterarStatusDocumento = (
    documentoId: string,
    status: StatusDocumento,
    abrirEmail = false,
  ) => {
    const documento = banco.documentos.find((item) => item.id === documentoId)
    if (!documento) throw new Error('Documento não localizado.')
    const atualizado = { ...documento, status }
    const notificacao = criarNotificacao(banco, atualizado, 'mudanca_status')
    atualizarBanco((rascunho) => {
      const indice = rascunho.documentos.findIndex((item) => item.id === documentoId)
      rascunho.documentos[indice].status = status
      rascunho.notificacoes.unshift(notificacao)
    })
    if (abrirEmail) abrirMailto(notificacao)
  }

  const notificarDocumento = (
    documentoId: string,
    evento: Notificacao['tipoEvento'] = 'manual',
    abrir = true,
  ) => {
    const documento = banco.documentos.find((item) => item.id === documentoId)
    if (!documento) throw new Error('Documento não localizado.')
    const notificacao = criarNotificacao(banco, documento, evento)
    atualizarBanco((rascunho) => rascunho.notificacoes.unshift(notificacao))
    if (abrir) abrirMailto(notificacao)
    return notificacao
  }

  const restaurarDemo = () => {
    definirBanco(criarBancoDemo())
    logout()
  }

  const valor = useMemo<SolarContextValue>(
    () => ({
      banco,
      sessao,
      produtosVendedor: produtosSegurosParaVendedor(banco),
      definirBanco,
      atualizarBanco,
      login,
      logout,
      criarLead,
      criarDocumento,
      converterEmPedido,
      alterarStatusDocumento,
      notificarDocumento,
      restaurarDemo,
    }),
    [banco, sessao],
  )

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
  } = useSolar()
  const vendedor = banco.vendedores.find((item) => item.id === sessao?.usuarioId)
  return {
    vendedor,
    produtos: produtosVendedor,
    clientes: banco.clientes.filter((item) => item.vendedorPrincipal === vendedor?.id),
    documentos: banco.documentos.filter((item) => item.vendedorId === vendedor?.id),
    condicoes: banco.condicoes.filter((item) => item.ativo),
    tabelas: banco.tabelas.map(({ id: tabelaId, nome, margem: _margem }) => ({
      id: tabelaId,
      nome,
    })),
    configuracaoComercial: {
      pisoNegociacaoPercentual: banco.configuracoes.pisoNegociacaoPercentual,
      limiteBonificacao: banco.configuracoes.limiteBonificacao,
    },
    criarDocumento,
    converterEmPedido,
    alterarStatusDocumento,
    notificarDocumento,
  }
}

export const linkWhatsapp = (numero: string, mensagem: string) =>
  `https://wa.me/${somenteDigitos(numero)}?text=${encodeURIComponent(mensagem)}`
