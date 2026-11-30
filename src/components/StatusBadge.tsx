import type { StatusDocumento, TipoDocumento } from '@/types'

const statusClasses: Record<StatusDocumento, string> = {
  rascunho: 'bg-slate-100 text-slate-700',
  enviado: 'bg-blue-100 text-blue-700',
  aprovado: 'bg-green-100 text-green-700',
  faturado: 'bg-[#0F2A47] text-white',
  cancelado: 'bg-red-100 text-red-700',
  aguardando_aprovacao: 'bg-amber-100 text-amber-800',
  devolvido: 'bg-orange-100 text-orange-800',
}

const rotulosStatus: Partial<Record<StatusDocumento, string>> = {
  aguardando_aprovacao: 'aguardando aprovação',
}

export function StatusBadge({ status }: { status: StatusDocumento }) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold uppercase ${statusClasses[status]}`}
    >
      {rotulosStatus[status] ?? status}
    </span>
  )
}

export function TipoBadge({ tipo }: { tipo: TipoDocumento }) {
  const classes =
    tipo === 'pedido'
      ? 'bg-indigo-50 text-indigo-700'
      : tipo === 'bonificacao'
        ? 'bg-amber-50 text-amber-700'
        : 'bg-slate-100 text-slate-700'
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold uppercase ${classes}`}
    >
      {tipo === 'bonificacao' ? 'bonificação' : tipo}
    </span>
  )
}
