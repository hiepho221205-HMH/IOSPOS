import { getVietnamDateString } from './dateTime';
import type { PosOrder } from '@/types/pos';

/**
 * Derive FIFO Barista pending queue (oldest order first), excluding orders
 * already marked completed in baristaHistory or baristaStatus === 'completed'.
 */
export function deriveBaristaPendingOrders(
  orders: Record<string, PosOrder>,
  baristaHistory: PosOrder[]
): PosOrder[] {
  const completedIds = new Set(baristaHistory.map((h) => h.id));
  return Object.values(orders)
    .filter(
      (o) =>
        o &&
        o.status === 'serving' &&
        o.baristaStatus !== 'completed' &&
        Array.isArray(o.items) &&
        o.items.length > 0 &&
        !completedIds.has(o.id)
    )
    .sort(
      (a, b) =>
        new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()
    );
}

export function computeWaitMinutes(
  createdAt: string,
  nowMs: number = Date.now()
): number {
  const ts = new Date(createdAt).getTime();
  if (Number.isNaN(ts)) return 1;
  return Math.max(1, Math.floor((nowMs - ts) / 60_000));
}

export type KdsUrgency = 'normal' | 'warning' | 'urgent';

export function getKdsUrgency(waitMins: number): KdsUrgency {
  if (waitMins >= 10) return 'urgent';
  if (waitMins >= 5) return 'warning';
  return 'normal';
}

export interface OrderHistoryFilterResult {
  servingOrders: PosOrder[];
  unpaidCarriedOverOrders: PosOrder[];
  completedOrders: PosOrder[];
  totalOrdersCount: number;
  cashBasisRevenue: number;
}

/**
 * Filters active orders & orderHistory for a given Vietnam business date ('YYYY-MM-DD')
 * and computes cash-basis revenue matching d:\gocoffe OrderHistoryView.jsx.
 */
export function filterOrderHistoryForDate(params: {
  orders: Record<string, PosOrder>;
  orderHistory: PosOrder[];
  selectedDate: string;
  todayStr: string;
  search?: string;
}): OrderHistoryFilterResult {
  const { orders, orderHistory, selectedDate, todayStr, search = '' } = params;
  const isToday = selectedDate === todayStr;
  const isPast = selectedDate < todayStr;
  const q = search.trim().toLowerCase();

  const matchesSearch = (ord: PosOrder) => {
    if (!q) return true;
    return (
      ord.id.toLowerCase().includes(q) ||
      (ord.tableName?.toLowerCase().includes(q) ?? false)
    );
  };

  const servingOrders = Object.values(orders)
    .filter((ord) => {
      if (!ord || ord.status === 'completed' || ord.status === 'cancelled' || ord.status === 'unpaid_carried_over') {
        return false;
      }
      const createdDate = ord.businessDate || getVietnamDateString(ord.createdAt);
      if (createdDate && createdDate !== selectedDate) return false;
      return matchesSearch(ord);
    })
    .sort(
      (a, b) =>
        new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );

  const unpaidCarriedOverOrders = orderHistory
    .filter((ord) => {
      if (!ord || ord.status !== 'unpaid_carried_over') return false;
      const bDate = ord.businessDate || getVietnamDateString(ord.createdAt);
      return bDate === selectedDate && matchesSearch(ord);
    })
    .sort(
      (a, b) =>
        new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );

  const completedOrders = orderHistory
    .filter((ord) => {
      if (!ord || ord.status !== 'completed') return false;
      const bDate = ord.businessDate || getVietnamDateString(ord.createdAt);
      const paidDate =
        ord.paymentBusinessDate ||
        getVietnamDateString(ord.paidAt || ord.finishedAt || ord.createdAt);
      const matchesDate = bDate === selectedDate || (isToday && paidDate === selectedDate);
      return matchesDate && matchesSearch(ord);
    })
    .sort((a, b) => {
      const tA = new Date(a.paidAt || a.finishedAt || a.createdAt || 0).getTime();
      const tB = new Date(b.paidAt || b.finishedAt || b.createdAt || 0).getTime();
      return tB - tA;
    });

  // Cash-basis revenue: settled old orders count toward paymentBusinessDate, not original past date
  const cashBasisRevenue = completedOrders.reduce((sum, ord) => {
    if (ord.paymentBusinessDate && ord.paymentBusinessDate !== selectedDate) {
      return sum;
    }
    return sum + (Number(ord.paidAmount) || Number(ord.total) || 0);
  }, 0);

  const totalOrdersCount =
    (isPast ? unpaidCarriedOverOrders.length : servingOrders.length) +
    completedOrders.length;

  return {
    servingOrders,
    unpaidCarriedOverOrders,
    completedOrders,
    totalOrdersCount,
    cashBasisRevenue,
  };
}
