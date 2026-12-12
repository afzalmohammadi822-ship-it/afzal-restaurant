// Devise courante : définie au chargement des Paramètres (SettingsProvider).
let currentCurrency = 'MAD'
export const setCurrency = (code: string) => { currentCurrency = code || 'MAD' }
export const getCurrency = () => currentCurrency

export const formatMoney = (value: number, currency = currentCurrency) => {
  try {
    return new Intl.NumberFormat('fr-FR', { style: 'currency', currency, maximumFractionDigits: 2 }).format(value || 0)
  } catch {
    return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(value || 0)} ${currency}`
  }
}

export const formatNumber = (value: number, digits = 0) =>
  new Intl.NumberFormat('fr-FR', { maximumFractionDigits: digits }).format(value || 0)

export const formatQty = (value: number) =>
  new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 3 }).format(value || 0)

export const formatDateTime = (iso: string) =>
  new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso))

export const formatShortDate = (iso: string) =>
  new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short' }).format(new Date(iso))
