import { addDaysToDateString, getVietnamDateString } from './dateTime';
import type { DailyClosureRecord, PosOrder } from '@/types/pos';

export interface TopProductStat {
  name: string;
  quantity: number;
  revenue: number;
}

export interface HourlyBucket {
  key: 'morning' | 'noon' | 'afternoon' | 'evening';
  label: string;
  count: number;
  revenue: number;
}

export interface DailySummary extends DailyClosureRecord {
  averageOrderValue: number;
  totalDiscount: number;
  totalSurcharge: number;
  isClosed: boolean;
  topProducts: TopProductStat[];
  hourlyDistribution: HourlyBucket[];
}

export interface DayBarPoint {
  date: string;
  label: string;
  revenue: number;
  orderCount: number;
}

export interface ReportRangeMetrics {
  days: number;
  totalRevenue: number;
  cashTotal: number;
  qrTotal: number;
  cashPercent: number;
  qrPercent: number;
  totalOrdersCount: number;
  averageOrderValue: number;
  averagePerDay: number;
  dominantMethod: 'Tiền mặt' | 'VietQR';
  dailyBars: DayBarPoint[];
  maxDayRevenue: number;
  topProducts: TopProductStat[];
  hourlyDistribution: HourlyBucket[];
}

function getEffectiveOrderDate(ord: PosOrder): string {
  return (
    ord.paymentBusinessDate ||
    getVietnamDateString(ord.paidAt || ord.finishedAt || ord.createdAt) ||
    ord.businessDate ||
    ''
  );
}

function getVietnamHour(iso: string): number {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 12;
  return (d.getUTCHours() + 7) % 24;
}

function isQrMethod(method?: string): boolean {
  return method === 'vietqr' || method === 'qr' || method === 'transfer';
}

function computeOrderCashAndQr(ord: PosOrder): { cash: number; qr: number } {
  const total = Number(ord.paidAmount) || Number(ord.total) || 0;
  if (ord.splitPayments && ord.splitPayments.length > 0) {
    let cash = 0;
    let qr = 0;
    for (const sp of ord.splitPayments) {
      if (isQrMethod(sp.method)) qr += sp.amount || 0;
      else cash += sp.amount || 0;
    }
    if (cash + qr > 0) return { cash, qr };
  }
  return isQrMethod(ord.paymentMethod) ? { cash: 0, qr: total } : { cash: total, qr: 0 };
}

function aggregateTopProductsAndHours(matchedOrders: PosOrder[]): {
  topProducts: TopProductStat[];
  hourlyDistribution: HourlyBucket[];
} {
  const productMap = new Map<string, TopProductStat>();
  const buckets: Record<HourlyBucket['key'], HourlyBucket> = {
    morning: { key: 'morning', label: 'Sáng (06-12h)', count: 0, revenue: 0 },
    noon: { key: 'noon', label: 'Trưa (12-15h)', count: 0, revenue: 0 },
    afternoon: { key: 'afternoon', label: 'Chiều (15-18h)', count: 0, revenue: 0 },
    evening: { key: 'evening', label: 'Tối (18-24h)', count: 0, revenue: 0 },
  };

  for (const ord of matchedOrders) {
    const rev = Number(ord.paidAmount) || Number(ord.total) || 0;
    const hr = getVietnamHour(ord.paidAt || ord.finishedAt || ord.createdAt);
    const key: HourlyBucket['key'] =
      hr >= 6 && hr < 12
        ? 'morning'
        : hr >= 12 && hr < 15
          ? 'noon'
          : hr >= 15 && hr < 18
            ? 'afternoon'
            : 'evening';
    buckets[key].count += 1;
    buckets[key].revenue += rev;

    for (const item of ord.items ?? []) {
      const name = item.name || 'Món khác';
      const qty = item.quantity || 1;
      const lineRev = item.lineTotal ?? item.totalPrice ?? item.basePrice * qty;
      const prev = productMap.get(name);
      if (prev) {
        prev.quantity += qty;
        prev.revenue += lineRev;
      } else {
        productMap.set(name, { name, quantity: qty, revenue: lineRev });
      }
    }
  }

  const topProducts = Array.from(productMap.values())
    .sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue)
    .slice(0, 5);

  return {
    topProducts,
    hourlyDistribution: [
      buckets.morning,
      buckets.noon,
      buckets.afternoon,
      buckets.evening,
    ],
  };
}

