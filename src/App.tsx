import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { PublicLayout } from '@/components/PublicLayout'
import { ProtectedRoute } from '@/components/ProtectedRoute'
import { AppShell } from '@/components/AppShell'
import { SolarProvider } from '@/store/SolarStore'
import PublicHome from '@/pages/PublicHome'
import CategoryPage from '@/pages/CategoryPage'
import ProductPage from '@/pages/ProductPage'
import LeadPage from '@/pages/LeadPage'
import LoginPage from '@/pages/LoginPage'
import NotFound from '@/pages/NotFound'
import SellerDashboard from '@/pages/seller/SellerDashboard'
import PriceLookupPage from '@/pages/seller/PriceLookupPage'
import DocumentFormPage from '@/pages/seller/DocumentFormPage'
import SellerDocumentsPage from '@/pages/seller/SellerDocumentsPage'
import SellerClientsPage from '@/pages/seller/SellerClientsPage'
import DocumentDetailPage from '@/pages/DocumentDetailPage'
import AdminDashboard from '@/pages/admin/AdminDashboard'
import AdminProductsPage from '@/pages/admin/AdminProductsPage'
import AdminClientsPage from '@/pages/admin/AdminClientsPage'
import AdminSellersPage from '@/pages/admin/AdminSellersPage'
import AdminGroupsPage from '@/pages/admin/AdminGroupsPage'
import AdminPoliciesPage from '@/pages/admin/AdminPoliciesPage'
import AdminPriceTablesPage from '@/pages/admin/AdminPriceTablesPage'
import AdminConditionsPage from '@/pages/admin/AdminConditionsPage'
import AdminDocumentsPage from '@/pages/admin/AdminDocumentsPage'
import AdminNotificationsPage from '@/pages/admin/AdminNotificationsPage'
import AdminSettingsPage from '@/pages/admin/AdminSettingsPage'
import AdminBackupPage from '@/pages/admin/AdminBackupPage'
import AdminUsersPage from '@/pages/admin/AdminUsersPage'
import AdminLeadsPage from '@/pages/admin/AdminLeadsPage'

export default function App() {
  return (
    <ErrorBoundary>
      <SolarProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<PublicLayout />}>
              <Route index element={<PublicHome />} />
              <Route path="categoria/:grupoPai" element={<CategoryPage />} />
              <Route path="categoria/:grupoPai/:grupoFilho" element={<CategoryPage />} />
              <Route path="produto/:codigo" element={<ProductPage />} />
              <Route path="solicitar-orcamento" element={<LeadPage />} />
            </Route>
            <Route path="login" element={<LoginPage />} />
            <Route element={<ProtectedRoute perfil="vendedor" />}>
              <Route element={<AppShell />}>
                <Route path="vendedor" element={<SellerDashboard />} />
                <Route path="vendedor/precos" element={<PriceLookupPage />} />
                <Route path="vendedor/orcamentos/novo" element={<DocumentFormPage />} />
                <Route
                  path="vendedor/orcamentos/:documentoId/editar"
                  element={<DocumentFormPage />}
                />
                {/* pedidos do vendedor em edição (reenvio após devolução) */}
                <Route path="vendedor/pedidos/:documentoId/editar" element={<DocumentFormPage />} />
                <Route
                  path="vendedor/bonificacoes/nova"
                  element={<DocumentFormPage tipo="bonificacao" />}
                />
                <Route path="vendedor/clientes" element={<SellerClientsPage />} />
                <Route path="vendedor/documentos" element={<SellerDocumentsPage />} />
                <Route path="vendedor/documentos/:documentoId" element={<DocumentDetailPage />} />
              </Route>
            </Route>
            <Route element={<ProtectedRoute perfil="admin" />}>
              <Route element={<AppShell />}>
                <Route path="admin" element={<AdminDashboard />} />
                <Route path="admin/produtos" element={<AdminProductsPage />} />
                <Route path="admin/clientes" element={<AdminClientsPage />} />
                <Route path="admin/vendedores" element={<AdminSellersPage />} />
                <Route path="admin/grupos" element={<AdminGroupsPage />} />
                <Route path="admin/politicas" element={<AdminPoliciesPage />} />
                <Route path="admin/tabelas" element={<AdminPriceTablesPage />} />
                <Route path="admin/condicoes" element={<AdminConditionsPage />} />
                <Route path="admin/documentos" element={<AdminDocumentsPage />} />
                <Route
                  path="admin/documentos/:documentoId"
                  element={<DocumentDetailPage admin />}
                />
                <Route
                  path="admin/documentos/:documentoId/editar"
                  element={<DocumentFormPage admin />}
                />
                {/* pedido aguardando aprovação: gestor edita antes de aprovar */}
                <Route
                  path="admin/pedidos/:documentoId/editar"
                  element={<DocumentFormPage admin />}
                />
                {/* orçamento aguardando aprovação: gestor edita antes de aprovar */}
                <Route
                  path="admin/orcamentos/:documentoId/editar"
                  element={<DocumentFormPage admin />}
                />
                <Route path="admin/notificacoes" element={<AdminNotificationsPage />} />
                <Route path="admin/configuracoes" element={<AdminSettingsPage />} />
                <Route path="admin/backup" element={<AdminBackupPage />} />
                <Route path="admin/usuarios" element={<AdminUsersPage />} />
                <Route path="admin/leads" element={<AdminLeadsPage />} />
              </Route>
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </SolarProvider>
    </ErrorBoundary>
  )
}
