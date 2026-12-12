import { db } from '../lib/supabase'
import type { ReportData } from '../types/database'

const num = (v: unknown) => (v === null || v === undefined ? 0 : Number(v))

export async function getReport(from: string, to: string): Promise<ReportData> {
  const { data, error } = await db().rpc('report_period', { p_from: from, p_to: to })
  if (error) throw error
  const r = data as ReportData
  // Normalisation des nombres (numeric PostgreSQL → number)
  for (const k of Object.keys(r.totals) as (keyof ReportData['totals'])[]) r.totals[k] = num(r.totals[k])
  r.stock_value = num(r.stock_value)
  r.daily = r.daily.map((d) => ({ ...d, entrees: num(d.entrees), sorties: num(d.sorties) }))
  for (const list of [r.by_category, r.by_reason, r.stock_by_category]) list.forEach((b) => { b.value = num(b.value) })
  r.top_products.forEach((p) => { p.quantity = num(p.quantity); p.value = num(p.value); p.loss_value = p.loss_value === null ? null : num(p.loss_value) })
  r.by_supplier.forEach((s) => { s.value = num(s.value) })
  return r
}

export interface ExportMovement {
  created_at: string; type: string; quantity: number; unit_cost: number | null; reason: string | null; reference: string | null
  note: string | null; quantity_before: number | null; quantity_after: number | null
  products: { name: string; unit: string; categories: { name: string } | null } | null
  suppliers: { name: string } | null
}

/** Mouvements détaillés d'une période (bornes en heure locale du navigateur). */
export async function listMovementsForExport(from: string, to: string): Promise<ExportMovement[]> {
  const start = new Date(`${from}T00:00:00`)
  const end = new Date(`${to}T00:00:00`); end.setDate(end.getDate() + 1)
  const { data, error } = await db().from('stock_movements')
    .select('created_at, type, quantity, unit_cost, reason, reference, note, quantity_before, quantity_after, products(name, unit, categories(name)), suppliers(name)')
    .gte('created_at', start.toISOString()).lt('created_at', end.toISOString())
    .order('created_at').limit(10000)
  if (error) throw error
  return (data ?? []) as unknown as ExportMovement[]
}
