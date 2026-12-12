import { useCallback, useEffect, useState } from 'react'
import { Loader2, Pencil, RefreshCw, UserPlus } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { usePermissions } from '../../hooks/usePermissions'
import { useToast } from '../../components/Toast'
import Modal from '../../components/Modal'
import { listTeam, updateMember } from '../../services/settings'
import { translateDbError } from '../../lib/errors'
import { formatDateTime } from '../../lib/format'
import type { TeamMember, UserRole } from '../../types/database'
import { ErrorBox, ROLE_HELP, ROLE_LABELS, Section } from './shared'

const ROLES: UserRole[] = ['admin', 'gestionnaire', 'lecteur']
const ROLE_STYLE: Record<UserRole, string> = {
  admin: 'bg-brand-800 text-white', gestionnaire: 'bg-brand-100 text-brand-800', lecteur: 'bg-slate-100 text-slate-700',
}

export default function UsersTab() {
  const { session, refreshProfile } = useAuth()
  const { isAdmin } = usePermissions()
  const notify = useToast()
  const [team, setTeam] = useState<TeamMember[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<TeamMember | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true); setError(null)
    try { setTeam(await listTeam()) } catch (e) { setError(translateDbError(e as Error)) } finally { setLoading(false) }
  }, [])
  useEffect(() => { load() }, [load])

  const adminCount = team.filter((m) => m.role === 'admin').length
  const me = session?.user.id

  async function changeRole(m: TeamMember, role: UserRole) {
    if (role === m.role) return
    if (m.id === me && role !== 'admin' && !window.confirm('Vous allez perdre vos droits d\'administrateur. Continuer ?')) return
    setBusyId(m.id)
    try {
      await updateMember(m.id, { role })
      notify(`${m.full_name || m.email} est maintenant ${ROLE_LABELS[role].toLowerCase()}.`)
      if (m.id === me) await refreshProfile()
      await load()
    } catch (e) { notify(translateDbError(e as Error), 'error') }
    finally { setBusyId(null) }
  }

  return (
    <div className="space-y-5">
      <Section title="Utilisateurs et rôles"
        description="Chaque personne a son propre compte. Le rôle détermine ce qu'elle peut faire."
        footer={<button type="button" className="btn-ghost" onClick={load} disabled={loading}><RefreshCw size={16} className={loading ? 'animate-spin' : ''} /> Actualiser</button>}>
        <div className="space-y-4">
          <ErrorBox message={error} />
          {loading && !team.length ? (
            <div className="flex justify-center py-6 text-brand-700"><Loader2 className="animate-spin" /></div>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {team.map((m) => {
                const lastAdmin = m.role === 'admin' && adminCount <= 1
                return (
                  <li key={m.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-800">
                      {(m.full_name || m.email || '?').charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium text-slate-900">
                        {m.full_name || '—'} {m.id === me && <span className="text-xs font-normal text-slate-500">(vous)</span>}
                      </div>
                      <div className="truncate text-xs text-slate-500">{m.email ?? 'email non disponible'} · depuis le {formatDateTime(m.created_at)}</div>
                    </div>
                    {isAdmin ? (
                      <div className="flex basis-full items-center gap-1 pl-12 sm:basis-auto sm:pl-0">
                        <select className="input flex-1 py-1.5 text-sm sm:w-auto sm:flex-none" value={m.role} disabled={busyId === m.id}
                          onChange={(e) => changeRole(m, e.target.value as UserRole)} aria-label={`Rôle de ${m.full_name || m.email}`}
                          title={lastAdmin ? 'Dernier administrateur : nommez d\'abord un autre administrateur.' : undefined}>
                          {ROLES.map((r) => <option key={r} value={r} disabled={lastAdmin && r !== 'admin'}>{ROLE_LABELS[r]}</option>)}
                        </select>
                        <button type="button" className="btn-ghost p-2" onClick={() => setEditing(m)} aria-label={`Renommer ${m.full_name || m.email}`}><Pencil size={16} /></button>
                      </div>
                    ) : (
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${ROLE_STYLE[m.role]}`}>{ROLE_LABELS[m.role]}</span>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
          <dl className="grid gap-2 text-sm sm:grid-cols-3">
            {ROLES.map((r) => (
              <div key={r} className="rounded-xl bg-slate-50 px-3 py-2">
                <dt className="font-semibold text-slate-800">{ROLE_LABELS[r]}</dt>
                <dd className="text-slate-600">{ROLE_HELP[r]}</dd>
              </div>
            ))}
          </dl>
        </div>
      </Section>

      <Section title="Ajouter un utilisateur" description="Par sécurité, les comptes sont créés dans Supabase, jamais depuis une page publique.">
        <ol className="list-decimal space-y-1.5 pl-5 text-sm text-slate-700">
          <li>Ouvrez votre projet sur <span className="font-medium">supabase.com</span> → <span className="font-medium">Authentication</span> → <span className="font-medium">Users</span>.</li>
          <li>Cliquez sur <span className="font-medium">Add user</span> → <span className="font-medium">Send invitation</span> (la personne choisit son mot de passe) ou <span className="font-medium">Create new user</span>.</li>
          <li>Le compte apparaît ici avec le rôle <span className="font-medium">Lecteur</span> (consultation seule).</li>
          <li>{isAdmin ? 'Choisissez ici son rôle définitif.' : 'Un administrateur lui attribue ensuite son rôle.'}</li>
        </ol>
        <p className="mt-3 flex items-start gap-2 text-xs text-slate-500"><UserPlus size={14} className="mt-0.5 shrink-0" />
          Pour retirer l'accès à quelqu'un, passez-le en Lecteur ou supprimez son compte dans Supabase (Authentication → Users). Son historique reste conservé.</p>
      </Section>

      {editing && <RenameDialog member={editing} onClose={() => setEditing(null)} onSaved={async () => {
        setEditing(null); notify('Nom modifié.'); if (editing.id === me) await refreshProfile(); load()
      }} />}
    </div>
  )
}

function RenameDialog({ member, onClose, onSaved }: { member: TeamMember; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(member.full_name ?? '')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  async function save() {
    if (!name.trim()) return setError('Le nom est obligatoire.')
    setBusy(true); setError(null)
    try { await updateMember(member.id, { full_name: name.trim() }); onSaved() }
    catch (e) { setError(translateDbError(e as Error)); setBusy(false) }
  }
  return (
    <Modal open title="Modifier le nom" onClose={onClose}
      footer={<>
        <button type="button" className="btn-secondary" onClick={onClose}>Annuler</button>
        <button type="button" className="btn-primary" onClick={save} disabled={busy}>{busy && <Loader2 size={16} className="animate-spin" />} Enregistrer</button>
      </>}>
      <div className="space-y-3">
        <p className="text-sm text-slate-500">{member.email}</p>
        <div>
          <label className="label" htmlFor="u-name">Nom affiché</label>
          <input id="u-name" className="input" value={name} maxLength={80} autoFocus onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') save() }} />
        </div>
        <ErrorBox message={error} />
      </div>
    </Modal>
  )
}
