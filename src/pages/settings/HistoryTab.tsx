import { useCallback, useEffect, useState } from 'react'
import { ChevronDown, ChevronRight, Loader2, RefreshCw } from 'lucide-react'
import { db } from '../../lib/supabase'
import { listAudit, listTeam, type AuditFilters } from '../../services/settings'
import { translateDbError } from '../../lib/errors'
import { formatDateTime, formatNumber } from '../../lib/format'
import type { AuditEntry } from '../../types/database'
import { ErrorBox, Section } from './shared'

const TABLES: Record<string, string> = {
  products: 'Produit', categories: 'Catégorie', suppliers: 'Fournisseur', stock_movements: 'Mouvement de stock',
  settings: 'Paramètre', profiles: 'Utilisateur', inventories: 'Inventaire',
}
const ACTIONS: Record<string, { label: string; style: string }> = {
  INSERT: { label: 'Création', style: 'bg-brand-100 text-brand-800' },
  UPDATE: { label: 'Modification', style: 'bg-amber-100 text-amber-800' },
  DELETE: { label: 'Suppression', style: 'bg-red-100 text-red-700' },
}
const FIELD_LABELS: Record<string, string> = {
  name: 'Nom', sku: 'Référence', unit: 'Unité', unit_cost: 'Coût unitaire', quantity: 'Quantité', min_threshold: 'Seuil d\'alerte',
  category_id: 'Catégorie', supplier_id: 'Fournisseur', product_id: 'Produit', is_active: 'Actif', description: 'Description',
  color: 'Couleur', contact_name: 'Contact', phone: 'Téléphone', email: 'Email', address: 'Adresse', notes: 'Notes', note: 'Note',
  type: 'Type', reason: 'Motif', reference: 'Référence document', quantity_before: 'Stock avant', quantity_after: 'Stock après',
  full_name: 'Nom', role: 'Rôle', status: 'Statut', closed_at: 'Clôturé le', closed_by: 'Clôturé par', key: 'Paramètre', value: 'Valeur', batch_id: 'Opération',
}
const SETTING_LABELS: Record<string, string> = {
  restaurant_name: 'Nom de l\'établissement', currency: 'Devise', timezone: 'Fuseau horaire',
  default_low_stock_threshold: 'Seuil par défaut', alert_horizon_days: 'Délai d\'alerte (jours)',
  consumption_window_days: 'Période de consommation (jours)', reorder_target_factor: 'Facteur de commande',
  exit_reasons: 'Motifs de sortie', loss_reasons: 'Motifs de perte',
}
const HIDDEN = new Set(['id', 'created_at', 'updated_at', 'created_by', 'batch_id'])
const VALUE_LABELS: Record<string, string> = { en_cours: 'En cours', valide: 'Validé', annule: 'Annulé', entree: 'Entrée', sortie: 'Sortie', ajustement: 'Ajustement', admin: 'Administrateur', gestionnaire: 'Gestionnaire', lecteur: 'Lecteur' }

type Names = Record<string, string>

function show(field: string, v: unknown, names: Names): string {
  if (v === null || v === undefined || v === '') return '—'
  if (field.endsWith('_id') && typeof v === 'string') return names[v] ?? 'élément supprimé'
  if (typeof v === 'boolean') return v ? 'oui' : 'non'
  if (typeof v === 'number') return formatNumber(v, 3)
  if (Array.isArray(v)) return v.join(', ')
  if (typeof v === 'object') return JSON.stringify(v)
  return VALUE_LABELS[String(v)] ?? String(v)
}

function changes(e: AuditEntry): { field: string; before?: unknown; after?: unknown }[] {
  const o = e.old_data ?? {}, n = e.new_data ?? {}
  if (e.action === 'UPDATE') {
    return Object.keys(n).filter((k) => !HIDDEN.has(k) && JSON.stringify(o[k]) !== JSON.stringify(n[k])).map((k) => ({ field: k, before: o[k], after: n[k] }))
  }
  const src = e.action === 'INSERT' ? n : o
  return Object.keys(src).filter((k) => !HIDDEN.has(k) && src[k] !== null && src[k] !== '').map((k) => (e.action === 'INSERT' ? { field: k, after: src[k] } : { field: k, before: src[k] }))
}

function title(e: AuditEntry, names: Names): string {
  const d = (e.new_data ?? e.old_data ?? {}) as Record<string, unknown>
  if (e.table_name === 'settings') return SETTING_LABELS[String(d.key)] ?? String(d.key)
  if (e.table_name === 'stock_movements') {
    return `${VALUE_LABELS[String(d.type)] ?? d.type} · ${names[String(d.product_id)] ?? 'produit'} · ${formatNumber(Number(d.quantity), 3)}`
  }
  return String(d.name ?? d.full_name ?? d.email ?? (e.record_id ? names[e.record_id] ?? e.record_id : ''))
}

