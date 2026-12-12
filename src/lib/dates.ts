/** Date locale au format AAAA-MM-JJ (sans décalage UTC). */
export const toISODate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export const formatLongDate = (iso: string) =>
  new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${iso}T12:00:00`))

export type PeriodPreset = 'mois' | 'mois-precedent' | '7j' | '30j' | 'perso'

export function presetRange(preset: Exclude<PeriodPreset, 'perso'>, today = new Date()): [string, string] {
  const y = today.getFullYear(), m = today.getMonth()
  switch (preset) {
    case 'mois': return [toISODate(new Date(y, m, 1)), toISODate(today)]
    case 'mois-precedent': return [toISODate(new Date(y, m - 1, 1)), toISODate(new Date(y, m, 0))]
    case '7j': return [toISODate(new Date(y, m, today.getDate() - 6)), toISODate(today)]
    case '30j': return [toISODate(new Date(y, m, today.getDate() - 29)), toISODate(today)]
  }
}
