import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import type { RealtimeChannel } from '@supabase/supabase-js';
import {
  adminChangeUserRoleRpc,
  adminToggleStaffStatusRpc,
  cloudDeleteCategory,
  cloudDeleteMenuItem,
  cloudDeleteOrder,
  cloudDeleteTable,
  cloudDeleteTopping,
  cloudSyncProductToppingsForProduct,
  cloudSyncProductToppingsForTopping,
  cloudUpsertCategory,
  cloudUpsertDailyClosure,
  cloudUpsertMenuItem,
  cloudUpsertOrder,
  cloudUpsertPayment,
  cloudUpsertStoreSettings,
  cloudUpsertTable,
  cloudUpsertTopping,
  fetchStaffRoster,
  fetchUserProfileAndRole,
  isSupabaseConfigured,
  supabase,
} from '@/lib/supabase';
import { calculateDailySummary, type DailySummary } from '@/utils/dailySettlement';
import { deriveBaristaPendingOrders } from '@/utils/phase3Logic';
import {
  enqueueOutbox,
  getKvCache,
  getOutboxPendingCount,
  getPendingOutbox,
  loadOrdersSnapshot,
  loadTablesSnapshot,
  saveOrdersSnapshot,
  saveTablesSnapshot,
  setKvCache,
  updateOutboxStatus,
} from '@/lib/sqlite';
import {
  clearPersistentSession,
  isSessionGracePeriodValid,
  loadPersistentSession,
  savePersistentSession,
} from '@/utils/persistentAuth';
import { getVietnamTodayString } from '@/utils/dateTime';
import { reconcileTablesAndOrders, rolloverPastUnpaidOrders } from '@/utils/reconciler';
import {
  consolidateOrderItems,
  isBillingLockActive,
  recalculateOrder,
} from '@/utils/orderMath';
import type {
  AppRole,
  BillingLock,
  EffectiveTopping,
  MenuItem,
  OrderItem,
  PaymentMethod,
  PosCategory,
  PosOrder,
  PosPayment,
  PosTable,
  PosTopping,
  ProductToppingLink,
  StaffProfile,
  StoreSettings,
} from '@/types/pos';

const DEFAULT_STORE_SETTINGS: StoreSettings = {
  storeId: 'default_store',
  storeName: 'GÓC - Phê & Trà',
  receiptPaperWidth: '58mm',
  thermalPrintMode: 'text_no_accents',
  receiptFooter: 'Cảm ơn quý khách!',
  bankCode: 'MB',
  bankName: 'MB Bank',
  bankAccount: '0988776655',
  bankAccountName: 'QUAN CA PHE GOC',
  vietqrEnabled: true,
  kitchenTicketPromptOnSave: true,
};

export interface SaveOrderResult {
  success: boolean;
  order?: PosOrder;
  conflict?: boolean;
  currentOrder?: PosOrder;
  error?: string;
}

interface PosContextValue {
  isAuthLoading: boolean;
  isAuthenticated: boolean;
  isAccountSuspended: boolean;
  isOnline: boolean;
  currentUser: StaffProfile | null;
  currentRole: AppRole;
  tables: PosTable[];
  orders: Record<string, PosOrder>;
  orderHistory: PosOrder[];
  categories: PosCategory[];
  menu: MenuItem[];
  toppings: PosTopping[];
  productToppings: ProductToppingLink[];
  storeSettings: StoreSettings;
  outboxPendingCount: number;
  onlineUserIds: string[];
  lastSyncAt: string | null;
  // Permissions (matching d:\gocoffe RBAC)
  canManageMenu: boolean;
  canViewReports: boolean;
  canManageStaff: boolean;
  canConfigureStore: boolean;
  canViewPastOrders: boolean;
  canChangeUserRole: boolean;
  canCleanupData: boolean;
  canAccessSettings: boolean;
  canAccessKds: boolean;
  // Auth & Sync
  signIn: (email: string, password: string) => Promise<{ error?: string }>;
  signOut: () => Promise<void>;
  syncFromCloud: () => Promise<void>;
  replayOutboxQueue: () => Promise<void>;
  updateStoreSettings: (patch: Partial<StoreSettings>) => Promise<void>;
  // Phase 2 Sales, Tables & Billing
  getProductToppings: (productId: string) => EffectiveTopping[];
  saveOrderForTable: (
    tableId: string,
    items: OrderItem[],
    expectedVersion?: number | null
  ) => Promise<SaveOrderResult>;
  markOrderItemsPrinted: (orderId: string) => Promise<void>;
  updateBillAdjustments: (
    tableId: string,
    adjustments: { discountPercent?: number; surcharge?: number }
  ) => Promise<void>;
  processPartialPayment: (
    tableId: string,
    payment: { method: PaymentMethod; amount: number; note?: string; isFinal?: boolean }
  ) => Promise<{ success: boolean; finalized?: boolean; error?: string }>;
  fullCheckout: (
    tableId: string,
    paymentMethod?: PaymentMethod
  ) => Promise<{ success: boolean; order?: PosOrder; error?: string }>;
  transferTable: (
    fromTableId: string,
    toTableId: string
  ) => Promise<{ success: boolean; error?: string }>;
  mergeTables: (
    sourceTableId: string,
    targetTableId: string
  ) => Promise<{ success: boolean; error?: string }>;
  deleteActiveOrderForTable: (
    tableId: string
  ) => Promise<{ success: boolean; error?: string }>;
  addTable: (name: string) => Promise<{ success: boolean; error?: string }>;
  updateTable: (
    id: string,
    patch: Partial<Pick<PosTable, 'name' | 'capacity'>>
  ) => Promise<{ success: boolean; error?: string }>;
  deleteTable: (id: string) => Promise<{ success: boolean; error?: string }>;
  isTableBillingLocked: (table: PosTable | null | undefined) => boolean;
  acquireBillingLock: (tableId: string) => boolean;
  releaseBillingLock: (tableId: string, force?: boolean) => boolean;
  // Phase 3 Barista KDS
  baristaHistory: PosOrder[];
  baristaItemDone: Record<string, string[]>;
  baristaPendingOrders: PosOrder[];
  toggleBaristaItemDone: (orderId: string, itemIndex: number) => void;
  completeBaristaOrder: (orderId: string) => Promise<void>;
  undoBaristaOrder: (orderId: string) => Promise<void>;
  // Phase 3 Menu & Toppings CRUD
  addCategory: (data: { name: string; icon?: string }) => Promise<{ success: boolean; error?: string }>;
  updateCategory: (id: string, data: { name: string; icon?: string }) => Promise<{ success: boolean; error?: string }>;
  deleteCategory: (id: string) => Promise<{ success: boolean; error?: string }>;
  addMenuItem: (
    data: Omit<MenuItem, 'id'> & { toppingLinks?: Array<{ toppingId: string; priceOverride?: number | null }> }
  ) => Promise<{ success: boolean; error?: string }>;
  updateMenuItem: (
    id: string,
    updates: Partial<MenuItem> & { toppingLinks?: Array<{ toppingId: string; priceOverride?: number | null }> }
  ) => Promise<{ success: boolean; error?: string }>;
  deleteMenuItem: (id: string) => Promise<{ success: boolean; error?: string }>;
  toggleProductStock: (id: string) => Promise<void>;
  addToppingItem: (
    data: Omit<PosTopping, 'id'> & { linkedProducts?: Array<{ productId: string; priceOverride?: number | null }> }
  ) => Promise<{ success: boolean; error?: string }>;
  updateToppingItem: (
    id: string,
    updates: Partial<PosTopping> & { linkedProducts?: Array<{ productId: string; priceOverride?: number | null }> }
  ) => Promise<{ success: boolean; error?: string }>;
  deleteToppingItem: (id: string) => Promise<{ success: boolean; error?: string }>;
  toggleToppingStock: (id: string) => Promise<void>;
  // Phase 3 Historical Payment
  processHistoricalPayment: (params: {
    orderId: string;
    paymentMethod: PaymentMethod;
    amount: number;
  }) => Promise<{ success: boolean; error?: string }>;
  batchProcessHistoricalPayments: (params: {
    orderIds: string[];
    paymentMethod?: PaymentMethod;
  }) => Promise<{ success: boolean; settledCount: number; error?: string }>;
  // Phase 4 Reports, Daily Closures & Staff RBAC
  dailyClosures: Record<string, DailySummary>;
  staffList: StaffProfile[];
  closeDailyRevenue: (dateStr: string) => Promise<DailySummary>;
  syncStaffWithCloud: () => Promise<void>;
  changeUserRole: (
    targetStaffId: string,
    newRole: AppRole,
    note?: string
  ) => Promise<{ success: boolean; error?: string }>;
  toggleStaffStatus: (
    targetStaffId: string
  ) => Promise<{ success: boolean; error?: string }>;
}

const PosContext = createContext<PosContextValue | null>(null);

