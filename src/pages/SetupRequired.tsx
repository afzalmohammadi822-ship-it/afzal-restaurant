import { ChefHat } from 'lucide-react'

export default function SetupRequired() {
  return (
    <div className="flex min-h-full items-center justify-center p-6">
      <div className="card w-full max-w-xl p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-800 text-white"><ChefHat size={22} /></div>
          <div className="text-lg font-bold text-brand-800">AFZAL RESTAURANT</div>
        </div>
        <h1 className="text-xl font-bold text-slate-900">Configuration Supabase requise</h1>
        <p className="mt-2 text-sm text-slate-600">L'application a besoin d'une base Supabase pour enregistrer les données.</p>
        <ol className="mt-5 list-decimal space-y-2 pl-5 text-sm text-slate-700">
          <li>Créez un projet sur supabase.com.</li>
          <li>Dans <b>SQL Editor</b>, exécutez <code className="rounded bg-slate-100 px-1">supabase/migrations/0001_schema_initial.sql</code>.</li>
          <li>Copiez <code className="rounded bg-slate-100 px-1">.env.example</code> en <code className="rounded bg-slate-100 px-1">.env</code> et renseignez l'URL et la clé <i>anon</i> (Project Settings › API).</li>
          <li>Redémarrez l'application (<code className="rounded bg-slate-100 px-1">npm run dev</code>).</li>
        </ol>
      </div>
    </div>
  )
}
