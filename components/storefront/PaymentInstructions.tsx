'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { formatPrice } from '@/lib/utils';

export interface StorePaymentDetails {
  business_name: string;
  upi_id: string;
  bank_name: string;
  bank_account_name: string;
  bank_account_number: string;
  bank_ifsc: string;
  bank_branch: string;
  phone: string;
  email: string;
  phonepe_enabled?: boolean;
  phonepe_env?: 'sandbox' | 'production';
  source: 'supabase' | 'env' | 'unconfigured';
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may be blocked in restricted iframes.
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={`Copy ${label}`}
      className="cursor-pointer rounded border border-[#d9cfb8] bg-[#faf8f4] px-2.5 py-1 text-xs font-medium text-[#1c4532] transition hover:bg-[#edf3ef]"
    >
      {copied ? 'Copied' : 'Copy'}
    </button>
  );
}

export function UpiQrPanel({
  details,
  amount,
  note,
}: {
  details: StorePaymentDetails;
  amount: number;
  note: string;
}) {
  const upiId = details.upi_id.trim();
  const formattedAmount = Number(amount || 0).toFixed(2);
  const upiUri =
    upiId && amount > 0
      ? `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(
          details.business_name || 'Remedy Nation'
        )}&am=${encodeURIComponent(formattedAmount)}&cu=INR&tn=${encodeURIComponent(
          note || 'Remedy Nation Order'
        )}`
      : '';

  const [qrState, setQrState] = useState<{ uri: string; dataUrl: string } | null>(null);
  const qrDataUrl = upiUri && qrState?.uri === upiUri ? qrState.dataUrl : '';

  useEffect(() => {
    if (!upiUri) return;
    let active = true;
    QRCode.toDataURL(upiUri, {
      width: 220,
      margin: 2,
      color: { dark: '#1c4532', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrState({ uri: upiUri, dataUrl: url });
      })
      .catch(() => {
        if (active) setQrState(null);
      });
    return () => {
      active = false;
    };
  }, [upiUri]);

  if (!upiId) {
    return (
      <div className="rounded-lg border border-dashed border-[#d9cfb8] bg-[#faf8f4] p-4 text-sm text-[#595e56]">
        <p className="font-medium text-[#1d211d]">UPI ID not configured yet</p>
        <p className="mt-1">
          The store administrator can add the UPI ID in{' '}
          <span className="font-medium text-[#1c4532]">Admin → Business Settings</span> to display
          an instant payment QR code here.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-[#e4dfd3] bg-[#faf8f4] p-4 sm:p-5">
      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
        <div className="flex h-44 w-44 shrink-0 items-center justify-center rounded-xl border border-[#e4dfd3] bg-white p-2 shadow-xs">
          {qrDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={qrDataUrl}
              alt={`UPI payment QR code for ${formatPrice(amount)}`}
              className="h-full w-full object-contain"
            />
          ) : (
            <span className="text-xs text-[#7c7f77]">Generating QR…</span>
          )}
        </div>

        <div className="w-full min-w-0 flex-1 space-y-2.5 text-sm">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-[#595e56]">
              Exact amount payable
            </p>
            <p className="font-mono-num mt-0.5 text-2xl font-bold text-[#1c4532]">
              {formatPrice(amount)}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#e4dfd3] bg-white px-3 py-2">
            <div className="min-w-0">
              <p className="text-[11px] uppercase tracking-wide text-[#7c7f77]">UPI ID</p>
              <p className="font-mono-num truncate text-sm font-semibold text-[#1d211d]">
                {upiId}
              </p>
            </div>
            <CopyButton value={upiId} label="UPI ID" />
          </div>

          <p className="text-xs leading-5 text-[#595e56]">
            Scan with Google Pay, PhonePe, Paytm, or any UPI app. The exact order amount is
            pre-filled automatically.
          </p>

          <a
            href={upiUri}
            className="inline-flex min-h-9 items-center rounded-lg bg-[#1c4532] px-3.5 py-1.5 text-xs font-semibold text-[#faf8f4] hover:bg-[#153526] sm:hidden"
          >
            Open UPI App to Pay
          </a>
        </div>
      </div>
    </div>
  );
}

export function BankDetailsPanel({
  details,
  amount,
}: {
  details: StorePaymentDetails;
  amount: number;
}) {
  const hasBank = Boolean(details.bank_account_number.trim());

  if (!hasBank) {
    return (
      <div className="rounded-lg border border-dashed border-[#d9cfb8] bg-[#faf8f4] p-4 text-sm text-[#595e56]">
        <p className="font-medium text-[#1d211d]">Bank account details not configured yet</p>
        <p className="mt-1">
          The store administrator can add bank name, account number, and IFSC code in{' '}
          <span className="font-medium text-[#1c4532]">Admin → Business Settings</span>.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-lg border border-[#e4dfd3] bg-[#faf8f4] p-4 sm:p-5 text-sm">
      <div className="flex items-baseline justify-between gap-2 border-b border-[#e4dfd3] pb-3">
        <span className="text-xs font-medium uppercase tracking-wide text-[#595e56]">
          Amount to transfer (NEFT / IMPS / RTGS)
        </span>
        <span className="font-mono-num text-xl font-bold text-[#1c4532]">
          {formatPrice(amount)}
        </span>
      </div>

      <dl className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <dt className="text-[#595e56]">Account Name</dt>
          <dd className="font-semibold text-[#1d211d]">
            {details.bank_account_name || details.business_name}
          </dd>
        </div>

        {details.bank_name && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <dt className="text-[#595e56]">Bank Name</dt>
            <dd className="font-semibold text-[#1d211d]">{details.bank_name}</dd>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#e4dfd3] bg-white px-3 py-2">
          <div>
            <dt className="text-[11px] uppercase tracking-wide text-[#7c7f77]">Account Number</dt>
            <dd className="font-mono-num font-semibold text-[#1d211d]">
              {details.bank_account_number}
            </dd>
          </div>
          <CopyButton value={details.bank_account_number} label="account number" />
        </div>

        {details.bank_ifsc && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#e4dfd3] bg-white px-3 py-2">
            <div>
              <dt className="text-[11px] uppercase tracking-wide text-[#7c7f77]">IFSC Code</dt>
              <dd className="font-mono-num font-semibold text-[#1d211d]">{details.bank_ifsc}</dd>
            </div>
            <CopyButton value={details.bank_ifsc} label="IFSC code" />
          </div>
        )}

        {details.bank_branch && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <dt className="text-[#595e56]">Branch</dt>
            <dd className="font-medium text-[#1d211d]">{details.bank_branch}</dd>
          </div>
        )}
      </dl>

      <p className="text-xs leading-5 text-[#595e56]">
        After completing the transfer, enter your UTR / Reference number below (or share it with us
        along with your order number) for faster verification.
      </p>
    </div>
  );
}
