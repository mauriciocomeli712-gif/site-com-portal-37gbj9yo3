import { useState } from 'react'
import { FileSpreadsheet, Pencil, Plus, Trash2 } from 'lucide-react'
import { AdminPage } from '@/components/AdminPage'
import { ErroTela } from '@/components/ErroTela'
import { ListaCarregando, ListaErro } from '@/components/EstadoDados'
import ModalImportarCondicoes from '@/pages/admin/ModalImportarCondicoes'
import { id, percentual } from '@/lib/format'
import { rotuloAcrescimo } from '@/lib/acrescimo'
import { mensagemErro, useSolar } from '@/store/SolarStore'
import { useColecoes } from '@/store/use-colecoes'
import type { CondicaoPagamento } from '@/types'

const vazio: CondicaoPagamento = {
  id: '',
  nome: '',
  prazoDias: 0,
  parcelas: 1,
  descontoPercentual: 0,
  ativo: true,
  observacoes: '',
  acrescimoPercentual: 0,
  acrescimoModo: 'fixo',
}

/**
 * Texto digitado → número do acréscimo (vírgula decimal aceita): "2,09" → 2.09,
 * "2.09" → 2.09, "1.234,56" → 1234.56 (ponto como milhar quando há vírgula).
 * Vazio → 0 (sem acréscimo). Inválido ou negativo → null (mostra validação).
 */
export const parseAcrescimo = (t: string): number | null => {
  const limpo = t.trim().replace(/\s/g, '')
  if (!limpo) return 0
  if (!/^[\d.,]+$/.test(limpo)) return null
  const normalizado = limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo
  const v = Number(normalizado)
  return Number.isFinite(v) && v >= 0 ? v : null
}

/** Número → texto do input com vírgula decimal ("2.09" → "2,09"). */
const textoAcrescimoDe = (v: number | undefined): string =>
  v == null ? '' : String(v).replace('.', ',')

