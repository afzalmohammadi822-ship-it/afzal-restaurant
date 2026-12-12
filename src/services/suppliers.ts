import { db } from '../lib/supabase'
import type { Supplier } from '../types/database'

export type SupplierInput = Pick<Supplier, 'name' | 'contact_name' | 'phone' | 'email' | 'address' | 'notes'>

const count = (rel: unknown) => (rel as { count: number }[] | null)?.[0]?.count ?? 0

export async function listSuppliers(): Promise<Supplier[]> {
  const { data, error } = await db()
    .from('suppliers')
    .select('*, products(count), stock_movements(count)')
    .order('name')
  if (error) throw error
  return (data ?? []).map(({ products, stock_movements, ...s }) => ({
    ...s, product_count: count(products), movement_count: count(stock_movements),
  })) as Supplier[]
}

const clean = (input: SupplierInput) => ({
  name: input.name.trim(),
  contact_name: input.contact_name?.trim() || null,
  phone: input.phone?.trim() || null,
  email: input.email?.trim().toLowerCase() || null,
  address: input.address?.trim() || null,
  notes: input.notes?.trim() || null,
})

export async function saveSupplier(input: SupplierInput, id?: string) {
  const payload = clean(input)
  const { error } = id
    ? await db().from('suppliers').update(payload).eq('id', id)
    : await db().from('suppliers').insert(payload)
  if (error) throw error
}

export async function setSupplierActive(id: string, isActive: boolean) {
  const { error } = await db().from('suppliers').update({ is_active: isActive }).eq('id', id)
  if (error) throw error
}

export async function deleteSupplier(id: string) {
  const { error } = await db().from('suppliers').delete().eq('id', id)
  if (error) throw error
}
