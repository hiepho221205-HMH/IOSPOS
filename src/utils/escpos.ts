import type { OrderItem, PosOrder, StoreSettings } from '@/types/pos';
import type { DailySummary } from './dailySettlement';
import { formatShortDate, formatVietnamTime } from './dateTime';

export const LINE_WIDTH_58MM = 32;
export const LINE_WIDTH_80MM = 48;

export const ESC_POS = {
  INIT: [0x1b, 0x40],
  ALIGN_LEFT: [0x1b, 0x61, 0x00],
  ALIGN_CENTER: [0x1b, 0x61, 0x01],
  ALIGN_RIGHT: [0x1b, 0x61, 0x02],
  BOLD_ON: [0x1b, 0x45, 0x01],
  BOLD_OFF: [0x1b, 0x45, 0x00],
  NORMAL_SIZE: [0x1d, 0x21, 0x00],
  DOUBLE_HEIGHT: [0x1d, 0x21, 0x01],
  DOUBLE_WIDTH_HEIGHT: [0x1d, 0x21, 0x11],
  FEED_3: [0x1b, 0x64, 0x03],
  CUT: [0x1d, 0x56, 0x00],
} as const;

export function removeVietnameseDiacritics(input: string): string {
  if (!input) return '';
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/₫/g, 'd');
}

function encodeAsciiLine(text: string): number[] {
  const clean = removeVietnameseDiacritics(text);
  const bytes: number[] = [];
  for (let i = 0; i < clean.length; i++) {
    const code = clean.charCodeAt(i);
    bytes.push(code >= 0x20 && code <= 0x7e ? code : 0x20);
  }
  bytes.push(0x0a);
  return bytes;
}

export function padLeftRight(left: string, right: string, width: number): string {
  const l = removeVietnameseDiacritics(left);
  const r = removeVietnameseDiacritics(right);
  const space = Math.max(1, width - l.length - r.length);
  if (l.length + r.length + 1 > width) {
    const maxLeft = Math.max(1, width - r.length - 1);
    return `${l.slice(0, maxLeft)} ${r}`;
  }
  return `${l}${' '.repeat(space)}${r}`;
}

export function getLineWidth(paperWidth: '58mm' | '80mm'): number {
  return paperWidth === '80mm' ? LINE_WIDTH_80MM : LINE_WIDTH_58MM;
}

export function buildReceiptThermalBytes(
  order: PosOrder,
  store: StoreSettings
): Uint8Array {
  const width = getLineWidth(store.receiptPaperWidth);
  const divider = '-'.repeat(width);
  const bytes: number[] = [
    ...ESC_POS.INIT,
    ...ESC_POS.ALIGN_CENTER,
    ...ESC_POS.BOLD_ON,
    ...ESC_POS.DOUBLE_WIDTH_HEIGHT,
    ...encodeAsciiLine(store.storeName || 'GOC - PHE & TRA'),
    ...ESC_POS.NORMAL_SIZE,
    ...ESC_POS.BOLD_OFF,
  ];

  if (store.storeAddress) {
    bytes.push(...encodeAsciiLine(store.storeAddress));
  }
  if (store.contactPhone) {
    bytes.push(...encodeAsciiLine(`DT: ${store.contactPhone}`));
  }

  bytes.push(
    ...encodeAsciiLine(divider),
    ...ESC_POS.ALIGN_LEFT,
    ...encodeAsciiLine(`Ban: ${order.tableName || order.tableId}`),
    ...encodeAsciiLine(`Don: #${order.id.slice(-8)}`),
    ...encodeAsciiLine(`Gio: ${formatVietnamTime(order.createdAt)}`),
    ...encodeAsciiLine(divider)
  );

  for (const item of order.items) {
    const linePrice = (
      item.lineTotal ??
      item.totalPrice ??
      item.basePrice * item.quantity
    ).toLocaleString('en-US');
    const sizeTag =
      item.sizeName && item.sizeName !== 'Mặc định' ? ` (${item.sizeName})` : '';
    bytes.push(
      ...encodeAsciiLine(
        padLeftRight(`${item.quantity}x ${item.name}${sizeTag}`, `${linePrice}d`, width)
      )
    );
    if (item.toppings?.length) {
      for (const tp of item.toppings) {
        const qtyPrefix = (tp.quantity ?? 1) > 1 ? `${tp.quantity}x ` : '';
        bytes.push(...encodeAsciiLine(`  + ${qtyPrefix}${tp.name}`));
      }
    }
    const itemNote = item.notes || item.note;
    if (itemNote) {
      bytes.push(...encodeAsciiLine(`  * ${itemNote}`));
    }
  }

  bytes.push(...encodeAsciiLine(divider));
  if ((order.discountPercent ?? 0) > 0) {
    bytes.push(
      ...encodeAsciiLine(padLeftRight('Giam gia', `-${order.discountPercent}%`, width))
    );
  }
  if ((order.surcharge ?? 0) > 0) {
    bytes.push(
      ...encodeAsciiLine(
        padLeftRight('Phu thu', `+${Math.round(order.surcharge ?? 0).toLocaleString('en-US')}d`, width)
      )
    );
  }

  bytes.push(
    ...ESC_POS.BOLD_ON,
    ...ESC_POS.DOUBLE_HEIGHT,
    ...encodeAsciiLine(
      padLeftRight('TONG CONG', `${Math.round(order.total).toLocaleString('en-US')}d`, width)
    ),
    ...ESC_POS.NORMAL_SIZE,
    ...ESC_POS.BOLD_OFF
  );

  if (store.wifiOnReceipt && store.wifiPassword) {
    bytes.push(...encodeAsciiLine(divider));
    bytes.push(...ESC_POS.ALIGN_CENTER);
    bytes.push(...encodeAsciiLine(`WiFi Pass: ${store.wifiPassword}`));
  }

  bytes.push(
    ...ESC_POS.ALIGN_CENTER,
    ...encodeAsciiLine(store.receiptFooter || 'Cam on quy khach!'),
    ...ESC_POS.FEED_3,
    ...ESC_POS.CUT
  );

  return new Uint8Array(bytes);
}

