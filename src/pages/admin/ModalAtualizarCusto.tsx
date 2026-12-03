import { useId, useRef, useState } from 'react'
import { History, Loader2, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { moeda } from '@/lib/format'
import type { Produto } from '@/types'
import ModalHistoricoCusto from './ModalHistoricoCusto'

interface ModalAtualizarCustoProps {
  produto: Produto
  /** chamada com o custo numérico validado; deve lançar em caso de falha de gravação */
  onSalvar: (produto: Produto, custo: number) => Promise<void>
  onFechar: () => void
}

/**
 * Modal mínimo de atualização de custo: pede SOMENTE o novo custo e grava
 * apenas esse campo (a escrita em si fica em AdminProductsPage, que passa o
 * handler — assim o modal não conhece caminho de salvar produto completo).
 * Inclui o botão "Ver histórico" (coleção historicoCustos), que abre o modal
 * de histórico por cima deste.
 */
export default function ModalAtualizarCusto({
  produto,
  onSalvar,
  onFechar,
}: ModalAtualizarCustoProps) {
  const id = useId()
  const [valor, setValor] = useState('')
  const [mensagem, setMensagem] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [historicoAberto, setHistoricoAberto] = useState(false)
  const botaoFecharRef = useRef<HTMLButtonElement>(null)
  const aoFechar = () => {
    if (salvando) return
    botaoFecharRef.current?.blur()
    onFechar()
  }

  const submeter = async (e: React.FormEvent) => {
    e.preventDefault()
    if (salvando) return
    const texto = valor.trim()
    if (!texto) {
      setMensagem('Informe o novo custo do produto.')
      return
    }
    // aceita vírgula decimal (padrão do projeto), inclusive com pontos de milhar
    const custo = Number(texto.replace(/\./g, '').replace(',', '.'))
    if (!Number.isFinite(custo) || custo <= 0) {
      setMensagem('Custo inválido. Use um valor maior que zero, ex.: 123,45.')
      return
    }
    setMensagem('')
    setSalvando(true)
    try {
      await onSalvar(produto, custo)
      onFechar()
    } catch (erro) {
      setMensagem(
        erro instanceof Error
          ? `Falha ao salvar o custo: ${erro.message}`
          : 'Falha ao salvar o custo: erro desconhecido.',
      )
    } finally {
      setSalvando(false)
    }
  }

  return (
    // portal manual para document.body, como o modal de edição desta página
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-titulo`}
        className="w-full max-w-md rounded-lg bg-white p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id={`${id}-titulo`} className="text-lg font-bold text-brand">
            Atualizar custo
          </h2>
          <button
            ref={botaoFecharRef}
            onClick={aoFechar}
            aria-label="Fechar"
            className="rounded p-1 text-slate-500 hover:text-brand"
            type="button"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <p className="mt-2 text-sm text-slate-500">
          Produto <strong className="text-brand">{produto.codigo}</strong> — {produto.descricao}
        </p>
        <p className="mt-1 text-sm text-slate-500">Custo atual: {moeda(produto.custo)}</p>
        <form noValidate onSubmit={submeter} className="mt-4">
          <div className="space-y-1">
            <Label htmlFor={`${id}-custo`}>Novo custo (R$)</Label>
            <Input
              id={`${id}-custo`}
              name="custo"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder="ex.: 123,45"
              value={valor}
              onChange={(e) => {
                setValor(e.target.value)
                if (mensagem) setMensagem('')
              }}
              aria-invalid={mensagem ? true : undefined}
              aria-describedby={mensagem ? `${id}-erro` : undefined}
              className={mensagem ? 'border-destructive' : undefined}
              autoFocus
            />
            {mensagem && (
              <p id={`${id}-erro`} className="text-xs text-red-600">
                {mensagem}
              </p>
            )}
          </div>
          <div className="mt-4 flex items-center justify-between gap-2">
            {/* histórico daquele produto: data, custo anterior → custo novo */}
            <Button
              type="button"
              variant="ghost"
              onClick={() => setHistoricoAberto(true)}
              disabled={salvando}
              className="text-brand"
            >
              <History className="h-4 w-4" aria-hidden="true" />
              Ver histórico
            </Button>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={aoFechar} disabled={salvando}>
                Cancelar
              </Button>
              <Button type="submit" aria-disabled={salvando}>
                {salvando ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Salvando…
                  </>
                ) : (
                  'Salvar custo'
                )}
              </Button>
            </div>
          </div>
        </form>
      </div>
      {historicoAberto && (
        <ModalHistoricoCusto produto={produto} onFechar={() => setHistoricoAberto(false)} />
      )}
    </div>
  )
}
