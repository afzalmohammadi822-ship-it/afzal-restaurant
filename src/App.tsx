import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { AuthProvider, useAuth } from './hooks/useAuth'
import { isSupabaseConfigured } from './lib/supabase'
import { NAV_ITEMS } from './navigation'
import Layout from './components/Layout'
import Dashboard from './pages/Dashboard'
import Login from './pages/Login'
import ComingSoon from './pages/ComingSoon'
import SetupRequired from './pages/SetupRequired'
import ProductsPage from './pages/products/ProductsPage'
import CategoriesPage from './pages/categories/CategoriesPage'
import SuppliersPage from './pages/suppliers/SuppliersPage'
import MovementsPage from './pages/movements/MovementsPage'
import AlertsPage from './pages/alerts/AlertsPage'
import ReportsPage from './pages/reports/ReportsPage'
import { ToastProvider } from './components/Toast'
import { SettingsProvider } from './hooks/useSettings'
import SettingsPage from './pages/settings/SettingsPage'
import InventoriesPage from './pages/inventories/InventoriesPage'
import InventoryDetail from './pages/inventories/InventoryDetail'
import ResetPassword from './pages/ResetPassword'

const RESET_PATH = '/nouveau-mot-de-passe'

/** Après un clic sur le lien de réinitialisation, on force la page « nouveau mot de passe ». */
function RecoveryGuard({ children }: { children: React.ReactNode }) {
  const { recovery } = useAuth()
  const { pathname } = useLocation()
  return recovery && pathname !== RESET_PATH ? <Navigate to={RESET_PATH} replace /> : children
}

function ProtectedLayout() {
  const { session, loading } = useAuth()
  if (loading) {
    return <div className="flex h-full items-center justify-center text-brand-700"><Loader2 className="animate-spin" /></div>
  }
  return session ? <Layout /> : <Navigate to="/connexion" replace />
}

export default function App() {
  if (!isSupabaseConfigured) return <SetupRequired />
  return (
    <AuthProvider>
      <ToastProvider>
      <SettingsProvider>
      <BrowserRouter>
        <RecoveryGuard>
        <Routes>
          <Route path="/connexion" element={<Login />} />
          <Route path={RESET_PATH} element={<ResetPassword />} />
          <Route element={<ProtectedLayout />}>
            <Route index element={<Dashboard />} />
            <Route path="/produits" element={<ProductsPage />} />
            <Route path="/categories" element={<CategoriesPage />} />
            <Route path="/fournisseurs" element={<SuppliersPage />} />
            <Route path="/alertes" element={<AlertsPage />} />
            <Route path="/rapports" element={<ReportsPage />} />
            <Route path="/parametres" element={<SettingsPage />} />
            <Route path="/inventaires" element={<InventoriesPage />} />
            <Route path="/inventaires/:id" element={<InventoryDetail />} />
            <Route path="/entrees" element={<MovementsPage key="entree" type="entree" />} />
            <Route path="/sorties" element={<MovementsPage key="sortie" type="sortie" />} />
            {NAV_ITEMS.filter((i) => !i.ready).map((item) => (
              <Route key={item.path} path={item.path} element={<ComingSoon item={item} />} />
            ))}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
        </RecoveryGuard>
      </BrowserRouter>
      </SettingsProvider>
      </ToastProvider>
    </AuthProvider>
  )
}
