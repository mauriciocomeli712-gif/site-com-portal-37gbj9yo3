import type { ReactNode } from 'react'

export function AdminPage({
  titulo,
  subtitulo,
  acao,
  children,
}: {
  titulo: string
  subtitulo: string
  acao?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="mx-auto max-w-[1550px]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-accent">
            Painel administrativo
          </p>
          <h1 className="mt-1 text-2xl font-bold text-brand sm:text-3xl">{titulo}</h1>
          <p className="mt-2 max-w-3xl text-sm text-slate-500">{subtitulo}</p>
        </div>
        {acao}
      </div>
      <div className="mt-6">{children}</div>
    </div>
  )
}

export function EmptyState({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <div className="py-14 text-center">
      <h3 className="font-bold text-brand">{titulo}</h3>
      <p className="mt-1 text-sm text-slate-500">{texto}</p>
    </div>
  )
}