export default function HistoryTab() {
  const [filters, setFilters] = useState<AuditFilters>({})
  const [rows, setRows] = useState<AuditEntry[]>([])
  const [page, setPage] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [names, setNames] = useState<Names>({})
  const [users, setUsers] = useState<{ id: string; name: string }[]>([])
  const [open, setOpen] = useState<Set<number>>(new Set())

  useEffect(() => {
    // Noms des éléments référencés (produits, catégories, fournisseurs, utilisateurs)
    Promise.all([
      db().from('products').select('id, name'), db().from('categories').select('id, name'),
      db().from('suppliers').select('id, name'), listTeam(),
    ]).then(([p, c, s, team]) => {
      const map: Names = {}
      for (const r of [...(p.data ?? []), ...(c.data ?? []), ...(s.data ?? [])]) map[r.id] = r.name
      for (const m of team) map[m.id] = m.full_name || m.email || 'utilisateur'
      setNames(map)
      setUsers(team.map((m) => ({ id: m.id, name: m.full_name || m.email || 'utilisateur' })))
    }).catch(() => {})
  }, [])

  const load = useCallback(async (p: number) => {
    setLoading(true); setError(null)
    try {
      const res = await listAudit(filters, p)
      setRows((prev) => (p === 0 ? res.rows : [...prev, ...res.rows]))
      setHasMore(res.hasMore); setPage(p)
    } catch (e) { setError(translateDbError(e as Error)) }
    finally { setLoading(false) }
  }, [filters])
  useEffect(() => { load(0) }, [load])

  const set = (k: keyof AuditFilters) => (e: { target: { value: string } }) => setFilters({ ...filters, [k]: e.target.value || undefined })
  const toggle = (id: number) => { const s = new Set(open); if (s.has(id)) s.delete(id); else s.add(id); setOpen(s) }

  return (
    <Section title="Historique des modifications"
      description="Toutes les créations, modifications et suppressions sont enregistrées automatiquement par la base de données, avec leur auteur. Ce journal ne peut pas être modifié."
      footer={<button type="button" className="btn-ghost" onClick={() => load(0)} disabled={loading}><RefreshCw size={16} className={loading ? 'animate-spin' : ''} /> Actualiser</button>}>
      <div className="space-y-4">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <select className="input" value={filters.table ?? ''} onChange={set('table')} aria-label="Élément">
            <option value="">Tous les éléments</option>
            {Object.entries(TABLES).map(([k, v]) => <option key={k} value={k}>{v}s</option>)}
          </select>
          <select className="input" value={filters.action ?? ''} onChange={set('action')} aria-label="Action">
            <option value="">Toutes les actions</option>
            {Object.entries(ACTIONS).map(([k, v]) => <option key={k} value={k}>{v.label}s</option>)}
          </select>
          <select className="input" value={filters.userId ?? ''} onChange={set('userId')} aria-label="Utilisateur">
            <option value="">Tous les utilisateurs</option>
            {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
          <input className="input" type="date" value={filters.from ?? ''} onChange={set('from')} aria-label="Du" />
          <input className="input" type="date" value={filters.to ?? ''} onChange={set('to')} aria-label="Au" />
        </div>
        <ErrorBox message={error} />

        {!loading && !rows.length && !error && <p className="py-6 text-center text-sm text-slate-500">Aucune modification pour ces critères.</p>}
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
          {rows.map((e) => {
            const diff = changes(e), isOpen = open.has(e.id), a = ACTIONS[e.action]
            return (
              <li key={e.id}>
                <button type="button" className="flex w-full items-start gap-3 px-3 py-2.5 text-left hover:bg-slate-50" onClick={() => toggle(e.id)} aria-expanded={isOpen}>
                  {isOpen ? <ChevronDown size={16} className="mt-1 shrink-0 text-slate-400" /> : <ChevronRight size={16} className="mt-1 shrink-0 text-slate-400" />}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${a.style}`}>{a.label}</span>
                      <span className="text-xs font-medium uppercase tracking-wide text-slate-500">{TABLES[e.table_name] ?? e.table_name}</span>
                      <span className="truncate font-medium text-slate-900">{title(e, names)}</span>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      {formatDateTime(e.changed_at)} · {e.changed_by ? names[e.changed_by] ?? 'utilisateur' : 'système'}
                      {e.action === 'UPDATE' && diff.length > 0 && ` · ${diff.map((d) => FIELD_LABELS[d.field] ?? d.field).join(', ')}`}
                    </div>
                  </div>
                </button>
                {isOpen && (
                  <div className="overflow-x-auto px-3 pb-3 pl-10">
                    {diff.length ? (
                      <table className="w-full text-sm">
                        <thead><tr className="text-left text-xs text-slate-500">
                          <th className="py-1 pr-3 font-medium">Champ</th>
                          {e.action !== 'INSERT' && <th className="py-1 pr-3 font-medium">Avant</th>}
                          {e.action !== 'DELETE' && <th className="py-1 font-medium">Après</th>}
                        </tr></thead>
                        <tbody>
                          {diff.map((d) => (
                            <tr key={d.field} className="border-t border-slate-100 align-top">
                              <td className="py-1 pr-3 text-slate-600">{FIELD_LABELS[d.field] ?? d.field}</td>
                              {e.action !== 'INSERT' && <td className="py-1 pr-3 text-slate-500 line-through decoration-slate-300">{show(d.field, d.before, names)}</td>}
                              {e.action !== 'DELETE' && <td className="py-1 font-medium text-slate-900">{show(d.field, d.after, names)}</td>}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : <p className="text-sm text-slate-500">Aucun champ visible modifié.</p>}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
        {loading && <div className="flex justify-center py-3 text-brand-700"><Loader2 className="animate-spin" /></div>}
        {hasMore && !loading && (
          <div className="text-center"><button type="button" className="btn-secondary" onClick={() => load(page + 1)}>Afficher plus</button></div>
        )}
      </div>
    </Section>
  )
}
