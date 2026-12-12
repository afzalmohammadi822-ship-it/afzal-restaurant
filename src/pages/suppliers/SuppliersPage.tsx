import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Search, Pencil, Trash2, Truck, Phone, Mail, MapPin, RefreshCw, PowerOff, Power, ArrowDownToLine } from 'lucide-react'
import { listSuppliers, saveSupplier, setSupplierActive, deleteSupplier, type SupplierInput } from '../../services/suppliers'
import { translateDbError } from '../../lib/errors'
import { usePermissions } from '../../hooks/usePermissions'
import { useToast } from '../../components/Toast'
import ConfirmDialog from '../../components/ConfirmDialog'
import SupplierForm from './SupplierForm'
import type { Supplier } from '../../types/database'

const normalize = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
type Confirm = { kind: 'disable' | 'enable' | 'delete'; supplier: Supplier } | null

export default function SuppliersPage() {
  const { canWrite, isAdmin } = usePermissions()
  const notify = useToast()
  const [items, setItems] = useState<Supplier[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [showInactive, setShowInactive] = useState(false)
  const [editing, setEditing] = useState<Supplier | null | undefined>(undefined)
  const [confirm, setConfirm] = useState<Confirm>(null)

  const load = useCallback(async () => {
    setLoading(true); setError(null)
    try { setItems(await listSuppliers()) } catch (e) { setError(translateDbError(e as Error)) } finally { setLoading(false) }
  }, [])
  useEffect(() => { load() }, [load])

  const visible = useMemo(() => items.filter((s) => s.is_active !== showInactive &&
    normalize(`${s.name} ${s.contact_name ?? ''} ${s.phone ?? ''} ${s.email ?? ''}`).includes(normalize(search))), [items, showInactive, search])
  const inactiveCount = items.filter((s) => !s.is_active).length

  async function handleSave(input: SupplierInput) {
    try { await saveSupplier(input, editing?.id) } catch (e) { throw new Error(translateDbError(e as Error)) }
    notify(editing ? 'Fournisseur modifié.' : 'Fournisseur créé.')
    setEditing(undefined); load()
  }

  async function handleConfirm() {
    if (!confirm) return
    const { kind, supplier } = confirm
    try {
      if (kind === 'delete') await deleteSupplier(supplier.id)
      else await setSupplierActive(supplier.id, kind === 'enable')
      notify(kind === 'delete' ? 'Fournisseur supprimé.' : kind === 'disable' ? 'Fournisseur désactivé.' : 'Fournisseur réactivé.')
      load()
    } catch (e) {
      const err = e as { code?: string; message: string }
      notify(['23001', '23503'].includes(err.code ?? '')
        ? 'Ce fournisseur apparaît dans des entrées de stock : il ne peut pas être supprimé. Désactivez-le plutôt.'
        : translateDbError(err), 'error')
    }
    setConfirm(null)
  }

  const actions = (s: Supplier) => (
    <div className="flex items-center justify-end gap-0.5">
      <Link to={`/entrees?fournisseur=${s.id}`} className="btn-ghost !p-2" title="Voir les entrées" aria-label={`Entrées de ${s.name}`}><ArrowDownToLine size={16} /></Link>
      {canWrite && <button className="btn-ghost !p-2" title="Modifier" aria-label={`Modifier ${s.name}`} onClick={() => setEditing(s)}><Pencil size={16} /></button>}
      {canWrite && (s.is_active
        ? <button className="btn-ghost !p-2" title="Désactiver" aria-label={`Désactiver ${s.name}`} onClick={() => setConfirm({ kind: 'disable', supplier: s })}><PowerOff size={16} /></button>
        : <button className="btn-ghost !p-2" title="Réactiver" aria-label={`Réactiver ${s.name}`} onClick={() => setConfirm({ kind: 'enable', supplier: s })}><Power size={16} /></button>)}
      {isAdmin && !s.movement_count && (
        <button className="btn-ghost !p-2 hover:!bg-red-50 hover:!text-red-700" title="Supprimer" aria-label={`Supprimer ${s.name}`}
          onClick={() => setConfirm({ kind: 'delete', supplier: s })}><Trash2 size={16} /></button>
      )}
    </div>
  )

  const contact = (s: Supplier) => (
    <div className="space-y-1 text-sm">
      {s.phone && <a href={`tel:${s.phone.replace(/\s/g, '')}`} className="flex items-center gap-2 text-slate-700 hover:text-brand-700"><Phone size={14} className="text-slate-400" />{s.phone}</a>}
      {s.email && <a href={`mailto:${s.email}`} className="flex items-center gap-2 truncate text-slate-700 hover:text-brand-700"><Mail size={14} className="shrink-0 text-slate-400" /><span className="truncate">{s.email}</span></a>}
      {!s.phone && !s.email && <span className="text-slate-400">Aucune coordonnée</span>}
    </div>
  )

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">{showInactive ? 'Fournisseurs désactivés' : 'Fournisseurs'}</h2>
          <p className="text-sm text-slate-500">{visible.length} fournisseur{visible.length > 1 ? 's' : ''}</p>
        </div>
        {canWrite && !showInactive && <button className="btn-primary ml-auto" onClick={() => setEditing(null)}><Plus size={18} /> Nouveau fournisseur</button>}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative max-w-md flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className="input pl-9" placeholder="Rechercher par nom, contact, téléphone…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-600 sm:ml-auto">
          <input type="checkbox" className="h-4 w-4 accent-brand-800" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />
          Voir les désactivés ({inactiveCount})
        </label>
      </div>

      {error ? (
        <div className="card p-6 text-center">
          <p className="text-sm text-red-700">{error}</p>
          <button className="btn-secondary mt-3" onClick={load}><RefreshCw size={16} /> Réessayer</button>
        </div>
      ) : loading ? (
        <div className="card h-72 animate-pulse" />
      ) : visible.length === 0 ? (
        <div className="card flex flex-col items-center p-10 text-center">
          <Truck size={36} className="mb-3 text-slate-300" />
          <p className="font-medium text-slate-700">
            {search ? 'Aucun fournisseur ne correspond à la recherche.' : showInactive ? 'Aucun fournisseur désactivé.' : 'Aucun fournisseur pour le moment.'}
          </p>
          {!search && !showInactive && canWrite && <button className="btn-primary mt-4" onClick={() => setEditing(null)}><Plus size={18} /> Ajouter le premier fournisseur</button>}
        </div>
      ) : (
        <>
          <div className="card hidden overflow-hidden lg:block">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Fournisseur</th>
                  <th className="px-4 py-3">Coordonnées</th>
                  <th className="px-4 py-3">Adresse</th>
                  <th className="px-4 py-3 text-right">Produits</th>
                  <th className="px-4 py-3 text-right">Mouvements</th>
                  <th className="px-4 py-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((s) => (
                  <tr key={s.id} className="align-top hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{s.name}</div>
                      <div className="text-xs text-slate-500">{s.contact_name || '—'}</div>
                    </td>
                    <td className="px-4 py-3">{contact(s)}</td>
                    <td className="max-w-56 px-4 py-3 text-slate-600"><span className="line-clamp-2">{s.address || '—'}</span></td>
                    <td className="px-4 py-3 text-right tabular-nums">{s.product_count}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{s.movement_count}</td>
                    <td className="px-2 py-1.5">{actions(s)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:hidden">
            {visible.map((s) => (
              <div key={s.id} className="card p-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><Truck size={18} /></div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold text-slate-900">{s.name}</div>
                    <div className="text-xs text-slate-500">{s.contact_name || 'Pas de contact'} · {s.product_count} produit{(s.product_count ?? 0) > 1 ? 's' : ''}</div>
                  </div>
                </div>
                <div className="mt-3">{contact(s)}</div>
                {s.address && <div className="mt-1 flex items-start gap-2 text-sm text-slate-600"><MapPin size={14} className="mt-0.5 shrink-0 text-slate-400" />{s.address}</div>}
                <div className="mt-2 border-t border-slate-100 pt-1">{actions(s)}</div>
              </div>
            ))}
          </div>
        </>
      )}

      {editing !== undefined && <SupplierForm supplier={editing} onClose={() => setEditing(undefined)} onSubmit={handleSave} />}
      <ConfirmDialog
        open={!!confirm}
        title={confirm?.kind === 'delete' ? 'Supprimer le fournisseur' : confirm?.kind === 'disable' ? 'Désactiver le fournisseur' : 'Réactiver le fournisseur'}
        message={!confirm ? '' : confirm.kind === 'delete'
          ? `Supprimer définitivement « ${confirm.supplier.name} » ?${confirm.supplier.product_count ? ` Ses ${confirm.supplier.product_count} produit(s) n'auront plus de fournisseur principal.` : ''}`
          : confirm.kind === 'disable'
            ? `« ${confirm.supplier.name} » ne sera plus proposé lors des nouvelles entrées. Son historique est conservé.`
            : `« ${confirm.supplier.name} » sera de nouveau proposé lors des entrées.`}
        confirmLabel={confirm?.kind === 'delete' ? 'Supprimer' : confirm?.kind === 'disable' ? 'Désactiver' : 'Réactiver'}
        danger={confirm?.kind === 'delete'}
        onConfirm={handleConfirm}
        onClose={() => setConfirm(null)}
      />
    </div>
  )
}
