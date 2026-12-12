import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft, Check, CheckCircle2, Download, Eye, EyeOff, Loader2, MessageSquare, Printer, RefreshCw, Search, X, XCircle,
} from 'lucide-react'
import { db } from '../../lib/supabase'
import { cancelInventory, expectedOf, gapOf, getInventory, saveCount, validateInventory } from '../../services/inventories'
import { listProfileNames } from '../../services/movements'
import { translateDbError } from '../../lib/errors'
import { formatDateTime, formatMoney, formatQty } from '../../lib/format'
import { parseDecimal, toInputValue } from '../../lib/number'
import { downloadCsv } from '../../lib/csv'
import { usePermissions } from '../../hooks/usePermissions'
import { useSettings } from '../../hooks/useSettings'
import { useToast } from '../../components/Toast'
import Modal from '../../components/Modal'
import type { Inventory, InventoryLine } from '../../types/database'
import { STATUS } from './status'

type Filter = 'tous' | 'a_compter' | 'comptes' | 'ecarts'
type SaveState = 'saving' | 'saved' | 'error'
const normalize = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const BLIND_KEY = 'afzal.inventaire.aveugle'

export default function InventoryDetail() {
  const { id = '' } = useParams()
  const { canWrite } = usePermissions()
  const { settings: { restaurant_name: restaurantName } } = useSettings()
  const notify = useToast()
  const [inventory, setInventory] = useState<Inventory | null>(null)
  const [lines, setLines] = useState<InventoryLine[]>([])
  const [names, setNames] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter>('tous')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [blind, setBlind] = useState(() => localStorage.getItem(BLIND_KEY) === '1')
  const [saving, setSaving] = useState<Record<string, SaveState>>({})
  const [dialog, setDialog] = useState<'valider' | 'annuler' | null>(null)
  const focused = useRef<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const [res, n] = await Promise.all([getInventory(id), listProfileNames().catch(() => ({}))])
      setInventory(res.inventory); setLines(res.lines); setNames(n)
    } catch (e) { setError(translateDbError(e as Error)) }
    finally { setLoading(false) }
  }, [id])
  useEffect(() => { load() }, [load])

  const editable = canWrite && inventory?.status === 'en_cours'

  // Temps réel : les comptages des autres personnes apparaissent directement
  useEffect(() => {
    if (inventory?.status !== 'en_cours') return
    const channel = db().channel(`inventaire-${id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'inventory_lines', filter: `inventory_id=eq.${id}` }, (payload) => {
        const r = payload.new as Record<string, unknown>
        if (r.id === focused.current) return
        setLines((ls) => ls.map((l) => (l.id === r.id ? {
          ...l, counted_qty: r.counted_qty === null ? null : Number(r.counted_qty), expected_qty: Number(r.expected_qty),
          unit_cost: Number(r.unit_cost), note: (r.note as string) ?? null, counted_by: (r.counted_by as string) ?? null, counted_at: (r.counted_at as string) ?? null,
        } : l)))
      })
      .subscribe()
    return () => { db().removeChannel(channel) }
  }, [id, inventory?.status])

  function toggleBlind() {
    const next = !blind; setBlind(next); localStorage.setItem(BLIND_KEY, next ? '1' : '0')
  }

  async function commit(line: InventoryLine, counted: number | null, note?: string | null) {
    if (counted === line.counted_qty && (note === undefined || note === line.note)) return true
    setSaving((s) => ({ ...s, [line.id]: 'saving' }))
    try {
      const res = await saveCount(line.id, counted, note)
      setLines((ls) => ls.map((l) => (l.id === line.id ? { ...l, ...res } : l)))
      setSaving((s) => ({ ...s, [line.id]: 'saved' }))
      return true
    } catch (e) {
      setSaving((s) => ({ ...s, [line.id]: 'error' }))
      notify(`${line.name} : ${translateDbError(e as Error)}`, 'error')
      if (/clôturé/.test((e as Error).message)) load()
      return false
    }
  }

  const categories = useMemo(() => {
    const m = new Map<string, string>()
    for (const l of lines) if (l.category_id) m.set(l.category_id, l.category_name ?? '')
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1], 'fr'))
  }, [lines])

  const stats = useMemo(() => {
    let counted = 0, gaps = 0, gain = 0, loss = 0
    for (const l of lines) {
      if (l.counted_qty === null) continue
      counted++
      const d = gapOf(l)
      if (d !== 0) { gaps++; if (d > 0) gain += d * l.unit_cost; else loss -= d * l.unit_cost }
    }
    return { counted, gaps, gain, loss, total: lines.length }
  }, [lines])

  const visible = lines.filter((l) => {
    if (category && l.category_id !== category) return false
    if (search && !normalize(`${l.name} ${l.sku ?? ''}`).includes(normalize(search))) return false
    if (filter === 'a_compter') return l.counted_qty === null
    if (filter === 'comptes') return l.counted_qty !== null
    if (filter === 'ecarts') return l.counted_qty !== null && gapOf(l) !== 0
    return true
  })

  function exportCsv() {
    if (!inventory) return
    downloadCsv(`inventaire-${inventory.name.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()}.csv`, lines, [
      { label: 'Produit', value: (l) => l.name }, { label: 'Référence', value: (l) => l.sku },
      { label: 'Catégorie', value: (l) => l.category_name }, { label: 'Unité', value: (l) => l.unit },
      { label: 'Stock théorique', value: (l) => expectedOf(l) }, { label: 'Quantité comptée', value: (l) => l.counted_qty },
      { label: 'Écart', value: (l) => (l.counted_qty === null ? null : gapOf(l)) },
      { label: 'Valeur de l\'écart', value: (l) => (l.counted_qty === null ? null : gapOf(l) * l.unit_cost) },
      { label: 'Compté par', value: (l) => (l.counted_by ? names[l.counted_by] : null) },
      { label: 'Compté le', value: (l) => (l.counted_at ? formatDateTime(l.counted_at) : null) },
      { label: 'Remarque', value: (l) => l.note },
    ])
  }

  if (loading) return <div className="flex justify-center py-16 text-brand-700"><Loader2 className="animate-spin" /></div>
  if (error || !inventory) {
    return (
      <div className="card mx-auto max-w-lg p-6 text-center">
        <p className="text-sm text-red-700">{error ?? 'Inventaire introuvable.'}</p>
        <div className="mt-3 flex justify-center gap-2">
          <Link to="/inventaires" className="btn-secondary"><ArrowLeft size={16} /> Retour</Link>
          <button className="btn-secondary" onClick={load}><RefreshCw size={16} /> Réessayer</button>
        </div>
      </div>
    )
  }

  const progress = stats.total ? Math.round((stats.counted / stats.total) * 100) : 0
  const showExpected = !blind || !editable

  return (
    <div className={`mx-auto max-w-5xl space-y-4 ${editable ? 'pb-36 sm:pb-28' : ''}`}>
      <div className="print-only hidden">
        <h1 className="text-xl font-bold">{restaurantName} – {inventory.name}</h1>
        <p className="text-sm">{inventory.category_name ?? 'Tous les produits'} · {STATUS[inventory.status].label} · {formatDateTime(inventory.closed_at ?? inventory.created_at)}</p>
      </div>

      <div className="no-print flex flex-wrap items-start gap-3">
        <Link to="/inventaires" className="btn-ghost !p-2" aria-label="Retour aux inventaires"><ArrowLeft size={20} /></Link>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-2xl font-bold text-slate-900">{inventory.name}</h2>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS[inventory.status].cls}`}>{STATUS[inventory.status].label}</span>
          </div>
          <p className="text-sm text-slate-500">
            {inventory.category_name ?? 'Tous les produits'} · ouvert le {formatDateTime(inventory.created_at)}
            {inventory.created_by && names[inventory.created_by] ? ` par ${names[inventory.created_by]}` : ''}
            {inventory.closed_at && ` · ${inventory.status === 'valide' ? 'validé' : 'annulé'} le ${formatDateTime(inventory.closed_at)}${inventory.closed_by && names[inventory.closed_by] ? ` par ${names[inventory.closed_by]}` : ''}`}
          </p>
          {inventory.note && <p className="mt-1 text-sm text-slate-600">{inventory.note}</p>}
        </div>
        <div className="flex gap-2">
          <button className="btn-secondary" onClick={exportCsv}><Download size={16} /> <span className="hidden sm:inline">CSV</span></button>
          <button className="btn-secondary" onClick={() => window.print()}><Printer size={16} /> <span className="hidden sm:inline">Imprimer</span></button>
        </div>
      </div>

      {/* Résumé */}
      <section className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        <Stat label="Comptés" value={`${stats.counted} / ${stats.total}`} sub={`${progress} %`} />
        <Stat label="Écarts" value={String(stats.gaps)} sub={stats.counted ? `sur ${stats.counted} comptés` : '—'} />
        <Stat label="Manquant" value={formatMoney(-stats.loss)} tone={stats.loss ? 'loss' : undefined} />
        <Stat label="Surplus" value={`+${formatMoney(stats.gain)}`} tone={stats.gain ? 'gain' : undefined} />
      </section>
      {inventory.status === 'en_cours' && (
        <div className="no-print h-2 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-brand-700 transition-all" style={{ width: `${progress}%` }} /></div>
      )}
      {inventory.status === 'valide' && (
        <div className="flex items-start gap-2 rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-900">
          <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
          Inventaire validé : les écarts ont été appliqués au stock par des ajustements (motif « Inventaire »), visibles dans l'historique de chaque produit. Les produits non comptés n'ont pas été modifiés.
        </div>
      )}
      {inventory.status === 'annule' && (
        <div className="flex items-start gap-2 rounded-xl bg-slate-100 px-3 py-2 text-sm text-slate-700"><XCircle size={18} className="mt-0.5 shrink-0" /> Inventaire annulé : aucun stock n'a été modifié.</div>
      )}

      {/* Filtres */}
      <div className="no-print flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className="input pl-9" placeholder="Rechercher un produit…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {categories.length > 1 && (
          <select className="input w-auto" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Catégorie">
            <option value="">Toutes catégories</option>
            {categories.map(([cid, name]) => <option key={cid} value={cid}>{name}</option>)}
          </select>
        )}
        {editable && (
          <button className="btn-ghost" onClick={toggleBlind} title="Comptage à l'aveugle : le stock théorique est masqué pour ne pas influencer le comptage.">
            {blind ? <EyeOff size={16} /> : <Eye size={16} />} {blind ? 'Théorique masqué' : 'Théorique visible'}
          </button>
        )}
      </div>
      <div className="no-print -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <div className="flex w-max gap-1 rounded-xl bg-white p-1 shadow-sm ring-1 ring-slate-200">
          {([['tous', `Tous (${stats.total})`], ['a_compter', `À compter (${stats.total - stats.counted})`], ['comptes', `Comptés (${stats.counted})`], ['ecarts', `Écarts (${stats.gaps})`]] as [Filter, string][]).map(([k, label]) => (
            <button key={k} onClick={() => setFilter(k)} className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium ${filter === k ? 'bg-brand-800 text-white' : 'text-slate-600 hover:bg-brand-50'}`}>{label}</button>
          ))}
        </div>
      </div>

      {/* Lignes */}
      <div className="card overflow-hidden">
        <div className="hidden grid-cols-[1fr_7rem_10rem_8rem] gap-3 border-b border-slate-100 bg-slate-50 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500 md:grid print:grid">
          <span>Produit</span><span className="text-right">Théorique</span><span className="text-right">Compté</span><span className="text-right">Écart</span>
        </div>
        {visible.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-slate-500">
            {filter === 'a_compter' && !search && !category ? 'Tous les produits sont comptés. Vous pouvez valider l\'inventaire.' : 'Aucun produit pour ces critères.'}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {visible.map((l) => (
              <CountRow key={l.id} line={l} editable={!!editable} showExpected={showExpected} state={saving[l.id]}
                countedByName={l.counted_by ? names[l.counted_by] : undefined}
                onFocus={() => { focused.current = l.id }} onBlur={() => { focused.current = null }}
                onCommit={(c, note) => commit(l, c, note)} />
            ))}
          </ul>
        )}
      </div>

      {/* Barre d'actions */}
      {editable && (
        <div className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-4 py-3 shadow-[0_-4px_12px_rgba(0,0,0,0.05)] backdrop-blur lg:left-64">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-2">
            <div className="mr-auto text-sm">
              <span className="font-semibold text-slate-900">{stats.counted} / {stats.total} comptés</span>
              <span className="text-slate-500"> · écart net </span>
              <span className={`font-semibold tabular-nums ${stats.gain - stats.loss < 0 ? 'text-red-700' : 'text-brand-700'}`}>{formatMoney(stats.gain - stats.loss)}</span>
            </div>
            <button className="btn-secondary" onClick={() => setDialog('annuler')}>Annuler l'inventaire</button>
            <button className="btn-primary" onClick={() => setDialog('valider')} disabled={!stats.counted}><CheckCircle2 size={16} /> Valider</button>
          </div>
        </div>
      )}

      {dialog === 'valider' && (
        <ValidateDialog lines={lines} stats={stats} onClose={() => setDialog(null)} onConfirm={async () => {
          try {
            const r = await validateInventory(inventory.id)
            notify(`Inventaire validé : ${r.adjustments} ajustement${r.adjustments > 1 ? 's' : ''} de stock.`)
            setDialog(null); setLoading(true); load()
          } catch (e) { notify(translateDbError(e as Error), 'error') }
        }} />
      )}
      {dialog === 'annuler' && (
        <Modal open title="Annuler l'inventaire ?" onClose={() => setDialog(null)} footer={<>
          <button className="btn-secondary" onClick={() => setDialog(null)}>Continuer le comptage</button>
          <ConfirmButton danger label="Annuler l'inventaire" onClick={async () => {
            try { await cancelInventory(inventory.id); notify('Inventaire annulé.'); setDialog(null); setLoading(true); load() }
            catch (e) { notify(translateDbError(e as Error), 'error') }
          }} />
        </>}>
          <p className="text-sm text-slate-600">Les {stats.counted} quantités saisies seront conservées pour consultation, mais <strong>aucun stock ne sera modifié</strong>. Vous pourrez ouvrir un nouvel inventaire ensuite.</p>
        </Modal>
      )}
    </div>
  )
}

function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'gain' | 'loss' }) {
  return (
    <div className="card px-3 py-2.5 sm:px-4 sm:py-3">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className={`truncate text-lg font-bold tabular-nums ${tone === 'loss' ? 'text-red-700' : tone === 'gain' ? 'text-brand-700' : 'text-slate-900'}`}>{value}</div>
      {sub && <div className="text-xs text-slate-500">{sub}</div>}
    </div>
  )
}

function ConfirmButton({ label, onClick, danger }: { label: string; onClick: () => Promise<void>; danger?: boolean }) {
  const [busy, setBusy] = useState(false)
  return (
    <button className={danger ? 'btn-danger' : 'btn-primary'} disabled={busy} onClick={async () => { setBusy(true); try { await onClick() } finally { setBusy(false) } }}>
      {busy && <Loader2 size={16} className="animate-spin" />} {label}
    </button>
  )
}

function GapText({ line }: { line: InventoryLine }) {
  if (line.counted_qty === null) return <span className="text-slate-400">—</span>
  const d = gapOf(line)
  if (d === 0) return <span className="inline-flex items-center gap-1 text-brand-700"><Check size={14} /> OK</span>
  return (
    <span className={d < 0 ? 'text-red-700' : 'text-brand-700'}>
      <span className="font-semibold tabular-nums">{d > 0 ? '+' : '−'}{formatQty(Math.abs(d))} {line.unit}</span>
      <span className="block text-xs tabular-nums opacity-80">{d > 0 ? '+' : '−'}{formatMoney(Math.abs(d * line.unit_cost))}</span>
    </span>
  )
}

interface RowProps {
  line: InventoryLine
  editable: boolean
  showExpected: boolean
  state?: SaveState
  countedByName?: string
  onFocus: () => void
  onBlur: () => void
  onCommit: (counted: number | null, note?: string | null) => Promise<boolean>
}

function CountRow({ line, editable, showExpected, state, countedByName, onFocus, onBlur, onCommit }: RowProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const [invalid, setInvalid] = useState(false)
  const [noteOpen, setNoteOpen] = useState(false)
  const [note, setNote] = useState(line.note ?? '')
  const value = draft ?? (line.counted_qty === null ? '' : toInputValue(line.counted_qty))
  const expected = expectedOf(line)

  // Référence synchrone du brouillon : évite un double envoi (Entrée puis sortie du champ)
  const draftRef = useRef<string | null>(null)
  const edit = (v: string | null) => { draftRef.current = v; setDraft(v) }

  async function save() {
    const raw = draftRef.current
    if (raw === null) return true
    const text = raw.trim()
    const n = parseDecimal(text)
    if (text && (!Number.isFinite(n) || n < 0)) { setInvalid(true); return false }
    setInvalid(false)
    draftRef.current = null
    const ok = await onCommit(text ? n : null)
    if (ok) setDraft((d) => (draftRef.current === null ? null : d))
    else draftRef.current = raw
    return ok
  }

  function focusNext(from: HTMLInputElement) {
    const inputs = [...document.querySelectorAll<HTMLInputElement>('input[data-count]')]
    inputs[inputs.indexOf(from) + 1]?.focus()
  }

  return (
    <li className={`px-4 py-3 ${line.counted_qty !== null ? 'bg-white' : 'bg-slate-50/40'}`}>
      <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 md:grid-cols-[1fr_7rem_10rem_8rem] print:grid-cols-[1fr_7rem_10rem_8rem]">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            {line.category_color && <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: line.category_color }} />}
            <span className="truncate font-medium text-slate-900">{line.name}</span>
          </div>
          <div className="truncate text-xs text-slate-500">
            {[line.sku, line.category_name].filter(Boolean).join(' · ') || line.unit}
          </div>
          {showExpected && <div className="text-sm text-slate-700 md:hidden print:hidden">Théorique : <span className="font-semibold tabular-nums">{formatQty(expected)} {line.unit}</span></div>}
          {line.counted_at && <div className="text-[11px] text-slate-400">Compté{countedByName ? ` par ${countedByName}` : ''} · {formatDateTime(line.counted_at)}</div>}
          {line.note && !noteOpen && <div className="mt-0.5 text-xs italic text-slate-600">« {line.note} »</div>}
        </div>

        <div className="hidden text-right tabular-nums text-slate-600 md:block print:block">{showExpected ? <>{formatQty(expected)} <span className="text-xs">{line.unit}</span></> : <span className="text-slate-400">masqué</span>}</div>

        <div className="row-span-2 flex items-center justify-end gap-1 md:row-span-1">
          {editable ? (
            <>
              {showExpected && line.counted_qty === null && draft === null && (
                <button type="button" className="btn-ghost !p-1.5 text-brand-700" title="Compté = théorique" aria-label={`${line.name} : quantité conforme au théorique`}
                  onClick={() => onCommit(expected)}><Check size={16} /></button>
              )}
              <div className="relative">
                <input data-count className={`input w-24 text-right tabular-nums ${invalid ? 'border-red-400 ring-2 ring-red-100' : ''}`} inputMode="decimal" enterKeyHint="next"
                  placeholder={line.unit} value={value} aria-label={`Quantité comptée de ${line.name} (${line.unit})`}
                  onFocus={(e) => { onFocus(); e.target.select() }}
                  onChange={(e) => { edit(e.target.value); setInvalid(false) }}
                  onBlur={() => { onBlur(); save() }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') { e.preventDefault(); const el = e.currentTarget; save().then((ok) => ok && focusNext(el)) }
                    if (e.key === 'Escape') { edit(null); setInvalid(false) }
                  }} />
                <span className="pointer-events-none absolute -right-1 -top-1">
                  {state === 'saving' && <Loader2 size={12} className="animate-spin text-slate-400" />}
                  {state === 'saved' && draft === null && <CheckCircle2 size={12} className="text-brand-600" />}
                  {state === 'error' && <XCircle size={12} className="text-red-600" />}
                </span>
              </div>
              <button type="button" className={`btn-ghost !p-1.5 ${line.note ? 'text-brand-700' : 'text-slate-400'}`} aria-label={`Remarque pour ${line.name}`} onClick={() => setNoteOpen(!noteOpen)}><MessageSquare size={16} /></button>
              {line.counted_qty !== null && (
                <button type="button" className="btn-ghost !p-1.5 text-slate-400" aria-label={`Effacer le comptage de ${line.name}`} onClick={() => { edit(null); onCommit(null) }}><X size={16} /></button>
              )}
            </>
          ) : (
            <span className="font-semibold tabular-nums text-slate-900">{line.counted_qty === null ? <span className="font-normal text-slate-400">non compté</span> : <>{formatQty(line.counted_qty)} <span className="text-xs font-normal">{line.unit}</span></>}</span>
          )}
        </div>

        <div className="text-left text-sm md:text-right">{(showExpected || line.counted_qty === null) && <GapText line={line} />}</div>
      </div>
      {noteOpen && editable && (
        <div className="mt-2 flex gap-2">
          <input className="input flex-1 text-sm" placeholder="Ex. 1 sac entamé, carton abîmé…" maxLength={200} value={note} autoFocus
            onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { onCommit(line.counted_qty, note.trim() || null); setNoteOpen(false) } }} />
          <button className="btn-secondary" onClick={() => { onCommit(line.counted_qty, note.trim() || null); setNoteOpen(false) }}>OK</button>
        </div>
      )}
    </li>
  )
}

function ValidateDialog({ lines, stats, onClose, onConfirm }: {
  lines: InventoryLine[]; stats: { counted: number; gaps: number; gain: number; loss: number; total: number }
  onClose: () => void; onConfirm: () => Promise<void>
}) {
  const gaps = lines.filter((l) => l.counted_qty !== null && gapOf(l) !== 0)
    .sort((a, b) => Math.abs(gapOf(b) * b.unit_cost) - Math.abs(gapOf(a) * a.unit_cost))
  const uncounted = stats.total - stats.counted
  return (
    <Modal open size="lg" title="Valider l'inventaire" onClose={onClose} footer={<>
      <button className="btn-secondary" onClick={onClose}>Revenir au comptage</button>
      <ConfirmButton label={`Valider et ajuster ${gaps.length} produit${gaps.length > 1 ? 's' : ''}`} onClick={onConfirm} />
    </>}>
      <div className="space-y-4 text-sm">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-slate-50 p-2"><div className="text-xs text-slate-500">Ajustements</div><div className="text-lg font-bold">{gaps.length}</div></div>
          <div className="rounded-xl bg-red-50 p-2"><div className="text-xs text-red-700">Manquant</div><div className="text-lg font-bold text-red-700">{formatMoney(-stats.loss)}</div></div>
          <div className="rounded-xl bg-brand-50 p-2"><div className="text-xs text-brand-700">Surplus</div><div className="text-lg font-bold text-brand-700">+{formatMoney(stats.gain)}</div></div>
        </div>
        {uncounted > 0 && (
          <div className="rounded-xl bg-amber-50 px-3 py-2 text-amber-800">
            <strong>{uncounted} produit{uncounted > 1 ? 's' : ''} non compté{uncounted > 1 ? 's' : ''}</strong> : {uncounted > 1 ? 'leur stock restera' : 'son stock restera'} inchangé. Pour indiquer qu'un produit est absent, saisissez 0.
          </div>
        )}
        {gaps.length > 0 ? (
          <div className="max-h-64 overflow-y-auto rounded-xl border border-slate-200">
            <table className="w-full">
              <thead className="sticky top-0 bg-slate-50 text-left text-xs text-slate-500"><tr><th className="px-3 py-1.5 font-medium">Produit</th><th className="px-3 py-1.5 text-right font-medium">Théorique → Compté</th><th className="px-3 py-1.5 text-right font-medium">Écart</th></tr></thead>
              <tbody>
                {gaps.map((l) => (
                  <tr key={l.id} className="border-t border-slate-100">
                    <td className="px-3 py-1.5">{l.name}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums text-slate-600">{formatQty(l.expected_qty)} → {formatQty(l.counted_qty ?? 0)} {l.unit}</td>
                    <td className="px-3 py-1.5 text-right"><GapText line={l} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="text-slate-600">Aucun écart : le stock compté correspond au stock théorique. L'inventaire sera clôturé sans ajustement.</p>}
        <p className="text-xs text-slate-500">Chaque écart devient un mouvement « ajustement » définitif (motif « Inventaire »), enregistré à votre nom. Si du stock a été consommé depuis le comptage, l'écart s'applique au stock actuel.</p>
      </div>
    </Modal>
  )
}
