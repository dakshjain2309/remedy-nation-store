'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';

export default function AccountProfilePage() {
  const [loading, setLoading] = useState(true);
  const [signedIn, setSignedIn] = useState(true);
  const [userId, setUserId] = useState('');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const supabase = createClient();

    supabase.auth
      .getUser()
      .then(async ({ data: { user } }: { data: { user: { id: string; email?: string; user_metadata?: Record<string, unknown> } | null } }) => {
        if (!active) return;
        if (!user) {
          setSignedIn(false);
          return;
        }
        setUserId(user.id);
        setEmail(user.email || '');
        const { data } = await supabase
          .from('profiles')
          .select('full_name, phone')
          .eq('id', user.id)
          .maybeSingle();
        if (!active) return;
        setFullName(
          data?.full_name ||
            (typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : '')
        );
        setPhone(data?.phone || '');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setNotice('');
    setError('');
    try {
      const supabase = createClient();
      const { error: updateError } = await supabase
        .from('profiles')
        .update({ full_name: fullName.trim() || null, phone: phone.trim() || null })
        .eq('id', userId);
      if (updateError) throw new Error(updateError.message);
      setNotice('Profile saved successfully.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-12">
        <p className="text-sm text-[#5c615a]">Loading profile…</p>
      </main>
    );
  }

  if (!signedIn) {
    return (
      <main className="mx-auto max-w-lg px-4 py-14 text-center">
        <h1 className="text-2xl font-semibold text-[#171916]">Sign in to manage your profile</h1>
        <Link
          href="/login?redirect=/account/profile"
          className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-[#1c4532] px-6 text-sm font-semibold text-white hover:bg-[#153526]"
        >
          Sign In
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <Link href="/account" className="text-sm text-[#5c615a] hover:text-[#171916]">
        &larr; Back to Account
      </Link>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#171916]">Profile</h1>

      <form
        onSubmit={(e) => void handleSave(e)}
        className="mt-6 space-y-4 rounded-xl border border-[#e5e5e0] bg-white p-6"
      >
        {notice && (
          <p className="rounded-lg border border-[#15803d]/25 bg-[#edf3ef] px-4 py-2.5 text-sm text-[#1c4532]">
            {notice}
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-lg border border-[#b91c1c]/25 bg-[#fef2f2] px-4 py-2.5 text-sm text-[#b91c1c]">
            {error}
          </p>
        )}

        <div>
          <label className="block text-sm font-medium text-[#171916]">Email</label>
          <input
            type="email"
            value={email}
            readOnly
            className="mt-1 min-h-10 w-full rounded-lg border border-[#e5e5e0] bg-[#f6f6f4] px-3 text-sm text-[#5c615a]"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-[#171916]">Full Name</label>
          <input
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            maxLength={120}
            className="mt-1 min-h-10 w-full rounded-lg border border-[#e5e5e0] bg-white px-3 text-sm text-[#171916] focus:border-[#1c4532] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-[#171916]">Phone</label>
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            maxLength={30}
            className="font-mono-num mt-1 min-h-10 w-full rounded-lg border border-[#e5e5e0] bg-white px-3 text-sm text-[#171916] focus:border-[#1c4532] focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex min-h-10 items-center rounded-lg bg-[#1c4532] px-5 text-sm font-semibold text-white hover:bg-[#153526] disabled:opacity-50 cursor-pointer"
        >
          {saving ? 'Saving…' : 'Save Changes'}
        </button>
      </form>
    </main>
  );
}
