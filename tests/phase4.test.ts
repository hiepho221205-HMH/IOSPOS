import { describe, expect, it } from 'vitest';
import {
  calculateDailySummary,
  computeReportRangeMetrics,
} from '../src/utils/dailySettlement';
import {
  applyThermalDithering,
  imageToEscPosRasterBytes,
  isDarkBackground,
  wrapRasterForThermalPrint,
} from '../src/utils/thermalRaster';
import { buildDailyCloseThermalBytes } from '../src/utils/escpos';
import type { PosOrder, StoreSettings } from '../src/types/pos';

describe('Phase 4 Daily Settlement & Reports', () => {
  const sampleOrders: PosOrder[] = [
    {
      id: 'ord-1',
      tableId: 't1',
      status: 'completed',
      paymentMethod: 'cash',
      paymentBusinessDate: '2026-12-09',
      items: [
        { id: 'm1', name: 'Cà phê sữa', basePrice: 25000, quantity: 2, lineTotal: 50000 },
        { id: 'm2', name: 'Trà đào', basePrice: 35000, quantity: 1, lineTotal: 35000 },
      ],
      subtotal: 85000,
      discountPercent: 10,
      surcharge: 0,
      total: 76500,
      paidAmount: 76500,
      createdAt: '2026-12-09T02:00:00.000Z', // 09:00 Vietnam (morning)
      paidAt: '2026-12-09T02:15:00.000Z',
    },
    {
      id: 'ord-2',
      tableId: 't2',
      status: 'completed',
      paymentMethod: 'vietqr',
      paymentBusinessDate: '2026-12-09',
      items: [
        { id: 'm1', name: 'Cà phê sữa', basePrice: 25000, quantity: 1, lineTotal: 25000 },
      ],
      subtotal: 25000,
      total: 25000,
      paidAmount: 25000,
      createdAt: '2026-12-09T12:00:00.000Z', // 19:00 Vietnam (evening)
      paidAt: '2026-12-09T12:10:00.000Z',
    },
  ];

  it('computes daily summary with cash/QR split, top products, and hourly buckets', () => {
    const summary = calculateDailySummary(sampleOrders, '2026-12-09', true);
    expect(summary.totalRevenue).toBe(101500);
    expect(summary.cashTotal).toBe(76500);
    expect(summary.qrTotal).toBe(25000);
    expect(summary.totalOrders).toBe(2);
    expect(summary.totalDiscount).toBe(8500);
    expect(summary.topProducts[0]).toEqual({
      name: 'Cà phê sữa',
      quantity: 3,
      revenue: 75000,
    });
    const morning = summary.hourlyDistribution.find((b) => b.key === 'morning');
    const evening = summary.hourlyDistribution.find((b) => b.key === 'evening');
    expect(morning?.count).toBe(1);
    expect(evening?.count).toBe(1);
  });

  it('computes multi-day range metrics and daily close ESC/POS bytes', () => {
    const metrics = computeReportRangeMetrics(sampleOrders, 7, '2026-12-09');
    expect(metrics.dailyBars).toHaveLength(7);
    expect(metrics.totalRevenue).toBe(101500);
    expect(metrics.dominantMethod).toBe('Tiền mặt');

    const store: StoreSettings = {
      storeId: 'default_store',
      storeName: 'GÓC - Phê & Trà',
      receiptPaperWidth: '58mm',
      thermalPrintMode: 'text_no_accents',
    };
    const summary = calculateDailySummary(sampleOrders, '2026-12-09', true);
    const bytes = buildDailyCloseThermalBytes(summary, store);
    expect(bytes[0]).toBe(0x1b);
    expect(bytes[1]).toBe(0x40);
    expect(bytes.length).toBeGreaterThan(80);
  });
});

describe('Phase 4 Thermal Raster Engine (GS v 0)', () => {
  it('detects dark background, applies Floyd-Steinberg dithering, and encodes GS v 0 header', () => {
    // 8x2 black image
    const data = new Uint8ClampedArray(8 * 2 * 4);
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 0;
      data[i + 1] = 0;
      data[i + 2] = 0;
      data[i + 3] = 255;
    }
    const img = { width: 8, height: 2, data };
    expect(isDarkBackground(img)).toBe(true);

    const dithered = applyThermalDithering(img, false);
    const raster = imageToEscPosRasterBytes(dithered);
    // GS v 0 header: 1D 76 30 00 xL=1 xH=0 yL=2 yH=0
    expect(Array.from(raster.slice(0, 8))).toEqual([0x1d, 0x76, 0x30, 0x00, 1, 0, 2, 0]);
    // All 8 pixels in both rows are black -> 0xFF
    expect(raster[8]).toBe(0xff);
    expect(raster[9]).toBe(0xff);

    const wrapped = wrapRasterForThermalPrint(raster);
    expect(wrapped[0]).toBe(0x1b);
    expect(wrapped[1]).toBe(0x40);
    expect(wrapped.length).toBe(raster.length + 9);
  });
});
