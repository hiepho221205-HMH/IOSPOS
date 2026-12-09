import * as SecureStore from 'expo-secure-store';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  AppRole,
  DailyClosureRecord,
  MenuItem,
  PosCategory,
  PosOrder,
  PosPayment,
  PosTable,
  PosTopping,
  ProductToppingLink,
  StaffProfile,
  StoreSettings,
} from '@/types/pos';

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
    split_payments: order.splitPayments ?? [],
    payment_method: order.paymentMethod ?? null,
    payment_status: order.paymentStatus ?? 'unpaid',
    business_date: order.businessDate ?? null,
    paid_at: order.paidAt ?? null,
    payment_business_date: order.paymentBusinessDate ?? null,
    version: order.version ?? 1,
    created_at: order.createdAt,
    finished_at: order.finishedAt ?? null,
  });
  if (error) throw error;
}

export async function cloudDeleteOrder(orderId: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('orders').delete().eq('id', orderId);
  if (error) throw error;
}

export async function cloudDeleteTable(tableId: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('tables').delete().eq('id', tableId);
  if (error) throw error;
}

export async function cloudUpsertCategory(cat: PosCategory): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('categories').upsert({
    id: cat.id,
    name: cat.name,
    icon: cat.icon ?? 'CupSoda',
    sort_order: cat.sortOrder ?? 0,
  });
  if (error) throw error;
}

export async function cloudDeleteCategory(catId: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('categories').delete().eq('id', catId);
  if (error) throw error;
}

export async function cloudUpsertMenuItem(item: MenuItem): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('menu_items').upsert({
    id: item.id,
    code: item.code ?? null,
    name: item.name,
    category_id: item.categoryId,
    base_price: item.basePrice,
    description: item.description ?? '',
    in_stock: item.inStock !== false,
  });
  if (error) throw error;
}

export async function cloudDeleteMenuItem(itemId: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('menu_items').delete().eq('id', itemId);
  if (error) throw error;
}

export async function cloudUpsertTopping(tp: PosTopping): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('toppings').upsert({
    id: tp.id,
    name: tp.name,
    price: tp.price,
    in_stock: tp.inStock !== false,
    is_global: Boolean(tp.isGlobal),
  });
  if (error) throw error;
}

export async function cloudDeleteTopping(toppingId: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('toppings').delete().eq('id', toppingId);
  if (error) throw error;
}

export async function cloudSyncProductToppingsForProduct(
  productId: string,
  links: ProductToppingLink[]
): Promise<void> {
  if (!supabase) return;
  await supabase.from('product_toppings').delete().eq('product_id', productId);
  if (links.length > 0) {
    const { error } = await supabase.from('product_toppings').insert(
      links.map((l) => ({
        product_id: productId,
        topping_id: l.toppingId,
        price_override: l.priceOverride ?? null,
      }))
    );
    if (error) throw error;
  }
}

export async function cloudSyncProductToppingsForTopping(
  toppingId: string,
  links: ProductToppingLink[]
): Promise<void> {
  if (!supabase) return;
  await supabase.from('product_toppings').delete().eq('topping_id', toppingId);
  if (links.length > 0) {
    const { error } = await supabase.from('product_toppings').insert(
      links.map((l) => ({
        product_id: l.productId,
        topping_id: toppingId,
        price_override: l.priceOverride ?? null,
      }))
    );
    if (error) throw error;
  }
}

export async function cloudUpsertStoreSettings(settings: StoreSettings): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('store_settings').upsert({
    store_id: settings.storeId || 'default_store',
    store_name: settings.storeName,
    store_address: settings.storeAddress ?? '',
    contact_phone: settings.contactPhone ?? '',
    receipt_paper_width: settings.receiptPaperWidth,
    receipt_footer: settings.receiptFooter ?? '',
    wifi_password: settings.wifiPassword ?? '',
    wifi_on_receipt: Boolean(settings.wifiOnReceipt),
    bank_code: settings.bankCode ?? 'MB',
    bank_account: settings.bankAccount ?? '',
    bank_account_name: settings.bankAccountName ?? '',
    vietqr_enabled: settings.vietqrEnabled !== false,
    kitchen_ticket_settings: {
      promptOnSave: settings.kitchenTicketPromptOnSave !== false,
    },
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}

export async function cloudUpsertDailyClosure(record: DailyClosureRecord): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('daily_closures').upsert({
    date: record.date,
    closed_at: record.closedAt,
    total_revenue: record.totalRevenue,
    total_orders: record.totalOrders,
    cash_total: record.cashTotal,
    qr_total: record.qrTotal,
  });
  if (error) throw error;
}

export async function fetchStaffRoster(): Promise<StaffProfile[]> {
  if (!supabase) return [];
  const [{ data: profiles }, { data: roles }] = await Promise.all([
    supabase.from('profiles').select('*').order('name'),
    supabase.from('user_roles').select('user_id, role'),
  ]);
  const roleMap = new Map<string, AppRole>(
    (roles ?? []).map((r) => [r.user_id, r.role as AppRole])
  );
  return (profiles ?? [])
    .filter((p) => p.status !== 'archived' && p.status !== 'removed')
    .map((p) => ({
      id: p.id,
      email: p.email ?? '',
      name: p.name ?? p.email ?? 'Nhân viên',
      role: roleMap.get(p.id) ?? (p.role as AppRole) ?? 'staff',
      status: p.status ?? 'active',
      avatarUrl: p.avatar_url ?? undefined,
      phone: p.phone ?? undefined,
    }));
}

export async function adminChangeUserRoleRpc(params: {
  targetUserId: string;
  newRole: AppRole;
  note?: string;
}): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.rpc('admin_change_user_role', {
    p_target_user_id: params.targetUserId,
    p_new_role: params.newRole,
    p_note: params.note ?? '',
  });
  if (error) {
    // Fallback direct update if RPC not migrated
    const { error: uErr } = await supabase
      .from('user_roles')
      .upsert({ user_id: params.targetUserId, role: params.newRole }, { onConflict: 'user_id' });
    if (uErr) throw uErr;
  }
}

export async function adminToggleStaffStatusRpc(params: {
  targetUserId: string;
  status: 'active' | 'suspended';
}): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.rpc('admin_toggle_staff_status', {
    p_target_user_id: params.targetUserId,
    p_status: params.status,
  });
  if (error) {
    const { error: pErr } = await supabase
      .from('profiles')
      .update({ status: params.status })
      .eq('id', params.targetUserId);
    if (pErr) throw pErr;
  }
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
