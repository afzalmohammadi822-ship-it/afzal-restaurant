import { createContext, Fragment, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import { useAuth } from './useAuth'
import { DEFAULT_SETTINGS, getSettings, type AppSettings } from '../services/settings'
import { setCurrency } from '../lib/format'

interface SettingsState {
  settings: AppSettings
  reload: () => Promise<void>
}

const SettingsContext = createContext<SettingsState>({ settings: DEFAULT_SETTINGS, reload: async () => {} })

/**
 * Charge les paramètres de l'établissement (nom, devise, motifs…) une fois
 * connecté, et les met à disposition de toute l'application.
 */
export function SettingsProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const userId = session?.user.id
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)
  const [loadedFor, setLoadedFor] = useState<string | null>(null)

  const reload = useCallback(async () => {
    try {
      const s = await getSettings()
      setCurrency(s.currency)
      setSettings(s)
    } catch {
      // Base injoignable ou migration manquante : on garde les valeurs par défaut.
    }
  }, [])

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    reload().finally(() => { if (!cancelled) setLoadedFor(userId) })
    return () => { cancelled = true }
  }, [userId, reload])

  if (userId && loadedFor !== userId) {
    return <div className="flex h-full items-center justify-center text-brand-700"><Loader2 className="animate-spin" /></div>
  }

  return (
    <SettingsContext.Provider value={{ settings, reload }}>
      {/* Changer de devise re-dessine toute l'application avec le nouveau format. */}
      <Fragment key={settings.currency}>{children}</Fragment>
    </SettingsContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useSettings = () => useContext(SettingsContext)