export function calculateDailySummary(
  orderHistory: PosOrder[],
  dateStr: string,
  isClosed: boolean = false
): DailySummary {
  const matched = orderHistory.filter(
    (ord) =>
      (ord.status === 'completed' || ord.paymentStatus === 'paid') &&
      getEffectiveOrderDate(ord) === dateStr
  );

  let totalRevenue = 0;
  let cashTotal = 0;
  let qrTotal = 0;
  let totalDiscount = 0;
  let totalSurcharge = 0;

  for (const ord of matched) {
    const rev = Number(ord.paidAmount) || Number(ord.total) || 0;
    totalRevenue += rev;
    const split = computeOrderCashAndQr(ord);
    cashTotal += split.cash;
    qrTotal += split.qr;
    const sub = ord.subtotal ?? ord.total;
    totalDiscount += Math.round(sub * ((ord.discountPercent ?? 0) / 100));
    totalSurcharge += ord.surcharge ?? 0;
  }

  const totalOrders = matched.length;
  const averageOrderValue = totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0;
  const { topProducts, hourlyDistribution } = aggregateTopProductsAndHours(matched);

  return {
    date: dateStr,
    closedAt: new Date().toISOString(),
    totalRevenue,
    totalOrders,
    cashTotal,
    qrTotal,
    averageOrderValue,
    totalDiscount,
    totalSurcharge,
    isClosed,
    topProducts,
    hourlyDistribution,
  };
}

export function getDaysRange(numberOfDays: number, endDateStr: string): string[] {
  const result: string[] = [];
  for (let i = numberOfDays - 1; i >= 0; i--) {
    result.push(addDaysToDateString(endDateStr, -i));
  }
  return result;
}

export function computeReportRangeMetrics(
  orderHistory: PosOrder[],
  days: number,
  todayStr: string
): ReportRangeMetrics {
  const dates = getDaysRange(days, todayStr);
  const dateSet = new Set(dates);

  const matched = orderHistory.filter(
    (ord) =>
      (ord.status === 'completed' || ord.paymentStatus === 'paid') &&
      dateSet.has(getEffectiveOrderDate(ord))
  );

  let totalRevenue = 0;
  let cashTotal = 0;
  let qrTotal = 0;

  const byDay = new Map<string, { revenue: number; count: number }>();
  for (const d of dates) byDay.set(d, { revenue: 0, count: 0 });

  for (const ord of matched) {
    const d = getEffectiveOrderDate(ord);
    const rev = Number(ord.paidAmount) || Number(ord.total) || 0;
    totalRevenue += rev;
    const split = computeOrderCashAndQr(ord);
    cashTotal += split.cash;
    qrTotal += split.qr;
    const entry = byDay.get(d);
    if (entry) {
      entry.revenue += rev;
      entry.count += 1;
    }
  }

  const totalOrdersCount = matched.length;
  const cashPercent =
    totalRevenue > 0 ? Math.round((cashTotal / totalRevenue) * 100) : 0;
  const qrPercent = totalRevenue > 0 ? 100 - cashPercent : 0;
  const averageOrderValue =
    totalOrdersCount > 0 ? Math.round(totalRevenue / totalOrdersCount) : 0;
  const averagePerDay = days > 0 ? Math.round(totalRevenue / days) : 0;

  const dailyBars: DayBarPoint[] = dates.map((d) => {
    const [, m, day] = d.split('-');
    const info = byDay.get(d) ?? { revenue: 0, count: 0 };
    return {
      date: d,
      label: `${day}/${m}`,
      revenue: info.revenue,
      orderCount: info.count,
    };
  });

  const maxDayRevenue = dailyBars.reduce((max, b) => Math.max(max, b.revenue), 0);
  const { topProducts, hourlyDistribution } = aggregateTopProductsAndHours(matched);

  return {
    days,
    totalRevenue,
    cashTotal,
    qrTotal,
    cashPercent,
    qrPercent,
    totalOrdersCount,
    averageOrderValue,
    averagePerDay,
    dominantMethod: cashTotal >= qrTotal ? 'Tiền mặt' : 'VietQR',
    dailyBars,
    maxDayRevenue,
    topProducts,
    hourlyDistribution,
  };
}
