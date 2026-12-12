import { useState, type FormEvent } from 'react'
import { Info, Loader2 } from 'lucide-react'
import Modal from '../../components/Modal'
import { useSettings } from '../../hooks/useSettings'
import { formatQty } from '../../lib/format'
import { parseDecimal, toInputValue } from '../../lib/number'
import type { Category, Product, SupplierOption } from '../../types/database'
import type { ProductInput } from '../../services/products'

const UNITS = ['kg', 'g', 'L', 'cl', 'ml', 'pièce', 'unité', 'carton', 'boîte', 'bouteille', 'sac', 'botte', 'paquet', 'plateau']

interface Props {
  product: Product | null
  categories: Category[]
  suppliers: SupplierOption[]
  defaultCategoryId?: string
  onClose: () => void
  onSubmit: (input: ProductInput, initialQty: number) => Promise<void>
}

const toNumber = parseDecimal

export default function ProductForm({ product, categories, suppliers, defaultCategoryId, onClose, onSubmit }: Props) {
  const { settings: { currency, default_low_stock_threshold: defaultThreshold } } = useSettings()
  const [f, setF] = useState({
    name: product?.name ?? '',
    sku: product?.sku ?? '',
    category_id: product?.category_id ?? defaultCategoryId ?? '',
    supplier_id: product?.supplier_id ?? '',
    unit: product?.unit ?? 'kg',
    unit_cost: product ? toInputValue(product.unit_cost) : '',
    min_threshold: toInputValue(product ? product.min_threshold : defaultThreshold),
    initial_qty: '',
  })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })

  async function submit(e: FormEvent) {
    e.preventDefault()
    const unitCost = toNumber(f.unit_cost), threshold = toNumber(f.min_threshold), initialQty = toNumber(f.initial_qty)
    if (!f.name.trim()) return setError('Le nom du produit est obligatoire.')
    if ([unitCost, threshold, initialQty].some((n) => Number.isNaN(n) || n < 0)) {
      return setError('Les montants et quantités doivent être des nombres positifs.')
    }
    setBusy(true); setError(null)
    try {
      await onSubmit({
        name: f.name.trim(), sku: f.sku.trim(), unit: f.unit.trim() || 'unité',
        category_id: f.category_id || null, supplier_id: f.supplier_id || null,
        unit_cost: unitCost, min_threshold: threshold,
      }, initialQty)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open size="lg" onClose={onClose} title={product ? 'Modifier le produit' : 'Nouveau produit'} footer={
      <>
        <button type="button" className="btn-secondary" onClick={onClose}>Annuler</button>
        <button type="submit" form="product-form" className="btn-primary" disabled={busy}>
          {busy && <Loader2 size={16} className="animate-spin" />} Enregistrer
        </button>
      </>
    }>
      <form id="product-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label" htmlFor="p-name">Nom du produit *</label>
          <input id="p-name" className="input" value={f.name} onChange={set('name')} placeholder="Ex. : Riz basmati" maxLength={120} autoFocus required />
        </div>
        <div>
          <label className="label" htmlFor="p-sku">Référence (SKU)</label>
          <input id="p-sku" className="input" value={f.sku} onChange={set('sku')} placeholder="Facultatif, ex. : EPI-001" maxLength={40} />
        </div>
        <div>
          <label className="label" htmlFor="p-cat">Catégorie</label>
          <select id="p-cat" className="input" value={f.category_id} onChange={set('category_id')}>
            <option value="">— Sans catégorie —</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="p-unit">Unité de mesure *</label>
          <input id="p-unit" className="input" list="units" value={f.unit} onChange={set('unit')} required maxLength={20} />
          <datalist id="units">{UNITS.map((u) => <option key={u} value={u} />)}</datalist>
        </div>
        <div>
          <label className="label" htmlFor="p-sup">Fournisseur principal</label>
          <select id="p-sup" className="input" value={f.supplier_id} onChange={set('supplier_id')} disabled={suppliers.length === 0}>
            <option value="">{suppliers.length === 0 ? 'Aucun fournisseur enregistré' : '— Aucun —'}</option>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="p-cost">Coût unitaire ({currency} / {f.unit || 'unité'})</label>
          <input id="p-cost" className="input" inputMode="decimal" value={f.unit_cost} onChange={set('unit_cost')} placeholder="0,00" />
        </div>
        <div>
          <label className="label" htmlFor="p-min">Seuil d'alerte ({f.unit || 'unité'})</label>
          <input id="p-min" className="input" inputMode="decimal" value={f.min_threshold} onChange={set('min_threshold')} placeholder="0" />
          <p className="mt-1 text-xs text-slate-500">En dessous ou à ce niveau, le produit passe en « stock faible ».</p>
        </div>

        {product ? (
          <div className="flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-sm text-slate-600 sm:col-span-2">
            <Info size={16} className="mt-0.5 shrink-0 text-brand-700" />
            <span>
              Stock actuel : <b className="text-slate-900">{formatQty(product.quantity)} {product.unit}</b>.
              La quantité ne se modifie que par les entrées et sorties de stock, afin que chaque mouvement soit tracé.
            </span>
          </div>
        ) : (
          <div className="sm:col-span-2">
            <label className="label" htmlFor="p-init">Stock initial ({f.unit || 'unité'})</label>
            <input id="p-init" className="input sm:max-w-xs" inputMode="decimal" value={f.initial_qty} onChange={set('initial_qty')} placeholder="0" />
            <p className="mt-1 text-xs text-slate-500">Sera enregistré comme une entrée de stock « Stock initial » dans l'historique.</p>
          </div>
        )}

        {error && <div className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 sm:col-span-2">{error}</div>}
      </form>
    </Modal>
  )
}
