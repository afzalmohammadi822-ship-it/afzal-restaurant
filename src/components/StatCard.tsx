import type { LucideIcon } from 'lucide-react'

interface Props {
  label: string
  value: string
  icon: LucideIcon
  hint?: string
  tone?: 'brand' | 'neutral' | 'warning' | 'critical'
}

const TONES = {
  brand: 'bg-brand-50 text-brand-700',
  neutral: 'bg-slate-100 text-slate-600',
  warning: 'bg-amber-50 text-amber-700',
  critical: 'bg-red-50 text-red-700',
}

export default function StatCard({ label, value, icon: Icon, hint, tone = 'neutral' }: Props) {
  return (
    <div className="card flex items-start gap-4 p-5 xl:flex-col xl:gap-3">
      <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${TONES[tone]}`}>
        <Icon size={22} />
      </div>
      <div className="min-w-0">
        <div className="text-sm font-medium text-slate-500">{label}</div>
        <div className="mt-1 whitespace-nowrap text-2xl xl:text-xl 2xl:text-2xl font-bold tabular-nums text-slate-900">{value}</div>
        {hint && <div className="mt-0.5 text-xs text-slate-500">{hint}</div>}
      </div>
    </div>
  )
}
