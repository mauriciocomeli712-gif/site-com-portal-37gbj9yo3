import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  BellRing,
  CheckCircle2,
  FileDown,
  Mail,
  MessageCircle,
  Pencil,
  Printer,
  RefreshCw,
  ShoppingCart,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react'
import { SolarLogo } from '@/components/SolarLogo'
import { StatusBadge, TipoBadge } from '@/components/StatusBadge'
import { comissaoDoDocumento } from '@/lib/comissao'
import { orcamentoEditavel } from '@/lib/edicao'
import { numeroDaTabela, tabelaDoItem } from '@/lib/tabelaItem'
import { dataBR, dataHoraBR, moeda, percentual } from '@/lib/format'
import type { AlteracaoGestor } from '@/types'
import { baixarPdfDocumento } from '@/lib/pdf-documento'
import { rotuloAcrescimoSnapshot } from '@/lib/acrescimo'
import { linkWhatsapp, useDadosVendedor, useSolar } from '@/store/SolarStore'
import { useColecoes } from '@/store/use-colecoes'
import type { StatusDocumento } from '@/types'

const ROTULOS_CAMPO: Record<string, string> = {
  quantidade: 'quantidade',
  precoNegociado: 'preço negociado',
  prazoDias: 'prazo',
  descontoGeral: 'desconto geral',
  acrescimoGeral: 'acréscimo geral',
  condicao: 'condição de pagamento',
}

const rotuloValor = (alt: AlteracaoGestor, depois = false, nomeCondicao?: string): string => {
  const valor = depois ? alt.depois : alt.antes
  // condição de pagamento: mostra o NOME (resolvido contra o banco), não o id cru
  if (alt.campo === 'condicao') return nomeCondicao ?? (String(valor) || '—')
  if (alt.campo === 'prazoDias') return `${Number(valor) || 0}d`
  if (alt.campo === 'quantidade') return String(valor)
  return moeda(Number(valor) || 0)
}

