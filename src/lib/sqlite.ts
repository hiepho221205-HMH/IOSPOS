import * as SQLite from 'expo-sqlite';
import type {
  DailyClosureRecord,
  OutboxActionType,
  OutboxRecord,
  OutboxStatus,
  PosOrder,
  PosPayment,
  PosTable,
} from '@/types/pos';

const DB_NAME = 'goc_coffee_pos.db';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function initSchema(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS tables (
      id TEXT PRIMARY KEY NOT NULL,
      status TEXT NOT NULL,
      active_order_id TEXT,
      updated_at TEXT,
      data TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY NOT NULL,
      table_id TEXT,
      status TEXT NOT NULL,
      business_date TEXT,
      version INTEGER DEFAULT 1,
      created_at TEXT,
      data TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS order_history (
      id TEXT PRIMARY KEY NOT NULL,
      table_id TEXT,
      status TEXT NOT NULL,
      business_date TEXT,
      finished_at TEXT,
      payment_method TEXT,
      data TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY NOT NULL,
      order_id TEXT NOT NULL,
      business_date TEXT,
      payment_method TEXT,
      paid_at TEXT,
      data TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS outbox_queue (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      action_type TEXT NOT NULL,
      order_id TEXT NOT NULL,
      payload TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      error_details TEXT,
      created_at TEXT NOT NULL,
      idempotency_key TEXT UNIQUE NOT NULL
    );

    CREATE TABLE IF NOT EXISTS daily_closures (
      date TEXT PRIMARY KEY NOT NULL,
      closed_at TEXT NOT NULL,
      total_revenue REAL NOT NULL DEFAULT 0,
      total_orders INTEGER NOT NULL DEFAULT 0,
      cash_total REAL NOT NULL DEFAULT 0,
      qr_total REAL NOT NULL DEFAULT 0,
      data TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS kv_cache (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
}

export async function getSqliteDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await initSchema(db);
      return db;
    })();
  }
  return dbPromise;
}

export async function getKvCache<T>(key: string, fallback: T): Promise<T> {
  try {
    const db = await getSqliteDb();
    const row = await db.getFirstAsync<{ value: string }>(
      'SELECT value FROM kv_cache WHERE key = ?',
      [key]
    );
    if (!row) return fallback;
    return JSON.parse(row.value) as T;
  } catch {
    return fallback;
  }
}

