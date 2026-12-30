'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';

type AddressRow = {
  id: string;
  full_name: string;
  address_line1: string;
  address_line2: string | null;
  city: string;
  state: string | null;
  postal_code: string;
  country: string;
  phone: string | null;
  is_default: boolean;
};

const EMPTY_FORM = {
  full_name: '',
  address_line1: '',
  address_line2: '',
  city: '',
  state: '',
  postal_code: '',
  country: 'India',
  phone: '',
};

export default function AccountAddressesPage() {
  const [loading, setLoading] = useState(true);
  const [signedIn, setSignedIn] = useState(true);
  const [userId, setUserId] = useState('');
  const [addresses, setAddresses] = useState<AddressRow[]>([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function refreshAddresses(uid: string) {
    const supabase = createClient();
    const { data, error: fetchError } = await supabase
      .from('addresses')
      .select('id, full_name, address_line1, address_line2, city, state, postal_code, country, phone, is_default')
      .eq('user_id', uid)
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: false });
    if (fetchError) throw new Error(fetchError.message);
    setAddresses((data ?? []) as AddressRow[]);
  }

  useEffect(() => {
    let active = true;
    const supabase = createClient();
    supabase.auth
      .getUser()
      .then(async ({ data: { user } }: { data: { user: { id: string } | null } }) => {
        if (!active) return;
        if (!user) {
          setSignedIn(false);
          return;
        }
        setUserId(user.id);
        await refreshAddresses(user.id);
      })
      .catch(() => {
        if (active) setError('Unable to load your saved addresses.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const supabase = createClient();
      const { error: insertError } = await supabase.from('addresses').insert({
        user_id: userId,
        full_name: form.full_name.trim(),
        address_line1: form.address_line1.trim(),
        address_line2: form.address_line2.trim() || null,
        city: form.city.trim(),
        state: form.state.trim() || null,
        postal_code: form.postal_code.trim(),
        country: form.country.trim() || 'India',
        phone: form.phone.trim() || null,
        is_default: addresses.length === 0,
      });
      if (insertError) throw new Error(insertError.message);
      setForm(EMPTY_FORM);
      await refreshAddresses(userId);
      setNotice('Address added.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save address.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    setError('');
    setNotice('');
    try {
      const supabase = createClient();
      const { error: delError } = await supabase
        .from('addresses')
        .delete()
        .eq('id', id)
        .eq('user_id', userId);
      if (delError) throw new Error(delError.message);
      await refreshAddresses(userId);
      setNotice('Address removed.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to remove address.');
    }
  }

  if (loading) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-12">
        <p className="text-sm text-[#5c615a]">Loading addresses…</p>
      </main>
    );
  }

  if (!signedIn) {
    return (
      <main className="mx-auto max-w-lg px-4 py-14 text-center">
        <h1 className="text-2xl font-semibold text-[#171916]">Sign in to manage addresses</h1>
        <Link
          href="/login?redirect=/account/addresses"
          className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-[#1c4532] px-6 text-sm font-semibold text-white hover:bg-[#153526]"
        >
          Sign In
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <Link href="/account" className="text-sm text-[#5c615a] hover:text-[#171916]">
        &larr; Back to Account
      </Link>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#171916]">Saved Addresses</h1>

      {notice && (
        <p className="mt-4 rounded-lg border border-[#15803d]/25 bg-[#edf3ef] px-4 py-2.5 text-sm text-[#1c4532]">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-4 rounded-lg border border-[#b91c1c]/25 bg-[#fef2f2] px-4 py-2.5 text-sm text-[#b91c1c]">
          {error}
        </p>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          {addresses.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#e5e5e0] bg-white p-8 text-center text-sm text-[#5c615a]">
              No saved addresses yet.
            </div>
          ) : (
            addresses.map((addr) => (
              <div key={addr.id} className="rounded-xl border border-[#e5e5e0] bg-white p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="text-sm leading-6 text-[#171916]">
                    <p className="font-semibold">{addr.full_name}</p>
                    <p>{addr.address_line1}</p>
                    {addr.address_line2 && <p>{addr.address_line2}</p>}
                    <p>
                      {addr.city}
                      {addr.state ? `, ${addr.state}` : ''} {addr.postal_code}
                    </p>
                    <p>{addr.country}</p>
                    {addr.phone && (
                      <p className="font-mono-num text-xs text-[#5c615a]">Phone: {addr.phone}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDelete(addr.id)}
                    className="text-xs font-medium text-[#b91c1c] hover:underline cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <form
          onSubmit={(e) => void handleAdd(e)}
          className="space-y-3 rounded-xl border border-[#e5e5e0] bg-white p-6"
        >
          <h2 className="text-base font-semibold text-[#171916]">Add New Address</h2>
          <input
            type="text"
            required
            placeholder="Full Name"
            value={form.full_name}
            onChange={(e) => setForm({ ...form, full_name: e.target.value })}
            className="min-h-10 w-full rounded-lg border border-[#e5e5e0] px-3 text-sm"
          />
          <input
            type="text"
            required
            placeholder="Address Line 1"
            value={form.address_line1}
            onChange={(e) => setForm({ ...form, address_line1: e.target.value })}
            className="min-h-10 w-full rounded-lg border border-[#e5e5e0] px-3 text-sm"
          />
          <input
            type="text"
            placeholder="Address Line 2 (optional)"
            value={form.address_line2}
            onChange={(e) => setForm({ ...form, address_line2: e.target.value })}
            className="min-h-10 w-full rounded-lg border border-[#e5e5e0] px-3 text-sm"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              required
              placeholder="City"
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              className="min-h-10 w-full rounded-lg border border-[#e5e5e0] px-3 text-sm"
            />
            <input
              type="text"
              required
              placeholder="State"
              value={form.state}
              onChange={(e) => setForm({ ...form, state: e.target.value })}
              className="min-h-10 w-full rounded-lg border border-[#e5e5e0] px-3 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              required
              placeholder="PIN Code"
              value={form.postal_code}
              onChange={(e) => setForm({ ...form, postal_code: e.target.value })}
              className="font-mono-num min-h-10 w-full rounded-lg border border-[#e5e5e0] px-3 text-sm"
            />
            <input
              type="tel"
              placeholder="Phone"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="font-mono-num min-h-10 w-full rounded-lg border border-[#e5e5e0] px-3 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-10 w-full items-center justify-center rounded-lg bg-[#1c4532] px-5 text-sm font-semibold text-white hover:bg-[#153526] disabled:opacity-50 cursor-pointer"
          >
            {saving ? 'Saving…' : 'Save Address'}
          </button>
        </form>
      </div>
    </main>
  );
}
