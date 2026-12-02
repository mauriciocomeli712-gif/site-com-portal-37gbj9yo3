import { useMemo, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { ChevronDown, ChevronRight, Menu, Search, ShieldCheck, UserRound, X } from 'lucide-react'
import { SolarLogo } from '@/components/SolarLogo'
import { linkWhatsapp, useSolar } from '@/store/SolarStore'
import { slug } from '@/lib/format'

export function PublicLayout() {
  const { banco } = useSolar()
  const configuracoes = banco.configuracoes
  const [menuAberto, setMenuAberto] = useState(false)
  const [grupoAtivo, setGrupoAtivo] = useState('')
  const [busca, setBusca] = useState('')
  const navigate = useNavigate()
  const location = useLocation()

  const grupos = useMemo(
    () =>
      Array.from(
        new Set(banco.gruposFilhos.filter((item) => item.ativo).map((item) => item.grupoPai)),
      ).map((nome) => ({
        nome,
        // imagem do registro do Grupo Pai (nome === grupoPai); fallback: menor ordemExibicao
        imagemUrl: (
          banco.gruposFilhos.find((item) => item.nome === nome) ??
          banco.gruposFilhos
            .filter((item) => item.grupoPai === nome)
            .sort((a, b) => a.ordemExibicao - b.ordemExibicao)[0]
        )?.imagemUrl,
        filhos: banco.gruposFilhos
          .filter((item) => item.ativo && item.grupoPai === nome)
          .sort((a, b) => a.ordemExibicao - b.ordemExibicao),
      })),
    [banco.gruposFilhos],
  )

  const pesquisar = (evento: React.FormEvent) => {
    evento.preventDefault()
    if (!busca.trim()) return
    navigate(`/categoria/todos?busca=${encodeURIComponent(busca.trim())}`)
    setMenuAberto(false)
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="no-print sticky top-0 z-40 bg-white shadow-sm">
        <div className="brand-accent px-4 py-2 text-center text-xs font-semibold text-white sm:text-sm">
          {configuracoes.avisoTopo}
        </div>
        <div className="border-b border-slate-200">
          <div className="mx-auto flex max-w-[1480px] items-center gap-3 px-4 py-3 lg:gap-7 lg:px-8">
            <Link to="/" aria-label="Página inicial" className="shrink-0">
              <SolarLogo className="h-12 sm:h-16" src={configuracoes.logo} />
            </Link>
            <form onSubmit={pesquisar} className="relative hidden min-w-0 flex-1 md:block">
              <label htmlFor="busca-cabecalho" className="sr-only">
                Buscar por código ou descrição
              </label>
              <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
              <input
                id="busca-cabecalho"
                value={busca}
                onChange={(evento) => setBusca(evento.target.value)}
                placeholder="Busque por código, produto ou marca"
                className="h-12 w-full rounded-lg border-2 border-slate-200 bg-slate-50 pl-12 pr-28 text-sm transition focus:border-[var(--brand-accent)] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                className="btn-accent absolute right-1.5 top-1.5 h-9 rounded-md px-5 text-sm font-semibold"
              >
                Buscar
              </button>
            </form>
            <div className="ml-auto flex items-center gap-2">
              <Link
                to="/login"
                className="flex h-11 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <UserRound className="h-5 w-5" />
                <span className="hidden xl:inline">Área restrita</span>
              </Link>
              <a
                href={linkWhatsapp(
                  configuracoes.whatsapp,
                  'Olá! Gostaria de falar com um vendedor da Solar Atacado.',
                )}
                target="_blank"
                rel="noreferrer"
                className="btn-accent flex h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold"
              >
                <span className="text-lg">✆</span>
                <span className="hidden sm:inline">WhatsApp</span>
              </a>
            </div>
          </div>
        </div>
        <nav className="brand-primary text-white" aria-label="Categorias principais">
          <div className="mx-auto flex max-w-[1480px] items-center px-4 lg:px-8">
            <button
              type="button"
              onClick={() => setMenuAberto((valor) => !valor)}
              aria-expanded={menuAberto}
              className="flex h-12 min-w-[220px] items-center gap-3 border-r border-white/15 pr-6 text-sm font-bold"
            >
              <Menu className="h-5 w-5" /> Departamentos <ChevronDown className="ml-auto h-4 w-4" />
            </button>
            <div className="hidden min-w-0 items-center overflow-x-auto lg:flex">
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
            <Link
              to="/solicitar-orcamento"
              className="ml-auto hidden whitespace-nowrap text-sm font-semibold text-white/90 hover:text-white sm:block"
            >
              Solicitar atendimento
            </Link>
          </div>
        </nav>
        {menuAberto && (
          <>
            <button
              aria-label="Fechar menu"
              className="fixed inset-0 top-[120px] z-40 bg-slate-950/40 lg:top-[148px]"
              onClick={() => setMenuAberto(false)}
            />
            <div className="fixed bottom-0 left-0 top-0 z-50 w-full max-w-sm overflow-y-auto bg-white shadow-2xl sm:top-auto sm:bottom-auto sm:left-[max(1rem,calc((100vw-1480px)/2+2rem))] sm:w-[680px] sm:max-w-none sm:rounded-b-lg">
              <div className="flex items-center justify-between border-b p-4 sm:hidden">
                <SolarLogo className="h-12" src={configuracoes.logo} />
                <button onClick={() => setMenuAberto(false)} aria-label="Fechar">
                  <X className="h-6 w-6" />
                </button>
              </div>
              <div className="grid sm:grid-cols-[250px_1fr]">
                <div className="border-r bg-slate-50 p-3">
                  <p className="px-3 py-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                    Departamentos
                  </p>
                  {grupos.map((grupo, indice) => (
                    <Link
                      key={grupo.nome}
                      to={`/categoria/${slug(grupo.nome)}`}
                      onMouseEnter={() => setGrupoAtivo(grupo.nome)}
                      // o clique abre a categoria do PRÓPRIO grupo: alternar aqui fazia
                      // o mouseenter já ativo ser desligado e o painel cair no 1º grupo
                      onClick={() => {
                        setGrupoAtivo(grupo.nome)
                        setMenuAberto(false)
                      }}
                      className={`flex w-full items-center rounded-md px-3 py-3 text-left text-sm font-semibold ${grupoAtivo === grupo.nome || (!grupoAtivo && indice === 0) ? 'bg-white text-brand shadow-sm' : 'text-slate-600 hover:bg-white'}`}
                    >
                      {grupo.imagemUrl ? (
                        <img
                          src={grupo.imagemUrl}
                          alt=""
                          width={48}
                          height={48}
                          className="mr-3 h-12 w-12 shrink-0 rounded-md object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className="brand-accent mr-3 grid h-12 w-12 shrink-0 place-items-center rounded-md text-lg font-bold text-white"
                        >
                          {grupo.nome.slice(0, 1)}
                        </span>
                      )}
                      {grupo.nome}
                      <ChevronRight className="ml-auto h-4 w-4" />
                    </Link>
                  ))}
                </div>
                <div className="p-5">
                  {grupos
                    .filter(
                      (grupo, indice) => grupo.nome === grupoAtivo || (!grupoAtivo && indice === 0),
                    )
                    .map((grupo) => (
                      <div key={grupo.nome}>
                        <Link
                          onClick={() => setMenuAberto(false)}
                          to={`/categoria/${slug(grupo.nome)}`}
                          className="text-lg font-bold text-brand hover:underline"
                        >
                          Ver tudo em {grupo.nome}
                        </Link>
                        <div className="mt-4 grid gap-2">
                          {grupo.filhos.map((filho) => (
                            <Link
                              key={filho.id}
                              onClick={() => setMenuAberto(false)}
                              to={`/categoria/${slug(grupo.nome)}/${slug(filho.nome)}`}
                              className="rounded-md border border-slate-200 px-4 py-3 text-sm font-medium hover:border-[var(--brand-accent)] hover:text-accent"
                            >
                              {filho.nome}
                            </Link>
                          ))}
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          </>
        )}
      </header>
      {location.pathname !== '/login' && (
        <form onSubmit={pesquisar} className="no-print relative mx-4 mt-4 md:hidden">
          <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
          <input
            value={busca}
            onChange={(evento) => setBusca(evento.target.value)}
            aria-label="Buscar catálogo"
            placeholder="Código ou descrição"
            className="h-12 w-full rounded-lg border bg-white pl-10 pr-20"
          />
          <button className="btn-accent absolute right-1 top-1 h-10 rounded-md px-3 text-sm font-semibold">
            Buscar
          </button>
        </form>
      )}
      <main className="page-enter min-h-[55vh]">
        <Outlet />
      </main>
      {location.pathname !== '/login' && (
        <footer className="no-print brand-primary mt-16 text-slate-200">
          <div className="mx-auto grid max-w-[1480px] gap-10 px-4 py-12 md:grid-cols-[1.3fr_1fr_1fr] lg:px-8">
            <div>
              <SolarLogo className="h-20" src={configuracoes.logo} claro />
              <p className="mt-4 max-w-md text-sm leading-6 text-slate-300">
                {configuracoes.textoRodape}
              </p>
              <div className="mt-5 flex gap-2 text-xs font-semibold">
                <span className="rounded-full border border-white/20 px-3 py-1.5">
                  Compra B2B segura
                </span>
                <span className="rounded-full border border-white/20 px-3 py-1.5">
                  Atendimento especializado
                </span>
              </div>
            </div>
            <div>
              <h2 className="font-bold text-white">Institucional</h2>
              <p className="mt-4 text-sm leading-6">
                {configuracoes.razaoSocial}
                <br />
                CNPJ {configuracoes.cnpj}
                <br />
                {configuracoes.endereco}, {configuracoes.numero}
                <br />
                {configuracoes.bairro} · {configuracoes.cidade}/{configuracoes.uf}
                <br />
                CEP {configuracoes.cep}
              </p>
            </div>
            <div>
              <h2 className="font-bold text-white">Fale com a Solar</h2>
              <p className="mt-4 text-sm leading-7">
                {configuracoes.telefones}
                <br />
                {configuracoes.emailGestor}
              </p>
              <a
                href={linkWhatsapp(configuracoes.whatsapp, 'Olá, Solar!')}
                target="_blank"
                rel="noreferrer"
                className="btn-accent mt-4 inline-flex rounded-lg px-4 py-2 text-sm font-semibold"
              >
                Chamar no WhatsApp
              </a>
            </div>
          </div>
          <div className="border-t border-white/10 px-4 py-4 text-center text-xs text-slate-400">
            {/* linhas em <span> próprios: nós de texto soltos adjacentes a
                renderização condicional quebram quando o tradutor automático
                do navegador reescreve o texto por fora do React */}
            <span>
              © {new Date().getFullYear()} {configuracoes.nomeFantasia}. Todos os direitos
              reservados.
            </span>{' '}
            <span className="mx-2">·</span> <ShieldCheck className="inline h-4 w-4" />{' '}
            <span>Portal com persistência local protegida por perfil.</span>
          </div>
        </footer>
      )}
    </div>
  )
}
