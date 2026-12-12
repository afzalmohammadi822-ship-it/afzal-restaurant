import { formatMoney } from '../../lib/format'
import type { ReportBar } from '../../types/database'

interface Props {
  rows: ReportBar[]
  total?: number
  defaultColor?: string
  detail?: (row: ReportBar) => string | null
  badge?: (row: ReportBar) => string | null
  empty: string
}

/** Barres horizontales avec libellé et valeur toujours visibles (lisible sans couleur, imprimable). */
export default function BarList({ rows, total, defaultColor = '#166534', detail, badge, empty }: Props) {
  if (!rows.length) return <p className="py-8 text-center text-sm text-slate-400">{empty}</p>
  const max = Math.max(...rows.map((r) => r.value), 1)
  const sum = total ?? rows.reduce((s, r) => s + r.value, 0)
  return (
    <ul className="space-y-3">
      {rows.map((r) => {
        const pct = sum > 0 ? Math.round((r.value / sum) * 100) : 0
        const extra = detail?.(r)
        const b = badge?.(r)
        return (
          <li key={r.name} title={`${r.name} : ${formatMoney(r.value)} (${pct} %)`}>
            <div className="mb-1 flex items-baseline gap-2 text-sm">
              <span className="truncate font-medium text-slate-800">{r.name}</span>
              {b && <span className="rounded-full bg-orange-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-orange-800 ring-1 ring-orange-200">{b}</span>}
              <span className="ml-auto whitespace-nowrap font-semibold tabular-nums text-slate-900">{formatMoney(r.value)}</span>
              <span className="w-10 text-right text-xs tabular-nums text-slate-500">{pct} %</span>
            </div>
            <div className="h-2 rounded-full bg-slate-100">
              <div className="h-2 rounded-full" style={{ width: `${Math.max((r.value / max) * 100, 1.5)}%`, background: r.color || defaultColor }} />
            </div>
            {extra && <div className="mt-0.5 text-xs text-slate-500">{extra}</div>}
          </li>
        )
      })}
    </ul>
  )
}
