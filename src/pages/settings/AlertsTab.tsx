import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Loader2, Save } from 'lucide-react'
import { useSettings } from '../../hooks/useSettings'
import { usePermissions } from '../../hooks/usePermissions'
import { useToast } from '../../components/Toast'
import { saveSettings } from '../../services/settings'
import { translateDbError } from '../../lib/errors'
import { parseDecimal, toInputValue } from '../../lib/number'
import { formatNumber } from '../../lib/format'
import { ErrorBox, ReadOnlyNotice, Section } from './shared'

const FIELDS = [
  { key: 'alert_horizon_days', label: 'Prévenir quand il reste moins de… (jours de stock)', min: 0, max: 60, integer: true,
    help: 'Un produit passe en « bientôt en rupture » si, au rythme de consommation actuel, son stock tient moins longtemps. 0 = désactivé.' },
  { key: 'consumption_window_days', label: 'Période de calcul de la consommation (jours)', min: 7, max: 365, integer: true,
    help: 'Nombre de jours passés utilisés pour calculer la consommation moyenne quotidienne.' },
  { key: 'reorder_target_factor', label: 'Quantité à commander : viser … fois le seuil', min: 1, max: 10, integer: false,
    help: 'La quantité suggérée remonte le stock à ce multiple du seuil d\'alerte (ex. 2 = deux fois le seuil).' },
] as const

type Key = typeof FIELDS[number]['key']

export default function AlertsTab() {
  const { settings, reload } = useSettings()
  const { isAdmin } = usePermissions()
  const notify = useToast()
  const [f, setF] = useState<Record<Key, string>>(() =>
    Object.fromEntries(FIELDS.map(({ key }) => [key, toInputValue(settings[key])])) as Record<Key, string>)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const values: Partial<Record<Key, number>> = {}
    for (const field of FIELDS) {
      const n = parseDecimal(f[field.key])
      if (!f[field.key].trim() || !Number.isFinite(n) || n < field.min || n > field.max || (field.integer && !Number.isInteger(n))) {
        return setError(`« ${field.label} » : valeur ${field.integer ? 'entière ' : ''}entre ${field.min} et ${field.max} attendue.`)
      }
      values[field.key] = n
    }
    setBusy(true); setError(null)
    try {
      await saveSettings(values)
      notify('Réglages des alertes enregistrés.')
      await reload()
    } catch (err) { setError(translateDbError(err as Error)) }
    finally { setBusy(false) }
  }

  const num = (v: string, d: number) => { const n = parseDecimal(v); return v.trim() && Number.isFinite(n) ? n : d }
  const horizon = num(f.alert_horizon_days, settings.alert_horizon_days)
  const factor = num(f.reorder_target_factor, settings.reorder_target_factor)
  return (
    <form onSubmit={submit}>
      <Section title="Réglages des alertes"
        description={<>Les produits sous leur seuil sont toujours signalés. Ces réglages affinent les prévisions de la page <Link className="text-brand-700 underline" to="/alertes">Alertes</Link>.</>}
        footer={isAdmin && (
          <button type="submit" className="btn-primary" disabled={busy}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Enregistrer
          </button>
        )}>
        <div className="space-y-4">
          {!isAdmin && <ReadOnlyNotice />}
          <div className="grid gap-4 md:grid-cols-3">
            {FIELDS.map((field) => (
              <div key={field.key}>
                <label className="label" htmlFor={`a-${field.key}`}>{field.label}</label>
                <input id={`a-${field.key}`} className="input" inputMode={field.integer ? 'numeric' : 'decimal'}
                  value={f[field.key]} disabled={!isAdmin || busy}
                  onChange={(e) => setF({ ...f, [field.key]: e.target.value })} />
                <p className="mt-1 text-xs text-slate-500">{field.help}</p>
              </div>
            ))}
          </div>
          <div className="rounded-xl bg-brand-50 px-4 py-3 text-sm text-brand-900">
            Exemple : farine au seuil de 5 kg, 9 kg en stock, consommée 4 kg par jour (≈ {formatNumber(9 / 4, 1)} jours de stock) :{' '}
            {horizon >= 9 / 4 ? 'signalée « bientôt en rupture »' : 'pas encore signalée'} ;
            quantité suggérée : {formatNumber(Math.max(0, 5 * factor - 9, Math.ceil(4 * horizon * factor) - 9), 1)} kg.
          </div>
          <ErrorBox message={error} />
        </div>
      </Section>
    </form>
  )
}