export default function AdminConditionsPage() {
  const { banco, atualizarBanco, recarregar } = useSolar()
  // lista de condições + checagem de uso em documentos
  // mensagemLista: string de erro da LISTA (useColecoes) — não sombrear o
  // mensagemErro(e) do SolarStore, que é função usada nos catch do formulário
  const {
    status,
    mensagemErro: mensagemLista,
    tentarNovamente,
  } = useColecoes(['condicoes', 'documentos'])
  const [edicao, setEdicao] = useState<CondicaoPagamento | null>(null)
  const [importacaoAberta, setImportacaoAberta] = useState(false)
  // texto bruto do campo: preservar "2," entre teclas (não coerçar a número a
  // cada digitação — era isso que quebrava a vírgula antes da v0.0.92)
  const [textoAcrescimo, setTextoAcrescimo] = useState('')
  const [erroAcrescimo, setErroAcrescimo] = useState('')

  const abrirEdicao = (c: CondicaoPagamento) => {
    setEdicao(c)
    setTextoAcrescimo(textoAcrescimoDe(c.acrescimoPercentual))
    setErroAcrescimo('')
  }
  const novaCondicao = () => {
    setEdicao({ ...vazio, id: id('cp') })
    setTextoAcrescimo('')
    setErroAcrescimo('')
  }

  const alterarTextoAcrescimo = (t: string) => {
    setTextoAcrescimo(t)
    if (!edicao) return
    const v = parseAcrescimo(t)
    // aceita só valores válidos (não deixa texto inválido entrar no estado),
    // mas mantém o que foi digitado visível; validação amigável no salvar
    setEdicao({ ...edicao, acrescimoPercentual: v == null ? 0 : v })
    setErroAcrescimo(v == null ? 'Valor inválido — use números com vírgula (ex.: 2,09).' : '')
  }

  const salvar = () => {
    if (!edicao?.nome || edicao.parcelas < 1) return alert('Informe nome e ao menos uma parcela.')
    const v = parseAcrescimo(textoAcrescimo)
    if (v == null) {
      setErroAcrescimo('Valor inválido — use números com vírgula (ex.: 2,09).')
      return
    }
    if (v < 0) return alert('Acréscimo não pode ser negativo.')
    atualizarBanco((r) => {
      const i = r.condicoes.findIndex((c) => c.id === edicao.id)
      const gravar = {
        ...edicao,
        acrescimoPercentual: v,
        // modo mensal exige prazo: sem prazo não há "meses" para calcular
        acrescimoModo:
          v > 0 && edicao.acrescimoModo === 'mensal' && edicao.prazoDias <= 0
            ? 'fixo'
            : (edicao.acrescimoModo ?? 'fixo'),
      } satisfies CondicaoPagamento
      if (i >= 0) r.condicoes[i] = gravar
      else r.condicoes.push(gravar)
    })
    setEdicao(null)
    setTextoAcrescimo('')
    setErroAcrescimo('')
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
  const acInvalido =
    !!edicao &&
    (edicao.acrescimoModo ?? 'fixo') === 'mensal' &&
    (edicao.acrescimoPercentual ?? 0) > 0 &&
    edicao.prazoDias <= 0
  return (
    <AdminPage
      titulo="Condições de pagamento"
      subtitulo="Prazos, parcelas, descontos, acréscimo financeiro e observações comerciais."
      acao={
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setImportacaoAberta(true)}
            className="flex items-center gap-2 rounded-lg border border-brand/30 bg-white px-4 py-2.5 text-sm font-bold text-brand hover:bg-brand/5"
          >
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            Importar planilha
          </button>
          <button
            onClick={novaCondicao}
            className="btn-accent flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Nova condição
          </button>
        </div>
      }
    >
      {importacaoAberta && (
        <ModalImportarCondicoes
          condicoes={banco.condicoes}
          onImportado={() => void recarregar()}
          onFechar={() => setImportacaoAberta(false)}
        />
      )}
      {status !== 'pronto' && (
        <div className="surface p-5">
          {status === 'carregando' ? (
            <ListaCarregando linhas={6} />
          ) : (
            <ListaErro mensagem={mensagemLista} tentarNovamente={tentarNovamente} />
          )}
        </div>
      )}
      {status === 'pronto' && (
        <ErroTela onTentarNovamente={tentarNovamente}>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {banco.condicoes.map((c) => {
              const ac = rotuloAcrescimo(c)
              return (
                <article key={c.id} className="surface p-5">
                  <div className="flex justify-between">
                    <h2 className="font-bold text-brand">{c.nome ?? '(sem nome)'}</h2>
                    <span
                      className={`rounded-full px-2 py-1 text-xs font-bold ${c.ativo ? 'bg-green-50 text-green-700' : 'bg-slate-100'}`}
                    >
                      {c.ativo ? 'Ativa' : 'Inativa'}
                    </span>
                  </div>
                  <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                    <div className="rounded bg-slate-50 p-3">
                      <strong>{Number(c.prazoDias) || 0}</strong>
                      <p className="text-[10px] text-slate-400">dias</p>
                    </div>
                    <div className="rounded bg-slate-50 p-3">
                      <strong>{Number(c.parcelas) || 0}x</strong>
                      <p className="text-[10px] text-slate-400">parcelas</p>
                    </div>
                    <div className="rounded bg-slate-50 p-3">
                      <strong>{percentual(Number(c.descontoPercentual) || 0)}</strong>
                      <p className="text-[10px] text-slate-400">desconto</p>
                    </div>
                  </div>
                  <p className="mt-3 text-xs text-slate-500">
                    {ac ? (
                      <span className="font-semibold text-orange-600">
                        Acréscimo financeiro: {ac}
                      </span>
                    ) : (
                      'Sem acréscimo financeiro'
                    )}
                    {c.observacoes ? ` — ${c.observacoes}` : ''}
                  </p>
                  <div className="mt-4 flex gap-2">
                    <button
                      onClick={() => abrirEdicao(c)}
                      className="rounded border p-2 text-brand"
                      aria-label={`Editar condição ${c.nome}`}
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => excluir(c)}
                      className="rounded border p-2 text-red-600"
                      aria-label={`Excluir condição ${c.nome}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        </ErroTela>
      )}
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
              <fieldset className="rounded-lg border p-4">
                <legend className="px-1 text-sm font-semibold text-brand">
                  Acréscimo financeiro
                </legend>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-sm font-semibold">
                    Percentual (%)
                    <input
                      inputMode="decimal"
                      placeholder="Ex.: 2,09"
                      value={textoAcrescimo}
                      onChange={(e) => alterarTextoAcrescimo(e.target.value)}
                      aria-invalid={!!erroAcrescimo}
                      className={`mt-2 h-11 w-full rounded-lg border px-3 font-normal ${erroAcrescimo ? 'border-red-400' : ''}`}
                    />
                    {erroAcrescimo && (
                      <p className="mt-1 text-xs text-red-600" role="alert">
                        {erroAcrescimo}
                      </p>
                    )}
                  </label>
                  <label className="block text-sm font-semibold">
                    Modo
                    <select
                      value={edicao.acrescimoModo ?? 'fixo'}
                      onChange={(e) =>
                        setEdicao({
                          ...edicao,
                          acrescimoModo: e.target.value as CondicaoPagamento['acrescimoModo'],
                        })
                      }
                      className="mt-2 h-11 w-full rounded-lg border px-3 font-normal"
                    >
                      <option value="fixo">% fixo no pedido</option>
                      <option value="mensal">% ao mês</option>
                    </select>
                  </label>
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  {(edicao.acrescimoPercentual ?? 0) > 0 && !erroAcrescimo
                    ? (edicao.acrescimoModo ?? 'fixo') === 'mensal'
                      ? acInvalido
                        ? 'Modo mensal exige prazo em dias (mínimo 30).'
                        : `No pedido: ${rotuloAcrescimo(edicao)} — meses = teto(prazo ÷ 30), mínimo 1.`
                      : `No pedido: ${rotuloAcrescimo(edicao)} sobre o total dos itens (após descontos).`
                    : 'Deixe 0 (ou vazio) para condição sem acréscimo.'}
                </p>
              </fieldset>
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
