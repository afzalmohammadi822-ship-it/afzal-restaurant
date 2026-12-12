import { useState } from 'react'
import { ArrowDown, ArrowUp, Loader2, Plus, Save, Trash2 } from 'lucide-react'
import { useSettings } from '../../hooks/useSettings'
import { usePermissions } from '../../hooks/usePermissions'
import { useToast } from '../../components/Toast'
import { saveSettings } from '../../services/settings'
import { translateDbError } from '../../lib/errors'
import { ErrorBox, ReadOnlyNotice, Section } from './shared'

interface Row { name: string; loss: boolean }

export default function ReasonsTab() {
  const { settings, reload } = useSettings()
  const { isAdmin } = usePermissions()
  const notify = useToast()
  const [rows, setRows] = useState<Row[]>(() => settings.exit_reasons.map((name) => ({ name, loss: settings.loss_reasons.includes(name) })))
  // Motifs comptés comme pertes mais retirés de la liste : conservés pour que
  // les anciennes sorties restent classées en pertes dans les rapports.
  const [legacyLosses, setLegacyLosses] = useState(() => settings.loss_reasons.filter((r) => !settings.exit_reasons.includes(r)))
  const [draft, setDraft] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const ro = !isAdmin || busy

  const update = (i: number, patch: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  const move = (i: number, d: -1 | 1) => {
    const next = [...rows]; [next[i], next[i + d]] = [next[i + d], next[i]]; setRows(next)
  }
  function remove(i: number) {
    const r = rows[i]
    if (r.loss && r.name.trim()) setLegacyLosses([...legacyLosses, r.name.trim()])
    setRows(rows.filter((_, j) => j !== i))
  }
  function add() {
    const name = draft.trim()
    if (!name) return
    if (rows.some((r) => r.name.trim().toLowerCase() === name.toLowerCase())) return setError('Ce motif existe déjà.')
    setRows([...rows, { name, loss: false }]); setDraft(''); setError(null)
    setLegacyLosses(legacyLosses.filter((l) => l !== name))
  }

  async function save() {
    const names = rows.map((r) => r.name.trim()).filter(Boolean)
    if (!names.length) return setError('Gardez au moins un motif de sortie.')
    if (new Set(names.map((n) => n.toLowerCase())).size !== names.length) return setError('Deux motifs portent le même nom.')
    if (names.some((n) => n.length > 60)) return setError('Un motif ne peut pas dépasser 60 caractères.')
    const losses = [...rows.filter((r) => r.loss && r.name.trim()).map((r) => r.name.trim()), ...legacyLosses.filter((l) => !names.includes(l))]
    setBusy(true); setError(null)
    try {
      await saveSettings({ exit_reasons: names, loss_reasons: [...new Set(losses)] })
      notify('Motifs enregistrés.')
      await reload()
    } catch (e) { setError(translateDbError(e as Error)) }
    finally { setBusy(false) }
  }

  return (
    <Section title="Motifs de sortie"
      description="Proposés dans le formulaire des sorties de stock. Les motifs cochés « perte » sont comptés comme pertes dans les rapports."
      footer={isAdmin && (
        <button type="button" className="btn-primary" disabled={busy} onClick={save}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Enregistrer
        </button>
      )}>
      <div className="space-y-4">
        {!isAdmin && <ReadOnlyNotice />}
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
          {rows.map((r, i) => (
            <li key={i} className="flex items-center gap-1.5 px-2 py-2 sm:gap-2 sm:px-3">
              <input className="input min-w-0 flex-1" value={r.name} maxLength={60} disabled={ro}
                onChange={(e) => update(i, { name: e.target.value })} aria-label={`Motif ${i + 1}`} />
              <label className="flex shrink-0 items-center gap-1.5 text-sm text-slate-700">
                <input type="checkbox" className="h-4 w-4 accent-brand-700" checked={r.loss} disabled={ro}
                  onChange={(e) => update(i, { loss: e.target.checked })} />
                Perte
              </label>
              {isAdmin && (
                <div className="flex shrink-0 items-center">
                  <button type="button" className="btn-ghost p-1.5 sm:p-2" disabled={busy || i === 0} onClick={() => move(i, -1)} aria-label="Monter"><ArrowUp size={16} /></button>
                  <button type="button" className="btn-ghost p-1.5 sm:p-2" disabled={busy || i === rows.length - 1} onClick={() => move(i, 1)} aria-label="Descendre"><ArrowDown size={16} /></button>
                  <button type="button" className="btn-ghost p-1.5 sm:p-2 text-red-600" disabled={busy} onClick={() => remove(i)} aria-label={`Supprimer ${r.name}`}><Trash2 size={16} /></button>
                </div>
              )}
            </li>
          ))}
        </ul>
        {isAdmin && (
          <div className="flex gap-2">
            <input className="input flex-1" placeholder="Nouveau motif (ex. Don, Dégustation…)" maxLength={60} value={draft}
              onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add() } }} />
            <button type="button" className="btn-secondary" onClick={add} disabled={!draft.trim()}><Plus size={16} /> Ajouter</button>
          </div>
        )}
        {legacyLosses.length > 0 && (
          <div className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-600">
            <p>Anciens motifs toujours comptés comme pertes dans les rapports (sorties passées) :</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {legacyLosses.map((l) => (
                <span key={l} className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs ring-1 ring-slate-200">
                  {l}
                  {isAdmin && <button type="button" className="text-slate-400 hover:text-red-600" onClick={() => setLegacyLosses(legacyLosses.filter((x) => x !== l))} aria-label={`Ne plus compter ${l} comme perte`}>×</button>}
                </span>
              ))}
            </div>
          </div>
        )}
        <p className="text-xs text-slate-500">Renommer ou retirer un motif ne modifie pas les sorties déjà enregistrées : elles gardent leur motif d'origine.</p>
        <ErrorBox message={error} />
      </div>
    </Section>
  )
}
