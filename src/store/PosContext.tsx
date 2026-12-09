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
  cloudUpsertOrder,
  cloudUpsertPayment,
  cloudUpsertTable,
  fetchUserProfileAndRole,
  isSupabaseConfigured,
  supabase,
} from '@/lib/supabase';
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
import type {
  AppRole,
  PosOrder,
  PosPayment,
  PosTable,
  StaffProfile,
  StoreSettings,
} from '@/types/pos';

const DEFAULT_STORE_SETTINGS: StoreSettings = {
  storeId: 'default_store',
  storeName: 'GÓC - Phê & Trà',
  receiptPaperWidth: '58mm',
  thermalPrintMode: 'text_no_accents',
  receiptFooter: 'Cảm ơn quý khách!',
};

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
  // Actions
  signIn: (email: string, password: string) => Promise<{ error?: string }>;
  signOut: () => Promise<void>;
  syncFromCloud: () => Promise<void>;
  replayOutboxQueue: () => Promise<void>;
  enqueueOfflineOrder: (order: PosOrder) => Promise<void>;
  updateStoreSettings: (patch: Partial<StoreSettings>) => Promise<void>;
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
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [outboxPendingCount, setOutboxPendingCount] = useState(0);
  const [onlineUserIds, setOnlineUserIds] = useState<string[]>([]);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);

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
        const [cachedTables, cachedOrders, cachedHistory, cachedSettings] = await Promise.all([
          loadTablesSnapshot(),
          loadOrdersSnapshot(),
          getKvCache<PosOrder[]>('order_history', []),
          getKvCache<StoreSettings>('store_settings', DEFAULT_STORE_SETTINGS),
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
        setStoreSettings(cachedSettings);
        await refreshOutboxCount();
      } finally {
        // Hydrate auth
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

  const syncFromCloud = useCallback(async () => {
    if (!supabase || !isAuthenticated) return;
    try {
      const [{ data: tblRows }, { data: ordRows }] = await Promise.all([
        supabase.from('tables').select('*').order('name'),
        supabase.from('orders').select('*').in('status', ['serving', 'awaiting_payment']),
      ]);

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
            paymentMethod: o.payment_method,
            paymentStatus: o.payment_status,
            businessDate: o.business_date,
            createdAt: o.created_at,
            finishedAt: o.finished_at,
            version: o.version,
          };
        }

        const reconciled = reconcileTablesAndOrders(mappedTables, mappedOrders, orderHistory);
        setTables(reconciled.reconciledTables);
        setOrders(reconciled.reconciledOrders);
        setOrderHistory(reconciled.reconciledHistory);
        await Promise.all([
          saveTablesSnapshot(reconciled.reconciledTables),
          saveOrdersSnapshot(reconciled.reconciledOrders),
        ]);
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

  // Network listener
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

  // Supabase Realtime & AppState foreground resume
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
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tables' },
        () => {
          syncFromCloud();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders' },
        () => {
          syncFromCloud();
        }
      )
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

  const enqueueOfflineOrder = useCallback(
    async (order: PosOrder) => {
      await enqueueOutbox({
        actionType: 'SAVE_ORDER',
        orderId: order.id,
        payload: order,
      });
      await refreshOutboxCount();
    },
    [refreshOutboxCount]
  );

  const updateStoreSettings = useCallback(async (patch: Partial<StoreSettings>) => {
    setStoreSettings((prev) => {
      const next = { ...prev, ...patch };
      setKvCache('store_settings', next).catch(() => {});
      return next;
    });
  }, []);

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
      enqueueOfflineOrder,
      updateStoreSettings,
    };
  }, [
    currentRole,
    currentUser,
    enqueueOfflineOrder,
    isAccountSuspended,
    isAuthLoading,
    isAuthenticated,
    isOnline,
    lastSyncAt,
    onlineUserIds,
    orderHistory,
    orders,
    outboxPendingCount,
    replayOutboxQueue,
    signIn,
    signOut,
    storeSettings,
    syncFromCloud,
    tables,
    updateStoreSettings,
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
