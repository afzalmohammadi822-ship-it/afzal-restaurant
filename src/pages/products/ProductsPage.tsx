import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus, Search, Pencil, History, Archive, ArchiveRestore, Trash2, Package, RefreshCw, X } from 'lucide-react'
import {
  listProducts, listSupplierOptions, createProduct, updateProduct, setProductActive, deleteProduct, stockStatus, type ProductInput,
} from '../../services/products'
import { listCategories } from '../../services/categories'
import { translateDbError } from '../../lib/errors'
import { formatMoney, formatQty } from '../../lib/format'
import { usePermissions } from '../../hooks/usePermissions'
import { useToast } from '../../components/Toast'
import StatusBadge from '../../components/StatusBadge'
import ConfirmDialog from '../../components/ConfirmDialog'
import ProductForm from './ProductForm'
import ProductHistory from './ProductHistory'
import type { Category, Product, StockStatus, SupplierOption } from '../../types/database'

const normalize = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const STATUS_FILTERS: { value: StockStatus | ''; label: string }[] = [
  { value: '', label: 'Tous' }, { value: 'disponible', label: 'Disponibles' },
  { value: 'faible', label: 'Stock faible' }, { value: 'rupture', label: 'En rupture' },
]

type Confirm = { kind: 'archive' | 'restore' | 'delete'; product: Product } | null

