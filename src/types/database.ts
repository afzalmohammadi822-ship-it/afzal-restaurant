// Types alignés sur supabase/migrations/0001_schema_initial.sql
export type StockStatus = 'disponible' | 'faible' | 'rupture'
export type MovementType = 'entree' | 'sortie' | 'ajustement'
export type UserRole = 'admin' | 'gestionnaire' | 'lecteur'

export interface Profile {
  id: string
  full_name: string | null
  role: UserRole
}

export interface DashboardStats {
  total_products: number
  total_value: number
  available_count: number
  low_count: number
  out_count: number
}

export interface StockMovement {
  id: string
  product_id: string
  type: MovementType
  quantity: number
  unit_cost: number | null
  reason: string | null
  reference: string | null
  quantity_before: number | null
  quantity_after: number | null
  created_at: string
  products: { name: string; unit: string } | null
}

export interface DailyMovement {
  day: string
  entrees: number
  sorties: number
}

export interface ProductStockStatus {
  id: string
  name: string
  unit: string
  quantity: number
  min_threshold: number
  category_name: string | null
  status: StockStatus
}
