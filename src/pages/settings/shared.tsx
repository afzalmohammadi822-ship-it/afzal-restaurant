import type { ReactNode } from 'react'
import { Lock } from 'lucide-react'

export function Section({ title, description, children, footer }: { title: string; description?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <section className="card">
      <div className="border-b border-slate-100 px-5 py-4">
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
      </div>
      <div className="p-5">{children}</div>
      {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 px-5 py-3">{footer}</div>}
    </section>
  )
}

export function ReadOnlyNotice() {
  return (
    <div className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
      <Lock size={16} className="mt-0.5 shrink-0" />
      Consultation uniquement : seul un administrateur peut modifier ces paramètres.
    </div>
  )
}

export function ErrorBox({ message }: { message: string | null }) {
  if (!message) return null
  return <div className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{message}</div>
}

export const ROLE_LABELS = { admin: 'Administrateur', gestionnaire: 'Gestionnaire', lecteur: 'Lecteur' } as const
export const ROLE_HELP = {
  admin: 'Tout faire, y compris les paramètres, les rôles et les suppressions.',
  gestionnaire: 'Gérer produits, catégories, fournisseurs, entrées et sorties.',
  lecteur: 'Consulter uniquement (aucune modification).',
} as const
