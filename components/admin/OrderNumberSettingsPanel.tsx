'use client';

import { useState, useTransition } from 'react';
import {
  saveOrderNumberFormat,
  type OrderNumberFormatConfig,
} from '@/app/admin/orders/actions';

export default function OrderNumberSettingsPanel({
  initialConfig,
}: {
  initialConfig: OrderNumberFormatConfig;
}) {
  const [open, setOpen] = useState(false);
  const [prefix, setPrefix] = useState(initialConfig.prefix);
  const [separator, setSeparator] = useState(initialConfig.separator);
  const [includeYear, setIncludeYear] = useState(initialConfig.include_year);
  const [padding, setPadding] = useState(initialConfig.padding);
  const [nextSequence, setNextSequence] = useState(initialConfig.next_sequence);
  const [feedback, setFeedback] = useState<{ msg: string; tone: 'success' | 'error' } | null>(null);
  const [pending, startTransition] = useTransition();

  const yearPart = includeYear ? `${new Date().getFullYear()}${separator}` : '';
  const seqPart = String(Math.max(1, nextSequence)).padStart(Math.min(8, Math.max(2, padding)), '0');
  const previewNumber = `${(prefix || 'RN').toUpperCase()}${separator}${yearPart}${seqPart}`;

  const handleSave = (event: React.FormEvent) => {
    event.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await saveOrderNumberFormat({
        prefix,
        separator,
        include_year: includeYear,
        padding,
        next_sequence: nextSequence,
      });
      if (res.error) setFeedback({ msg: res.error, tone: 'error' });
      else setFeedback({ msg: res.success || 'Saved.', tone: 'success' });
    });
  };

  return (
    <section className="mt-5 rounded-xl border border-[#e5e5e0] bg-white dark:border-[#2a2f2c] dark:bg-[#181b19]">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
        <div>
          <h2 className="text-[14px] font-semibold text-[#171916] dark:text-[#f1f2ee]">
            Order number format
          </h2>
          <p className="mt-0.5 text-[12px] text-[#5c615a] dark:text-[#9aa097]">
            Next order preview: <span className="font-mono-num font-semibold text-[#1c4532] dark:text-[#7bc49f]">{previewNumber}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="min-h-9 cursor-pointer rounded-lg border border-[#e5e5e0] bg-white px-3.5 py-1.5 text-[13px] font-medium text-[#171916] hover:bg-[#f6f6f4] dark:border-[#2a2f2c] dark:bg-[#181b19] dark:text-[#f1f2ee]"
        >
          {open ? 'Hide format settings' : 'Customize order #'}
        </button>
      </div>

      {open && (
        <form
          onSubmit={handleSave}
          className="grid gap-4 border-t border-[#e5e5e0] px-5 py-4 sm:grid-cols-2 lg:grid-cols-5 dark:border-[#2a2f2c]"
        >
          <label className="text-[12px] font-medium text-[#171916] dark:text-[#f1f2ee]">
            Prefix
            <input
              type="text"
              value={prefix}
              maxLength={12}
              onChange={(e) => setPrefix(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
              placeholder="RN"
              className="mt-1 min-h-9 w-full rounded-lg border border-[#e5e5e0] bg-white px-3 font-mono-num text-[13px] text-[#171916] dark:border-[#2a2f2c] dark:bg-[#111312] dark:text-[#f1f2ee]"
            />
          </label>
          <label className="text-[12px] font-medium text-[#171916] dark:text-[#f1f2ee]">
            Separator
            <select
              value={separator}
              onChange={(e) => setSeparator(e.target.value)}
              className="mt-1 min-h-9 w-full rounded-lg border border-[#e5e5e0] bg-white px-3 text-[13px] text-[#171916] dark:border-[#2a2f2c] dark:bg-[#111312] dark:text-[#f1f2ee]"
            >
              <option value="-">Hyphen (-)</option>
              <option value="/">Slash (/)</option>
              <option value="">None</option>
            </select>
          </label>
          <label className="text-[12px] font-medium text-[#171916] dark:text-[#f1f2ee]">
            Digits padding
            <input
              type="number"
              min={2}
              max={8}
              value={padding}
              onChange={(e) => setPadding(Number(e.target.value) || 4)}
              className="mt-1 min-h-9 w-full rounded-lg border border-[#e5e5e0] bg-white px-3 font-mono-num text-[13px] text-[#171916] dark:border-[#2a2f2c] dark:bg-[#111312] dark:text-[#f1f2ee]"
            />
          </label>
          <label className="text-[12px] font-medium text-[#171916] dark:text-[#f1f2ee]">
            Next sequence
            <input
              type="number"
              min={1}
              value={nextSequence}
              onChange={(e) => setNextSequence(Number(e.target.value) || 1)}
              className="mt-1 min-h-9 w-full rounded-lg border border-[#e5e5e0] bg-white px-3 font-mono-num text-[13px] text-[#171916] dark:border-[#2a2f2c] dark:bg-[#111312] dark:text-[#f1f2ee]"
            />
          </label>
          <div className="flex flex-col justify-end gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 text-[12px] text-[#171916] dark:text-[#f1f2ee]">
              <input
                type="checkbox"
                checked={includeYear}
                onChange={(e) => setIncludeYear(e.target.checked)}
                className="h-4 w-4 accent-[#1c4532]"
              />
              Include year ({new Date().getFullYear()})
            </label>
            <button
              type="submit"
              disabled={pending}
              className="min-h-9 cursor-pointer rounded-lg bg-[#1c4532] px-4 py-1.5 text-[13px] font-semibold text-white hover:bg-[#153526] disabled:opacity-60"
            >
              {pending ? 'Saving…' : 'Save format'}
            </button>
          </div>
          {feedback && (
            <p
              role={feedback.tone === 'error' ? 'alert' : 'status'}
              className={`sm:col-span-2 lg:col-span-5 text-[12px] font-medium ${
                feedback.tone === 'error' ? 'text-[#b91c1c]' : 'text-[#15803d]'
              }`}
            >
              {feedback.msg}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
