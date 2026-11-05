import { X } from 'lucide-react'
import type { ToastMessage } from '../hooks/useToast'

interface ToastStackProps {
  toasts: ToastMessage[]
  onDismiss: (id: number) => void
}

export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  return (
    <div className="toast-stack" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`} role={t.kind === 'error' ? 'alert' : 'status'}>
          <span>{t.text}</span>
          <button type="button" className="icon-btn" onClick={() => onDismiss(t.id)} aria-label="ปิดการแจ้งเตือน">
            <X size={16} />
          </button>
        </div>
      ))}
    </div>
  )
}
