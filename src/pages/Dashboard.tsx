import { Link } from 'react-router-dom'
import {
  Package, Wallet, CheckCircle2, AlertTriangle, XCircle, ArrowDownToLine, ArrowUpFromLine, RefreshCw, BellRing,
} from 'lucide-react'
import { useDashboard } from '../hooks/useDashboard'
import StatCard from '../components/StatCard'
import StatusBadge from '../components/StatusBadge'
import MovementsChart from '../components/MovementsChart'
import { formatDateTime, formatMoney, formatNumber, formatQty } from '../lib/format'
import type { StockMovement } from '../types/database'

function MovementList({ title, icon: Icon, items, tone, empty, link }: {
  title: string; icon: typeof ArrowDownToLine; items: StockMovement[]; tone: 'in' | 'out'; empty: string; link: string
}) {
  return (
    <div className="card flex flex-col p-5">
      <div className="mb-3 flex items-center gap-2">
        <Icon size={18} className={tone === 'in' ? 'text-brand-700' : 'text-orange-600'} />
        <h2 className="font-semibold text-slate-900">{title}</h2>
        <Link to={link} className="ml-auto text-xs font-medium text-brand-700 hover:underline">Tout voir</Link>
      </div>
      {items.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-400">{empty}</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((m) => (
            <li key={m.id} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-slate-800">{m.products?.name ?? 'Produit supprimé'}</div>
                <div className="truncate text-xs text-slate-500">
                  {formatDateTime(m.created_at)}{m.reason ? ` · ${m.reason}` : ''}{m.reference ? ` · ${m.reference}` : ''}
                </div>
              </div>
              <div className="text-right text-sm font-semibold tabular-nums text-slate-900">
                {tone === 'in' ? '+' : '−'}{formatQty(m.quantity)} <span className="text-xs font-normal text-slate-500">{m.products?.unit}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Skeleton() {
  return (
    <div className="animate-pulse space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => <div key={i} className="card h-24" />)}
      </div>
      <div className="card h-80" />
    </div>
  )
}

export default function Dashboard() {
  const { data, error, loading, reload } = useDashboard(30)

  if (loading && !data) return <Skeleton />
  if (error) {
    return (
      <div className="card mx-auto max-w-xl p-6 text-center">
        <XCircle className="mx-auto mb-2 text-red-600" />
        <h2 className="font-semibold text-slate-900">Impossible de charger le tableau de bord</h2>
        <p className="mt-1 text-sm text-slate-500">{error}</p>
        <p className="mt-2 text-xs text-slate-400">Vérifiez que le script <code>supabase/migrations/0001_schema_initial.sql</code> a bien été exécuté.</p>
        <button className="btn-primary mt-4" onClick={reload}><RefreshCw size={16} /> Réessayer</button>
      </div>
    )
  }
  if (!data) return null
  const { stats } = data

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Bonjour 👋</h2>
          <p className="text-sm text-slate-500">Voici l'état actuel de votre stock.</p>
        </div>
        <button className="btn-ghost ml-auto" onClick={reload} disabled={loading}>
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} /> Actualiser
        </button>
      </div>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Total produits" value={formatNumber(stats.total_products)} icon={Package} tone="neutral" hint="Produits actifs" />
        <StatCard label="Valeur du stock" value={formatMoney(stats.total_value)} icon={Wallet} tone="brand" hint="Quantité × coût unitaire" />
        <StatCard label="Disponibles" value={formatNumber(stats.available_count)} icon={CheckCircle2} tone="brand" hint="Au-dessus du seuil" />
        <StatCard label="Stock faible" value={formatNumber(stats.low_count)} icon={AlertTriangle} tone="warning" hint="Sous le seuil d'alerte" />
        <StatCard label="En rupture" value={formatNumber(stats.out_count)} icon={XCircle} tone="critical" hint="Quantité à zéro" />
      </section>

      <section className="grid gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2"><MovementsChart data={data.daily} /></div>
        <div className="card p-5">
          <div className="mb-3 flex items-center gap-2">
            <BellRing size={18} className="text-amber-600" />
            <h2 className="font-semibold text-slate-900">Produits à réapprovisionner</h2>
            <Link to="/produits?statut=faible" className="ml-auto text-xs font-medium text-brand-700 hover:underline">Tout voir</Link>
          </div>
          {data.alerts.length === 0 ? (
            <div className="py-10 text-center">
              <CheckCircle2 className="mx-auto mb-2 text-brand-600" />
              <p className="text-sm text-slate-500">Aucune alerte. Tout le stock est au-dessus des seuils.</p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.alerts.map((p) => (
                <li key={p.id} className="flex items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-slate-800">{p.name}</div>
                    <div className="text-xs text-slate-500">
                      {formatQty(p.quantity)} / seuil {formatQty(p.min_threshold)} {p.unit}
                    </div>
                  </div>
                  <StatusBadge status={p.status} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <MovementList title="Dernières entrées" icon={ArrowDownToLine} items={data.recentIn} tone="in" link="/entrees"
          empty="Aucune entrée enregistrée pour le moment." />
        <MovementList title="Dernières sorties" icon={ArrowUpFromLine} items={data.recentOut} tone="out" link="/sorties"
          empty="Aucune sortie enregistrée pour le moment." />
      </section>
    </div>
  )
}
