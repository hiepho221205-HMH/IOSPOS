import { describe, expect, it } from 'vitest';
import {
  BILLING_LOCK_TTL_MS,
  computeKitchenItemsToPrint,
  consolidateOrderItems,
  isBillingLockActive,
  isSameOrderItem,
  recalculateOrder,
  sortTablesNaturally,
} from '../src/utils/orderMath';
import { buildVietQRMemo, generateVietQRUrl } from '../src/utils/vietqr';
import { buildKitchenTicketThermalBytes } from '../src/utils/escpos';
import type { OrderItem, PosOrder, PosTable } from '../src/types/pos';

describe('Phase 2 orderMath', () => {
  it('deduplicates identical items and preserves printedQuantity', () => {
    const a: OrderItem = {
      id: 'm1',
      productId: 'm1',
      name: 'Trà đào cam sả',
      basePrice: 35000,
      size: 'Std',
      sizeName: 'Mặc định',
      quantity: 1,
      printedQuantity: 1,
      toppings: [{ name: 'Trân châu trắng', price: 7000, quantity: 1 }],
      notes: 'Đường: 70%',
    };
    const b: OrderItem = {
      ...a,
      size: 'Standard',
      sizeName: 'Standard',
      quantity: 2,
      printedQuantity: 0,
    };

    expect(isSameOrderItem(a, b)).toBe(true);
    const merged = consolidateOrderItems([a, b]);
    expect(merged).toHaveLength(1);
    expect(merged[0].quantity).toBe(3);
    expect(merged[0].printedQuantity).toBe(1);
    expect(merged[0].unitPrice).toBe(42000);
    expect(merged[0].lineTotal).toBe(126000);
  });

  it('calculates discount %, surcharge, and remainingAmount accurately', () => {
    const order: PosOrder = {
      id: 'ORD-001',
      tableId: 't1',
      status: 'serving',
      items: [{ id: 'm1', name: 'Bạc xỉu', basePrice: 30000, quantity: 2 }],
      discountPercent: 10,
      surcharge: 5000,
      paidAmount: 20000,
      total: 0,
      createdAt: '2026-12-09T10:00:00.000Z',
    };

    const recalced = recalculateOrder(order);
    expect(recalced.subtotal).toBe(60000);
    expect(recalced.total).toBe(59000); // 60000 - 6000 + 5000
    expect(recalced.remainingAmount).toBe(39000);
  });

  it('computes kitchen ticket diff for newly added items', () => {
    const diff = computeKitchenItemsToPrint([
      { id: 'm1', name: 'Cà phê đen', basePrice: 20000, quantity: 3, printedQuantity: 2 },
      { id: 'm2', name: 'Trà sữa', basePrice: 32000, quantity: 1, printedQuantity: 1 },
    ]);
    expect(diff.isAdditional).toBe(true);
    expect(diff.hasChanges).toBe(true);
    expect(diff.itemsToPrint).toHaveLength(1);
    expect(diff.itemsToPrint[0].qtyToPrint).toBe(1);
  });

  it('sorts tables naturally with occupied first', () => {
    const tables: PosTable[] = [
      { id: 't10', name: 'Bàn 10', status: 'empty', activeOrderId: null },
      { id: 't2', name: 'Bàn 2', status: 'empty', activeOrderId: null },
      { id: 't5', name: 'Bàn 5', status: 'occupied', activeOrderId: 'o5' },
    ];
    const sorted = sortTablesNaturally(tables, true);
    expect(sorted.map((t) => t.name)).toEqual(['Bàn 5', 'Bàn 2', 'Bàn 10']);
  });

  it('respects 180s billing lock TTL', () => {
    const now = 1_000_000;
    const active: PosTable = {
      id: 't1',
      name: 'Bàn 1',
      status: 'occupied',
      activeOrderId: 'o1',
      billingLock: { lockedById: 'u1', staffName: 'An', lockedAt: now - 5000 },
    };
    const expired: PosTable = {
      ...active,
      billingLock: { lockedById: 'u1', staffName: 'An', lockedAt: now - BILLING_LOCK_TTL_MS - 1 },
    };
    expect(isBillingLockActive(active, now)).toBe(true);
    expect(isBillingLockActive(expired, now)).toBe(false);
  });
});

describe('Phase 2 VietQR & Kitchen Ticket ESC/POS', () => {
  it('builds VietQR URL with encoded memo and amount', () => {
    const memo = buildVietQRMemo('Bàn 02', 'ORD-888');
    expect(memo).toBe('GOC Bàn 02 ORD-888');
    const url = generateVietQRUrl({
      bankCode: 'MB',
      accountNo: '0988776655',
      accountName: 'QUAN CA PHE GOC',
      amount: 75000,
      description: memo,
    });
    expect(url).toContain('https://img.vietqr.io/image/MB-0988776655-compact.png');
    expect(url).toContain('amount=75000');
  });

  it('generates kitchen ticket ESC/POS bytes', () => {
    const bytes = buildKitchenTicketThermalBytes({
      tableName: 'Bàn 03',
      orderId: 'ORD-999999',
      items: [
        {
          id: 'm1',
          name: 'Cà phê sữa đá',
          basePrice: 25000,
          quantity: 2,
          qtyToPrint: 1,
          notes: 'Đường: 70%',
        },
      ],
      scope: 'new',
      paperWidth: '58mm',
    });
    expect(bytes[0]).toBe(0x1b);
    expect(bytes[1]).toBe(0x40);
    expect(bytes.length).toBeGreaterThan(40);
  });
});
