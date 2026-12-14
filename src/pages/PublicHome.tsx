import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Boxes, Headphones, Search, Truck } from 'lucide-react'
import { ProductCarousel } from '@/components/ProductCarousel'
import { linkWhatsapp, useSolar } from '@/store/SolarStore'
import { slug } from '@/lib/format'
import { useState } from 'react'
import { useColecoes } from '@/store/use-colecoes'

const icones = [Boxes, Headphones, Truck]

export default function PublicHome() {
  const { banco } = useSolar()
  useColecoes(['documentos'])
  const [busca, setBusca] = useState('')
  const navigate = useNavigate()
  const ativos = banco.produtos.filter((produto) => produto.ativo)
  const lancamentos = [...ativos].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm)).slice(0, 10)
  const volumes = new Map<string, number>()
  banco.documentos
    .filter((documento) => documento.tipo === 'pedido')
    .forEach((documento) =>
      documento.itens.forEach((item) =>
        volumes.set(item.codigo, (volumes.get(item.codigo) ?? 0) + item.quantidade),
      ),
    )
  const vendidos = [...ativos]
    .sort((a, b) => (volumes.get(b.codigo) ?? 0) - (volumes.get(a.codigo) ?? 0))
    .slice(0, 10)
  const oportunidades = ativos.filter((produto) => produto.precoOferta !== undefined).slice(0, 10)
  // mesmos nomes/imagens do mega-menu: imagem do registro do Grupo Pai
  // (nome === grupoPai); fallback: menor ordemExibicao
  const grupos = Array.from(new Set(banco.gruposFilhos.map((item) => item.grupoPai))).map(
    (nome) => ({
      nome,
      imagemUrl: (
        banco.gruposFilhos.find((item) => item.nome === nome) ??
        banco.gruposFilhos
          .filter((item) => item.grupoPai === nome)
          .sort((a, b) => a.ordemExibicao - b.ordemExibicao)[0]
      )?.imagemUrl,
    }),
  )
  const beneficios = [
    [
      'Mix para sua operação',
      'Mais de 40 itens demonstrativos e categorias essenciais para abastecer sua empresa.',
    ],
    [
      'Atendimento consultivo',
      'Sua negociação é acompanhada por um vendedor que conhece sua carteira.',
    ],
    ['Entrega regional', 'Separação ágil e apoio logístico para interior e região metropolitana.'],
  ]

  const pesquisar = (evento: React.FormEvent) => {
    evento.preventDefault()
    if (busca.trim()) navigate(`/categoria/todos?busca=${encodeURIComponent(busca)}`)
  }

  return (
    <>
      <section className="brand-primary relative overflow-hidden text-white">
        <div
          className="absolute inset-y-0 right-0 hidden w-1/2 opacity-20 lg:block"
          style={{
            backgroundImage:
              'url(https://img.usecurling.com/p/1200/700?q=construction%20warehouse&color=blue)',
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        />
        <div className="absolute inset-0 bg-[linear-gradient(90deg,var(--brand-primary)_42%,transparent_100%)]" />
        <div className="relative mx-auto grid min-h-[480px] max-w-[1480px] items-center px-4 py-16 lg:px-8">
          <div className="max-w-2xl">
            <span className="inline-flex rounded-full border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold uppercase tracking-[.15em]">
              Distribuição profissional B2B
            </span>
            <h1 className="mt-6 text-4xl font-black leading-[1.08] sm:text-5xl lg:text-6xl">
              {banco.configuracoes.heroTitulo}
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-8 text-slate-200">
              {banco.configuracoes.heroSubtitulo}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a
                href={linkWhatsapp(
                  banco.configuracoes.whatsapp,
                  'Olá! Gostaria de atendimento comercial da Solar Atacado.',
                )}
                target="_blank"
                rel="noreferrer"
                className="btn-accent rounded-lg px-6 py-3.5 text-sm font-bold"
              >
                Falar com um vendedor
              </a>
              <a
                href="#catalogo"
                className="rounded-lg border border-white/30 px-6 py-3.5 text-sm font-bold hover:bg-white/10"
              >
                Conheça o catálogo
              </a>
            </div>
          </div>
        </div>
      </section>

      <section className="relative z-10 mx-auto -mt-7 max-w-5xl px-4">
        <form onSubmit={pesquisar} className="surface flex items-center gap-3 p-3 shadow-xl">
          <Search className="ml-2 h-6 w-6 text-slate-400" />
          <label htmlFor="busca-home" className="sr-only">
            O que você procura?
          </label>
          <input
            id="busca-home"
            value={busca}
            onChange={(evento) => setBusca(evento.target.value)}
            placeholder="Digite o código ou a descrição do produto"
            className="h-12 min-w-0 flex-1 border-0 bg-transparent px-2 text-base outline-none"
          />
          <button className="btn-accent h-12 rounded-lg px-5 font-bold sm:px-8">Buscar</button>
        </form>
      </section>

      <div id="catalogo" className="mx-auto max-w-[1480px] px-4 py-8 lg:px-8">
        <section className="py-7">
          <div className="mb-5 flex items-end justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[.18em] text-accent">
                Navegue por segmento
              </p>
              <h2 className="mt-1 text-2xl font-bold text-brand sm:text-3xl">Departamentos</h2>
            </div>
            <Link
              to="/categoria/todos"
              className="hidden items-center gap-1 text-sm font-semibold text-brand hover:text-accent sm:flex"
            >
              Ver catálogo completo <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {grupos.map((grupo, indice) => {
              const amostra = ativos.find((produto) => produto.grupoPai === grupo.nome)
              return (
                <Link
                  key={grupo.nome}
                  to={`/categoria/${slug(grupo.nome)}`}
                  className="surface soft-elevate group relative min-h-44 overflow-hidden p-6"
                >
                  {grupo.imagemUrl ? (
                    <img
                      src={grupo.imagemUrl}
                      alt=""
                      className="absolute inset-y-0 right-0 h-full w-1/2 object-cover opacity-30 transition group-hover:opacity-45"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -right-2 bottom-0 select-none text-[7rem] font-black leading-none text-slate-100"
                    >
                      {grupo.nome.slice(0, 1)}
                    </span>
                  )}
                  <div className="relative max-w-[65%]">
                    <span className="text-xs font-bold text-accent">0{indice + 1}</span>
                    <h3 className="mt-3 text-xl font-bold text-brand">{grupo.nome}</h3>
                    <p className="mt-2 text-sm text-slate-500">
                      {banco.gruposFilhos
                        .filter((filho) => filho.grupoPai === grupo.nome)
                        .map((filho) => filho.nome)
                        .join(' · ')}
                    </p>
                    <span className="mt-5 inline-flex items-center gap-1 text-sm font-bold text-brand">
                      Explorar <ArrowRight className="h-4 w-4" />
                    </span>
                  </div>
                </Link>
              )
            })}
          </div>
        </section>
        <ProductCarousel
          titulo="Lançamentos"
          subtitulo="As novidades que acabam de chegar ao nosso catálogo."
          produtos={lancamentos}
        />
        <ProductCarousel
          titulo="Mais vendidos"
          subtitulo="Produtos com maior volume nos pedidos da nossa operação."
          produtos={vendidos}
        />
        <ProductCarousel
          titulo="Oportunidades de negociação"
          subtitulo="Itens selecionados para conversar diretamente com seu vendedor."
          produtos={oportunidades}
          ofertas
        />
      </div>

      <section className="border-y border-slate-200 bg-white">
        <div className="mx-auto grid max-w-[1480px] gap-6 px-4 py-14 md:grid-cols-3 lg:px-8">
          {beneficios.map(([titulo, texto], indice) => {
            const Icone = icones[indice]
            return (
              <div key={titulo} className="flex gap-4">
                <div className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-orange-50 text-accent">
                  <Icone className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="font-bold text-brand">{titulo}</h3>
                  <p className="mt-1 text-sm leading-6 text-slate-500">{texto}</p>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      <section className="mx-auto max-w-[1480px] px-4 py-16 lg:px-8">
        <div className="brand-primary grid overflow-hidden rounded-lg text-white lg:grid-cols-[1.4fr_1fr]">
          <div className="p-8 sm:p-12">
            <p className="text-xs font-bold uppercase tracking-[.18em] text-orange-300">
              Parceria que constrói
            </p>
            <h2 className="mt-3 text-3xl font-bold">
              Atacado feito para quem movimenta a construção
            </h2>
            <p className="mt-4 max-w-2xl text-slate-300">
              Unimos portfólio, atendimento próximo e inteligência comercial para apoiar lojas,
              construtoras e profissionais em cada etapa.
            </p>
            <Link
              to="/solicitar-orcamento"
              className="btn-accent mt-7 inline-flex items-center gap-2 rounded-lg px-5 py-3 text-sm font-bold"
            >
              Solicitar atendimento <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <img
            src="https://img.usecurling.com/p/900/520?q=hardware%20warehouse&color=orange"
            alt="Centro de distribuição de materiais de construção"
            className="h-full min-h-64 w-full object-cover"
          />
        </div>
      </section>
    </>
  )
}
