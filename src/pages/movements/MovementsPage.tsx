import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus, Search, RefreshCw, ArrowDownToLine, ArrowUpFromLine, X, ChevronRight } from 'lucide-react'
import { listMovements, listProfileNames, type OperationType } from '../../services/movements'
import { useSettings } from '../../hooks/useSettings'
import { listSupplierOptions } from '../../services/products'
import { translateDbError } from '../../lib/errors'
import { formatDateTime, formatMoney, formatNumber, formatQty } from '../../lib/format'
import { usePermissions } from '../../hooks/usePermissions'
import { useToast } from '../../components/Toast'
import MovementForm, { type InitialLine } from './MovementForm'
import OperationDetail from './OperationDetail'
import type { MovementRow, SupplierOption } from '../../types/database'

const normalize = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const PERIODS = [
  { value: '1', label: "Aujourd'hui" }, { value: '7', label: '7 jours' }, { value: '30', label: '30 jours' },
  { value: '90', label: '90 jours' }, { value: 'tout', label: 'Tout' },
]
const sinceFor = (period: string) => {
  if (period === 'tout') return null
  const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (Number(period) - 1))
  return d
}

const CONFIG = {
  entree: { title: 'Entrées de stock', newLabel: 'Nouvelle entrée', icon: ArrowDownToLine, sign: '+', iconCls: 'bg-brand-50 text-brand-700',
    empty: 'Aucune entrée sur la période.', saved: (n: number) => `Entrée enregistrée (${n} produit${n > 1 ? 's' : ''}). Stock mis à jour.` },
  sortie: { title: 'Sorties de stock', newLabel: 'Nouvelle sortie', icon: ArrowUpFromLine, sign: '−', iconCls: 'bg-orange-50 text-orange-700',
    empty: 'Aucune sortie sur la période.', saved: (n: number) => `Sortie enregistrée (${n} produit${n > 1 ? 's' : ''}). Stock mis à jour.` },
}

