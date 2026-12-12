import { useState } from 'react'
import { FlaskConical, RotateCcw } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import type { UserRole } from '../types/database'

const ROLES: [UserRole, string][] = [['admin', 'Administrateur'], ['gestionnaire', 'Gestionnaire'], ['lecteur', 'Lecteur']]

/** Bandeau affiché uniquement dans la démonstration. */
export default function DemoBanner() {
  const { profile, session, refreshProfile } = useAuth()
  const [busy, setBusy] = useState(false)
  const isDemoUser = session?.user.email === 'demo@afzal-restaurant.ma'

  async function change(role: UserRole) {
    setBusy(true)
    try { await (await import('./server')).setDemoRole(role); await refreshProfile() } finally { setBusy(false) }
  }

  return (
    <div className="no-print flex flex-wrap items-center gap-x-3 gap-y-1.5 bg-amber-100 px-4 py-2 text-sm text-amber-950">
      <FlaskConical size={16} className="shrink-0" />
      <span className="min-w-0 flex-1"><strong>Démonstration</strong> · données d'exemple, rien n'est envoyé ni conservé : tout repart à zéro à la réouverture.</span>
      {session && isDemoUser && profile && (
        <label className="flex items-center gap-2">
          Votre rôle
          <select className="rounded-lg border border-amber-300 bg-white px-2 py-1 text-sm" value={profile.role} disabled={busy}
            onChange={(e) => change(e.target.value as UserRole)}>
            {ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
      )}
      <button type="button" className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-medium hover:bg-amber-200" onClick={() => window.location.reload()}>
        <RotateCcw size={14} /> Recommencer
      </button>
    </div>
  )
}
