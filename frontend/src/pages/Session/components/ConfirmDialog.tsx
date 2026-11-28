interface ConfirmDialogProps {
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmDialog({
  title,
  description,
  confirmLabel,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <div className="bg-vip-bg/80 fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
      <div className="border-vip-line bg-vip-panel w-full max-w-sm rounded-2xl border px-8 py-8 shadow-2xl">
        <h2 className="mb-2 text-center text-xl font-bold">{title}</h2>
        <p className="text-vip-muted mb-8 text-center text-sm">{description}</p>
        <div className="flex gap-3">
          <button
            onClick={onCancel}
            className="border-vip-line hover:bg-vip-line w-full cursor-pointer rounded-lg border px-4 py-2.5 text-sm font-medium transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className="bg-vip-coral text-vip-ink w-full cursor-pointer rounded-lg px-4 py-2.5 text-sm font-bold transition-opacity hover:opacity-90"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