export async function setKvCache<T>(key: string, value: T): Promise<void> {
  const db = await getSqliteDb();
  await db.runAsync(
    `INSERT INTO kv_cache (key, value, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    [key, JSON.stringify(value), new Date().toISOString()]
  );
}

export async function saveTablesSnapshot(tables: PosTable[]): Promise<void> {
  const db = await getSqliteDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM tables');
    for (const table of tables) {
      await db.runAsync(
        'INSERT INTO tables (id, status, active_order_id, updated_at, data) VALUES (?, ?, ?, ?, ?)',
        [
          table.id,
          table.status,
          table.activeOrderId ?? null,
          table.updatedAt ?? new Date().toISOString(),
          JSON.stringify(table),
        ]
      );
    }
  });
}

export async function loadTablesSnapshot(): Promise<PosTable[]> {
  const db = await getSqliteDb();
  const rows = await db.getAllAsync<{ data: string }>('SELECT data FROM tables');
  return rows.map((r) => JSON.parse(r.data) as PosTable);
}

export async function saveOrdersSnapshot(ordersMap: Record<string, PosOrder>): Promise<void> {
  const db = await getSqliteDb();
  const list = Object.values(ordersMap);
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM orders');
    for (const order of list) {
      await db.runAsync(
        'INSERT INTO orders (id, table_id, status, business_date, version, created_at, data) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [
          order.id,
          order.tableId ?? null,
          order.status,
          order.businessDate ?? null,
          order.version ?? 1,
          order.createdAt,
          JSON.stringify(order),
        ]
      );
    }
  });
}

export async function loadOrdersSnapshot(): Promise<Record<string, PosOrder>> {
  const db = await getSqliteDb();
  const rows = await db.getAllAsync<{ data: string }>('SELECT data FROM orders');
  const map: Record<string, PosOrder> = {};
  for (const r of rows) {
    const order = JSON.parse(r.data) as PosOrder;
    map[order.id] = order;
  }
  return map;
}

export async function savePaymentsSnapshot(payments: PosPayment[]): Promise<void> {
  const db = await getSqliteDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM payments');
    for (const p of payments) {
      await db.runAsync(
        'INSERT INTO payments (id, order_id, business_date, payment_method, paid_at, data) VALUES (?, ?, ?, ?, ?, ?)',
        [p.id, p.orderId, p.businessDate, p.paymentMethod, p.paidAt, JSON.stringify(p)]
      );
    }
  });
}

export async function enqueueOutbox(params: {
  actionType: OutboxActionType;
  orderId: string;
  payload: unknown;
  idempotencyKey?: string;
}): Promise<number> {
  const db = await getSqliteDb();
  const key =
    params.idempotencyKey ??
    `${params.actionType}_${params.orderId}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const existing = await db.getFirstAsync<{ id: number }>(
    'SELECT id FROM outbox_queue WHERE idempotency_key = ?',
    [key]
  );
  if (existing) return existing.id;

  const result = await db.runAsync(
    `INSERT INTO outbox_queue (action_type, order_id, payload, status, created_at, idempotency_key)
     VALUES (?, ?, ?, 'pending', ?, ?)`,
    [
      params.actionType,
      params.orderId,
      JSON.stringify(params.payload),
      new Date().toISOString(),
      key,
    ]
  );
  return result.lastInsertRowId;
}

export async function getPendingOutbox(): Promise<OutboxRecord[]> {
  const db = await getSqliteDb();
  const rows = await db.getAllAsync<{
    id: number;
    action_type: OutboxActionType;
    order_id: string;
    payload: string;
    status: OutboxStatus;
    error_details: string | null;
    created_at: string;
    idempotency_key: string;
  }>("SELECT * FROM outbox_queue WHERE status = 'pending' ORDER BY id ASC");

  return rows.map((r) => ({
    id: r.id,
    actionType: r.action_type,
    orderId: r.order_id,
    payload: JSON.parse(r.payload),
    status: r.status,
    errorDetails: r.error_details,
    createdAt: r.created_at,
    idempotencyKey: r.idempotency_key,
  }));
}

export async function getOutboxPendingCount(): Promise<number> {
  const db = await getSqliteDb();
  const row = await db.getFirstAsync<{ cnt: number }>(
    "SELECT COUNT(*) as cnt FROM outbox_queue WHERE status IN ('pending', 'conflict')"
  );
  return row?.cnt ?? 0;
}

export async function updateOutboxStatus(
  id: number,
  status: OutboxStatus,
  errorDetails?: string | null
): Promise<void> {
  const db = await getSqliteDb();
  await db.runAsync(
    'UPDATE outbox_queue SET status = ?, error_details = ? WHERE id = ?',
    [status, errorDetails ?? null, id]
  );
}

export async function removeOutboxItem(id: number): Promise<void> {
  const db = await getSqliteDb();
  await db.runAsync('DELETE FROM outbox_queue WHERE id = ?', [id]);
}

export async function saveDailyClosure(record: DailyClosureRecord): Promise<void> {
  const db = await getSqliteDb();
  await db.runAsync(
    `INSERT INTO daily_closures (date, closed_at, total_revenue, total_orders, cash_total, qr_total, data)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(date) DO UPDATE SET
       closed_at = excluded.closed_at,
       total_revenue = excluded.total_revenue,
       total_orders = excluded.total_orders,
       cash_total = excluded.cash_total,
       qr_total = excluded.qr_total,
       data = excluded.data`,
    [
      record.date,
      record.closedAt,
      record.totalRevenue,
      record.totalOrders,
      record.cashTotal,
      record.qrTotal,
      JSON.stringify(record),
    ]
  );
}
