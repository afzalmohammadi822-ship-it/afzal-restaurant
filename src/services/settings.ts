import { db } from '../lib/supabase'
import type { AuditEntry, TeamMember, UserRole } from '../types/database'

export interface AppSettings {
  restaurant_name: string
  currency: string
  timezone: string
  default_low_stock_threshold: number
  alert_horizon_days: number
  consumption_window_days: number
  reorder_target_factor: number
  exit_reasons: string[]
  loss_reasons: string[]
}

/** Valeurs utilisées si un réglage est absent (identiques aux migrations). */
export const DEFAULT_SETTINGS: AppSettings = {
  restaurant_name: 'AFZAL RESTAURANT',
  currency: 'MAD',
  timezone: 'Africa/Casablanca',
  default_low_stock_threshold: 5,
  alert_horizon_days: 3,
  consumption_window_days: 30,
  reorder_target_factor: 2,
  exit_reasons: ['Consommation cuisine', 'Repas du personnel', 'Perte', 'Casse', 'Produit périmé', 'Transfert', 'Autre'],
  loss_reasons: ['Perte', 'Casse', 'Produit périmé'],
}

const NUMERIC_KEYS = ['default_low_stock_threshold', 'alert_horizon_days', 'consumption_window_days', 'reorder_target_factor'] as const

export async function getSettings(): Promise<AppSettings> {
  const { data, error } = await db().from('settings').select('key, value')
  if (error) throw error
  const out: AppSettings = { ...DEFAULT_SETTINGS }
  for (const { key, value } of (data ?? []) as { key: string; value: unknown }[]) {
    if (!(key in out) || value === null) continue
    if ((NUMERIC_KEYS as readonly string[]).includes(key)) {
      const n = Number(value)
      if (Number.isFinite(n)) (out as unknown as Record<string, unknown>)[key] = n
    } else if (key === 'exit_reasons' || key === 'loss_reasons') {
      if (Array.isArray(value)) out[key] = value.map(String)
    } else if (typeof value === 'string') {
      (out as unknown as Record<string, unknown>)[key] = value
    }
  }
  return out
}

/** Enregistre plusieurs réglages en une seule transaction validée côté base. */
export async function saveSettings(values: Partial<AppSettings>) {
  const { error } = await db().rpc('save_settings', { p_values: values })
  if (error) throw error
}

// --- Utilisateurs -----------------------------------------------------------

export async function listTeam(): Promise<TeamMember[]> {
  const { data, error } = await db().from('profiles').select('id, full_name, email, role, created_at').order('created_at')
  if (error) throw error
  return (data ?? []) as TeamMember[]
}

export async function updateMember(id: string, changes: { full_name?: string; role?: UserRole }) {
  const { data, error } = await db().from('profiles').update(changes).eq('id', id).select('id')
  if (error) throw error
  if (!data?.length) throw new Error('Modification refusée : droits insuffisants.')
}

// --- Historique -------------------------------------------------------------

export interface AuditFilters {
  table?: string
  action?: string
  userId?: string
  from?: string // ISO date (incluse)
  to?: string   // ISO date (incluse)
}

export const AUDIT_PAGE = 50

export async function listAudit(filters: AuditFilters, page = 0): Promise<{ rows: AuditEntry[]; hasMore: boolean }> {
  let q = db().from('audit_log')
    .select('id, table_name, record_id, action, old_data, new_data, changed_by, changed_at')
    .order('changed_at', { ascending: false }).order('id', { ascending: false })
    .range(page * AUDIT_PAGE, page * AUDIT_PAGE + AUDIT_PAGE) // une ligne de plus pour savoir s'il reste des pages
  if (filters.table) q = q.eq('table_name', filters.table)
  if (filters.action) q = q.eq('action', filters.action)
  if (filters.userId) q = q.eq('changed_by', filters.userId)
  if (filters.from) q = q.gte('changed_at', new Date(`${filters.from}T00:00:00`).toISOString())
  if (filters.to) {
    const end = new Date(`${filters.to}T00:00:00`); end.setDate(end.getDate() + 1)
    q = q.lt('changed_at', end.toISOString())
  }
  const { data, error } = await q
  if (error) throw error
  const rows = (data ?? []) as AuditEntry[]
  return { rows: rows.slice(0, AUDIT_PAGE), hasMore: rows.length > AUDIT_PAGE }
}
