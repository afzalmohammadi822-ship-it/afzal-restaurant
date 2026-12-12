import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { Profile } from '../types/database'

interface AuthState {
  session: Session | null
  profile: Profile | null
  loading: boolean
  signIn: (email: string, password: string) => Promise<string | null>
  signOut: () => Promise<void>
  resetPassword: (email: string) => Promise<string | null>
  updatePassword: (password: string) => Promise<string | null>
  refreshProfile: () => Promise<void>
  /** true après un clic sur le lien « mot de passe oublié » reçu par email */
  recovery: boolean
  endRecovery: () => void
}

const AuthContext = createContext<AuthState | null>(null)

const translateError = (message: string) => {
  if (/invalid login credentials/i.test(message)) return 'Email ou mot de passe incorrect.'
  if (/email not confirmed/i.test(message)) return 'Adresse email non confirmée. Vérifiez votre boîte de réception.'
  if (/rate limit/i.test(message)) return 'Trop de tentatives. Réessayez dans quelques minutes.'
  if (/should be different/i.test(message)) return 'Le nouveau mot de passe doit être différent de l\'ancien.'
  if (/at least|weak|password should/i.test(message)) return 'Mot de passe trop faible : utilisez au moins 8 caractères.'
  if (/session.*missing|not authenticated|expired/i.test(message)) return 'Lien expiré. Demandez un nouvel email de réinitialisation.'
  return message
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [recovery, setRecovery] = useState(false)

  useEffect(() => {
    if (!supabase) { setLoading(false); return }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
      setSession(s)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  const userId = session?.user.id
  const refreshProfile = useCallback(async () => {
    if (!supabase || !userId) { setProfile(null); return }
    let { data, error } = await supabase.from('profiles').select('id, full_name, email, role').eq('id', userId).maybeSingle()
    if (error) ({ data } = await supabase.from('profiles').select('id, full_name, role').eq('id', userId).maybeSingle()) // migration 0006 absente
    setProfile(data as Profile | null)
  }, [userId])
  useEffect(() => { refreshProfile() }, [refreshProfile])

  const value: AuthState = {
    session, profile, loading, recovery, refreshProfile,
    endRecovery: () => setRecovery(false),
    async signIn(email, password) {
      if (!supabase) return 'Supabase non configuré.'
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      return error ? translateError(error.message) : null
    },
    async signOut() { await supabase?.auth.signOut() },
    async resetPassword(email) {
      if (!supabase) return 'Supabase non configuré.'
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/nouveau-mot-de-passe` })
      return error ? translateError(error.message) : null
    },
    async updatePassword(password) {
      if (!supabase) return 'Supabase non configuré.'
      const { error } = await supabase.auth.updateUser({ password })
      return error ? translateError(error.message) : null
    },
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth doit être utilisé dans AuthProvider')
  return ctx
}
