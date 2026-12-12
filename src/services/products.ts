import { db } from '../lib/supabase'
import type { Product, ProductMovement, StockStatus, SupplierOption } from '../types/database'

export interface ProductInput {
  name: string
  sku: string
  category_id: string | null
  supplier_id: string | null
  unit: string
  unit_cost: number
  min_threshold: number
}

const PRODUCT_FIELDS = '*, categories(name, color), suppliers(name)'

/** Même règle que la vue SQL product_stock_status. */
export function stockStatus(p: Pick<Product, 'quantity' | 'min_threshold'>): StockStatus {
  if (Number(p.quantity) <= 0) return 'rupture'
  if (Number(p.quantity) <= Number(p.min_threshold)) return 'faible'
  return 'disponible'
}

export async function listProducts(): Promise<Product[]> {
  const { data, error } = await db().from('products').select(PRODUCT_FIELDS).order('name')
  if (error) throw error
  return (data ?? []).map((p) => ({
    ...p,
    unit_cost: Number(p.unit_cost),
    quantity: Number(p.quantity),
    min_threshold: Number(p.min_threshold),
  })) as Product[]
}

export async function listSupplierOptions(): Promise<SupplierOption[]> {
  const { data, error } = await db().from('suppliers').select('id, name').eq('is_active', true).order('name')
  if (error) throw error
  return data ?? []
}

/** Création atomique du produit + mouvement « Stock initial ». */
export async function createProduct(input: ProductInput, initialQty: number) {
  const { error } = await db().rpc('create_product', {
    p_name: input.name,
    p_sku: input.sku,
    p_category_id: input.category_id,
    p_supplier_id: input.supplier_id,
    p_unit: input.unit,
    p_unit_cost: input.unit_cost,
    p_min_threshold: input.min_threshold,
    p_initial_qty: initialQty,
  })
  if (error) throw error
}

/** Mise à jour des informations — la quantité n'est jamais envoyée (gérée par les mouvements). */
export async function updateProduct(id: string, input: ProductInput) {
  const { error } = await db().from('products').update({
    ...input,
    name: input.name.trim(),
    sku: input.sku.trim() || null,
    unit: input.unit.trim() || 'unité',
  }).eq('id', id)
  if (error) throw error
}

export async function setProductActive(id: string, isActive: boolean) {
  const { error } = await db().from('products').update({ is_active: isActive }).eq('id', id)
  if (error) throw error
}

export async function deleteProduct(id: string) {
  const { error } = await db().from('products').delete().eq('id', id)
  if (error) throw error
}

export async function listProductMovements(productId: string, limit = 50): Promise<ProductMovement[]> {
  const { data, error } = await db()
    .from('stock_movements')
    .select('id, type, quantity, unit_cost, reason, reference, quantity_before, quantity_after, created_at')
    .eq('product_id', productId)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return (data ?? []) as ProductMovement[]
}