export function buildKitchenTicketThermalBytes(params: {
  tableName: string;
  orderId: string;
  items: Array<OrderItem & { qtyToPrint?: number }>;
  scope: 'new' | 'all';
  paperWidth: '58mm' | '80mm';
  printedAt?: string;
}): Uint8Array {
  const width = getLineWidth(params.paperWidth);
  const divider = '-'.repeat(width);
  const headerTag = params.scope === 'all' ? 'TOAN BO CAC MON' : 'PHIEU PHA CHE (MON MOI)';

  const bytes: number[] = [
    ...ESC_POS.INIT,
    ...ESC_POS.ALIGN_CENTER,
    ...ESC_POS.BOLD_ON,
    ...encodeAsciiLine(headerTag),
    ...ESC_POS.DOUBLE_WIDTH_HEIGHT,
    ...encodeAsciiLine(params.tableName),
    ...ESC_POS.NORMAL_SIZE,
    ...ESC_POS.BOLD_OFF,
    ...encodeAsciiLine(
      `#${params.orderId.slice(-6)} - ${formatVietnamTime(params.printedAt ?? new Date())}`
    ),
    ...encodeAsciiLine(divider),
    ...ESC_POS.ALIGN_LEFT,
  ];

  for (const item of params.items) {
    const qty = item.qtyToPrint ?? item.quantity;
    if (qty <= 0) continue;
    const sizeTag =
      item.sizeName && item.sizeName !== 'Mặc định' ? ` (${item.sizeName})` : '';
    bytes.push(
      ...ESC_POS.BOLD_ON,
      ...ESC_POS.DOUBLE_HEIGHT,
      ...encodeAsciiLine(`${qty}x ${item.name}${sizeTag}`),
      ...ESC_POS.NORMAL_SIZE,
      ...ESC_POS.BOLD_OFF
    );
    if (item.toppings?.length) {
      for (const tp of item.toppings) {
        const qtyPrefix = (tp.quantity ?? 1) > 1 ? `${tp.quantity}x ` : '';
        bytes.push(...encodeAsciiLine(`  + ${qtyPrefix}${tp.name}`));
      }
    }
    const itemNote = item.notes || item.note;
    if (itemNote) {
      bytes.push(...encodeAsciiLine(`  * ${itemNote}`));
    }
  }

  bytes.push(...encodeAsciiLine(divider), ...ESC_POS.FEED_3, ...ESC_POS.CUT);
  return new Uint8Array(bytes);
}

