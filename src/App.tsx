import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { AuthProvider, useAuth } from './hooks/useAuth'
import { isSupabaseConfigured } from './lib/supabase'
import { NAV_ITEMS } from './navigation'
import Layout from './components/Layout'
import Dashboard from './pages/Dashboard'
import Login from './pages/Login'
import ComingSoon from './pages/ComingSoon'
import SetupRequired from './pages/SetupRequired'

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
      <BrowserRouter>
        <Routes>
          <Route path="/connexion" element={<Login />} />
          <Route element={<ProtectedLayout />}>
            <Route index element={<Dashboard />} />
            {NAV_ITEMS.filter((i) => i.path !== '/').map((item) => (
              <Route key={item.path} path={item.path} element={<ComingSoon item={item} />} />
            ))}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
