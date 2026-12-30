'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { formatINR } from '@/lib/erp/export-excel';
import type { DateRangePreset } from '@/lib/erp/numbering';

export function useMounted() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const id = window.requestAnimationFrame(() => setMounted(true));
    return () => window.cancelAnimationFrame(id);
  }, []);
  return mounted;
}

export function ErpPageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <div className="no-print flex flex-wrap items-end justify-between gap-4 border-b border-[#e5e5e0] pb-5 dark:border-[#2a2f2c]">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-[#171916] dark:text-[#f1f2ee] sm:text-[26px] [text-wrap:balance]">
          {title}
        </h1>
        <p className="mt-1 text-[14px] text-[#5c615a] dark:text-[#9aa097]">{description}</p>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
    </div>
  );
}

export function ErpKpiGrid({
  items,
  cols = 4,
}: {
  items: Array<{
    label: string;
    value: string;
    meta?: string;
    tone?: 'neutral' | 'positive' | 'warn' | 'danger';
  }>;
  cols?: 2 | 3 | 4 | 5;
}) {
  const gridCols =
    cols === 5
      ? 'lg:grid-cols-5'
      : cols === 3
        ? 'lg:grid-cols-3'
        : cols === 2
          ? 'lg:grid-cols-2'
          : 'lg:grid-cols-4';
  return (
    <section
      className={`mt-5 grid grid-cols-2 divide-x divide-y divide-[#e5e5e0] overflow-hidden rounded-xl border border-[#e5e5e0] bg-white dark:divide-[#2a2f2c] dark:border-[#2a2f2c] dark:bg-[#181b19] ${gridCols}`}
    >
      {items.map((item) => {
        const valueColor =
          item.tone === 'positive'
            ? 'text-[#15803d] dark:text-[#4ade80]'
            : item.tone === 'warn'
              ? 'text-[#b45309] dark:text-[#f59e0b]'
              : item.tone === 'danger'
                ? 'text-[#b91c1c] dark:text-[#f87171]'
                : 'text-[#171916] dark:text-[#f1f2ee]';
        return (
          <div key={item.label} className="p-4 sm:p-5">
            <p className="text-[12px] font-medium text-[#5c615a] dark:text-[#9aa097]">{item.label}</p>
            <p className={`font-mono-num mt-1.5 text-[20px] font-semibold leading-tight tracking-tight sm:text-[22px] ${valueColor}`}>
              {item.value}
            </p>
            {item.meta && (
              <p className="mt-1 text-[12px] text-[#5c615a] dark:text-[#9aa097]">{item.meta}</p>
            )}
          </div>
        );
      })}
    </section>
  );
}

export function ErpTabs<T extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: Array<{ id: T; label: string; count?: number }>;
  active: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className="no-print flex flex-wrap items-center gap-1 rounded-lg bg-[#efefeb] p-1 dark:bg-[#212522]">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          onClick={() => onChange(tab.id)}
          className={`inline-flex min-h-8 items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            active === tab.id
              ? 'bg-white font-semibold text-[#171916] shadow-sm dark:bg-[#181b19] dark:text-[#f1f2ee]'
              : 'font-medium text-[#5c615a] hover:text-[#171916] dark:text-[#9aa097] dark:hover:text-[#f1f2ee]'
          }`}
        >
          <span>{tab.label}</span>
          {tab.count !== undefined && (
            <span className="font-mono-num text-[11px] opacity-75">{tab.count}</span>
          )}
        </button>
      ))}
    </div>
  );
}

export function ErpDateFilter({
  preset,
  onPresetChange,
  customStart,
  customEnd,
  onCustomChange,
}: {
  preset: DateRangePreset;
  onPresetChange: (preset: DateRangePreset) => void;
  customStart: string;
  customEnd: string;
  onCustomChange: (start: string, end: string) => void;
}) {
  return (
    <div className="no-print flex flex-wrap items-center gap-2">
      <select
        aria-label="Date range"
        value={preset}
        onChange={(e) => onPresetChange(e.target.value as DateRangePreset)}
        className="min-h-9 rounded-lg border border-[#e5e5e0] bg-white px-3 py-1.5 text-[13px] font-medium text-[#171916] focus:border-[#1c4532] focus:outline-none dark:border-[#2a2f2c] dark:bg-[#181b19] dark:text-[#f1f2ee]"
      >
        <option value="all">All time</option>
        <option value="today">Today</option>
        <option value="yesterday">Yesterday</option>
        <option value="this_week">This week</option>
        <option value="this_month">This month</option>
        <option value="previous_month">Previous month</option>
        <option value="current_fy">Current financial year</option>
        <option value="previous_fy">Previous financial year</option>
        <option value="custom">Custom date range</option>
      </select>
      {preset === 'custom' && (
        <>
          <input
            type="date"
            aria-label="Start date"
            value={customStart}
            onChange={(e) => onCustomChange(e.target.value, customEnd)}
            className="min-h-9 rounded-lg border border-[#e5e5e0] bg-white px-2.5 py-1.5 text-[13px] text-[#171916] dark:border-[#2a2f2c] dark:bg-[#181b19] dark:text-[#f1f2ee]"
          />
          <span className="text-[12px] text-[#5c615a] dark:text-[#9aa097]">to</span>
          <input
            type="date"
            aria-label="End date"
            value={customEnd}
            onChange={(e) => onCustomChange(customStart, e.target.value)}
            className="min-h-9 rounded-lg border border-[#e5e5e0] bg-white px-2.5 py-1.5 text-[13px] text-[#171916] dark:border-[#2a2f2c] dark:bg-[#181b19] dark:text-[#f1f2ee]"
          />
        </>
      )}
    </div>
  );
}

