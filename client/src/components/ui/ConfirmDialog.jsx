import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, X } from 'lucide-react';

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  loading = false,
  onConfirm,
  onCancel,
}) {
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs">
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.14 }}
            className="surface-card rounded-xl border border-strong w-full max-w-md p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="flex items-center gap-2.5">
                {destructive && (
                  <div className="p-2 rounded-lg bg-rose-500/12 border border-rose-500/25 text-rose-400">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                )}
                <h3 className="text-sm font-semibold text-primary">{title}</h3>
              </div>
              <button
                onClick={onCancel}
                className="text-muted hover:text-primary transition-colors p-1"
                aria-label="Close dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-secondary leading-relaxed mb-5">{description}</p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onCancel}
                disabled={loading}
                className="px-3.5 py-1.5 rounded-md text-xs font-medium surface-elevated text-secondary hover:text-primary border border-subtle transition-colors"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                onClick={onConfirm}
                disabled={loading}
                className={`px-3.5 py-1.5 rounded-md text-xs font-medium text-white transition-colors disabled:opacity-50 ${
                  destructive
                    ? 'bg-rose-600 hover:bg-rose-500'
                    : 'bg-violet-600 hover:bg-violet-500'
                }`}
              >
                {loading ? 'Processing...' : confirmLabel}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
