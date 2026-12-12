import { db } from '../lib/supabase'
import type { Inventory, InventoryLine } from '../types/database'

const n = (v: unknown) => Number(v ?? 0)

/** Théorique affiché : celui mémorisé au comptage, sinon le stock actuel. */
export const expectedOf = (l: Pick<InventoryLine, 'counted_qty' | 'expected_qty' | 'current_qty'>) =>
  l.counted_qty === null ? l.current_qty : l.expected_qty
export const gapOf = (l: InventoryLine) => (l.counted_qty === null ? 0 : l.counted_qty - l.expected_qty)

type RawLine = { counted_qty: unknown; expected_qty: unknown; unit_cost: unknown }

function summarize(lines: RawLine[]) {
  let counted = 0, gaps = 0, gain = 0, loss = 0
  for (const l of lines) {
    if (l.counted_qty === null) continue
    counted++
    const d = n(l.counted_qty) - n(l.expected_qty)
    if (d !== 0) { gaps++; if (d > 0) gain += d * n(l.unit_cost); else loss -= d * n(l.unit_cost) }
  }
  return { total_lines: lines.length, counted_lines: counted, gap_lines: gaps, gain_value: gain, loss_value: loss }
}

const INV_FIELDS = 'id, name, status, category_id, note, created_by, created_at, closed_by, closed_at, categories(name), inventory_lines(counted_qty, expected_qty, unit_cost)'

function toInventory(r: Record<string, unknown>): Inventory {
  const { categories, inventory_lines, ...rest } = r as Record<string, unknown> & { categories: { name: string } | null; inventory_lines: RawLine[] }
  return { ...(rest as unknown as Inventory), category_name: categories?.name ?? null, ...summarize(inventory_lines ?? []) }
}

export async function listInventories(): Promise<Inventory[]> {
  const { data, error } = await db().from('inventories').select(INV_FIELDS).order('created_at', { ascending: false }).limit(100)
  if (error) throw error
  return (data ?? []).map((r) => toInventory(r as Record<string, unknown>))
}

export async function getInventory(id: string): Promise<{ inventory: Inventory; lines: InventoryLine[] }> {
  const [inv, lines] = await Promise.all([
    db().from('inventories').select(INV_FIELDS).eq('id', id).maybeSingle(),
    db().from('inventory_lines')
      .select('id, product_id, expected_qty, counted_qty, unit_cost, note, counted_by, counted_at, movement_id, products(name, unit, sku, quantity, unit_cost, category_id, categories(name, color))')
      .eq('inventory_id', id),
  ])
  if (inv.error) throw inv.error
  if (lines.error) throw lines.error
  if (!inv.data) throw new Error('Inventaire introuvable.')
  return {
    inventory: toInventory(inv.data as Record<string, unknown>),
    lines: (lines.data ?? []).map(toLine).sort((a, b) => a.name.localeCompare(b.name, 'fr')),
  }
}

type RawFullLine = Record<string, unknown> & {
  products: { name: string; unit: string; sku: string | null; quantity: unknown; unit_cost: unknown; category_id: string | null; categories: { name: string; color: string | null } | null } | null
}

export function toLine(raw: unknown): InventoryLine {
  const r = raw as RawFullLine
  const p = r.products
  return {
    id: r.id as string, product_id: r.product_id as string,
    expected_qty: n(r.expected_qty), counted_qty: r.counted_qty === null ? null : n(r.counted_qty),
    unit_cost: n(r.unit_cost), note: (r.note as string) ?? null,
    counted_by: (r.counted_by as string) ?? null, counted_at: (r.counted_at as string) ?? null, movement_id: (r.movement_id as string) ?? null,
    name: p?.name ?? 'Produit', unit: p?.unit ?? '', sku: p?.sku ?? null,
    current_qty: n(p?.quantity), current_cost: n(p?.unit_cost),
    category_id: p?.category_id ?? null, category_name: p?.categories?.name ?? null, category_color: p?.categories?.color ?? null,
  }
}

export async function startInventory(name: string, categoryId: string | null, note: string | null): Promise<string> {
  const { data, error } = await db().rpc('start_inventory', { p_name: name, p_category_id: categoryId, p_note: note })
  if (error) throw error
  return data as string
}

/** Enregistre un comptage ; renvoie la ligne mise à jour (théorique mémorisé par la base). */
export async function saveCount(lineId: string, counted: number | null, note?: string | null) {
  const changes: Record<string, unknown> = { counted_qty: counted }
  if (note !== undefined) changes.note = note
  const { data, error } = await db().from('inventory_lines').update(changes).eq('id', lineId)
    .select('id, expected_qty, counted_qty, unit_cost, note, counted_by, counted_at').maybeSingle()
  if (error) throw error
  if (!data) throw new Error('Modification refusée : droits insuffisants.')
  return { expected_qty: n(data.expected_qty), counted_qty: data.counted_qty === null ? null : n(data.counted_qty), unit_cost: n(data.unit_cost), note: data.note as string | null, counted_by: data.counted_by as string | null, counted_at: data.counted_at as string | null }
}

export async function validateInventory(id: string): Promise<{ adjustments: number; gain_value: number; loss_value: number }> {
  const { data, error } = await db().rpc('validate_inventory', { p_id: id })
  if (error) throw error
  return { adjustments: n(data?.adjustments), gain_value: n(data?.gain_value), loss_value: n(data?.loss_value) }
}

export async function cancelInventory(id: string) {
  const { error } = await db().rpc('cancel_inventory', { p_id: id })
  if (error) throw error
}