export function ErpNotice({
  message,
  tone = 'info',
  onClose,
}: {
  message: string | null;
  tone?: 'info' | 'success' | 'error';
  onClose?: () => void;
}) {
  if (!message) return null;
  const cls =
    tone === 'success'
      ? 'border-[#15803d]/30 bg-[#edf7f0] text-[#14532d] dark:border-[#4ade80]/30 dark:bg-[#13261a] dark:text-[#86efac]'
      : tone === 'error'
        ? 'border-[#b91c1c]/30 bg-[#fef2f2] text-[#7f1d1d] dark:border-[#f87171]/30 dark:bg-[#2a1414] dark:text-[#fca5a5]'
        : 'border-[#e5e5e0] bg-[#fafaf8] text-[#171916] dark:border-[#2a2f2c] dark:bg-[#1e2220] dark:text-[#f1f2ee]';
  return (
    <div role="status" className={`no-print mt-4 flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-[13px] ${cls}`}>
      <span>{message}</span>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="text-[12px] font-semibold underline cursor-pointer shrink-0"
        >
          Dismiss
        </button>
      )}
    </div>
  );
}

export function ErpEmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="px-6 py-12 text-center">
      <p className="text-[15px] font-semibold text-[#171916] dark:text-[#f1f2ee]">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-[13px] text-[#5c615a] dark:text-[#9aa097]">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function SimpleBarChart({
  title,
  data,
  color = '#1c4532',
  secondaryColor = '#b45309',
  secondaryLabel,
  primaryLabel = 'Value',
}: {
  title: string;
  data: Array<{ label: string; value: number; secondary?: number }>;
  color?: string;
  secondaryColor?: string;
  primaryLabel?: string;
  secondaryLabel?: string;
}) {
  const maxVal = Math.max(
    1,
    ...data.flatMap((d) => [Math.abs(d.value), Math.abs(d.secondary ?? 0)])
  );
  const hasSecondary = data.some((d) => d.secondary !== undefined);

  return (
    <div className="rounded-xl border border-[#e5e5e0] bg-white p-5 dark:border-[#2a2f2c] dark:bg-[#181b19]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[15px] font-semibold text-[#171916] dark:text-[#f1f2ee]">{title}</h3>
        <div className="flex items-center gap-4 text-[12px] text-[#5c615a] dark:text-[#9aa097]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: color }} />
            {primaryLabel}
          </span>
          {hasSecondary && secondaryLabel && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: secondaryColor }} />
              {secondaryLabel}
            </span>
          )}
        </div>
      </div>

      {data.length === 0 ? (
        <p className="py-10 text-center text-[13px] text-[#5c615a] dark:text-[#9aa097]">
          No transactions in this period yet.
        </p>
      ) : (
        <div className="mt-5 flex h-44 items-end gap-2 overflow-x-auto pb-1">
          {data.map((point) => {
            const pPct = Math.max(point.value > 0 ? 4 : 0, (Math.abs(point.value) / maxVal) * 100);
            const sPct =
              point.secondary !== undefined
                ? Math.max(point.secondary > 0 ? 4 : 0, (Math.abs(point.secondary) / maxVal) * 100)
                : 0;
            return (
              <div
                key={point.label}
                className="flex min-w-[44px] flex-1 flex-col items-center gap-1.5"
                title={`${point.label}: ${formatINR(point.value, 0)}${
                  point.secondary !== undefined ? ` | ${secondaryLabel || 'Compare'}: ${formatINR(point.secondary, 0)}` : ''
                }`}
              >
                <div className="flex h-36 w-full items-end justify-center gap-1">
                  <div
                    className="w-full max-w-[20px] rounded-t transition-all duration-200"
                    style={{ height: `${pPct}%`, backgroundColor: color }}
                  />
                  {hasSecondary && (
                    <div
                      className="w-full max-w-[20px] rounded-t transition-all duration-200"
                      style={{ height: `${sPct}%`, backgroundColor: secondaryColor }}
                    />
                  )}
                </div>
                <span className="font-mono-num truncate max-w-[60px] text-[11px] text-[#5c615a] dark:text-[#9aa097]">
                  {point.label}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export const erpInputCls =
  'w-full min-h-9 rounded-lg border border-[#e5e5e0] bg-white px-3 py-1.5 text-[13px] text-[#171916] focus:border-[#1c4532] focus:outline-none dark:border-[#2a2f2c] dark:bg-[#111312] dark:text-[#f1f2ee]';

export const erpLabelCls =
  'block text-[12px] font-medium text-[#5c615a] dark:text-[#9aa097] mb-1';

export const erpBtnPrimary =
  'inline-flex min-h-9 items-center justify-center rounded-lg bg-[#1c4532] px-4 py-1.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#153526] disabled:opacity-50 dark:bg-[#3d7a5c] dark:hover:bg-[#4a8d6c] whitespace-nowrap shrink-0 cursor-pointer';

export const erpBtnSecondary =
  'inline-flex min-h-9 items-center justify-center rounded-lg border border-[#e5e5e0] bg-white px-3.5 py-1.5 text-[13px] font-medium text-[#171916] transition-colors hover:bg-[#efefeb] disabled:opacity-50 dark:border-[#2a2f2c] dark:bg-[#181b19] dark:text-[#f1f2ee] dark:hover:bg-[#212522] whitespace-nowrap shrink-0 cursor-pointer';

export const erpBtnDanger =
  'inline-flex min-h-8 items-center justify-center rounded-lg border border-[#b91c1c]/30 bg-white px-3 py-1 text-[12px] font-semibold text-[#b91c1c] transition-colors hover:bg-[#fef2f2] dark:border-[#f87171]/30 dark:bg-[#181b19] dark:text-[#f87171] dark:hover:bg-[#2a1414] whitespace-nowrap shrink-0 cursor-pointer';
