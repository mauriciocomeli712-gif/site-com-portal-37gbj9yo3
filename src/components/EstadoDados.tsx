import { Loader2, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'

/**
 * Estados visuais de carregamento/falha para listas que carregam sob demanda.
 * Garantem que NENHUM estado de busca vire área morta em branco:
 * - carregando → skeleton animado no lugar da lista;
 * - erro → mensagem visível "Não foi possível carregar os dados" + botão
 *   "Tentar novamente" (motion-reduce: skeleton sem animação).
 */

/** Skeleton genérico de lista (linhas pulsantes). */
export function ListaCarregando({ linhas = 5 }: { linhas?: number }) {
  return (
    <div
      role="status"
      aria-label="Carregando dados"
      className="space-y-2.5 motion-safe:animate-pulse"
    >
      {Array.from({ length: linhas }).map((_, i) => (
        <div
          key={i}
          className="h-11 rounded-lg bg-slate-200/70"
          style={{ width: `${96 - (i % 4) * 9}%` }}
        />
      ))}
    </div>
  )
}

/** Estado de erro com botão "Tentar novamente" (refaz a busca). */
export function ListaErro({
  tentarNovamente,
  mensagem,
}: {
  tentarNovamente: () => void
  mensagem?: string
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div>
        <p className="text-sm font-bold text-red-700">Não foi possível carregar os dados</p>
        <p className="mt-0.5 text-xs text-red-600">
          {mensagem ?? 'Verifique a conexão e tente de novo em instantes.'}
        </p>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={tentarNovamente}
        className="border-red-300 text-red-700 hover:bg-red-100 hover:text-red-800"
      >
        <RefreshCw className="h-4 w-4" aria-hidden="true" />
        Tentar novamente
      </Button>
    </div>
  )
}

/** Indicador compacto de carregamento (spinner + texto), para blocos menores. */
export function CarregandoCompacto({ texto = 'Carregando…' }: { texto?: string }) {
  return (
    <div
      role="status"
      aria-label={texto}
      className="flex items-center gap-2 text-sm text-slate-500"
    >
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      {texto}
    </div>
  )
}
