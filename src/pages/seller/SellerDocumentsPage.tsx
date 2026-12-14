import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, FileSearch, Pencil, Search } from 'lucide-react'
import { StatusBadge, TipoBadge } from '@/components/StatusBadge'
import { dataBR, moeda, normaliza } from '@/lib/format'
import { orcamentoEditavel } from '@/lib/edicao'
import { useDadosVendedor } from '@/store/SolarStore'
import { useColecoes } from '@/store/use-colecoes'
import type { StatusDocumento, TipoDocumento } from '@/types'

export default function SellerDocumentsPage() {
  const dados = useDadosVendedor()
  // histórico lê documentos + clientes (nomes na lista)
  useColecoes(['documentos', 'clientes'])
  const [tipo, setTipo] = useState<'todos' | TipoDocumento>('todos')
  const [status, setStatus] = useState<'todos' | StatusDocumento>('todos')
  const [cliente, setCliente] = useState('')
  const [inicio, setInicio] = useState('')
  const [fim, setFim] = useState('')
  const [busca, setBusca] = useState('')
  const filtrados = useMemo(
    () =>
      dados.documentos.filter((doc) => {
        const clienteEncontrado = dados.clientes.find((item) => item.codigo === doc.clienteId)
        const data = doc.dataCriacao.slice(0, 10)
        return (
          (tipo === 'todos' || doc.tipo === tipo) &&
          (status === 'todos' || doc.status === status) &&
          (!cliente || doc.clienteId === cliente) &&
          (!inicio || data >= inicio) &&
          (!fim || data <= fim) &&
          (!busca ||
            normaliza(`${doc.numero} ${clienteEncontrado?.fantasia ?? ''}`).includes(
              normaliza(busca),
            ))
        )
      }),
    [dados.documentos, dados.clientes, tipo, status, cliente, inicio, fim, busca],
  )
  return (
    <div className="mx-auto max-w-[1500px]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-accent">
            Histórico comercial
          </p>
          <h1 className="mt-1 text-2xl font-bold text-brand sm:text-3xl">Meus documentos</h1>
          <p className="mt-2 text-sm text-slate-500">
            Orçamentos, pedidos e bonificações com rastreabilidade completa.
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            to="/vendedor/bonificacoes/nova"
            className="rounded-lg border bg-white px-4 py-2.5 text-sm font-bold text-brand"
          >
            Nova bonificação
          </Link>
          <Link
            to="/vendedor/orcamentos/novo"
            className="btn-accent rounded-lg px-4 py-2.5 text-sm font-bold"
          >
            Novo orçamento
          </Link>
        </div>
      </div>
      <section className="surface mt-6 p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Documento ou cliente"
              className="h-11 w-full rounded-lg border pl-10 pr-3 text-sm"
            />
          </div>
          <select
            value={tipo}
            onChange={(e) => setTipo(e.target.value as typeof tipo)}
            className="h-11 rounded-lg border bg-white px-3 text-sm"
          >
            <option value="todos">Todos os tipos</option>
            <option value="orcamento">Orçamentos</option>
            <option value="pedido">Pedidos</option>
            <option value="bonificacao">Bonificações</option>
          </select>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as typeof status)}
            className="h-11 rounded-lg border bg-white px-3 text-sm"
          >
            <option value="todos">Todos os status</option>
            <option value="rascunho">Rascunho</option>
            <option value="enviado">Enviado</option>
            <option value="aguardando_aprovacao">Aguardando aprovação</option>
            <option value="aprovado">Aprovado</option>
            <option value="devolvido">Devolvido</option>
            <option value="faturado">Faturado</option>
            <option value="cancelado">Cancelado</option>
          </select>
          <input
            type="date"
            value={inicio}
            onChange={(e) => setInicio(e.target.value)}
            aria-label="Data inicial"
            className="h-11 rounded-lg border px-3 text-sm"
          />
          <input
            type="date"
            value={fim}
            onChange={(e) => setFim(e.target.value)}
            aria-label="Data final"
            className="h-11 rounded-lg border px-3 text-sm"
          />
        </div>
        <select
          value={cliente}
          onChange={(e) => setCliente(e.target.value)}
          className="mt-3 h-11 w-full rounded-lg border bg-white px-3 text-sm sm:max-w-sm"
        >
          <option value="">Todos os clientes</option>
          {dados.clientes.map((item) => (
            <option key={item.codigo} value={item.codigo}>
              {item.fantasia}
            </option>
          ))}
        </select>
      </section>
      <section className="surface mt-5 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-4">Documento</th>
                <th className="px-5 py-4">Cliente</th>
                <th className="px-5 py-4">Data</th>
                <th className="px-5 py-4">Tabela</th>
                <th className="px-5 py-4 text-right">Total</th>
                <th className="px-5 py-4">Status</th>
                <th className="px-5 py-4" />
              </tr>
            </thead>
            <tbody>
              {filtrados.map((doc) => {
                const clienteDoc = dados.clientes.find((item) => item.codigo === doc.clienteId)
                return (
                  <tr key={doc.id} className="border-t hover:bg-slate-50">
                    <td className="px-5 py-4">
                      <strong className="text-brand">{doc.numero}</strong>
                      <div className="mt-1">
                        <TipoBadge tipo={doc.tipo} />
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <p className="font-medium">{clienteDoc?.fantasia}</p>
                      <p className="text-xs text-slate-400">{clienteDoc?.codigo}</p>
                    </td>
                    <td className="px-5 py-4">{dataBR(doc.dataCriacao)}</td>
                    <td className="px-5 py-4">Tabela {doc.tabelaPreco}</td>
                    <td className="px-5 py-4 text-right font-bold tabular">{moeda(doc.total)}</td>
                    <td className="px-5 py-4">
                      <StatusBadge status={doc.status} />
                    </td>
                    <td className="px-5 py-4 text-right">
                      <div className="flex items-center justify-end gap-3">
                        {orcamentoEditavel(doc, dados.documentos) && (
                          <Link
                            to={
                              doc.tipo === 'pedido'
                                ? `/vendedor/pedidos/${doc.id}/editar`
                                : `/vendedor/orcamentos/${doc.id}/editar`
                            }
                            className="inline-flex items-center gap-1 text-xs font-bold text-brand"
                          >
                            <Pencil className="h-3 w-3" />
                            {doc.tipo === 'pedido' ? 'Reenviar' : 'Editar'}
                          </Link>
                        )}
                        <Link
                          to={`/vendedor/documentos/${doc.id}`}
                          className="inline-flex items-center gap-1 text-xs font-bold text-accent"
                        >
                          Detalhes <ChevronRight className="h-3 w-3" />
                        </Link>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {!filtrados.length && (
          <div className="py-16 text-center">
            <FileSearch className="mx-auto h-10 w-10 text-slate-300" />
            <h2 className="mt-3 font-bold text-brand">Nenhum documento encontrado</h2>
            <p className="mt-1 text-sm text-slate-500">Altere os filtros para ampliar a busca.</p>
          </div>
        )}
      </section>
    </div>
  )
}
