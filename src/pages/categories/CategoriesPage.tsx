import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Pencil, Trash2, Tags, Search, RefreshCw, ChevronRight } from 'lucide-react'
import { listCategories, saveCategory, deleteCategory, type CategoryInput } from '../../services/categories'
import { translateDbError } from '../../lib/errors'
import { usePermissions } from '../../hooks/usePermissions'
import { useToast } from '../../components/Toast'
import ConfirmDialog from '../../components/ConfirmDialog'
import CategoryForm from './CategoryForm'
import type { Category } from '../../types/database'

const normalize = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

export default function CategoriesPage() {
  const { canWrite, isAdmin } = usePermissions()
  const notify = useToast()
  const [items, setItems] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<Category | null | undefined>(undefined) // undefined = fermé, null = création
  const [deleting, setDeleting] = useState<Category | null>(null)

  const load = useCallback(async () => {
    setLoading(true); setError(null)
    try { setItems(await listCategories()) }
    catch (e) { setError(translateDbError(e as Error)) }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { load() }, [load])

  async function handleSave(input: CategoryInput) {
    try {
      await saveCategory(input, editing?.id)
    } catch (e) {
      throw new Error(translateDbError(e as Error))
    }
    notify(editing ? 'Catégorie modifiée.' : 'Catégorie créée.')
    setEditing(undefined)
    load()
  }

  async function handleDelete() {
    if (!deleting) return
    try {
      await deleteCategory(deleting.id)
      notify('Catégorie supprimée.')
      setDeleting(null)
      load()
    } catch (e) {
      notify(translateDbError(e as Error), 'error')
    }
  }

  const filtered = items.filter((c) => normalize(`${c.name} ${c.description ?? ''}`).includes(normalize(search)))

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Catégories</h2>
          <p className="text-sm text-slate-500">{items.length} catégorie{items.length > 1 ? 's' : ''} pour organiser vos produits.</p>
        </div>
        {canWrite && (
          <button className="btn-primary ml-auto" onClick={() => setEditing(null)}>
            <Plus size={18} /> Nouvelle catégorie
          </button>
        )}
      </div>

      <div className="relative max-w-md">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input className="input pl-9" placeholder="Rechercher une catégorie…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {error ? (
        <div className="card p-6 text-center">
          <p className="text-sm text-red-700">{error}</p>
          <button className="btn-secondary mt-3" onClick={load}><RefreshCw size={16} /> Réessayer</button>
        </div>
      ) : loading ? (
        <div className="grid animate-pulse gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className="card h-32" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="card flex flex-col items-center p-10 text-center">
          <Tags size={36} className="mb-3 text-slate-300" />
          <p className="font-medium text-slate-700">{search ? 'Aucune catégorie ne correspond à la recherche.' : 'Aucune catégorie pour le moment.'}</p>
          {!search && canWrite && (
            <button className="btn-primary mt-4" onClick={() => setEditing(null)}><Plus size={18} /> Créer la première catégorie</button>
          )}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((c) => (
            <div key={c.id} className="card flex flex-col overflow-hidden">
              <div className="h-1.5" style={{ background: c.color ?? '#14532d' }} />
              <div className="flex flex-1 items-start gap-3 p-5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: c.color ?? '#14532d' }}>
                  <Tags size={18} />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="truncate font-semibold text-slate-900">{c.name}</h3>
                  <p className="mt-0.5 line-clamp-2 text-sm text-slate-500">{c.description || 'Aucune description'}</p>
                </div>
              </div>
              <div className="flex items-center gap-1 border-t border-slate-100 px-3 py-2">
                <Link to={`/produits?categorie=${c.id}`} className="btn-ghost flex-1 !justify-start text-brand-700">
                  {c.product_count} produit{(c.product_count ?? 0) > 1 ? 's' : ''} <ChevronRight size={16} />
                </Link>
                {canWrite && (
                  <button className="btn-ghost !p-2" onClick={() => setEditing(c)} aria-label={`Modifier ${c.name}`} title="Modifier">
                    <Pencil size={16} />
                  </button>
                )}
                {isAdmin && (
                  <button className="btn-ghost !p-2 hover:!bg-red-50 hover:!text-red-700" onClick={() => setDeleting(c)} aria-label={`Supprimer ${c.name}`} title="Supprimer">
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {editing !== undefined && (
        <CategoryForm open category={editing} onClose={() => setEditing(undefined)} onSubmit={handleSave} />
      )}
      <ConfirmDialog
        open={!!deleting}
        title="Supprimer la catégorie"
        message={deleting ? `Supprimer « ${deleting.name} » ?${deleting.product_count ? ` Ses ${deleting.product_count} produit(s) seront conservés, mais sans catégorie.` : ''}` : ''}
        confirmLabel="Supprimer"
        danger
        onConfirm={handleDelete}
        onClose={() => setDeleting(null)}
      />
    </div>
  )
}
