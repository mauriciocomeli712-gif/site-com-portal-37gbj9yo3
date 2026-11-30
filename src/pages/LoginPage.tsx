import { useEffect, useState } from 'react'
import { Eye, EyeOff, KeyRound, LockKeyhole, ShieldCheck, UserRound } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { SolarLogo } from '@/components/SolarLogo'
import { useSolar } from '@/store/SolarStore'

export default function LoginPage() {
  const { login, sessao, banco } = useSolar()
  const [usuario, setUsuario] = useState('')
  const [senha, setSenha] = useState('')
  const [mostrar, setMostrar] = useState(false)
  const [lembrar, setLembrar] = useState(false)
  const [erro, setErro] = useState('')
  const navigate = useNavigate()
  const location = useLocation()
  const estado = location.state as { mensagem?: string; destino?: string } | null

  useEffect(() => {
    if (sessao) navigate(sessao.perfil === 'admin' ? '/admin' : '/vendedor', { replace: true })
  }, [sessao, navigate])

  const entrar = async (evento: React.FormEvent) => {
    evento.preventDefault()
    const resultado = await login(usuario, senha, lembrar)
    if (!resultado.ok) return setErro(resultado.mensagem)
    const padrao = resultado.sessao?.perfil === 'admin' ? '/admin' : '/vendedor'
    navigate(estado?.destino ?? padrao, { replace: true })
  }
  const preencher = (tipo: 'admin' | 'vendedor') => {
    setUsuario(tipo === 'admin' ? 'admin' : 'mariana')
    setSenha(tipo === 'admin' ? 'Solar@2025' : 'Vendas@2025')
    setErro('')
  }
  return (
    <div className="grid min-h-screen bg-white lg:grid-cols-[1fr_1fr]">
      <section className="brand-primary relative hidden overflow-hidden p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div
          className="absolute inset-0 opacity-15"
          style={{
            backgroundImage:
              'url(https://img.usecurling.com/p/1200/1200?q=building%20materials&color=blue)',
            backgroundSize: 'cover',
          }}
        />
        <div className="relative">
          {/* mesma fonte das demais áreas escuras: logo enviada (ou fallback SVG) */}
          <SolarLogo className="h-24 w-auto" src={banco.configuracoes.logo} claro />
        </div>
        <div className="relative max-w-xl">
          <span className="inline-flex rounded-full border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold uppercase tracking-[.15em]">
            Portal comercial B2B
          </span>
          <h1 className="mt-6 text-5xl font-black leading-tight">
            Gestão comercial sólida, da consulta ao pedido.
          </h1>
          <p className="mt-5 text-lg leading-8 text-slate-300">
            Acesse preços, clientes, documentos e comissões em uma operação integrada.
          </p>
        </div>
        <div className="relative flex items-center gap-3 text-sm text-slate-300">
          <ShieldCheck className="h-5 w-5 text-orange-400" />
          Sessão protegida com expiração automática em 8 horas.
        </div>
      </section>
      <main className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <Link to="/" className="mb-8 block lg:hidden">
            <SolarLogo className="h-20" src={banco.configuracoes.logo} />
          </Link>
          <div>
            <p className="text-sm font-bold uppercase tracking-[.15em] text-accent">
              Acesso restrito
            </p>
            <h2 className="mt-2 text-3xl font-bold text-brand">Bem-vindo ao Portal Solar</h2>
            <p className="mt-2 text-sm text-slate-500">
              Entre com suas credenciais de administrador ou vendedor.
            </p>
          </div>
          {estado?.mensagem && (
            <div className="mt-5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              {estado.mensagem}
            </div>
          )}
          {erro && (
            <div
              role="alert"
              className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {erro}
            </div>
          )}
          <form onSubmit={entrar} className="mt-7 space-y-5">
            <label className="block text-sm font-semibold">
              Usuário
              <div className="relative mt-2">
                <UserRound className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input
                  value={usuario}
                  onChange={(e) => setUsuario(e.target.value)}
                  autoComplete="username"
                  required
                  className="h-12 w-full rounded-lg border pl-11 pr-3 font-normal"
                  placeholder="Digite seu usuário"
                />
              </div>
            </label>
            <label className="block text-sm font-semibold">
              Senha
              <div className="relative mt-2">
                <LockKeyhole className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  type={mostrar ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  className="h-12 w-full rounded-lg border pl-11 pr-11 font-normal"
                  placeholder="Digite sua senha"
                />
                <button
                  type="button"
                  onClick={() => setMostrar(!mostrar)}
                  aria-label={mostrar ? 'Ocultar senha' : 'Mostrar senha'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                >
                  {mostrar ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <input
                type="checkbox"
                checked={lembrar}
                onChange={(e) => setLembrar(e.target.checked)}
                className="h-4 w-4 accent-[var(--brand-accent)]"
              />
              Manter sessão neste dispositivo
            </label>
            <button className="btn-accent flex h-12 w-full items-center justify-center gap-2 rounded-lg font-bold">
              <KeyRound className="h-5 w-5" />
              Entrar no portal
            </button>
          </form>
          <section className="mt-7 rounded-lg border border-blue-200 bg-blue-50 p-4">
            <h3 className="flex items-center gap-2 font-bold text-brand">
              <ShieldCheck className="h-4 w-4" />
              Credenciais de demonstração
            </h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <button
                onClick={() => preencher('admin')}
                className="rounded-lg border border-blue-200 bg-white p-3 text-left hover:border-blue-400"
              >
                <span className="text-xs font-bold text-blue-700">ADMINISTRADOR</span>
                <span className="mt-1 block font-mono text-xs">admin</span>
                <span className="font-mono text-xs">Solar@2025</span>
              </button>
              <button
                onClick={() => preencher('vendedor')}
                className="rounded-lg border border-blue-200 bg-white p-3 text-left hover:border-blue-400"
              >
                <span className="text-xs font-bold text-blue-700">VENDEDOR</span>
                <span className="mt-1 block font-mono text-xs">mariana</span>
                <span className="font-mono text-xs">Vendas@2025</span>
              </button>
            </div>
            <p className="mt-3 text-xs text-blue-700">
              Clique em um perfil para preencher os campos automaticamente.
            </p>
          </section>
          <Link
            to="/"
            className="mt-6 block text-center text-sm font-semibold text-slate-500 hover:text-accent"
          >
            ← Voltar ao catálogo público
          </Link>
        </div>
      </main>
    </div>
  )
}
