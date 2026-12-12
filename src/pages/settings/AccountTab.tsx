import { useState, type FormEvent } from 'react'
import { KeyRound, Loader2, Save } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { useToast } from '../../components/Toast'
import { updateMember } from '../../services/settings'
import { translateDbError } from '../../lib/errors'
import { ErrorBox, ROLE_HELP, ROLE_LABELS, Section } from './shared'

export default function AccountTab() {
  const { session, profile, refreshProfile, updatePassword } = useAuth()
  const notify = useToast()
  const [name, setName] = useState(profile?.full_name ?? '')
  const [nameError, setNameError] = useState<string | null>(null)
  const [savingName, setSavingName] = useState(false)
  const [pw, setPw] = useState({ next: '', confirm: '' })
  const [pwError, setPwError] = useState<string | null>(null)
  const [savingPw, setSavingPw] = useState(false)

  async function saveName(e: FormEvent) {
    e.preventDefault()
    if (!session) return
    if (!name.trim()) return setNameError('Le nom est obligatoire.')
    setSavingName(true); setNameError(null)
    try { await updateMember(session.user.id, { full_name: name.trim() }); await refreshProfile(); notify('Nom enregistré.') }
    catch (err) { setNameError(translateDbError(err as Error)) }
    finally { setSavingName(false) }
  }

  async function savePassword(e: FormEvent) {
    e.preventDefault()
    if (pw.next.length < 8) return setPwError('Le mot de passe doit contenir au moins 8 caractères.')
    if (pw.next !== pw.confirm) return setPwError('Les deux mots de passe ne correspondent pas.')
    setSavingPw(true); setPwError(null)
    const err = await updatePassword(pw.next)
    setSavingPw(false)
    if (err) return setPwError(err)
    setPw({ next: '', confirm: '' })
    notify('Mot de passe modifié.')
  }

  const role = profile?.role
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <form onSubmit={saveName}>
        <Section title="Mon profil" footer={
          <button type="submit" className="btn-primary" disabled={savingName}>{savingName ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Enregistrer</button>
        }>
          <div className="space-y-4">
            <div>
              <label className="label" htmlFor="me-name">Nom affiché</label>
              <input id="me-name" className="input" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <span className="label">Email de connexion</span>
              <div className="input bg-slate-50 text-slate-600">{session?.user.email}</div>
            </div>
            {role && (
              <div className="rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-900">
                <span className="font-semibold">{ROLE_LABELS[role]}</span> — {ROLE_HELP[role]}
              </div>
            )}
            <ErrorBox message={nameError} />
          </div>
        </Section>
      </form>
      <form onSubmit={savePassword}>
        <Section title="Changer mon mot de passe" footer={
          <button type="submit" className="btn-primary" disabled={savingPw}>{savingPw ? <Loader2 size={16} className="animate-spin" /> : <KeyRound size={16} />} Modifier le mot de passe</button>
        }>
          <div className="space-y-4">
            <input type="text" name="username" autoComplete="username" value={session?.user.email ?? ''} readOnly hidden />
            <div>
              <label className="label" htmlFor="me-pw1">Nouveau mot de passe</label>
              <input id="me-pw1" className="input" type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
              <p className="mt-1 text-xs text-slate-500">Au moins 8 caractères. Utilisez un mot de passe différent de vos autres comptes.</p>
            </div>
            <div>
              <label className="label" htmlFor="me-pw2">Confirmer</label>
              <input id="me-pw2" className="input" type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />
            </div>
            <ErrorBox message={pwError} />
          </div>
        </Section>
      </form>
    </div>
  )
}
