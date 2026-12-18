import React, { useState } from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';

interface ConfirmDeleteModalProps {
  open: boolean;
  title: string;
  itemLabel: string;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => Promise<void> | void;
}

export function ConfirmDeleteModal({
  open,
  title,
  itemLabel,
  deleting,
  onCancel,
  onConfirm,
}: ConfirmDeleteModalProps) {
  const [reason, setReason] = useState('Kesalahan pengisian data di lapangan');

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 text-red-700">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <h3 className="font-display font-bold text-base text-[#102A43]">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={deleting}
            className="p-1 rounded-md text-slate-400 hover:text-slate-600 cursor-pointer"
            aria-label="Tutup konfirmasi"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900 space-y-1">
          <div>
            Data berikut akan dihapus permanen dari Cloud Firestore:
          </div>
          <div className="font-mono font-bold text-sm">{itemLabel}</div>
          <div className="text-red-700">
            Tindakan ini hanya tersedia untuk Administrator dan tercatat otomatis pada Log Aktivitas (Audit Trail).
          </div>
        </div>

        <label className="block">
          <span className="block text-xs font-medium text-slate-600 mb-1">
            Alasan Penghapusan (Tercatat di Log Audit)
          </span>
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Contoh: Kesalahan pengisian data di lapangan"
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg min-h-[42px]"
          />
        </label>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            disabled={deleting}
            className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => onConfirm(reason.trim() || 'Kesalahan pengisian data')}
            disabled={deleting}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{deleting ? 'Menghapus...' : 'Hapus Permanen'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
