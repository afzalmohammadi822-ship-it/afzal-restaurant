import { useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { LogOut, Menu, X, ChefHat } from 'lucide-react'
import { NAV_ITEMS } from '../navigation'
import { useAuth } from '../hooks/useAuth'
import { useAlertCount } from '../hooks/useAlertCount'

const ROLE_LABELS = { admin: 'Administrateur', gestionnaire: 'Gestionnaire', lecteur: 'Lecteur' } as const

function Brand() {
  return (
    <div className="flex items-center gap-3 px-5 py-5">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-brand-800">
        <ChefHat size={22} />
      </div>
      <div className="leading-tight">
        <div className="text-base font-bold tracking-wide text-white">AFZAL</div>
        <div className="text-[11px] font-medium uppercase tracking-[0.2em] text-brand-200">Restaurant</div>
      </div>
    </div>
  )
}

export default function Layout() {
  const [open, setOpen] = useState(false)
  const { session, profile, signOut } = useAuth()
  const location = useLocation()
  const alertCount = useAlertCount()
  const current = NAV_ITEMS.find((i) => i.path === location.pathname)
    ?? NAV_ITEMS.find((i) => i.path !== '/' && location.pathname.startsWith(`${i.path}/`))
  const name = profile?.full_name || session?.user.email || ''

  const sidebar = (
    <div className="flex h-full flex-col bg-brand-800">
      <Brand />
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
        {NAV_ITEMS.map(({ path, label, icon: Icon, ready }) => (
          <NavLink
            key={path}
            to={path}
            end={path === '/'}
            onClick={() => setOpen(false)}
            className={({ isActive }) =>
              `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                isActive ? 'bg-white text-brand-800 shadow-sm' : 'text-brand-100 hover:bg-brand-700 hover:text-white'
              }`}
          >
            <Icon size={18} className="shrink-0" />
            <span className="flex-1">{label}</span>
            {path === '/alertes' && !!alertCount && (
              <span className="min-w-6 rounded-full bg-red-600 px-1.5 py-0.5 text-center text-[11px] font-bold text-white" aria-label={`${alertCount} alertes`}>
                {alertCount}
              </span>
            )}
            {!ready && (
              <span className="rounded-full bg-brand-900/60 px-1.5 py-0.5 text-[10px] font-semibold text-brand-200 group-[.bg-white]:bg-brand-100 group-[.bg-white]:text-brand-700">
                bientôt
              </span>
            )}
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-brand-700 p-4">
        <div className="mb-3 flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">
            {name.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold text-white">{name}</div>
            <div className="text-xs text-brand-200">{profile ? ROLE_LABELS[profile.role] : '—'}</div>
          </div>
        </div>
        <button onClick={signOut}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-brand-600 px-3 py-2 text-sm font-medium text-brand-100 transition hover:bg-brand-700 hover:text-white">
          <LogOut size={16} /> Déconnexion
        </button>
      </div>
    </div>
  )

  return (
    <div className="flex h-full">
      {/* Barre latérale fixe (ordinateur) */}
      <aside className="hidden w-64 shrink-0 lg:block">{sidebar}</aside>

      {/* Tiroir (tablette / smartphone) */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 shadow-xl">{sidebar}</aside>
          <button onClick={() => setOpen(false)} aria-label="Fermer le menu"
            className="absolute left-[19rem] top-4 rounded-full bg-white p-2 text-slate-700 shadow">
            <X size={20} />
          </button>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-6">
          <button className="btn-ghost -ml-2 lg:hidden" onClick={() => setOpen(true)} aria-label="Ouvrir le menu">
            <Menu size={22} />
          </button>
          <h1 className="truncate text-lg font-semibold text-slate-900">{current?.label ?? 'AFZAL RESTAURANT'}</h1>
          <div className="ml-auto hidden text-sm text-slate-500 sm:block">
            {new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())}
          </div>
        </header>
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
