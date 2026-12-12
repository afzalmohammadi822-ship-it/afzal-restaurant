import { Link } from 'react-router-dom'
import { Hammer, ArrowLeft } from 'lucide-react'
import type { NavItem } from '../navigation'

export default function ComingSoon({ item }: { item: NavItem }) {
  const Icon = item.icon
  return (
    <div className="mx-auto max-w-2xl">
      <div className="card p-8 text-center sm:p-12">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
          <Icon size={30} />
        </div>
        <h2 className="text-xl font-bold text-slate-900">{item.label}</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">{item.description}</p>
        <div className="mx-auto mt-6 inline-flex items-center gap-2 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
          <Hammer size={14} /> Module en cours de développement
        </div>
        <p className="mx-auto mt-4 max-w-md text-xs text-slate-400">
          La structure de données de ce module est déjà en place dans Supabase.
          L'interface sera livrée dans une prochaine étape.
        </p>
        <Link to="/" className="btn-ghost mt-6"><ArrowLeft size={16} /> Retour au tableau de bord</Link>
      </div>
    </div>
  )
}
