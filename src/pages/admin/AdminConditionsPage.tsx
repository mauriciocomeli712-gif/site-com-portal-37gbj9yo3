import { useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { AdminPage } from '@/components/AdminPage'
import { id, percentual } from '@/lib/format'
import { mensagemErro, useSolar } from '@/store/SolarStore'
import type { CondicaoPagamento } from '@/types'

const vazio: CondicaoPagamento = {
  id: '',
  nome: '',
  prazoDias: 0,
  parcelas: 1,
  descontoPercentual: 0,
  ativo: true,
  observacoes: '',
}
export default function AdminConditionsPage() {
  const { banco, atualizarBanco } = useSolar()
  const [edicao, setEdicao] = useState<CondicaoPagamento | null>(null)
  const salvar = () => {
    if (!edicao?.nome || edicao.parcelas < 1) return alert('Informe nome e ao menos uma parcela.')
    atualizarBanco((r) => {
      const i = r.condicoes.findIndex((c) => c.id === edicao.id)
      if (i >= 0) r.condicoes[i] = edicao
      else r.condicoes.push(edicao)
    })
    setEdicao(null)
  }
  const excluir = async (c: CondicaoPagamento) => {
    if (banco.documentos.some((d) => d.condicaoPagamentoId === c.id))
      return alert('Condição usada em documentos; desative em vez de excluir.')
    if (!window.confirm(`Excluir ${c.nome}?`)) return
    try {
      await atualizarBanco((r) => {
        r.condicoes = r.condicoes.filter((x) => x.id !== c.id)
      })
      alert(`${c.nome} excluída.`)
    } catch (e) {
      alert(mensagemErro(e))
    }
  }
  return (
    <AdminPage
      titulo="Condições de pagamento"
      subtitulo="Prazos, parcelas, descontos e observações comerciais."
      acao={
        <button
          onClick={() => setEdicao({ ...vazio, id: id('cp') })}
          className="btn-accent flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold"
        >
          <Plus className="h-4 w-4" />
          Nova condição
        </button>
      }
    >
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {banco.condicoes.map((c) => (
          <article key={c.id} className="surface p-5">
            <div className="flex justify-between">
              <h2 className="font-bold text-brand">{c.nome}</h2>
              <span
                className={`rounded-full px-2 py-1 text-xs font-bold ${c.ativo ? 'bg-green-50 text-green-700' : 'bg-slate-100'}`}
              >
                {c.ativo ? 'Ativa' : 'Inativa'}
              </span>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              <div className="rounded bg-slate-50 p-3">
                <strong>{c.prazoDias}</strong>
                <p className="text-[10px] text-slate-400">dias</p>
              </div>
              <div className="rounded bg-slate-50 p-3">
                <strong>{c.parcelas}x</strong>
                <p className="text-[10px] text-slate-400">parcelas</p>
              </div>
              <div className="rounded bg-slate-50 p-3">
                <strong>{percentual(c.descontoPercentual)}</strong>
                <p className="text-[10px] text-slate-400">desconto</p>
              </div>
            </div>
            <p className="mt-3 text-xs text-slate-500">{c.observacoes}</p>
            <div className="mt-4 flex gap-2">
              <button onClick={() => setEdicao(c)} className="rounded border p-2 text-brand">
                <Pencil className="h-4 w-4" />
              </button>
              <button onClick={() => excluir(c)} className="rounded border p-2 text-red-600">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </article>
        ))}
      </div>
      {edicao && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4">
          <div className="w-full max-w-lg rounded-lg bg-white p-6">
            <h2 className="text-xl font-bold text-brand">Condição de pagamento</h2>
            <div className="mt-5 space-y-4">
              <label className="block text-sm font-semibold">
                Nome
                <input
                  value={edicao.nome}
                  onChange={(e) => setEdicao({ ...edicao, nome: e.target.value })}
                  className="mt-2 h-11 w-full rounded-lg border px-3 font-normal"
                />
              </label>
              <div className="grid grid-cols-3 gap-3">
                {[
                  ['Prazo dias', 'prazoDias'],
                  ['Parcelas', 'parcelas'],
                  ['Desconto %', 'descontoPercentual'],
                ].map(([r, c]) => (
                  <label key={c} className="text-sm font-semibold">
                    {r}
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={Number(edicao[c as keyof CondicaoPagamento])}
                      onChange={(e) => setEdicao({ ...edicao, [c]: Number(e.target.value) })}
                      className="mt-2 h-11 w-full rounded-lg border px-3 font-normal"
                    />
                  </label>
                ))}
              </div>
              <label className="block text-sm font-semibold">
                Observações
                <textarea
                  value={edicao.observacoes}
                  onChange={(e) => setEdicao({ ...edicao, observacoes: e.target.value })}
                  rows={3}
                  className="mt-2 w-full rounded-lg border p-3 font-normal"
                />
              </label>
              <label className="flex gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={edicao.ativo}
                  onChange={(e) => setEdicao({ ...edicao, ativo: e.target.checked })}
                />
                Condição ativa
              </label>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button onClick={() => setEdicao(null)} className="rounded-lg border px-4 py-2">
                Cancelar
              </button>
              <button onClick={salvar} className="btn-accent rounded-lg px-5 py-2 font-bold">
                Salvar
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminPage>
  )
}
