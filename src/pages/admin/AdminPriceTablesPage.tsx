import { useState } from 'react'
import { Plus, Pencil, Trash2, X } from 'lucide-react'
import { AdminPage } from '@/components/AdminPage'
import { useSolar } from '@/store/SolarStore'
import { useColecoes } from '@/store/use-colecoes'
import type { FaixaDesconto, GrupoFilho, TabelaPreco } from '@/types'
import { moeda } from '@/lib/format'

/** Formulário de tabela: nome, margem global, faixas de desconto por valor e margens por grupo. */
const FormularioTabela = ({
  rascunho,
  gruposFilhos,
  onChange,
  onCancelar,
  onSalvar,
}: {
  rascunho: RascunhoTabela
  gruposFilhos: GrupoFilho[]
  onChange: (rascunho: RascunhoTabela) => void
  onCancelar: () => void
  onSalvar: () => void
}) => {
  const set = (campos: Partial<RascunhoTabela>) => onChange({ ...rascunho, ...campos })
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="tabela-nome" className="mb-1 block text-xs font-bold text-slate-600">
            Nome da tabela
          </label>
          <input
            id="tabela-nome"
            value={rascunho.nome}
            onChange={(e) => set({ nome: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            placeholder="Ex.: Tabela Atacado SP"
          />
        </div>
        <div>
          <label htmlFor="tabela-margem" className="mb-1 block text-xs font-bold text-slate-600">
            Margem global (%)
          </label>
          <input
            id="tabela-margem"
            type="number"
            min={0}
            max={90}
            step={0.5}
            value={rascunho.margem}
            onChange={(e) => set({ margem: Number(e.target.value) || 0 })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </div>

      <p className="mt-4 text-xs font-bold uppercase tracking-wide text-slate-500">
        Faixas de desconto por valor do item (teto de negociação)
      </p>
      <p className="mb-2 text-xs text-slate-500">
        Do valor mínimo em diante, o vendedor pode negociar até o percentual informado — nunca
        acima. Ex.: a partir de R$ 1.000,00 → até 5%.
      </p>
      {rascunho.faixas.length === 0 && (
        <p className="mb-2 text-xs italic text-slate-400">
          Nenhuma faixa — sem desconto por tabela.
        </p>
      )}
      {rascunho.faixas.map((faixa, indice) => (
        <div key={indice} className="mb-2 flex flex-wrap items-center gap-2">
          <label className="text-xs font-semibold text-slate-600">
            A partir de
            <input
              type="number"
              min={0}
              step={0.01}
              value={faixa.valorMinimo}
              onChange={(e) => {
                const faixas = [...rascunho.faixas]
                faixas[indice] = { ...faixa, valorMinimo: Number(e.target.value) || 0 }
                set({ faixas })
              }}
              className="ml-2 w-32 rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
            />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            desconto até (%)
            <input
              type="number"
              min={0}
              max={90}
              step={0.5}
              value={faixa.descontoMaximo}
              onChange={(e) => {
                const faixas = [...rascunho.faixas]
                faixas[indice] = { ...faixa, descontoMaximo: Number(e.target.value) || 0 }
                set({ faixas })
              }}
              className="ml-2 w-20 rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
            />
          </label>
          <button
            type="button"
            onClick={() => set({ faixas: rascunho.faixas.filter((_, i) => i !== indice) })}
            className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
            aria-label={`Remover faixa ${indice + 1}`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => set({ faixas: [...rascunho.faixas, { valorMinimo: 0, descontoMaximo: 0 }] })}
        className="text-xs font-bold text-brand hover:underline"
      >
        + Adicionar faixa
      </button>

      <p className="mt-4 text-xs font-bold uppercase tracking-wide text-slate-500">
        Margem por grupo pai/filho (global como padrão)
      </p>
      <p className="mb-2 text-xs text-slate-500">
        Em branco ou 0, o produto do grupo usa a margem global da tabela. A margem do grupo filho
        vence a do pai.
      </p>
      {[...new Set(gruposFilhos.map((g) => g.grupoPai))].map((pai) => (
        <div key={pai} className="mt-2 rounded-lg border border-slate-200 p-2">
          <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
            {pai}
            <input
              type="number"
              min={0}
              max={90}
              step={0.5}
              value={rascunho.margensGrupo[pai] ?? ''}
              onChange={(e) =>
                set({
                  margensGrupo: {
                    ...rascunho.margensGrupo,
                    [pai]: Number(e.target.value) || 0,
                  },
                })
              }
              className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-sm"
              aria-label={`Margem do grupo pai ${pai}`}
            />
          </label>
          {gruposFilhos
            .filter((g) => g.grupoPai === pai)
            .map((filho) => (
              <label key={filho.id} className="ml-4 flex items-center gap-2 text-xs text-slate-600">
                {filho.nome}
                <input
                  type="number"
                  min={0}
                  max={90}
                  step={0.5}
                  value={rascunho.margensGrupo[filho.nome] ?? ''}
                  onChange={(e) =>
                    set({
                      margensGrupo: {
                        ...rascunho.margensGrupo,
                        [filho.nome]: Number(e.target.value) || 0,
                      },
                    })
                  }
                  className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-sm"
                  aria-label={`Margem do grupo ${filho.nome}`}
                />
              </label>
            ))}
        </div>
      ))}
      <button
        type="button"
        onClick={onSalvar}
        className="btn-accent mt-4 w-full rounded-lg px-4 py-2.5 text-sm font-bold"
      >
        Salvar tabela
      </button>
      <button
        type="button"
        onClick={onCancelar}
        className="mt-2 w-full rounded-lg border px-4 py-2 text-sm font-semibold text-slate-500"
      >
        Cancelar
      </button>
    </div>
  )
}

/** Chaves de margensGrupo são o NOME do grupo (pai ou filho) — igual à leitura em comissao.ts. */
type RascunhoTabela = Pick<
  TabelaPreco,
  'id' | 'nome' | 'margem' | 'faixas' | 'margensGrupo' | 'legado'
> & { faixas: FaixaDesconto[]; margensGrupo: Record<string, number> }

const AdminPriceTablesPage = () => {
  const { banco, salvarTabelaPreco, excluirTabelaPreco } = useSolar()
  // margens por grupo cruzam tabelas com gruposFilhos (ambos da fase 1, no-op)
  useColecoes(['tabelas'])
  const [rascunho, setRascunho] = useState<RascunhoTabela | null>(null)

  const gruposOrdenados = [...banco.gruposFilhos].sort((a, b) => a.ordemExibicao - b.ordemExibicao)

  const editar = (tabela: TabelaPreco) =>
    setRascunho({
      id: tabela.id,
      nome: tabela.nome,
      margem: tabela.margem,
      faixas: [...(tabela.faixas ?? [])],
      margensGrupo: { ...(tabela.margensGrupo ?? {}) },
      legado: tabela.legado,
    })

  const nova = () =>
    setRascunho({ id: '', nome: '', margem: 20, faixas: [], margensGrupo: {}, legado: '' })

  const salvar = async () => {
    if (!rascunho) return
    if (!rascunho.nome.trim()) return
    await salvarTabelaPreco({
      ...rascunho,
      ativo: true,
      ordem: 99,
      margensGrupo: Object.fromEntries(
        Object.entries(rascunho.margensGrupo).filter(([, valor]) => valor > 0),
      ),
      faixas: rascunho.faixas.filter((f) => f.valorMinimo >= 0 && f.descontoMaximo > 0),
    })
    setRascunho(null)
  }

  return (
    <AdminPage
      titulo="Tabelas de preço"
      subtitulo="Tabelas ilimitadas com margem e faixas de desconto"
    >
      <div className="grid gap-4 lg:grid-cols-2">
        <section>
          <button
            onClick={nova}
            className="btn-accent mb-4 flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold"
          >
            <Plus className="h-4 w-4" />
            Nova tabela
          </button>
          <div className="space-y-3">
            {banco.tabelas.map((tabela) => (
              <div
                key={tabela.id}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-slate-800">{tabela.nome}</p>
                    <p className="text-xs text-slate-500">
                      Margem global: {tabela.margem}% · {tabela.faixas?.length ?? 0} faixa(s) de
                      desconto
                    </p>
                    {tabela.legado && (
                      <p className="text-xs text-slate-400">
                        Substitui a tabela legada {tabela.legado}
                      </p>
                    )}
                  </div>
                  <div className="flex gap-1">
                    <button
                      onClick={() => editar(tabela)}
                      className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                      aria-label={`Editar ${tabela.nome}`}
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => {
                        if (window.confirm(`Excluir a tabela ${tabela.nome}?`))
                          excluirTabelaPreco(tabela.id).catch((erro) =>
                            alert(
                              `Falha ao excluir a tabela ${tabela.nome}: ${
                                erro instanceof Error ? erro.message : 'erro desconhecido'
                              }`,
                            ),
                          )
                      }}
                      className="rounded-lg p-2 text-red-600 hover:bg-red-50"
                      aria-label={`Excluir ${tabela.nome}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                {tabela.faixas && tabela.faixas.length > 0 && (
                  <ul className="mt-2 space-y-1 text-xs text-slate-600">
                    {tabela.faixas.map((faixa, indice) => (
                      <li key={indice}>
                        A partir de {moeda(faixa.valorMinimo)}: desconto até {faixa.descontoMaximo}%
                      </li>
                    ))}
                  </ul>
                )}
                {tabela.margensGrupo && Object.keys(tabela.margensGrupo).length > 0 && (
                  <p className="mt-2 text-xs text-slate-500">
                    Margens por grupo:{' '}
                    {Object.entries(tabela.margensGrupo)
                      .map(([grupo, valor]) => `${grupo} ${valor}%`)
                      .join(', ')}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>

        {rascunho && (
          <section>
            <FormularioTabela
              rascunho={rascunho}
              gruposFilhos={gruposOrdenados}
              onChange={setRascunho}
              onCancelar={() => setRascunho(null)}
              onSalvar={salvar}
            />
          </section>
        )}
      </div>
    </AdminPage>
  )
}

export { AdminPriceTablesPage }
export default AdminPriceTablesPage
