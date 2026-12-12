import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronRight, ClipboardCheck, ClipboardList, Loader2, Plus, RefreshCw } from 'lucide-react'
import { listInventories, startInventory } from '../../services/inventories'
import { listCategories } from '../../services/categories'
import { listProfileNames } from '../../services/movements'
import { translateDbError } from '../../lib/errors'
import { formatDateTime, formatMoney } from '../../lib/format'
import { usePermissions } from '../../hooks/usePermissions'
import { useToast } from '../../components/Toast'
import Modal from '../../components/Modal'
import type { Category, Inventory } from '../../types/database'
import { STATUS } from './status'

export default function InventoriesPage() {
  const { canWrite } = usePermissions()
  const [items, setItems] = useState<Inventory[]>([])
  const [names, setNames] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)

  const load = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const [inv, n] = await Promise.all([listInventories(), listProfileNames().catch(() => ({}))])
      setItems(inv); setNames(n)
    } catch (e) { setError(translateDbError(e as Error)) }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { load() }, [load])

  const open = items.find((i) => i.status === 'en_cours')
  const past = items.filter((i) => i.status !== 'en_cours')

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Inventaire physique</h2>
          <p className="text-sm text-slate-500">Comptez le stock réel, comparez au stock théorique et corrigez les écarts.</p>
        </div>
        {canWrite && !open && !loading && !error && (
          <button className="btn-primary ml-auto" onClick={() => setCreating(true)}><Plus size={18} /> Nouvel inventaire</button>
        )}
      </div>

      {error ? (
        <div className="card p-6 text-center">
          <p className="text-sm text-red-700">{error}</p>
          <button className="btn-secondary mt-3" onClick={load}><RefreshCw size={16} /> Réessayer</button>
        </div>
      ) : loading ? (
        <div className="space-y-3 animate-pulse">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="card h-24" />)}</div>
      ) : (
        <>
          {open && (
            <Link to={`/inventaires/${open.id}`} className="card block overflow-hidden ring-2 ring-amber-300 transition hover:shadow-md">
              <div className="flex flex-wrap items-center gap-4 p-5">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700"><ClipboardList size={24} /></div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold uppercase tracking-wide text-amber-700">Inventaire en cours</div>
                  <div className="truncate text-lg font-semibold text-slate-900">{open.name}</div>
                  <div className="text-sm text-slate-500">
                    {open.category_name ?? 'Tous les produits'} · ouvert le {formatDateTime(open.created_at)}{open.created_by && names[open.created_by] ? ` par ${names[open.created_by]}` : ''}
                  </div>
                </div>
                <div className="w-full sm:w-56">
                  <div className="mb-1 flex justify-between text-sm"><span className="text-slate-600">Comptés</span><span className="font-semibold tabular-nums">{open.counted_lines} / {open.total_lines}</span></div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-brand-700" style={{ width: `${open.total_lines ? (open.counted_lines / open.total_lines) * 100 : 0}%` }} />
                  </div>
                </div>
                <span className="btn-primary w-full sm:w-auto">{canWrite ? 'Continuer le comptage' : 'Voir'} <ChevronRight size={16} /></span>
              </div>
            </Link>
          )}

          {!open && !past.length && (
            <div className="card flex flex-col items-center p-10 text-center">
              <ClipboardCheck size={36} className="mb-3 text-slate-300" />
              <p className="font-medium text-slate-700">Aucun inventaire pour le moment.</p>
              <p className="mt-1 max-w-md text-sm text-slate-500">Un inventaire régulier (par exemple chaque fin de mois) révèle les pertes non déclarées et garde un stock fiable.</p>
              {canWrite && <button className="btn-primary mt-4" onClick={() => setCreating(true)}><Plus size={18} /> Commencer un inventaire</button>}
            </div>
          )}

          {past.length > 0 && (
            <div className="card overflow-hidden">
              <div className="border-b border-slate-100 px-5 py-3 text-sm font-semibold text-slate-700">Inventaires précédents</div>
              <ul className="divide-y divide-slate-100">
                {past.map((i) => {
                  const net = i.gain_value - i.loss_value
                  return (
                    <li key={i.id}>
                      <Link to={`/inventaires/${i.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 hover:bg-slate-50">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate font-medium text-slate-900">{i.name}</span>
                            <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS[i.status].cls}`}>{STATUS[i.status].label}</span>
                          </div>
                          <div className="text-xs text-slate-500">{i.category_name ?? 'Tous les produits'} · {formatDateTime(i.closed_at ?? i.created_at)}</div>
                        </div>
                        {i.status === 'valide' && (
                          <div className="order-last basis-full text-sm sm:order-none sm:basis-auto sm:text-right">
                            <div className="text-slate-600">{i.gap_lines} écart{i.gap_lines > 1 ? 's' : ''} sur {i.counted_lines} comptés</div>
                            <div className={`font-semibold tabular-nums ${net < 0 ? 'text-red-700' : net > 0 ? 'text-brand-700' : 'text-slate-700'}`}>{net > 0 ? '+' : ''}{formatMoney(net)}</div>
                          </div>
                        )}
                        <ChevronRight size={16} className="text-slate-400" />
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}

          <div className="rounded-xl bg-brand-50 px-4 py-3 text-sm text-brand-900">
            <p className="font-semibold">Comment ça marche ?</p>
            <ol className="mt-1 list-decimal space-y-0.5 pl-5">
              <li>Ouvrez un inventaire (tout le stock ou une catégorie).</li>
              <li>Saisissez les quantités comptées, à plusieurs si besoin : chaque saisie est enregistrée immédiatement. Les entrées et sorties restent possibles pendant le comptage.</li>
              <li>Validez : chaque écart devient un ajustement de stock tracé (motif « Inventaire »). Les produits non comptés ne changent pas.</li>
            </ol>
          </div>
        </>
      )}

      {creating && <NewInventoryDialog onClose={() => setCreating(false)} />}
    </div>
  )
}

function NewInventoryDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const notify = useToast()
  const [categories, setCategories] = useState<Category[]>([])
  const [name, setName] = useState(() => `Inventaire du ${new Intl.DateTimeFormat('fr-FR').format(new Date())}`)
  const [categoryId, setCategoryId] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { listCategories().then(setCategories).catch(() => {}) }, [])

  async function submit(e?: FormEvent) {
    e?.preventDefault()
    if (!name.trim()) return setError('Donnez un nom à l\'inventaire.')
    setBusy(true); setError(null)
    try {
      const id = await startInventory(name.trim(), categoryId || null, note.trim() || null)
      notify('Inventaire ouvert. Vous pouvez commencer le comptage.')
      navigate(`/inventaires/${id}`)
    } catch (err) { setError(translateDbError(err as Error)); setBusy(false) }
  }

  const cat = categories.find((c) => c.id === categoryId)
  return (
    <Modal open title="Nouvel inventaire" onClose={onClose} footer={<>
      <button className="btn-secondary" onClick={onClose}>Annuler</button>
      <button className="btn-primary" onClick={() => submit()} disabled={busy}>{busy ? <Loader2 size={16} className="animate-spin" /> : <ClipboardList size={16} />} Ouvrir l'inventaire</button>
    </>}>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="label" htmlFor="inv-name">Nom</label>
          <input id="inv-name" className="input" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="inv-cat">Produits à compter</label>
          <select id="inv-cat" className="input" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">Tous les produits actifs</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.product_count ?? 0})</option>)}
          </select>
          <p className="mt-1 text-xs text-slate-500">{cat ? 'Inventaire partiel : seuls les produits de cette catégorie seront comptés.' : 'Inventaire complet de tous les produits actifs.'}</p>
        </div>
        <div>
          <label className="label" htmlFor="inv-note">Remarque (facultatif)</label>
          <input id="inv-note" className="input" placeholder="Ex. inventaire de fin de mois" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        {error && <div className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      </form>
    </Modal>
  )
}
