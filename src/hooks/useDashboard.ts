import { useCallback, useEffect, useState } from 'react'
import { db } from '../lib/supabase'
import type { DailyMovement, DashboardStats, ProductStockStatus, StockMovement } from '../types/database'

export interface DashboardData {
  stats: DashboardStats
  recentIn: StockMovement[]
  recentOut: StockMovement[]
  daily: DailyMovement[]
  alerts: ProductStockStatus[]
}

const EMPTY_STATS: DashboardStats = { total_products: 0, total_value: 0, available_count: 0, low_count: 0, out_count: 0 }
const MOVEMENT_FIELDS = 'id, product_id, type, quantity, unit_cost, reason, reference, quantity_before, quantity_after, created_at, products(name, unit)'

/** Charge toutes les données réelles du tableau de bord depuis Supabase. */
export function useDashboard(days = 30) {
  const [data, setData] = useState<DashboardData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    const client = db()
    const [stats, ins, outs, daily, alerts] = await Promise.all([
      client.from('dashboard_stats').select('*').maybeSingle(),
      client.from('stock_movements').select(MOVEMENT_FIELDS).eq('type', 'entree').order('created_at', { ascending: false }).limit(5),
      client.from('stock_movements').select(MOVEMENT_FIELDS).eq('type', 'sortie').order('created_at', { ascending: false }).limit(5),
      client.rpc('stock_movements_daily', { days }),
      client.from('product_stock_status').select('id, name, unit, quantity, min_threshold, category_name, status')
        .in('status', ['rupture', 'faible']).order('quantity', { ascending: true }).limit(6),
    ])
    const firstError = [stats, ins, outs, daily, alerts].find((r) => r.error)?.error
    if (firstError) {
      setError(firstError.message)
    } else {
      const s = (stats.data ?? EMPTY_STATS) as DashboardStats
      setData({
        stats: {
          total_products: Number(s.total_products), total_value: Number(s.total_value),
          available_count: Number(s.available_count), low_count: Number(s.low_count), out_count: Number(s.out_count),
        },
        recentIn: (ins.data ?? []) as unknown as StockMovement[],
        recentOut: (outs.data ?? []) as unknown as StockMovement[],
        daily: ((daily.data ?? []) as DailyMovement[]).map((d) => ({ ...d, entrees: Number(d.entrees), sorties: Number(d.sorties) })),
        alerts: (alerts.data ?? []) as ProductStockStatus[],
      })
    }
    setLoading(false)
  }, [days])

  useEffect(() => { load() }, [load])

  // Actualisation en temps réel lorsqu'un mouvement est enregistré
  useEffect(() => {
    const channel = db().channel('dashboard-movements')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'stock_movements' }, () => load())
      .subscribe()
    return () => { db().removeChannel(channel) }
  }, [load])

  return { data, error, loading, reload: load }
}
