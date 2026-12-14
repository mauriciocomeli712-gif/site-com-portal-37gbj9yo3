import { useState } from 'react'
import { Save } from 'lucide-react'
import { AdminPage } from '@/components/AdminPage'
import { ErroTela } from '@/components/ErroTela'
import { ListaCarregando, ListaErro } from '@/components/EstadoDados'
import { useSolar } from '@/store/SolarStore'
import { useColecoes } from '@/store/use-colecoes'
import type { PoliticaComissao } from '@/types'

/**
 * Políticas de comissão com percentuais POR TABELA dinâmica.
 * O mapa percTabelas (chave = id do registro em tabelasPreco) é a fonte;
 * os campos legados percTabela1/2/3 ficam apenas como fallback de leitura.
 */
const AdminPoliciesPage = () => {
  const { banco, salvarPolitica } = useSolar()
  // grade cruza políticas com tabelas (tabelas já vêm da fase 1 do boot)
  const { status, mensagemErro, tentarNovamente } = useColecoes(['politicas'])
  const [edicao, setEdicao] = useState<Record<string, Record<string, number>>>({})
  const [aviso, setAviso] = useState('')

  const percentualDe = (politica: PoliticaComissao, tabelaId: string): number =>
    edicao[politica.id]?.[tabelaId] ?? politica.percTabelas?.[tabelaId] ?? 0

  const definirPercentual = (politicaId: string, tabelaId: string, valor: number) =>
    setEdicao((atual) => ({
      ...atual,
      [politicaId]: { ...atual[politicaId], [tabelaId]: valor },
    }))

  const salvar = async (politica: PoliticaComissao) => {
    setAviso('')
    try {
      await salvarPolitica({
        ...politica,
        percTabelas: { ...(politica.percTabelas ?? {}), ...(edicao[politica.id] ?? {}) },
      })
      setAviso(`Política ${politica.nome} salva.`)
    } catch (e) {
      setAviso(e instanceof Error ? e.message : 'Falha ao salvar a política.')
    }
  }

  return (
    <AdminPage
      titulo="Políticas de comissão"
      subtitulo="Percentual de comissão por tabela de preço"
    >
      {aviso && (
        <p className="mb-4 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          {aviso}
        </p>
      )}
      {status !== 'pronto' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          {status === 'carregando' ? (
            <ListaCarregando linhas={5} />
          ) : (
            <ListaErro mensagem={mensagemErro} tentarNovamente={tentarNovamente} />
          )}
        </div>
      )}
      {status === 'pronto' && (
        <ErroTela onTentarNovamente={tentarNovamente}>
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-3">Política</th>
                  {banco.tabelas.map((tabela) => (
                    <th key={tabela.id} className="px-4 py-3 text-right">
                      {tabela.nome}
                    </th>
                  ))}
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {banco.politicas.map((politica) => (
                  <tr key={politica.id} className="border-b border-slate-100 last:border-0">
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-800">{politica.nome}</p>
                      <p className="text-xs text-slate-500">
                        {politica.tipo === 'sobre_tabela'
                          ? 'Sobre tabela (por linha do documento)'
                          : politica.tipo === 'fixa_venda'
                            ? `Fixa sobre a venda${politica.percentualFixo != null ? ` — ${politica.percentualFixo}%` : ''}`
                            : 'Sobre grupo filho'}
                        {politica.ativo ? '' : ' · inativa'}
                      </p>
                    </td>
                    {banco.tabelas.map((tabela) => (
                      <td key={tabela.id} className="px-4 py-3 text-right">
                        {politica.tipo === 'sobre_tabela' ? (
                          <>
                            <label className="sr-only" htmlFor={`perc-${politica.id}-${tabela.id}`}>
                              Percentual de {politica.nome} na tabela {tabela.nome}
                            </label>
                            <input
                              id={`perc-${politica.id}-${tabela.id}`}
                              type="number"
                              min={0}
                              max={100}
                              step={0.1}
                              value={percentualDe(politica, tabela.id)}
                              onChange={(e) =>
                                definirPercentual(
                                  politica.id,
                                  tabela.id,
                                  Number(e.target.value) || 0,
                                )
                              }
                              className="w-20 rounded-lg border border-slate-300 px-2 py-1.5 text-right text-sm"
                            />
                          </>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    ))}
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => salvar(politica).catch(() => undefined)}
                        className="flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-bold text-brand hover:bg-slate-50"
                        aria-label={`Salvar política ${politica.nome}`}
                      >
                        <Save className="h-4 w-4" />
                        Salvar
                      </button>
                    </td>
                  </tr>
                ))}
                {banco.politicas.length === 0 && (
                  <tr>
                    <td
                      colSpan={banco.tabelas.length + 2}
                      className="px-4 py-8 text-center text-sm text-slate-400"
                    >
                      Nenhuma política cadastrada.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-slate-500">
            Os percentuais valem para políticas do tipo “sobre tabela”: cada linha do documento
            recebe a comissão da tabela usada no item (documentos antigos, com tabelas 1/2/3,
            continuam funcionando pelos campos legados).
          </p>
        </ErroTela>
      )}
    </AdminPage>
  )
}

export { AdminPoliciesPage }
export default AdminPoliciesPage
