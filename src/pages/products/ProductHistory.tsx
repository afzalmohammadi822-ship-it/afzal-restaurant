import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { usePermissions } from '../../hooks/usePermissions'
import { ArrowDownToLine, ArrowUpFromLine, SlidersHorizontal, History, Loader2 } from 'lucide-react'
import Modal from '../../components/Modal'
import StatusBadge from '../../components/StatusBadge'
import { listProductMovements, stockStatus } from '../../services/products'
import { translateDbError } from '../../lib/errors'
import { formatDateTime, formatMoney, formatQty } from '../../lib/format'
import type { Product, ProductMovement } from '../../types/database'

const TYPES = {
  entree: { label: 'Entrée', icon: ArrowDownToLine, cls: 'bg-brand-50 text-brand-700', sign: '+' },
  sortie: { label: 'Sortie', icon: ArrowUpFromLine, cls: 'bg-orange-50 text-orange-700', sign: '−' },
  ajustement: { label: 'Ajustement (inventaire)', icon: SlidersHorizontal, cls: 'bg-slate-100 text-slate-700', sign: '' },
}

export default function ProductHistory({ product, onClose }: { product: Product; onClose: () => void }) {
  const [items, setItems] = useState<ProductMovement[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const { canWrite } = usePermissions()

  useEffect(() => {
    listProductMovements(product.id).then(setItems).catch((e) => setError(translateDbError(e)))
  }, [product.id])

  return (
    <Modal open size="lg" onClose={onClose} title={`Historique – ${product.name}`} footer={canWrite && product.is_active ? (
      <>
        <Link to={`/sorties?nouveau=1&produit=${product.id}`} className="btn-secondary"><ArrowUpFromLine size={16} /> Sortie</Link>
        <Link to={`/entrees?nouveau=1&produit=${product.id}`} className="btn-primary"><ArrowDownToLine size={16} /> Entrée</Link>
      </>
    ) : undefined}>
      <div className="mb-4 grid grid-cols-3 gap-3 rounded-xl bg-slate-50 p-3 text-center">
        <div><div className="text-xs text-slate-500">Stock</div><div className="font-semibold tabular-nums">{formatQty(product.quantity)} {product.unit}</div></div>
        <div><div className="text-xs text-slate-500">Valeur</div><div className="font-semibold tabular-nums">{formatMoney(product.quantity * product.unit_cost)}</div></div>
        <div><div className="text-xs text-slate-500">Statut</div><div className="mt-0.5"><StatusBadge status={stockStatus(product)} /></div></div>
      </div>
      {error ? (
        <p className="py-6 text-center text-sm text-red-700">{error}</p>
      ) : !items ? (
        <div className="flex justify-center py-10 text-brand-700"><Loader2 className="animate-spin" /></div>
      ) : items.length === 0 ? (
        <div className="py-10 text-center">
          <History className="mx-auto mb-2 text-slate-300" size={32} />
          <p className="text-sm text-slate-500">Aucun mouvement enregistré pour ce produit.</p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((m) => {
            const t = TYPES[m.type]
            return (
              <li key={m.id} className="flex items-center gap-3 py-3">
                <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${t.cls}`}><t.icon size={16} /></div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-slate-800">{t.label}{m.reason ? ` · ${m.reason}` : ''}</div>
                  <div className="truncate text-xs text-slate-500">
                    {formatDateTime(m.created_at)}{m.reference ? ` · ${m.reference}` : ''}
                    {m.quantity_before !== null && m.quantity_after !== null && ` · ${formatQty(m.quantity_before)} → ${formatQty(m.quantity_after)}`}
                  </div>
                </div>
                <div className="text-right text-sm font-semibold tabular-nums text-slate-900">
                  {t.sign || (Number(m.quantity) > 0 ? "+" : "−")}{formatQty(Math.abs(Number(m.quantity)))} <span className="text-xs font-normal text-slate-500">{product.unit}</span>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </Modal>
  )
}
