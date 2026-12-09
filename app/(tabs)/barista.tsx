import React, { useEffect, useState } from 'react';
import {
  FlatList,
  Pressable,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  RotateCcw,
} from 'lucide-react-native';
import { usePos } from '@/store/PosContext';
import { ClayButton } from '@/components/ui/ClayButton';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { computeWaitMinutes, getKdsUrgency } from '@/utils/phase3Logic';
import { formatVietnamTime } from '@/utils/dateTime';
import type { PosOrder } from '@/types/pos';

type KdsViewMode = 'queue' | 'history';

export default function BaristaScreen() {
  const { width } = useWindowDimensions();
  const numColumns = width >= 1100 ? 3 : width >= 768 ? 2 : 1;

  const {
    baristaPendingOrders,
    baristaHistory,
    baristaItemDone,
    toggleBaristaItemDone,
    completeBaristaOrder,
    undoBaristaOrder,
  } = usePos();

  const [viewMode, setViewMode] = useState<KdsViewMode>('queue');
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const data = viewMode === 'queue' ? baristaPendingOrders : baristaHistory;

  const renderQueueCard = (order: PosOrder) => {
    const doneKeys = baristaItemDone[order.id] ?? [];
    const allDone =
      order.items.length > 0 &&
      order.items.every((_, idx) => doneKeys.includes(String(idx)));
    const waitMins = computeWaitMinutes(order.createdAt, nowMs);
    const urgency = getKdsUrgency(waitMins);

    const cardBorder =
      urgency === 'urgent'
        ? 'border-rose-300 bg-rose-50/40'
        : urgency === 'warning'
          ? 'border-amber-300 bg-amber-50/30'
          : 'border-clay-border bg-clay-card';

    const badgeTone =
      urgency === 'urgent' ? 'red' : urgency === 'warning' ? 'amber' : 'green';

    return (
      <View className={`flex-1 rounded-3xl border p-4 ${cardBorder}`}>
        {/* Card Header */}
        <View className="mb-3 flex-row items-center justify-between border-b border-clay-border pb-2.5">
          <View className="flex-1 pr-2">
            <Text className="text-base font-extrabold text-brand-fg" numberOfLines={1}>
              {order.tableName || order.tableId}
            </Text>
            <Text className="text-xs text-brand-muted">
              #{order.id.slice(-6)} · {formatVietnamTime(order.createdAt)}
            </Text>
          </View>
          <StatusBadge label={`${waitMins}p trước`} tone={badgeTone} />
        </View>

        {/* Checklist Items */}
        <View className="mb-4 gap-2">
          {order.items.map((item, idx) => {
            const isDone = doneKeys.includes(String(idx));
            return (
              <Pressable
                key={item.cartItemId ?? `${item.id}-${idx}`}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  toggleBaristaItemDone(order.id, idx);
                }}
                className={`min-h-[48px] flex-row items-start gap-3 rounded-2xl border px-3 py-2.5 active:opacity-80 ${
                  isDone
                    ? 'border-emerald-200 bg-emerald-50/70'
                    : 'border-clay-border bg-clay-bg'
                }`}
              >
                <View
                  className={`mt-0.5 h-6 w-6 items-center justify-center rounded-lg border ${
                    isDone
                      ? 'border-brand-primary bg-brand-primary'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  {isDone ? <Check size={14} color="#FFFFFF" /> : null}
                </View>

                <View className="flex-1">
                  <Text
                    className={`text-sm font-bold ${
                      isDone ? 'text-brand-muted line-through' : 'text-brand-fg'
                    }`}
                  >
                    {item.quantity}x {item.name}
                    {item.sizeName && item.sizeName !== 'Mặc định'
                      ? ` (${item.sizeName})`
                      : ''}
                  </Text>
                  {item.toppings?.map((tp, tIdx) => (
                    <Text
                      key={`${tp.name}-${tIdx}`}
                      className="text-xs text-brand-muted"
                    >
                      + {(tp.quantity ?? 1) > 1 ? `${tp.quantity}x ` : ''}
                      {tp.name}
                    </Text>
                  ))}
                  {item.notes || item.note ? (
                    <Text className="mt-0.5 text-xs font-medium italic text-amber-800">
                      * {item.notes || item.note}
                    </Text>
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </View>

        <ClayButton
          label={allDone ? 'Hoàn thành đơn (Đủ món)' : 'Hoàn thành đơn'}
          variant={allDone ? 'primary' : 'secondary'}
          icon={<CheckCircle2 size={18} color={allDone ? '#FFFFFF' : '#14532D'} />}
          onPress={async () => {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
            await completeBaristaOrder(order.id);
          }}
        />
      </View>
    );
  };

  const renderHistoryCard = (order: PosOrder) => (
    <View className="flex-1 rounded-3xl border border-clay-border bg-clay-card p-4">
      <View className="mb-3 flex-row items-center justify-between border-b border-clay-border pb-2.5">
        <View>
          <Text className="text-base font-bold text-brand-fg">
            {order.tableName || order.tableId}
          </Text>
          <View className="mt-0.5 flex-row items-center gap-1">
            <Clock size={12} color="#64748B" />
            <Text className="text-xs text-brand-muted">
              Xong lúc:{' '}
              {order.finishedAt ? formatVietnamTime(order.finishedAt) : 'Vừa xong'}
            </Text>
          </View>
        </View>
        <StatusBadge label="ĐÃ PHA" tone="green" />
      </View>

      <View className="mb-4 gap-1">
        {order.items.map((item, idx) => (
          <Text key={`${item.id}-${idx}`} className="text-sm text-brand-fg">
            • {item.quantity}x {item.name}
            {item.sizeName && item.sizeName !== 'Mặc định' ? ` (${item.sizeName})` : ''}
          </Text>
        ))}
      </View>

      <ClayButton
        label="Hoàn tác về hàng đợi"
        variant="inset"
        icon={<RotateCcw size={15} color="#475569" />}
        onPress={() => undoBaristaOrder(order.id)}
      />
    </View>
  );

  return (
    <View className="flex-1 bg-clay-bg p-4">
      {/* Segmented Header */}
      <View className="mb-4 flex-row items-center justify-between gap-3">
        <View className="flex-row items-center gap-2">
          <View className="h-10 w-10 items-center justify-center rounded-2xl bg-emerald-100">
            <ChefHat size={20} color="#15803D" />
          </View>
          <View>
            <Text className="text-xl font-bold text-brand-fg">Pha Chế (KDS)</Text>
            <Text className="text-xs text-brand-muted">
              Hàng đợi FIFO · Tự cập nhật mỗi 30 giây
            </Text>
          </View>
        </View>
      </View>

      <View className="mb-4 flex-row rounded-2xl bg-clay-inset p-1">
        <Pressable
          onPress={() => setViewMode('queue')}
          className={`min-h-[42px] flex-1 flex-row items-center justify-center gap-2 rounded-xl px-3 py-2 ${
            viewMode === 'queue' ? 'bg-white shadow-sm' : ''
          }`}
        >
          <Text
            className={`text-sm font-bold ${
              viewMode === 'queue' ? 'text-brand-primary' : 'text-brand-muted'
            }`}
          >
            Chờ pha chế
          </Text>
          <View
            className={`rounded-full px-2 py-0.5 ${
              baristaPendingOrders.length > 0 ? 'bg-brand-primary' : 'bg-slate-300'
            }`}
          >
            <Text className="text-xs font-extrabold text-white">
              {baristaPendingOrders.length}
            </Text>
          </View>
        </Pressable>

        <Pressable
          onPress={() => setViewMode('history')}
          className={`min-h-[42px] flex-1 flex-row items-center justify-center gap-2 rounded-xl px-3 py-2 ${
            viewMode === 'history' ? 'bg-white shadow-sm' : ''
          }`}
        >
          <Text
            className={`text-sm font-bold ${
              viewMode === 'history' ? 'text-brand-primary' : 'text-brand-muted'
            }`}
          >
            Lịch sử đã pha ({baristaHistory.length})
          </Text>
        </Pressable>
      </View>

      {data.length === 0 ? (
        <View className="flex-1 items-center justify-center rounded-3xl border border-clay-border bg-clay-card p-6">
          <ChefHat size={36} color="#94A3B8" />
          <Text className="mt-3 text-base font-bold text-brand-fg">
            {viewMode === 'queue'
              ? 'Không có đơn nào đang chờ pha chế'
              : 'Chưa có lịch sử pha chế trong ca'}
          </Text>
          <Text className="mt-1 text-center text-sm text-brand-muted">
            Khi thu ngân lưu đơn mới hoặc gọi thêm món, đơn sẽ tự động xuất hiện ở đây.
          </Text>
        </View>
      ) : (
        <FlatList
          key={`${viewMode}-${numColumns}`}
          data={data}
          numColumns={numColumns}
          keyExtractor={(item) => item.id}
          columnWrapperStyle={numColumns > 1 ? { gap: 12 } : undefined}
          contentContainerStyle={{ gap: 12, paddingBottom: 24 }}
          renderItem={({ item }) =>
            viewMode === 'queue' ? renderQueueCard(item) : renderHistoryCard(item)
          }
        />
      )}
    </View>
  );
}
