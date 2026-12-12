import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { ChefHat, Lock, Mail, Loader2 } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { isDemo } from '../lib/supabase'

export default function Login() {
  const { session, signIn, resetPassword } = useAuth()
  const [email, setEmail] = useState(isDemo ? 'demo@afzal-restaurant.ma' : '')
  const [password, setPassword] = useState(isDemo ? 'demonstration' : '')
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (session) return <Navigate to="/" replace />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError(null); setInfo(null)
    const err = await signIn(email.trim(), password)
    if (err) setError(err)
    setBusy(false)
  }

  async function onReset() {
    if (!email) { setError('Saisissez votre email pour réinitialiser le mot de passe.'); return }
    setBusy(true); setError(null)
    const err = await resetPassword(email.trim())
    if (err) { setError(err) } else { setInfo('Un email de réinitialisation vous a été envoyé.') }
    setBusy(false)
  }

  return (
    <div className="grid min-h-full lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-brand-800 p-12 text-white lg:flex">
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-brand-700/60" />
        <div className="absolute -bottom-32 -left-16 h-80 w-80 rounded-full bg-brand-900/70" />
        <div className="relative flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-brand-800"><ChefHat size={26} /></div>
          <div>
            <div className="text-xl font-bold tracking-wide">AFZAL</div>
            <div className="text-xs uppercase tracking-[0.25em] text-brand-200">Restaurant</div>
          </div>
        </div>
        <div className="relative">
          <h1 className="text-4xl font-bold leading-tight">Gestion des stocks,<br />simple et maîtrisée.</h1>
          <p className="mt-4 max-w-md text-brand-100">
            Suivez vos produits, vos entrées et sorties, et recevez des alertes avant la rupture.
          </p>
        </div>
        <div className="relative text-xs text-brand-200">© {new Date().getFullYear()} AFZAL RESTAURANT</div>
      </div>

      <div className="flex items-center justify-center p-6">
        <form onSubmit={onSubmit} className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-800 text-white"><ChefHat size={22} /></div>
            <div className="text-lg font-bold text-brand-800">AFZAL RESTAURANT</div>
          </div>
          <h2 className="text-2xl font-bold text-slate-900">Connexion</h2>
          <p className="mt-1 text-sm text-slate-500">Accédez à votre espace de gestion.</p>

          <label className="mt-8 block text-sm font-medium text-slate-700">Adresse email</label>
          <div className="relative mt-1.5">
            <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input className="input pl-9" type="email" autoComplete="email" required value={email}
              onChange={(e) => setEmail(e.target.value)} placeholder="vous@exemple.com" />
          </div>

          <label className="mt-4 block text-sm font-medium text-slate-700">Mot de passe</label>
          <div className="relative mt-1.5">
            <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input className="input pl-9" type="password" autoComplete="current-password" required minLength={6}
              value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
          </div>

          {error && <div className="mt-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
          {info && <div className="mt-4 rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-800">{info}</div>}

          <button type="submit" className="btn-primary mt-6 w-full" disabled={busy}>
            {busy && <Loader2 size={16} className="animate-spin" />} Se connecter
          </button>
          <button type="button" onClick={onReset} className="mt-3 w-full text-center text-sm text-brand-700 hover:underline">
            Mot de passe oublié ?
          </button>
          {isDemo && <p className="mt-4 rounded-xl bg-amber-50 px-3 py-2 text-center text-sm text-amber-900">Démonstration : cliquez simplement sur « Se connecter ». Autres comptes d'exemple : chef@, gerant@ ou compta@afzal-restaurant.ma.</p>}
          <p className="mt-8 text-center text-xs text-slate-400">
            Les comptes sont créés par l'administrateur dans Supabase.
          </p>
        </form>
      </div>
    </div>
  )
}
