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
 *  - arquivo do backend que FALHA (404, thumb quebrada): cai no FALLBACK
 *    EXTERNO (`imagem` do produto) em vez de ficar no placeholder cinza para
 *    sempre — o prop `fallbackSrc` carrega a URL externa;
 *  - enquanto não chega, mostra placeholder pulsante (motion-reduce: sem pulse).
 */
import { useEffect, useRef, useState } from 'react'
import { Image as ImageIcon } from 'lucide-react'
import { filaImagens } from '@/lib/fila-imagens'

export interface ImagemProdutoFilaProps {
  /** URL final a carregar (thumb do backend ou URL externa de fallback). */
  src: string
  alt: string
  /**
   * URL externa de fallback (campo `imagem` do produto) usada quando `src`
   * é um arquivo do backend e falha ao carregar (404, arquivo corrompido).
   */
  fallbackSrc?: string
  /** Tamanho/posição do quadro; o preenchimento (object-cover) é interno. */
  className?: string
}

/** Só passa pela fila quem é servido pelo PRÓPRIO backend (thumb /api/files/). */
const ehDoBackend = (src: string): boolean => src.includes('/api/files/')

/**
 * <img> de produto que passa pela fila global. Uso:
 *   <ImagemProdutoFila src={urlImagemProduto(produto, true)} fallbackSrc={produto.imagem} alt={...} />
 */
export function ImagemProdutoFila({
  src,
  alt,
  fallbackSrc,
  className = '',
}: ImagemProdutoFilaProps) {
  const [pronta, setPronta] = useState(false)
  const [usarFallback, setUsarFallback] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  // fallback só faz sentido quando o src principal é um arquivo do backend
  const usarFila = ehDoBackend(src) && !usarFallback
  const efetiva = usarFallback ? fallbackSrc || '' : src

  useEffect(() => {
    // troca de produto/URL: sai do fallback e volta a tentar o src principal
    setUsarFallback(false)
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
            .catch(() => {
              // arquivo do backend falhou (404, 429 esgotado, arquivo que não é
              // foto): cai na URL externa em vez de ficar no placeholder
              if (!cancelado && fallbackSrc) setUsarFallback(true)
            })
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
  }, [src, fallbackSrc, usarFila])

  const quadro = `relative overflow-hidden bg-slate-100 ${className}`
  if (!usarFila) {
    // fallback externo: não compete pela fila do backend
    return (
      <div className={quadro}>
        <img
          src={efetiva}
          alt={alt}
          loading="lazy"
          decoding="async"
          onError={() => {
            // src já é o fallback externo e também falhou: esconde (sem ícone quebrado)
            if (!usarFallback && fallbackSrc) setUsarFallback(true)
          }}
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
