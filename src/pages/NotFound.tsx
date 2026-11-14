import { Link } from 'react-router-dom'
import { SearchX } from 'lucide-react'

export default function NotFound() {
  return (
    <div className="grid min-h-[70vh] place-items-center px-4">
      <div className="text-center">
        <SearchX className="mx-auto h-16 w-16 text-slate-300" />
        <p className="mt-5 text-sm font-bold uppercase tracking-widest text-accent">Erro 404</p>
        <h1 className="mt-2 text-3xl font-bold text-brand">Página não encontrada</h1>
        <p className="mt-3 text-slate-500">O endereço acessado não existe ou foi movido.</p>
        <Link to="/" className="btn-accent mt-7 inline-flex rounded-lg px-5 py-3 font-bold">
          Ir para a página inicial
        </Link>
      </div>
    </div>
  )
}
