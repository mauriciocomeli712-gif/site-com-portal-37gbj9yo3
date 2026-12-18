import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ChevronRight, MessageCircle, PackageCheck, Scale, Tag } from 'lucide-react'
import { ProductCarousel } from '@/components/ProductCarousel'
import { linkWhatsapp, useSolar } from '@/store/SolarStore'
import { urlImagemProduto } from '@/lib/imagens-produto'
import { ImagemProdutoFila } from '@/components/ImagemProdutoFila'
import { slug } from '@/lib/format'

export default function ProductPage() {
  const { codigo } = useParams()
  const { banco } = useSolar()
  const produto = banco.produtos.find((item) => item.codigo === codigo && item.ativo)
  const [imagem, setImagem] = useState(produto ? urlImagemProduto(produto) : '')
  if (!produto)
    return (
      <div className="mx-auto max-w-3xl px-4 py-24 text-center">
        <h1 className="text-2xl font-bold text-brand">Produto não encontrado</h1>
        <p className="mt-2 text-slate-500">O código informado não está ativo no catálogo.</p>
        <Link
          to="/categoria/todos"
          className="btn-accent mt-6 inline-flex rounded-lg px-5 py-3 font-bold"
        >
          Voltar ao catálogo
        </Link>
      </div>
    )
  const relacionados = banco.produtos
    .filter(
      (item) =>
        item.ativo && item.grupoFilho === produto.grupoFilho && item.codigo !== produto.codigo,
    )
    .slice(0, 8)
  const mensagem = `Olá! Gostaria de atendimento para o produto ${produto.codigo} — ${produto.descricao}.`
  return (
    <div className="mx-auto max-w-[1480px] px-4 py-8 lg:px-8">
      <nav className="mb-7 flex flex-wrap items-center gap-2 text-xs text-slate-500">
        <Link to="/">Início</Link>
        <ChevronRight className="h-3 w-3" />
        <Link to={`/categoria/${slug(produto.grupoPai)}`}>{produto.grupoPai}</Link>
        <ChevronRight className="h-3 w-3" />
        <Link to={`/categoria/${slug(produto.grupoPai)}/${slug(produto.grupoFilho)}`}>
          {produto.grupoFilho}
        </Link>
        <ChevronRight className="h-3 w-3" />
        <span>{produto.codigo}</span>
      </nav>
      <section className="surface grid gap-8 p-5 md:p-8 lg:grid-cols-[1fr_1fr] lg:gap-12">
        <div className="grid gap-4 sm:grid-cols-[88px_1fr]">
          <div className="order-2 flex gap-3 sm:order-1 sm:flex-col">
            <button
              onClick={() => setImagem(urlImagemProduto(produto))}
              className="aspect-square w-20 overflow-hidden rounded-lg border-2 border-[var(--brand-accent)]"
            >
              <img
                src={urlImagemProduto(produto)}
                alt="Miniatura principal"
                className="h-full w-full object-cover"
              />
            </button>
            <button
              onClick={() => setImagem(urlImagemProduto(produto))}
              className="aspect-square w-20 overflow-hidden rounded-lg border"
            >
              <img
                src={urlImagemProduto(produto)}
                alt="Miniatura alternativa"
                className="h-full w-full object-cover opacity-75"
              />
            </button>
          </div>
          <div className="order-1 aspect-square overflow-hidden rounded-lg bg-slate-50 sm:order-2">
            <ImagemProdutoFila
              src={imagem}
              fallbackSrc={produto.imagem || undefined}
              alt={produto.descricao}
              className="h-full w-full"
            />
          </div>
        </div>
        <div className="flex flex-col justify-center">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold uppercase text-slate-600">
              {produto.marca}
            </span>
            {produto.precoOferta !== undefined && (
              <span className="rounded-full bg-orange-50 px-3 py-1 text-xs font-bold uppercase text-orange-700">
                Oportunidade
              </span>
            )}
          </div>
          <p className="mt-5 font-mono text-sm text-slate-400">Código {produto.codigo}</p>
          <h1 className="mt-2 text-3xl font-bold leading-tight text-brand lg:text-4xl">
            {produto.descricao}
          </h1>
          <p className="mt-5 border-l-4 border-[var(--brand-accent)] pl-4 text-sm leading-7 text-slate-600">
            {produto.observacao}
          </p>
          <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border bg-slate-50 p-3">
              <PackageCheck className="h-5 w-5 text-accent" />
              <p className="mt-2 text-[11px] uppercase text-slate-400">Unidade</p>
              <p className="font-bold text-brand">{produto.unidade}</p>
            </div>
            <div className="rounded-lg border bg-slate-50 p-3">
              <Tag className="h-5 w-5 text-accent" />
              <p className="mt-2 text-[11px] uppercase text-slate-400">Múltiplo</p>
              <p className="font-bold text-brand">{produto.multiploVenda}</p>
            </div>
            <div className="rounded-lg border bg-slate-50 p-3">
              <Scale className="h-5 w-5 text-accent" />
              <p className="mt-2 text-[11px] uppercase text-slate-400">Peso</p>
              <p className="font-bold text-brand">
                {produto.pesoUnitario.toLocaleString('pt-BR')} kg
              </p>
            </div>
            <div className="rounded-lg border bg-slate-50 p-3">
              <Tag className="h-5 w-5 text-accent" />
              <p className="mt-2 text-[11px] uppercase text-slate-400">Referência</p>
              <p className="truncate font-bold text-brand">{produto.refFornecedor}</p>
            </div>
          </div>
          {(produto.quantidadePorCaixa !== undefined ||
            produto.quantidadePorPallet !== undefined) && (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {produto.quantidadePorCaixa !== undefined && (
                <div className="rounded-lg border bg-slate-50 p-3">
                  <PackageCheck className="h-5 w-5 text-accent" />
                  <p className="mt-2 text-[11px] uppercase text-slate-400">Caixa</p>
                  <p className="font-bold text-brand">
                    {produto.quantidadePorCaixa.toLocaleString('pt-BR')}{' '}
                    {produto.unidade.toLowerCase()}
                  </p>
                </div>
              )}
              {produto.quantidadePorPallet !== undefined && (
                <div className="rounded-lg border bg-slate-50 p-3">
                  <PackageCheck className="h-5 w-5 text-accent" />
                  <p className="mt-2 text-[11px] uppercase text-slate-400">Pallet</p>
                  <p className="font-bold text-brand">
                    {produto.quantidadePorPallet.toLocaleString('pt-BR')}{' '}
                    {produto.unidade.toLowerCase()}
                  </p>
                </div>
              )}
            </div>
          )}
          <div className="mt-8 grid gap-3 sm:grid-cols-2">
            <a
              href={linkWhatsapp(banco.configuracoes.whatsapp, mensagem)}
              target="_blank"
              rel="noreferrer"
              className="btn-accent flex items-center justify-center gap-2 rounded-lg px-5 py-3.5 font-bold"
            >
              <MessageCircle className="h-5 w-5" />
              Falar com vendedor
            </a>
            <Link
              to={`/solicitar-orcamento?produto=${produto.codigo}`}
              className="flex items-center justify-center rounded-lg border-2 border-slate-300 px-5 py-3.5 font-bold text-brand hover:border-[var(--brand-primary)]"
            >
              Solicitar orçamento
            </Link>
          </div>
          <p className="mt-4 text-center text-xs text-slate-400">
            Atendimento comercial exclusivo para empresas e profissionais.
          </p>
        </div>
      </section>
      {relacionados.length > 0 && (
        <ProductCarousel
          titulo="Você também pode precisar"
          subtitulo={`Outros itens de ${produto.grupoFilho}.`}
          produtos={relacionados}
        />
      )}
    </div>
  )
}
