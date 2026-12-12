import { useMemo, useState, type FormEvent } from 'react'
import { Loader2, Save } from 'lucide-react'
import { useSettings } from '../../hooks/useSettings'
import { usePermissions } from '../../hooks/usePermissions'
import { useToast } from '../../components/Toast'
import { saveSettings } from '../../services/settings'
import { translateDbError } from '../../lib/errors'
import { formatMoney } from '../../lib/format'
import { parseDecimal, toInputValue } from '../../lib/number'
import { ErrorBox, ReadOnlyNotice, Section } from './shared'

const CURRENCIES = [
  ['MAD', 'Dirham marocain'], ['EUR', 'Euro'], ['USD', 'Dollar américain'], ['GBP', 'Livre sterling'], ['CHF', 'Franc suisse'],
  ['CAD', 'Dollar canadien'], ['DZD', 'Dinar algérien'], ['TND', 'Dinar tunisien'], ['XOF', 'Franc CFA (UEMOA)'],
  ['XAF', 'Franc CFA (CEMAC)'], ['AED', 'Dirham des Émirats'], ['SAR', 'Riyal saoudien'], ['QAR', 'Riyal qatari'],
] as const

const FALLBACK_ZONES = ['Africa/Casablanca', 'Africa/Algiers', 'Africa/Tunis', 'Africa/Dakar', 'Africa/Abidjan', 'Europe/Paris',
  'Europe/Brussels', 'Europe/Zurich', 'Europe/London', 'America/Montreal', 'Asia/Dubai', 'Asia/Riyadh', 'UTC']

function timeZones(current: string) {
  const all = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : FALLBACK_ZONES
  return all.includes(current) ? all : [current, ...all]
}

export default function GeneralTab() {
  const { settings, reload } = useSettings()
  const { isAdmin } = usePermissions()
  const notify = useToast()
  const [f, setF] = useState({
    restaurant_name: settings.restaurant_name,
    currency: settings.currency,
    timezone: settings.timezone,
    default_low_stock_threshold: toInputValue(settings.default_low_stock_threshold),
  })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const zones = useMemo(() => timeZones(settings.timezone), [settings.timezone])
  const knownCurrency = CURRENCIES.some(([c]) => c === f.currency)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const threshold = parseDecimal(f.default_low_stock_threshold)
    if (!f.restaurant_name.trim()) return setError('Le nom de l\'établissement est obligatoire.')
    if (!/^[A-Za-z]{3}$/.test(f.currency.trim())) return setError('La devise doit être un code à 3 lettres (ex. MAD).')
    if (!f.default_low_stock_threshold.trim() || !Number.isFinite(threshold) || threshold < 0) return setError('Le seuil d\'alerte par défaut doit être un nombre positif.')
    setBusy(true); setError(null)
    try {
      await saveSettings({
        restaurant_name: f.restaurant_name.trim(), currency: f.currency.trim().toUpperCase(),
        timezone: f.timezone, default_low_stock_threshold: threshold,
      })
      notify('Paramètres de l\'établissement enregistrés.')
      await reload()
    } catch (err) {
      setError(translateDbError(err as Error))
    } finally { setBusy(false) }
  }

  const disabled = !isAdmin || busy
  return (
    <form onSubmit={submit}>
      <Section title="Établissement" description="Ces informations apparaissent sur les rapports imprimés, les listes de commande et dans tous les montants."
        footer={isAdmin && (
          <button type="submit" className="btn-primary" disabled={busy}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Enregistrer
          </button>
        )}>
        <div className="space-y-4">
          {!isAdmin && <ReadOnlyNotice />}
          <div className="grid gap-4 md:grid-cols-2">
            <div className="md:col-span-2">
              <label className="label" htmlFor="s-name">Nom de l'établissement</label>
              <input id="s-name" className="input" maxLength={80} value={f.restaurant_name} disabled={disabled}
                onChange={(e) => setF({ ...f, restaurant_name: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="s-cur">Devise</label>
              <select id="s-cur" className="input" value={knownCurrency ? f.currency : '__autre'} disabled={disabled}
                onChange={(e) => setF({ ...f, currency: e.target.value === '__autre' ? '' : e.target.value })}>
                {CURRENCIES.map(([code, label]) => <option key={code} value={code}>{code} – {label}</option>)}
                <option value="__autre">Autre code…</option>
              </select>
              {!knownCurrency && (
                <input className="input mt-2" placeholder="Code ISO à 3 lettres" maxLength={3} value={f.currency} disabled={disabled}
                  onChange={(e) => setF({ ...f, currency: e.target.value.toUpperCase() })} aria-label="Code devise" />
              )}
              <p className="mt-1 text-xs text-slate-500">
                Exemple : {/^[A-Z]{3}$/.test(f.currency) ? formatMoney(1250.5, f.currency) : '—'}. Les montants déjà saisis ne sont pas convertis.
              </p>
            </div>
            <div>
              <label className="label" htmlFor="s-tz">Fuseau horaire</label>
              <select id="s-tz" className="input" value={f.timezone} disabled={disabled}
                onChange={(e) => setF({ ...f, timezone: e.target.value })}>
                {zones.map((z) => <option key={z} value={z}>{z}</option>)}
              </select>
              <p className="mt-1 text-xs text-slate-500">Sert à découper les rapports par jour.</p>
            </div>
            <div>
              <label className="label" htmlFor="s-thr">Seuil d'alerte proposé pour un nouveau produit</label>
              <input id="s-thr" className="input" inputMode="decimal" value={f.default_low_stock_threshold} disabled={disabled}
                onChange={(e) => setF({ ...f, default_low_stock_threshold: e.target.value })} />
              <p className="mt-1 text-xs text-slate-500">Prérempli à la création ; modifiable produit par produit.</p>
            </div>
          </div>
          <ErrorBox message={error} />
        </div>
      </Section>
    </form>
  )
}
