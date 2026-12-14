import { Link } from 'react-router-dom'
import { ArrowRight, MessageCircle } from 'lucide-react'
import { linkWhatsapp, useSolar } from '@/store/SolarStore'
import { urlImagemProduto } from '@/lib/imagens-produto'
import { ImagemProdutoFila } from '@/components/ImagemProdutoFila'
import type { Produto } from '@/types'

export function ProductCard({
  produto,
  oferta = false,
  indice = 0,
}: {
  produto: Produto
  oferta?: boolean
  indice?: number
}) {
  const { banco } = useSolar()
  const mensagem = `Olá! Tenho interesse no produto ${produto.codigo} — ${produto.descricao}. Poderia me atender?`
  return (
    <article
      className="surface soft-elevate card-enter group flex min-w-0 flex-col overflow-hidden"
      style={{ animationDelay: `${Math.min(indice, 8) * 45}ms` }}
    >
      <Link
        to={`/produto/${produto.codigo}`}
        className="relative block aspect-square overflow-hidden bg-white"
      >
        {produto.imagemArquivo ? (
          <ImagemProdutoFila
            src={urlImagemProduto(produto, true)}
            alt={produto.descricao}
            className="h-full w-full transition duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <img
            src={urlImagemProduto(produto, true)}
            alt={produto.descricao}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
          />
        )}
        {oferta && (
          <span className="absolute left-3 top-3 rounded-full bg-orange-50 px-3 py-1 text-xs font-bold uppercase tracking-wide text-orange-700">
            Oportunidade
          </span>
        )}
      </Link>
      <div className="flex flex-1 flex-col border-t border-slate-100 p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold uppercase text-slate-600">
            {produto.marca}
          </span>
          <span className="font-mono text-xs text-slate-400">{produto.codigo}</span>
        </div>
        <Link
          to={`/produto/${produto.codigo}`}
          className="clamp-2 mt-3 min-h-10 text-sm font-bold leading-5 text-slate-800 hover:text-accent"
        >
          {produto.descricao}
        </Link>
        <p className="mt-2 text-xs text-slate-500">
          Venda por {produto.unidade} · múltiplo {produto.multiploVenda}
        </p>
        <div className="mt-auto grid gap-2 pt-4">
          <a
            href={linkWhatsapp(banco.configuracoes.whatsapp, mensagem)}
            target="_blank"
            rel="noreferrer"
            className="btn-accent flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-xs font-semibold"
          >
            <MessageCircle className="h-4 w-4" /> Falar com vendedor
          </a>
          <Link
            to={`/produto/${produto.codigo}`}
            className="flex items-center justify-center gap-1 text-xs font-semibold text-brand hover:text-accent"
          >
            Ver detalhes <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </article>
  )
}
