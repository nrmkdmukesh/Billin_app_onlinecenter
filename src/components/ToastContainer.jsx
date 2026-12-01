import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { useStore } from '../context/useStore';

export default function ToastContainer() {
  const { toasts, dismissToast } = useStore();
  if (toasts.length === 0) return null;

  return (
    <div className="toast-stack no-print" role="status" aria-live="polite">
      {toasts.map((toast) => {
        const Icon =
          toast.type === 'error' ? AlertCircle : toast.type === 'info' ? Info : CheckCircle2;
        return (
          <div key={toast.id} className={`toast toast-${toast.type || 'success'}`}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Icon size={17} />
              <span>{toast.message}</span>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#fff',
                cursor: 'pointer',
                display: 'flex',
                padding: 2,
              }}
              aria-label="Dismiss notification"
            >
              <X size={15} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
