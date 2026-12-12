import { AlertTriangle, CheckCircle2, Clock, XCircle } from 'lucide-react'
import type { AlertLevel, StockStatus } from '../types/database'

const CONFIG = {
  disponible: { label: 'Disponible', icon: CheckCircle2, cls: 'bg-brand-50 text-brand-700 ring-brand-200' },
  faible: { label: 'Stock faible', icon: AlertTriangle, cls: 'bg-amber-50 text-amber-800 ring-amber-200' },
  rupture: { label: 'Rupture', icon: XCircle, cls: 'bg-red-50 text-red-700 ring-red-200' },
  bientot: { label: 'Bientôt épuisé', icon: Clock, cls: 'bg-sky-50 text-sky-800 ring-sky-200' },
}

export default function StatusBadge({ status }: { status: StockStatus | AlertLevel }) {
  const { label, icon: Icon, cls } = CONFIG[status]
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${cls}`}>
      <Icon size={12} /> {label}
    </span>
  )
}
