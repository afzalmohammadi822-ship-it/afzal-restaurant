import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChefHat, KeyRound, Loader2 } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'

/** Page atteinte depuis le lien « mot de passe oublié » reçu par email. */
export default function ResetPassword() {
  const { session, loading, updatePassword, endRecovery } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (password.length < 8) return setError('Le mot de passe doit contenir au moins 8 caractères.')
    if (password !== confirm) return setError('Les deux mots de passe ne correspondent pas.')
    setBusy(true); setError(null)
    const err = await updatePassword(password)
    setBusy(false)
    if (err) return setError(err)
    endRecovery()
    navigate('/', { replace: true })
  }

  return (
    <div className="flex min-h-full items-center justify-center bg-slate-50 p-4">
      <div className="card w-full max-w-md p-6 sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-800 text-white"><ChefHat size={22} /></div>
          <div className="text-lg font-bold text-brand-800">AFZAL RESTAURANT</div>
        </div>
        {loading ? (
          <div className="flex justify-center py-8 text-brand-700"><Loader2 className="animate-spin" /></div>
        ) : !session ? (
          <div className="space-y-4">
            <h1 className="text-xl font-semibold text-slate-900">Lien invalide ou expiré</h1>
            <p className="text-sm text-slate-600">Retournez à la page de connexion et cliquez à nouveau sur « Mot de passe oublié ? » pour recevoir un nouveau lien.</p>
            <Link to="/connexion" className="btn-primary w-full">Retour à la connexion</Link>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <h1 className="text-xl font-semibold text-slate-900">Nouveau mot de passe</h1>
              <p className="mt-1 text-sm text-slate-500">Compte : {session.user.email}</p>
            </div>
            <div>
              <label className="label" htmlFor="rp-1">Nouveau mot de passe</label>
              <input id="rp-1" className="input" type="password" autoComplete="new-password" minLength={8} required
                value={password} onChange={(e) => setPassword(e.target.value)} />
              <p className="mt-1 text-xs text-slate-500">Au moins 8 caractères.</p>
            </div>
            <div>
              <label className="label" htmlFor="rp-2">Confirmer le mot de passe</label>
              <input id="rp-2" className="input" type="password" autoComplete="new-password" minLength={8} required
                value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </div>
            {error && <div className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
            <button type="submit" className="btn-primary w-full" disabled={busy}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : <KeyRound size={16} />} Enregistrer le mot de passe
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
