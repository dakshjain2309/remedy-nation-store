'use client';

import Link from 'next/link';
import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { rollbackHomepageVersion } from '../actions';

export type HistoryVersion = {
  id: string;
  version_number: number;
  created_at: string;
  published_at: string | null;
  section_count: number | null;
  events: Array<{
    action: 'publish' | 'rollback';
    created_at: string;
  }>;
  is_current_draft: boolean;
  is_currently_published: boolean;
  can_restore: boolean;
};

export default function HistoryList({ versions }: { versions: HistoryVersion[] }) {
  const router = useRouter();
  const pendingVersion = useRef<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [restoringId, setRestoringId] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  function restore(version: HistoryVersion) {
    if (pendingVersion.current || !version.can_restore || version.is_currently_published) return;
    if (
      !window.confirm(
        `Restore homepage version ${version.version_number}? This changes the live homepage, but leaves the current draft unchanged.`
      )
    ) {
      return;
    }

    pendingVersion.current = version.id;
    setRestoringId(version.id);
    setError('');
    setSuccess('');
    startTransition(async () => {
      try {
        const result = await rollbackHomepageVersion(version.id);
        setSuccess(
          result.alreadyCurrent
            ? `Version ${version.version_number} is already the live homepage.`
            : `Homepage restored to version ${version.version_number}. Your draft was preserved.`
        );
        router.refresh();
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Unable to restore this version.');
      } finally {
        pendingVersion.current = null;
        setRestoringId('');
      }
    });
  }

  return (
    <div className="mt-6 space-y-4">
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}
      {success && (
        <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-800">
          {success}
        </p>
      )}

      {versions.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-600">
          No homepage versions have been saved yet.
        </div>
      ) : (
        versions.map((version) => (
          <article
            key={version.id}
            className="rounded-xl border border-gray-200 bg-white p-4 sm:p-5"
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-semibold text-gray-900">
                    Version {version.version_number}
                  </h2>
                  {version.is_current_draft && <Badge color="blue">Current draft</Badge>}
                  {version.is_currently_published && <Badge color="green">Live</Badge>}
                  {version.can_restore && <Badge color="gray">Previously published</Badge>}
                </div>
                <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                  <DateValue label="Created" value={version.created_at} />
                  <DateValue label="First published" value={version.published_at} />
                  <div className="flex gap-2 text-gray-600">
                    <dt>Sections</dt>
                    <dd>{version.section_count ?? 'Invalid document'}</dd>
                  </div>
                </dl>
                {version.events.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {version.events.map((event, index) => (
                      <span
                        key={`${version.id}-${event.action}-${event.created_at}-${index}`}
                        className="rounded-md bg-gray-50 px-2.5 py-1 text-xs text-gray-600"
                      >
                        {event.action === 'publish' ? 'Published' : 'Rolled back to'}{' '}
                        {formatDate(event.created_at)}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <Link
                  href={`/admin/content/homepage/history/${encodeURIComponent(version.id)}/preview`}
                  className="inline-flex min-h-10 items-center justify-center rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  Inspect version
                </Link>
                {version.can_restore && (
                  <button
                    type="button"
                    onClick={() => restore(version)}
                    disabled={
                      isPending ||
                      version.is_currently_published ||
                      !version.can_restore
                    }
                    className="inline-flex min-h-10 items-center justify-center rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isPending && restoringId === version.id
                      ? 'Restoring…'
                      : version.is_currently_published
                        ? 'Current version'
                        : 'Restore'}
                  </button>
                )}
              </div>
            </div>
          </article>
        ))
      )}
    </div>
  );
}

function Badge({ children, color }: { children: string; color: 'blue' | 'green' | 'gray' }) {
  const classes = {
    blue: 'bg-blue-50 text-blue-800',
    green: 'bg-green-50 text-green-800',
    gray: 'bg-gray-100 text-gray-700',
  };
  return (
    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${classes[color]}`}>
      {children}
    </span>
  );
}

function DateValue({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex gap-2 text-gray-600">
      <dt>{label}</dt>
      <dd>{value ? formatDate(value) : '—'}</dd>
    </div>
  );
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Unknown date'
    : new Intl.DateTimeFormat('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(date);
}
