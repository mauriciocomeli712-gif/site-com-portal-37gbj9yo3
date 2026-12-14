import {
  Award,
  BadgePercent,
  CircleDollarSign,
  FileText,
  Receipt,
  ShoppingCart,
  UserRoundX,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { AdminPage } from '@/components/AdminPage'
import { ErroTela } from '@/components/ErroTela'
import { ListaCarregando, ListaErro } from '@/components/EstadoDados'
import { comissaoDoDocumento } from '@/lib/comissao'
import { moeda } from '@/lib/format'
import { useSolar } from '@/store/SolarStore'
import { useColecoes } from '@/store/use-colecoes'

/** Número seguro: null/undefined/NaN/string do PocketBase → 0 (soma nunca vira NaN). */
const paraNumero = (v: unknown): number => Number(v) || 0

export default function AdminDashboard() {
  const { banco } = useSolar()
  // visão usa documentos, clientes, políticas e leads além do catálogo da fase 1
  const { status, mensagemErro, tentarNovamente } = useColecoes([
    'documentos',
    'clientes',
    'politicas',
    'leads',
  ])
  const diasSemCompra = Number(banco.configuracoes?.diasSemCompra) || 30
  // PocketBase pode devolver json vazio como null: itens malformados não somam,
  // o resto da lista segue (mesma régua do pipeline de produtos)
  const pedidos = banco.documentos.filter(
    (doc) => doc.tipo === 'pedido' && ['aprovado', 'faturado'].includes(doc.status),
  )
  const faturamento = pedidos.reduce((soma, doc) => soma + paraNumero(doc.total), 0)
  const ticket = pedidos.length ? faturamento / pedidos.length : 0
  const bonificacoes = banco.documentos.filter(
    (doc) => doc.tipo === 'bonificacao' && doc.status !== 'cancelado',
  )
  const valorBonificado = bonificacoes.reduce(
    (soma, doc) =>
      soma +
      (doc.itens ?? []).reduce(
        (a, item) =>
          a +
          (paraNumero(item.precoTabela) || 0) * (paraNumero(item.quantidade) || 0) -
          paraNumero(item.total),
        0,
      ),
    0,
  )
  const margemMedia = pedidos.length
    ? pedidos.reduce((soma, doc) => {
        const custo = (doc.itens ?? []).reduce(
          (total, item) =>
            total +
            (banco.produtos.find((p) => p.codigo === item.codigo)?.custo ?? 0) *
              (paraNumero(item.quantidade) || 0),
          0,
        )
        return soma + (doc.total ? ((doc.total - custo) / doc.total) * 100 : 0)
      }, 0) / pedidos.length
    : 0
  const comissoes = banco.vendedores
    .map((vendedor) => ({
      vendedor,
      total: banco.documentos
        .filter(
          (doc) =>
            doc.vendedorId === vendedor.id && doc.tipo === 'pedido' && doc.status !== 'cancelado',
        )
        .reduce(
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
        ),
    }))
    .sort((a, b) => b.total - a.total)
  const ranking = banco.vendedores
    .map((vendedor) => ({
      nome: vendedor.nome ?? '(sem nome)',
      total: pedidos
        .filter((doc) => doc.vendedorId === vendedor.id)
        .reduce((soma, doc) => soma + paraNumero(doc.total), 0),
    }))
    .sort((a, b) => b.total - a.total)
  const maxRanking = Math.max(...ranking.map((item) => item.total), 1)
  const volumes = new Map<string, number>()
  pedidos.forEach((doc) => {
    ;(doc.itens ?? []).forEach((item) => {
      volumes.set(item.codigo, (volumes.get(item.codigo) ?? 0) + (paraNumero(item.quantidade) || 0))
    })
  })
  const maisVendidos = [...volumes.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([codigo, volume]) => ({
      produto: banco.produtos.find((item) => item.codigo === codigo),
      volume,
    }))
  const clientesComCompra = new Set(
    pedidos
      .filter(
        (doc) => Date.now() - new Date(doc.dataCriacao ?? 0).getTime() < diasSemCompra * 86400000,
      )
      .map((doc) => doc.clienteId),
  )
  const inativos = banco.clientes.filter((cliente) => !clientesComCompra.has(cliente.codigo))
  const totalNotificacoes = (banco.notificacoes ?? []).length
  const cards = [
    [
      'Faturamento',
      moeda(faturamento),
      'Pedidos aprovados e faturados',
      CircleDollarSign,
      'bg-green-50 text-green-700',
    ],
    [
      'Pedidos',
      pedidos.length,
      'No período demonstrativo',
      ShoppingCart,
      'bg-blue-50 text-blue-700',
    ],
    ['Ticket médio', moeda(ticket), 'Média por pedido', Receipt, 'bg-purple-50 text-purple-700'],
    [
      'Margem realizada',
      `${margemMedia.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`,
      'Sobre o preço vendido',
      Award,
      'bg-orange-50 text-orange-700',
    ],
    [
      'Bonificações',
      moeda(valorBonificado),
      `${bonificacoes.length} documento(s)`,
      BadgePercent,
      'bg-amber-50 text-amber-700',
    ],
    [
      'Clientes sem compra',
      inativos.length,
      `Há mais de ${diasSemCompra} dias`,
      UserRoundX,
      'bg-red-50 text-red-700',
    ],
  ] as const
  return (
    <AdminPage
      titulo="Visão gerencial"
      subtitulo="Indicadores consolidados da operação comercial, margens e comissões."
    >
      {status !== 'pronto' && (
        <div className="surface p-5">
          {status === 'carregando' ? (
            <ListaCarregando linhas={6} />
          ) : (
            <ListaErro mensagem={mensagemErro} tentarNovamente={tentarNovamente} />
          )}
        </div>
      )}
      {status === 'pronto' && (
        <ErroTela onTentarNovamente={tentarNovamente}>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
            {cards.map(([titulo, valor, apoio, Icone, classe], indice) => (
              <article
                key={titulo}
                className="surface card-enter p-5"
                style={{ animationDelay: `${indice * 45}ms` }}
              >
                <div className={`grid h-10 w-10 place-items-center rounded-lg ${classe}`}>
                  <Icone className="h-5 w-5" />
                </div>
                <p className="mt-4 text-xs font-semibold text-slate-500">{titulo}</p>
                <p className="mt-1 text-2xl font-bold tabular text-brand">{valor}</p>
                <p className="mt-1 text-xs text-slate-400">{apoio}</p>
              </article>
            ))}
          </div>
          <div className="mt-6 grid gap-6 xl:grid-cols-2">
            <section className="surface p-5">
              <h2 className="font-bold text-brand">Ranking de vendedores</h2>
              <p className="text-xs text-slate-500">Valor dos pedidos válidos</p>
              <div className="mt-6 space-y-5">
                {ranking.map((item, indice) => (
                  <div key={item.nome}>
                    <div className="mb-2 flex justify-between text-sm">
                      <span>
                        <strong className="mr-2 text-slate-400">{indice + 1}º</strong>
                        {item.nome}
                      </span>
                      <strong>{moeda(item.total)}</strong>
                    </div>
                    <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${indice === 0 ? 'brand-accent' : 'bg-[#0F2A47]'}`}
                        style={{ width: `${(item.total / maxRanking) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
            <section className="surface p-5">
              <h2 className="font-bold text-brand">Comissão consolidada a pagar</h2>
              <p className="text-xs text-slate-500">Snapshots dos documentos emitidos</p>
              <div className="mt-4 divide-y">
                {comissoes.map((item) => (
                  <div key={item.vendedor.id} className="flex items-center justify-between py-4">
                    <div>
                      <p className="font-semibold">{item.vendedor.nome}</p>
                      <p className="text-xs text-slate-400">
                        {
                          banco.politicas.find((pol) => pol.id === item.vendedor.politicaComissaoId)
                            ?.nome
                        }
                      </p>
                    </div>
                    <strong className="tabular text-accent">{moeda(item.total)}</strong>
                  </div>
                ))}
              </div>
            </section>
            <section className="surface p-5">
              <h2 className="font-bold text-brand">Produtos mais vendidos</h2>
              <div className="mt-4 divide-y">
                {maisVendidos.map((item, indice) => (
                  <div key={item.produto?.codigo} className="flex items-center gap-3 py-3">
                    <span className="grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-xs font-bold">
                      {indice + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{item.produto?.descricao}</p>
                      <p className="text-xs text-slate-400">
                        {item.produto?.codigo} · {item.produto?.grupoFilho}
                      </p>
                    </div>
                    <strong className="text-sm">{item.volume} un.</strong>
                  </div>
                ))}
              </div>
            </section>
            <section className="surface p-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-bold text-brand">Leads e notificações</h2>
                  <p className="text-xs text-slate-500">Fila de atendimento e comunicação</p>
                </div>
                <FileText className="h-6 w-6 text-accent" />
              </div>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <div className="rounded-lg bg-blue-50 p-4">
                  <p className="text-2xl font-bold text-blue-700">
                    {banco.leads.filter((item) => item.status === 'novo').length}
                  </p>
                  <p className="text-xs text-blue-700">Leads novos</p>
                </div>
                <div className="rounded-lg bg-orange-50 p-4">
                  <p className="text-2xl font-bold text-orange-700">{totalNotificacoes}</p>
                  <p className="text-xs text-orange-700">Registros no log</p>
                </div>
              </div>
              <div className="mt-4 space-y-2">
                {banco.leads.slice(0, 3).map((lead) => (
                  <div key={lead.id} className="rounded-lg border p-3">
                    <p className="text-sm font-semibold">
                      {lead.nome} · {lead.empresa}
                    </p>
                    <p className="mt-1 truncate text-xs text-slate-400">{lead.mensagem}</p>
                  </div>
                ))}
                {!banco.leads.length && (
                  <p className="py-4 text-center text-sm text-slate-400">Nenhum lead recebido.</p>
                )}
              </div>
              <Link
                to="/admin/notificacoes"
                className="mt-4 inline-flex text-xs font-bold text-accent"
              >
                Ver central de notificações →
              </Link>
            </section>
          </div>
        </ErroTela>
      )}
    </AdminPage>
  )
}
