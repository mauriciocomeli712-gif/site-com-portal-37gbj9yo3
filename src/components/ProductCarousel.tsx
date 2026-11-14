import { useRef } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { ProductCard } from '@/components/ProductCard'
import type { Produto } from '@/types'

export function ProductCarousel({
  titulo,
  subtitulo,
  produtos,
  ofertas = false,
}: {
  titulo: string
  subtitulo: string
  produtos: Produto[]
  ofertas?: boolean
}) {
  const referencia = useRef<HTMLDivElement>(null)
  const mover = (direcao: number) =>
    referencia.current?.scrollBy({
      left: direcao * Math.min(900, window.innerWidth * 0.8),
      behavior: 'smooth',
    })
  return (
    <section className="py-8">
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.18em] text-accent">Seleção Solar</p>
          <h2 className="mt-1 text-2xl font-bold text-brand sm:text-3xl">{titulo}</h2>
          <p className="mt-1 text-sm text-slate-500">{subtitulo}</p>
        </div>
        <div className="hidden gap-2 sm:flex">
          <button
            onClick={() => mover(-1)}
            aria-label={`Voltar em ${titulo}`}
            className="grid h-10 w-10 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-slate-400"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <button
            onClick={() => mover(1)}
            aria-label={`Avançar em ${titulo}`}
            className="grid h-10 w-10 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-slate-400"
          >
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
      <div
        ref={referencia}
        className="scrollbar-thin -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-4 lg:-mx-1 lg:px-1"
      >
        {produtos.map((produto, indice) => (
          <div
            key={produto.codigo}
            className="w-[72vw] max-w-[270px] shrink-0 snap-start sm:w-[260px] lg:w-[calc((100%-64px)/5)]"
          >
            <ProductCard produto={produto} oferta={ofertas} indice={indice} />
          </div>
        ))}
      </div>
    </section>
  )
}
