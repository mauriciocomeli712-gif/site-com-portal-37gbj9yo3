import { useMemo, useState } from 'react'
import { AlertTriangle, Calculator, Save } from 'lucide-react'
import { AdminPage } from '@/components/AdminPage'
import { calcularPreco } from '@/lib/comissao'
import type { SolarData } from '@/lib/pb-data'
import { moeda, percentual } from '@/lib/format'
import { useSolar } from '@/store/SolarStore'

export default function AdminPriceTablesPage() {
  const { banco, atualizarBanco } = useSolar()
  const margemDe = (id: 1 | 2 | 3) => banco.tabelas.find((t) => t.id === id)?.margem ?? 0
  const [margens, setMargens] = useState<Record<1 | 2 | 3, number>>({
    1: margemDe(1),
    2: margemDe(2),
    3: margemDe(3),
  })
  const [produtoCodigo, setProdutoCodigo] = useState(banco.produtos[0]?.codigo ?? '')
  const [simulacao, setSimulacao] = useState(30)
  const [salvo, setSalvo] = useState(false)
  const produtoSimulado = banco.produtos.find((item) => item.codigo === produtoCodigo)!
  const impacto = useMemo(
    () =>
      banco.produtos.slice(0, 30).map((produto) => ({
        produto,
        atuais: Object.fromEntries(
          banco.tabelas.map((t) => [t.id, calcularPreco(produto.custo, t.margem)]),
        ),
        novos: Object.fromEntries(
          ([1, 2, 3] as const).map((idTabela) => [
            idTabela,
            calcularPreco(produto.custo, margens[idTabela]),
          ]),
        ),
      })),
    [banco.produtos, banco.tabelas, margens],
  )
  const salvar = async () => {
    if (Object.values(margens).some((m) => m <= 0 || m >= 95))
      return alert('Informe margens entre 0,01% e 94,99%.')
    await atualizarBanco(async (rascunho: SolarData) => {
      rascunho.tabelas.forEach((tabela) => {
        tabela.margem = margens[tabela.id]
      })
    })
    setSalvo(true)
    window.setTimeout(() => setSalvo(false), 3000)
  }
  return (
    <AdminPage
      titulo="Tabelas de preço"
      subtitulo="Margem bruta sobre o preço de venda, com impacto imediato na consulta do vendedor e em novos documentos."
      acao={
        <button
          onClick={salvar}
          className="btn-accent flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-bold"
        >
          <Save className="h-4 w-4" />
          Salvar margens
        </button>
      }
    >
      {salvo && (
        <div className="mb-5 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          Margens salvas. Os três preços já foram recalculados para a área do vendedor.
        </div>
      )}
      <div className="rounded-lg border border-blue-200 bg-blue-50 p-5">
        <h2 className="font-bold text-brand">Fórmula obrigatória</h2>
        <p className="mt-2 text-lg font-bold text-blue-800">preço = custo ÷ (1 − margem)</p>
        <p className="mt-2 text-sm leading-6 text-blue-700">
          A margem é calculada sobre o preço de venda, e não como acréscimo sobre o custo. Exemplo:
          custo de R$ 100 e margem de 20% resulta em R$ 125.
        </p>
      </div>
      <div className="mt-5 grid gap-4 md:grid-cols-3">
        {([1, 2, 3] as const).map((idTabela) => {
          const abaixo = margens[idTabela] < banco.configuracoes.margemMinima
          return (
            <section
              key={idTabela}
              className={`surface p-5 ${abaixo ? 'border-red-300 bg-red-50' : ''}`}
            >
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-brand">Tabela {idTabela}</h2>
                {abaixo && <AlertTriangle className="h-5 w-5 text-red-600" />}
              </div>
              <label className="mt-4 block text-sm font-semibold">
                Margem bruta (%)
                <input
                  type="number"
                  step="0.1"
                  min="0.01"
                  max="94.99"
                  value={margens[idTabela]}
                  onChange={(e) => setMargens({ ...margens, [idTabela]: Number(e.target.value) })}
                  className="mt-2 h-12 w-full rounded-lg border bg-white px-3 text-xl font-bold tabular"
                />
              </label>
              <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-slate-50 p-3">
                  <span className="text-slate-400">Margem média</span>
                  <strong className="mt-1 block text-brand">{percentual(margens[idTabela])}</strong>
                </div>
                <div
                  className={`rounded-lg p-3 ${abaixo ? 'bg-red-100 text-red-700' : 'bg-green-50 text-green-700'}`}
                >
                  <span>Abaixo do mínimo</span>
                  <strong className="mt-1 block">
                    {abaixo ? banco.produtos.length : 0} produtos
                  </strong>
                </div>
              </div>
            </section>
          )
        })}
      </div>
      <section className="surface mt-5 p-5">
        <h2 className="flex items-center gap-2 font-bold text-brand">
          <Calculator className="h-5 w-5 text-accent" />
          Simulador de preço
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Se eu mudar a margem para X, o preço do produto Y fica Z.
        </p>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <label className="text-sm font-semibold">
            Produto
            <select
              value={produtoCodigo}
              onChange={(e) => setProdutoCodigo(e.target.value)}
              className="mt-2 h-11 w-full rounded-lg border bg-white px-3 font-normal"
            >
              {banco.produtos.map((produto) => (
                <option key={produto.codigo} value={produto.codigo}>
                  {produto.codigo} — {produto.descricao}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-semibold">
            Nova margem (%)
            <input
              type="number"
              value={simulacao}
              onChange={(e) => setSimulacao(Number(e.target.value))}
              className="mt-2 h-11 w-full rounded-lg border px-3 font-normal"
            />
          </label>
          <div className="rounded-lg bg-[#0F2A47] p-4 text-white">
            <p className="text-xs text-slate-300">Preço simulado</p>
            <p className="mt-1 text-2xl font-bold tabular">
              {moeda(calcularPreco(produtoSimulado.custo, simulacao))}
            </p>
            <p className="text-xs text-slate-300">Custo {moeda(produtoSimulado.custo)}</p>
          </div>
        </div>
      </section>
      <section className="surface mt-5 overflow-hidden">
        <div className="border-b p-5">
          <h2 className="font-bold text-brand">Prévia de impacto por produto</h2>
          <p className="text-xs text-slate-500">
            Primeiros 30 produtos do catálogo. Valores só são aplicados ao salvar.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Produto</th>
                <th className="px-4 py-3 text-right">Custo</th>
                {([1, 2, 3] as const).map((t) => (
                  <th key={t} className="px-4 py-3 text-right">
                    Tabela {t}
                    <br />
                    <span className="normal-case">atual → novo</span>
                  </th>
                ))}
                <th className="px-4 py-3 text-right">Margem R$ T2</th>
                <th className="px-4 py-3">Faixa</th>
              </tr>
            </thead>
            <tbody>
              {impacto.map(({ produto, atuais, novos }) => {
                const critica = margens[2] < banco.configuracoes.margemMinima
                return (
                  <tr key={produto.codigo} className={`border-t ${critica ? 'bg-red-50' : ''}`}>
                    <td className="px-4 py-3">
                      <strong>{produto.codigo}</strong>
                      <p className="max-w-sm truncate text-xs">{produto.descricao}</p>
                    </td>
                    <td className="px-4 py-3 text-right tabular">{moeda(produto.custo)}</td>
                    {([1, 2, 3] as const).map((t) => (
                      <td key={t} className="px-4 py-3 text-right tabular">
                        <span className="text-slate-400">{moeda(atuais[t])}</span> →{' '}
                        <strong>{moeda(novos[t])}</strong>
                      </td>
                    ))}
                    <td className="px-4 py-3 text-right font-bold tabular">
                      {moeda(novos[2] - produto.custo)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-1 text-xs font-bold ${critica ? 'bg-red-100 text-red-700' : 'bg-green-50 text-green-700'}`}
                      >
                        {critica ? 'Crítica' : 'Saudável'}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
    </AdminPage>
  )
}
