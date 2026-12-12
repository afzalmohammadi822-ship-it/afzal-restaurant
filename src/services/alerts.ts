import { db } from '../lib/supabase'
import type { StockAlert } from '../types/database'

const NUMERIC = ['quantity', 'min_threshold', 'unit_cost', 'avg_daily_out', 'days_left', 'suggested_qty'] as const

export async function listStockAlerts(): Promise<StockAlert[]> {
  const { data, error } = await db().from('stock_alerts').select('*')
  if (error) throw error
  return (data ?? []).map((row) => {
    const r = { ...row }
    for (const k of NUMERIC) r[k] = r[k] === null ? null : Number(r[k])
    return r as StockAlert
  })
}

/** Nombre de produits en alerte (pour le badge du menu). */
export async function countStockAlerts(): Promise<number> {
  const { count, error } = await db().from('stock_alerts').select('id', { count: 'exact', head: true }).not('level', 'is', null)
  if (error) throw error
  return count ?? 0
}

export async function getAlertHorizon(): Promise<number> {
  const { data } = await db().from('settings').select('value').eq('key', 'alert_horizon_days').maybeSingle()
  return Number(data?.value ?? 3)
}
