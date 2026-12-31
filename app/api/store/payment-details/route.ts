import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getPhonePeEnv, isPhonePeConfigured } from '@/lib/phonepe';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const runtime = 'nodejs';

export interface PublicPaymentDetails {
  business_name: string;
  upi_id: string;
  bank_name: string;
  bank_account_name: string;
  bank_account_number: string;
  bank_ifsc: string;
  bank_branch: string;
  phone: string;
  email: string;
  phonepe_enabled: boolean;
  phonepe_env: 'sandbox' | 'production';
  source: 'supabase' | 'env' | 'unconfigured';
}

function getEnvFallback(): PublicPaymentDetails {
  const upiId = String(process.env.PAYMENT_UPI_ID || '').trim();
  const bankName = String(process.env.PAYMENT_BANK_NAME || '').trim();
  const bankAccountName = String(
    process.env.PAYMENT_BANK_ACCOUNT_NAME || process.env.PAYMENT_BUSINESS_NAME || 'Remedy Nation'
  ).trim();
  const bankAccountNumber = String(process.env.PAYMENT_BANK_ACCOUNT_NUMBER || '').trim();
  const bankIfsc = String(process.env.PAYMENT_BANK_IFSC || '').trim().toUpperCase();
  const bankBranch = String(process.env.PAYMENT_BANK_BRANCH || '').trim();
  const hasAny = Boolean(upiId || bankAccountNumber);

  return {
    business_name: String(process.env.PAYMENT_BUSINESS_NAME || 'Remedy Nation').trim(),
    upi_id: upiId,
    bank_name: bankName,
    bank_account_name: bankAccountName,
    bank_account_number: bankAccountNumber,
    bank_ifsc: bankIfsc,
    bank_branch: bankBranch,
    phone: String(process.env.PAYMENT_SUPPORT_PHONE || '9069315737').trim(),
    email: String(process.env.PAYMENT_SUPPORT_EMAIL || 'remedynationn@gmail.com').trim(),
    phonepe_enabled: isPhonePeConfigured(),
    phonepe_env: getPhonePeEnv(),
    source: hasAny ? 'env' : 'unconfigured',
  };
}

export async function GET() {
  try {
    const fallback = getEnvFallback();
    const url = String(process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
    const secret = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

    if (!url.startsWith('https://') || !secret || /placeholder/i.test(secret)) {
      return NextResponse.json(fallback, {
        headers: { 'Cache-Control': 'no-store' },
      });
    }

    const supabase = createClient(url, secret, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data, error } = await supabase
      .from('erp_business_settings')
      .select(
        'business_name, legal_name, phone, email, bank_name, bank_account_number, bank_ifsc, bank_branch, upi_id'
      )
      .limit(1)
      .maybeSingle();

    if (error || !data) {
      return NextResponse.json(fallback, {
        headers: { 'Cache-Control': 'no-store' },
      });
    }

    const details: PublicPaymentDetails = {
      business_name: String(data.business_name || fallback.business_name).trim(),
      upi_id: String(data.upi_id || fallback.upi_id).trim(),
      bank_name: String(data.bank_name || fallback.bank_name).trim(),
      bank_account_name: String(
        data.legal_name || data.business_name || fallback.bank_account_name
      ).trim(),
      bank_account_number: String(
        data.bank_account_number || fallback.bank_account_number
      ).trim(),
      bank_ifsc: String(data.bank_ifsc || fallback.bank_ifsc).trim().toUpperCase(),
      bank_branch: String(data.bank_branch || fallback.bank_branch).trim(),
      phone: String(data.phone || fallback.phone).trim(),
      email: String(data.email || fallback.email).trim(),
      phonepe_enabled: fallback.phonepe_enabled,
      phonepe_env: fallback.phonepe_env,
      source: data.upi_id || data.bank_account_number ? 'supabase' : fallback.source,
    };

    return NextResponse.json(details, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    console.error('Failed to load public payment details:', err);
    return NextResponse.json(getEnvFallback(), {
      headers: { 'Cache-Control': 'no-store' },
    });
  }
}
