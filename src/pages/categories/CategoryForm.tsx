import { useState, type FormEvent } from 'react'
import { Check, Loader2 } from 'lucide-react'
import Modal from '../../components/Modal'
import type { Category } from '../../types/database'
import type { CategoryInput } from '../../services/categories'

export const CATEGORY_COLORS = ['#14532d', '#15803d', '#0e7490', '#1e3a8a', '#6b21a8', '#9d174d', '#7f1d1d', '#c2410c', '#a16207', '#78350f', '#4b5563', '#0f172a']

interface Props {
  open: boolean
  category: Category | null
  onClose: () => void
  onSubmit: (input: CategoryInput) => Promise<void>
}

export default function CategoryForm({ open, category, onClose, onSubmit }: Props) {
  const [name, setName] = useState(category?.name ?? '')
  const [description, setDescription] = useState(category?.description ?? '')
  const [color, setColor] = useState(category?.color ?? CATEGORY_COLORS[0])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) { setError('Le nom est obligatoire.'); return }
    setBusy(true); setError(null)
    try { await onSubmit({ name, description, color }) }
    catch (err) { setError((err as Error).message) }
    finally { setBusy(false) }
  }

  return (
    <Modal open={open} onClose={onClose} title={category ? 'Modifier la catégorie' : 'Nouvelle catégorie'} footer={
      <>
        <button type="button" className="btn-secondary" onClick={onClose}>Annuler</button>
        <button type="submit" form="category-form" className="btn-primary" disabled={busy}>
          {busy && <Loader2 size={16} className="animate-spin" />} Enregistrer
        </button>
      </>
    }>
      <form id="category-form" onSubmit={submit} className="space-y-4">
        <div>
          <label className="label" htmlFor="cat-name">Nom *</label>
          <input id="cat-name" className="input" value={name} onChange={(e) => setName(e.target.value)}
            placeholder="Ex. : Fruits & légumes" maxLength={80} autoFocus required />
        </div>
        <div>
          <label className="label" htmlFor="cat-desc">Description</label>
          <textarea id="cat-desc" className="input min-h-20" value={description} onChange={(e) => setDescription(e.target.value)}
            placeholder="Facultatif" maxLength={300} />
        </div>
        <div>
          <span className="label">Couleur</span>
          <div className="flex flex-wrap gap-2">
            {CATEGORY_COLORS.map((c) => (
              <button key={c} type="button" onClick={() => setColor(c)} aria-label={`Couleur ${c}`} aria-pressed={color === c}
                className={`flex h-9 w-9 items-center justify-center rounded-full ring-offset-2 transition ${color === c ? 'ring-2 ring-slate-900' : 'hover:scale-110'}`}
                style={{ background: c }}>
                {color === c && <Check size={16} className="text-white" />}
              </button>
            ))}
          </div>
        </div>
        {error && <div className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      </form>
    </Modal>
  )
}
