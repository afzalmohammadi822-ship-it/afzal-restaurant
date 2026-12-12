import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from 'recharts'
import { Table2, BarChart3 } from 'lucide-react'
import type { DailyMovement } from '../types/database'
import { formatQty, formatShortDate } from '../lib/format'

// Palette validée (scripts dataviz) : séparation suffisante y compris pour les daltoniens.
const SERIES = [
  { key: 'entrees', label: 'Entrées', color: '#166534' },
  { key: 'sorties', label: 'Sorties', color: '#ea580c' },
] as const

function ChartTooltip({ active, payload, label }: TooltipContentProps) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg">
      <div className="mb-1 font-semibold text-slate-900">{formatShortDate(String(label))}</div>
      {SERIES.map((s) => {
        const item = payload.find((p) => p.dataKey === s.key)
        return (
          <div key={s.key} className="flex items-center gap-2 text-slate-600">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
            <span className="flex-1">{s.label}</span>
            <span className="font-semibold tabular-nums text-slate-900">{formatQty(Number(item?.value ?? 0))}</span>
          </div>
        )
      })}
    </div>
  )
}

export default function MovementsChart({ data }: { data: DailyMovement[] }) {
  const [view, setView] = useState<'chart' | 'table'>('chart')
  const hasData = data.some((d) => d.entrees > 0 || d.sorties > 0)
  const totals = SERIES.map((s) => ({ ...s, total: data.reduce((sum, d) => sum + d[s.key], 0) }))

  return (
    <div className="card p-5">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div>
          <h2 className="font-semibold text-slate-900">Mouvements de stock</h2>
          <p className="text-xs text-slate-500">Quantités cumulées par jour – {data.length} derniers jours</p>
        </div>
        <div className="ml-auto flex items-center gap-4">
          {totals.map((s) => (
            <div key={s.key} className="flex items-center gap-2 text-xs text-slate-600">
              <span className="h-3 w-3 rounded-sm" style={{ background: s.color }} />
              {s.label} <span className="font-semibold tabular-nums text-slate-900">{formatQty(s.total)}</span>
            </div>
          ))}
          <button className="btn-ghost !p-1.5" onClick={() => setView(view === 'chart' ? 'table' : 'chart')}
            title={view === 'chart' ? 'Afficher le tableau' : 'Afficher le graphique'}>
            {view === 'chart' ? <Table2 size={16} /> : <BarChart3 size={16} />}
          </button>
        </div>
      </div>

      {!hasData ? (
        <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 text-center">
          <BarChart3 className="mb-2 text-slate-300" size={32} />
          <p className="text-sm font-medium text-slate-600">Aucun mouvement sur la période</p>
          <p className="text-xs text-slate-400">Le graphique se remplira dès les premières entrées et sorties enregistrées.</p>
        </div>
      ) : view === 'chart' ? (
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} barGap={2} barCategoryGap="20%" margin={{ top: 4, right: 4, left: -16, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#e2e8f0" />
              <XAxis dataKey="day" tickFormatter={formatShortDate} tick={{ fontSize: 11, fill: '#64748b' }}
                axisLine={false} tickLine={false} minTickGap={24} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} allowDecimals={false} />
              <Tooltip content={ChartTooltip} cursor={{ fill: '#f1f5f9' }} />
              {SERIES.map((s) => (
                <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} radius={[4, 4, 0, 0]} maxBarSize={14} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="max-h-64 overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-white text-left text-xs text-slate-500">
              <tr><th className="py-2">Jour</th><th className="py-2 text-right">Entrées</th><th className="py-2 text-right">Sorties</th></tr>
            </thead>
            <tbody>
              {[...data].reverse().map((d) => (
                <tr key={d.day} className="border-t border-slate-100">
                  <td className="py-1.5">{formatShortDate(d.day)}</td>
                  <td className="py-1.5 text-right tabular-nums">{formatQty(d.entrees)}</td>
                  <td className="py-1.5 text-right tabular-nums">{formatQty(d.sorties)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
