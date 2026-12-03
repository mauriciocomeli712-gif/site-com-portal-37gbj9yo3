import { useCallback, useEffect, useRef, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { slug } from '@/lib/format'

interface GrupoFaixa {
  nome: string
}

/**
 * Faixa de categorias do cabeçalho público.
 *
 * Rolável horizontalmente SEM scrollbar nativo (classe .sem-scrollbar) e com
 * setas de navegação que só aparecem quando há conteúdo a rolar naquele lado.
 * A visibilidade das setas é recalculada via ResizeObserver (contêiner e
 * conteúdo), listener de resize e no próprio scroll, então acompanha
 * redimensionamento da janela e mudança na lista de grupos.
 */
export function BarraCategorias({ grupos }: { grupos: GrupoFaixa[] }) {
  const listaRef = useRef<HTMLDivElement>(null)
  const [setas, setSetas] = useState({ esquerda: false, direita: false })
  const location = useLocation()

  const recalcular = useCallback(() => {
    const lista = listaRef.current
    if (!lista) return
    const max = lista.scrollWidth - lista.clientWidth
    setSetas({ esquerda: lista.scrollLeft > 1, direita: max > 1 })
  }, [])

  useEffect(() => {
    const lista = listaRef.current
    if (!lista) return
    recalcular()
    // observar o contêiner E o conteúdo: quando os grupos carregam, o
    // scrollWidth cresce sem o clientWidth mudar
    const observador = new ResizeObserver(recalcular)
    observador.observe(lista)
    if (lista.firstElementChild) observador.observe(lista.firstElementChild)
    window.addEventListener('resize', recalcular)
    lista.addEventListener('scroll', recalcular, { passive: true })
    return () => {
      observador.disconnect()
      window.removeEventListener('resize', recalcular)
      lista.removeEventListener('scroll', recalcular)
    }
  }, [recalcular, grupos])

  // ao navegar entre páginas, traz o grupo ativo para a área visível
  useEffect(() => {
    const lista = listaRef.current
    if (!lista) return
    const ativo = lista.querySelector<HTMLElement>('[aria-current="page"]')
    if (ativo) {
      const inicio = ativo.offsetLeft - lista.offsetLeft
      if (inicio < lista.scrollLeft) {
        lista.scrollLeft = inicio
      } else if (inicio + ativo.offsetWidth > lista.scrollLeft + lista.clientWidth) {
        lista.scrollLeft = inicio + ativo.offsetWidth - lista.clientWidth
      }
    }
    recalcular()
  }, [location.pathname, recalcular])

  const rolar = (direcao: 1 | -1) => {
    const lista = listaRef.current
    if (!lista) return
    lista.scrollBy({ left: direcao * lista.clientWidth * 0.9, behavior: 'smooth' })
  }

  return (
    <div className="relative hidden min-w-0 flex-1 lg:block">
      <div
        ref={listaRef}
        className="sem-scrollbar flex min-w-0 items-center overflow-x-auto"
        // a rolagem programática usa scrollBy({ behavior: 'smooth' }) e o
        // scroll da roda/trackpad é nativo — nenhuma animação imposta aqui
      >
        {grupos.map((grupo) => (
          <NavLink
            key={grupo.nome}
            to={`/categoria/${slug(grupo.nome)}`}
            className="whitespace-nowrap px-6 py-3.5 text-sm font-medium text-slate-200 hover:bg-white/10 hover:text-white"
          >
            {grupo.nome}
          </NavLink>
        ))}
      </div>
      {setas.esquerda && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-12 bg-gradient-to-r from-[var(--brand-primary)] to-transparent"
          />
          <button
            type="button"
            onClick={() => rolar(-1)}
            aria-label="Rolar categorias para a esquerda"
            className="absolute left-1 top-1/2 z-10 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white transition hover:bg-white/25 focus-visible:bg-white/25"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
        </>
      )}
      {setas.direita && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-[var(--brand-primary)] to-transparent"
          />
          <button
            type="button"
            onClick={() => rolar(1)}
            aria-label="Rolar categorias para a direita"
            className="absolute right-1 top-1/2 z-10 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white transition hover:bg-white/25 focus-visible:bg-white/25"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </>
      )}
    </div>
  )
}
