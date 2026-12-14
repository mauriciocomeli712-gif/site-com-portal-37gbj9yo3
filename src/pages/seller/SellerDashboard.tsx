import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BadgePercent,
  Building2,
  CircleDollarSign,
  FileText,
  ShoppingCart,
  Target,
} from 'lucide-react'
import { StatusBadge, TipoBadge } from '@/components/StatusBadge'
import { comissaoDoDocumento } from '@/lib/comissao'
import { dataBR, dataHoraBR, moeda } from '@/lib/format'
import { useDadosVendedor, useSolar } from '@/store/SolarStore'
import { useColecoes } from '@/store/use-colecoes'

export default function SellerDashboard() {
  const dados = useDadosVendedor()
  const { banco, marcarAvisoLido } = useSolar()
  // visão usa documentos, clientes, políticas e avisos além do catálogo da fase 1
  useColecoes(['documentos', 'clientes', 'politicas', 'avisos'])
  const vendedor = dados.vendedor
  if (!vendedor) return null
  const agora = new Date()
  const docsMes = dados.documentos.filter((doc) => {
    const data = new Date(doc.dataCriacao)
    return data.getMonth() === agora.getMonth() && data.getFullYear() === agora.getFullYear()
  })
  const pedidos = docsMes.filter((doc) => doc.tipo === 'pedido' && doc.status !== 'cancelado')
  const faturamento = pedidos.reduce((soma, doc) => soma + doc.total, 0)
  const comissao = pedidos.reduce(
    (soma, doc) =>
      soma +
      comissaoDoDocumento(
        doc,
        banco.produtos,
        banco.vendedores,
        banco.politicas,
        banco.tabelas,
        banco.gruposFilhos,
      ).total,
    0,
  )
  const cartoes = [
    [
      'Meus clientes',
      dados.clientes.length,
      'Carteira ativa',
      Building2,
      'text-blue-700 bg-blue-50',
    ],
    [
      'Orçamentos abertos',
      dados.documentos.filter(
        (doc) => doc.tipo === 'orcamento' && ['rascunho', 'enviado'].includes(doc.status),
      ).length,
      'Aguardando avanço',
      FileText,
      'text-slate-700 bg-slate-100',
    ],
    [
      'Pedidos no mês',
      pedidos.length,
      moeda(faturamento),
      ShoppingCart,
      'text-green-700 bg-green-50',
    ],
    [
      'Bonificações',
      docsMes.filter((doc) => doc.tipo === 'bonificacao').length,
      'No período',
      BadgePercent,
      'text-amber-700 bg-amber-50',
    ],
    [
      'Meta mensal',
      `${Math.min(100, Math.round((faturamento / vendedor.metaMensal) * 100))}%`,
      `${moeda(faturamento)} de ${moeda(vendedor.metaMensal)}`,
      Target,
      'text-purple-700 bg-purple-50',
    ],
    [
      'Comissão estimada',
      moeda(comissao),
      'Documentos emitidos',
      CircleDollarSign,
      'text-orange-700 bg-orange-50',
    ],
  ] as const
  const politica = banco.politicas.find((item) => item.id === vendedor.politicaComissaoId)

  return (
    <div className="mx-auto max-w-[1500px]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-slate-500">Olá, {vendedor.nome.split(' ')[0]}.</p>
          <h1 className="mt-1 text-2xl font-bold text-brand sm:text-3xl">Seu painel comercial</h1>
          <p className="mt-1 text-sm text-slate-500">
            Acompanhe sua carteira e transforme oportunidades em pedidos.
          </p>
        </div>
        <Link
          to="/vendedor/orcamentos/novo"
          className="btn-accent rounded-lg px-5 py-3 text-sm font-bold"
        >
          + Novo orçamento
        </Link>
      </div>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {cartoes.map(([titulo, valor, apoio, Icone, classe], indice) => (
          <article
            key={titulo}
            className="surface card-enter p-5"
            style={{ animationDelay: `${indice * 50}ms` }}
          >
            <div className={`grid h-10 w-10 place-items-center rounded-lg ${classe}`}>
              <Icone className="h-5 w-5" />
            </div>
            <p className="mt-4 text-xs font-semibold text-slate-500">{titulo}</p>
            <p className="mt-1 text-2xl font-bold tabular text-brand">{valor}</p>
            <p className="mt-1 truncate text-xs text-slate-400">{apoio}</p>
          </article>
        ))}
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <section className="surface overflow-hidden">
          <div className="flex items-center justify-between border-b p-5">
            <div>
              <h2 className="font-bold text-brand">Documentos recentes</h2>
              <p className="text-xs text-slate-500">Últimas movimentações da sua carteira</p>
            </div>
            <Link
              to="/vendedor/documentos"
              className="flex items-center gap-1 text-xs font-bold text-accent"
            >
              Ver todos <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[650px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Documento</th>
                  <th className="px-5 py-3">Cliente</th>
                  <th className="px-5 py-3">Data</th>
                  <th className="px-5 py-3">Total</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {dados.documentos.slice(0, 6).map((doc) => {
                  const cliente = dados.clientes.find((item) => item.codigo === doc.clienteId)
                  return (
                    <tr key={doc.id} className="border-t hover:bg-slate-50">
                      <td className="px-5 py-3">
                        <Link
                          to={`/vendedor/documentos/${doc.id}`}
                          className="font-bold text-brand hover:text-accent"
                        >
                          {doc.numero}
                        </Link>
                        <div className="mt-1">
                          <TipoBadge tipo={doc.tipo} />
                        </div>
                      </td>
                      <td className="px-5 py-3">{cliente?.fantasia}</td>
                      <td className="px-5 py-3">{dataBR(doc.dataCriacao)}</td>
                      <td className="px-5 py-3 font-semibold tabular">{moeda(doc.total)}</td>
                      <td className="px-5 py-3">
                        <StatusBadge status={doc.status} />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
        {dados.avisos.length > 0 && (
          <section className="surface overflow-hidden xl:col-span-2">
            <div className="flex items-center justify-between border-b p-5">
              <div>
                <h2 className="font-bold text-brand">Avisos do gestor</h2>
                <p className="text-xs text-slate-500">
                  Aprovações, devoluções e alterações nos seus documentos
                </p>
              </div>
              {dados.avisos.some((a) => !a.lida) && (
                <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
                  {dados.avisos.filter((a) => !a.lida).length} não lido(s)
                </span>
              )}
            </div>
            <ul className="divide-y">
              {dados.avisos.slice(0, 5).map((aviso) => (
                <li key={aviso.id} className={`p-5 ${aviso.lida ? '' : 'bg-amber-50/60'}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-bold text-brand">
                      {!aviso.lida && (
                        <span className="mr-2 inline-block h-2 w-2 rounded-full bg-amber-500" />
                      )}
                      {aviso.assunto ?? 'Aviso do gestor'}
                    </p>
                    <span className="text-xs text-slate-400">{dataHoraBR(aviso.data)}</span>
                  </div>
                  {aviso.documentoId && (
                    <Link
                      to={`/vendedor/documentos/${aviso.documentoId}`}
                      className="mt-1 inline-flex text-xs font-bold text-accent hover:underline"
                    >
                      Ver documento {aviso.documentoNumero}
                    </Link>
                  )}
                  {aviso.mensagem && (
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">
                      {aviso.mensagem}
                    </p>
                  )}
                  {!aviso.lida && (
                    <button
                      onClick={() => void marcarAvisoLido(aviso.id)}
                      className="mt-2 text-xs font-semibold text-slate-500 hover:text-brand"
                    >
                      Marcar como lido
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
        <section className="surface p-5">
          <h2 className="font-bold text-brand">Sua política de comissão</h2>
          <div className="mt-4 rounded-lg border border-orange-100 bg-orange-50 p-4">
            <p className="text-xs font-bold uppercase text-orange-700">
              {politica?.tipo.replaceAll('_', ' ')}
            </p>
            <p className="mt-1 font-bold text-brand">{politica?.nome}</p>
            <p className="mt-2 text-xs leading-5 text-slate-600">
              A base é sempre o valor efetivamente vendido. Descontos reduzem a comissão
              proporcionalmente e vendas acima da tabela consideram todo o valor negociado.
            </p>
          </div>
          <div className="mt-5">
            <div className="flex justify-between text-sm">
              <span>Progresso da meta</span>
              <strong>{moeda(faturamento)}</strong>
            </div>
            <div className="mt-2 h-3 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full brand-accent"
                style={{ width: `${Math.min(100, (faturamento / vendedor.metaMensal) * 100)}%` }}
              />
            </div>
            <div className="mt-2 flex justify-between text-xs text-slate-400">
              <span>0</span>
              <span>{moeda(vendedor.metaMensal)}</span>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
