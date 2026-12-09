import { describe, expect, it } from 'vitest';
import {
  computeWaitMinutes,
  deriveBaristaPendingOrders,
  filterOrderHistoryForDate,
  getKdsUrgency,
} from '../src/utils/phase3Logic';
import type { PosOrder } from '../src/types/pos';

describe('Phase 3 Barista KDS logic', () => {
  it('derives FIFO pending queue (oldest first) excluding completed orders', () => {
    const o1: PosOrder = {
      id: 'o1',
      tableId: 't1',
      status: 'serving',
      items: [{ id: 'm1', name: 'Latte', basePrice: 40000, quantity: 1 }],
      total: 40000,
      createdAt: '2026-12-09T09:00:00.000Z',
    };
    const o2: PosOrder = {
      ...o1,
      id: 'o2',
      createdAt: '2026-12-09T08:50:00.000Z',
    };
    const oDone: PosOrder = {
      ...o1,
      id: 'o3',
      baristaStatus: 'completed',
      createdAt: '2026-12-09T08:40:00.000Z',
    };

    const queue = deriveBaristaPendingOrders({ o1, o2, o3: oDone }, []);
    expect(queue.map((o) => o.id)).toEqual(['o2', 'o1']);
  });

  it('computes wait minutes and urgency levels', () => {
    const now = new Date('2026-12-09T10:12:00.000Z').getTime();
    expect(computeWaitMinutes('2026-12-09T10:10:00.000Z', now)).toBe(2);
    expect(getKdsUrgency(2)).toBe('normal');
    expect(getKdsUrgency(7)).toBe('warning');
    expect(getKdsUrgency(12)).toBe('urgent');
  });
});

describe('Phase 3 Order History & Cash-Basis Revenue', () => {
  it('counts settled carried-over orders on paymentBusinessDate, not original date', () => {
    const carriedSettledToday: PosOrder = {
      id: 'ord-old-paid',
      tableId: 't1',
      tableName: 'Bàn 1',
      status: 'completed',
      businessDate: '2026-12-08',
      paymentBusinessDate: '2026-12-09',
      items: [{ id: 'm1', name: 'Trà đào', basePrice: 35000, quantity: 1 }],
      total: 35000,
      paidAmount: 35000,
      createdAt: '2026-12-08T14:00:00.000Z',
      paidAt: '2026-12-09T09:00:00.000Z',
    };
    const unpaidOld: PosOrder = {
      id: 'ord-old-unpaid',
      tableId: 't2',
      tableName: 'Bàn 2',
      status: 'unpaid_carried_over',
      businessDate: '2026-12-08',
      items: [{ id: 'm1', name: 'Cà phê đen', basePrice: 20000, quantity: 1 }],
      total: 20000,
      createdAt: '2026-12-08T15:00:00.000Z',
    };

    const pastView = filterOrderHistoryForDate({
      orders: {},
      orderHistory: [carriedSettledToday, unpaidOld],
      selectedDate: '2026-12-08',
      todayStr: '2026-12-09',
    });
    expect(pastView.unpaidCarriedOverOrders).toHaveLength(1);
    expect(pastView.completedOrders).toHaveLength(1);
    // Cash-basis: paid on 2026-12-09, so 2026-12-08 cash revenue is 0
    expect(pastView.cashBasisRevenue).toBe(0);

    const todayView = filterOrderHistoryForDate({
      orders: {},
      orderHistory: [carriedSettledToday, unpaidOld],
      selectedDate: '2026-12-09',
      todayStr: '2026-12-09',
    });
    expect(todayView.completedOrders).toHaveLength(1);
    expect(todayView.cashBasisRevenue).toBe(35000);
  });
});
