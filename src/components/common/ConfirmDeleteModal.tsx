import React, { useState, useEffect } from 'react';
import { AlertTriangle } from 'lucide-react';

interface ConfirmDeleteModalProps {
  isOpen: boolean;
  title?: string;
  itemLabel?: string;
  message?: string;
  confirmLabel?: string;
  confirmVariant?: 'danger' | 'warning' | 'success';
  onCancel: () => void;
  onConfirm: () => Promise<void> | void;
}

export const ConfirmDeleteModal: React.FC<ConfirmDeleteModalProps> = ({
  isOpen,
  title = 'Confirmar exclusão',
  itemLabel,
  message = 'Tem certeza de que deseja excluir este registro? Essa ação poderá afetar informações relacionadas.',
  confirmLabel = 'Confirmar exclusão',
  confirmVariant = 'danger',
  onCancel,
  onConfirm,
}) => {
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setConfirming(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const iconBgClass =
    confirmVariant === 'warning'
      ? 'bg-status-warning-soft text-status-warning border border-status-warning-border'
      : confirmVariant === 'success'
      ? 'bg-status-success-soft text-status-success border border-status-success-border'
      : 'bg-status-error-soft text-status-error border border-status-error-border';
  const confirmBtnClass =
    confirmVariant === 'warning'
      ? 'bg-status-warning hover:bg-status-warning-hover'
      : confirmVariant === 'success'
      ? 'bg-status-success hover:bg-status-success-hover'
      : 'bg-status-error hover:bg-status-error-hover';

  const handleConfirmClick = async () => {
    if (confirming) return;
    setConfirming(true);
    try {
      await onConfirm();
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-delete-title"
    >
      <div className="bg-surface border border-line rounded-xl max-w-md w-full shadow-2xl p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className={`p-2.5 rounded-lg shrink-0 ${iconBgClass}`}>
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 id="confirm-delete-title" className="text-base font-bold text-ink">
              {title}
            </h3>
            {itemLabel && (
              <p className="text-xs font-semibold text-ink mt-1 truncate">
                {itemLabel}
              </p>
            )}
            <p className="text-xs text-ink-muted mt-1.5 leading-relaxed">
              {message}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-line/70">
          <button
            type="button"
            disabled={confirming}
            onClick={onCancel}
            className="px-4 py-2 text-xs font-medium text-ink-muted hover:text-ink hover:bg-app-bg disabled:opacity-50 rounded-lg transition-colors"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={confirming}
            onClick={handleConfirmClick}
            className={`px-4 py-2 text-xs font-semibold text-white rounded-lg shadow-xs transition-colors disabled:opacity-50 ${confirmBtnClass}`}
          >
            {confirming ? 'Processando...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
