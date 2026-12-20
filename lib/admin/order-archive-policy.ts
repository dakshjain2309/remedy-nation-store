const ORDER_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type OrderArchiveCandidate = {
  id: string;
  status: string;
  archived_at: string | null;
};

export function parseOrderArchiveSelection(values: unknown[]) {
  if (
    values.length < 1 ||
    values.length > 100 ||
    values.some((value) => typeof value !== 'string' || !ORDER_ID_PATTERN.test(value))
  ) {
    return { error: 'Select between 1 and 100 valid cancelled orders.' } as const;
  }
  const ids = values as string[];
  if (new Set(ids).size !== ids.length) {
    return { error: 'Duplicate orders cannot be archived.' } as const;
  }
  return { ids } as const;
}

export function isArchivableCancelledOrder(order: OrderArchiveCandidate) {
  return order.status === 'cancelled' && order.archived_at === null;
}
