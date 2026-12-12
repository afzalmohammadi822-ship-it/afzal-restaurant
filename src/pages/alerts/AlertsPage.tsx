import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  XCircle, AlertTriangle, Clock, Info, CheckCircle2, RefreshCw, ListOrdered, Truck, Copy, Printer, Phone, ArrowDownToLine,
} from 'lucide-react'
import { listStockAlerts, getAlertHorizon } from '../../services/alerts'
import { translateDbError } from '../../lib/errors'
import { formatDateTime, formatMoney, formatNumber, formatQty } from '../../lib/format'
import { usePermissions } from '../../hooks/usePermissions'
import { useToast } from '../../components/Toast'
import StatusBadge from '../../components/StatusBadge'
import type { AlertLevel, StockAlert } from '../../types/database'
import { useSettings } from '../../hooks/useSettings'

const LEVELS: { value: AlertLevel; label: string; icon: typeof XCircle; tone: string; hint: string }[] = [
  { value: 'rupture', label: 'En rupture', icon: XCircle, tone: 'bg-red-50 text-red-700', hint: 'Quantité à zéro' },
  { value: 'faible', label: 'Stock faible', icon: AlertTriangle, tone: 'bg-amber-50 text-amber-700', hint: 'Sous le seuil d\'alerte' },
  { value: 'bientot', label: 'Bientôt épuisés', icon: Clock, tone: 'bg-sky-50 text-sky-700', hint: 'Au rythme actuel' },
]
const PRIORITY: Record<AlertLevel, number> = { rupture: 0, faible: 1, bientot: 2 }

const daysLabel = (d: number | null) => d === null ? 'Pas de consommation récente' : d < 1 ? 'Moins d\'un jour' : `≈ ${formatQty(Math.floor(d))} jour${d >= 2 ? 's' : ''}`

