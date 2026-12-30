'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { formatPrice } from '@/lib/utils';

type AccountOrderItem = {
  id: string;
  product_name: string;
  variant_name: string | null;
  quantity: number;
};

type AccountOrderSummary = {
  id: string;
  order_number: string;
  status: string;
  payment_status: string;
  total: number;
  created_at: string;
  item_count: number;
  items: AccountOrderItem[];
};

type AccountProfile = {
  full_name: string | null;
  email: string;
  phone: string | null;
};

export default function AccountPage() {
  const [loading, setLoading] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  const [profile, setProfile] = useState<AccountProfile | null>(null);
  const [orders, setOrders] = useState<AccountOrderSummary[]>([]);
  const [error, setError] = useState('');
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadAccount() {
      try {
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (!active) return;

        if (!user) {
          setSignedIn(false);
          setLoading(false);
          return;
        }

        setSignedIn(true);
        const [{ data: profileData }, ordersResponse] = await Promise.all([
          supabase
            .from('profiles')
            .select('full_name, email, phone')
            .eq('id', user.id)
            .maybeSingle(),
          fetch('/api/account/orders', { cache: 'no-store' }),
        ]);

        if (!active) return;

        setProfile(
          profileData
            ? (profileData as AccountProfile)
            : {
                full_name:
                  typeof user.user_metadata?.full_name === 'string'
                    ? user.user_metadata.full_name
                    : null,
                email: user.email || '',
                phone: null,
              }
        );

        if (ordersResponse.ok) {
          const payload = (await ordersResponse.json()) as { orders?: AccountOrderSummary[] };
          setOrders(Array.isArray(payload.orders) ? payload.orders : []);
        } else if (ordersResponse.status === 401) {
          setSignedIn(false);
        } else {
          setError('Unable to load your orders right now. Please try again.');
        }
      } catch {
        if (active) setError('Unable to load account details.');
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadAccount();
    return () => {
      active = false;
    };
  }, []);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      window.location.assign('/login?redirect=/account');
    } finally {
      setSigningOut(false);
    }
  }

  if (loading) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-12">
        <p className="text-sm text-[#5c615a]">Loading your account…</p>
      </main>
    );
  }

  if (!signedIn) {
    return (
      <main className="mx-auto max-w-lg px-4 py-14">
        <section className="rounded-xl border border-[#e5e5e0] bg-white p-8 text-center">
          <h1 className="text-2xl font-semibold tracking-tight text-[#171916]">
            My Account
          </h1>
          <p className="mt-2 text-sm leading-6 text-[#5c615a]">
            Sign in with your email and password to view your orders, ordered material details, and saved delivery addresses.
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <Link
              href="/login?redirect=/account"
              className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[#1c4532] px-6 text-sm font-semibold text-white hover:bg-[#153526]"
            >
              Sign In
            </Link>
            <Link
              href="/register?redirect=/account"
              className="inline-flex min-h-11 items-center justify-center rounded-lg border border-[#e5e5e0] bg-white px-6 text-sm font-medium text-[#171916] hover:bg-[#f6f6f4]"
            >
              Create Account
            </Link>
          </div>
          <p className="mt-5 text-xs text-[#5c615a]">
            Used guest checkout earlier? Sign in or register with the same email address (and verify it) to see your past orders.
          </p>
        </section>
      </main>
    );
  }

  const displayName = profile?.full_name?.trim() || profile?.email || 'Customer';
  const menuItems = [
    {
      title: 'My Orders',
      description: 'Track orders and inspect ordered material details',
      href: '/account/orders',
      badge: orders.length > 0 ? String(orders.length) : null,
    },
    {
      title: 'Profile',
      description: 'Update your name and phone number',
      href: '/account/profile',
      badge: null,
    },
    {
      title: 'Addresses',
      description: 'Manage your saved shipping addresses',
      href: '/account/addresses',
      badge: null,
    },
    {
      title: 'Password & Settings',
      description: 'Change your password and account security',
      href: '/account/settings',
      badge: null,
    },
  ];

  const recentOrders = orders.slice(0, 3);

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:py-10">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#e5e5e0] pb-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#171916]">
            My Account
          </h1>
          <p className="mt-1 text-sm text-[#5c615a]">
            Welcome, <span className="font-medium text-[#171916]">{displayName}</span>
            {profile?.email && profile.full_name ? ` (${profile.email})` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleSignOut()}
          disabled={signingOut}
          className="inline-flex min-h-10 items-center rounded-lg border border-[#e5e5e0] bg-white px-4 text-sm font-medium text-[#171916] hover:bg-[#f6f6f4] disabled:opacity-50 cursor-pointer"
        >
          {signingOut ? 'Signing out…' : 'Sign Out'}
        </button>
      </div>

      {error && (
        <p
          role="alert"
          className="mt-5 rounded-lg border border-[#b91c1c]/25 bg-[#fef2f2] px-4 py-3 text-sm text-[#b91c1c]"
        >
          {error}
        </p>
      )}

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {menuItems.map((item) => (
          <Link
            key={item.title}
            href={item.href}
            className="block rounded-xl border border-[#e5e5e0] bg-white p-5 transition-colors hover:border-[#1c4532]/40 hover:bg-[#f6f6f4]/50"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[15px] font-semibold text-[#171916]">{item.title}</h2>
              {item.badge && (
                <span className="font-mono-num rounded bg-[#1c4532] px-2 py-0.5 text-xs font-semibold text-white">
                  {item.badge}
                </span>
              )}
            </div>
            <p className="mt-1.5 text-sm text-[#5c615a]">{item.description}</p>
          </Link>
        ))}
      </div>

      <section className="mt-8 overflow-hidden rounded-xl border border-[#e5e5e0] bg-white">
        <div className="flex items-center justify-between border-b border-[#e5e5e0] px-5 py-4">
          <h2 className="text-base font-semibold text-[#171916]">Recent Orders</h2>
          <Link href="/account/orders" className="text-sm font-medium text-[#1c4532] hover:underline">
            View all
          </Link>
        </div>
        {recentOrders.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <p className="text-sm text-[#5c615a]">You haven&apos;t placed any orders yet.</p>
            <Link
              href="/products"
              className="mt-4 inline-flex min-h-10 items-center rounded-lg bg-[#1c4532] px-5 text-sm font-semibold text-white hover:bg-[#153526]"
            >
              Browse Products
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-[#e5e5e0]">
            {recentOrders.map((order) => (
              <li key={order.id} className="px-5 py-4">
                <Link
                  href={`/account/orders/${order.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 hover:opacity-80"
                >
                  <div className="min-w-0">
                    <p className="font-mono-num text-sm font-semibold text-[#1c4532]">
                      {order.order_number}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-[#5c615a]">
                      {order.items
                        .map((item) =>
                          `${item.product_name}${item.variant_name ? ` (${item.variant_name})` : ''} × ${item.quantity}`
                        )
                        .join(', ') || `${order.item_count} item(s)`}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono-num text-sm font-semibold text-[#171916]">
                      {formatPrice(order.total)}
                    </p>
                    <p className="mt-0.5 text-xs capitalize text-[#5c615a]">
                      {order.status} ·{' '}
                      {new Date(order.created_at).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
