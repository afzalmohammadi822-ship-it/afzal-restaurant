// Types alignés sur supabase/migrations/0001_schema_initial.sql
export type StockStatus = 'disponible' | 'faible' | 'rupture'
export type MovementType = 'entree' | 'sortie' | 'ajustement'
export type UserRole = 'admin' | 'gestionnaire' | 'lecteur'

export interface Profile {
  id: string
  full_name: string | null
  email?: string | null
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

export interface Category {
  id: string
  name: string
  description: string | null
  color: string | null
  created_at: string
  product_count?: number
}

export interface SupplierOption {
  id: string
  name: string
}

export interface Product {
  id: string
  sku: string | null
  name: string
  category_id: string | null
  supplier_id: string | null
  unit: string
  unit_cost: number
  quantity: number
  min_threshold: number
  is_active: boolean
  created_at: string
  updated_at: string
  categories: { name: string; color: string | null } | null
  suppliers: { name: string } | null
}

export interface ProductMovement {
  id: string
  type: MovementType
  quantity: number
  unit_cost: number | null
  reason: string | null
  reference: string | null
  quantity_before: number | null
  quantity_after: number | null
  created_at: string
}

export interface Supplier {
  id: string
  name: string
  contact_name: string | null
  phone: string | null
  email: string | null
  address: string | null
  notes: string | null
  is_active: boolean
  created_at: string
  product_count?: number
  movement_count?: number
}

export interface MovementRow {
  id: string
  batch_id: string | null
  product_id: string
  type: MovementType
  quantity: number
  unit_cost: number | null
  reason: string | null
  reference: string | null
  note: string | null
  quantity_before: number | null
  quantity_after: number | null
  created_at: string
  created_by: string | null
  supplier_id: string | null
  products: { name: string; unit: string } | null
  suppliers: { name: string } | null
}

export type AlertLevel = 'rupture' | 'faible' | 'bientot'

export interface StockAlert {
  id: string
  name: string
  sku: string | null
  unit: string
  quantity: number
  min_threshold: number
  unit_cost: number
  category_name: string | null
  category_color: string | null
  supplier_id: string | null
  supplier_name: string | null
  supplier_phone: string | null
  avg_daily_out: number
  days_left: number | null
  last_out: string | null
  last_in: string | null
  level: AlertLevel | null
  suggested_qty: number
}

export interface ReportBar { name: string; value: number; color?: string | null; lines?: number; is_loss?: boolean; products?: number }

export interface ReportData {
  from: string
  to: string
  loss_reasons: string[]
  totals: {
    entrees_value: number; initial_value: number; sorties_value: number; pertes_value: number
    entrees_ops: number; sorties_ops: number
  }
  stock_value: number
  daily: { day: string; entrees: number; sorties: number }[]
  by_category: ReportBar[]
  by_reason: ReportBar[]
  top_products: { id: string; name: string; unit: string; category: string; quantity: number; value: number; loss_value: number | null }[]
  by_supplier: { name: string; value: number; deliveries: number; lines: number }[]
  stock_by_category: ReportBar[]
}

export interface TeamMember {
  id: string
  full_name: string | null
  email: string | null
  role: UserRole
  created_at: string
}

export interface AuditEntry {
  id: number
  table_name: string
  record_id: string | null
  action: 'INSERT' | 'UPDATE' | 'DELETE'
  old_data: Record<string, unknown> | null
  new_data: Record<string, unknown> | null
  changed_by: string | null
  changed_at: string
}

export type InventoryStatus = 'en_cours' | 'valide' | 'annule'

export interface Inventory {
  id: string
  name: string
  status: InventoryStatus
  category_id: string | null
  note: string | null
  created_by: string | null
  created_at: string
  closed_by: string | null
  closed_at: string | null
  category_name: string | null
  /** Résumé calculé à partir des lignes */
  total_lines: number
  counted_lines: number
  gap_lines: number
  gain_value: number
  loss_value: number
}

export interface InventoryLine {
  id: string
  product_id: string
  expected_qty: number
  counted_qty: number | null
  unit_cost: number
  note: string | null
  counted_by: string | null
  counted_at: string | null
  movement_id: string | null
  name: string
  unit: string
  sku: string | null
  current_qty: number
  current_cost: number
  category_id: string | null
  category_name: string | null
  category_color: string | null
}