export default function AlertsPage() {
  const { canWrite } = usePermissions()
  const { settings: { restaurant_name: restaurantName, reorder_target_factor: factor, consumption_window_days: windowDays } } = useSettings()
  const notify = useToast()
  const [rows, setRows] = useState<StockAlert[]>([])
  const [horizon, setHorizon] = useState(3)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [levelFilter, setLevelFilter] = useState<AlertLevel | ''>('')
  const [view, setView] = useState<'priorite' | 'fournisseur'>('priorite')

  const load = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const [a, h] = await Promise.all([listStockAlerts(), getAlertHorizon()])
      setRows(a); setHorizon(h)
    } catch (e) {
      setError(translateDbError(e as Error))
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => { load() }, [load])

  const alerts = useMemo(() => rows.filter((r) => r.level).sort((a, b) =>
    PRIORITY[a.level!] - PRIORITY[b.level!] || (a.days_left ?? Infinity) - (b.days_left ?? Infinity) || a.name.localeCompare(b.name, 'fr')), [rows])
  const visible = levelFilter ? alerts.filter((a) => a.level === levelFilter) : alerts
  const withoutThreshold = rows.filter((r) => Number(r.min_threshold) === 0)
  const counts = Object.fromEntries(LEVELS.map((l) => [l.value, alerts.filter((a) => a.level === l.value).length])) as Record<AlertLevel, number>

  const bySupplier = useMemo(() => {
    const groups = new Map<string, { id: string | null; name: string; phone: string | null; items: StockAlert[] }>()
    for (const a of visible) {
      const key = a.supplier_id ?? '—'
      if (!groups.has(key)) groups.set(key, { id: a.supplier_id, name: a.supplier_name ?? 'Sans fournisseur principal', phone: a.supplier_phone, items: [] })
      groups.get(key)!.items.push(a)
    }
    return [...groups.values()].sort((a, b) => (a.id ? 0 : 1) - (b.id ? 0 : 1) || a.name.localeCompare(b.name, 'fr'))
  }, [visible])

  const receiveLink = (items: StockAlert[], supplierId?: string | null) => {
    const produits = items.map((i) => `${i.id}:${i.suggested_qty > 0 ? i.suggested_qty : ''}`).join(',')
    return `/entrees?nouveau=1&produits=${produits}${supplierId ? `&fournisseur=${supplierId}` : ''}`
  }

  async function copyOrder(group: { name: string; items: StockAlert[] }) {
    const lines = group.items.filter((i) => i.suggested_qty > 0).map((i) => `- ${i.name} : ${formatQty(i.suggested_qty)} ${i.unit}`)
    const text = `Bonjour,\nCommande ${restaurantName} :\n${lines.join('\n')}\nMerci.`
    try {
      await navigator.clipboard.writeText(text)
      notify(`Liste pour « ${group.name} » copiée. Collez-la dans WhatsApp, un SMS ou un email.`)
    } catch {
      notify('Copie impossible sur cet appareil.', 'error')
    }
  }

  const stockCell = (a: StockAlert) => (
    <>
      <span className="font-semibold tabular-nums text-slate-900">{formatQty(a.quantity)}</span>
      <span className="text-slate-500"> / {formatQty(a.min_threshold)} {a.unit}</span>
    </>
  )

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="no-print flex flex-wrap items-center gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Alertes de stock</h2>
          <p className="text-sm text-slate-500">Produits à réapprovisionner, du plus urgent au moins urgent.</p>
        </div>
        <div className="ml-auto flex gap-2">
          <button className="btn-secondary" onClick={load} disabled={loading}><RefreshCw size={16} className={loading ? 'animate-spin' : ''} /> Actualiser</button>
          <button className="btn-secondary hidden sm:inline-flex" onClick={() => window.print()} disabled={!alerts.length}><Printer size={16} /> Imprimer</button>
        </div>
      </div>

      <section className="no-print grid grid-cols-3 gap-2 sm:gap-3">
        {LEVELS.map((l) => (
          <button key={l.value} onClick={() => setLevelFilter(levelFilter === l.value ? '' : l.value)} aria-pressed={levelFilter === l.value}
            className={`card flex flex-col items-start gap-2 p-3 text-left transition sm:flex-row sm:items-center sm:gap-4 sm:p-4 hover:border-slate-300 ${levelFilter === l.value ? 'ring-2 ring-brand-700' : ''}`}>
            <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl sm:h-11 sm:w-11 ${l.tone}`}><l.icon size={20} /></div>
            <div>
              <div className="text-xs font-medium leading-tight text-slate-500 sm:text-sm">{l.label}</div>
              <div className="text-2xl font-bold tabular-nums text-slate-900">{counts[l.value]}</div>
              <div className="hidden text-xs text-slate-500 sm:block">{l.value === 'bientot' ? `Moins de ${horizon} jours de stock` : l.hint}</div>
            </div>
          </button>
        ))}
      </section>

      {withoutThreshold.length > 0 && (
        <div className="no-print flex items-start gap-3 rounded-2xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-900">
          <Info size={18} className="mt-0.5 shrink-0" />
          <p>
            <b>{withoutThreshold.length} produit{withoutThreshold.length > 1 ? 's n\'ont' : ' n\'a'} pas de seuil d'alerte</b> ({withoutThreshold.slice(0, 3).map((p) => p.name).join(', ')}{withoutThreshold.length > 3 ? '…' : ''}).
            {' '}Sans seuil, seule la rupture est signalée. <Link to="/produits" className="font-semibold underline">Définir les seuils</Link>
          </p>
        </div>
      )}

      <div className="no-print flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-xl bg-slate-100 p-1">
          {([['priorite', 'Par priorité', ListOrdered], ['fournisseur', 'Par fournisseur', Truck]] as const).map(([v, label, Icon]) => (
            <button key={v} onClick={() => setView(v)}
              className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-semibold transition ${view === v ? 'bg-white text-brand-800 shadow-sm' : 'text-slate-600'}`}>
              <Icon size={16} /> {label}
            </button>
          ))}
        </div>
        {levelFilter && <button className="btn-ghost !py-1 text-xs" onClick={() => setLevelFilter('')}>Afficher toutes les alertes</button>}
      </div>

      <div className="print-only hidden">
        <h1 className="text-xl font-bold">{restaurantName} – Produits à réapprovisionner</h1>
        <p className="mb-4 text-sm">Édité le {formatDateTime(new Date().toISOString())}</p>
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
          <CheckCircle2 size={40} className="mb-3 text-brand-600" />
          <p className="font-semibold text-slate-800">{alerts.length ? 'Aucune alerte de ce type.' : 'Aucune alerte : tout le stock est au-dessus des seuils.'}</p>
          <p className="mt-1 text-sm text-slate-500">Les alertes se mettent à jour à chaque entrée et sortie de stock.</p>
        </div>
      ) : view === 'priorite' ? (
        <>
          <div className="card hidden overflow-hidden lg:block print:block">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Produit</th>
                  <th className="px-4 py-3">Alerte</th>
                  <th className="px-4 py-3 text-right">Stock / seuil</th>
                  <th className="px-4 py-3 text-right">Conso. / jour</th>
                  <th className="px-4 py-3">Stock restant</th>
                  <th className="px-4 py-3 text-right">À commander</th>
                  <th className="px-4 py-3">Fournisseur</th>
                  <th className="no-print px-4 py-3"><span className="sr-only">Action</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{a.name}</div>
                      <div className="flex items-center gap-1.5 text-xs text-slate-500">
                        {a.category_name && <span className="h-2 w-2 rounded-full" style={{ background: a.category_color ?? '#14532d' }} />}
                        {a.category_name ?? 'Sans catégorie'}
                      </div>
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={a.level!} /></td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">{stockCell(a)}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-600">{a.avg_daily_out > 0 ? `${formatQty(a.avg_daily_out)} ${a.unit}` : '—'}</td>
                    <td className="px-4 py-3 text-slate-600">{a.level === 'rupture' ? <span className="font-medium text-red-700">Épuisé</span> : daysLabel(a.days_left)}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums text-slate-900">
                      {a.suggested_qty > 0 ? `${formatQty(a.suggested_qty)} ${a.unit}` : '—'}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{a.supplier_name ?? '—'}</td>
                    <td className="no-print px-3 py-2 text-right">
                      {canWrite && <Link to={receiveLink([a], a.supplier_id)} className="btn-ghost !px-2.5 text-brand-700"><ArrowDownToLine size={16} /> Réceptionner</Link>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:hidden print:hidden">
            {visible.map((a) => (
              <div key={a.id} className="card p-4">
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold text-slate-900">{a.name}</div>
                    <div className="text-xs text-slate-500">{a.category_name ?? 'Sans catégorie'}{a.supplier_name ? ` · ${a.supplier_name}` : ''}</div>
                  </div>
                  <StatusBadge status={a.level!} />
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-center text-sm">
                  <div><div className="text-[11px] text-slate-500">Stock / seuil</div><div className="tabular-nums">{stockCell(a)}</div></div>
                  <div><div className="text-[11px] text-slate-500">Restant</div><div>{a.level === 'rupture' ? <span className="text-red-700">Épuisé</span> : a.days_left === null ? '—' : daysLabel(a.days_left).replace('Pas de consommation récente', '—')}</div></div>
                  <div><div className="text-[11px] text-slate-500">À commander</div><div className="font-semibold tabular-nums">{a.suggested_qty > 0 ? `${formatQty(a.suggested_qty)} ${a.unit}` : '—'}</div></div>
                </div>
                {canWrite && (
                  <div className="mt-2 flex justify-end">
                    <Link to={receiveLink([a], a.supplier_id)} className="btn-ghost !px-2.5 text-brand-700"><ArrowDownToLine size={16} /> Réceptionner</Link>
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2 print:grid-cols-1">
          {bySupplier.map((g) => {
            const estimate = g.items.reduce((s, i) => s + i.suggested_qty * i.unit_cost, 0)
            return (
              <div key={g.id ?? 'none'} className="card flex flex-col p-5 print:break-inside-avoid">
                <div className="mb-3 flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><Truck size={18} /></div>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate font-semibold text-slate-900">{g.name}</h3>
                    <p className="text-xs text-slate-500">{g.items.length} produit{g.items.length > 1 ? 's' : ''} · estimation {formatMoney(estimate)}</p>
                  </div>
                  {g.phone && <a href={`tel:${g.phone.replace(/\s/g, '')}`} className="no-print btn-ghost !p-2" title={`Appeler ${g.phone}`} aria-label={`Appeler ${g.name}`}><Phone size={16} /></a>}
                </div>
                <ul className="flex-1 divide-y divide-slate-100">
                  {g.items.map((i) => (
                    <li key={i.id} className="flex items-center gap-3 py-2">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium text-slate-800">{i.name}</div>
                        <div className="text-xs text-slate-500">Stock {formatQty(i.quantity)} / seuil {formatQty(i.min_threshold)} {i.unit}</div>
                      </div>
                      <StatusBadge status={i.level!} />
                      <div className="w-24 text-right text-sm font-semibold tabular-nums">{i.suggested_qty > 0 ? `${formatQty(i.suggested_qty)} ${i.unit}` : '—'}</div>
                    </li>
                  ))}
                </ul>
                <div className="no-print mt-3 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
                  <button className="btn-secondary !py-2" onClick={() => copyOrder(g)}><Copy size={16} /> Copier la liste</button>
                  {canWrite && <Link to={receiveLink(g.items, g.id)} className="btn-primary !py-2"><ArrowDownToLine size={16} /> Réceptionner</Link>}
                </div>
              </div>
            )
          })}
        </div>
      )}

      <p className="no-print text-xs text-slate-500">
        Quantité à commander suggérée : de quoi revenir à {formatNumber(factor, 1)} × le seuil d'alerte et couvrir au moins {formatNumber(horizon * factor, 1)} jours de consommation (moyenne des {windowDays} derniers jours). Réglable dans <Link to="/parametres?onglet=alertes" className="text-brand-700 underline">Paramètres › Alertes</Link>.
        Les suggestions sont indicatives.
      </p>
    </div>
  )
}
