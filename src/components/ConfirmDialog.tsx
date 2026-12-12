import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import Modal from './Modal'

interface Props {
  open: boolean
  title: string
  message: string
  confirmLabel: string
  danger?: boolean
  onConfirm: () => Promise<void>
  onClose: () => void
}

export default function ConfirmDialog({ open, title, message, confirmLabel, danger, onConfirm, onClose }: Props) {
  const [busy, setBusy] = useState(false)
  async function confirm() {
    setBusy(true)
    try { await onConfirm() } finally { setBusy(false) }
  }
  return (
    <Modal open={open} title={title} onClose={onClose} footer={
      <>
        <button className="btn-secondary" onClick={onClose} disabled={busy}>Annuler</button>
        <button className={danger ? 'btn-danger' : 'btn-primary'} onClick={confirm} disabled={busy}>
          {busy && <Loader2 size={16} className="animate-spin" />} {confirmLabel}
        </button>
      </>
    }>
      <p className="text-sm text-slate-600">{message}</p>
    </Modal>
  )
}
