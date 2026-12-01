import { AlertTriangle, X } from 'lucide-react';
import { useStore } from '../context/useStore';

export default function ConfirmModal() {
  const { confirmState, closeConfirm } = useStore();
  if (!confirmState) return null;

  const handleConfirm = () => {
    confirmState.onConfirm?.();
    closeConfirm();
  };

  return (
    <div className="modal-backdrop no-print" onClick={closeConfirm}>
      <div className="modal-card" style={{ maxWidth: 430 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertTriangle size={19} color={confirmState.danger ? '#dc2626' : '#d97706'} />
            {confirmState.title || 'Confirm Action'}
          </h3>
          <button type="button" className="btn btn-ghost btn-sm" onClick={closeConfirm}>
            <X size={17} />
          </button>
        </div>
        <div className="modal-body">
          <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 14 }}>{confirmState.message}</p>
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-outline" onClick={closeConfirm}>
            Cancel
          </button>
          <button
            type="button"
            className={`btn ${confirmState.danger ? 'btn-danger' : 'btn-primary'}`}
            onClick={handleConfirm}
          >
            {confirmState.confirmLabel || 'Delete'}
          </button>
        </div>
      </div>
    </div>
  );
}
