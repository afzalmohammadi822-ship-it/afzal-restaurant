import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from 'recharts'
import { formatMoney, formatShortDate } from '../../lib/format'
import type { ReportData } from '../../types/database'

// Même palette validée que le tableau de bord (vert = entrées, orange = sorties)
const SERIES = [
  { key: 'entrees', label: 'Achats', color: '#166534' },
  { key: 'sorties', label: 'Consommation', color: '#ea580c' },
] as const

const compact = (v: number) => new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 }).format(v)

function Tip({ active, payload, label }: TooltipContentProps) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg">
      <div className="mb-1 font-semibold text-slate-900">{formatShortDate(String(label))}</div>
      {SERIES.map((s) => (
        <div key={s.key} className="flex items-center gap-2 text-slate-600">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
          <span className="flex-1">{s.label}</span>
          <span className="font-semibold tabular-nums text-slate-900">{formatMoney(Number(payload.find((p) => p.dataKey === s.key)?.value ?? 0))}</span>
        </div>
      ))}
    </div>
  )
}

export default function DailyValueChart({ data }: { data: ReportData['daily'] }) {
  const hasData = data.some((d) => d.entrees > 0 || d.sorties > 0)
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-4">
        {SERIES.map((s) => (
          <span key={s.key} className="flex items-center gap-2 text-xs text-slate-600">
            <span className="h-3 w-3 rounded-sm" style={{ background: s.color }} /> {s.label}
          </span>
        ))}
      </div>
      {!hasData ? (
        <p className="flex h-56 items-center justify-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-400">Aucun mouvement sur la période.</p>
      ) : (
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} barGap={2} barCategoryGap="20%" margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#e2e8f0" />
              <XAxis dataKey="day" tickFormatter={formatShortDate} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} minTickGap={24} />
              <YAxis tickFormatter={compact} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} width={44} />
              <Tooltip content={Tip} cursor={{ fill: '#f1f5f9' }} />
              {SERIES.map((s) => <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} radius={[4, 4, 0, 0]} maxBarSize={14} />)}
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  )
}