export function buildDailyCloseThermalBytes(
  summary: DailySummary,
  store: StoreSettings
): Uint8Array {
  const width = getLineWidth(store.receiptPaperWidth);
  const divider = '-'.repeat(width);
  const bytes: number[] = [
    ...ESC_POS.INIT,
    ...ESC_POS.ALIGN_CENTER,
    ...ESC_POS.BOLD_ON,
    ...ESC_POS.DOUBLE_HEIGHT,
    ...encodeAsciiLine(store.storeName || 'GOC - PHE & TRA'),
    ...ESC_POS.NORMAL_SIZE,
    ...encodeAsciiLine('PHIEU CHOT DOANH THU NGAY'),
    ...ESC_POS.BOLD_OFF,
    ...encodeAsciiLine(divider),
    ...ESC_POS.ALIGN_LEFT,
    ...encodeAsciiLine(padLeftRight('Ngay:', formatShortDate(summary.date), width)),
    ...encodeAsciiLine(padLeftRight('Gio chot:', formatVietnamTime(summary.closedAt), width)),
    ...encodeAsciiLine(divider),
    ...ESC_POS.BOLD_ON,
    ...encodeAsciiLine(
      padLeftRight(
        'TONG DOANH THU',
        `${Math.round(summary.totalRevenue).toLocaleString('en-US')}d`,
        width
      )
    ),
    ...ESC_POS.BOLD_OFF,
    ...encodeAsciiLine(
      padLeftRight('Tien mat:', `${Math.round(summary.cashTotal).toLocaleString('en-US')}d`, width)
    ),
    ...encodeAsciiLine(
      padLeftRight('VietQR:', `${Math.round(summary.qrTotal).toLocaleString('en-US')}d`, width)
    ),
    ...encodeAsciiLine(padLeftRight('Tong so don:', String(summary.totalOrders), width)),
    ...encodeAsciiLine(
      padLeftRight(
        'Gia tri TB/don:',
        `${Math.round(summary.averageOrderValue).toLocaleString('en-US')}d`,
        width
      )
    ),
  ];

  if (summary.totalDiscount > 0) {
    bytes.push(
      ...encodeAsciiLine(
        padLeftRight('Tong giam gia:', `-${Math.round(summary.totalDiscount).toLocaleString('en-US')}d`, width)
      )
    );
  }
  if (summary.totalSurcharge > 0) {
    bytes.push(
      ...encodeAsciiLine(
        padLeftRight('Tong phu thu:', `+${Math.round(summary.totalSurcharge).toLocaleString('en-US')}d`, width)
      )
    );
  }

  if (summary.topProducts.length > 0) {
    bytes.push(
      ...encodeAsciiLine(divider),
      ...ESC_POS.BOLD_ON,
      ...encodeAsciiLine('TOP MON BAN CHAY'),
      ...ESC_POS.BOLD_OFF
    );
    summary.topProducts.forEach((p, idx) => {
      bytes.push(
        ...encodeAsciiLine(
          padLeftRight(
            `${idx + 1}. ${p.name}`,
            `${p.quantity}x (${Math.round(p.revenue).toLocaleString('en-US')}d)`,
            width
          )
        )
      );
    });
  }

  bytes.push(
    ...encodeAsciiLine(divider),
    ...ESC_POS.ALIGN_CENTER,
    ...encodeAsciiLine('Da kiem toan va dong so'),
    ...encodeAsciiLine('GOC POS iOS'),
    ...ESC_POS.FEED_3,
    ...ESC_POS.CUT
  );

  return new Uint8Array(bytes);
}

export function buildTestPrintBytes(paperWidth: '58mm' | '80mm' = '58mm'): Uint8Array {
  const width = getLineWidth(paperWidth);
  const divider = '='.repeat(width);
  const bytes: number[] = [
    ...ESC_POS.INIT,
    ...ESC_POS.ALIGN_CENTER,
    ...ESC_POS.BOLD_ON,
    ...ESC_POS.DOUBLE_WIDTH_HEIGHT,
    ...encodeAsciiLine('GOC COFFEE POS'),
    ...ESC_POS.NORMAL_SIZE,
    ...ESC_POS.BOLD_OFF,
    ...encodeAsciiLine(divider),
    ...encodeAsciiLine(`Kiem tra in nhiet BLE (${paperWidth})`),
    ...encodeAsciiLine('Ket noi iOS thanh cong!'),
    ...encodeAsciiLine(divider),
    ...ESC_POS.FEED_3,
    ...ESC_POS.CUT,
  ];
  return new Uint8Array(bytes);
}