export function PosProvider({ children }: { children: React.ReactNode }) {
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isAccountSuspended, setIsAccountSuspended] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [currentUser, setCurrentUser] = useState<StaffProfile | null>(null);
  const [currentRole, setCurrentRole] = useState<AppRole>('staff');
  const [tables, setTables] = useState<PosTable[]>([]);
  const [orders, setOrders] = useState<Record<string, PosOrder>>({});
  const [orderHistory, setOrderHistory] = useState<PosOrder[]>([]);
  const [categories, setCategories] = useState<PosCategory[]>([]);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [toppings, setToppings] = useState<PosTopping[]>([]);
  const [productToppings, setProductToppings] = useState<ProductToppingLink[]>([]);
  const [baristaHistory, setBaristaHistory] = useState<PosOrder[]>([]);
  const [baristaItemDone, setBaristaItemDone] = useState<Record<string, string[]>>({});
  const [dailyClosures, setDailyClosures] = useState<Record<string, DailySummary>>({});
  const [staffList, setStaffList] = useState<StaffProfile[]>([]);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [outboxPendingCount, setOutboxPendingCount] = useState(0);
  const [onlineUserIds, setOnlineUserIds] = useState<string[]>([]);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);

  const clientInstanceIdRef = useRef(`ios-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  const syncChannelRef = useRef<RealtimeChannel | null>(null);
  const presenceChannelRef = useRef<RealtimeChannel | null>(null);
  const lastBackgroundAtRef = useRef<number | null>(null);

  const refreshOutboxCount = useCallback(async () => {
    const cnt = await getOutboxPendingCount();
    setOutboxPendingCount(cnt);
  }, []);

  // Load local SQLite snapshot on mount
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [
          cachedTables,
          cachedOrders,
          cachedHistory,
          cachedSettings,
          cachedCats,
          cachedMenu,
          cachedToppings,
          cachedProdToppings,
          cachedBaristaHistory,
          cachedBaristaItemDone,
        ] = await Promise.all([
          loadTablesSnapshot(),
          loadOrdersSnapshot(),
          getKvCache<PosOrder[]>('order_history', []),
          getKvCache<StoreSettings>('store_settings', DEFAULT_STORE_SETTINGS),
          getKvCache<PosCategory[]>('categories', []),
          getKvCache<MenuItem[]>('menu', []),
          getKvCache<PosTopping[]>('toppings', []),
          getKvCache<ProductToppingLink[]>('product_toppings', []),
          getKvCache<PosOrder[]>('barista_history', []),
          getKvCache<Record<string, string[]>>('barista_item_done', {}),
        ]);
        if (!mounted) return;
        const rolled = rolloverPastUnpaidOrders(
          cachedTables,
          cachedOrders,
          cachedHistory,
          getVietnamTodayString()
        );
        const reconciled = reconcileTablesAndOrders(
          rolled.tables,
          rolled.orders,
          rolled.orderHistory
        );
        setTables(reconciled.reconciledTables);
        setOrders(reconciled.reconciledOrders);
        setOrderHistory(reconciled.reconciledHistory);
        setStoreSettings({ ...DEFAULT_STORE_SETTINGS, ...cachedSettings });
        setCategories(cachedCats);
        setMenu(cachedMenu);
        setToppings(cachedToppings);
        setProductToppings(cachedProdToppings);
        setBaristaHistory(cachedBaristaHistory);
        setBaristaItemDone(cachedBaristaItemDone);
        await refreshOutboxCount();
      } finally {
        if (supabase) {
          const { data } = await supabase.auth.getSession();
          if (data.session?.user) {
            const { profile, role } = await fetchUserProfileAndRole(data.session.user.id);
            if (profile && profile.status !== 'active') {
              setIsAccountSuspended(true);
              setIsAuthenticated(false);
            } else {
              const userProfile: StaffProfile = profile ?? {
                id: data.session.user.id,
                email: data.session.user.email ?? '',
                name: data.session.user.email ?? 'Nhân viên',
                role,
                status: 'active',
              };
              setCurrentUser(userProfile);
              setCurrentRole(role);
              setIsAuthenticated(true);
              await savePersistentSession({
                userId: userProfile.id,
                email: userProfile.email,
                role,
                profile: userProfile,
              });
            }
          } else {
            const cachedAuth = await loadPersistentSession();
            if (isSessionGracePeriodValid(cachedAuth) && cachedAuth) {
              setCurrentUser(
                cachedAuth.profile ?? {
                  id: cachedAuth.userId,
                  email: cachedAuth.email,
                  name: cachedAuth.email,
                  role: cachedAuth.role,
                  status: 'active',
                }
              );
              setCurrentRole(cachedAuth.role);
              setIsAuthenticated(true);
            }
          }
        }
        if (mounted) setIsAuthLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [refreshOutboxCount]);

  const broadcastEvent = useCallback((event: string, payload: Record<string, unknown>) => {
    const ch = syncChannelRef.current;
    if (!ch) return;
    ch.send({
      type: 'broadcast',
      event,
      payload: { ...payload, senderInstance: clientInstanceIdRef.current },
    }).catch(() => {});
  }, []);

  const syncFromCloud = useCallback(async () => {
    if (!supabase || !isAuthenticated) return;
    try {
      const [
        { data: tblRows },
        { data: ordRows },
        { data: histRows },
        { data: catRows },
        { data: menuRows },
        { data: toppingRows },
        { data: prodToppingRows },
        { data: storeRow },
      ] = await Promise.all([
        supabase.from('tables').select('*').order('name'),
        supabase.from('orders').select('*').in('status', ['serving', 'awaiting_payment']),
        supabase
          .from('orders')
          .select('*')
          .in('status', ['completed', 'cancelled', 'unpaid_carried_over'])
          .order('created_at', { ascending: false })
          .limit(300),
        supabase.from('categories').select('*').order('sort_order'),
        supabase.from('menu_items').select('*').order('name'),
        supabase.from('toppings').select('*').order('name'),
        supabase.from('product_toppings').select('*'),
        supabase.from('store_settings').select('*').eq('store_id', 'default_store').maybeSingle(),
      ]);

      if (catRows) {
        const mappedCats: PosCategory[] = catRows.map((c) => ({
          id: c.id,
          name: c.name,
          icon: c.icon ?? undefined,
          sortOrder: c.sort_order ?? 0,
        }));
        setCategories(mappedCats);
        setKvCache('categories', mappedCats).catch(() => {});
      }

      if (menuRows) {
        const mappedMenu: MenuItem[] = menuRows.map((m) => ({
          id: m.id,
          code: m.code ?? undefined,
          name: m.name,
          categoryId: m.category_id,
          basePrice: Number(m.base_price) || 0,
          description: m.description ?? undefined,
          inStock: m.in_stock !== false,
        }));
        setMenu(mappedMenu);
        setKvCache('menu', mappedMenu).catch(() => {});
      }

      if (toppingRows) {
        const mappedToppings: PosTopping[] = toppingRows.map((tp) => ({
          id: tp.id,
          name: tp.name,
          price: Number(tp.price) || 0,
          inStock: tp.in_stock !== false,
          isGlobal: Boolean(tp.is_global),
        }));
        setToppings(mappedToppings);
        setKvCache('toppings', mappedToppings).catch(() => {});
      }

      if (prodToppingRows) {
        const mappedLinks: ProductToppingLink[] = prodToppingRows.map((pt) => ({
          productId: pt.product_id,
          toppingId: pt.topping_id,
          priceOverride:
            pt.price_override !== null && pt.price_override !== undefined
              ? Number(pt.price_override)
              : null,
        }));
        setProductToppings(mappedLinks);
        setKvCache('product_toppings', mappedLinks).catch(() => {});
      }

      if (storeRow) {
        setStoreSettings((prev) => {
          const next: StoreSettings = {
            ...prev,
            storeName: storeRow.store_name || prev.storeName,
            storeAddress: storeRow.store_address ?? prev.storeAddress,
            contactPhone: storeRow.contact_phone ?? prev.contactPhone,
            receiptPaperWidth:
              storeRow.receipt_paper_width === '80mm' ? '80mm' : '58mm',
            receiptFooter: storeRow.receipt_footer ?? prev.receiptFooter,
            wifiPassword: storeRow.wifi_password ?? prev.wifiPassword,
            wifiOnReceipt: storeRow.wifi_on_receipt ?? prev.wifiOnReceipt,
            bankCode: storeRow.bank_code ?? prev.bankCode,
            bankAccount: storeRow.bank_account ?? prev.bankAccount,
            bankAccountName: storeRow.bank_account_name ?? prev.bankAccountName,
            vietqrEnabled: storeRow.vietqr_enabled ?? prev.vietqrEnabled,
          };
          setKvCache('store_settings', next).catch(() => {});
          return next;
        });
      }

      if (tblRows) {
        const mappedTables: PosTable[] = tblRows.map((r) => ({
          id: r.id,
          name: r.name,
          capacity: r.capacity,
          status: r.status,
          activeOrderId: r.active_order_id,
          customerCount: r.customer_count,
          seatedAt: r.seated_at,
          isDemo: r.is_demo,
          branchId: r.branch_id,
        }));
        const mappedOrders: Record<string, PosOrder> = {};
        for (const o of ordRows ?? []) {
          mappedOrders[o.id] = {
            id: o.id,
            tableId: o.table_id,
            tableName: o.table_name,
            status: o.status,
            cashier: o.cashier,
            customerCount: o.customer_count,
            items: o.items ?? [],
            discountPercent: o.discount_percent,
            surcharge: o.surcharge,
            subtotal: o.subtotal,
            total: o.total,
            paidAmount: o.paid_amount,
            remainingAmount: o.remaining_amount,
            splitPayments: o.split_payments ?? [],
            paymentMethod: o.payment_method,
            paymentStatus: o.payment_status,
            businessDate: o.business_date,
            createdAt: o.created_at,
            finishedAt: o.finished_at,
            version: o.version,
          };
        }

        const mappedHistory: PosOrder[] = (histRows ?? []).map((o) => ({
          id: o.id,
          tableId: o.table_id,
          tableName: o.table_name,
          status: o.status,
          cashier: o.cashier,
          customerCount: o.customer_count,
          items: o.items ?? [],
          discountPercent: o.discount_percent,
          surcharge: o.surcharge,
          subtotal: o.subtotal,
          total: o.total,
          paidAmount: o.paid_amount,
          remainingAmount: o.remaining_amount,
          splitPayments: o.split_payments ?? [],
          paymentMethod: o.payment_method,
          paymentStatus: o.payment_status,
          businessDate: o.business_date,
          paidAt: o.paid_at,
          paymentBusinessDate: o.payment_business_date,
          createdAt: o.created_at,
          finishedAt: o.finished_at,
          version: o.version,
        }));

        const reconciled = reconcileTablesAndOrders(
          mappedTables,
          mappedOrders,
          mappedHistory.length > 0 ? mappedHistory : orderHistory
        );
        // Preserve in-memory billing locks across cloud refreshes
        setTables((prevTables) => {
          const lockMap = new Map(prevTables.map((t) => [t.id, t.billingLock ?? null]));
          const withLocks = reconciled.reconciledTables.map((t) => ({
            ...t,
            billingLock: lockMap.get(t.id) ?? null,
          }));
          saveTablesSnapshot(withLocks).catch(() => {});
          return withLocks;
        });
        setOrders(reconciled.reconciledOrders);
        setOrderHistory(reconciled.reconciledHistory);
        saveOrdersSnapshot(reconciled.reconciledOrders).catch(() => {});
        setLastSyncAt(new Date().toISOString());
      }
    } catch {
      // Keep local SQLite snapshot if cloud fetch fails
    }
  }, [isAuthenticated, orderHistory]);

  const replayOutboxQueue = useCallback(async () => {
    if (!supabase || !isOnline) return;
    const pending = await getPendingOutbox();
    for (const item of pending) {
      if (!item.id) continue;
      try {
        await updateOutboxStatus(item.id, 'syncing');
        if (item.actionType === 'SAVE_ORDER') {
          const ord = item.payload as PosOrder;
          await cloudUpsertOrder(ord);
          const matchingTable = tables.find((t) => t.id === ord.tableId);
          if (matchingTable) {
            await cloudUpsertTable({
              ...matchingTable,
              status: 'occupied',
              activeOrderId: ord.id,
            });
          }
        } else if (item.actionType === 'CHECKOUT') {
          const { order, payment } = item.payload as {
            order: PosOrder;
            payment: PosPayment;
          };
          await cloudUpsertOrder(order);
          await cloudUpsertPayment(payment);
          const matchingTable = tables.find((t) => t.id === order.tableId);
          if (matchingTable && matchingTable.activeOrderId === order.id) {
            await cloudUpsertTable({
              ...matchingTable,
              status: 'empty',
              activeOrderId: null,
              seatedAt: null,
              customerCount: 0,
            });
          }
        }
        await updateOutboxStatus(item.id, 'completed');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Sync failed';
        await updateOutboxStatus(item.id, 'pending', msg);
        break;
      }
    }
    await refreshOutboxCount();
  }, [isOnline, refreshOutboxCount, tables]);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      const online = Boolean(state.isConnected && state.isInternetReachable !== false);
      setIsOnline(online);
      if (online) {
        replayOutboxQueue();
      }
    });
    return () => unsubscribe();
  }, [replayOutboxQueue]);

  useEffect(() => {
    if (!supabase || !isAuthenticated || !currentUser) return;

    const presence = supabase.channel('pos_presence', {
      config: { presence: { key: currentUser.id } },
    });
    presence
      .on('presence', { event: 'sync' }, () => {
        const state = presence.presenceState();
        setOnlineUserIds(Object.keys(state));
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await presence.track({
            user_id: currentUser.id,
            name: currentUser.name,
            role: currentRole,
            online_at: new Date().toISOString(),
          });
        }
      });
    presenceChannelRef.current = presence;

    const syncChannel = supabase
      .channel('pos_realtime_sync_channel')
      .on('broadcast', { event: 'billing_lock' }, ({ payload }) => {
        if (!payload || payload.senderInstance === clientInstanceIdRef.current) return;
        const { tableId, billingLock } = payload as {
          tableId: string;
          billingLock: BillingLock | null;
        };
        setTables((prev) =>
          prev.map((t) => (t.id === tableId ? { ...t, billingLock } : t))
        );
      })
      .on('broadcast', { event: 'order_sync' }, ({ payload }) => {
        if (!payload || payload.senderInstance === clientInstanceIdRef.current) return;
        syncFromCloud();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tables' }, () => {
        syncFromCloud();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => {
        syncFromCloud();
      })
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'profiles',
          filter: `id=eq.${currentUser.id}`,
        },
        (payload) => {
          const nextStatus = (payload.new as { status?: string })?.status;
          if (nextStatus && nextStatus !== 'active') {
            setIsAccountSuspended(true);
            setIsAuthenticated(false);
          }
        }
      )
      .subscribe();
    syncChannelRef.current = syncChannel;

    syncFromCloud();

    const appStateSub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState === 'background' || nextState === 'inactive') {
        lastBackgroundAtRef.current = Date.now();
      } else if (nextState === 'active') {
        const elapsed = lastBackgroundAtRef.current
          ? Date.now() - lastBackgroundAtRef.current
          : 0;
        if (elapsed >= 15000) {
          syncFromCloud();
          replayOutboxQueue();
        }
      }
    });

    return () => {
      appStateSub.remove();
      presence.unsubscribe();
      syncChannel.unsubscribe();
    };
  }, [currentRole, currentUser, isAuthenticated, replayOutboxQueue, syncFromCloud]);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) {
      return {
        error:
          'Chưa cấu hình EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY.',
      };
    }
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.user) {
      return { error: error?.message ?? 'Đăng nhập thất bại' };
    }
    const { profile, role } = await fetchUserProfileAndRole(data.user.id);
    if (profile && profile.status !== 'active') {
      await supabase.auth.signOut();
      setIsAccountSuspended(true);
      return { error: 'Tài khoản đã bị tạm ngưng.' };
    }
    const staff: StaffProfile = profile ?? {
      id: data.user.id,
      email: data.user.email ?? email,
      name: data.user.email ?? email,
      role,
      status: 'active',
    };
    setCurrentUser(staff);
    setCurrentRole(role);
    setIsAccountSuspended(false);
    setIsAuthenticated(true);
    await savePersistentSession({
      userId: staff.id,
      email: staff.email,
      role,
      profile: staff,
    });
    return {};
  }, []);

  const signOut = useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut().catch(() => {});
    }
    await clearPersistentSession();
    setCurrentUser(null);
    setCurrentRole('staff');
    setIsAuthenticated(false);
  }, []);

  const updateStoreSettings = useCallback(
    async (patch: Partial<StoreSettings>) => {
      let nextMerged: StoreSettings | null = null;
      setStoreSettings((prev) => {
        const next = { ...prev, ...patch };
        nextMerged = next;
        setKvCache('store_settings', next).catch(() => {});
        return next;
      });
      if (nextMerged && isOnline && supabase) {
        await cloudUpsertStoreSettings(nextMerged).catch(() => {});
      }
    },
    [isOnline]
  );

  const getProductToppings = useCallback(
    (productId: string): EffectiveTopping[] => {
      const links = productToppings.filter((pt) => pt.productId === productId);
      const linkMap = new Map(links.map((l) => [l.toppingId, l]));
      return toppings
        .filter((tp) => tp.inStock !== false && (tp.isGlobal || linkMap.has(tp.id)))
        .map((tp) => {
          const link = linkMap.get(tp.id);
          const effectivePrice =
            link?.priceOverride !== null && link?.priceOverride !== undefined
              ? link.priceOverride
              : tp.price;
          return { ...tp, effectivePrice };
        });
    },
    [productToppings, toppings]
  );

  const isTableBillingLocked = useCallback((table: PosTable | null | undefined) => {
    return isBillingLockActive(table);
  }, []);

  const acquireBillingLock = useCallback(
    (tableId: string): boolean => {
      const table = tables.find((t) => t.id === tableId);
      if (!table || !currentUser) return false;
      if (
        isBillingLockActive(table) &&
        table.billingLock?.lockedById !== currentUser.id
      ) {
        return false;
      }
      const lockObj: BillingLock = {
        lockedById: currentUser.id,
        staffName: currentUser.name,
        lockedAt: Date.now(),
      };
      setTables((prev) =>
        prev.map((t) => (t.id === tableId ? { ...t, billingLock: lockObj } : t))
      );
      broadcastEvent('billing_lock', { tableId, billingLock: lockObj });
      return true;
    },
    [broadcastEvent, currentUser, tables]
  );

  const releaseBillingLock = useCallback(
    (tableId: string, force: boolean = false): boolean => {
      const table = tables.find((t) => t.id === tableId);
      if (!table) return false;
      if (
        !force &&
        isBillingLockActive(table) &&
        table.billingLock?.lockedById !== currentUser?.id
      ) {
        return false;
      }
      setTables((prev) =>
        prev.map((t) => (t.id === tableId ? { ...t, billingLock: null } : t))
      );
      broadcastEvent('billing_lock', { tableId, billingLock: null });
      return true;
    },
    [broadcastEvent, currentUser?.id, tables]
  );

  const saveOrderForTable = useCallback(
    async (
      tableId: string,
      items: OrderItem[],
      expectedVersion: number | null = null
    ): Promise<SaveOrderResult> => {
      const table = tables.find((t) => t.id === tableId);
      if (!table) return { success: false, error: 'Không tìm thấy bàn.' };
      if (!items.length) return { success: false, error: 'Giỏ hàng trống.' };
      if (
        isBillingLockActive(table) &&
        table.billingLock?.lockedById !== currentUser?.id
      ) {
        return {
          success: false,
          error: `Bàn đang được tính tiền bởi ${table.billingLock?.staffName ?? 'nhân viên khác'}.`,
        };
      }

      const existingOrder = table.activeOrderId ? orders[table.activeOrderId] : undefined;
      if (
        existingOrder &&
        expectedVersion !== null &&
        (existingOrder.version ?? 1) > expectedVersion
      ) {
        return { success: false, conflict: true, currentOrder: existingOrder };
      }

      const consolidated = consolidateOrderItems(items);
      const now = new Date().toISOString();
      const orderId = existingOrder?.id ?? `ORD-${Date.now().toString().slice(-6)}`;
      const prevTotalQty = existingOrder
        ? existingOrder.items.reduce((s, it) => s + (it.quantity || 0), 0)
        : 0;
      const newTotalQty = consolidated.reduce((s, it) => s + (it.quantity || 0), 0);
      const shouldRequeueBarista =
        Boolean(existingOrder) &&
        newTotalQty > prevTotalQty &&
        (existingOrder?.baristaStatus === 'completed' ||
          baristaHistory.some((h) => h.id === orderId));

      if (shouldRequeueBarista) {
        setBaristaHistory((prev) => {
          const next = prev.filter((h) => h.id !== orderId);
          setKvCache('barista_history', next).catch(() => {});
          return next;
        });
      }

      const baseOrder: PosOrder = existingOrder
        ? {
            ...existingOrder,
            items: consolidated,
            baristaStatus: shouldRequeueBarista ? 'pending' : existingOrder.baristaStatus,
            baristaCompletedAt: shouldRequeueBarista ? null : existingOrder.baristaCompletedAt,
            version: (existingOrder.version ?? 1) + 1,
          }
        : {
            id: orderId,
            tableId: table.id,
            tableName: table.name,
            status: 'serving',
            baristaStatus: 'pending',
            cashier: currentUser?.name ?? 'Nhân viên',
            customerCount: table.customerCount || 1,
            items: consolidated,
            discountPercent: 0,
            surcharge: 0,
            subtotal: 0,
            total: 0,
            paidAmount: 0,
            remainingAmount: 0,
            splitPayments: [],
            paymentStatus: 'unpaid',
            businessDate: getVietnamTodayString(),
            createdAt: now,
            version: 1,
          };

      const updatedOrder = recalculateOrder(baseOrder);
      const updatedTable: PosTable = {
        ...table,
        status: 'occupied',
        activeOrderId: updatedOrder.id,
        seatedAt: table.seatedAt ?? now,
        customerCount: table.customerCount || 1,
        updatedAt: now,
      };

      const nextOrders = { ...orders, [updatedOrder.id]: updatedOrder };
      const nextTables = tables.map((t) => (t.id === tableId ? updatedTable : t));
      setOrders(nextOrders);
      setTables(nextTables);
      await Promise.all([
        saveOrdersSnapshot(nextOrders),
        saveTablesSnapshot(nextTables),
      ]);

      broadcastEvent('order_sync', { order: updatedOrder, table: updatedTable });

      if (isOnline && supabase) {
        try {
          await cloudUpsertOrder(updatedOrder);
          await cloudUpsertTable(updatedTable);
        } catch {
          await enqueueOutbox({
            actionType: 'SAVE_ORDER',
            orderId: updatedOrder.id,
            payload: updatedOrder,
          });
          await refreshOutboxCount();
        }
      } else {
        await enqueueOutbox({
          actionType: 'SAVE_ORDER',
          orderId: updatedOrder.id,
          payload: updatedOrder,
        });
        await refreshOutboxCount();
      }

      return { success: true, order: updatedOrder };
    },
    [broadcastEvent, currentUser, isOnline, orders, refreshOutboxCount, tables]
  );

  const markOrderItemsPrinted = useCallback(
    async (orderId: string) => {
      const ord = orders[orderId];
      if (!ord) return;
      const updated: PosOrder = {
        ...ord,
        items: ord.items.map((it) => ({ ...it, printedQuantity: it.quantity })),
      };
      const nextOrders = { ...orders, [orderId]: updated };
      setOrders(nextOrders);
      await saveOrdersSnapshot(nextOrders);
      if (isOnline && supabase) {
        await cloudUpsertOrder(updated).catch(() => {});
      }
    },
    [isOnline, orders]
  );

  const updateBillAdjustments = useCallback(
    async (
      tableId: string,
      adjustments: { discountPercent?: number; surcharge?: number }
    ) => {
      const table = tables.find((t) => t.id === tableId);
      const ord = table?.activeOrderId ? orders[table.activeOrderId] : undefined;
      if (!ord) return;
      const updated = recalculateOrder({
        ...ord,
        discountPercent: adjustments.discountPercent ?? ord.discountPercent ?? 0,
        surcharge: adjustments.surcharge ?? ord.surcharge ?? 0,
      });
      const nextOrders = { ...orders, [updated.id]: updated };
      setOrders(nextOrders);
      await saveOrdersSnapshot(nextOrders);
      if (isOnline && supabase) {
        await cloudUpsertOrder(updated).catch(() => {});
      }
    },
    [isOnline, orders, tables]
  );

  const finalizeOrder = useCallback(
    async (tableId: string, completedOrder: PosOrder) => {
      const table = tables.find((t) => t.id === tableId);
      if (!table) return { success: false, error: 'Không tìm thấy bàn.' };

      const finishedAt = new Date().toISOString();
      const finalOrder: PosOrder = {
        ...completedOrder,
        status: 'completed',
        paymentStatus: 'paid',
        paidAmount: completedOrder.total,
        remainingAmount: 0,
        finishedAt,
      };

      const payAmount = Math.round(finalOrder.total);
      const payRecord: PosPayment = {
        id: `PAY_${finalOrder.id}_${Date.now()}`,
        orderId: finalOrder.id,
        amount: payAmount,
        paymentMethod: finalOrder.paymentMethod ?? 'cash',
        paymentStatus: 'paid',
        paidAt: finishedAt,
        businessDate: getVietnamTodayString(),
        cashierId: currentUser?.id,
        idempotencyKey: `PAY_${finalOrder.id}_${payAmount}`,
      };

      const resetTable: PosTable = {
        ...table,
        status: 'empty',
        activeOrderId: null,
        seatedAt: null,
        customerCount: 0,
        billingLock: null,
        updatedAt: finishedAt,
      };

      const nextOrders = { ...orders };
      delete nextOrders[finalOrder.id];
      const nextTables = tables.map((t) => (t.id === tableId ? resetTable : t));
      const nextHistory = [finalOrder, ...orderHistory.filter((h) => h.id !== finalOrder.id)];

      setOrders(nextOrders);
      setTables(nextTables);
      setOrderHistory(nextHistory);
      await Promise.all([
        saveOrdersSnapshot(nextOrders),
        saveTablesSnapshot(nextTables),
        setKvCache('order_history', nextHistory),
      ]);

      broadcastEvent('order_sync', {
        order: finalOrder,
        table: resetTable,
        payment: payRecord,
      });

      if (isOnline && supabase) {
        try {
          await cloudUpsertOrder(finalOrder);
          await cloudUpsertTable(resetTable);
          await cloudUpsertPayment(payRecord);
        } catch {
          await enqueueOutbox({
            actionType: 'CHECKOUT',
            orderId: finalOrder.id,
            payload: { order: finalOrder, payment: payRecord },
            idempotencyKey: payRecord.idempotencyKey,
          });
          await refreshOutboxCount();
        }
      } else {
        await enqueueOutbox({
          actionType: 'CHECKOUT',
          orderId: finalOrder.id,
          payload: { order: finalOrder, payment: payRecord },
          idempotencyKey: payRecord.idempotencyKey,
        });
        await refreshOutboxCount();
      }

      return { success: true, order: finalOrder };
    },
    [broadcastEvent, currentUser?.id, isOnline, orderHistory, orders, refreshOutboxCount, tables]
  );

  const processPartialPayment = useCallback(
    async (
      tableId: string,
      payment: { method: PaymentMethod; amount: number; note?: string; isFinal?: boolean }
    ) => {
      const table = tables.find((t) => t.id === tableId);
      const ord = table?.activeOrderId ? orders[table.activeOrderId] : undefined;
      if (!ord) return { success: false, error: 'Không tìm thấy đơn hàng.' };

      const currentRemaining = ord.remainingAmount ?? ord.total;
      const payAmount = Math.min(currentRemaining, Math.max(0, Math.round(payment.amount)));
      if (payAmount <= 0) return { success: false, error: 'Số tiền thanh toán phải lớn hơn 0.' };

      const nextSplit = [
        ...(ord.splitPayments ?? []),
        {
          method: payment.method,
          amount: payAmount,
          note: payment.note,
          timestamp: new Date().toISOString(),
          paymentId: `SP_${Date.now()}`,
        },
      ];
      const nextPaid = (ord.paidAmount ?? 0) + payAmount;
      const nextRemaining = Math.max(0, ord.total - nextPaid);
      const methodsUsed = new Set(nextSplit.map((s) => s.method));
      const resolvedMethod: PaymentMethod =
        methodsUsed.size > 1 ? 'split' : payment.method;

      const updatedOrder: PosOrder = {
        ...ord,
        paidAmount: nextPaid,
        remainingAmount: nextRemaining,
        splitPayments: nextSplit,
        paymentMethod: resolvedMethod,
        paymentStatus: nextRemaining <= 0 ? 'paid' : 'partial',
      };

      if (nextRemaining <= 0 || payment.isFinal) {
        const res = await finalizeOrder(tableId, updatedOrder);
        return { success: res.success, finalized: res.success, error: res.error };
      }

      const nextOrders = { ...orders, [updatedOrder.id]: updatedOrder };
      setOrders(nextOrders);
      await saveOrdersSnapshot(nextOrders);
      if (isOnline && supabase) {
        await cloudUpsertOrder(updatedOrder).catch(() => {});
      }
      broadcastEvent('order_sync', { order: updatedOrder, table });
      return { success: true, finalized: false };
    },
    [broadcastEvent, finalizeOrder, isOnline, orders, tables]
  );

  const fullCheckout = useCallback(
    async (tableId: string, paymentMethod: PaymentMethod = 'cash') => {
      const table = tables.find((t) => t.id === tableId);
      const ord = table?.activeOrderId ? orders[table.activeOrderId] : undefined;
      if (!ord) return { success: false, error: 'Không tìm thấy đơn hàng.' };

      const remaining = ord.remainingAmount && ord.remainingAmount > 0 ? ord.remainingAmount : ord.total;
      const nextSplit = [
        ...(ord.splitPayments ?? []),
        {
          method: paymentMethod,
          amount: remaining,
          timestamp: new Date().toISOString(),
        },
      ];
      const methodsUsed = new Set(nextSplit.map((s) => s.method));
      const completedOrder: PosOrder = {
        ...ord,
        paidAmount: ord.total,
        remainingAmount: 0,
        splitPayments: nextSplit,
        paymentMethod: methodsUsed.size > 1 ? 'split' : paymentMethod,
      };
      return finalizeOrder(tableId, completedOrder);
    },
    [finalizeOrder, orders, tables]
  );

  const transferTable = useCallback(
    async (fromTableId: string, toTableId: string) => {
      const fromTable = tables.find((t) => t.id === fromTableId);
      const toTable = tables.find((t) => t.id === toTableId);
      if (!fromTable?.activeOrderId || !toTable) {
        return { success: false, error: 'Bàn nguồn hoặc bàn đích không hợp lệ.' };
      }
      if (toTable.status !== 'empty' || toTable.activeOrderId) {
        return { success: false, error: 'Bàn đích đang có khách.' };
      }
      const order = orders[fromTable.activeOrderId];
      if (!order) return { success: false, error: 'Không tìm thấy đơn hàng.' };

      const movedOrder: PosOrder = {
        ...order,
        tableId: toTable.id,
        tableName: toTable.name,
      };
      const emptyFrom: PosTable = {
        ...fromTable,
        status: 'empty',
        activeOrderId: null,
        seatedAt: null,
        customerCount: 0,
        billingLock: null,
      };
      const occupiedTo: PosTable = {
        ...toTable,
        status: 'occupied',
        activeOrderId: movedOrder.id,
        seatedAt: fromTable.seatedAt ?? new Date().toISOString(),
        customerCount: fromTable.customerCount || 1,
      };

      const nextOrders = { ...orders, [movedOrder.id]: movedOrder };
      const nextTables = tables.map((t) =>
        t.id === fromTableId ? emptyFrom : t.id === toTableId ? occupiedTo : t
      );
      setOrders(nextOrders);
      setTables(nextTables);
      await Promise.all([saveOrdersSnapshot(nextOrders), saveTablesSnapshot(nextTables)]);

      if (isOnline && supabase) {
        await Promise.all([
          cloudUpsertOrder(movedOrder),
          cloudUpsertTable(emptyFrom),
          cloudUpsertTable(occupiedTo),
        ]).catch(() => {});
      }
      broadcastEvent('order_sync', { order: movedOrder, table: occupiedTo, sourceTable: emptyFrom });
      return { success: true };
    },
    [broadcastEvent, isOnline, orders, tables]
  );

  const mergeTables = useCallback(
    async (sourceTableId: string, targetTableId: string) => {
      if (sourceTableId === targetTableId) {
        return { success: false, error: 'Không thể gộp cùng một bàn.' };
      }
      const sourceTable = tables.find((t) => t.id === sourceTableId);
      const targetTable = tables.find((t) => t.id === targetTableId);
      if (!sourceTable?.activeOrderId || !targetTable) {
        return { success: false, error: 'Bàn nguồn không có đơn đang phục vụ.' };
      }
      if (!targetTable.activeOrderId) {
        return transferTable(sourceTableId, targetTableId);
      }

      const sourceOrder = orders[sourceTable.activeOrderId];
      const targetOrder = orders[targetTable.activeOrderId];
      if (!sourceOrder || !targetOrder) {
        return { success: false, error: 'Không tìm thấy đơn hàng để gộp.' };
      }
      if ((sourceOrder.paidAmount ?? 0) > 0 || (targetOrder.paidAmount ?? 0) > 0) {
        return { success: false, error: 'Không thể gộp bàn đã có thanh toán một phần.' };
      }

      const taggedSourceItems = sourceOrder.items.map((it) => ({
        ...it,
        originalTable: it.originalTable ?? sourceTable.name,
      }));
      const mergedItems = consolidateOrderItems([...targetOrder.items, ...taggedSourceItems]);
      const mergedOrder = recalculateOrder({
        ...targetOrder,
        items: mergedItems,
        surcharge: (targetOrder.surcharge ?? 0) + (sourceOrder.surcharge ?? 0),
        customerCount: (targetOrder.customerCount ?? 1) + (sourceOrder.customerCount ?? 1),
        version: (targetOrder.version ?? 1) + 1,
      });

      const emptySource: PosTable = {
        ...sourceTable,
        status: 'empty',
        activeOrderId: null,
        seatedAt: null,
        customerCount: 0,
        billingLock: null,
      };
      const updatedTarget: PosTable = {
        ...targetTable,
        status: 'occupied',
        activeOrderId: mergedOrder.id,
        customerCount: mergedOrder.customerCount,
      };

      const nextOrders = { ...orders, [mergedOrder.id]: mergedOrder };
      delete nextOrders[sourceOrder.id];
      const nextTables = tables.map((t) =>
        t.id === sourceTableId ? emptySource : t.id === targetTableId ? updatedTarget : t
      );
      setOrders(nextOrders);
      setTables(nextTables);
      await Promise.all([saveOrdersSnapshot(nextOrders), saveTablesSnapshot(nextTables)]);

      if (isOnline && supabase) {
        await Promise.all([
          cloudDeleteOrder(sourceOrder.id),
          cloudUpsertOrder(mergedOrder),
          cloudUpsertTable(emptySource),
          cloudUpsertTable(updatedTarget),
        ]).catch(() => {});
      }
      broadcastEvent('order_sync', {
        order: mergedOrder,
        deletedOrderId: sourceOrder.id,
        table: updatedTarget,
        sourceTable: emptySource,
      });
      return { success: true };
    },
    [broadcastEvent, isOnline, orders, tables, transferTable]
  );

  const deleteActiveOrderForTable = useCallback(
    async (tableId: string) => {
      const table = tables.find((t) => t.id === tableId);
      if (!table?.activeOrderId) return { success: false, error: 'Bàn không có đơn.' };
      if (
        isBillingLockActive(table) &&
        table.billingLock?.lockedById !== currentUser?.id
      ) {
        return { success: false, error: 'Bàn đang bị khóa tính tiền bởi nhân viên khác.' };
      }

      const deletedOrderId = table.activeOrderId;
      const resetTable: PosTable = {
        ...table,
        status: 'empty',
        activeOrderId: null,
        seatedAt: null,
        customerCount: 0,
        billingLock: null,
      };
      const nextOrders = { ...orders };
      delete nextOrders[deletedOrderId];
      const nextTables = tables.map((t) => (t.id === tableId ? resetTable : t));

      setOrders(nextOrders);
      setTables(nextTables);
      await Promise.all([saveOrdersSnapshot(nextOrders), saveTablesSnapshot(nextTables)]);

      if (isOnline && supabase) {
        await Promise.all([
          cloudDeleteOrder(deletedOrderId),
          cloudUpsertTable(resetTable),
        ]).catch(() => {});
      }
      broadcastEvent('order_sync', { deletedOrderId, table: resetTable });
      return { success: true };
    },
    [broadcastEvent, currentUser?.id, isOnline, orders, tables]
  );

  const addTable = useCallback(
    async (rawName: string) => {
      const clean = rawName.trim();
      if (!clean) return { success: false, error: 'Vui lòng nhập tên bàn.' };
      const formattedName = /^bàn/i.test(clean)
        ? clean
        : `Bàn ${clean.replace(/^B/i, '')}`;
      const dup = tables.some(
        (t) => t.name.toLowerCase() === formattedName.toLowerCase()
      );
      if (dup) return { success: false, error: `${formattedName} đã tồn tại.` };

      const newTable: PosTable = {
        id: `tbl-${Date.now()}`,
        name: formattedName,
        capacity: 4,
        status: 'empty',
        activeOrderId: null,
        customerCount: 0,
        updatedAt: new Date().toISOString(),
      };
      const nextTables = [...tables, newTable];
      setTables(nextTables);
      await saveTablesSnapshot(nextTables);
      if (isOnline && supabase) {
        await cloudUpsertTable(newTable).catch(() => {});
      }
      return { success: true };
    },
    [isOnline, tables]
  );

  const updateTable = useCallback(
    async (id: string, patch: Partial<Pick<PosTable, 'name' | 'capacity'>>) => {
      const existing = tables.find((t) => t.id === id);
      if (!existing) return { success: false, error: 'Không tìm thấy bàn.' };
      const updated: PosTable = { ...existing, ...patch, updatedAt: new Date().toISOString() };
      const nextTables = tables.map((t) => (t.id === id ? updated : t));
      setTables(nextTables);
      await saveTablesSnapshot(nextTables);
      if (isOnline && supabase) {
        await cloudUpsertTable(updated).catch(() => {});
      }
      return { success: true };
    },
    [isOnline, tables]
  );

  const deleteTable = useCallback(
    async (id: string) => {
      const existing = tables.find((t) => t.id === id);
      if (!existing) return { success: false, error: 'Không tìm thấy bàn.' };
      if (existing.status === 'occupied' || existing.activeOrderId) {
        return { success: false, error: 'Chỉ có thể xóa bàn đang trống.' };
      }
      const nextTables = tables.filter((t) => t.id !== id);
      setTables(nextTables);
      await saveTablesSnapshot(nextTables);
      if (isOnline && supabase) {
        await cloudDeleteTable(id).catch(() => {});
      }
      return { success: true };
    },
    [isOnline, tables]
  );

  // Phase 3: Barista KDS
  const baristaPendingOrders = useMemo(
    () => deriveBaristaPendingOrders(orders, baristaHistory),
    [baristaHistory, orders]
  );

  const toggleBaristaItemDone = useCallback((orderId: string, itemIndex: number) => {
    const key = String(itemIndex);
    setBaristaItemDone((prev) => {
      const current = prev[orderId] ?? [];
      const exists = current.includes(key);
      const nextList = exists ? current.filter((k) => k !== key) : [...current, key];
      const next = { ...prev, [orderId]: nextList };
      setKvCache('barista_item_done', next).catch(() => {});
      return next;
    });
  }, []);

  const completeBaristaOrder = useCallback(
    async (orderId: string) => {
      const ord = orders[orderId];
      if (!ord) return;
      const finishedAt = new Date().toISOString();
      const updatedOrder: PosOrder = {
        ...ord,
        baristaStatus: 'completed',
        baristaCompletedAt: finishedAt,
      };
      const nextOrders = { ...orders, [orderId]: updatedOrder };
      setOrders(nextOrders);
      await saveOrdersSnapshot(nextOrders);

      setBaristaHistory((prev) => {
        const next = [
          { ...updatedOrder, finishedAt },
          ...prev.filter((h) => h.id !== orderId),
        ].slice(0, 100);
        setKvCache('barista_history', next).catch(() => {});
        return next;
      });
      if (isOnline && supabase) {
        await cloudUpsertOrder(updatedOrder).catch(() => {});
      }
    },
    [isOnline, orders]
  );

  const undoBaristaOrder = useCallback(
    async (orderId: string) => {
      setBaristaHistory((prev) => {
        const next = prev.filter((h) => h.id !== orderId);
        setKvCache('barista_history', next).catch(() => {});
        return next;
      });
      const ord = orders[orderId];
      if (ord) {
        const updatedOrder: PosOrder = {
          ...ord,
          baristaStatus: 'pending',
          baristaCompletedAt: null,
        };
        const nextOrders = { ...orders, [orderId]: updatedOrder };
        setOrders(nextOrders);
        await saveOrdersSnapshot(nextOrders);
        if (isOnline && supabase) {
          await cloudUpsertOrder(updatedOrder).catch(() => {});
        }
      }
    },
    [isOnline, orders]
  );

  // Phase 3: Menu & Toppings CRUD
  const addCategory = useCallback(
    async (data: { name: string; icon?: string }) => {
      const name = data.name.trim();
      if (!name) return { success: false, error: 'Tên danh mục không được để trống.' };
      const cat: PosCategory = {
        id: `cat-${Date.now()}`,
        name,
        icon: data.icon ?? 'CupSoda',
        sortOrder: categories.length,
      };
      const next = [...categories, cat];
      setCategories(next);
      await setKvCache('categories', next);
      if (isOnline && supabase) await cloudUpsertCategory(cat).catch(() => {});
      return { success: true };
    },
    [categories, isOnline]
  );

  const updateCategory = useCallback(
    async (id: string, data: { name: string; icon?: string }) => {
      const name = data.name.trim();
      if (!name) return { success: false, error: 'Tên danh mục không được để trống.' };
      const existing = categories.find((c) => c.id === id);
      if (!existing) return { success: false, error: 'Không tìm thấy danh mục.' };
      const updated: PosCategory = { ...existing, name, icon: data.icon ?? existing.icon };
      const next = categories.map((c) => (c.id === id ? updated : c));
      setCategories(next);
      await setKvCache('categories', next);
      if (isOnline && supabase) await cloudUpsertCategory(updated).catch(() => {});
      return { success: true };
    },
    [categories, isOnline]
  );

  const deleteCategory = useCallback(
    async (id: string) => {
      const remaining = categories.filter((c) => c.id !== id);
      const fallbackCatId = remaining[0]?.id ?? 'cat-coffee';
      setCategories(remaining);
      await setKvCache('categories', remaining);
      const nextMenu = menu.map((m) =>
        m.categoryId === id ? { ...m, categoryId: fallbackCatId } : m
      );
      setMenu(nextMenu);
      await setKvCache('menu', nextMenu);
      if (isOnline && supabase) await cloudDeleteCategory(id).catch(() => {});
      return { success: true };
    },
    [categories, isOnline, menu]
  );

  const addMenuItem = useCallback(
    async (
      data: Omit<MenuItem, 'id'> & {
        toppingLinks?: Array<{ toppingId: string; priceOverride?: number | null }>;
      }
    ) => {
      const name = data.name.trim();
      if (!name) return { success: false, error: 'Tên món không được để trống.' };
      const { toppingLinks, ...rest } = data;
      const newItem: MenuItem = {
        ...rest,
        id: `prod-${Date.now()}`,
        name,
        code: (rest.code || `M${Date.now().toString().slice(-4)}`).trim().toUpperCase(),
        basePrice: Math.max(0, Number(rest.basePrice) || 0),
        inStock: rest.inStock !== false,
      };
      const nextMenu = [newItem, ...menu];
      setMenu(nextMenu);
      await setKvCache('menu', nextMenu);

      if (toppingLinks) {
        const newLinks: ProductToppingLink[] = toppingLinks.map((l) => ({
          productId: newItem.id,
          toppingId: l.toppingId,
          priceOverride: l.priceOverride ?? null,
        }));
        const nextPt = [...productToppings, ...newLinks];
        setProductToppings(nextPt);
        await setKvCache('product_toppings', nextPt);
        if (isOnline && supabase) {
          await cloudUpsertMenuItem(newItem).catch(() => {});
          await cloudSyncProductToppingsForProduct(newItem.id, newLinks).catch(() => {});
        }
      } else if (isOnline && supabase) {
        await cloudUpsertMenuItem(newItem).catch(() => {});
      }
      return { success: true };
    },
    [isOnline, menu, productToppings]
  );

  const updateMenuItem = useCallback(
    async (
      id: string,
      updates: Partial<MenuItem> & {
        toppingLinks?: Array<{ toppingId: string; priceOverride?: number | null }>;
      }
    ) => {
      const existing = menu.find((m) => m.id === id);
      if (!existing) return { success: false, error: 'Không tìm thấy món.' };
      const { toppingLinks, ...rest } = updates;
      const updated: MenuItem = {
        ...existing,
        ...rest,
        name: (rest.name ?? existing.name).trim(),
        code: (rest.code ?? existing.code ?? '').trim().toUpperCase(),
        basePrice:
          rest.basePrice !== undefined
            ? Math.max(0, Number(rest.basePrice) || 0)
            : existing.basePrice,
      };
      const nextMenu = menu.map((m) => (m.id === id ? updated : m));
      setMenu(nextMenu);
      await setKvCache('menu', nextMenu);

      if (toppingLinks) {
        const newLinks: ProductToppingLink[] = toppingLinks.map((l) => ({
          productId: id,
          toppingId: l.toppingId,
          priceOverride: l.priceOverride ?? null,
        }));
        const nextPt = [
          ...productToppings.filter((pt) => pt.productId !== id),
          ...newLinks,
        ];
        setProductToppings(nextPt);
        await setKvCache('product_toppings', nextPt);
        if (isOnline && supabase) {
          await cloudUpsertMenuItem(updated).catch(() => {});
          await cloudSyncProductToppingsForProduct(id, newLinks).catch(() => {});
        }
      } else if (isOnline && supabase) {
        await cloudUpsertMenuItem(updated).catch(() => {});
      }
      return { success: true };
    },
    [isOnline, menu, productToppings]
  );

  const deleteMenuItem = useCallback(
    async (id: string) => {
      const nextMenu = menu.filter((m) => m.id !== id);
      const nextPt = productToppings.filter((pt) => pt.productId !== id);
      setMenu(nextMenu);
      setProductToppings(nextPt);
      await Promise.all([
        setKvCache('menu', nextMenu),
        setKvCache('product_toppings', nextPt),
      ]);
      if (isOnline && supabase) await cloudDeleteMenuItem(id).catch(() => {});
      return { success: true };
    },
    [isOnline, menu, productToppings]
  );

  const toggleProductStock = useCallback(
    async (id: string) => {
      const existing = menu.find((m) => m.id === id);
      if (!existing) return;
      const updated: MenuItem = { ...existing, inStock: existing.inStock === false };
      const nextMenu = menu.map((m) => (m.id === id ? updated : m));
      setMenu(nextMenu);
      await setKvCache('menu', nextMenu);
      if (isOnline && supabase) await cloudUpsertMenuItem(updated).catch(() => {});
    },
    [isOnline, menu]
  );

  const addToppingItem = useCallback(
    async (
      data: Omit<PosTopping, 'id'> & {
        linkedProducts?: Array<{ productId: string; priceOverride?: number | null }>;
      }
    ) => {
      const name = data.name.trim();
      if (!name) return { success: false, error: 'Tên topping không được để trống.' };
      const { linkedProducts, ...rest } = data;
      const newTp: PosTopping = {
        ...rest,
        id: `top-${Date.now()}`,
        name,
        price: Math.max(0, Number(rest.price) || 0),
        inStock: rest.inStock !== false,
        isGlobal: Boolean(rest.isGlobal),
      };
      const nextToppings = [newTp, ...toppings];
      setToppings(nextToppings);
      await setKvCache('toppings', nextToppings);

      if (linkedProducts) {
        const newLinks: ProductToppingLink[] = linkedProducts.map((l) => ({
          productId: l.productId,
          toppingId: newTp.id,
          priceOverride: l.priceOverride ?? null,
        }));
        const nextPt = [...productToppings, ...newLinks];
        setProductToppings(nextPt);
        await setKvCache('product_toppings', nextPt);
        if (isOnline && supabase) {
          await cloudUpsertTopping(newTp).catch(() => {});
          await cloudSyncProductToppingsForTopping(newTp.id, newLinks).catch(() => {});
        }
      } else if (isOnline && supabase) {
        await cloudUpsertTopping(newTp).catch(() => {});
      }
      return { success: true };
    },
    [isOnline, productToppings, toppings]
  );

  const updateToppingItem = useCallback(
    async (
      id: string,
      updates: Partial<PosTopping> & {
        linkedProducts?: Array<{ productId: string; priceOverride?: number | null }>;
      }
    ) => {
      const existing = toppings.find((t) => t.id === id);
      if (!existing) return { success: false, error: 'Không tìm thấy topping.' };
      const { linkedProducts, ...rest } = updates;
      const updated: PosTopping = {
        ...existing,
        ...rest,
        name: (rest.name ?? existing.name).trim(),
        price:
          rest.price !== undefined
            ? Math.max(0, Number(rest.price) || 0)
            : existing.price,
      };
      const nextToppings = toppings.map((t) => (t.id === id ? updated : t));
      setToppings(nextToppings);
      await setKvCache('toppings', nextToppings);

      if (linkedProducts) {
        const newLinks: ProductToppingLink[] = linkedProducts.map((l) => ({
          productId: l.productId,
          toppingId: id,
          priceOverride: l.priceOverride ?? null,
        }));
        const nextPt = [
          ...productToppings.filter((pt) => pt.toppingId !== id),
          ...newLinks,
        ];
        setProductToppings(nextPt);
        await setKvCache('product_toppings', nextPt);
        if (isOnline && supabase) {
          await cloudUpsertTopping(updated).catch(() => {});
          await cloudSyncProductToppingsForTopping(id, newLinks).catch(() => {});
        }
      } else if (isOnline && supabase) {
        await cloudUpsertTopping(updated).catch(() => {});
      }
      return { success: true };
    },
    [isOnline, productToppings, toppings]
  );

  const deleteToppingItem = useCallback(
    async (id: string) => {
      const nextToppings = toppings.filter((t) => t.id !== id);
      const nextPt = productToppings.filter((pt) => pt.toppingId !== id);
      setToppings(nextToppings);
      setProductToppings(nextPt);
      await Promise.all([
        setKvCache('toppings', nextToppings),
        setKvCache('product_toppings', nextPt),
      ]);
      if (isOnline && supabase) await cloudDeleteTopping(id).catch(() => {});
      return { success: true };
    },
    [isOnline, productToppings, toppings]
  );

  const toggleToppingStock = useCallback(
    async (id: string) => {
      const existing = toppings.find((t) => t.id === id);
      if (!existing) return;
      const updated: PosTopping = { ...existing, inStock: existing.inStock === false };
      const nextToppings = toppings.map((t) => (t.id === id ? updated : t));
      setToppings(nextToppings);
      await setKvCache('toppings', nextToppings);
      if (isOnline && supabase) await cloudUpsertTopping(updated).catch(() => {});
    },
    [isOnline, toppings]
  );

  // Phase 3: Historical Payment (unpaid_carried_over)
  const processHistoricalPayment = useCallback(
    async (params: { orderId: string; paymentMethod: PaymentMethod; amount: number }) => {
      if (currentRole === 'staff' || currentRole === 'barista') {
        return { success: false, error: 'Bạn không có quyền thu nợ đơn ngày cũ.' };
      }
      const target = orderHistory.find((o) => o.id === params.orderId);
      if (!target) return { success: false, error: 'Không tìm thấy đơn hàng.' };

      const todayStr = getVietnamTodayString();
      const paidAt = new Date().toISOString();
      const payAmount = Math.round(params.amount || target.remainingAmount || target.total);
      const idempotencyKey = `HIST_PAY_${target.id}_${Date.now()}`;

      const updatedOrder: PosOrder = {
        ...target,
        status: 'completed',
        paymentStatus: 'paid',
        paidAmount: payAmount,
        remainingAmount: 0,
        paymentMethod: params.paymentMethod,
        paidAt,
        paymentBusinessDate: todayStr,
        finishedAt: target.finishedAt || paidAt,
        splitPayments: [
          ...(target.splitPayments ?? []),
          {
            method: params.paymentMethod,
            amount: payAmount,
            timestamp: paidAt,
            note: 'Thu nợ đơn chuyển ngày',
          },
        ],
      };

      const payRecord: PosPayment = {
        id: `PAY_${target.id}_${Date.now()}`,
        orderId: target.id,
        amount: payAmount,
        paymentMethod: params.paymentMethod,
        paymentStatus: 'paid',
        paidAt,
        businessDate: todayStr,
        cashierId: currentUser?.id,
        idempotencyKey,
        notes: 'Thu nợ đơn chuyển ngày',
      };

      const nextHistory = orderHistory.map((h) =>
        h.id === target.id ? updatedOrder : h
      );
      setOrderHistory(nextHistory);
      await setKvCache('order_history', nextHistory);

      if (isOnline && supabase) {
        await Promise.all([
          cloudUpsertOrder(updatedOrder),
          cloudUpsertPayment(payRecord),
        ]).catch(() => {});
      }
      return { success: true };
    },
    [currentRole, currentUser?.id, isOnline, orderHistory]
  );

  const batchProcessHistoricalPayments = useCallback(
    async (params: { orderIds: string[]; paymentMethod?: PaymentMethod }) => {
      if (currentRole === 'staff' || currentRole === 'barista') {
        return { success: false, settledCount: 0, error: 'Không có quyền thu nợ hàng loạt.' };
      }
      let settledCount = 0;
      for (const oid of params.orderIds) {
        const ord = orderHistory.find((o) => o.id === oid);
        if (!ord || ord.status !== 'unpaid_carried_over') continue;
        const res = await processHistoricalPayment({
          orderId: oid,
          paymentMethod: params.paymentMethod ?? 'cash',
          amount: ord.remainingAmount || ord.total,
        });
        if (res.success) settledCount++;
      }
      return { success: true, settledCount };
    },
    [currentRole, orderHistory, processHistoricalPayment]
  );

  // Phase 4: Daily Closures & Staff RBAC
  const closeDailyRevenue = useCallback(
    async (dateStr: string): Promise<DailySummary> => {
      const summary = calculateDailySummary(orderHistory, dateStr, true);
      setDailyClosures((prev) => {
        const next = { ...prev, [dateStr]: summary };
        setKvCache('daily_closures', next).catch(() => {});
        return next;
      });
      if (isOnline && supabase) {
        await cloudUpsertDailyClosure(summary).catch(() => {});
      }
      return summary;
    },
    [isOnline, orderHistory]
  );

  const syncStaffWithCloud = useCallback(async () => {
    if (!supabase || !isAuthenticated) return;
    try {
      const roster = await fetchStaffRoster();
      setStaffList(roster);
      await setKvCache('staff_list', roster);
    } catch {
      const cached = await getKvCache<StaffProfile[]>('staff_list', []);
      setStaffList(cached);
    }
  }, [isAuthenticated]);

  const changeUserRole = useCallback(
    async (targetStaffId: string, newRole: AppRole, note: string = '') => {
      if (currentRole !== 'admin') {
        return { success: false, error: 'Chỉ quản trị viên (Admin) mới được đổi vai trò.' };
      }
      const target = staffList.find((s) => s.id === targetStaffId);
      if (!target) return { success: false, error: 'Không tìm thấy nhân viên.' };

      // Last-Admin Safeguard
      if (target.role === 'admin' && newRole !== 'admin') {
        const otherActiveAdmins = staffList.filter(
          (s) => s.id !== targetStaffId && s.role === 'admin' && s.status === 'active'
        );
        if (otherActiveAdmins.length === 0) {
          return {
            success: false,
            error: 'Không thể hạ quyền Admin cuối cùng đang hoạt động.',
          };
        }
      }

      const prevSnapshot = staffList;
      const nextList = staffList.map((s) =>
        s.id === targetStaffId ? { ...s, role: newRole } : s
      );
      setStaffList(nextList);
      await setKvCache('staff_list', nextList);
      if (currentUser?.id === targetStaffId) {
        setCurrentRole(newRole);
      }

      if (isOnline && supabase) {
        try {
          await adminChangeUserRoleRpc({ targetUserId: targetStaffId, newRole, note });
        } catch (err) {
          setStaffList(prevSnapshot);
          return {
            success: false,
            error: err instanceof Error ? err.message : 'Lỗi cập nhật vai trò trên máy chủ.',
          };
        }
      }
      return { success: true };
    },
    [currentRole, currentUser?.id, isOnline, staffList]
  );

  const toggleStaffStatus = useCallback(
    async (targetStaffId: string) => {
      if (currentRole !== 'admin') {
        return { success: false, error: 'Chỉ quản trị viên (Admin) mới được khóa/mở tài khoản.' };
      }
      const target = staffList.find((s) => s.id === targetStaffId);
      if (!target) return { success: false, error: 'Không tìm thấy nhân viên.' };

      const nextStatus: 'active' | 'suspended' =
        target.status === 'active' ? 'suspended' : 'active';

      // Self-lock & Last-Admin safeguards
      if (nextStatus === 'suspended' && currentUser?.id === targetStaffId) {
        return { success: false, error: 'Bạn không thể tự khóa tài khoản của chính mình.' };
      }
      if (target.role === 'admin' && nextStatus === 'suspended') {
        const otherActiveAdmins = staffList.filter(
          (s) => s.id !== targetStaffId && s.role === 'admin' && s.status === 'active'
        );
        if (otherActiveAdmins.length === 0) {
          return {
            success: false,
            error: 'Không thể khóa Admin cuối cùng đang hoạt động.',
          };
        }
      }

      const prevSnapshot = staffList;
      const nextList = staffList.map((s) =>
        s.id === targetStaffId ? { ...s, status: nextStatus } : s
      );
      setStaffList(nextList);
      await setKvCache('staff_list', nextList);

      if (isOnline && supabase) {
        try {
          await adminToggleStaffStatusRpc({
            targetUserId: targetStaffId,
            status: nextStatus,
          });
        } catch (err) {
          setStaffList(prevSnapshot);
          return {
            success: false,
            error: err instanceof Error ? err.message : 'Lỗi cập nhật trạng thái tài khoản.',
          };
        }
      }
      return { success: true };
    },
    [currentRole, currentUser?.id, isOnline, staffList]
  );

  const value = useMemo<PosContextValue>(() => {
    const isAdminOrManager = currentRole === 'admin' || currentRole === 'manager';
    return {
      isAuthLoading,
      isAuthenticated,
      isAccountSuspended,
      isOnline,
      currentUser,
      currentRole,
      tables,
      orders,
      orderHistory,
      categories,
      menu,
      toppings,
      productToppings,
      storeSettings,
      outboxPendingCount,
      onlineUserIds,
      lastSyncAt,
      canManageMenu: isAdminOrManager,
      canViewReports: isAdminOrManager,
      canManageStaff: isAdminOrManager,
      canConfigureStore: isAdminOrManager,
      canViewPastOrders: isAdminOrManager,
      canChangeUserRole: currentRole === 'admin',
      canCleanupData: currentRole === 'admin',
      canAccessSettings: currentRole !== 'barista',
      canAccessKds:
        currentRole === 'admin' || currentRole === 'manager' || currentRole === 'barista',
      signIn,
      signOut,
      syncFromCloud,
      replayOutboxQueue,
      updateStoreSettings,
      getProductToppings,
      saveOrderForTable,
      markOrderItemsPrinted,
      updateBillAdjustments,
      processPartialPayment,
      fullCheckout,
      transferTable,
      mergeTables,
      deleteActiveOrderForTable,
      addTable,
      updateTable,
      deleteTable,
      isTableBillingLocked,
      acquireBillingLock,
      releaseBillingLock,
      baristaHistory,
      baristaItemDone,
      baristaPendingOrders,
      toggleBaristaItemDone,
      completeBaristaOrder,
      undoBaristaOrder,
      addCategory,
      updateCategory,
      deleteCategory,
      addMenuItem,
      updateMenuItem,
      deleteMenuItem,
      toggleProductStock,
      addToppingItem,
      updateToppingItem,
      deleteToppingItem,
      toggleToppingStock,
      processHistoricalPayment,
      batchProcessHistoricalPayments,
      dailyClosures,
      staffList,
      closeDailyRevenue,
      syncStaffWithCloud,
      changeUserRole,
      toggleStaffStatus,
    };
  }, [
    acquireBillingLock,
    addCategory,
    addMenuItem,
    addTable,
    addToppingItem,
    baristaHistory,
    baristaItemDone,
    baristaPendingOrders,
    batchProcessHistoricalPayments,
    categories,
    changeUserRole,
    closeDailyRevenue,
    completeBaristaOrder,
    currentRole,
    currentUser,
    dailyClosures,
    deleteActiveOrderForTable,
    deleteCategory,
    deleteMenuItem,
    deleteTable,
    deleteToppingItem,
    fullCheckout,
    getProductToppings,
    isAccountSuspended,
    isAuthLoading,
    isAuthenticated,
    isOnline,
    isTableBillingLocked,
    lastSyncAt,
    markOrderItemsPrinted,
    menu,
    mergeTables,
    onlineUserIds,
    orderHistory,
    orders,
    outboxPendingCount,
    processHistoricalPayment,
    processPartialPayment,
    productToppings,
    releaseBillingLock,
    replayOutboxQueue,
    saveOrderForTable,
    signIn,
    signOut,
    staffList,
    storeSettings,
    syncFromCloud,
    syncStaffWithCloud,
    tables,
    toggleBaristaItemDone,
    toggleProductStock,
    toggleStaffStatus,
    toggleToppingStock,
    toppings,
    transferTable,
    undoBaristaOrder,
    updateBillAdjustments,
    updateCategory,
    updateMenuItem,
    updateStoreSettings,
    updateTable,
    updateToppingItem,
  ]);

  return (
    <PosContext.Provider value={value}>
      {children}
      {!isSupabaseConfigured && null}
    </PosContext.Provider>
  );
}

export function usePos(): PosContextValue {
  const ctx = useContext(PosContext);
  if (!ctx) throw new Error('usePos must be used inside PosProvider');
  return ctx;
}
