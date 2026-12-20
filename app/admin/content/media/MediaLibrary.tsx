'use client';

import { useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Image from 'next/image';

export type MediaItem = {
  id: string;
  filename: string;
  alt_text: string;
  content_type: string;
  byte_size: number;
  created_at: string;
  is_published: boolean;
};

export default function MediaLibrary({ items }: { items: MediaItem[] }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [copiedId, setCopiedId] = useState('');

  function handleUpload(formData: FormData) {
    setError('');
    setSuccess('');
    startTransition(async () => {
      try {
        const response = await fetch('/api/admin/cms-media', {
          method: 'POST',
          body: formData,
        });
        const result = await response.json() as { error?: string };
        if (!response.ok) {
          throw new Error(result.error || 'Unable to upload the image.');
        }
        formRef.current?.reset();
        setSuccess('Image uploaded to the private draft library.');
        router.refresh();
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Unable to upload the image.');
      }
    });
  }

  async function copyId(id: string) {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(''), 1500);
    } catch {
      setError('Unable to copy the media ID. Select and copy it manually.');
    }
  }

  return (
    <div className="mt-6 space-y-6">
      <section className="rounded-xl border border-gray-200 bg-white p-4 sm:p-6">
        <h2 className="text-lg font-semibold text-gray-900">Upload an image</h2>
        <p className="mt-1 text-sm text-gray-600">
          Images are uploaded to private draft storage and are only previewable by administrators.
          Maximum size: 10 MB.
        </p>
        <form
          ref={formRef}
          action={handleUpload}
          className="mt-4 grid gap-4 sm:grid-cols-2"
        >
          <label className="block text-sm font-medium text-gray-700 sm:col-span-2">
            Image file
            <input
              type="file"
              name="image"
              required
              accept="image/jpeg,image/png,image/webp,image/avif"
              className="mt-1 block min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 file:mr-3 file:rounded file:border-0 file:bg-gray-100 file:px-3 file:py-1.5"
            />
          </label>
          <label className="block text-sm font-medium text-gray-700 sm:col-span-2">
            Alternative text (optional)
            <input
              type="text"
              name="alt_text"
              maxLength={500}
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-gray-700 focus:ring-1 focus:ring-gray-700"
            />
          </label>
          {error && (
            <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 sm:col-span-2">
              {error}
            </p>
          )}
          {success && (
            <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-700 sm:col-span-2">
              {success}
            </p>
          )}
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={isPending}
              className="min-h-11 rounded-lg bg-gray-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-gray-700 disabled:cursor-wait disabled:opacity-60"
            >
              {isPending ? 'Uploading…' : 'Upload image'}
            </button>
          </div>
        </form>
      </section>

      <section aria-labelledby="media-library-heading">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="media-library-heading" className="text-lg font-semibold text-gray-900">
              CMS media library
            </h2>
            <p className="mt-1 text-sm text-gray-600">
              {items.length} {items.length === 1 ? 'image' : 'images'} registered
            </p>
          </div>
          <Link
            href="/admin/content/homepage"
            className="inline-flex min-h-10 items-center rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Select in Homepage Editor
          </Link>
        </div>

        {items.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-gray-300 bg-white p-10 text-center text-sm text-gray-600">
            No CMS images uploaded yet.
          </div>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <article key={item.id} className="overflow-hidden rounded-xl border border-gray-200 bg-white">
                <div className="relative aspect-[4/3] bg-gray-100">
                  <Image
                    src={`/admin/content/media/${item.id}/preview`}
                    alt={item.alt_text || 'CMS media preview'}
                    fill
                    unoptimized
                    className="object-contain"
                  />
                </div>
                <div className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="break-all text-sm font-medium text-gray-900">{item.filename}</p>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
                      item.is_published
                        ? 'bg-green-50 text-green-700'
                        : 'bg-amber-50 text-amber-800'
                    }`}>
                      {item.is_published ? 'Published' : 'Draft'}
                    </span>
                  </div>
                  <dl className="grid grid-cols-2 gap-x-2 gap-y-1 text-xs text-gray-600">
                    <dt>Format</dt><dd className="text-right">{item.content_type}</dd>
                    <dt>File size</dt><dd className="text-right">{formatBytes(item.byte_size)}</dd>
                    <dt>Uploaded</dt><dd className="text-right">{formatDate(item.created_at)}</dd>
                  </dl>
                  <div className="flex items-center gap-2 border-t border-gray-100 pt-3">
                    <code className="min-w-0 flex-1 truncate text-xs text-gray-600">{item.id}</code>
                    <button
                      type="button"
                      onClick={() => copyId(item.id)}
                      className="min-h-9 shrink-0 rounded-lg border border-gray-300 px-3 text-xs font-medium text-gray-700 hover:bg-gray-50"
                    >
                      {copiedId === item.id ? 'Copied' : 'Copy ID'}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Unknown'
    : new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(date);
}
