import { getVietnamDateString } from './dateTime';
import type { PosOrder, PosTable } from '@/types/pos';

export interface ReconcileResult {
  reconciledTables: PosTable[];
  reconciledOrders: Record<string, PosOrder>;
  reconciledHistory: PosOrder[];
  changed: boolean;
}

export interface RolloverResult {
  tables: PosTable[];
  orders: Record<string, PosOrder>;
  orderHistory: PosOrder[];
  rolledOrdersCount: number;
  releasedTablesCount: number;
}

/**
 * Enforces the Strict 1-to-1 Table-to-Active-Order Invariant:
 * 1. Archives completed/cancelled/unpaid_carried_over orders into orderHistory.
 * 2. Drops 0-item orders.
 * 3. Keeps only the newest serving order per tableId and cancels older duplicates.
 * 4. Resets ghost occupied tables back to empty.
 */
export function reconcileTablesAndOrders(
  tablesArr: PosTable[],
  ordersObj: Record<string, PosOrder>,
  orderHistoryArr: PosOrder[] = []
): ReconcileResult {
  if (!Array.isArray(tablesArr) || !ordersObj || typeof ordersObj !== 'object') {
    return {
      reconciledTables: tablesArr || [],
      reconciledOrders: ordersObj || {},
      reconciledHistory: Array.isArray(orderHistoryArr) ? orderHistoryArr : [],
      changed: false,
    };
  }

  let changed = false;
  const newTables = tablesArr.map((t) => ({ ...t }));
  const newOrders: Record<string, PosOrder> = { ...ordersObj };
  const newHistory = Array.isArray(orderHistoryArr) ? [...orderHistoryArr] : [];
  const servingOrdersByTable: Record<string, PosOrder[]> = {};

  for (const ord of Object.values(newOrders)) {
    if (!ord || !ord.id) continue;

    if (
      ord.status === 'completed' ||
      ord.status === 'cancelled' ||
      ord.status === 'unpaid_carried_over'
    ) {
      if (!newHistory.some((h) => h.id === ord.id)) {
        newHistory.unshift(ord);
      }
      delete newOrders[ord.id];
      changed = true;
      continue;
    }

    if (!Array.isArray(ord.items) || ord.items.length === 0) {
      delete newOrders[ord.id];
      changed = true;
      continue;
    }

    if (ord.status === 'serving' && ord.tableId) {
      if (!servingOrdersByTable[ord.tableId]) {
        servingOrdersByTable[ord.tableId] = [];
      }
      servingOrdersByTable[ord.tableId].push(ord);
    }
  }

  for (const tId of Object.keys(servingOrdersByTable)) {
    const list = servingOrdersByTable[tId];
    list.sort(
      (a, b) =>
        new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );

    const primaryOrder = list[0];
    const olderDuplicates = list.slice(1);
    const table = newTables.find((t) => t.id === tId);

    if (!table) {
      newHistory.unshift({
        ...primaryOrder,
        status: 'cancelled',
        finishedAt: primaryOrder.finishedAt || new Date().toISOString(),
      });
      delete newOrders[primaryOrder.id];
      changed = true;
    } else if (
      table.status !== 'occupied' ||
      table.activeOrderId !== primaryOrder.id
    ) {
      table.status = 'occupied';
      table.activeOrderId = primaryOrder.id;
      table.customerCount = primaryOrder.customerCount || table.customerCount || 1;
      table.seatedAt = table.seatedAt || primaryOrder.createdAt || new Date().toISOString();
      changed = true;
    }

    for (const dupOrd of olderDuplicates) {
      newHistory.unshift({
        ...dupOrd,
        status: 'cancelled',
        finishedAt: dupOrd.finishedAt || new Date().toISOString(),
        notes:
          (dupOrd.notes ? `${dupOrd.notes} | ` : '') +
          `Tự động đóng do trùng bàn với đơn #${primaryOrder.id}`,
      });
      delete newOrders[dupOrd.id];
      changed = true;
    }
  }

  for (let idx = 0; idx < newTables.length; idx++) {
    const t = newTables[idx];
    if (t.status === 'occupied') {
      const activeOrder = t.activeOrderId ? newOrders[t.activeOrderId] : null;
      if (!activeOrder || !activeOrder.items || activeOrder.items.length === 0) {
        const fallback = Object.values(newOrders).find(
          (o) =>
            o.tableId === t.id &&
            o.status === 'serving' &&
            Array.isArray(o.items) &&
            o.items.length > 0
        );
        if (fallback) {
          newTables[idx] = {
            ...t,
            status: 'occupied',
            activeOrderId: fallback.id,
            customerCount: fallback.customerCount || t.customerCount || 1,
          };
        } else {
          newTables[idx] = {
            ...t,
            status: 'empty',
            activeOrderId: null,
            seatedAt: null,
            customerCount: 0,
          };
        }
        changed = true;
      }
    } else if (t.activeOrderId) {
      newTables[idx] = { ...t, activeOrderId: null };
      changed = true;
    }
  }

  return {
    reconciledTables: newTables,
    reconciledOrders: newOrders,
    reconciledHistory: newHistory,
    changed,
  };
}

/**
 * Daily Order Rollover for Past Unpaid Orders (Asia/Ho_Chi_Minh).
 */
export function rolloverPastUnpaidOrders(
  tablesArr: PosTable[],
  ordersObj: Record<string, PosOrder>,
  orderHistoryArr: PosOrder[] = [],
  currentBusinessDate: string
): RolloverResult {
  if (!Array.isArray(tablesArr) || !ordersObj || typeof ordersObj !== 'object') {
    return {
      tables: tablesArr || [],
      orders: ordersObj || {},
      orderHistory: Array.isArray(orderHistoryArr) ? orderHistoryArr : [],
      rolledOrdersCount: 0,
      releasedTablesCount: 0,
    };
  }

  const newTables = tablesArr.map((t) => ({ ...t }));
  const newOrders: Record<string, PosOrder> = { ...ordersObj };
  const newHistory = Array.isArray(orderHistoryArr) ? [...orderHistoryArr] : [];

  let rolledOrdersCount = 0;
  let releasedTablesCount = 0;

  for (const ord of Object.values(newOrders)) {
    if (!ord || !ord.id) continue;
    if (ord.status === 'completed' || ord.status === 'cancelled') continue;

    const ordDate =
      ord.businessDate || (ord.createdAt ? getVietnamDateString(ord.createdAt) : '');
    if (currentBusinessDate && ordDate && ordDate < currentBusinessDate) {
      const carriedOverOrder: PosOrder = {
        ...ord,
        status: 'unpaid_carried_over',
        paymentStatus: 'unpaid',
        carriedOverAt: ord.carriedOverAt || new Date().toISOString(),
      };

      const existingIdx = newHistory.findIndex((h) => h.id === ord.id);
      if (existingIdx >= 0) {
        newHistory[existingIdx] = carriedOverOrder;
      } else {
        newHistory.unshift(carriedOverOrder);
      }

      delete newOrders[ord.id];
      rolledOrdersCount++;

      if (ord.tableId) {
        const tblIndex = newTables.findIndex((t) => t.id === ord.tableId);
        if (tblIndex >= 0 && newTables[tblIndex].activeOrderId === ord.id) {
          newTables[tblIndex] = {
            ...newTables[tblIndex],
            status: 'empty',
            activeOrderId: null,
            seatedAt: null,
            customerCount: 0,
          };
          releasedTablesCount++;
        }
      }
    }
  }

  return {
    tables: newTables,
    orders: newOrders,
    orderHistory: newHistory,
    rolledOrdersCount,
    releasedTablesCount,
  };
}
