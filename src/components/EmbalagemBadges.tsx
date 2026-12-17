import { Package } from 'lucide-react'

/**
 * Badges discretos de embalagem ("Cx 24" / "Pal 48") usados em cards e linhas
 * de produto. Não renderiza nada quando os dois campos estão vazios.
 */
export function EmbalagemBadges({
  quantidadePorCaixa,
  quantidadePorPallet,
  className = 'mt-2',
}: {
  quantidadePorCaixa?: number
  quantidadePorPallet?: number
  className?: string
}) {
  if (quantidadePorCaixa === undefined && quantidadePorPallet === undefined) return null
  return (
    <div className={`flex flex-wrap gap-1.5 ${className}`}>
      {quantidadePorCaixa !== undefined && (
        <span
          className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600"
          title={`Quantidade por caixa: ${quantidadePorCaixa.toLocaleString('pt-BR')}`}
        >
          <Package className="h-3 w-3 text-slate-400" aria-hidden />
          Cx {quantidadePorCaixa.toLocaleString('pt-BR')}
        </span>
      )}
      {quantidadePorPallet !== undefined && (
        <span
          className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600"
          title={`Quantidade por palete: ${quantidadePorPallet.toLocaleString('pt-BR')}`}
        >
          <Package className="h-3 w-3 text-slate-400" aria-hidden />
          Pal {quantidadePorPallet.toLocaleString('pt-BR')}
        </span>
      )}
    </div>
  )
}
