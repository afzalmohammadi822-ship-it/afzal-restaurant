import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import Modal from '../../components/Modal'
import { listBatch } from '../../services/movements'
import { translateDbError } from '../../lib/errors'
import { formatDateTime, formatMoney, formatQty } from '../../lib/format'
import type { MovementRow } from '../../types/database'

interface Props { movement: MovementRow; authors: Record<string, string>; onClose: () => void }

/** Détail d'une opération : toutes les lignes enregistrées ensemble (même bon). */
export default function OperationDetail({ movement, authors, onClose }: Props) {
  const [lines, setLines] = useState<MovementRow[] | null>(movement.batch_id ? null : [movement])
  const [error, setError] = useState<string | null>(null)
  const isEntry = movement.type === 'entree'

  useEffect(() => {
    if (movement.batch_id) listBatch(movement.batch_id).then(setLines).catch((e) => setError(translateDbError(e)))
  }, [movement.batch_id])

  const total = (lines ?? []).reduce((s, l) => s + l.quantity * (l.unit_cost ?? 0), 0)
  const info: [string, string | null][] = [
    ['Date', formatDateTime(movement.created_at)],
    [isEntry ? 'Fournisseur' : 'Motif', isEntry ? movement.suppliers?.name ?? 'Non précisé' : movement.reason],
    ['Référence', movement.reference],
    ['Enregistré par', movement.created_by ? authors[movement.created_by] || 'Utilisateur' : null],
    ['Note', movement.note],
  ]

  return (
    <Modal open size="lg" onClose={onClose} title={isEntry ? "Détail de l'entrée" : 'Détail de la sortie'}>
      <dl className="mb-4 grid gap-x-6 gap-y-2 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-2">
        {info.filter(([, v]) => v).map(([k, v]) => (
          <div key={k} className={k === 'Note' ? 'sm:col-span-2' : ''}>
            <dt className="text-xs text-slate-500">{k}</dt>
            <dd className="font-medium text-slate-800">{v}</dd>
          </div>
        ))}
      </dl>
      {error ? <p className="text-sm text-red-700">{error}</p> : !lines ? (
        <div className="flex justify-center py-8 text-brand-700"><Loader2 className="animate-spin" /></div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-500">
              <tr>
                <th className="py-2 pr-2">Produit</th>
                <th className="py-2 px-2 text-right">Quantité</th>
                <th className="py-2 px-2 text-right">Coût unit.</th>
                <th className="py-2 px-2 text-right">Total</th>
                <th className="hidden py-2 pl-2 text-right sm:table-cell">Stock avant → après</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lines.map((l) => (
                <tr key={l.id}>
                  <td className="py-2 pr-2 font-medium text-slate-800">{l.products?.name}</td>
                  <td className="whitespace-nowrap py-2 px-2 text-right tabular-nums">{formatQty(l.quantity)} {l.products?.unit}</td>
                  <td className="whitespace-nowrap py-2 px-2 text-right tabular-nums">{formatMoney(l.unit_cost ?? 0)}</td>
                  <td className="whitespace-nowrap py-2 px-2 text-right font-semibold tabular-nums">{formatMoney(l.quantity * (l.unit_cost ?? 0))}</td>
                  <td className="hidden whitespace-nowrap py-2 pl-2 text-right tabular-nums text-slate-500 sm:table-cell">
                    {formatQty(l.quantity_before ?? 0)} → {formatQty(l.quantity_after ?? 0)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-200">
                <td className="py-2 font-semibold" colSpan={3}>Total ({lines.length} ligne{lines.length > 1 ? 's' : ''})</td>
                <td className="py-2 px-2 text-right font-bold tabular-nums">{formatMoney(total)}</td>
                <td className="hidden sm:table-cell" />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      <p className="mt-4 text-xs text-slate-400">
        Les mouvements ne peuvent être ni modifiés ni supprimés. Pour corriger une erreur, enregistrez un mouvement inverse.
      </p>
    </Modal>
  )
}
