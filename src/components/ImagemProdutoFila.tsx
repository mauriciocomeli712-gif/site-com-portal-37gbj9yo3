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
 *  - no máximo LIMITE_CONCORRENCIA downloads de imagem simultâneos;
 *  - o restante fica em fila; cada conclusão libera a próxima (visíveis primeiro);
 *  - 429/erro de rede reenfileira com recuo crescente (800ms → 2s → 5s), no
 *    máximo 3 tentativas — sem cascata de erros no console;
 *  - IntersectionObserver mantém o lazy real: só entra na fila quem aparece;
 *  - enquanto não chega, mostra placeholder; sem arquivo no banco, usa o
 *    fallback (URL externa) direto, sem passar pela fila.
 */
import { useEffect, useRef, useState } from 'react'
import { Image as ImageIcon } from 'lucide-react'
import { filaImagens } from '@/lib/fila-imagens'

export interface ImagemProdutoFilaProps {
  /** URL final a carregar (thumb do backend ou URL externa de fallback). */
  src: string
  alt: string
  /** Classe aplicada quando a imagem carregou (antes: no elemento placeholder). */
  className?: string
}

/**
 * <img> de produto que passa pela fila global. Uso:
 *   <ImagemProdutoFila src={urlImagemProduto(produto, true)} alt={...} className="h-12 w-12 ..." />
 * Externos (fallback URL externa) continuam com <img> normal — não competem
 * pela fila do backend.
 */
export function ImagemProdutoFila({ src, alt, className = '' }: ImagemProdutoFilaProps) {
  const [url, setUrl] = useState<string | null>(null)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setUrl(null)
    const elemento = ref.current
    if (!elemento) return

    let cancelado = false
    const liberar = (valor: string) => {
      if (!cancelado) setUrl(valor)
    }

    const observer = new IntersectionObserver(
      (entradas) => {
        for (const entrada of entradas) {
          if (!entrada.isIntersecting) continue
          observer.disconnect()
          filaImagens
            .carregar(src)
            .then(liberar)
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
  }, [src])

  return (
    <div ref={ref} className={`relative overflow-hidden bg-slate-100 ${className}`}>
      {url ? (
        <img src={url} alt={alt} decoding="async" className="h-full w-full object-cover" />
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
