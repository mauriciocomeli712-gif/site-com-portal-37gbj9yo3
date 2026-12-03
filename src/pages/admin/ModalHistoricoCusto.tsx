import { useEffect, useId, useRef, useState } from 'react'
import { History, Loader2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { moeda, dataHoraBR } from '@/lib/format'
import { listarHistoricoCusto, type RegistroHistoricoCusto } from '@/lib/historico-custos'

interface ModalHistoricoCustoProps {
  produto: { id: string; codigo: string; descricao: string }
  onFechar: () => void
}

/**
 * Histórico de alterações de custo de UM produto (coleção historicoCustos):
 * lista da mais recente para a mais antiga, com data/hora e custo anterior →
 * custo novo. Leitura direta do banco, então sobrevive ao F5 por natureza.
 */
export default function ModalHistoricoCusto({ produto, onFechar }: ModalHistoricoCustoProps) {
  const id = useId()
  const [registros, setRegistros] = useState<RegistroHistoricoCusto[] | null>(null)
  const [erro, setErro] = useState('')
  const botaoFecharRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null
    let vivo = true
    listarHistoricoCusto(produto.id)
      .then((lista) => {
        if (vivo) setRegistros(lista)
      })
      .catch((e: unknown) => {
        if (vivo)
          setErro(
            `Falha ao consultar o histórico: ${
              e instanceof Error ? e.message : 'erro desconhecido'
            }`,
          )
      })
    botaoFecharRef.current?.focus()
    return () => {
      vivo = false
      anterior?.focus?.()
    }
  }, [produto.id])

  const custoTexto = (valor: number | null) => (valor === null ? '—' : moeda(valor))

  return (
    // portal manual para document.body, como os outros modais desta página
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-titulo`}
        className="w-full max-w-lg rounded-lg bg-white p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id={`${id}-titulo`} className="text-lg font-bold text-brand">
            <History className="mr-2 inline h-5 w-5 text-accent" aria-hidden="true" />
            Histórico de alterações de custo
          </h2>
          <button
            ref={botaoFecharRef}
            onClick={onFechar}
            aria-label="Fechar histórico"
            className="rounded p-1 text-slate-500 hover:text-brand"
            type="button"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <p className="mt-2 text-sm text-slate-500">
          Produto <strong className="text-brand">{produto.codigo}</strong> — {produto.descricao}
        </p>

        {erro && <p className="mt-4 text-sm text-red-600">{erro}</p>}

        {!erro && registros === null && (
          <p className="mt-6 flex items-center gap-2 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Carregando histórico…
          </p>
        )}

        {!erro && registros !== null && registros.length === 0 && (
          <p className="mt-6 rounded-lg border border-dashed p-4 text-sm text-slate-500">
            Este produto ainda não teve alterações de custo registradas.
          </p>
        )}

        {!erro && registros !== null && registros.length > 0 && (
          <ul className="mt-4 max-h-80 divide-y overflow-y-auto rounded-lg border">
            {registros.map((registro) => (
              <li key={registro.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                <span className="text-xs text-slate-500">{dataHoraBR(registro.dataAlteracao)}</span>
                <span className="text-sm font-semibold text-brand">
                  {custoTexto(registro.custoAnterior)} → {custoTexto(registro.custoNovo)}
                </span>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-5 flex justify-end">
          <Button type="button" variant="outline" onClick={onFechar}>
            Fechar
          </Button>
        </div>
      </div>
    </div>
  )
}
