import { useState, type FormEvent } from 'react'
import { Loader2 } from 'lucide-react'
import Modal from '../../components/Modal'
import type { Supplier } from '../../types/database'
import type { SupplierInput } from '../../services/suppliers'

interface Props {
  supplier: Supplier | null
  onClose: () => void
  onSubmit: (input: SupplierInput) => Promise<void>
}

export default function SupplierForm({ supplier, onClose, onSubmit }: Props) {
  const [f, setF] = useState<SupplierInput>({
    name: supplier?.name ?? '', contact_name: supplier?.contact_name ?? '', phone: supplier?.phone ?? '',
    email: supplier?.email ?? '', address: supplier?.address ?? '', notes: supplier?.notes ?? '',
  })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (k: keyof SupplierInput) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!f.name.trim()) return setError('Le nom du fournisseur est obligatoire.')
    if (f.email && !/^\S+@\S+\.\S+$/.test(f.email.trim())) return setError('Adresse email invalide.')
    setBusy(true); setError(null)
    try { await onSubmit(f) } catch (err) { setError((err as Error).message) } finally { setBusy(false) }
  }

  return (
    <Modal open size="lg" onClose={onClose} title={supplier ? 'Modifier le fournisseur' : 'Nouveau fournisseur'} footer={
      <>
        <button type="button" className="btn-secondary" onClick={onClose}>Annuler</button>
        <button type="submit" form="supplier-form" className="btn-primary" disabled={busy}>
          {busy && <Loader2 size={16} className="animate-spin" />} Enregistrer
        </button>
      </>
    }>
      <form id="supplier-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label" htmlFor="s-name">Nom / raison sociale *</label>
          <input id="s-name" className="input" value={f.name} onChange={set('name')} maxLength={120} autoFocus required placeholder="Ex. : Coopérative Atlas" />
        </div>
        <div>
          <label className="label" htmlFor="s-contact">Personne à contacter</label>
          <input id="s-contact" className="input" value={f.contact_name ?? ''} onChange={set('contact_name')} maxLength={80} />
        </div>
        <div>
          <label className="label" htmlFor="s-phone">Téléphone</label>
          <input id="s-phone" className="input" type="tel" value={f.phone ?? ''} onChange={set('phone')} maxLength={30} placeholder="06 12 34 56 78" />
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="s-email">Email</label>
          <input id="s-email" className="input" type="email" value={f.email ?? ''} onChange={set('email')} maxLength={120} />
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="s-address">Adresse</label>
          <input id="s-address" className="input" value={f.address ?? ''} onChange={set('address')} maxLength={200} />
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="s-notes">Notes</label>
          <textarea id="s-notes" className="input min-h-20" value={f.notes ?? ''} onChange={set('notes')} maxLength={500}
            placeholder="Jours de livraison, conditions de paiement…" />
        </div>
        {error && <div className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 sm:col-span-2">{error}</div>}
      </form>
    </Modal>
  )
}
