'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { toSyncableEcommerceOrder, type LiveOrderForErp } from '@/lib/erp/live-orders';
import { useDemoOrdersStore } from '@/lib/store/demo-orders';
import type { SyncableEcommerceOrder } from '@/lib/store/erp-store';

export function useCombinedEcommerceOrders() {
  const localOrders = useDemoOrdersStore((s) => s.orders);
  const [liveOrders, setLiveOrders] = useState<LiveOrderForErp[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/erp/live-orders', {
        cache: 'no-store',
        signal,
      });
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          setLiveOrders([]);
          return;
        }
        const payload = (await response.json().catch(() => ({}))) as { error?: string };
        setError(payload.error || 'Could not load live website orders.');
        setLiveOrders([]);
        return;
      }
      const data = (await response.json()) as { orders?: LiveOrderForErp[] };
      setLiveOrders(Array.isArray(data.orders) ? data.orders : []);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setError('Could not reach live website orders.');
      setLiveOrders([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const frame = window.requestAnimationFrame(() => {
      void load(controller.signal);
    });
    return () => {
      window.cancelAnimationFrame(frame);
      controller.abort();
    };
  }, [load]);

  const orders = useMemo<SyncableEcommerceOrder[]>(() => {
    const seen = new Set<string>();
    const combined: SyncableEcommerceOrder[] = [];
    for (const live of liveOrders) {
      seen.add(live.id);
      combined.push(toSyncableEcommerceOrder(live));
    }
    for (const local of localOrders) {
      if (!seen.has(local.id)) {
        combined.push(local);
      }
    }
    return combined.sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [liveOrders, localOrders]);

  return {
    orders,
    liveCount: liveOrders.length,
    loading,
    error,
    refresh: () => void load(),
  };
}
