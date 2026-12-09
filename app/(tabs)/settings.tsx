import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { LogOut, RefreshCw } from 'lucide-react-native';
import { usePos } from '@/store/PosContext';

export default function SettingsScreen() {
  const {
    currentUser,
    currentRole,
    storeSettings,
    outboxPendingCount,
    updateStoreSettings,
    replayOutboxQueue,
    signOut,
  } = usePos();

  return (
    <ScrollView className="flex-1 bg-clay-bg p-4">
      <View className="mb-4 rounded-3xl border border-clay-border bg-clay-card p-5">
        <Text className="text-lg font-bold text-brand-fg">Tài khoản &amp; Phân quyền</Text>
        <Text className="mt-1 text-sm text-brand-muted">
          {currentUser?.name} ({currentUser?.email}) · Role:{' '}
          <Text className="font-bold uppercase text-brand-primary">{currentRole}</Text>
        </Text>
      </View>

      <View className="mb-4 rounded-3xl border border-clay-border bg-clay-card p-5">
        <Text className="text-lg font-bold text-brand-fg">Cấu hình Máy In Nhiệt BLE</Text>
        <Text className="mt-1 text-xs text-brand-muted">
          Chọn khổ giấy mặc định cho ESC/POS (text_no_accents)
        </Text>
        <View className="mt-3 flex-row gap-3">
          {(['58mm', '80mm'] as const).map((w) => {
            const active = storeSettings.receiptPaperWidth === w;
            return (
              <Pressable
                key={w}
                onPress={() => updateStoreSettings({ receiptPaperWidth: w })}
                className={`min-h-[44px] flex-1 items-center justify-center rounded-2xl border px-4 py-2.5 ${
                  active
                    ? 'border-brand-primary bg-emerald-50'
                    : 'border-clay-border bg-clay-inset'
                }`}
              >
                <Text
                  className={`text-sm font-bold ${
                    active ? 'text-brand-dark' : 'text-brand-muted'
                  }`}
                >
                  Khổ {w} ({w === '58mm' ? '32 ký tự' : '48 ký tự'})
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View className="mb-4 rounded-3xl border border-clay-border bg-clay-card p-5">
        <Text className="text-lg font-bold text-brand-fg">SQLite Offline Outbox</Text>
        <Text className="mt-1 text-sm text-brand-muted">
          Đang chờ đồng bộ: {outboxPendingCount} tác vụ
        </Text>
        <Pressable
          onPress={replayOutboxQueue}
          className="mt-3 min-h-[44px] flex-row items-center justify-center gap-2 rounded-2xl bg-clay-inset px-4 py-3 active:opacity-80"
        >
          <RefreshCw size={16} color="#15803D" />
          <Text className="text-sm font-semibold text-brand-dark">Đẩy hàng đợi Outbox</Text>
        </Pressable>
      </View>

      <Pressable
        onPress={signOut}
        className="mb-8 min-h-[48px] flex-row items-center justify-center gap-2 rounded-2xl bg-red-50 border border-red-200 px-4 py-3.5 active:opacity-80"
      >
        <LogOut size={18} color="#DC2626" />
        <Text className="text-sm font-bold text-brand-danger">Đăng xuất</Text>
      </Pressable>
    </ScrollView>
  );
}
