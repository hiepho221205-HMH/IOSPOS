import React from 'react';
import { FlatList, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { RefreshCw, Users } from 'lucide-react-native';
import { usePos } from '@/store/PosContext';
import { formatCompactVND } from '@/utils/currency';

export default function TablesScreen() {
  const { width } = useWindowDimensions();
  const numColumns = width >= 1024 ? 4 : width >= 768 ? 3 : 2;
  const { tables, orders, syncFromCloud, lastSyncAt } = usePos();

  return (
    <View className="flex-1 bg-clay-bg p-4">
      <View className="mb-4 flex-row items-center justify-between">
        <View>
          <Text className="text-xl font-bold text-brand-fg">Sơ Đồ Bàn</Text>
          <Text className="text-xs text-brand-muted">
            {tables.length} bàn · Đồng bộ:{' '}
            {lastSyncAt ? new Date(lastSyncAt).toLocaleTimeString('vi-VN') : 'Local SQLite'}
          </Text>
        </View>
        <Pressable
          onPress={syncFromCloud}
          className="min-h-[44px] flex-row items-center gap-2 rounded-2xl bg-clay-card px-4 py-2.5 border border-clay-border active:opacity-80"
        >
          <RefreshCw size={16} color="#15803D" />
          <Text className="text-xs font-semibold text-brand-dark">Đồng bộ</Text>
        </Pressable>
      </View>

      {tables.length === 0 ? (
        <View className="flex-1 items-center justify-center rounded-3xl border border-clay-border bg-clay-card p-6">
          <Text className="text-base font-bold text-brand-fg">Chưa có dữ liệu bàn</Text>
          <Text className="mt-1 text-center text-sm text-brand-muted">
            Đăng nhập Supabase và bấm &quot;Đồng bộ&quot; để tải danh sách bàn từ hệ thống.
          </Text>
        </View>
      ) : (
        <FlatList
          key={numColumns}
          data={tables}
          numColumns={numColumns}
          keyExtractor={(item) => item.id}
          columnWrapperStyle={{ gap: 12 }}
          contentContainerStyle={{ gap: 12, paddingBottom: 24 }}
          renderItem={({ item }) => {
            const activeOrder = item.activeOrderId ? orders[item.activeOrderId] : null;
            const isOccupied = item.status === 'occupied';
            return (
              <Pressable
                className={`flex-1 rounded-3xl border p-4 active:opacity-85 ${
                  isOccupied
                    ? 'border-emerald-300 bg-emerald-50'
                    : 'border-clay-border bg-clay-card'
                }`}
              >
                <View className="flex-row items-center justify-between">
                  <Text className="text-base font-bold text-brand-fg">{item.name}</Text>
                  <View
                    className={`rounded-full px-2.5 py-0.5 ${
                      isOccupied ? 'bg-brand-primary' : 'bg-clay-inset'
                    }`}
                  >
                    <Text
                      className={`text-[11px] font-bold ${
                        isOccupied ? 'text-white' : 'text-brand-muted'
                      }`}
                    >
                      {isOccupied ? 'Đang phục vụ' : 'Trống'}
                    </Text>
                  </View>
                </View>

                <View className="mt-4 flex-row items-center justify-between">
                  <View className="flex-row items-center gap-1">
                    <Users size={14} color="#475569" />
                    <Text className="text-xs text-brand-muted">
                      {item.customerCount ?? 0}/{item.capacity ?? 4}
                    </Text>
                  </View>
                  {activeOrder && (
                    <Text className="text-sm font-bold text-brand-dark">
                      {formatCompactVND(activeOrder.total)}
                    </Text>
                  )}
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </View>
  );
}
