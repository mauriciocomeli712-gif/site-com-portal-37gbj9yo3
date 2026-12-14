import { useEffect, useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ChevronRight, Filter, MessageCircle, Search, SlidersHorizontal, X } from 'lucide-react'
import { ProductCard } from '@/components/ProductCard'
import { CarregandoCompacto, ListaErro } from '@/components/EstadoDados'
import { agrupaOpcoes, chaveFiltro, normaliza, slug } from '@/lib/format'
import { linkWhatsapp, useSolar } from '@/store/SolarStore'

export default function CategoryPage() {
  // status do catálogo: enquanto o boot (fase 1) não trouxe produtos/grupos,
  // a página mostra indicador de carregamento — nunca área morta em branco.
  // O catálogo NÃO é coleção secundária: seu status é o 'carregando'/'erro'
  // do próprio boot, exposto pelo SolarStore.
  const { banco, carregando, erro, recarregar } = useSolar()
  const { grupoPai = 'todos', grupoFilho } = useParams()
  const catPronta = !carregando && !erro
  // o grupo literal ":grupoPai" (parâmetro de rota preso no quadro de preview
  // embutido) NUNCA existe no catálogo — resolve já na montagem, sem esperar o
  // boot: a tela "Categoria não encontrada" aparece de imediato
  const paramLiteral = grupoPai === ':grupoPai'
  // retry bem-sucedido (spinner preso, boot travado): quando o recarregar
  // completa, o catálogo está em mãos — a rota volta a renderizar normal
  // (lista ou "Categoria não encontrada") mesmo que o boot antigo nunca
  // encerre o 'carregando'.
  const [prontoAposTentativa, setProntoAposTentativa] = useState(false)
  const tentarNovamente = () => {
    void recarregar()
      .then(() => setProntoAposTentativa(true))
      .catch(() => undefined)
  }
  const [parametros, setParametros] = useSearchParams()
  const [busca, setBusca] = useState(parametros.get('busca') ?? '')
  const [marcas, setMarcas] = useState<string[]>([])
  const [filhos, setFilhos] = useState<string[]>([])
  const [ordem, setOrdem] = useState('az')
  const [pagina, setPagina] = useState(1)
  const [filtrosMobile, setFiltrosMobile] = useState(false)
  const porPagina = 24
  // o boot promete encerrar 'carregando' (finally no SolarStore), mas se a rede
  // prender o fetch SEM resposta (nunca resolve nem rejeita), o spinner ficaria
  // eterno: depois de 12s a rota trata o carregamento como preso e mostra o
  // erro com "Tentar novamente" — nenhum estado desta rota pode ficar
  // indeterminado para sempre (em branco ou carregando eterno)
  const [carregandoPreso, setCarregandoPreso] = useState(false)
  useEffect(() => {
    if (!carregando || prontoAposTentativa) return
    const tempo = window.setTimeout(() => setCarregandoPreso(true), 12000)
    return () => window.clearTimeout(tempo)
  }, [carregando, prontoAposTentativa])

  const existeGrupo =
    grupoPai === 'todos' ||
    !!banco.gruposFilhos.find((item) => slug(item.grupoPai) === grupoPai) ||
    !!banco.produtos.some((produto) => produto.ativo && slug(produto.grupoPai) === grupoPai)
  const grupoNome =
    grupoPai === 'todos'
      ? 'Catálogo completo'
      : (banco.gruposFilhos.find((item) => slug(item.grupoPai) === grupoPai)?.grupoPai ?? grupoPai)
  /**
   * Imagem do Grupo Pai (registro próprio, nome === grupoPai) para o banner do topo.
   * Sem registro/sem imagem o cabeçalho fica exatamente como era antes.
   */
  const grupoPaiImagemUrl = banco.gruposFilhos.find((item) => item.nome === grupoNome)?.imagemUrl
  const filhoNome = grupoFilho
    ? banco.gruposFilhos.find((item) => slug(item.nome) === grupoFilho)?.nome
    : undefined
  const base = banco.produtos.filter(
    (produto) =>
      produto.ativo &&
      (grupoPai === 'todos' || slug(produto.grupoPai) === grupoPai) &&
      (!grupoFilho || slug(produto.grupoFilho) === grupoFilho),
  )
  // marca: variantes com espaço/caixa diferente ("TEK BOND" × "Tek  Bond")
  // agrupam em UMA opção; o filtro compara pela MESMA chave, então marcar uma
  // marca nunca puxa produto de marca parecida — apenas da grafia correspondente
  const opcoesMarcas = agrupaOpcoes(base.map((produto) => produto.marca)).sort((a, b) =>
    a.rotulo.localeCompare(b.rotulo),
  )
  const opcoesFilhos = Array.from(
    new Set(base.map((produto) => produto.grupoFilho).map((valor) => (valor ?? '').trim())),
  )
    .filter(Boolean)
    .sort()

  const filtrados = useMemo(() => {
    const termo = normaliza(busca)
    const chavesMarcas = marcas.map((marca) => chaveFiltro(marca))
    const chavesFilhos = filhos.map((filho) => chaveFiltro(filho))
    const lista = base.filter(
      (produto) =>
        (!termo ||
          normaliza(`${produto.codigo} ${produto.descricao} ${produto.marca}`).includes(termo)) &&
        (!chavesMarcas.length || chavesMarcas.includes(chaveFiltro(produto.marca))) &&
        (!chavesFilhos.length || chavesFilhos.includes(chaveFiltro(produto.grupoFilho))),
    )
    return lista.sort((a, b) =>
      ordem === 'za'
        ? b.descricao.localeCompare(a.descricao)
        : ordem === 'novos'
          ? b.criadoEm.localeCompare(a.criadoEm)
          : a.descricao.localeCompare(b.descricao),
    )
  }, [base, busca, marcas, filhos, ordem])

  useEffect(() => {
    setPagina(1)
  }, [busca, marcas, filhos, ordem, grupoPai, grupoFilho])
  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / porPagina))
  const exibidos = filtrados.slice((pagina - 1) * porPagina, pagina * porPagina)

  const alternar = (valor: string, lista: string[], definir: (valor: string[]) => void) =>
    definir(lista.includes(valor) ? lista.filter((item) => item !== valor) : [...lista, valor])
  const limpar = () => {
    setBusca('')
    setMarcas([])
    setFilhos([])
    setParametros({})
  }
  const painelFiltros = (
    <div className="space-y-7">
      <div>
        <h3 className="mb-3 text-sm font-bold text-brand">Marca</h3>
        <div className="max-h-56 space-y-2 overflow-auto">
          {opcoesMarcas.map((opcao) => (
            <label key={opcao.chave} className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={marcas.includes(opcao.rotulo)}
                onChange={() => alternar(opcao.rotulo, marcas, setMarcas)}
                className="h-4 w-4 accent-[var(--brand-accent)]"
              />
              {opcao.rotulo}
              <span className="ml-auto text-xs text-slate-400">{opcao.total}</span>
            </label>
          ))}
        </div>
      </div>
      {!grupoFilho && (
        <div>
          <h3 className="mb-3 text-sm font-bold text-brand">Grupo Filho</h3>
          <div className="space-y-2">
            {opcoesFilhos.map((filho) => (
              <label key={filho} className="flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={filhos.includes(filho)}
                  onChange={() => alternar(filho, filhos, setFilhos)}
                  className="h-4 w-4 accent-[var(--brand-accent)]"
                />
                {filho}
              </label>
            ))}
          </div>
        </div>
      )}
    </div>
  )

  // grupo inexistente (ex.: /categoria/:grupoPal de um parâmetro literal):
  // mensagem amigável com link para o início — nunca conteúdo em branco
  if (paramLiteral || (catPronta && !existeGrupo)) {
    return (
      <div className="mx-auto max-w-[1480px] px-4 py-16 lg:px-8">
        <div className="surface mx-auto max-w-xl p-10 text-center">
          <Search className="mx-auto h-12 w-12 text-slate-300" aria-hidden="true" />
          <h1 className="mt-4 text-2xl font-bold text-brand">Categoria não encontrada</h1>
          <p className="mt-2 text-sm text-slate-500">
            A categoria <strong>{grupoPai}</strong> não existe ou saiu do catálogo. Veja todas as
            categorias disponíveis na página inicial.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link to="/" className="btn-accent rounded-lg px-5 py-2.5 text-sm font-bold">
              Ir para o início
            </Link>
            <Link
              to="/categoria/todos"
              className="rounded-lg border px-5 py-2.5 text-sm font-bold text-brand hover:bg-slate-50"
            >
              Ver todas as categorias
            </Link>
          </div>
        </div>
      </div>
    )
  }
  return (
    <div className="mx-auto max-w-[1480px] px-4 py-8 lg:px-8">
      <nav className="mb-6 flex flex-wrap items-center gap-2 text-xs text-slate-500">
        <Link to="/" className="hover:text-accent">
          Início
        </Link>
        <ChevronRight className="h-3 w-3" />
        <span>{grupoNome}</span>
        {filhoNome && (
          <>
            <ChevronRight className="h-3 w-3" />
            <span>{filhoNome}</span>
          </>
        )}
      </nav>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-center gap-4">
          {grupoPaiImagemUrl && !grupoFilho && (
            <img
              src={grupoPaiImagemUrl}
              alt={`Imagem da categoria ${grupoNome}`}
              width={96}
              height={96}
              className="h-24 w-24 shrink-0 rounded-lg border border-slate-200 object-cover shadow-sm"
            />
          )}
          <div>
            <p className="text-xs font-bold uppercase tracking-[.18em] text-accent">
              Catálogo institucional
            </p>
            <h1 className="mt-1 text-3xl font-bold text-brand">{filhoNome ?? grupoNome}</h1>
            {/* contagem em <span> próprio: filhos estáveis do <p> (o tradutor
                automático do navegador reescreve nós de texto soltos e o React
                quebra ao atualizá-los) */}
            <p className="mt-2 text-sm text-slate-500">
              <span>{filtrados.length}</span>{' '}
              <span>{filtrados.length === 1 ? 'produto encontrado' : 'produtos encontrados'}</span>
            </p>
          </div>
        </div>
        <Link
          to="/solicitar-orcamento"
          className="btn-accent rounded-lg px-5 py-3 text-sm font-bold"
        >
          Solicitar orçamento
        </Link>
      </div>
      {!catPronta && (
        <div className="surface mb-5 p-5">
          {carregando && !carregandoPreso && !prontoAposTentativa ? (
            <CarregandoCompacto texto="Carregando catálogo…" />
          ) : (
            <ListaErro
              tentarNovamente={tentarNovamente}
              mensagem={
                erro ??
                (carregandoPreso && !prontoAposTentativa
                  ? 'O catálogo está demorando mais que o normal para carregar.'
                  : 'Erro desconhecido (sem mensagem do servidor).')
              }
            />
          )}
        </div>
      )}
      <div className="grid gap-7 lg:grid-cols-[240px_1fr]">
        <aside className="surface hidden h-fit p-5 lg:block">
          <div className="mb-5 flex items-center gap-2 border-b pb-4 font-bold text-brand">
            <SlidersHorizontal className="h-4 w-4" />
            Filtros
          </div>
          {painelFiltros}
        </aside>
        <div>
          <div className="surface mb-5 flex flex-col gap-3 p-3 sm:flex-row">
            <div className="relative min-w-0 flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={busca}
                onChange={(evento) => {
                  setBusca(evento.target.value)
                  if (evento.target.value) setParametros({ busca: evento.target.value })
                  else setParametros({})
                }}
                placeholder="Buscar nesta categoria"
                className="h-11 w-full rounded-lg border border-slate-200 pl-10 pr-3 text-sm"
              />
            </div>
            <button
              onClick={() => setFiltrosMobile(true)}
              className="flex h-11 items-center justify-center gap-2 rounded-lg border px-4 text-sm font-semibold lg:hidden"
            >
              <Filter className="h-4 w-4" />
              Filtros
            </button>
            <select
              value={ordem}
              onChange={(evento) => setOrdem(evento.target.value)}
              aria-label="Ordenar produtos"
              className="h-11 rounded-lg border border-slate-200 bg-white px-3 text-sm"
            >
              <option value="az">Nome A–Z</option>
              <option value="za">Nome Z–A</option>
              <option value="novos">Mais novos</option>
            </select>
          </div>
          {(busca || marcas.length > 0 || filhos.length > 0) && (
            <div className="mb-5 flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-500">Filtros ativos:</span>
              {busca && (
                <span className="rounded-full bg-slate-200 px-3 py-1 text-xs">Busca: {busca}</span>
              )}
              {marcas.map((item) => (
                <button
                  key={item}
                  onClick={() => alternar(item, marcas, setMarcas)}
                  className="flex items-center gap-1 rounded-full bg-slate-200 px-3 py-1 text-xs"
                >
                  {item}
                  <X className="h-3 w-3" />
                </button>
              ))}
              {filhos.map((item) => (
                <button
                  key={item}
                  onClick={() => alternar(item, filhos, setFilhos)}
                  className="flex items-center gap-1 rounded-full bg-slate-200 px-3 py-1 text-xs"
                >
                  {item}
                  <X className="h-3 w-3" />
                </button>
              ))}
              <button onClick={limpar} className="text-xs font-bold text-accent">
                Limpar tudo
              </button>
            </div>
          )}
          {exibidos.length ? (
            <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
              {exibidos.map((produto, indice) => (
                <ProductCard
                  key={produto.codigo}
                  produto={produto}
                  indice={indice}
                  oferta={produto.precoOferta !== undefined}
                />
              ))}
            </div>
          ) : (
            <div className="surface py-16 text-center">
              <Search className="mx-auto h-10 w-10 text-slate-300" />
              <h2 className="mt-4 text-lg font-bold text-brand">Nenhum produto encontrado</h2>
              <p className="mt-2 text-sm text-slate-500">
                Ajuste os filtros ou fale com nossa equipe para localizar o item.
              </p>
              <div className="mt-5 flex justify-center gap-3">
                <button
                  onClick={limpar}
                  className="rounded-lg border px-4 py-2 text-sm font-semibold"
                >
                  Limpar filtros
                </button>
                <a
                  href={linkWhatsapp(
                    banco.configuracoes.whatsapp,
                    'Olá! Não encontrei o produto que procuro no catálogo.',
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-accent flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold"
                >
                  <MessageCircle className="h-4 w-4" />
                  WhatsApp
                </a>
              </div>
            </div>
          )}
          {totalPaginas > 1 && (
            <div className="mt-8 flex justify-center gap-2">
              {Array.from({ length: totalPaginas }, (_, indice) => indice + 1).map((numero) => (
                <button
                  key={numero}
                  onClick={() => {
                    setPagina(numero)
                    window.scrollTo({ top: 0, behavior: 'smooth' })
                  }}
                  className={`h-10 w-10 rounded-lg text-sm font-bold ${pagina === numero ? 'brand-primary text-white' : 'border bg-white'}`}
                >
                  {numero}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      {filtrosMobile && (
        <div className="fixed inset-0 z-50 bg-slate-950/40 lg:hidden">
          <div className="absolute inset-y-0 right-0 w-[85%] max-w-sm overflow-y-auto bg-white p-5">
            <div className="mb-6 flex items-center justify-between">
              <h2 className="font-bold text-brand">Filtros do catálogo</h2>
              <button onClick={() => setFiltrosMobile(false)} aria-label="Fechar filtros">
                <X className="h-5 w-5" />
              </button>
            </div>
            {painelFiltros}
            <button
              onClick={() => setFiltrosMobile(false)}
              className="btn-accent mt-8 w-full rounded-lg py-3 font-bold"
            >
              Ver {filtrados.length} produtos
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
