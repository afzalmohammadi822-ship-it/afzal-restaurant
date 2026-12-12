import type { InventoryStatus } from '../../types/database'

export const STATUS: Record<InventoryStatus, { label: string; cls: string }> = {
  en_cours: { label: 'En cours', cls: 'bg-amber-100 text-amber-800' },
  valide: { label: 'Validé', cls: 'bg-brand-100 text-brand-800' },
  annule: { label: 'Annulé', cls: 'bg-slate-100 text-slate-600' },
}
