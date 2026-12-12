import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Loader2, Plus, Trash2, AlertTriangle } from 'lucide-react'
import Modal from '../../components/Modal'
import { listProducts, listSupplierOptions } from '../../services/products'
import { recordOperation, type OperationType } from '../../services/movements'
import { useSettings } from '../../hooks/useSettings'
import { translateDbError } from '../../lib/errors'
import { formatMoney, formatQty } from '../../lib/format'
import { parseDecimal, toInputValue } from '../../lib/number'
import type { Product, SupplierOption } from '../../types/database'

interface Line { key: number; product_id: string; quantity: string; unit_cost: string }

export interface InitialLine { product_id: string; quantity?: number }

interface Props {
  type: OperationType
  initialLines?: InitialLine[]
  initialSupplierId?: string
  onClose: () => void
  onSaved: (lineCount: number) => void
}

let nextKey = 1
const newLine = (product_id = '', unit_cost = ''): Line => ({ key: nextKey++, product_id, quantity: '', unit_cost })

export default function MovementForm({ type, initialLines, initialSupplierId, onClose, onSaved }: Props) {
  const isEntry = type === 'entree'
  const { settings: { exit_reasons: exitReasons, currency } } = useSettings()
  const [products, setProducts] = useState<Product[] | null>(null)
  const [suppliers, setSuppliers] = useState<SupplierOption[]>([])
  const [supplierId, setSupplierId] = useState(initialSupplierId ?? '')
  const [reference, setReference] = useState('')
  const [reason, setReason] = useState(isEntry ? '' : exitReasons[0] ?? '')
  const [note, setNote] = useState('')
  const [lines, setLines] = useState<Line[]>([newLine()])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  // Chargement des produits actifs avec leurs quantités à jour
  useEffect(() => {
    Promise.all([listProducts(), isEntry ? listSupplierOptions() : Promise.resolve([])])
      .then(([p, s]) => {
        const active = p.filter((x) => x.is_active)
        setProducts(active)
        setSuppliers(s)
        const prefilled = (initialLines ?? []).flatMap((il) => {
          const p = active.find((x) => x.id === il.product_id)
          if (!p) return []
          const line = newLine(p.id, isEntry ? toInputValue(p.unit_cost) : '')
          if (il.quantity && il.quantity > 0) line.quantity = toInputValue(il.quantity)
          return [line]
        })
        if (prefilled.length) setLines(prefilled)
      })
      .catch((e) => setError(translateDbError(e)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEntry])

  const byId = useMemo(() => new Map((products ?? []).map((p) => [p.id, p])), [products])
  const grouped = useMemo(() => {
    const groups = new Map<string, Product[]>()
    for (const p of products ?? []) {
      const g = p.categories?.name ?? 'Sans catégorie'
      groups.set(g, [...(groups.get(g) ?? []), p])
    }
    return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b, 'fr'))
  }, [products])

  const update = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)))

  function selectProduct(key: number, productId: string) {
    const p = byId.get(productId)
    update(key, { product_id: productId, unit_cost: isEntry && p ? toInputValue(p.unit_cost) : '' })
  }

  const lineInfo = (l: Line) => {
    const p = byId.get(l.product_id)
    const qty = parseDecimal(l.quantity)
    const cost = isEntry ? parseDecimal(l.unit_cost) : p?.unit_cost ?? 0
    const exceeds = !isEntry && !!p && qty > p.quantity
    return { p, qty, cost, total: (qty || 0) * (cost || 0), exceeds }
  }
  const total = lines.reduce((sum, l) => sum + lineInfo(l).total, 0)
  const filled = lines.filter((l) => l.product_id)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (filled.length === 0) return setError('Ajoutez au moins un produit.')
    for (const l of filled) {
      const { p, qty, cost, exceeds } = lineInfo(l)
      if (!(qty > 0)) return setError(`Quantité invalide pour « ${p?.name} ».`)
      if (isEntry && (Number.isNaN(cost) || cost < 0)) return setError(`Coût unitaire invalide pour « ${p?.name} ».`)
      if (exceeds) return setError(`Stock insuffisant pour « ${p?.name} » (disponible : ${formatQty(p!.quantity)} ${p!.unit}).`)
    }
    if (!isEntry && !reason.trim()) return setError('Le motif de la sortie est obligatoire.')

    setBusy(true)
    try {
      await recordOperation({
        type,
        lines: filled.map((l) => ({ product_id: l.product_id, quantity: parseDecimal(l.quantity), unit_cost: isEntry ? parseDecimal(l.unit_cost) : null })),
        supplier_id: isEntry ? supplierId || null : null,
        reference, reason: isEntry ? '' : reason, note,
      })
      onSaved(filled.length)
    } catch (err) {
      setError(translateDbError(err as Error))
    } finally {
      setBusy(false)
    }
  }

  const usedIds = new Set(lines.map((l) => l.product_id))

  return (
    <Modal open size="lg" onClose={onClose} title={isEntry ? 'Nouvelle entrée de stock' : 'Nouvelle sortie de stock'} footer={
      <>
        <div className="mr-auto self-center text-sm text-slate-600">
          {filled.length} ligne{filled.length > 1 ? 's' : ''} · <b className="tabular-nums text-slate-900">{formatMoney(total)}</b>
        </div>
        <button type="button" className="btn-secondary" onClick={onClose}>Annuler</button>
        <button type="submit" form="movement-form" className="btn-primary" disabled={busy || !products}>
          {busy && <Loader2 size={16} className="animate-spin" />} Valider {isEntry ? "l'entrée" : 'la sortie'}
        </button>
      </>
    }>
      {!products && !error ? (
        <div className="flex justify-center py-12 text-brand-700"><Loader2 className="animate-spin" /></div>
      ) : (
        <form id="movement-form" onSubmit={submit} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            {isEntry ? (
              <>
                <div>
                  <label className="label" htmlFor="m-sup">Fournisseur</label>
                  <select id="m-sup" className="input" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                    <option value="">{suppliers.length ? '— Non précisé —' : 'Aucun fournisseur enregistré'}</option>
                    {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="m-ref">N° de bon de livraison / facture</label>
                  <input id="m-ref" className="input" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={60} placeholder="Ex. : BL-1042" />
                </div>
              </>
            ) : (
              <>
                <div>
                  <label className="label" htmlFor="m-reason">Motif *</label>
                  <input id="m-reason" className="input" list="exit-reasons" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={80} required />
                  <datalist id="exit-reasons">{exitReasons.map((r) => <option key={r} value={r} />)}</datalist>
                </div>
                <div>
                  <label className="label" htmlFor="m-ref">Référence</label>
                  <input id="m-ref" className="input" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={60} placeholder="Facultatif, ex. : service du soir" />
                </div>
              </>
            )}
          </div>

          <div>
            <div className="mb-2 flex items-center">
              <span className="label !mb-0">Produits</span>
            </div>
            <div className="space-y-3">
              {lines.map((l, i) => {
                const { p, total: lineTotal, exceeds } = lineInfo(l)
                return (
                  <div key={l.key} className={`rounded-xl border p-3 ${exceeds ? 'border-red-300 bg-red-50/40' : 'border-slate-200'}`}>
                    <div className="mb-2 flex items-center">
                      <label className="text-xs font-semibold text-slate-500" htmlFor={`m-p-${l.key}`}>Produit {i + 1}</label>
                      <button type="button" className="btn-ghost ml-auto !p-1.5 hover:!bg-red-50 hover:!text-red-700" aria-label={`Retirer la ligne ${i + 1}`}
                        onClick={() => setLines((ls) => (ls.length > 1 ? ls.filter((x) => x.key !== l.key) : [newLine()]))}>
                        <Trash2 size={15} />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-12">
                      <div className="col-span-2 sm:col-span-6">
                        <select id={`m-p-${l.key}`} className="input" value={l.product_id} onChange={(e) => selectProduct(l.key, e.target.value)}>
                          <option value="">Choisir un produit…</option>
                          {grouped.map(([group, items]) => (
                            <optgroup key={group} label={group}>
                              {items.map((x) => (
                                <option key={x.id} value={x.id} disabled={(usedIds.has(x.id) && x.id !== l.product_id) || (!isEntry && x.quantity <= 0)}>
                                  {x.name} — {formatQty(x.quantity)} {x.unit}{!isEntry && x.quantity <= 0 ? ' (rupture)' : ''}
                                </option>
                              ))}
                            </optgroup>
                          ))}
                        </select>
                      </div>
                      <div className={isEntry ? 'sm:col-span-3' : 'col-span-2 sm:col-span-6'}>
                        <label className="mb-1 block text-xs font-medium text-slate-500" htmlFor={`m-q-${l.key}`}>Quantité{p ? ` (${p.unit})` : ''}</label>
                        <input id={`m-q-${l.key}`} className="input" inputMode="decimal" value={l.quantity} placeholder="0"
                          onChange={(e) => update(l.key, { quantity: e.target.value })} />
                      </div>
                      {isEntry && (
                        <div className="sm:col-span-3">
                          <label className="mb-1 block text-xs font-medium text-slate-500" htmlFor={`m-c-${l.key}`}>Coût unit. ({currency})</label>
                          <input id={`m-c-${l.key}`} className="input" inputMode="decimal" value={l.unit_cost} placeholder="0,00"
                            onChange={(e) => update(l.key, { unit_cost: e.target.value })} />
                        </div>
                      )}
                    </div>
                    {p && (
                      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                        <span>Stock actuel : <b className="text-slate-700">{formatQty(p.quantity)} {p.unit}</b></span>
                        {!isEntry && <span>Coût moyen : {formatMoney(p.unit_cost)}</span>}
                        <span className="ml-auto font-medium text-slate-700">{formatMoney(lineTotal)}</span>
                        {exceeds && <span className="flex w-full items-center gap-1 font-medium text-red-700"><AlertTriangle size={12} /> Quantité supérieure au stock disponible</span>}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
            <button type="button" className="btn-ghost mt-2 text-brand-700" onClick={() => setLines((ls) => [...ls, newLine()])}
              disabled={!!products && lines.length >= products.length}>
              <Plus size={16} /> Ajouter un produit
            </button>
          </div>

          <div>
            <label className="label" htmlFor="m-note">Note</label>
            <textarea id="m-note" className="input min-h-16" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="Facultatif" />
          </div>

          {isEntry && (
            <p className="text-xs text-slate-500">Le coût de chaque produit est mis à jour au coût moyen pondéré (CMUP).</p>
          )}
          {error && <div className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
        </form>
      )}
    </Modal>
  )
}
