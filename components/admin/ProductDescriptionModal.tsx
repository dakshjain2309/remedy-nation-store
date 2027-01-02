'use client';

import { useEffect, useState, useTransition } from 'react';
import { updateProductDescription } from '@/app/admin/products/actions';

const MAX_DESCRIPTION_LENGTH = 10000;

export default function ProductDescriptionModal({
  productId,
  productName,
  initialDescription,
  onClose,
  onSaved,
}: {
  productId: string;
  productName: string;
  initialDescription: string | null;
  onClose: () => void;
  onSaved: (nextDescription: string | null) => void;
}) {
  const [text, setText] = useState(initialDescription ?? '');
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [pending, startTransition] = useTransition();

  const normalizedOriginal = (initialDescription ?? '').trim();
  const normalizedDraft = text.trim();
  const hasChanges = normalizedDraft !== normalizedOriginal;
  const overLimit = normalizedDraft.length > MAX_DESCRIPTION_LENGTH;

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !pending) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, pending]);

  const handleSave = (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setStatus('');

    if (overLimit) {
      setError(`Description must be ${MAX_DESCRIPTION_LENGTH.toLocaleString('en-IN')} characters or fewer.`);
      return;
    }

    startTransition(async () => {
      const res = await updateProductDescription({
        id: productId,
        description: normalizedDraft.length > 0 ? normalizedDraft : null,
      });

      if (!res.ok || !res.product) {
        setError(res.error || 'Could not save product description.');
        return;
      }

      const savedValue = res.product.description ?? null;
      setText(savedValue ?? '');
      onSaved(savedValue);
      setStatus(savedValue ? 'Description saved.' : 'Description cleared.');
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="description-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#e5e5e0] bg-[#faf8f4] p-6 shadow-2xl dark:border-[#2a2f2c] dark:bg-[#181b19]">
        <div className="flex items-start justify-between gap-4 border-b border-[#e5e5e0] pb-4 dark:border-[#2a2f2c]">
          <div className="min-w-0">
            <h2
              id="description-modal-title"
              className="text-lg font-semibold text-[#1c4532] dark:text-[#f1f2ee]"
            >
              Product Description
            </h2>
            <p className="mt-0.5 truncate text-sm text-[#5c615a] dark:text-[#9aa097]">
              {productName} ·{' '}
              {normalizedOriginal ? 'Editing existing description' : 'No description added yet'}
            </p>
          </div>
          <button
            type="button"
            disabled={pending}
            onClick={onClose}
            aria-label="Close description dialog"
            className="cursor-pointer rounded-lg p-1.5 text-[#5c615a] hover:bg-[#e5e5e0]/60 disabled:opacity-50 dark:hover:bg-[#2a2f2c]"
          >
            ✕
          </button>
        </div>

        {status && (
          <p
            role="status"
            className="mt-4 rounded-lg border border-[#15803d]/25 bg-[#edf3ef] px-3.5 py-2 text-xs font-medium text-[#1c4532]"
          >
            {status}
          </p>
        )}

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-lg border border-[#fecaca] bg-[#fef2f2] px-3.5 py-2 text-xs font-medium text-[#b91c1c]"
          >
            {error}
          </p>
        )}

        <form onSubmit={handleSave} className="mt-5 space-y-4">
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="product-description-input"
                className="text-xs font-medium text-[#464b44] dark:text-[#d1d5db]"
              >
                Description
              </label>
              <span
                className={`font-mono-num text-[11px] ${
                  overLimit ? 'font-semibold text-[#b91c1c]' : 'text-[#5c615a] dark:text-[#9aa097]'
                }`}
              >
                {normalizedDraft.length.toLocaleString('en-IN')} /{' '}
                {MAX_DESCRIPTION_LENGTH.toLocaleString('en-IN')}
              </span>
            </div>
            <textarea
              id="product-description-input"
              rows={9}
              value={text}
              disabled={pending}
              onChange={(e) => {
                setText(e.target.value);
                if (status) setStatus('');
                if (error) setError('');
              }}
              placeholder="Write a clear description covering materials, dimensions, usage, and Vastu placement details. Line breaks are preserved on the product page."
              className="w-full rounded-xl border border-[#d4cfc2] bg-white px-3.5 py-3 text-sm leading-relaxed text-[#171916] focus:border-[#1c4532] focus:outline-none disabled:opacity-60 dark:border-[#3c433e] dark:bg-[#111312] dark:text-[#f1f2ee]"
            />
            <p className="mt-1.5 text-[11px] text-[#5c615a] dark:text-[#9aa097]">
              Shown on the product page and used for Google search snippets. Leave blank and save to clear.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e5e5e0] pt-4 dark:border-[#2a2f2c]">
            <button
              type="button"
              disabled={pending || text.length === 0}
              onClick={() => {
                setText('');
                setStatus('');
                setError('');
              }}
              className="cursor-pointer rounded-lg border border-[#e5e5e0] bg-white px-3.5 py-2 text-xs font-medium text-[#5c615a] hover:bg-[#f2ede3] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#2a2f2c] dark:bg-[#111312] dark:text-[#d1d5db]"
            >
              Clear text
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={pending}
                onClick={onClose}
                className="cursor-pointer rounded-lg border border-[#e5e5e0] bg-white px-4 py-2 text-xs font-medium text-[#464b44] hover:bg-[#f2ede3] disabled:opacity-50 dark:border-[#2a2f2c] dark:bg-[#111312] dark:text-[#d1d5db]"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={pending || !hasChanges || overLimit}
                className="cursor-pointer rounded-lg bg-[#1c4532] px-4 py-2 text-xs font-semibold text-white hover:bg-[#153526] disabled:cursor-not-allowed disabled:opacity-40 dark:bg-[#3d7a5c] dark:hover:bg-[#4a8d6c]"
              >
                {pending ? 'Saving…' : 'Save description'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
