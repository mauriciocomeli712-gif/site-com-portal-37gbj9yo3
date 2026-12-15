import { useEffect, useMemo, useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  Archive,
  BadgePercent,
  BellRing,
  BookOpenCheck,
  Boxes,
  BriefcaseBusiness,
  Building2,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  ClipboardList,
  FileClock,
  FilePlus2,
  Gauge,
  LogOut,
  Menu,
  PackageSearch,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShoppingCart,
  Tags,
  Users,
  WalletCards,
  X,
} from 'lucide-react'
import { SolarLogo } from '@/components/SolarLogo'
import { useSolar } from '@/store/SolarStore'
import { useColecoes } from '@/store/use-colecoes'
import { VERSAO } from '@/lib/versao'
import type { ColecaoSecundaria } from '@/lib/pb-data'

/** Coleções que o painel (admin/vendedor) consulta, em uma única chamada sob demanda. */
const SECUNDARIAS_DO_PAINEL: ColecaoSecundaria[] = [
  'clientes',
  'condicoes',
  'documentos',
  'notificacoes',
  'avisos',
  'leads',
  'politicas',
]
// vendedores/tabelas já chegam na fase 1 do boot (login/consultas de preço)

const vendedorLinks = [
  ['/vendedor', 'Visão geral', Gauge],
  ['/vendedor/precos', 'Consultar preços', PackageSearch],
  ['/vendedor/orcamentos/novo', 'Novo orçamento', FilePlus2],
  ['/vendedor/bonificacoes/nova', 'Nova bonificação', BadgePercent],
  ['/vendedor/clientes', 'Clientes', Building2],
  ['/vendedor/documentos', 'Meus documentos', FileClock],
] as const

const adminLinks = [
  ['/admin', 'Visão gerencial', Gauge],
  ['/admin/produtos', 'Produtos', Boxes],
  ['/admin/clientes', 'Clientes', Building2],
  ['/admin/vendedores', 'Vendedores', Users],
  ['/admin/grupos', 'Grupos', Tags],
  ['/admin/politicas', 'Políticas', CircleDollarSign],
  ['/admin/tabelas', 'Tabelas de preço', WalletCards],
  ['/admin/condicoes', 'Condições', BookOpenCheck],
  ['/admin/documentos', 'Documentos', ClipboardList],
  ['/admin/notificacoes', 'Notificações', BellRing],
  ['/admin/configuracoes', 'Configurações', Settings],
  ['/admin/backup', 'Backup', Archive],
] as const

const formatarRestante = (milissegundos: number) => {
  if (milissegundos <= 0) return 'expirada'
  const horas = Math.floor(milissegundos / 3600000)
  const minutos = Math.floor((milissegundos % 3600000) / 60000)
  return `${String(horas).padStart(2, '0')}:${String(minutos).padStart(2, '0')}`
}

