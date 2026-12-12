import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/** Build de démonstration (`npm run build:demo`) : base embarquée dans le navigateur. */
export const isDemo = import.meta.env.VITE_DEMO === '1'

const url = isDemo ? 'https://demo.afzal.local' : import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = isDemo ? 'demo' : import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const isSupabaseConfigured = Boolean(url && anonKey)

function createDemoClient(): SupabaseClient {
  // Session de démonstration gardée en mémoire (aucun stockage navigateur requis)
  const memory = new Map<string, string>()
  const storage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => { memory.set(k, v) }, removeItem: (k: string) => { memory.delete(k) } }
  const client = createClient(url!, anonKey!, {
    auth: { persistSession: true, autoRefreshToken: false, detectSessionInUrl: false, storage, storageKey: 'afzal-demo' },
    // Condition littérale : le build normal élimine totalement le code de démonstration
    global: { fetch: import.meta.env.VITE_DEMO === '1' ? async (input, init) => (await import('../demo/server')).demoFetch(input, init) : undefined },
  })
  // Pas de serveur temps réel en démonstration : abonnements sans effet
  const channel = { on: () => channel, subscribe: () => channel, unsubscribe: async () => 'ok' }
  ;(client as unknown as { channel: () => typeof channel }).channel = () => channel
  ;(client as unknown as { removeChannel: () => Promise<string> }).removeChannel = async () => 'ok'
  return client
}

/** Client Supabase unique pour toute l'application (null si non configuré). */
export const supabase: SupabaseClient | null = isDemo
  ? createDemoClient()
  : isSupabaseConfigured
    ? createClient(url!, anonKey!, { auth: { persistSession: true, autoRefreshToken: true } })
    : null

export function db(): SupabaseClient {
  if (!supabase) throw new Error('Supabase n\'est pas configuré.')
  return supabase
}
