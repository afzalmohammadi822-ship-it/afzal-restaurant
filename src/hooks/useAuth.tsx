import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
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
}

const AuthContext = createContext<AuthState | null>(null)

const translateError = (message: string) => {
  if (/invalid login credentials/i.test(message)) return 'Email ou mot de passe incorrect.'
  if (/email not confirmed/i.test(message)) return 'Adresse email non confirmée. Vérifiez votre boîte de réception.'
  if (/rate limit/i.test(message)) return 'Trop de tentatives. Réessayez dans quelques minutes.'
  return message
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!supabase) { setLoading(false); return }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!supabase || !session) { setProfile(null); return }
    supabase.from('profiles').select('id, full_name, role').eq('id', session.user.id).maybeSingle()
      .then(({ data }) => setProfile(data as Profile | null))
  }, [session])

  const value: AuthState = {
    session, profile, loading,
    async signIn(email, password) {
      if (!supabase) return 'Supabase non configuré.'
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      return error ? translateError(error.message) : null
    },
    async signOut() { await supabase?.auth.signOut() },
    async resetPassword(email) {
      if (!supabase) return 'Supabase non configuré.'
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin })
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
