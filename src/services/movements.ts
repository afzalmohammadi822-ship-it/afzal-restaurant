import { db } from '../lib/supabase'
import type { MovementRow } from '../types/database'

export type OperationType = 'entree' | 'sortie'

export interface OperationLine {
  product_id: string
  quantity: number
  unit_cost?: number | null
}

export interface OperationInput {
  type: OperationType
  lines: OperationLine[]
  supplier_id?: string | null
  reference?: string
  reason?: string
  note?: string
}

export const EXIT_REASONS = [
  'Consommation cuisine', 'Repas du personnel', 'Perte', 'Casse', 'Produit périmé', 'Transfert', 'Autre',
]

const FIELDS = 'id, batch_id, product_id, type, quantity, unit_cost, reason, reference, note, quantity_before, quantity_after, created_at, created_by, supplier_id, products(name, unit), suppliers(name)'

const toRow = (m: Record<string, unknown>) => ({
  ...m, quantity: Number(m.quantity), unit_cost: m.unit_cost === null ? null : Number(m.unit_cost),
}) as MovementRow

export async function listMovements(type: OperationType, since: Date | null, limit = 500): Promise<MovementRow[]> {
  let query = db().from('stock_movements').select(FIELDS).eq('type', type)
    .order('created_at', { ascending: false }).limit(limit)
  if (since) query = query.gte('created_at', since.toISOString())
  const { data, error } = await query
  if (error) throw error
  return (data ?? []).map(toRow)
}

export async function listBatch(batchId: string): Promise<MovementRow[]> {
  const { data, error } = await db().from('stock_movements').select(FIELDS).eq('batch_id', batchId).order('created_at')
  if (error) throw error
  return (data ?? []).map(toRow)
}

/** Enregistre toutes les lignes en une seule transaction (fonction SQL record_stock_operation). */
export async function recordOperation(input: OperationInput): Promise<string> {
  const { data, error } = await db().rpc('record_stock_operation', {
    p_type: input.type,
    p_lines: input.lines,
    p_supplier_id: input.supplier_id ?? null,
    p_reference: input.reference ?? null,
    p_reason: input.reason ?? null,
    p_note: input.note ?? null,
  })
  if (error) throw error
  return data as string
}

export async function listProfileNames(): Promise<Record<string, string>> {
  const { data, error } = await db().from('profiles').select('id, full_name')
  if (error) throw error
  return Object.fromEntries((data ?? []).map((p) => [p.id, p.full_name ?? '']))
}
