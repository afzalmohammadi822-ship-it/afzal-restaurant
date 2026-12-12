interface DbError { code?: string; message: string; details?: string | null }

/** Traduit les erreurs Supabase / PostgreSQL en messages clairs en français. */
export function translateDbError(error: DbError | null | undefined): string {
  if (!error) return 'Une erreur inconnue est survenue.'
  const { code, message = '', details = '' } = error
  const text = `${message} ${details ?? ''}`
  if (code === '23505') {
    if (/sku/i.test(text)) return 'Cette référence (SKU) est déjà utilisée par un autre produit.'
    if (/categories/i.test(text)) return 'Une catégorie porte déjà ce nom.'
    return 'Cet élément existe déjà.'
  }
  if (code === '23503' || code === '23001') return 'Impossible : cet élément est utilisé ailleurs (par exemple dans des mouvements de stock).'
  if (code === '42501' || /row-level security/i.test(text)) return 'Vous n\'avez pas les droits nécessaires pour cette action.'
  if (code === 'PGRST202') return 'Fonction introuvable : exécutez les migrations SQL (dossier supabase/migrations) dans Supabase.'
  if (/failed to fetch/i.test(text)) return 'Connexion impossible. Vérifiez votre réseau.'
  return message
}
