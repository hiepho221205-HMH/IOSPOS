import { describe, expect, it } from 'vitest';
import { reconcileTablesAndOrders, rolloverPastUnpaidOrders } from '../src/utils/reconciler';
import {
  buildReceiptThermalBytes,
  buildTestPrintBytes,
  padLeftRight,
  removeVietnameseDiacritics,
} from '../src/utils/escpos';
import type { PosOrder, PosTable, StoreSettings } from '../src/types/pos';

describe('reconciler', () => {
  it('enforces 1-to-1 table-to-active-order and resets ghost occupied tables', () => {
    const tables: PosTable[] = [
      { id: 't1', name: 'Bàn 1', status: 'occupied', activeOrderId: 'missing-order' },
      { id: 't2', name: 'Bàn 2', status: 'empty', activeOrderId: null },
    ];
    const orders: Record<string, PosOrder> = {
      o2: {
        id: 'o2',
        tableId: 't2',
        status: 'serving',
        items: [{ id: 'i1', name: 'Cà phê sữa', basePrice: 25000, quantity: 1 }],
        total: 25000,
        createdAt: '2026-12-09T10:00:00.000Z',
      },
    };

    const res = reconcileTablesAndOrders(tables, orders, []);
    expect(res.changed).toBe(true);
    expect(res.reconciledTables[0].status).toBe('empty');
    expect(res.reconciledTables[0].activeOrderId).toBeNull();
    expect(res.reconciledTables[1].status).toBe('occupied');
    expect(res.reconciledTables[1].activeOrderId).toBe('o2');
  });

  it('rolls over past unpaid orders and releases matching table', () => {
    const tables: PosTable[] = [
      { id: 't1', name: 'Bàn 1', status: 'occupied', activeOrderId: 'old-ord' },
    ];
    const orders: Record<string, PosOrder> = {
      'old-ord': {
        id: 'old-ord',
        tableId: 't1',
        status: 'serving',
        businessDate: '2026-12-08',
        items: [{ id: 'i1', name: 'Trà đào', basePrice: 30000, quantity: 1 }],
        total: 30000,
        createdAt: '2026-12-08T14:00:00.000Z',
      },
    };

    const res = rolloverPastUnpaidOrders(tables, orders, [], '2026-12-09');
    expect(res.rolledOrdersCount).toBe(1);
    expect(res.releasedTablesCount).toBe(1);
    expect(res.tables[0].status).toBe('empty');
    expect(res.orderHistory[0].status).toBe('unpaid_carried_over');
  });
});

describe('escpos thermal printer builders', () => {
  it('strips Vietnamese diacritics cleanly', () => {
    expect(removeVietnameseDiacritics('Cà phê sữa đá - 25.000₫')).toBe(
      'Ca phe sua da - 25.000d'
    );
  });

  it('pads left/right within 32 chars for 58mm', () => {
    const line = padLeftRight('1x Ca phe sua', '25,000d', 32);
    expect(line.length).toBe(32);
  });

  it('generates valid ESC/POS receipt and test print bytes', () => {
    const store: StoreSettings = {
      storeId: 'default_store',
      storeName: 'GÓC - Phê & Trà',
      receiptPaperWidth: '58mm',
      thermalPrintMode: 'text_no_accents',
      wifiOnReceipt: true,
      wifiPassword: 'goccoffee',
    };
    const order: PosOrder = {
      id: 'ord-12345678',
      tableId: 't1',
      tableName: 'Bàn 1',
      status: 'serving',
      items: [{ id: 'i1', name: 'Bạc xỉu', basePrice: 29000, quantity: 2, totalPrice: 58000 }],
      total: 58000,
      createdAt: '2026-12-09T10:00:00.000Z',
    };

    const receiptBytes = buildReceiptThermalBytes(order, store);
    expect(receiptBytes[0]).toBe(0x1b);
    expect(receiptBytes[1]).toBe(0x40);
    expect(receiptBytes.length).toBeGreaterThan(50);

    const testBytes = buildTestPrintBytes('80mm');
    expect(testBytes[0]).toBe(0x1b);
    expect(testBytes.length).toBeGreaterThan(30);
  });
});
