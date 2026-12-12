import { useSearchParams } from 'react-router-dom'
import { BellRing, Building2, History, ListChecks, UserCircle, Users } from 'lucide-react'
import GeneralTab from './GeneralTab'
import AlertsTab from './AlertsTab'
import ReasonsTab from './ReasonsTab'
import UsersTab from './UsersTab'
import HistoryTab from './HistoryTab'
import AccountTab from './AccountTab'

const TABS = [
  { id: 'etablissement', label: 'Établissement', icon: Building2, element: <GeneralTab /> },
  { id: 'alertes', label: 'Alertes', icon: BellRing, element: <AlertsTab /> },
  { id: 'motifs', label: 'Motifs de sortie', icon: ListChecks, element: <ReasonsTab /> },
  { id: 'utilisateurs', label: 'Utilisateurs', icon: Users, element: <UsersTab /> },
  { id: 'historique', label: 'Historique', icon: History, element: <HistoryTab /> },
  { id: 'compte', label: 'Mon compte', icon: UserCircle, element: <AccountTab /> },
] as const

export default function SettingsPage() {
  const [params, setParams] = useSearchParams()
  const current = TABS.find((t) => t.id === params.get('onglet')) ?? TABS[0]

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-slate-900">Paramètres</h2>
        <p className="text-sm text-slate-500">Établissement, alertes, motifs, utilisateurs et historique des modifications.</p>
      </div>
      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0" role="tablist" aria-label="Sections des paramètres">
        <div className="flex w-max gap-1 rounded-xl bg-white p-1 shadow-sm ring-1 ring-slate-200">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" role="tab" aria-selected={current.id === id}
              onClick={() => setParams(id === 'etablissement' ? {} : { onglet: id }, { replace: true })}
              className={`flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition ${
                current.id === id ? 'bg-brand-800 text-white' : 'text-slate-600 hover:bg-brand-50 hover:text-brand-800'}`}>
              <Icon size={16} /> {label}
            </button>
          ))}
        </div>
      </div>
      <div role="tabpanel" key={current.id}>{current.element}</div>
    </div>
  )
}