export default function DocumentDetailPage({ admin = false }: { admin?: boolean }) {
  const { documentoId } = useParams()
  const solar = useSolar()
  const dadosVendedor = useDadosVendedor()
  // detalhe resolve cliente, vendedor, condição e comissão — tudo sob demanda
  useColecoes(['documentos', 'clientes', 'condicoes', 'politicas'])
  const navigate = useNavigate()
  const location = useLocation()
  const [aviso, setAviso] = useState((location.state as { sucesso?: string } | null)?.sucesso ?? '')
  const [erro, setErro] = useState('')
  const [mensagemGestor, setMensagemGestor] = useState('')
  const [processando, setProcessando] = useState(false)
  const documento = admin
    ? solar.banco.documentos.find((item) => item.id === documentoId)
    : dadosVendedor.documentos.find((item) => item.id === documentoId)
  // Enquanto a base ainda está carregando (F5 direto na URL de detalhe), NÃO
  // tratar como "não encontrado" — só mostrar o aviso quando a base já chegou.
  if (!documento && solar.carregando)
    return (
      <div className="surface mx-auto max-w-xl p-10 text-center">
        <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-brand" />
        <p className="mt-4 text-sm font-semibold text-slate-500">Carregando documento…</p>
      </div>
    )
  if (!documento)
    return (
      <div className="surface mx-auto max-w-xl p-10 text-center">
        <h1 className="text-xl font-bold text-brand">Documento não encontrado</h1>
        <Link
          to={admin ? '/admin/documentos' : '/vendedor/documentos'}
          className="btn-accent mt-5 inline-flex rounded-lg px-4 py-2"
        >
          Voltar
        </Link>
      </div>
    )
  const banco = solar.banco
  const cliente = banco.clientes.find((item) => item.codigo === documento.clienteId)
  // documento.vendedorId guarda o ID bruto do registro PocketBase — resolve contra a coleção
  const vendedor = banco.vendedores.find(
    (item) => item.id === documento.vendedorId || item.usuario === documento.vendedorId,
  )
  const condicao = banco.condicoes.find((item) => item.id === documento.condicaoPagamentoId)

  const comissao = comissaoDoDocumento(
    documento,
    banco.produtos,
    banco.vendedores,
    banco.politicas,
    banco.tabelas,
    banco.gruposFilhos,
  )
  const origem = documento.pedidoOrigem
    ? banco.documentos.find((item) => item.id === documento.pedidoOrigem)
    : undefined
  const whatsapp = linkWhatsapp(
    vendedor?.contato ?? '',
    `Olá, ${vendedor?.nome?.split(' ')[0] ?? ''}! Documento ${documento.numero} — ${cliente?.fantasia ?? documento.clienteId}. Total ${moeda(documento.total)}. Acesse o Portal Solar para consultar os detalhes.`,
  )

  const converter = async () => {
    setErro('')
    try {
      const pedido = await dadosVendedor.converterEmPedido(documento.id)
      navigate(`/vendedor/documentos/${pedido.id}`, {
        state: {
          sucesso: `${documento.numero} convertido em ${pedido.numero}, preservando o vínculo de origem.`,
        },
      })
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha na conversão.')
    }
  }
  const notificar = async () => {
    await solar.notificarDocumento(documento.id, 'manual')
    setAviso('Notificação registrada e e-mail preparado para o gestor.')
  }
  const mudarStatus = async (status: StatusDocumento) => {
    if (!window.confirm(`Confirma a alteração de ${documento.numero} para ${status}?`)) return
    await solar.alterarStatusDocumento(documento.id, status)
    setAviso(`Status alterado para ${status}. O log foi registrado.`)
  }
  const aprovar = async () => {
    setErro('')
    setProcessando(true)
    try {
      await solar.aprovarPedido(documento.id, mensagemGestor.trim())
      setAviso(`${documento.numero} aprovado. O vendedor foi notificado com o resultado.`)
      setMensagemGestor('')
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao aprovar o pedido.')
    } finally {
      setProcessando(false)
    }
  }
  const devolver = async () => {
    if (mensagemGestor.trim().length < 10)
      return setErro('Descreva o motivo da devolução (mínimo 10 caracteres).')
    setErro('')
    setProcessando(true)
    try {
      await solar.devolverPedido(documento.id, mensagemGestor.trim())
      setAviso(`${documento.numero} devolvido ao vendedor com o detalhe das alterações.`)
      setMensagemGestor('')
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao devolver o pedido.')
    } finally {
      setProcessando(false)
    }
  }

  return (
    <div className="mx-auto max-w-[1200px]">
      <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link
          to={admin ? '/admin/documentos' : '/vendedor/documentos'}
          className="flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-brand"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar aos documentos
        </Link>
        <div className="flex flex-wrap gap-2">
          {!admin && orcamentoEditavel(documento, banco.documentos) && (
            <Link
              to={
                documento.tipo === 'pedido'
                  ? `/vendedor/pedidos/${documento.id}/editar`
                  : `/vendedor/orcamentos/${documento.id}/editar`
              }
              className="flex items-center gap-2 rounded-lg border bg-white px-4 py-2.5 text-sm font-bold text-brand"
            >
              <Pencil className="h-4 w-4" />
              {documento.tipo === 'pedido' ? 'Editar e reenviar' : 'Editar'}
            </Link>
          )}
          {admin && documento.status === 'aguardando_aprovacao' && (
            <Link
              to={`/admin/${documento.tipo === 'pedido' ? 'pedidos' : 'orcamentos'}/${documento.id}/editar`}
              className="flex items-center gap-2 rounded-lg border bg-white px-4 py-2.5 text-sm font-bold text-brand"
            >
              <Pencil className="h-4 w-4" />
              Editar antes de aprovar
            </Link>
          )}
          {!admin && documento.tipo === 'orcamento' && documento.status !== 'cancelado' && (
            <button
              onClick={converter}
              className="btn-accent flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold"
            >
              <ShoppingCart className="h-4 w-4" />
              Converter em pedido
            </button>
          )}
          <a
            href={whatsapp}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-2 rounded-lg border bg-white px-4 py-2.5 text-sm font-bold text-green-700"
          >
            <MessageCircle className="h-4 w-4" />
            Enviar por WhatsApp
          </a>
          <button
            onClick={() =>
              baixarPdfDocumento(
                documento,
                cliente,
                banco.configuracoes,
                condicao,
                vendedor,
                banco.tabelas,
              ).catch((e) => setErro(e instanceof Error ? e.message : 'Falha ao gerar o PDF.'))
            }
            className="flex items-center gap-2 rounded-lg border bg-white px-4 py-2.5 text-sm font-bold text-brand"
          >
            <FileDown className="h-4 w-4" />
            Baixar PDF
          </button>
          <button
            onClick={notificar}
            className="flex items-center gap-2 rounded-lg border bg-white px-4 py-2.5 text-sm font-bold text-brand"
          >
            <Mail className="h-4 w-4" />
            Notificar gestor
          </button>
        </div>
      </div>
      {(aviso || erro) && (
        <div
          className={`no-print mb-5 flex items-center gap-2 rounded-lg border px-4 py-3 text-sm ${erro ? 'border-red-200 bg-red-50 text-red-700' : 'border-green-200 bg-green-50 text-green-700'}`}
        >
          {erro ? null : <CheckCircle2 className="h-4 w-4" />}
          {erro || aviso}
        </div>
      )}
      {!admin && documento.status === 'aguardando_aprovacao' && (
        <div className="no-print mb-5 flex items-center gap-2 rounded-lg border-2 border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
          Aguardando aprovação do gestor — este{' '}
          {documento.tipo === 'pedido' ? 'pedido' : 'orçamento'} não pode ser editado até a decisão.
        </div>
      )}
      {!admin && documento.status === 'aprovado' && !!documento.alteracoesGestor?.length && (
        <div className="no-print mb-5 rounded-lg border-2 border-green-300 bg-green-50 p-5">
          <div className="flex items-center gap-2">
            <ThumbsUp className="h-5 w-5 text-green-700" />
            <span className="font-bold text-green-800">
              {documento.tipo === 'pedido' ? 'Pedido' : 'Orçamento'} aprovado com alterações do
              gestor
            </span>
          </div>
          <div className="mt-3 rounded-lg border border-green-200 bg-white p-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              O que o gestor alterou (antes → agora)
            </p>
            <ul className="mt-2 space-y-1 text-sm leading-6 text-slate-700">
              {documento.alteracoesGestor.map((alt, i) => (
                <li key={`${alt.campo}-${alt.codigo ?? i}`}>
                  {alt.codigo && <strong className="text-brand">{alt.codigo}</strong>}
                  {alt.descricao && <span className="text-slate-500"> {alt.descricao}</span>}
                  <span className="ml-1 font-semibold">
                    {ROTULOS_CAMPO[alt.campo] ?? alt.campo}: {rotuloValor(alt)} →{' '}
                    {rotuloValor(alt, true, alt.campo === 'condicao' ? condicao?.nome : undefined)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          {documento.mensagemGestor && (
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-green-900">
              {documento.mensagemGestor}
            </p>
          )}
        </div>
      )}
      {!admin &&
        documento.status === 'devolvido' &&
        (documento.mensagemGestor || documento.alteracoesGestor?.length) && (
          <div className="no-print mb-5 rounded-lg border-2 border-red-300 bg-red-50 p-5">
            <div className="flex items-center gap-2">
              <ThumbsDown className="h-5 w-5 text-red-600" />
              <span className="font-bold text-red-700">
                {documento.tipo === 'pedido' ? 'Pedido' : 'Orçamento'} devolvido pelo gestor — veja
                o que ajustar
              </span>
            </div>
            {documento.alteracoesGestor && documento.alteracoesGestor.length > 0 && (
              <div className="mt-3 rounded-lg border border-red-200 bg-white p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  O que o gestor alterou (antes → agora)
                </p>
                <ul className="mt-2 space-y-1 text-sm leading-6 text-slate-700">
                  {documento.alteracoesGestor.map((alt, i) => (
                    <li key={`${alt.campo}-${alt.codigo ?? i}`}>
                      {alt.codigo && <strong className="text-brand">{alt.codigo}</strong>}
                      {alt.descricao && <span className="text-slate-500"> {alt.descricao}</span>}
                      <span className="ml-1 font-semibold">
                        {ROTULOS_CAMPO[alt.campo] ?? alt.campo}: {rotuloValor(alt)} →{' '}
                        {rotuloValor(
                          alt,
                          true,
                          alt.campo === 'condicao' ? condicao?.nome : undefined,
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-red-800">
              {documento.mensagemGestor}
            </p>
            <p className="mt-2 text-xs font-semibold text-red-700">
              Use "Editar e reenviar" no topo para ajustar e mandar novamente para aprovação.
            </p>
          </div>
        )}
      {admin && documento.status === 'aguardando_aprovacao' && (
        <div className="no-print mb-5 rounded-lg border-2 border-amber-300 bg-amber-50 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-amber-600" />
            <span className="font-bold text-amber-800">Aguardando sua aprovação</span>
            <span className="text-xs text-amber-700">
              Revise os valores, aprova, devolve para ajuste ou edita antes de aprovar.
            </span>
          </div>
          <textarea
            aria-label="Mensagem para o vendedor (justificativa da decisão)"
            value={mensagemGestor}
            onChange={(e) => setMensagemGestor(e.target.value)}
            rows={3}
            placeholder="Mensagem para o vendedor (opcional na aprovação; obrigatória na devolução)"
            className="mt-4 w-full rounded-lg border border-amber-300 bg-white p-3 text-sm"
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              disabled={processando}
              onClick={aprovar}
              className="flex items-center gap-2 rounded-lg bg-green-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
            >
              <ThumbsUp className="h-4 w-4" />
              Aprovar
            </button>
            <button
              disabled={processando}
              onClick={devolver}
              className="flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
            >
              <ThumbsDown className="h-4 w-4" />
              Devolver ao vendedor
            </button>
          </div>
        </div>
      )}
      {admin && documento.status !== 'aguardando_aprovacao' && (
        <div className="no-print mb-5 flex flex-wrap items-center gap-2 rounded-lg border bg-white p-4">
          <span className="mr-2 text-sm font-bold text-brand">Ações do gestor:</span>
          {(['aprovado', 'faturado'] as StatusDocumento[]).map((status) => (
            <button
              key={status}
              disabled={documento.status === status}
              onClick={() => mudarStatus(status)}
              className="rounded-lg border px-3 py-2 text-xs font-bold capitalize disabled:opacity-40"
            >
              {status}
            </button>
          ))}
          <button
            disabled={documento.status === 'cancelado'}
            onClick={() => mudarStatus('cancelado')}
            className="rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-600 disabled:opacity-40"
          >
            Cancelar
          </button>
          <button
            onClick={() =>
              baixarPdfDocumento(
                documento,
                cliente,
                banco.configuracoes,
                condicao,
                vendedor,
                banco.tabelas,
              ).catch((e) => setErro(e instanceof Error ? e.message : 'Falha ao gerar o PDF.'))
            }
            className="ml-auto flex items-center gap-1 text-xs font-bold text-brand"
          >
            <RefreshCw className="h-3 w-3" />
            Reemitir PDF
          </button>
        </div>
      )}
      <article className="print-document surface overflow-hidden bg-white">
        <header className="grid gap-5 border-b p-7 sm:grid-cols-[1fr_auto] sm:items-start">
          <div>
            <SolarLogo className="h-20" src={banco.configuracoes.logo} />
            <p className="mt-3 text-xs leading-5 text-slate-500">
              {banco.configuracoes.razaoSocial}
              <br />
              CNPJ {banco.configuracoes.cnpj}
              <br />
              {banco.configuracoes.endereco}, {banco.configuracoes.numero} ·{' '}
              {banco.configuracoes.cidade}/{banco.configuracoes.uf}
            </p>
          </div>
          <div className="sm:text-right">
            <div className="flex gap-2 sm:justify-end">
              <TipoBadge tipo={documento.tipo} />
              <StatusBadge status={documento.status} />
            </div>
            <h1 className="mt-3 text-3xl font-black text-brand">{documento.numero}</h1>
            <p className="mt-1 text-sm text-slate-500">
              Emitido em {dataHoraBR(documento.dataCriacao)}
            </p>
            {origem && (
              <p className="mt-2 text-xs font-semibold text-blue-700">
                Convertido de {origem.numero}
              </p>
            )}
          </div>
        </header>
        <section className="grid gap-5 border-b bg-slate-50 p-7 sm:grid-cols-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Cliente</p>
            <p className="mt-1 font-bold text-brand">{cliente?.fantasia}</p>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              {cliente?.razaoSocial}
              <br />
              {cliente?.cnpjCpf}
              <br />
              {cliente?.cidade}/{cliente?.uf}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Vendedor
            </p>
            <p className="mt-1 font-bold text-brand">{vendedor?.nome}</p>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              {vendedor?.email}
              <br />
              {vendedor?.contato}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Condição comercial
            </p>
            <p className="mt-1 font-bold text-brand">{condicao?.nome ?? '—'}</p>
            <p className="mt-1 text-xs leading-5 text-slate-500">{condicao?.observacoes}</p>
          </div>
        </section>
        <div className="overflow-x-auto p-7">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead>
              <tr className="border-b-2 border-slate-300 text-[10px] uppercase text-slate-500">
                <th className="py-3">Código / produto</th>
                <th className="py-3">Tabela</th>
                <th className="py-3 text-right">Quantidade</th>
                <th className="py-3 text-right">Preço tabela</th>
                <th className="py-3 text-right">Preço negociado</th>
                <th className="py-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {documento.itens.map((item) => (
                <tr key={item.codigo} className="border-b">
                  <td className="py-4">
                    <strong className="text-brand">{item.codigo}</strong>
                    <br />
                    <span>{item.descricao}</span>
                  </td>
                  <td className="py-4 tabular">
                    T{numeroDaTabela(banco.tabelas, tabelaDoItem(item, documento.tabelaPreco))}
                  </td>
                  <td className="py-4 text-right tabular">{item.quantidade}</td>
                  <td className="py-4 text-right tabular">{moeda(item.precoTabela)}</td>
                  <td className="py-4 text-right tabular">{moeda(item.precoNegociado)}</td>
                  <td className="py-4 text-right font-bold tabular">{moeda(item.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <section className="grid gap-7 border-t p-7 sm:grid-cols-[1fr_320px]">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Observações
            </p>
            <p className="mt-2 whitespace-pre-wrap text-xs leading-5 text-slate-600">
              {documento.observacoes || 'Sem observações.'}
            </p>
            {documento.justificativa && (
              <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3">
                <p className="text-[10px] font-bold uppercase text-amber-700">Justificativa</p>
                <p className="mt-1 text-xs text-amber-800">{documento.justificativa}</p>
              </div>
            )}
          </div>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <strong>{moeda(documento.subtotal)}</strong>
            </div>
            <div className="flex justify-between text-red-600">
              <span>Desconto geral</span>
              <strong>- {moeda(documento.descontoGeral)}</strong>
            </div>
            <div className="flex justify-between text-green-700">
              <span>Acréscimo geral</span>
              <strong>+ {moeda(documento.acrescimoGeral)}</strong>
            </div>
            {documento.acrescimoFinanceiro && documento.acrescimoFinanceiro.percentual > 0 && (
              <div className="flex justify-between text-green-700">
                <span>
                  Acréscimo financeiro
                  {documento.acrescimoFinanceiro.condicaoNome
                    ? ` (${documento.acrescimoFinanceiro.condicaoNome})`
                    : ''}
                  <br />
                  <span className="text-xs font-normal">
                    {rotuloAcrescimoSnapshot(documento.acrescimoFinanceiro)}
                  </span>
                </span>
                <strong>+ {moeda(documento.acrescimoFinanceiro.valor)}</strong>
              </div>
            )}
            <div className="mt-3 flex justify-between border-t pt-3 text-xl text-brand">
              <span className="font-bold">
                {documento.acrescimoFinanceiro && documento.acrescimoFinanceiro.percentual > 0
                  ? 'Total final (com acréscimo)'
                  : 'Total'}
              </span>
              <strong>{moeda(documento.total)}</strong>
            </div>
          </div>
        </section>
        <footer className="border-t bg-slate-50 px-7 py-4 text-center text-[10px] text-slate-400">
          Documento comercial gerado pelo Portal Solar · {banco.configuracoes.telefones} ·{' '}
          {banco.configuracoes.emailGestor}
        </footer>
      </article>
      <section className="no-print surface mt-6 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b p-5">
          <div>
            <h2 className="font-bold text-brand">Extrato de comissão estimada</h2>
            <p className="text-xs text-slate-500">
              {comissao.politicaNome} · vigência {dataBR(comissao.vigenciaInicio)}
            </p>
          </div>
          <strong className="text-xl tabular text-accent">{moeda(comissao.total)}</strong>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3">Produto</th>
                <th className="px-5 py-3">Grupo Filho</th>
                <th className="px-5 py-3">Tabela</th>
                <th className="px-5 py-3 text-right">Base efetiva</th>
                <th className="px-5 py-3 text-right">Percentual</th>
                <th className="px-5 py-3 text-right">Comissão</th>
              </tr>
            </thead>
            <tbody>
              {comissao.linhas.map((linha) => (
                <tr key={linha.codigo} className="border-t">
                  <td className="px-5 py-3">
                    <strong>{linha.codigo}</strong>
                    <p className="text-xs text-slate-500">{linha.produto}</p>
                  </td>
                  <td className="px-5 py-3">{linha.grupoFilho}</td>
                  <td className="px-5 py-3">{linha.tabela}</td>
                  <td className="px-5 py-3 text-right tabular">{moeda(linha.base)}</td>
                  <td className="px-5 py-3 text-right tabular">{percentual(linha.percentual)}</td>
                  <td className="px-5 py-3 text-right font-bold tabular">{moeda(linha.valor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex items-start gap-2 border-t bg-blue-50 px-5 py-4 text-xs leading-5 text-blue-800">
          <BellRing className="mt-0.5 h-4 w-4 shrink-0" />A comissão usa o valor efetivamente
          negociado. Descontos gerais são rateados proporcionalmente. Este extrato é um snapshot da
          regra vigente na emissão e não muda com alterações futuras.
        </div>
      </section>
      <button
        onClick={() => window.print()}
        className="no-print mt-5 hidden items-center gap-2 text-sm"
      >
        <Printer className="h-4 w-4" />
        Imprimir
      </button>
    </div>
  )
}
