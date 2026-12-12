import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Wallet, ArrowDownToLine, ArrowUpFromLine, TriangleAlert, RefreshCw, Printer, Download, FileSpreadsheet, Loader2 } from 'lucide-react'
import { getReport, listMovementsForExport } from '../../services/reports'
import { translateDbError } from '../../lib/errors'
import { downloadCsv } from '../../lib/csv'
import { formatDateTime, formatMoney, formatNumber, formatQty } from '../../lib/format'
import { formatLongDate, presetRange, toISODate, type PeriodPreset } from '../../lib/dates'
import { useToast } from '../../components/Toast'
import StatCard from '../../components/StatCard'
import BarList from './BarList'
import DailyValueChart from './DailyValueChart'
import type { ReportData } from '../../types/database'
import { useSettings } from '../../hooks/useSettings'

const PRESETS: { value: Exclude<PeriodPreset, 'perso'>; label: string }[] = [
  { value: 'mois', label: 'Ce mois-ci' }, { value: 'mois-precedent', label: 'Mois dernier' },
  { value: '7j', label: '7 derniers jours' }, { value: '30j', label: '30 derniers jours' },
]

function Section({ title, subtitle, onExport, children, className = '' }: { title: string; subtitle?: string; onExport?: () => void; children: ReactNode; className?: string }) {
  return (
    <section className={`card p-5 print:break-inside-avoid ${className}`}>
      <div className="mb-4 flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold text-slate-900">{title}</h2>
          {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
        </div>
        {onExport && (
          <button className="no-print btn-ghost !px-2 !py-1 text-xs" onClick={onExport} title="Exporter en CSV (Excel)">
            <Download size={14} /> CSV
          </button>
        )}
      </div>
      {children}
    </section>
  )
}

export default function ReportsPage() {
  const { settings: { currency, restaurant_name: restaurantName } } = useSettings()
  const notify = useToast()
  const [params, setParams] = useSearchParams()
  const preset = (params.get('periode') ?? 'mois') as PeriodPreset
  const [defFrom, defTo] = presetRange(preset === 'perso' ? 'mois' : preset)
  const from = preset === 'perso' ? params.get('du') ?? defFrom : defFrom
  const to = preset === 'perso' ? params.get('au') ?? defTo : defTo

  const [data, setData] = useState<ReportData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)

  const load = useCallback(async () => {
    setLoading(true); setError(null)
    try { setData(await getReport(from, to)) } catch (e) { setError(translateDbError(e as Error)) } finally { setLoading(false) }
  }, [from, to])
  useEffect(() => { load() }, [load])

  const setPreset = (p: PeriodPreset) => setParams(p === 'perso' ? { periode: 'perso', du: from, au: to } : p === 'mois' ? {} : { periode: p }, { replace: true })
  const setCustom = (key: 'du' | 'au', value: string) => value && setParams({ periode: 'perso', du: from, au: to, [key]: value }, { replace: true })
  const suffix = `${from}_${to}`

  async function exportMovements() {
    setExporting(true)
    try {
      const rows = await listMovementsForExport(from, to)
      if (!rows.length) { notify('Aucun mouvement sur la période.', 'error'); return }
      downloadCsv(`mouvements_${suffix}.csv`, rows, [
        { label: 'Date', value: (r) => formatDateTime(r.created_at) },
        { label: 'Type', value: (r) => r.type === 'entree' ? 'Entrée' : r.type === 'sortie' ? 'Sortie' : 'Ajustement' },
        { label: 'Produit', value: (r) => r.products?.name },
        { label: 'Catégorie', value: (r) => r.products?.categories?.name ?? '' },
        { label: 'Quantité', value: (r) => Number(r.quantity) },
        { label: 'Unité', value: (r) => r.products?.unit },
        { label: `Coût unitaire (${currency})`, value: (r) => r.unit_cost === null ? null : Number(r.unit_cost) },
        { label: `Valeur (${currency})`, value: (r) => Number(r.quantity) * Number(r.unit_cost ?? 0) },
        { label: 'Fournisseur', value: (r) => r.suppliers?.name ?? '' },
        { label: 'Motif', value: (r) => r.reason },
        { label: 'Référence', value: (r) => r.reference },
        { label: 'Stock avant', value: (r) => r.quantity_before === null ? null : Number(r.quantity_before) },
        { label: 'Stock après', value: (r) => r.quantity_after === null ? null : Number(r.quantity_after) },
        { label: 'Note', value: (r) => r.note },
      ])
      notify(`${formatNumber(rows.length)} mouvement${rows.length > 1 ? 's exportés' : ' exporté'}.`)
    } catch (e) {
      notify(translateDbError(e as Error), 'error')
    } finally {
      setExporting(false)
    }
  }

  const t = data?.totals
  const lossRate = t && t.sorties_value > 0 ? (t.pertes_value / t.sorties_value) * 100 : 0

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="no-print flex flex-wrap items-center gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Rapports</h2>
          <p className="text-sm text-slate-500">Du {formatLongDate(from)} au {formatLongDate(to)}</p>
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          <button className="btn-secondary" onClick={exportMovements} disabled={exporting || loading}>
            {exporting ? <Loader2 size={16} className="animate-spin" /> : <FileSpreadsheet size={16} />} Exporter les mouvements
          </button>
          <button className="btn-secondary hidden sm:inline-flex" onClick={() => window.print()} disabled={!data}><Printer size={16} /> Imprimer</button>
        </div>
      </div>

      <div className="no-print card flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button key={p.value} onClick={() => setPreset(p.value)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${preset === p.value ? 'bg-brand-800 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
              {p.label}
            </button>
          ))}
          <button onClick={() => setPreset('perso')}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${preset === 'perso' ? 'bg-brand-800 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
            Personnalisée
          </button>
        </div>
        {preset === 'perso' && (
          <div className="flex items-center gap-2 lg:ml-auto">
            <input type="date" className="input !py-2" value={from} max={to} onChange={(e) => setCustom('du', e.target.value)} aria-label="Date de début" />
            <span className="text-sm text-slate-500">au</span>
            <input type="date" className="input !py-2" value={to} min={from} max={toISODate(new Date())} onChange={(e) => setCustom('au', e.target.value)} aria-label="Date de fin" />
          </div>
        )}
      </div>

      <div className="print-only hidden">
        <h1 className="text-xl font-bold">{restaurantName} – Rapport de stock</h1>
        <p className="mb-2 text-sm">Période du {formatLongDate(from)} au {formatLongDate(to)} · édité le {formatDateTime(new Date().toISOString())}</p>
      </div>

      {error ? (
        <div className="card p-6 text-center">
          <p className="text-sm text-red-700">{error}</p>
          <button className="btn-secondary mt-3" onClick={load}><RefreshCw size={16} /> Réessayer</button>
        </div>
      ) : !data || !t ? (
        <div className="grid animate-pulse gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="card h-24" />)}</div>
      ) : (
        <div className={`space-y-5 transition-opacity ${loading ? 'opacity-60' : ''}`}>
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Valeur actuelle du stock" value={formatMoney(data.stock_value)} icon={Wallet} tone="brand" hint="Aujourd'hui, au coût moyen" />
            <StatCard label="Achats de la période" value={formatMoney(t.entrees_value)} icon={ArrowDownToLine} tone="neutral"
              hint={`${formatNumber(t.entrees_ops)} réception${t.entrees_ops > 1 ? 's' : ''}${t.initial_value ? ` · stock initial de ${formatMoney(t.initial_value)} non compté` : ''}`} />
            <StatCard label="Consommation" value={formatMoney(t.sorties_value)} icon={ArrowUpFromLine} tone="neutral"
              hint={`${formatNumber(t.sorties_ops)} sortie${t.sorties_ops > 1 ? 's' : ''}, pertes comprises`} />
            <StatCard label="Pertes" value={formatMoney(t.pertes_value)} icon={TriangleAlert} tone={lossRate > 5 ? 'critical' : 'warning'}
              hint={`${formatNumber(lossRate, 1)} % de la consommation`} />
          </section>

          <Section title="Achats et consommation par jour" subtitle={`Valeur en ${currency}`}
            onExport={() => downloadCsv(`achats_consommation_${suffix}.csv`, data.daily, [
              { label: 'Jour', value: (d) => d.day }, { label: `Achats (${currency})`, value: (d) => d.entrees }, { label: `Consommation (${currency})`, value: (d) => d.sorties },
            ])}>
            <DailyValueChart data={data.daily} />
          </Section>

          <div className="grid gap-5 lg:grid-cols-2">
            <Section title="Consommation par catégorie" subtitle="Valeur des sorties"
              onExport={() => downloadCsv(`consommation_categories_${suffix}.csv`, data.by_category, [
                { label: 'Catégorie', value: (r) => r.name }, { label: `Valeur (${currency})`, value: (r) => r.value }, { label: 'Lignes', value: (r) => r.lines },
              ])}>
              <BarList rows={data.by_category} empty="Aucune sortie sur la période." />
            </Section>
            <Section title="Sorties par motif" subtitle={`Pertes : ${data.loss_reasons.join(', ')}`}
              onExport={() => downloadCsv(`sorties_motifs_${suffix}.csv`, data.by_reason, [
                { label: 'Motif', value: (r) => r.name }, { label: `Valeur (${currency})`, value: (r) => r.value }, { label: 'Lignes', value: (r) => r.lines }, { label: 'Perte', value: (r) => r.is_loss ? 'oui' : 'non' },
              ])}>
              <BarList rows={data.by_reason.map((r) => ({ ...r, color: r.is_loss ? '#ea580c' : '#166534' }))} badge={(r) => r.is_loss ? 'perte' : null}
                detail={(r) => `${r.lines} ligne${(r.lines ?? 0) > 1 ? 's' : ''}`} empty="Aucune sortie sur la période." />
            </Section>
          </div>

          <Section title="Produits les plus consommés" subtitle="15 premiers, par valeur"
            onExport={() => downloadCsv(`produits_consommes_${suffix}.csv`, data.top_products, [
              { label: 'Produit', value: (r) => r.name }, { label: 'Catégorie', value: (r) => r.category }, { label: 'Quantité', value: (r) => r.quantity },
              { label: 'Unité', value: (r) => r.unit }, { label: `Valeur (${currency})`, value: (r) => r.value }, { label: `Dont pertes (${currency})`, value: (r) => r.loss_value ?? 0 },
            ])}>
            {data.top_products.length === 0 ? <p className="py-8 text-center text-sm text-slate-400">Aucune sortie sur la période.</p> : (
              <div className="-mx-5 overflow-x-auto">
                <table className="w-full min-w-[560px] text-sm">
                  <thead className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <tr className="border-b border-slate-100">
                      <th className="px-5 py-2 w-8">#</th><th className="px-2 py-2">Produit</th><th className="px-2 py-2 text-right">Quantité</th>
                      <th className="px-2 py-2 text-right">Valeur</th><th className="px-2 py-2 text-right">Dont pertes</th><th className="px-5 py-2 text-right">Part</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.top_products.map((p, i) => (
                      <tr key={p.id}>
                        <td className="px-5 py-2 tabular-nums text-slate-400">{i + 1}</td>
                        <td className="px-2 py-2"><div className="font-medium text-slate-900">{p.name}</div><div className="text-xs text-slate-500">{p.category}</div></td>
                        <td className="whitespace-nowrap px-2 py-2 text-right tabular-nums">{formatQty(p.quantity)} {p.unit}</td>
                        <td className="whitespace-nowrap px-2 py-2 text-right font-semibold tabular-nums">{formatMoney(p.value)}</td>
                        <td className={`whitespace-nowrap px-2 py-2 text-right tabular-nums ${p.loss_value ? 'text-orange-700' : 'text-slate-400'}`}>{p.loss_value ? formatMoney(p.loss_value) : '—'}</td>
                        <td className="px-5 py-2 text-right tabular-nums text-slate-500">{t.sorties_value ? formatNumber((p.value / t.sorties_value) * 100, 1) : 0} %</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>

          <div className="grid gap-5 lg:grid-cols-2">
            <Section title="Achats par fournisseur" subtitle="Hors stock initial"
              onExport={() => downloadCsv(`achats_fournisseurs_${suffix}.csv`, data.by_supplier, [
                { label: 'Fournisseur', value: (r) => r.name }, { label: `Valeur (${currency})`, value: (r) => r.value }, { label: 'Réceptions', value: (r) => r.deliveries }, { label: 'Lignes', value: (r) => r.lines },
              ])}>
              <BarList rows={data.by_supplier} detail={(r) => {
                const s = data.by_supplier.find((x) => x.name === r.name)
                return s ? `${s.deliveries} réception${s.deliveries > 1 ? 's' : ''}` : null
              }} empty="Aucun achat sur la période." />
            </Section>
            <Section title="Valeur du stock par catégorie" subtitle="Aujourd'hui"
              onExport={() => downloadCsv(`stock_categories_${toISODate(new Date())}.csv`, data.stock_by_category, [
                { label: 'Catégorie', value: (r) => r.name }, { label: `Valeur (${currency})`, value: (r) => r.value }, { label: 'Produits', value: (r) => r.products },
              ])}>
              <BarList rows={data.stock_by_category} detail={(r) => `${r.products} produit${(r.products ?? 0) > 1 ? 's' : ''}`} empty="Aucun produit en stock." />
            </Section>
          </div>

          <p className="text-xs text-slate-500">
            Toutes les valeurs sont calculées au coût unitaire enregistré sur chaque mouvement (coût moyen pondéré pour les sorties).
            Les fichiers CSV s'ouvrent directement dans Excel.
          </p>
        </div>
      )}
    </div>
  )
}
