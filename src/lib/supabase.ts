import * as SecureStore from 'expo-secure-store';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { AppRole, PosOrder, PosPayment, PosTable, StaffProfile } from '@/types/pos';

const SUPABASE_URL =
  process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://nbuulvdfxnmfdicbisxq.supabase.co';
const SUPABASE_KEY =
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ||
  'sb_publishable_vJl_5FekfssxNrqMn54gEQ_MlX4ZRKu';

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_KEY);

const CHUNK_SIZE = 1800;

/**
 * Chunked SecureStore adapter so Supabase JWT sessions > 2048 bytes never fail on iOS Keychain.
 */
const ExpoSecureStoreAdapter = {
  async getItem(key: string): Promise<string | null> {
    try {
      const countStr = await SecureStore.getItemAsync(`${key}__chunks`);
      if (!countStr) {
        return await SecureStore.getItemAsync(key);
      }
      const count = Number(countStr);
      if (!Number.isFinite(count) || count <= 0) return null;
      const parts: string[] = [];
      for (let i = 0; i < count; i++) {
        const part = await SecureStore.getItemAsync(`${key}__${i}`);
        if (part == null) return null;
        parts.push(part);
      }
      return parts.join('');
    } catch {
      return null;
    }
  },

  async setItem(key: string, value: string): Promise<void> {
    if (value.length <= CHUNK_SIZE) {
      await SecureStore.deleteItemAsync(`${key}__chunks`).catch(() => {});
      await SecureStore.setItemAsync(key, value);
      return;
    }
    const chunks: string[] = [];
    for (let i = 0; i < value.length; i += CHUNK_SIZE) {
      chunks.push(value.slice(i, i + CHUNK_SIZE));
    }
    await Promise.all(
      chunks.map((chunk, idx) => SecureStore.setItemAsync(`${key}__${idx}`, chunk))
    );
    await SecureStore.setItemAsync(`${key}__chunks`, String(chunks.length));
  },

  async removeItem(key: string): Promise<void> {
    try {
      const countStr = await SecureStore.getItemAsync(`${key}__chunks`);
      if (countStr) {
        const count = Number(countStr);
        for (let i = 0; i < count; i++) {
          await SecureStore.deleteItemAsync(`${key}__${i}`).catch(() => {});
        }
        await SecureStore.deleteItemAsync(`${key}__chunks`).catch(() => {});
      }
      await SecureStore.deleteItemAsync(key).catch(() => {});
    } catch {
      // Ignore cleanup errors
    }
  },
};

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: {
        storage: ExpoSecureStoreAdapter,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    })
  : null;

export async function fetchUserProfileAndRole(
  userId: string
): Promise<{ profile: StaffProfile | null; role: AppRole }> {
  if (!supabase) return { profile: null, role: 'staff' };

  const [{ data: profileData }, { data: roleData }] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
    supabase.from('user_roles').select('role').eq('user_id', userId).maybeSingle(),
  ]);

  const role: AppRole =
    (roleData?.role as AppRole) || (profileData?.role as AppRole) || 'staff';

  const profile: StaffProfile | null = profileData
    ? {
        id: profileData.id,
        email: profileData.email ?? '',
        name: profileData.name ?? profileData.email ?? 'Nhân viên',
        role,
        status: profileData.status ?? 'active',
        avatarUrl: profileData.avatar_url ?? undefined,
        phone: profileData.phone ?? undefined,
      }
    : null;

  return { profile, role };
}

export async function cloudUpsertTable(table: PosTable): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('tables').upsert({
    id: table.id,
    name: table.name,
    capacity: table.capacity ?? 4,
    status: table.status,
    active_order_id: table.activeOrderId,
    customer_count: table.customerCount ?? 0,
    seated_at: table.seatedAt ?? null,
    is_demo: table.isDemo ?? false,
    branch_id: table.branchId ?? null,
  });
  if (error) throw error;
}

export async function cloudUpsertOrder(order: PosOrder): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('orders').upsert({
    id: order.id,
    table_id: order.tableId,
    table_name: order.tableName ?? null,
    status: order.status,
    cashier: order.cashier ?? null,
    customer_count: order.customerCount ?? 1,
    items: order.items,
    discount_percent: order.discountPercent ?? 0,
    surcharge: order.surcharge ?? 0,
    subtotal: order.subtotal ?? order.total,
    total: order.total,
    paid_amount: order.paidAmount ?? 0,
    remaining_amount: order.remainingAmount ?? order.total,
    payment_method: order.paymentMethod ?? null,
    payment_status: order.paymentStatus ?? 'unpaid',
    business_date: order.businessDate ?? null,
    version: order.version ?? 1,
    created_at: order.createdAt,
    finished_at: order.finishedAt ?? null,
  });
  if (error) throw error;
}

export async function cloudUpsertPayment(payment: PosPayment): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('payments').upsert({
    id: payment.id,
    order_id: payment.orderId,
    amount: payment.amount,
    payment_method: payment.paymentMethod,
    payment_status: payment.paymentStatus,
    paid_at: payment.paidAt,
    business_date: payment.businessDate,
    cashier_id: payment.cashierId ?? null,
    idempotency_key: payment.idempotencyKey ?? payment.id,
    notes: payment.notes ?? null,
  });
  if (error) throw error;
}