export function AppShell() {
  const { sessao, logout, banco } = useSolar()
  const navigate = useNavigate()
  const [aberto, setAberto] = useState(false)
  const [recolhido, setRecolhido] = useState(false)
  const [agora, setAgora] = useState(Date.now())
  // painel aberto: todas as coleções que as telas de admin/vendedor consultam
  // chegam SOB DEMANDA (uma chamada só; cada rota usa o que precisa)
  useColecoes(SECUNDARIAS_DO_PAINEL)
  const links = sessao?.perfil === 'admin' ? adminLinks : vendedorLinks

  useEffect(() => {
    const intervalo = window.setInterval(() => setAgora(Date.now()), 30000)
    return () => window.clearInterval(intervalo)
  }, [])

  const sair = () => {
    logout()
    navigate('/login', { replace: true })
  }

  const navegacao = useMemo(
    () => (
      <>
        <div
          className={`flex h-20 items-center border-b border-white/10 ${recolhido ? 'justify-center px-2' : 'px-5'}`}
        >
          <SolarLogo className={recolhido ? 'h-11' : 'h-14'} src={banco.configuracoes.logo} claro />
        </div>
        <nav
          className="scrollbar-thin flex-1 space-y-1 overflow-y-auto p-3"
          aria-label="Navegação principal"
        >
          <p
            className={`px-3 pb-2 pt-2 text-[10px] font-bold uppercase tracking-[.17em] text-slate-400 ${recolhido ? 'sr-only' : ''}`}
          >
            {sessao?.perfil === 'admin' ? 'Gestão' : 'Área comercial'}
          </p>
          {links.map(([caminho, rotulo, Icone]) => (
            <NavLink
              end={caminho === '/admin' || caminho === '/vendedor'}
              key={caminho}
              to={caminho}
              onClick={() => setAberto(false)}
              title={recolhido ? rotulo : undefined}
              className={({ isActive }) =>
                `flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-semibold transition ${isActive ? 'bg-white text-[#0F2A47] shadow-sm' : 'text-slate-300 hover:bg-white/10 hover:text-white'} ${recolhido ? 'justify-center' : ''}`
              }
            >
              <Icone className="h-5 w-5 shrink-0" />
              {!recolhido && <span>{rotulo}</span>}
            </NavLink>
          ))}
        </nav>
        {/* marcador de versão do build: confirma em qual bundle o navegador está */}
        <div
          className={`pb-1 text-[10px] text-slate-400 ${recolhido ? 'hidden' : 'px-3'}`}
          title={`Build ${VERSAO}`}
        >
          v{VERSAO}
        </div>
        <div className="border-t border-white/10 p-3">
          <button
            onClick={sair}
            title="Sair"
            className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-sm font-semibold text-slate-300 hover:bg-red-500/15 hover:text-white ${recolhido ? 'justify-center' : ''}`}
          >
            <LogOut className="h-5 w-5" />
            {!recolhido && 'Encerrar sessão'}
          </button>
        </div>
      </>
    ),
    [links, recolhido, sessao?.perfil],
  )

  return (
    <div className="min-h-screen bg-slate-50">
      <aside
        className={`brand-primary fixed inset-y-0 left-0 z-50 hidden flex-col text-white shadow-xl transition-[width] lg:flex ${recolhido ? 'w-[76px]' : 'w-[260px]'}`}
      >
        {navegacao}
        <button
          onClick={() => setRecolhido(!recolhido)}
          className="absolute -right-3 top-24 grid h-7 w-7 place-items-center rounded-full border bg-white text-slate-600 shadow"
          aria-label={recolhido ? 'Expandir menu' : 'Recolher menu'}
        >
          {recolhido ? (
            <PanelLeftOpen className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </button>
      </aside>
      {aberto && (
        <div className="fixed inset-0 z-50 bg-slate-950/45 lg:hidden">
          <aside className="brand-primary flex h-full w-[82%] max-w-[300px] flex-col text-white shadow-2xl">
            {navegacao}
          </aside>
          <button
            onClick={() => setAberto(false)}
            className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full bg-white text-slate-700"
            aria-label="Fechar menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      )}
      <div className={`transition-[margin] ${recolhido ? 'lg:ml-[76px]' : 'lg:ml-[260px]'}`}>
        <header className="no-print sticky top-0 z-30 flex h-16 items-center gap-3 border-b bg-white/95 px-4 shadow-sm backdrop-blur sm:px-6">
          <button
            onClick={() => setAberto(true)}
            className="grid h-10 w-10 place-items-center rounded-lg border lg:hidden"
            aria-label="Abrir menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-brand">
              {banco.configuracoes.nomeFantasia}
            </p>
            <p className="text-[11px] text-slate-400">Operação comercial local</p>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="max-w-48 truncate text-sm font-semibold text-slate-700">
                {sessao?.nome}
              </p>
              <p className="text-[11px] text-slate-400">
                Sessão: {formatarRestante((sessao?.expiraEm ?? 0) - agora)}
              </p>
            </div>
            <span className="rounded-full bg-blue-50 px-3 py-1.5 text-xs font-bold uppercase text-blue-700">
              {sessao?.perfil}
            </span>
            <button
              onClick={sair}
              className="hidden h-9 items-center gap-2 rounded-lg border px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50 sm:flex"
            >
              <LogOut className="h-4 w-4" />
              Sair
            </button>
          </div>
        </header>
        <main
          className={`page-enter min-h-[calc(100vh-64px)] p-4 sm:p-6 ${sessao?.perfil === 'vendedor' ? 'pb-24 lg:pb-6' : ''}`}
        >
          <Outlet />
        </main>
      </div>
      {sessao?.perfil === 'vendedor' && (
        <nav
          className="no-print fixed inset-x-0 bottom-0 z-40 grid grid-cols-3 border-t bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(15,42,71,.08)] sm:grid-cols-6 lg:hidden"
          aria-label="Atalhos do vendedor"
        >
          {vendedorLinks.map(([caminho, rotulo, Icone]) => (
            <NavLink
              end={caminho === '/vendedor'}
              key={caminho}
              to={caminho}
              className={({ isActive }) =>
                `flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-[9px] font-semibold ${isActive ? 'text-accent' : 'text-slate-500'}`
              }
            >
              <Icone className="h-5 w-5" />
              <span className="max-w-full truncate">{rotulo.replace('Novo ', '')}</span>
            </NavLink>
          ))}
        </nav>
      )}
    </div>
  )
}
