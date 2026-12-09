import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Printer,
  Search,
} from 'lucide-react-native';
import { usePos } from '@/store/PosContext';
import { useBluetoothPrint } from '@/hooks/useBluetoothPrint';
import { ClayButton } from '@/components/ui/ClayButton';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { HistoricalPaymentModal } from '@/components/orders/HistoricalPaymentModal';
import { formatVND } from '@/utils/currency';
import {
  addDaysToDateString,
  formatShortDate,
  formatVietnamTime,
  getVietnamTodayString,
} from '@/utils/dateTime';
import { filterOrderHistoryForDate } from '@/utils/phase3Logic';
import type { PosOrder } from '@/types/pos';

type HistoryTab = 'active' | 'completed';

export default function OrdersScreen() {
  const {
    orders,
    orderHistory,
    currentRole,
    canViewPastOrders,
    storeSettings,
    batchProcessHistoricalPayments,
  } = usePos();
  const { printReceiptThermal } = useBluetoothPrint();

  const todayStr = getVietnamTodayString();
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [activeTab, setActiveTab] = useState<HistoryTab>('completed');
  const [search, setSearch] = useState('');
  const [settlingOrder, setSettlingOrder] = useState<PosOrder | null>(null);
  const [batchSettling, setBatchSettling] = useState(false);

  const isStaff = currentRole === 'staff';
  const isToday = selectedDate === todayStr;
  const isPast = selectedDate < todayStr;

  useEffect(() => {
    if (isStaff && selectedDate !== todayStr) {
      setSelectedDate(todayStr);
    }
  }, [isStaff, selectedDate, todayStr]);

  const filtered = useMemo(
    () =>
      filterOrderHistoryForDate({
        orders,
        orderHistory,
        selectedDate,
        todayStr,
        search,
      }),
    [orderHistory, orders, search, selectedDate, todayStr]
  );

  useEffect(() => {
    if (isPast && activeTab === 'active' && filtered.unpaidCarriedOverOrders.length === 0) {
      setActiveTab('completed');
    }
  }, [activeTab, filtered.unpaidCarriedOverOrders.length, isPast]);

  const activeList = isPast ? filtered.unpaidCarriedOverOrders : filtered.servingOrders;
  const displayedOrders = activeTab === 'active' ? activeList : filtered.completedOrders;

  const handleBatchSettle = () => {
    const ids = filtered.unpaidCarriedOverOrders.map((o) => o.id);
    if (ids.length === 0) return;
    Alert.alert(
      'Thu tiền hàng loạt',
      `Xác nhận thu toàn bộ ${ids.length} đơn chưa thanh toán ngày ${formatShortDate(selectedDate)} bằng Tiền mặt?`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xác nhận thu',
          onPress: async () => {
            setBatchSettling(true);
            const res = await batchProcessHistoricalPayments({
              orderIds: ids,
              paymentMethod: 'cash',
            });
            setBatchSettling(false);
            if (!res.success) {
              Alert.alert('Lỗi', res.error ?? 'Không thể thu hàng loạt');
              return;
            }
            setActiveTab('completed');
          },
        },
      ]
    );
  };

  return (
    <View className="flex-1 bg-clay-bg p-4">
      {/* Header + Date Selector */}
      <View className="mb-3 flex-row items-center justify-between gap-2">
        <View>
          <Text className="text-xl font-bold text-brand-fg">Lịch Sử Đơn Hàng</Text>
          <Text className="text-xs text-brand-muted">
            {isStaff ? 'Chỉ xem đơn trong ngày hôm nay' : 'Tra cứu & thu nợ đơn ngày cũ'}
          </Text>
        </View>

        <View className="flex-row items-center gap-1.5 rounded-2xl border border-clay-border bg-clay-card px-2 py-1.5">
          {canViewPastOrders && (
            <Pressable
              onPress={() => setSelectedDate((d) => addDaysToDateString(d, -1))}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              className="h-9 w-9 items-center justify-center rounded-xl bg-clay-inset"
            >
              <ChevronLeft size={16} color="#1F2A24" />
            </Pressable>
          )}
          <Pressable
            onPress={() => setSelectedDate(todayStr)}
            className="flex-row items-center gap-1.5 px-2.5"
          >
            <Calendar size={14} color="#15803D" />
            <Text className="text-xs font-bold text-brand-fg">
              {isToday ? `Hôm nay (${formatShortDate(selectedDate)})` : formatShortDate(selectedDate)}
            </Text>
          </Pressable>
          {canViewPastOrders && !isToday && (
            <Pressable
              onPress={() => setSelectedDate((d) => addDaysToDateString(d, 1))}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              className="h-9 w-9 items-center justify-center rounded-xl bg-clay-inset"
            >
              <ChevronRight size={16} color="#1F2A24" />
            </Pressable>
          )}
        </View>
      </View>

      {/* Daily Summary Strip */}
      <View className="mb-3 flex-row gap-2.5">
        <View className="flex-1 rounded-2xl border border-clay-border bg-clay-card p-3.5">
          <Text className="text-xs font-semibold text-brand-muted">Tổng đơn</Text>
          <Text className="mt-0.5 text-xl font-extrabold text-brand-fg">
            {filtered.totalOrdersCount}
          </Text>
        </View>
        <View className="flex-1 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3.5">
          <Text className="text-xs font-semibold text-brand-dark">Doanh thu thực thu</Text>
          <Text className="mt-0.5 text-xl font-extrabold text-brand-primary">
            {formatVND(filtered.cashBasisRevenue)}
          </Text>
        </View>
      </View>

      {/* Batch Historical Payment Banner */}
      {isPast && canViewPastOrders && filtered.unpaidCarriedOverOrders.length > 0 && (
        <View className="mb-3 flex-row items-center justify-between rounded-2xl border border-red-200 bg-red-50 p-3.5">
          <View className="flex-1 pr-2">
            <Text className="text-xs font-bold text-brand-danger">
              Còn {filtered.unpaidCarriedOverOrders.length} đơn chưa thanh toán ngày{' '}
              {formatShortDate(selectedDate)}
            </Text>
          </View>
          <ClayButton
            label="Thu tất cả (TM)"
            variant="danger"
            loading={batchSettling}
            onPress={handleBatchSettle}
          />
        </View>
      )}

      {/* Search + Segmented Tabs */}
      <View className="mb-3 flex-row items-center gap-2 rounded-2xl border border-clay-border bg-clay-card px-3.5 py-2">
        <Search size={16} color="#64748B" />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Tìm theo mã đơn hoặc tên bàn..."
          placeholderTextColor="#94A3B8"
          className="flex-1 text-sm text-brand-fg"
        />
      </View>

      <View className="mb-3 flex-row rounded-2xl bg-clay-inset p-1">
        <Pressable
          onPress={() => setActiveTab('active')}
          className={`min-h-[40px] flex-1 items-center justify-center rounded-xl px-3 ${
            activeTab === 'active' ? 'bg-white shadow-sm' : ''
          }`}
        >
          <Text
            className={`text-xs font-bold ${
              activeTab === 'active' ? 'text-brand-primary' : 'text-brand-muted'
            }`}
          >
            {isPast ? 'Chưa thanh toán' : 'Đang phục vụ'} ({activeList.length})
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setActiveTab('completed')}
          className={`min-h-[40px] flex-1 items-center justify-center rounded-xl px-3 ${
            activeTab === 'completed' ? 'bg-white shadow-sm' : ''
          }`}
        >
          <Text
            className={`text-xs font-bold ${
              activeTab === 'completed' ? 'text-brand-primary' : 'text-brand-muted'
            }`}
          >
            Đã hoàn tất ({filtered.completedOrders.length})
          </Text>
        </Pressable>
      </View>

      <FlatList
        data={displayedOrders}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ gap: 10, paddingBottom: 24 }}
        ListEmptyComponent={
          <View className="items-center rounded-3xl border border-clay-border bg-clay-card p-8">
            <Text className="text-sm font-bold text-brand-fg">Không có đơn hàng nào</Text>
            <Text className="mt-1 text-xs text-brand-muted">
              Ngày {formatShortDate(selectedDate)} chưa ghi nhận đơn trong mục này.
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const isUnpaidOld = item.status === 'unpaid_carried_over';
          const isCompleted = item.status === 'completed';
          const paidDifferentDay =
            Boolean(item.paymentBusinessDate && item.businessDate) &&
            item.paymentBusinessDate !== item.businessDate;

          return (
            <View className="rounded-3xl border border-clay-border bg-clay-card p-4">
              <View className="flex-row items-start justify-between gap-2">
                <View className="flex-1">
                  <View className="flex-row items-center gap-2">
                    <Text className="text-base font-bold text-brand-fg">
                      {item.tableName || item.tableId}
                    </Text>
                    <Text className="text-xs font-semibold text-brand-muted">
                      #{item.id.slice(-6)}
                    </Text>
                  </View>
                  <Text className="mt-0.5 text-xs text-brand-muted">
                    {formatVietnamTime(item.paidAt || item.finishedAt || item.createdAt)} ·{' '}
                    {item.items.reduce((s, it) => s + (it.quantity || 0), 0)} món
                    {item.paymentMethod ? ` · ${item.paymentMethod.toUpperCase()}` : ''}
                  </Text>
                </View>

                <View className="items-end gap-1">
                  <Text className="text-base font-extrabold text-brand-primary">
                    {formatVND(item.paidAmount || item.total)}
                  </Text>
                  {isUnpaidOld ? (
                    <StatusBadge label="CHƯA THU" tone="red" />
                  ) : isCompleted ? (
                    <StatusBadge
                      label={
                        paidDifferentDay && item.paymentBusinessDate
                          ? `Thu ngày ${formatShortDate(item.paymentBusinessDate)}`
                          : 'HOÀN TẤT'
                      }
                      tone="green"
                    />
                  ) : (
                    <StatusBadge label="ĐANG PHỤC VỤ" tone="amber" />
                  )}
                </View>
              </View>

              <View className="mt-3 flex-row justify-end gap-2 border-t border-clay-border pt-2.5">
                {isUnpaidOld && canViewPastOrders && (
                  <ClayButton
                    label="Thu tiền"
                    variant="primary"
                    icon={<CreditCard size={15} color="#FFFFFF" />}
                    onPress={() => setSettlingOrder(item)}
                  />
                )}
                {isCompleted && (
                  <ClayButton
                    label="In lại hóa đơn (BLE)"
                    variant="inset"
                    icon={<Printer size={15} color="#475569" />}
                    onPress={() => printReceiptThermal(item, storeSettings)}
                  />
                )}
              </View>
            </View>
          );
        }}
      />

      <HistoricalPaymentModal
        visible={Boolean(settlingOrder)}
        order={settlingOrder}
        onClose={() => setSettlingOrder(null)}
      />
    </View>
  );
}