export default function ProductsPage() {
  const { canWrite, isAdmin } = usePermissions()
  const notify = useToast()
  const [params, setParams] = useSearchParams()
  const [products, setProducts] = useState<Product[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [suppliers, setSuppliers] = useState<SupplierOption[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [showArchived, setShowArchived] = useState(false)
  const [editing, setEditing] = useState<Product | null | undefined>(undefined)
  const [history, setHistory] = useState<Product | null>(null)
  const [confirm, setConfirm] = useState<Confirm>(null)

  const categoryFilter = params.get('categorie') ?? ''
  const statusFilter = (params.get('statut') ?? '') as StockStatus | ''
  const setFilter = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value); else next.delete(key)
    setParams(next, { replace: true })
  }

  const load = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const [p, c, s] = await Promise.all([listProducts(), listCategories(), listSupplierOptions()])
      setProducts(p); setCategories(c); setSuppliers(s)
    } catch (e) {
      setError(translateDbError(e as Error))
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => { load() }, [load])

  const scoped = useMemo(() => products.filter((p) =>
    p.is_active !== showArchived &&
    (!categoryFilter || (categoryFilter === 'aucune' ? !p.category_id : p.category_id === categoryFilter)) &&
    (!search || normalize(`${p.name} ${p.sku ?? ''} ${p.categories?.name ?? ''}`).includes(normalize(search)))
  ), [products, showArchived, categoryFilter, search])

  const counts = useMemo(() => {
    const c = { '': scoped.length, disponible: 0, faible: 0, rupture: 0 }
    scoped.forEach((p) => { c[stockStatus(p)]++ })
    return c
  }, [scoped])

  const visible = statusFilter ? scoped.filter((p) => stockStatus(p) === statusFilter) : scoped
  const totalValue = visible.reduce((sum, p) => sum + p.quantity * p.unit_cost, 0)
  const hasFilters = !!(search || categoryFilter || statusFilter)

  async function handleSave(input: ProductInput, initialQty: number) {
    try {
      if (editing) await updateProduct(editing.id, input)
      else await createProduct(input, initialQty)
    } catch (e) {
      throw new Error(translateDbError(e as Error))
    }
    notify(editing ? 'Produit modifié.' : 'Produit créé.')
    setEditing(undefined)
    load()
  }

  async function handleConfirm() {
    if (!confirm) return
    const { kind, product } = confirm
    try {
      if (kind === 'delete') await deleteProduct(product.id)
      else await setProductActive(product.id, kind === 'restore')
      notify(kind === 'delete' ? 'Produit supprimé.' : kind === 'archive' ? 'Produit archivé.' : 'Produit restauré.')
      setConfirm(null)
      load()
    } catch (e) {
      const err = e as { code?: string; message: string }
      notify(err.code === '23503' || err.code === '23001'
        ? 'Ce produit a des mouvements de stock : il ne peut pas être supprimé. Archivez-le plutôt.'
        : translateDbError(err), 'error')
      setConfirm(null)
    }
  }

  const actions = (p: Product) => (
    <div className="flex items-center justify-end gap-0.5">
      <button className="btn-ghost !p-2" title="Historique" aria-label={`Historique de ${p.name}`} onClick={() => setHistory(p)}><History size={16} /></button>
      {canWrite && <button className="btn-ghost !p-2" title="Modifier" aria-label={`Modifier ${p.name}`} onClick={() => setEditing(p)}><Pencil size={16} /></button>}
      {canWrite && (p.is_active
        ? <button className="btn-ghost !p-2" title="Archiver" aria-label={`Archiver ${p.name}`} onClick={() => setConfirm({ kind: 'archive', product: p })}><Archive size={16} /></button>
        : <button className="btn-ghost !p-2" title="Restaurer" aria-label={`Restaurer ${p.name}`} onClick={() => setConfirm({ kind: 'restore', product: p })}><ArchiveRestore size={16} /></button>)}
      {isAdmin && !p.is_active && (
        <button className="btn-ghost !p-2 hover:!bg-red-50 hover:!text-red-700" title="Supprimer définitivement" aria-label={`Supprimer ${p.name}`}
          onClick={() => setConfirm({ kind: 'delete', product: p })}><Trash2 size={16} /></button>
      )}
    </div>
  )

  const categoryChip = (p: Product) => p.categories
    ? <span className="inline-flex items-center gap-1.5 text-sm text-slate-600"><span className="h-2.5 w-2.5 rounded-full" style={{ background: p.categories.color ?? '#14532d' }} />{p.categories.name}</span>
    : <span className="text-sm text-slate-400">—</span>

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">{showArchived ? 'Produits archivés' : 'Produits'}</h2>
          <p className="text-sm text-slate-500">
            {visible.length} produit{visible.length > 1 ? 's' : ''} · valeur {formatMoney(totalValue)}
          </p>
        </div>
        {canWrite && !showArchived && (
          <button className="btn-primary ml-auto" onClick={() => setEditing(null)}><Plus size={18} /> Nouveau produit</button>
        )}
      </div>

      <div className="card space-y-3 p-4">
        <div className="flex flex-col gap-3 md:flex-row">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input className="input pl-9" placeholder="Rechercher par nom, référence ou catégorie…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <select className="input md:w-60" value={categoryFilter} onChange={(e) => setFilter('categorie', e.target.value)} aria-label="Filtrer par catégorie">
            <option value="">Toutes les catégories</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            <option value="aucune">Sans catégorie</option>
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {STATUS_FILTERS.map((s) => (
            <button key={s.value} onClick={() => setFilter('statut', s.value)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${statusFilter === s.value ? 'bg-brand-800 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
              {s.label} <span className="ml-1 tabular-nums opacity-75">{counts[s.value]}</span>
            </button>
          ))}
          {hasFilters && (
            <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => { setSearch(''); setParams({}, { replace: true }) }}>
              <X size={14} /> Effacer les filtres
            </button>
          )}
          <label className="ml-auto flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600">
            <input type="checkbox" className="h-4 w-4 accent-brand-800" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
            Voir les archivés
          </label>
        </div>
      </div>

      {error ? (
        <div className="card p-6 text-center">
          <p className="text-sm text-red-700">{error}</p>
          <button className="btn-secondary mt-3" onClick={load}><RefreshCw size={16} /> Réessayer</button>
        </div>
      ) : loading ? (
        <div className="card h-80 animate-pulse" />
      ) : visible.length === 0 ? (
        <div className="card flex flex-col items-center p-10 text-center">
          <Package size={36} className="mb-3 text-slate-300" />
          <p className="font-medium text-slate-700">
            {hasFilters ? 'Aucun produit ne correspond aux filtres.' : showArchived ? 'Aucun produit archivé.' : 'Aucun produit pour le moment.'}
          </p>
          {!hasFilters && !showArchived && canWrite && (
            <button className="btn-primary mt-4" onClick={() => setEditing(null)}><Plus size={18} /> Ajouter le premier produit</button>
          )}
        </div>
      ) : (
        <>
          {/* Tableau – ordinateur et tablette paysage */}
          <div className="card hidden overflow-hidden lg:block">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Produit</th>
                  <th className="px-4 py-3">Catégorie</th>
                  <th className="px-4 py-3 text-right">Stock</th>
                  <th className="px-4 py-3 text-right">Seuil</th>
                  <th className="px-4 py-3 text-right">Coût unit.</th>
                  <th className="px-4 py-3 text-right">Valeur</th>
                  <th className="px-4 py-3">Statut</th>
                  <th className="px-4 py-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{p.name}</div>
                      <div className="text-xs text-slate-500">{p.sku || 'Sans référence'}{p.suppliers ? ` · ${p.suppliers.name}` : ''}</div>
                    </td>
                    <td className="px-4 py-3">{categoryChip(p)}</td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900">{formatQty(p.quantity)} <span className="font-normal text-slate-500">{p.unit}</span></td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-500">{formatQty(p.min_threshold)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatMoney(p.unit_cost)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatMoney(p.quantity * p.unit_cost)}</td>
                    <td className="px-4 py-3"><StatusBadge status={stockStatus(p)} /></td>
                    <td className="px-2 py-1.5">{actions(p)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Cartes – smartphone et tablette portrait */}
          <div className="grid gap-3 sm:grid-cols-2 lg:hidden">
            {visible.map((p) => (
              <div key={p.id} className="card p-4">
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold text-slate-900">{p.name}</div>
                    <div className="mt-0.5">{categoryChip(p)}</div>
                  </div>
                  <StatusBadge status={stockStatus(p)} />
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-center">
                  <div><div className="text-[11px] text-slate-500">Stock</div><div className="text-sm font-semibold tabular-nums">{formatQty(p.quantity)} {p.unit}</div></div>
                  <div><div className="text-[11px] text-slate-500">Seuil</div><div className="text-sm tabular-nums">{formatQty(p.min_threshold)}</div></div>
                  <div><div className="text-[11px] text-slate-500">Valeur</div><div className="text-sm tabular-nums">{formatMoney(p.quantity * p.unit_cost)}</div></div>
                </div>
                <div className="mt-2 flex items-center">
                  <span className="text-xs text-slate-500">{p.sku || 'Sans référence'}</span>
                  <div className="ml-auto">{actions(p)}</div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {editing !== undefined && (
        <ProductForm product={editing} categories={categories} suppliers={suppliers}
          defaultCategoryId={categoryFilter && categoryFilter !== 'aucune' ? categoryFilter : undefined}
          onClose={() => setEditing(undefined)} onSubmit={handleSave} />
      )}
      {history && <ProductHistory product={history} onClose={() => setHistory(null)} />}
      <ConfirmDialog
        open={!!confirm}
        title={confirm?.kind === 'delete' ? 'Supprimer définitivement' : confirm?.kind === 'archive' ? 'Archiver le produit' : 'Restaurer le produit'}
        message={!confirm ? '' : confirm.kind === 'delete'
          ? `Supprimer définitivement « ${confirm.product.name} » ? Possible uniquement si aucun mouvement de stock n'a été enregistré.`
          : confirm.kind === 'archive'
            ? `« ${confirm.product.name} » n'apparaîtra plus dans le stock actif ni dans le tableau de bord. Son historique est conservé.`
            : `« ${confirm.product.name} » redeviendra visible dans le stock actif.`}
        confirmLabel={confirm?.kind === 'delete' ? 'Supprimer' : confirm?.kind === 'archive' ? 'Archiver' : 'Restaurer'}
        danger={confirm?.kind === 'delete'}
        onConfirm={handleConfirm}
        onClose={() => setConfirm(null)}
      />
    </div>
  )
}
