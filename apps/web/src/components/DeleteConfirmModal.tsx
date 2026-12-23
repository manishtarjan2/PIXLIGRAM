import React, { useEffect, useState } from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';

export interface DeleteConfirmRequest {
  title: string;
  description: string;
  confirmWord?: string;
  confirmButtonLabel?: string;
  onConfirm: () => Promise<void> | void;
}

interface DeleteConfirmModalProps {
  request: DeleteConfirmRequest | null;
  onClose: () => void;
}

export const DeleteConfirmModal: React.FC<DeleteConfirmModalProps> = ({ request, onClose }) => {
  const [typedText, setTypedText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const requiredWord = (request?.confirmWord || 'delete').trim().toLowerCase();
  const isMatched = typedText.trim().toLowerCase() === requiredWord;

  useEffect(() => {
    setTypedText('');
    setSubmitting(false);
  }, [request]);

  useEffect(() => {
    if (!request) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [request, submitting, onClose]);

  if (!request) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isMatched || submitting) return;
    setSubmitting(true);
    try {
      await request.onConfirm();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-slate-900 border border-rose-500/40 shadow-2xl overflow-hidden animate-fade-in"
        onClick={e => e.stopPropagation()}
      >
        <div className="p-5 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/40 flex items-center justify-center text-rose-400 shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h3 className="text-sm sm:text-base font-extrabold text-white truncate">{request.title}</h3>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white disabled:opacity-50"
            aria-label="Close delete confirmation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{request.description}</p>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300 block">
              Type <span className="px-1.5 py-0.5 rounded bg-rose-950 text-rose-300 font-mono font-bold border border-rose-700/50">{requiredWord}</span> to confirm:
            </label>
            <input
              type="text"
              autoFocus
              value={typedText}
              onChange={e => setTypedText(e.target.value)}
              placeholder={`Write "${requiredWord}" here`}
              disabled={submitting}
              autoComplete="off"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 font-mono focus:outline-none focus:border-rose-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!isMatched || submitting}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:bg-rose-950/60 disabled:text-rose-400/50 disabled:border-rose-800/40 text-white text-xs font-extrabold inline-flex items-center gap-1.5 border border-rose-500/40 transition-all"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{submitting ? 'Deleting...' : request.confirmButtonLabel || 'Confirm Delete'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
