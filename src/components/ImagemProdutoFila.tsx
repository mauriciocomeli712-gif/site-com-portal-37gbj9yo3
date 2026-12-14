/**
 * Componente de imagem de produto controlada pela FILA GLOBAL de imagens
 * (src/lib/fila-imagens.ts).
 *
 * Por que existe: a página de categoria com muitos produtos disparava DEZENAS
 * de requisições de miniatura no mesmo instante (todas com `loading="lazy"` —
 * o lazy só adia o que está fora da viewport, e a grade toda nasce visível no
 * primeiro paint) e o backend respondia 429 "Too Many Requests" em massa. O
 * rate limit do temporal de imagens chegava a bloquear também as requisições
 * de DADOS das coleções do painel admin (clientes, condições, documentos…),
 * que então falhavam com "Não foi possível carregar os dados".
 *
 * Regras:
 *  - URL do próprio backend (`/api/files/…?thumb=`): entra na fila global —
 *    no máximo 6 simultâneos, visíveis primeiro (IntersectionObserver), retry
 *    com recuo em 429/rede;
 *  - URL externa (fallback sem arquivo no banco): `<img>` direto com lazy —
 *    não compete pela fila (o rate limit é do NOSSO backend);
 *  - enquanto não chega, mostra placeholder pulsante (motion-reduce: sem pulse).
 */
import { useEffect, useRef, useState } from 'react'
import { Image as ImageIcon } from 'lucide-react'
import { filaImagens } from '@/lib/fila-imagens'

export interface ImagemProdutoFilaProps {
  /** URL final a carregar (thumb do backend ou URL externa de fallback). */
  src: string
  alt: string
  /** Tamanho/posição do quadro; o preenchimento (object-cover) é interno. */
  className?: string
}

/** Só passa pela fila quem é servido pelo PRÓPRIO backend (thumb /api/files/). */
const ehDoBackend = (src: string): boolean => src.includes('/api/files/')

/**
 * <img> de produto que passa pela fila global. Uso:
 *   <ImagemProdutoFila src={urlImagemProduto(produto, true)} alt={...} className="h-12 w-12 ..." />
 */
export function ImagemProdutoFila({ src, alt, className = '' }: ImagemProdutoFilaProps) {
  const [pronta, setPronta] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const usarFila = ehDoBackend(src)

  useEffect(() => {
    if (!usarFila) return
    setPronta(false)
    const elemento = ref.current
    if (!elemento) return

    let cancelado = false
    const observer = new IntersectionObserver(
      (entradas) => {
        for (const entrada of entradas) {
          if (!entrada.isIntersecting) continue
          observer.disconnect()
          filaImagens
            .carregar(src)
            .then(() => {
              if (!cancelado) setPronta(true)
            })
            .catch(() => undefined)
        }
      },
      { rootMargin: '300px' },
    )
    observer.observe(elemento)

    return () => {
      cancelado = true
      observer.disconnect()
      filaImagens.cancelar(src)
    }
  }, [src, usarFila])

  const quadro = `relative overflow-hidden bg-slate-100 ${className}`
  if (!usarFila) {
    // fallback externo: não compete pela fila do backend
    return (
      <div className={quadro}>
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover"
        />
      </div>
    )
  }

  return (
    <div ref={ref} className={quadro}>
      {pronta ? (
        <img src={src} alt={alt} decoding="async" className="h-full w-full object-cover" />
      ) : (
        <div
          className="flex h-full w-full animate-pulse items-center justify-center bg-slate-200 motion-reduce:animate-none"
          aria-hidden="true"
        >
          <ImageIcon className="h-5 w-5 text-slate-400" />
        </div>
      )}
    </div>
  )
}
