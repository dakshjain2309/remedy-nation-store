'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';

export default function AccountSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [signedIn, setSignedIn] = useState(true);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const supabase = createClient();
    supabase.auth
      .getUser()
      .then(({ data: { user } }: { data: { user: { id: string } | null } }) => {
        if (!active) return;
        setSignedIn(Boolean(user));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handlePasswordChange(e: React.FormEvent) {
    e.preventDefault();
    setNotice('');
    setError('');
    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      const supabase = createClient();
      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
      if (updateError) throw new Error(updateError.message);
      setNewPassword('');
      setConfirmPassword('');
      setNotice('Password updated successfully.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    window.location.assign('/login?redirect=/account');
  }

  if (loading) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-12">
        <p className="text-sm text-[#5c615a]">Loading settings…</p>
      </main>
    );
  }

  if (!signedIn) {
    return (
      <main className="mx-auto max-w-lg px-4 py-14 text-center">
        <h1 className="text-2xl font-semibold text-[#171916]">Sign in to manage settings</h1>
        <Link
          href="/login?redirect=/account/settings"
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
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#171916]">
        Password &amp; Settings
      </h1>

      <form
        onSubmit={(e) => void handlePasswordChange(e)}
        className="mt-6 space-y-4 rounded-xl border border-[#e5e5e0] bg-white p-6"
      >
        <h2 className="text-base font-semibold text-[#171916]">Change Password</h2>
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
          <label className="block text-sm font-medium text-[#171916]">New Password</label>
          <input
            type="password"
            required
            minLength={6}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="mt-1 min-h-10 w-full rounded-lg border border-[#e5e5e0] px-3 text-sm"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-[#171916]">Confirm New Password</label>
          <input
            type="password"
            required
            minLength={6}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="mt-1 min-h-10 w-full rounded-lg border border-[#e5e5e0] px-3 text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex min-h-10 items-center rounded-lg bg-[#1c4532] px-5 text-sm font-semibold text-white hover:bg-[#153526] disabled:opacity-50 cursor-pointer"
        >
          {saving ? 'Updating…' : 'Update Password'}
        </button>
      </form>

      <div className="mt-6 rounded-xl border border-[#e5e5e0] bg-white p-6">
        <h2 className="text-base font-semibold text-[#171916]">Session</h2>
        <p className="mt-1 text-sm text-[#5c615a]">Sign out of your Remedy Nation account on this device.</p>
        <button
          type="button"
          onClick={() => void handleSignOut()}
          className="mt-4 inline-flex min-h-10 items-center rounded-lg border border-[#b91c1c]/30 bg-white px-5 text-sm font-medium text-[#b91c1c] hover:bg-[#fef2f2] cursor-pointer"
        >
          Sign Out
        </button>
      </div>
    </main>
  );
}
