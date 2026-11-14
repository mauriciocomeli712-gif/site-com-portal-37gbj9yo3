import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useSolar } from '@/store/SolarStore'
import type { Perfil } from '@/types'

export function ProtectedRoute({ perfil }: { perfil: Perfil }) {
  const { sessao } = useSolar()
  const location = useLocation()
  if (!sessao || sessao.expiraEm <= Date.now())
    return (
      <Navigate
        to="/login"
        replace
        state={{
          mensagem: 'Acesso restrito — faça login para continuar.',
          destino: location.pathname + location.search,
        }}
      />
    )
  if (sessao.perfil !== perfil)
    return <Navigate to={sessao.perfil === 'admin' ? '/admin' : '/vendedor'} replace />
  return <Outlet />
}
