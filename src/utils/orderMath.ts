import type { OrderItem, OrderItemTopping, PosOrder, PosTable } from '@/types/pos';

export const BILLING_LOCK_TTL_MS = 180_000; // 3 minutes

export function normalizeItemSize(size?: string): string {
  if (!size) return '';
  const trimmed = size.trim().toLowerCase();
  if (['std', 'standard', 'mặc định', 'default'].includes(trimmed)) {
    return '';
  }
  return trimmed;
}

export function calculateItemPricing(params: {
  basePrice: number;
  sizePrice?: number;
  toppings?: OrderItemTopping[];
  quantity: number;
}): { unitPrice: number; lineTotal: number } {
  const toppingsTotal = (params.toppings ?? []).reduce(
    (sum, tp) => sum + (tp.price || 0) * (tp.quantity ?? 1),
    0
  );
  const unitPrice = (params.basePrice || 0) + (params.sizePrice || 0) + toppingsTotal;
  const lineTotal = unitPrice * Math.max(1, params.quantity || 1);
  return { unitPrice, lineTotal };
}

export function isSameOrderItem(a: OrderItem, b: OrderItem): boolean {
  const keyA = a.productId || a.menuItemId || a.id || a.name;
  const keyB = b.productId || b.menuItemId || b.id || b.name;
  if (keyA !== keyB) return false;

  if (normalizeItemSize(a.sizeName || a.size) !== normalizeItemSize(b.sizeName || b.size)) {
    return false;
  }

  const noteA = (a.notes || a.note || '').trim().toLowerCase();
  const noteB = (b.notes || b.note || '').trim().toLowerCase();
  if (noteA !== noteB) return false;

  const topA = (a.toppings ?? [])
    .map((t) => `${t.name.trim().toLowerCase()}:${t.quantity ?? 1}`)
    .sort()
    .join('|');
  const topB = (b.toppings ?? [])
    .map((t) => `${t.name.trim().toLowerCase()}:${t.quantity ?? 1}`)
    .sort()
    .join('|');
  return topA === topB;
}

export function consolidateOrderItems(items: OrderItem[]): OrderItem[] {
  const result: OrderItem[] = [];
  for (const item of items) {
    if (!item || (item.quantity ?? 0) <= 0) continue;
    const { unitPrice, lineTotal } = calculateItemPricing({
      basePrice: item.basePrice,
      sizePrice: item.sizePrice,
      toppings: item.toppings,
      quantity: item.quantity,
    });

    const normalized: OrderItem = {
      ...item,
      unitPrice,
      lineTotal,
      totalPrice: lineTotal,
      printedQuantity: item.printedQuantity ?? 0,
    };

    const existingIdx = result.findIndex((r) => isSameOrderItem(r, normalized));
    if (existingIdx >= 0) {
      const existing = result[existingIdx];
      const nextQty = existing.quantity + normalized.quantity;
      const nextPrinted = (existing.printedQuantity ?? 0) + (normalized.printedQuantity ?? 0);
      const nextPrice = calculateItemPricing({
        basePrice: existing.basePrice,
        sizePrice: existing.sizePrice,
        toppings: existing.toppings,
        quantity: nextQty,
      });
      result[existingIdx] = {
        ...existing,
        quantity: nextQty,
        printedQuantity: nextPrinted,
        unitPrice: nextPrice.unitPrice,
        lineTotal: nextPrice.lineTotal,
        totalPrice: nextPrice.lineTotal,
      };
    } else {
      result.push(normalized);
    }
  }
  return result;
}

export function recalculateOrder(order: PosOrder): PosOrder {
  const items = order.items.map((it) => {
    const { unitPrice, lineTotal } = calculateItemPricing({
      basePrice: it.basePrice,
      sizePrice: it.sizePrice,
      toppings: it.toppings,
      quantity: it.quantity,
    });
    return { ...it, unitPrice, lineTotal, totalPrice: lineTotal };
  });

  const subtotal = items.reduce((sum, it) => sum + (it.lineTotal ?? 0), 0);
  const discountPercent = Math.min(100, Math.max(0, order.discountPercent ?? 0));
  const discountAmount = Math.round(subtotal * (discountPercent / 100));
  const surcharge = Math.max(0, order.surcharge ?? 0);
  const total = Math.max(0, subtotal - discountAmount + surcharge);
  const paidAmount = Math.max(0, order.paidAmount ?? 0);
  const remainingAmount = Math.max(0, total - paidAmount);

  return {
    ...order,
    items,
    subtotal,
    discountPercent,
    surcharge,
    total,
    paidAmount,
    remainingAmount,
  };
}

export interface KitchenTicketDiff {
  itemsToPrint: Array<OrderItem & { qtyToPrint: number }>;
  allItems: Array<OrderItem & { qtyToPrint: number }>;
  hasChanges: boolean;
  isAdditional: boolean;
}

export function computeKitchenItemsToPrint(items: OrderItem[]): KitchenTicketDiff {
  const isAdditional = items.some((it) => (it.printedQuantity ?? 0) > 0);
  const allItems = items.map((it) => ({
    ...it,
    qtyToPrint: Math.max(0, it.quantity),
  }));
  const itemsToPrint = items
    .map((it) => ({
      ...it,
      qtyToPrint: Math.max(0, it.quantity - (it.printedQuantity ?? 0)),
    }))
    .filter((it) => it.qtyToPrint > 0);

  return {
    itemsToPrint,
    allItems,
    hasChanges: itemsToPrint.length > 0,
    isAdditional,
  };
}

export function extractTableNumber(nameOrId: string): number {
  const match = (nameOrId || '').match(/\d+/);
  return match ? Number(match[0]) : 9999;
}

export function sortTablesNaturally(
  tables: PosTable[],
  occupiedFirst: boolean = true
): PosTable[] {
  return [...tables].sort((a, b) => {
    if (occupiedFirst) {
      const aRank = a.status === 'occupied' ? 0 : 1;
      const bRank = b.status === 'occupied' ? 0 : 1;
      if (aRank !== bRank) return aRank - bRank;
    }
    const numA = extractTableNumber(a.name || a.id);
    const numB = extractTableNumber(b.name || b.id);
    if (numA !== numB) return numA - numB;
    return (a.name || a.id).localeCompare(b.name || b.id, 'vi', { numeric: true });
  });
}

export function isBillingLockActive(table: PosTable | null | undefined, now: number = Date.now()): boolean {
  if (!table?.billingLock?.lockedAt) return false;
  return now - table.billingLock.lockedAt < BILLING_LOCK_TTL_MS;
}
