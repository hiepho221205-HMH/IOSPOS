import React from 'react';
import { Pressable, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  ClipboardList,
  CreditCard,
  Lock,
  Plus,
  Trash2,
  Unlock,
  Users,
} from 'lucide-react-native';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { formatCompactVND } from '@/utils/currency';
import { formatVietnamTime } from '@/utils/dateTime';
import type { AppRole, PosOrder, PosTable } from '@/types/pos';

interface TableCardProps {
  table: PosTable;
  activeOrder: PosOrder | null;
  isLocked: boolean;
  isLockedByOther: boolean;
  currentRole: AppRole;
  onOpenOrder: (table: PosTable) => void;
  onViewOrderDetails: (table: PosTable, order: PosOrder) => void;
  onOpenBill: (table: PosTable) => void;
  onDeleteOrder: (table: PosTable) => void;
  onForceUnlock: (table: PosTable) => void;
  onLongPressTable: (table: PosTable) => void;
}

export function TableCard({
  table,
  activeOrder,
  isLocked,
  isLockedByOther,
  currentRole,
  onOpenOrder,
  onViewOrderDetails,
  onOpenBill,
  onDeleteOrder,
  onForceUnlock,
  onLongPressTable,
}: TableCardProps) {
  const isOccupied = Boolean(activeOrder && activeOrder.items.length > 0);
  const isBarista = currentRole === 'barista';
  const canForceUnlock = currentRole === 'admin' || currentRole === 'manager';
  const isBaristaDone = activeOrder?.baristaStatus === 'completed';

  const badge = isLocked
    ? { label: 'ĐANG TÍNH TIỀN', tone: 'amber' as const }
    : isOccupied && isBaristaDone
      ? { label: 'PHỤC VỤ', tone: 'amber' as const }
      : isOccupied
        ? { label: 'CÓ KHÁCH', tone: 'green' as const }
        : { label: 'TRỐNG', tone: 'gray' as const };

  const totalItems = activeOrder
    ? activeOrder.items.reduce((sum, it) => sum + (it.quantity || 0), 0)
    : 0;

  const handleCardPress = () => {
    Haptics.selectionAsync().catch(() => {});
    if (isOccupied && activeOrder) {
      onViewOrderDetails(table, activeOrder);
    } else if (!isBarista) {
      onOpenOrder(table);
    }
  };

  const handleLongPress = () => {
    if (isBarista) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    onLongPressTable(table);
  };

  return (
    <Pressable
      onPress={handleCardPress}
      onLongPress={handleLongPress}
      delayLongPress={600}
      className={`flex-1 rounded-3xl border p-4 active:opacity-90 ${
        isLocked
          ? 'border-amber-300 bg-amber-50/70'
          : isOccupied
            ? 'border-emerald-300 bg-emerald-50/70'
            : 'border-clay-border bg-clay-card'
      }`}
    >
      {/* Header Row */}
      <View className="flex-row items-start justify-between gap-2">
        <View className="flex-1">
          <Text className="text-base font-bold text-brand-fg" numberOfLines={1}>
            {table.name}
          </Text>
          <View className="mt-1 flex-row items-center gap-2">
            <View className="flex-row items-center gap-1">
              <Users size={12} color="#475569" />
              <Text className="text-xs text-brand-muted">
                {table.customerCount ?? 0}/{table.capacity ?? 4}
              </Text>
            </View>
            {isOccupied && table.seatedAt ? (
              <Text className="text-xs text-brand-muted">
                · {formatVietnamTime(table.seatedAt)}
              </Text>
            ) : null}
          </View>
        </View>
        <StatusBadge label={badge.label} tone={badge.tone} />
      </View>

      {/* Billing Lock Banner */}
      {isLocked && table.billingLock ? (
        <View className="mt-2.5 flex-row items-center justify-between rounded-2xl bg-amber-100/90 px-3 py-1.5">
          <View className="flex-1 flex-row items-center gap-1.5">
            <Lock size={13} color="#92400E" />
            <Text className="flex-1 text-xs font-semibold text-amber-900" numberOfLines={1}>
              {table.billingLock.staffName}
            </Text>
          </View>
          {canForceUnlock && isLockedByOther ? (
            <Pressable
              onPress={() => onForceUnlock(table)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              className="ml-2 flex-row items-center gap-1 rounded-xl bg-white px-2 py-1"
            >
              <Unlock size={12} color="#B45309" />
              <Text className="text-[11px] font-bold text-amber-800">Mở khóa</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {/* Summary Row */}
      <View className="my-3 flex-row items-baseline justify-between">
        {isOccupied && activeOrder ? (
          <>
            <Text className="text-xs font-medium text-brand-muted">
              {totalItems} món
            </Text>
            <Text className="text-lg font-extrabold text-brand-dark">
              {formatCompactVND(activeOrder.total)}
            </Text>
          </>
        ) : (
          <Text className="text-xs text-brand-muted">Nhấn để gọi món · Giữ để tùy chọn</Text>
        )}
      </View>

      {/* CTA Footer Row */}
      {!isOccupied ? (
        !isBarista ? (
          <Pressable
            onPress={() => onOpenOrder(table)}
            className="min-h-[44px] flex-row items-center justify-center gap-1.5 rounded-2xl bg-brand-primary px-3 py-2.5 active:opacity-85"
          >
            <Plus size={16} color="#FFFFFF" />
            <Text className="text-xs font-bold text-white">Gọi món</Text>
          </Pressable>
        ) : null
      ) : isBarista ? (
        <Pressable
          onPress={() => activeOrder && onViewOrderDetails(table, activeOrder)}
          className="min-h-[44px] flex-row items-center justify-center gap-1.5 rounded-2xl bg-emerald-100 px-3 py-2.5 active:opacity-85"
        >
          <ClipboardList size={16} color="#14532D" />
          <Text className="text-xs font-bold text-brand-dark">Xem chi tiết món</Text>
        </Pressable>
      ) : (
        <View className="flex-row gap-2">
          <Pressable
            onPress={() => activeOrder && onViewOrderDetails(table, activeOrder)}
            accessibilityLabel="Xem đơn"
            className="min-h-[44px] flex-1 flex-row items-center justify-center gap-1 rounded-2xl bg-white border border-emerald-200 px-2 py-2 active:opacity-80"
          >
            <ClipboardList size={15} color="#14532D" />
            <Text className="text-xs font-bold text-brand-dark">Đơn</Text>
          </Pressable>

          <Pressable
            onPress={() => onOpenBill(table)}
            accessibilityLabel="Thanh toán"
            className="min-h-[44px] flex-1 flex-row items-center justify-center gap-1 rounded-2xl bg-brand-primary px-2 py-2 active:opacity-85"
          >
            <CreditCard size={15} color="#FFFFFF" />
            <Text className="text-xs font-bold text-white">Thu tiền</Text>
          </Pressable>

          <Pressable
            onPress={() => onDeleteOrder(table)}
            disabled={isLockedByOther}
            accessibilityLabel="Xóa đơn"
            className={`min-h-[44px] w-11 items-center justify-center rounded-2xl bg-red-50 border border-red-200 active:opacity-80 ${
              isLockedByOther ? 'opacity-40' : ''
            }`}
          >
            <Trash2 size={15} color="#DC2626" />
          </Pressable>
        </View>
      )}
    </Pressable>
  );
}
