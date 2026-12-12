/** Convertit une saisie (« 12,5 » ou « 12.5 ») en nombre. Chaîne vide = 0. */
export const parseDecimal = (v: string) => (v.trim() === '' ? 0 : Number(v.replace(/\s/g, '').replace(',', '.')))

/** Affiche un nombre pour un champ de saisie, au format français (virgule). */
export const toInputValue = (n: number) => String(n).replace('.', ',')