export default function MovementsPage({ type }: { type: OperationType }) {
  const cfg = CONFIG[type]
  const isEntry = type === 'entree'
  const { canWrite } = usePermissions()
  const { settings: { exit_reasons: exitReasons } } = useSettings()
  const notify = useToast()
  const [params, setParams] = useSearchParams()
  const [rows, setRows] = useState<MovementRow[]>([])
  const [authors, setAuthors] = useState<Record<string, string>>({})
  const [suppliers, setSuppliers] = useState<SupplierOption[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [detail, setDetail] = useState<MovementRow | null>(null)

  const period = params.get('periode') ?? '30'
  const supplierFilter = params.get('fournisseur') ?? ''
  const reasonFilter = params.get('motif') ?? ''
  const formOpen = params.get('nouveau') === '1'
  // ?produit=<id>  ou  ?produits=<id>:<qté>,<id>:<qté>  (depuis les alertes)
  const initialLines: InitialLine[] = [
    ...(params.get('produit') ? [{ product_id: params.get('produit')! }] : []),
    ...(params.get('produits') ?? '').split(',').filter(Boolean).map((pair) => {
      const [product_id, qty] = pair.split(':')
      return { product_id, quantity: qty ? Number(qty) : undefined }
    }),
  ]
  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value); else next.delete(key)
    if (key === 'nouveau' && !value) { next.delete('produit'); next.delete('produits') }
    setParams(next, { replace: true })
  }

  const load = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const [m, a, s] = await Promise.all([listMovements(type, sinceFor(period)), listProfileNames(), isEntry ? listSupplierOptions() : Promise.resolve([])])
      setRows(m); setAuthors(a); setSuppliers(s)
    } catch (e) {
      setError(translateDbError(e as Error))
    } finally {
      setLoading(false)
    }
  }, [type, period, isEntry])
  useEffect(() => { load() }, [load])

  const visible = useMemo(() => rows.filter((r) =>
    (!supplierFilter || r.supplier_id === supplierFilter) &&
    (!reasonFilter || r.reason === reasonFilter) &&
    (!search || normalize(`${r.products?.name ?? ''} ${r.reference ?? ''} ${r.suppliers?.name ?? ''} ${r.reason ?? ''} ${r.note ?? ''}`).includes(normalize(search)))
  ), [rows, supplierFilter, reasonFilter, search])

  const totalValue = visible.reduce((s, r) => s + r.quantity * (r.unit_cost ?? 0), 0)
  const operations = new Set(visible.map((r) => r.batch_id ?? r.id)).size
  const reasons = useMemo(() => [...new Set([...exitReasons, ...rows.map((r) => r.reason).filter(Boolean) as string[]])], [rows, exitReasons])
  const hasFilters = !!(search || supplierFilter || reasonFilter)
  const Icon = cfg.icon

  const party = (r: MovementRow) => isEntry ? (r.suppliers?.name ?? (r.reason === 'Stock initial' ? 'Stock initial' : '—')) : (r.reason ?? '—')

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">{cfg.title}</h2>
          <p className="text-sm text-slate-500">Historique complet et traçable de chaque mouvement.</p>
        </div>
        {canWrite && <button className="btn-primary ml-auto" onClick={() => setParam('nouveau', '1')}><Plus size={18} /> {cfg.newLabel}</button>}
      </div>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {[['Opérations', formatNumber(operations)], ['Lignes', formatNumber(visible.length)], [isEntry ? 'Valeur reçue' : 'Valeur sortie', formatMoney(totalValue)]].map(([k, v], i) => (
          <div key={k} className={`card p-4 ${i === 2 ? 'col-span-2 sm:col-span-1' : ''}`}>
            <div className="text-xs font-medium text-slate-500 sm:text-sm">{k}</div>
            <div className="mt-1 truncate text-lg font-bold tabular-nums text-slate-900 sm:text-2xl">{v}</div>
          </div>
        ))}
      </section>

      <div className="card space-y-3 p-4">
        <div className="flex flex-col gap-3 md:flex-row">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input className="input pl-9" placeholder={`Rechercher un produit, une référence${isEntry ? ', un fournisseur' : ', un motif'}…`}
              value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          {isEntry ? (
            <select className="input md:w-60" value={supplierFilter} onChange={(e) => setParam('fournisseur', e.target.value)} aria-label="Filtrer par fournisseur">
              <option value="">Tous les fournisseurs</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          ) : (
            <select className="input md:w-60" value={reasonFilter} onChange={(e) => setParam('motif', e.target.value)} aria-label="Filtrer par motif">
              <option value="">Tous les motifs</option>
              {reasons.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {PERIODS.map((p) => (
            <button key={p.value} onClick={() => setParam('periode', p.value === '30' ? '' : p.value)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${period === p.value ? 'bg-brand-800 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
              {p.label}
            </button>
          ))}
          {hasFilters && (
            <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => { setSearch(''); setParams(period !== '30' ? { periode: period } : {}, { replace: true }) }}>
              <X size={14} /> Effacer les filtres
            </button>
          )}
        </div>
      </div>

      {error ? (
        <div className="card p-6 text-center">
          <p className="text-sm text-red-700">{error}</p>
          <button className="btn-secondary mt-3" onClick={load}><RefreshCw size={16} /> Réessayer</button>
        </div>
      ) : loading ? (
        <div className="card h-72 animate-pulse" />
      ) : visible.length === 0 ? (
        <div className="card flex flex-col items-center p-10 text-center">
          <Icon size={36} className="mb-3 text-slate-300" />
          <p className="font-medium text-slate-700">{hasFilters ? 'Aucun mouvement ne correspond aux filtres.' : cfg.empty}</p>
          {!hasFilters && canWrite && <button className="btn-primary mt-4" onClick={() => setParam('nouveau', '1')}><Plus size={18} /> {cfg.newLabel}</button>}
        </div>
      ) : (
        <>
          <div className="card hidden overflow-hidden lg:block">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Produit</th>
                  <th className="px-4 py-3 text-right">Quantité</th>
                  <th className="px-4 py-3 text-right">Coût unit.</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3">{isEntry ? 'Fournisseur' : 'Motif'}</th>
                  <th className="px-4 py-3">Référence</th>
                  <th className="px-4 py-3">Par</th>
                  <th className="w-8" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((r) => (
                  <tr key={r.id} className="cursor-pointer hover:bg-slate-50" onClick={() => setDetail(r)}>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatDateTime(r.created_at)}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{r.products?.name}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums">{cfg.sign}{formatQty(r.quantity)} <span className="font-normal text-slate-500">{r.products?.unit}</span></td>
                    <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">{formatMoney(r.unit_cost ?? 0)}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">{formatMoney(r.quantity * (r.unit_cost ?? 0))}</td>
                    <td className="px-4 py-3 text-slate-600">{party(r)}</td>
                    <td className="px-4 py-3 text-slate-600">{r.reference || '—'}</td>
                    <td className="px-4 py-3 text-slate-500">{r.created_by ? authors[r.created_by]?.split(' ')[0] || '—' : '—'}</td>
                    <td className="pr-3 text-slate-400"><ChevronRight size={16} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="card divide-y divide-slate-100 lg:hidden">
            {visible.map((r) => (
              <li key={r.id}>
                <button className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50" onClick={() => setDetail(r)}>
                  <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${cfg.iconCls}`}><Icon size={16} /></div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-slate-900">{r.products?.name}</div>
                    <div className="truncate text-xs text-slate-500">{formatDateTime(r.created_at)} · {party(r)}{r.reference ? ` · ${r.reference}` : ''}</div>
                  </div>
                  <div className="text-right">
                    <div className="whitespace-nowrap text-sm font-semibold tabular-nums">{cfg.sign}{formatQty(r.quantity)} <span className="text-xs font-normal text-slate-500">{r.products?.unit}</span></div>
                    <div className="text-xs tabular-nums text-slate-500">{formatMoney(r.quantity * (r.unit_cost ?? 0))}</div>
                  </div>
                </button>
              </li>
            ))}
          </ul>
          {rows.length >= 500 && <p className="text-center text-xs text-slate-500">Affichage limité aux 500 derniers mouvements : réduisez la période pour voir plus précisément.</p>}
        </>
      )}

      {formOpen && (
        <MovementForm type={type} initialLines={initialLines}
          initialSupplierId={isEntry ? supplierFilter || undefined : undefined}
          onClose={() => setParam('nouveau', '')}
          onSaved={(n) => { notify(cfg.saved(n)); setParam('nouveau', ''); load() }} />
      )}
      {detail && <OperationDetail movement={detail} authors={authors} onClose={() => setDetail(null)} />}
    </div>
  )
}
