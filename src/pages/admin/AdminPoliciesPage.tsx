import { useState } from 'react'
import { Pencil, Plus, Save, Trash2 } from 'lucide-react'
import { AdminPage } from '@/components/AdminPage'
import { dataBR, id, percentual } from '@/lib/format'
import { mensagemErro, useSolar } from '@/store/SolarStore'
import type { PoliticaComissao, TipoPolitica } from '@/types'

export default function AdminPoliciesPage() {
  const { banco, atualizarBanco } = useSolar()
  const [edicao, setEdicao] = useState<PoliticaComissao | null>(null)
  const novo = () =>
    setEdicao({
      id: id('pol'),
      nome: '',
      tipo: 'fixa_venda',
      percentualFixo: 0,
      ativo: true,
      vigenciaInicio: new Date().toISOString().slice(0, 10),
    })
  const salvar = () => {
    if (!edicao?.nome.trim() || !edicao.vigenciaInicio)
      return alert('Informe nome e início da vigência.')
    atualizarBanco((rascunho) => {
      const indice = rascunho.politicas.findIndex((item) => item.id === edicao.id)
      if (indice >= 0) rascunho.politicas[indice] = edicao
      else rascunho.politicas.push(edicao)
    })
    setEdicao(null)
  }
  const excluir = async (politica: PoliticaComissao) => {
    if (banco.vendedores.some((v) => v.politicaComissaoId === politica.id))
      return alert('Há vendedores vinculados. A política não pode ser excluída.')
    if (!window.confirm(`Excluir ${politica.nome}?`)) return
    try {
      await atualizarBanco((r) => {
        r.politicas = r.politicas.filter((p) => p.id !== politica.id)
      })
      alert(`${politica.nome} excluída.`)
    } catch (e) {
      alert(mensagemErro(e))
    }
  }
  const resumo = (p: PoliticaComissao) =>
    p.tipo === 'fixa_venda'
      ? `${percentual(p.percentualFixo ?? 0)} sobre a venda`
      : p.tipo === 'sobre_tabela'
        ? `T1 ${percentual(p.percTabela1 ?? 0)} · T2 ${percentual(p.percTabela2 ?? 0)} · T3 ${percentual(p.percTabela3 ?? 0)}`
        : 'Percentuais lidos dos Grupos Filhos'
  return (
    <AdminPage
      titulo="Políticas de comissão"
      subtitulo="Regras vigentes e auditáveis. Documentos emitidos guardam snapshot e nunca são recalculados."
      acao={
        <button
          onClick={novo}
          className="btn-accent flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold"
        >
          <Plus className="h-4 w-4" />
          Nova política
        </button>
      }
    >
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {banco.politicas.map((politica) => (
          <article key={politica.id} className="surface p-5">
            <div className="flex justify-between gap-3">
              <div>
                <span className="rounded-full bg-blue-50 px-2 py-1 text-[10px] font-bold uppercase text-blue-700">
                  {politica.tipo.replaceAll('_', ' ')}
                </span>
                <h2 className="mt-3 font-bold text-brand">{politica.nome}</h2>
                <p className="mt-1 text-xs text-slate-400">
                  Vigente desde {dataBR(politica.vigenciaInicio)}
                </p>
              </div>
              <span
                className={`h-fit rounded-full px-2 py-1 text-xs font-bold ${politica.ativo ? 'bg-green-50 text-green-700' : 'bg-slate-100'}`}
              >
                {politica.ativo ? 'Ativa' : 'Inativa'}
              </span>
            </div>
            <div className="mt-4 rounded-lg bg-slate-50 p-3 text-sm font-semibold text-slate-700">
              {resumo(politica)}
            </div>
            <p className="mt-3 text-xs text-slate-500">
              {banco.vendedores.filter((v) => v.politicaComissaoId === politica.id).length}{' '}
              vendedor(es) vinculado(s)
            </p>
            <div className="mt-5 flex gap-2">
              <button
                onClick={() => setEdicao(politica)}
                className="flex items-center gap-1 rounded-lg border px-3 py-2 text-xs font-bold text-brand"
              >
                <Pencil className="h-3 w-3" />
                Editar
              </button>
              <button
                onClick={() => excluir(politica)}
                className="flex items-center gap-1 rounded-lg border px-3 py-2 text-xs font-bold text-red-600"
              >
                <Trash2 className="h-3 w-3" />
                Excluir
              </button>
            </div>
          </article>
        ))}
      </div>
      {edicao && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4">
          <div className="w-full max-w-lg rounded-lg bg-white p-6">
            <h2 className="text-xl font-bold text-brand">Política de comissão</h2>
            <div className="mt-5 space-y-4">
              <label className="block text-sm font-semibold">
                Nome
                <input
                  value={edicao.nome}
                  onChange={(e) => setEdicao({ ...edicao, nome: e.target.value })}
                  className="mt-2 h-11 w-full rounded-lg border px-3 font-normal"
                />
              </label>
              <label className="block text-sm font-semibold">
                Modalidade
                <select
                  value={edicao.tipo}
                  onChange={(e) => setEdicao({ ...edicao, tipo: e.target.value as TipoPolitica })}
                  className="mt-2 h-11 w-full rounded-lg border bg-white px-3 font-normal"
                >
                  <option value="fixa_venda">Fixa sobre a venda</option>
                  <option value="sobre_tabela">Sobre a tabela</option>
                  <option value="sobre_grupo_filho">Sobre o Grupo Filho</option>
                </select>
              </label>
              {edicao.tipo === 'fixa_venda' && (
                <label className="block text-sm font-semibold">
                  Percentual fixo
                  <input
                    type="number"
                    step="0.1"
                    value={edicao.percentualFixo ?? 0}
                    onChange={(e) =>
                      setEdicao({ ...edicao, percentualFixo: Number(e.target.value) })
                    }
                    className="mt-2 h-11 w-full rounded-lg border px-3 font-normal"
                  />
                </label>
              )}
              {edicao.tipo === 'sobre_tabela' && (
                <div className="grid grid-cols-3 gap-3">
                  {([1, 2, 3] as const).map((t) => {
                    const campo = `percTabela${t}` as 'percTabela1' | 'percTabela2' | 'percTabela3'
                    return (
                      <label key={t} className="text-sm font-semibold">
                        Tabela {t}
                        <input
                          type="number"
                          step="0.1"
                          value={edicao[campo] ?? 0}
                          onChange={(e) =>
                            setEdicao({ ...edicao, [campo]: Number(e.target.value) })
                          }
                          className="mt-2 h-11 w-full rounded-lg border px-3 font-normal"
                        />
                      </label>
                    )
                  })}
                </div>
              )}
              {edicao.tipo === 'sobre_grupo_filho' && (
                <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800">
                  Os percentuais são lidos em tempo real do cadastro de Grupo Filho. Novas
                  estimativas refletem a alteração; documentos já emitidos permanecem com seu
                  snapshot.
                </div>
              )}
              <label className="block text-sm font-semibold">
                Início da vigência
                <input
                  type="date"
                  value={edicao.vigenciaInicio}
                  onChange={(e) => setEdicao({ ...edicao, vigenciaInicio: e.target.value })}
                  className="mt-2 h-11 w-full rounded-lg border px-3 font-normal"
                />
              </label>
              <label className="flex gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={edicao.ativo}
                  onChange={(e) => setEdicao({ ...edicao, ativo: e.target.checked })}
                />
                Política ativa
              </label>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button onClick={() => setEdicao(null)} className="rounded-lg border px-4 py-2">
                Cancelar
              </button>
              <button
                onClick={salvar}
                className="btn-accent flex items-center gap-2 rounded-lg px-4 py-2 font-bold"
              >
                <Save className="h-4 w-4" />
                Salvar
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminPage>
  )
}
