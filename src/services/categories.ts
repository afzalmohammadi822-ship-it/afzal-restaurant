import { db } from '../lib/supabase'
import type { Category } from '../types/database'

export interface CategoryInput {
  name: string
  description: string | null
  color: string
}

export async function listCategories(): Promise<Category[]> {
  const { data, error } = await db()
    .from('categories')
    .select('id, name, description, color, created_at, products(count)')
    .order('name')
  if (error) throw error
  return (data ?? []).map(({ products, ...c }) => ({
    ...c,
    product_count: (products as unknown as { count: number }[])?.[0]?.count ?? 0,
  })) as Category[]
}

export async function saveCategory(input: CategoryInput, id?: string) {
  const payload = { ...input, name: input.name.trim(), description: input.description?.trim() || null }
  const query = id ? db().from('categories').update(payload).eq('id', id) : db().from('categories').insert(payload)
  const { error } = await query
  if (error) throw error
}

export async function deleteCategory(id: string) {
  const { error } = await db().from('categories').delete().eq('id', id)
  if (error) throw error
}
