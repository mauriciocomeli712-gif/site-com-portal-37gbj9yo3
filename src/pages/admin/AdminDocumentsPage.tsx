import { useMemo, useState } from 'react'
import { Download, Eye, Search, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { AdminPage } from '@/components/AdminPage'
import { ErroTela } from '@/components/ErroTela'
import { ListaCarregando, ListaErro } from '@/components/EstadoDados'
import { StatusBadge, TipoBadge } from '@/components/StatusBadge'
import { dataBR, downloadTexto, escapaCsv, moeda, normaliza } from '@/lib/format'
import { baixarPdfDocumento } from '@/lib/pdf-documento'
import pb from '@/lib/pocketbase/client'
import { garantirAuthPb } from '@/lib/pocketbase/auth'
import { useSolar } from '@/store/SolarStore'
import { useColecoes } from '@/store/use-colecoes'
import type { StatusDocumento, TipoDocumento } from '@/types'

export default function AdminDocumentsPage() {
  const { banco, recarregar } = useSolar()
  // lista + filtros usam documentos, clientes e vendedores
  const {
    status: statusColecoes,
    mensagemErro,
    tentarNovamente,
  } = useColecoes(['documentos', 'clientes'])
  const [busca, setBusca] = useState('')
  const [tipo, setTipo] = useState<'todos' | TipoDocumento>('todos')
  const [status, setStatus] = useState<'todos' | StatusDocumento>('todos')
  const [vendedor, setVendedor] = useState('')
  const [excluindoId, setExcluindoId] = useState('')
  const documentos = useMemo(
    () =>
      banco.documentos
        .filter((doc) => {
          // registro malformado (json null/sem id do PocketBase): pula com aviso
          // em vez de crashar a lista inteira — o restante renderiza normal
          if (!doc?.id) {
            console.warn('[Documentos] registro malformado ignorado:', doc)
            return false
          }
          const c = banco.clientes.find((x) => x.codigo === doc.clienteId)
          return (
            (tipo === 'todos' || doc.tipo === tipo) &&
            (status === 'todos' || doc.status === status) &&
            (!vendedor || doc.vendedorId === vendedor) &&
            (!busca ||
              normaliza(`${doc.numero ?? ''} ${c?.fantasia ?? ''}`).includes(normaliza(busca)))
          )
        })
        .map((doc) => ({
          ...doc,
          // fallbacks: campos nulos/ausentes não derrubam a linha nem viram NaN
          dataCriacao: doc.dataCriacao ?? '',
          total: Number(doc.total) || 0,
        })),
    [banco, busca, tipo, status, vendedor],
  )
  const vendedorPorId = (id: string) => banco.vendedores.find((v) => v.id === id)
  const excluir = async (doc: (typeof documentos)[number]) => {
    if (!window.confirm(`Excluir ${doc.numero ?? 'documento'}? Esta ação não pode ser desfeita.`))
      return
    setExcluindoId(doc.id)
    try {
      // sessão PocketBase antes do delete (DELETE anônimo devolve 404) e, se o
      // token morreu entre a checagem e a chamada, renova e tenta DE NOVO —
      // "The requested resource wasn't found" em registro existente é 99% sessão
      await garantirAuthPb()
      try {
        await pb.collection('documentos').delete(doc.id)
      } catch (primeiro) {
        const status = (primeiro as { status?: number }).status
        if (status !== 404) throw primeiro
        // 404 em registro que a tela acabou de listar pode ser token válido só
        // no formato: força reautenticação e repete a exclusão do MESMO id
        pb.authStore.clear()
        await garantirAuthPb()
        await pb.collection('documentos').delete(doc.id)
      }
      recarregar()
    } catch (erro) {
      alert(
        `Falha ao excluir o documento ${doc.numero ?? doc.id}: ${
          erro instanceof Error ? erro.message : 'erro desconhecido'
        }. Se o erro persistir, recarregue a página (F5) e tente novamente.`,
      )
    } finally {
      setExcluindoId('')
    }
  }
  const exportar = () => {
    const cab =
      'numero;tipo;status;data;cliente;vendedor;tabela;subtotal;descontoGeral;acrescimoGeral;total;pedidoOrigem'
    const linhas = documentos.map((d) =>
      [
        d.numero,
        d.tipo,
        d.status,
        d.dataCriacao,
        d.clienteId,
        vendedorPorId(d.vendedorId)?.nome ?? d.vendedorId,
        d.tabelaPreco,
        d.subtotal,
        d.descontoGeral,
        d.acrescimoGeral,
        d.total,
        d.pedidoOrigem ?? '',
      ]
        .map(escapaCsv)
        .join(';'),
    )
    downloadTexto(
      `\uFEFF${[cab, ...linhas].join('\n')}`,
      'documentos-solar.csv',
      'text/csv;charset=utf-8',
    )
  }
  return (
    <AdminPage
      titulo="Documentos"
      subtitulo="Visão de todos os vendedores, aprovação, cancelamento, reemissão e exportação."
      acao={
        <button
          onClick={exportar}
          className="flex items-center gap-2 rounded-lg border bg-white px-4 py-2.5 text-sm font-bold text-brand"
        >
          <Download className="h-4 w-4" />
          Exportar
        </button>
      }
    >
      <section className="surface p-4">
        <div className="grid gap-3 md:grid-cols-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Número ou cliente"
              className="h-11 w-full rounded-lg border pl-10 pr-3 text-sm"
            />
          </div>
          <select
            value={tipo}
            onChange={(e) => setTipo(e.target.value as typeof tipo)}
            className="h-11 rounded-lg border bg-white px-3 text-sm"
          >
            <option value="todos">Todos os tipos</option>
            <option value="orcamento">Orçamento</option>
            <option value="pedido">Pedido</option>
            <option value="bonificacao">Bonificação</option>
          </select>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as typeof status)}
            className="h-11 rounded-lg border bg-white px-3 text-sm"
          >
            <option value="todos">Todos os status</option>
            {(
              [
                'aguardando_aprovacao',
                'devolvido',
                'rascunho',
                'enviado',
                'aprovado',
                'faturado',
                'cancelado',
              ] as StatusDocumento[]
            ).map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <select
            value={vendedor}
            onChange={(e) => setVendedor(e.target.value)}
            className="h-11 rounded-lg border bg-white px-3 text-sm"
          >
            <option value="">Todos os vendedores</option>
            {banco.vendedores.map((v) => (
              <option key={v.id} value={v.id}>
                {v.nome}
              </option>
            ))}
          </select>
        </div>
      </section>
      {statusColecoes !== 'pronto' && (
        <div className="mt-5">
          {statusColecoes === 'carregando' ? (
            <ListaCarregando linhas={8} />
          ) : (
            <ListaErro mensagem={mensagemErro} tentarNovamente={tentarNovamente} />
          )}
        </div>
      )}
      {statusColecoes === 'pronto' && (
        <ErroTela onTentarNovamente={tentarNovamente}>
          <section className="surface mt-5 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1000px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Documento</th>
                    <th className="px-4 py-3">Cliente</th>
                    <th className="px-4 py-3">Vendedor</th>
                    <th className="px-4 py-3">Data</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {documentos.map((doc) => (
                    <tr key={doc.id} className="border-t hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <strong className="text-brand">{doc.numero}</strong>
                        <div className="mt-1">
                          <TipoBadge tipo={doc.tipo} />
                        </div>
                        {doc.pedidoOrigem && (
                          <p className="mt-1 text-[10px] text-blue-600">Possui origem vinculada</p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {banco.clientes.find((c) => c.codigo === doc.clienteId)?.fantasia}
                      </td>
                      <td className="px-4 py-3">
                        {banco.vendedores.find((v) => v.id === doc.vendedorId)?.nome}
                      </td>
                      <td className="px-4 py-3">{dataBR(doc.dataCriacao)}</td>
                      <td className="px-4 py-3">
                        <StatusBadge status={doc.status} />
                      </td>
                      <td className="px-4 py-3 text-right font-bold tabular">{moeda(doc.total)}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-3">
                          <button
                            onClick={() =>
                              baixarPdfDocumento(
                                doc,
                                banco.clientes.find((c) => c.codigo === doc.clienteId),
                                banco.configuracoes,
                                banco.condicoes.find((c) => c.id === doc.condicaoPagamentoId),
                                vendedorPorId(doc.vendedorId),
                                banco.tabelas,
                              ).catch(() => undefined)
                            }
                            className="flex items-center gap-1 text-xs font-bold text-brand"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Baixar PDF
                          </button>
                          <Link
                            to={`/admin/documentos/${doc.id}`}
                            className="flex items-center gap-1 text-xs font-bold text-accent"
                          >
                            <Eye className="h-4 w-4" />
                            Abrir
                          </Link>
                          <button
                            onClick={() => excluir(doc)}
                            disabled={excluindoId === doc.id}
                            aria-label={`Excluir documento ${doc.numero}`}
                            className="flex items-center gap-1 text-xs font-bold text-red-600 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Excluir
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </ErroTela>
      )}
    </AdminPage>
  )
}
