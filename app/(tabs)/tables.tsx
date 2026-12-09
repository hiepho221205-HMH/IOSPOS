import React, { useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Plus, RefreshCw, Search } from 'lucide-react-native';
import { usePos } from '@/store/PosContext';
import { TableCard } from '@/components/tables/TableCard';
import { TableActionSheet } from '@/components/tables/TableActionSheet';
import { AddEditTableModal } from '@/components/tables/AddEditTableModal';
import { OrderDetailsModal } from '@/components/billing/OrderDetailsModal';
import { BillCheckoutModal } from '@/components/billing/BillCheckoutModal';
import { sortTablesNaturally } from '@/utils/orderMath';
import type { PosOrder, PosTable } from '@/types/pos';

type FilterMode = 'all' | 'occupied' | 'empty';

export default function TablesScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const numColumns = width >= 1024 ? 4 : width >= 768 ? 3 : 2;

  const {
    tables,
    orders,
    currentRole,
    currentUser,
    lastSyncAt,
    syncFromCloud,
    isTableBillingLocked,
    releaseBillingLock,
    deleteActiveOrderForTable,
  } = usePos();

  const [filter, setFilter] = useState<FilterMode>('all');
  const [search, setSearch] = useState('');
  const [actionTable, setActionTable] = useState<PosTable | null>(null);
  const [addModalVisible, setAddModalVisible] = useState(false);
  const [detailsState, setDetailsState] = useState<{
    table: PosTable;
    order: PosOrder;
  } | null>(null);
  const [checkoutTable, setCheckoutTable] = useState<PosTable | null>(null);

  const isBarista = currentRole === 'barista';

  const resolveOrder = (table: PosTable): PosOrder | null => {
    if (table.activeOrderId && orders[table.activeOrderId]) {
      const ord = orders[table.activeOrderId];
      if (ord.status !== 'completed' && ord.status !== 'cancelled' && ord.items.length > 0) {
        return ord;
      }
    }
    const fallback = Object.values(orders).find(
      (o) => o.tableId === table.id && o.status === 'serving' && o.items.length > 0
    );
    return fallback ?? null;
  };

  const stats = useMemo(() => {
    let occupied = 0;
    for (const t of tables) {
      if (resolveOrder(t)) occupied++;
    }
    return { total: tables.length, occupied, empty: tables.length - occupied };
  }, [orders, tables]);

  const displayedTables = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = tables.filter((t) => {
      const ord = resolveOrder(t);
      const isOcc = Boolean(ord);
      if (isBarista) {
        if (!isOcc || ord?.baristaStatus === 'completed') return false;
      } else {
        if (filter === 'occupied' && !isOcc) return false;
        if (filter === 'empty' && isOcc) return false;
      }
      if (q) {
        return t.name.toLowerCase().includes(q) || t.id.toLowerCase().includes(q);
      }
      return true;
    });
    return sortTablesNaturally(filtered, filter === 'all');
  }, [filter, isBarista, orders, search, tables]);

  const handleOpenOrder = (table: PosTable) => {
    router.push(`/order/${table.id}` as never);
  };

  const handleDeleteOrder = (table: PosTable) => {
    Alert.alert(
      'Xóa đơn đang phục vụ',
      `Bạn chắc chắn muốn xóa toàn bộ đơn của ${table.name}? Thao tác này không thể hoàn tác.`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa đơn',
          style: 'destructive',
          onPress: async () => {
            const res = await deleteActiveOrderForTable(table.id);
            if (!res.success) {
              Alert.alert('Không thể xóa đơn', res.error ?? 'Đã xảy ra lỗi');
            }
          },
        },
      ]
    );
  };

  return (
    <View className="flex-1 bg-clay-bg p-4">
      {/* Top Toolbar */}
      <View className="mb-3 flex-row items-center justify-between gap-2">
        <View className="flex-1">
          <Text className="text-xl font-bold text-brand-fg">Sơ Đồ Bàn</Text>
          <Text className="text-xs text-brand-muted">
            Đồng bộ:{' '}
            {lastSyncAt ? new Date(lastSyncAt).toLocaleTimeString('vi-VN') : 'Local SQLite'}
          </Text>
        </View>

        <View className="flex-row items-center gap-2">
          {!isBarista && (
            <Pressable
              onPress={() => setAddModalVisible(true)}
              className="min-h-[44px] flex-row items-center gap-1.5 rounded-2xl bg-brand-primary px-3.5 py-2.5 active:opacity-85"
            >
              <Plus size={16} color="#FFFFFF" />
              <Text className="text-xs font-bold text-white">Thêm bàn</Text>
            </Pressable>
          )}
          <Pressable
            onPress={syncFromCloud}
            accessibilityLabel="Đồng bộ"
            className="min-h-[44px] w-11 items-center justify-center rounded-2xl border border-clay-border bg-clay-card active:opacity-80"
          >
            <RefreshCw size={16} color="#15803D" />
          </Pressable>
        </View>
      </View>

      {/* Stat Filter Cards + Search */}
      {!isBarista && (
        <View className="mb-3 flex-row gap-2.5">
          {(
            [
              { key: 'all', label: 'Tổng bàn', count: stats.total },
              { key: 'occupied', label: 'Có khách', count: stats.occupied },
              { key: 'empty', label: 'Bàn trống', count: stats.empty },
            ] as const
          ).map((item) => {
            const active = filter === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => setFilter(item.key)}
                className={`min-h-[52px] flex-1 rounded-2xl border px-3 py-2 ${
                  active
                    ? 'border-brand-primary bg-emerald-50'
                    : 'border-clay-border bg-clay-card'
                }`}
              >
                <Text className="text-[11px] font-semibold text-brand-muted">
                  {item.label}
                </Text>
                <Text
                  className={`text-lg font-extrabold ${
                    active ? 'text-brand-primary' : 'text-brand-fg'
                  }`}
                >
                  {item.count}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}

      <View className="mb-3 flex-row items-center gap-2 rounded-2xl bg-clay-card border border-clay-border px-3.5 py-2">
        <Search size={16} color="#64748B" />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Tìm theo tên bàn..."
          placeholderTextColor="#94A3B8"
          className="flex-1 text-sm text-brand-fg"
        />
      </View>

      {displayedTables.length === 0 ? (
        <View className="flex-1 items-center justify-center rounded-3xl border border-clay-border bg-clay-card p-6">
          <Text className="text-base font-bold text-brand-fg">Chưa có bàn phù hợp</Text>
          <Text className="mt-1 text-center text-sm text-brand-muted">
            Bấm &quot;Thêm bàn&quot; hoặc đồng bộ từ Supabase để bắt đầu bán hàng.
          </Text>
        </View>
      ) : (
        <FlatList
          key={numColumns}
          data={displayedTables}
          numColumns={numColumns}
          keyExtractor={(item) => item.id}
          columnWrapperStyle={{ gap: 12 }}
          contentContainerStyle={{ gap: 12, paddingBottom: 24 }}
          renderItem={({ item }) => {
            const activeOrder = resolveOrder(item);
            const isLocked = isTableBillingLocked(item);
            const isLockedByOther = Boolean(
              isLocked && item.billingLock?.lockedById !== currentUser?.id
            );
            return (
              <TableCard
                table={item}
                activeOrder={activeOrder}
                isLocked={isLocked}
                isLockedByOther={isLockedByOther}
                currentRole={currentRole}
                onOpenOrder={handleOpenOrder}
                onViewOrderDetails={(tbl, ord) => setDetailsState({ table: tbl, order: ord })}
                onOpenBill={(tbl) => setCheckoutTable(tbl)}
                onDeleteOrder={handleDeleteOrder}
                onForceUnlock={(tbl) => releaseBillingLock(tbl.id, true)}
                onLongPressTable={(tbl) => setActionTable(tbl)}
              />
            );
          }}
        />
      )}

      <TableActionSheet
        visible={Boolean(actionTable)}
        table={actionTable}
        onClose={() => setActionTable(null)}
        onOpenOrder={handleOpenOrder}
      />

      <AddEditTableModal
        visible={addModalVisible}
        onClose={() => setAddModalVisible(false)}
      />

      <OrderDetailsModal
        visible={Boolean(detailsState)}
        table={detailsState?.table ?? null}
        order={detailsState?.order ?? null}
        onClose={() => setDetailsState(null)}
        onAddMoreItems={handleOpenOrder}
        onOpenCheckout={(tbl) => setCheckoutTable(tbl)}
      />

      <BillCheckoutModal
        visible={Boolean(checkoutTable)}
        table={checkoutTable}
        onClose={() => setCheckoutTable(null)}
      />
    </View>
  );
}
