'use client';

import { useRef, useState, useTransition } from 'react';
import { createClient } from '@/lib/supabase/client';
import {
  addProductImage,
  deleteProductImage,
  reorderProductImages,
  updateProductImage,
  type AdminProductImageRow,
} from '@/app/admin/products/actions';

const MAX_IMAGES = 10;
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

function getExtension(type: string): string {
  if (type === 'image/png') return 'png';
  if (type === 'image/webp') return 'webp';
  return 'jpg';
}

function validateFile(file: File): string | null {
  if (!ALLOWED_TYPES.includes(file.type)) {
    return 'Only JPG, PNG, and WebP images are allowed.';
  }
  if (file.size > MAX_FILE_SIZE) {
    return 'Each image must be 5 MB or smaller.';
  }
  return null;
}

function extractBucketPath(url: string): string | null {
  const marker = '/storage/v1/object/public/product-images/';
  const index = url.indexOf(marker);
  if (index === -1) return null;
  const raw = decodeURIComponent(url.slice(index + marker.length).split('?')[0] ?? '');
  if (!raw || raw.includes('..') || raw.startsWith('/')) return null;
  return raw;
}

export default function ProductImagesModal({
  productId,
  productName,
  initialImages,
  onClose,
  onChanged,
}: {
  productId: string;
  productName: string;
  initialImages: AdminProductImageRow[];
  onClose: () => void;
  onChanged: (nextImages: AdminProductImageRow[]) => void;
}) {
  const [images, setImages] = useState<AdminProductImageRow[]>(() =>
    [...initialImages].sort((a, b) => a.position - b.position)
  );
  const [drafts, setDrafts] = useState<Record<string, { url: string; alt_text: string }>>(() =>
    Object.fromEntries(
      initialImages.map((img) => [img.id, { url: img.url, alt_text: img.alt_text ?? '' }])
    )
  );
  const [newUrl, setNewUrl] = useState('');
  const [newAlt, setNewAlt] = useState(productName);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [pending, startTransition] = useTransition();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const isBusy = uploading || pending || Boolean(busyId);
  const remainingSlots = Math.max(0, MAX_IMAGES - images.length);

  const syncImages = (next: AdminProductImageRow[]) => {
    const sorted = [...next].sort((a, b) => a.position - b.position);
    setImages(sorted);
    setDrafts((prev) => {
      const updated = { ...prev };
      for (const img of sorted) {
        if (!updated[img.id]) {
          updated[img.id] = { url: img.url, alt_text: img.alt_text ?? '' };
        }
      }
      return updated;
    });
    onChanged(sorted);
  };

  const getDraft = (img: AdminProductImageRow) =>
    drafts[img.id] ?? { url: img.url, alt_text: img.alt_text ?? '' };

  const setDraftField = (id: string, field: 'url' | 'alt_text', value: string) => {
    const current = images.find((img) => img.id === id);
    setDrafts((prev) => ({
      ...prev,
      [id]: {
        url: prev[id]?.url ?? current?.url ?? '',
        alt_text: prev[id]?.alt_text ?? current?.alt_text ?? '',
        [field]: value,
      },
    }));
  };

  const handleUploadNew = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (files.length === 0) return;

    setError('');
    setStatus('');

    if (files.length > remainingSlots) {
      setError(
        remainingSlots === 0
          ? `Maximum ${MAX_IMAGES} images per product. Remove an image to add another.`
          : `You can add up to ${remainingSlots} more image${remainingSlots === 1 ? '' : 's'}.`
      );
      return;
    }

    for (const file of files) {
      const err = validateFile(file);
      if (err) {
        setError(err);
        return;
      }
    }

    setUploading(true);
    const supabase = createClient();
    let currentList = [...images];

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setStatus(`Uploading image ${i + 1} of ${files.length}…`);
        const path = `${productId}/${crypto.randomUUID()}.${getExtension(file.type)}`;

        const { error: uploadError } = await supabase.storage
          .from('product-images')
          .upload(path, file, {
            contentType: file.type,
            upsert: false,
          });

        if (uploadError) {
          throw new Error(`Upload failed: ${uploadError.message}`);
        }

        const { data: publicData } = supabase.storage.from('product-images').getPublicUrl(path);
        const res = await addProductImage({
          product_id: productId,
          url: publicData.publicUrl,
          alt_text: newAlt.trim() || productName,
          position: currentList.length,
        });

        if (!res.ok || !res.image) {
          await supabase.storage.from('product-images').remove([path]);
          throw new Error(res.error || 'Could not save uploaded image.');
        }

        currentList = [...currentList, res.image];
        setDrafts((prev) => ({
          ...prev,
          [res.image!.id]: {
            url: res.image!.url,
            alt_text: res.image!.alt_text ?? '',
          },
        }));
        syncImages(currentList);
      }

      setStatus(
        files.length === 1
          ? 'Image uploaded and saved.'
          : `${files.length} images uploaded and saved.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload images.');
      setStatus('');
    } finally {
      setUploading(false);
    }
  };

  const handleAddByUrl = (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setStatus('');

    if (remainingSlots === 0) {
      setError(`Maximum ${MAX_IMAGES} images per product.`);
      return;
    }

    const trimmedUrl = newUrl.trim();
    if (!trimmedUrl) {
      setError('Enter an image URL.');
      return;
    }

    startTransition(async () => {
      const res = await addProductImage({
        product_id: productId,
        url: trimmedUrl,
        alt_text: newAlt.trim() || productName,
        position: images.length,
      });

      if (!res.ok || !res.image) {
        setError(res.error || 'Could not add image.');
        return;
      }

      setDrafts((prev) => ({
        ...prev,
        [res.image!.id]: {
          url: res.image!.url,
          alt_text: res.image!.alt_text ?? '',
        },
      }));
      syncImages([...images, res.image]);
      setNewUrl('');
      setStatus('Image added.');
    });
  };

  const handleSaveDetails = (img: AdminProductImageRow) => {
    setError('');
    setStatus('');
    const draft = getDraft(img);
    setBusyId(img.id);

    startTransition(async () => {
      const res = await updateProductImage({
        id: img.id,
        product_id: productId,
        url: draft.url.trim(),
        alt_text: draft.alt_text.trim() || null,
      });

      setBusyId(null);
      if (!res.ok || !res.image) {
        setError(res.error || 'Could not update image.');
        return;
      }

      setDrafts((prev) => ({
        ...prev,
        [res.image!.id]: {
          url: res.image!.url,
          alt_text: res.image!.alt_text ?? '',
        },
      }));
      syncImages(images.map((item) => (item.id === res.image!.id ? res.image! : item)));
      setStatus('Image details updated.');
    });
  };

  const handleReplaceFile = async (
    img: AdminProductImageRow,
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const validationError = validateFile(file);
    if (validationError) {
      setError(validationError);
      return;
    }

    setError('');
    setStatus('Replacing image…');
    setBusyId(img.id);
    const supabase = createClient();
    const newPath = `${productId}/${crypto.randomUUID()}.${getExtension(file.type)}`;

    try {
      const { error: uploadError } = await supabase.storage
        .from('product-images')
        .upload(newPath, file, {
          contentType: file.type,
          upsert: false,
        });

      if (uploadError) {
        throw new Error(`Upload failed: ${uploadError.message}`);
      }

      const { data: publicData } = supabase.storage.from('product-images').getPublicUrl(newPath);
      const draft = getDraft(img);
      const res = await updateProductImage({
        id: img.id,
        product_id: productId,
        url: publicData.publicUrl,
        alt_text: draft.alt_text.trim() || productName,
      });

      if (!res.ok || !res.image) {
        await supabase.storage.from('product-images').remove([newPath]);
        throw new Error(res.error || 'Could not replace image.');
      }

      const oldPath = extractBucketPath(img.url);
      if (oldPath && oldPath !== newPath) {
        await supabase.storage.from('product-images').remove([oldPath]);
      }

      setDrafts((prev) => ({
        ...prev,
        [res.image!.id]: {
          url: res.image!.url,
          alt_text: res.image!.alt_text ?? '',
        },
      }));
      syncImages(images.map((item) => (item.id === res.image!.id ? res.image! : item)));
      setStatus('Image replaced.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to replace image.');
      setStatus('');
    } finally {
      setBusyId(null);
    }
  };

  const applyOrder = (ordered: AdminProductImageRow[]) => {
    setError('');
    setStatus('');
    startTransition(async () => {
      const res = await reorderProductImages({
        product_id: productId,
        orderedIds: ordered.map((img) => img.id),
      });
      if (!res.ok || !res.images) {
        setError(res.error || 'Could not reorder images.');
        return;
      }
      syncImages(res.images);
      setStatus('Image order updated.');
    });
  };

  const moveImage = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= images.length) return;
    const next = [...images];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    applyOrder(next);
  };

  const makeMainImage = (index: number) => {
    if (index === 0) return;
    const next = [...images];
    const [chosen] = next.splice(index, 1);
    next.unshift(chosen);
    applyOrder(next);
  };

  const handleDelete = (img: AdminProductImageRow) => {
    setError('');
    setStatus('');
    setBusyId(img.id);

    startTransition(async () => {
      const res = await deleteProductImage({ id: img.id, product_id: productId });
      setBusyId(null);
      setConfirmDeleteId(null);

      if (!res.ok || !res.images) {
        setError(res.error || 'Could not remove image.');
        return;
      }

      setDrafts((prev) => {
        const next = { ...prev };
        delete next[img.id];
        return next;
      });
      syncImages(res.images);
      setStatus('Image deleted.');
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="images-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-[#e5e5e0] bg-[#faf8f4] p-6 shadow-2xl dark:border-[#2a2f2c] dark:bg-[#181b19]">
        <div className="flex items-start justify-between gap-4 border-b border-[#e5e5e0] pb-4 dark:border-[#2a2f2c]">
          <div>
            <h2
              id="images-modal-title"
              className="text-lg font-semibold text-[#1c4532] dark:text-[#f1f2ee]"
            >
              Product Images
            </h2>
            <p className="mt-0.5 text-sm text-[#5c615a] dark:text-[#9aa097]">
              {productName} ·{' '}
              <span className="font-mono-num">
                {images.length}/{MAX_IMAGES}
              </span>{' '}
              images · First image is the main storefront photo
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close images dialog"
            className="cursor-pointer rounded-lg p-1.5 text-[#5c615a] hover:bg-[#e5e5e0]/60 dark:hover:bg-[#2a2f2c]"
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

        {/* Existing Images Grid */}
        <div className="mt-5">
          {images.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#c7c9c2] bg-white px-4 py-8 text-center text-sm text-[#5c615a] dark:border-[#3c433e] dark:bg-[#111312]">
              No images added for this product yet. Upload files or paste an image URL below.
            </p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {images.map((img, index) => {
                const draft = getDraft(img);
                const hasChanges =
                  draft.url.trim() !== img.url || draft.alt_text.trim() !== (img.alt_text ?? '');
                const isMain = index === 0;
                const rowBusy = busyId === img.id;

                return (
                  <div
                    key={img.id}
                    className={`flex flex-col gap-3 rounded-xl border bg-white p-3.5 dark:bg-[#111312] ${
                      isMain
                        ? 'border-[#1c4532]/50'
                        : 'border-[#e5e5e0] dark:border-[#2a2f2c]'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-lg border border-[#e5e5e0] bg-[#f2ede3] dark:border-[#2a2f2c]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={draft.url.trim() || img.url}
                          alt={draft.alt_text || productName}
                          className="h-full w-full object-cover"
                        />
                      </div>

                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#1c4532] dark:text-[#7bc49f]">
                            {isMain ? 'Main image (#1)' : `Image #${index + 1}`}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={isBusy || index === 0}
                              onClick={() => moveImage(index, -1)}
                              aria-label={`Move image ${index + 1} earlier`}
                              className="cursor-pointer rounded border border-[#e5e5e0] px-1.5 py-0.5 text-xs text-[#464b44] hover:bg-[#f2ede3] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#2a2f2c] dark:text-[#d1d5db]"
                            >
                              ←
                            </button>
                            <button
                              type="button"
                              disabled={isBusy || index === images.length - 1}
                              onClick={() => moveImage(index, 1)}
                              aria-label={`Move image ${index + 1} later`}
                              className="cursor-pointer rounded border border-[#e5e5e0] px-1.5 py-0.5 text-xs text-[#464b44] hover:bg-[#f2ede3] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#2a2f2c] dark:text-[#d1d5db]"
                            >
                              →
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          <input
                            ref={(el) => {
                              replaceInputRefs.current[img.id] = el;
                            }}
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="hidden"
                            onChange={(e) => handleReplaceFile(img, e)}
                          />
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => replaceInputRefs.current[img.id]?.click()}
                            className="cursor-pointer rounded-md border border-[#1c4532] px-2.5 py-1 text-xs font-medium text-[#1c4532] hover:bg-[#edf3ef] disabled:opacity-50"
                          >
                            {rowBusy ? 'Updating…' : 'Replace file'}
                          </button>
                          {!isMain && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => makeMainImage(index)}
                              className="cursor-pointer rounded-md border border-[#e5e5e0] px-2.5 py-1 text-xs font-medium text-[#464b44] hover:bg-[#f2ede3] disabled:opacity-50 dark:border-[#2a2f2c] dark:text-[#d1d5db]"
                            >
                              Set as main
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="block text-[11px] font-medium text-[#5c615a]">
                        Alt text (accessibility & SEO)
                        <input
                          type="text"
                          value={draft.alt_text}
                          maxLength={300}
                          onChange={(e) => setDraftField(img.id, 'alt_text', e.target.value)}
                          placeholder="Describe this product photo"
                          className="mt-1 min-h-8 w-full rounded-md border border-[#d4cfc2] bg-white px-2.5 text-xs text-[#171916] focus:border-[#1c4532] focus:outline-none dark:border-[#3c433e] dark:bg-[#181b19] dark:text-[#f1f2ee]"
                        />
                      </label>
                      <label className="block text-[11px] font-medium text-[#5c615a]">
                        Image URL
                        <input
                          type="text"
                          value={draft.url}
                          onChange={(e) => setDraftField(img.id, 'url', e.target.value)}
                          placeholder="https://..."
                          className="mt-1 min-h-8 w-full rounded-md border border-[#d4cfc2] bg-white px-2.5 font-mono-num text-[11px] text-[#171916] focus:border-[#1c4532] focus:outline-none dark:border-[#3c433e] dark:bg-[#181b19] dark:text-[#f1f2ee]"
                        />
                      </label>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e5e5e0] pt-2.5 dark:border-[#2a2f2c]">
                      {confirmDeleteId === img.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDelete(img)}
                            className="cursor-pointer rounded-md bg-[#b91c1c] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#991b1b] disabled:opacity-50"
                          >
                            Confirm delete
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteId(null)}
                            className="cursor-pointer rounded-md border border-[#e5e5e0] px-2.5 py-1 text-xs text-[#5c615a]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteId(img.id)}
                          className="cursor-pointer rounded-md border border-[#fecaca] px-2.5 py-1 text-xs font-medium text-[#b91c1c] hover:bg-[#fef2f2] disabled:opacity-50"
                        >
                          Remove
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={isBusy || !hasChanges}
                        onClick={() => handleSaveDetails(img)}
                        className="cursor-pointer rounded-md bg-[#1c4532] px-3 py-1 text-xs font-semibold text-white hover:bg-[#153526] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {rowBusy ? 'Saving…' : 'Save changes'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Add New Images Panel */}
        <div className="mt-6 rounded-xl border border-[#e5e5e0] bg-white p-4 dark:border-[#2a2f2c] dark:bg-[#111312]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[#1c4532] dark:text-[#f1f2ee]">
                Add new images
              </h3>
              <p className="text-xs text-[#5c615a]">
                Upload JPG, PNG, or WebP files (max 5 MB each) or add an image URL.
              </p>
            </div>
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="hidden"
                onChange={handleUploadNew}
              />
              <button
                type="button"
                disabled={isBusy || remainingSlots === 0}
                onClick={() => fileInputRef.current?.click()}
                className="min-h-9 cursor-pointer rounded-lg bg-[#1c4532] px-4 text-xs font-semibold text-white hover:bg-[#153526] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {uploading ? 'Uploading…' : `Upload photos (${remainingSlots} left)`}
              </button>
            </div>
          </div>

          <form onSubmit={handleAddByUrl} className="mt-4 grid gap-3 border-t border-[#e5e5e0] pt-4 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_auto] dark:border-[#2a2f2c]">
            <input
              type="text"
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              disabled={isBusy || remainingSlots === 0}
              placeholder="Or paste image URL (https://...)"
              className="min-h-9 w-full rounded-lg border border-[#e5e5e0] bg-white px-3 font-mono-num text-xs text-[#171916] focus:border-[#1c4532] focus:outline-none dark:border-[#2a2f2c] dark:bg-[#181b19] dark:text-[#f1f2ee]"
            />
            <input
              type="text"
              value={newAlt}
              maxLength={300}
              onChange={(e) => setNewAlt(e.target.value)}
              disabled={isBusy || remainingSlots === 0}
              placeholder="Alt text (optional)"
              className="min-h-9 w-full rounded-lg border border-[#e5e5e0] bg-white px-3 text-xs text-[#171916] focus:border-[#1c4532] focus:outline-none dark:border-[#2a2f2c] dark:bg-[#181b19] dark:text-[#f1f2ee]"
            />
            <button
              type="submit"
              disabled={isBusy || remainingSlots === 0 || !newUrl.trim()}
              className="min-h-9 cursor-pointer rounded-lg border border-[#1c4532] px-4 text-xs font-semibold text-[#1c4532] hover:bg-[#edf3ef] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Add URL
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
