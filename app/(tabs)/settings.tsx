import React, { useState } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import {
  ChefHat,
  Cloud,
  LogOut,
  Printer,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Store,
  Wifi,
} from 'lucide-react-native';
import { usePos } from '@/store/PosContext';
import { ClayButton } from '@/components/ui/ClayButton';
import { StatusBadge } from '@/components/ui/StatusBadge';
import {
  StoreConfigModals,
  type ConfigSectionKey,
} from '@/components/settings/StoreConfigModals';
import { StaffRbacModal } from '@/components/settings/StaffRbacModal';

export default function SettingsScreen() {
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;

  const {
    currentUser,
    currentRole,
    storeSettings,
    outboxPendingCount,
    canConfigureStore,
    canChangeUserRole,
    syncFromCloud,
    replayOutboxQueue,
    signOut,
  } = usePos();

  const [activeSection, setActiveSection] = useState<ConfigSectionKey>(null);
  const [rbacVisible, setRbacVisible] = useState(false);

  const hubCards = [
    {
      key: 'storeInfo' as const,
      title: 'Thông Tin Quán',
      subtitle: storeSettings.storeName,
      icon: Store,
      enabled: canConfigureStore,
    },
    {
      key: 'receipt' as const,
      title: 'Hóa Đơn & Máy In BLE',
      subtitle: `Khổ ${storeSettings.receiptPaperWidth} · ${
        storeSettings.thermalPrintMode === 'graphic_accents' ? 'Raster' : 'ESC/POS'
      }`,
      icon: Printer,
      enabled: true,
    },
    {
      key: 'kitchen' as const,
      title: 'Phiếu Pha Chế',
      subtitle:
        storeSettings.kitchenTicketPromptOnSave !== false
          ? 'Hỏi in khi lưu đơn'
          : 'Tắt hỏi in tự động',
      icon: ChefHat,
      enabled: canConfigureStore,
    },
    {
      key: 'wifi' as const,
      title: 'WiFi Quán',
      subtitle: storeSettings.wifiOnReceipt
        ? `Hiện trên bill (${storeSettings.wifiPassword || 'Chưa đặt'})`
        : 'Đang ẩn trên hóa đơn',
      icon: Wifi,
      enabled: canConfigureStore,
    },
    {
      key: 'vietqr' as const,
      title: 'Thanh Toán VietQR',
      subtitle: `${storeSettings.bankCode || 'MB'} · ${
        storeSettings.bankAccount || 'Chưa cấu hình'
      }`,
      icon: QrCode,
      enabled: canConfigureStore,
    },
  ].filter((c) => c.enabled);

  return (
    <ScrollView className="flex-1 bg-clay-bg p-4" contentContainerStyle={{ paddingBottom: 32 }}>
      {/* Profile Header */}
      <View className="mb-4 flex-row items-center justify-between rounded-3xl border border-clay-border bg-clay-card p-5">
        <View className="flex-1 pr-3">
          <Text className="text-lg font-bold text-brand-fg">
            {currentUser?.name ?? 'Nhân viên'}
          </Text>
          <Text className="mt-0.5 text-xs text-brand-muted">{currentUser?.email}</Text>
        </View>
        <StatusBadge label={currentRole.toUpperCase()} tone="green" />
      </View>

      {/* Settings Hub Cards */}
      <Text className="mb-2.5 px-1 text-xs font-bold uppercase text-brand-muted">
        Cấu hình hệ thống
      </Text>
      <View className="mb-4 flex-row flex-wrap gap-3">
        {hubCards.map((card) => {
          const Icon = card.icon;
          return (
            <Pressable
              key={card.key}
              onPress={() => setActiveSection(card.key)}
              style={{ width: isTablet ? '48.5%' : '100%' }}
              className="min-h-[76px] flex-row items-center gap-3.5 rounded-3xl border border-clay-border bg-clay-card p-4 active:opacity-85"
            >
              <View className="h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100">
                <Icon size={20} color="#15803D" />
              </View>
              <View className="flex-1">
                <Text className="text-sm font-bold text-brand-fg">{card.title}</Text>
                <Text className="mt-0.5 text-xs text-brand-muted" numberOfLines={1}>
                  {card.subtitle}
                </Text>
              </View>
            </Pressable>
          );
        })}

        {/* Admin-only RBAC Card */}
        {canChangeUserRole && (
          <Pressable
            onPress={() => setRbacVisible(true)}
            style={{ width: isTablet ? '48.5%' : '100%' }}
            className="min-h-[76px] flex-row items-center gap-3.5 rounded-3xl border border-sky-200 bg-sky-50/70 p-4 active:opacity-85"
          >
            <View className="h-11 w-11 items-center justify-center rounded-2xl bg-sky-100">
              <ShieldCheck size={20} color="#0369A1" />
            </View>
            <View className="flex-1">
              <Text className="text-sm font-bold text-sky-950">Nhân Sự &amp; Phân Quyền</Text>
              <Text className="mt-0.5 text-xs text-sky-800">
                Đổi role, khóa/mở khóa tài khoản nhân viên
              </Text>
            </View>
          </Pressable>
        )}
      </View>

      {/* Cloud & SQLite Outbox Card */}
      <View className="mb-5 rounded-3xl border border-clay-border bg-clay-card p-5">
        <View className="flex-row items-center gap-2.5">
          <Cloud size={18} color="#15803D" />
          <Text className="text-base font-bold text-brand-fg">
            Đồng Bộ Cloud &amp; SQLite Outbox
          </Text>
        </View>
        <Text className="mt-1 text-xs text-brand-muted">
          Tác vụ offline đang chờ đồng bộ: {outboxPendingCount}
        </Text>
        <View className="mt-3 flex-row gap-2.5">
          <ClayButton
            label="Tải lại từ Cloud"
            variant="inset"
            icon={<RefreshCw size={15} color="#15803D" />}
            onPress={syncFromCloud}
            className="flex-1"
          />
          <ClayButton
            label="Đẩy Outbox"
            variant="secondary"
            onPress={replayOutboxQueue}
            className="flex-1"
          />
        </View>
      </View>

      <ClayButton
        label="Đăng xuất"
        variant="danger"
        icon={<LogOut size={18} color="#DC2626" />}
        onPress={signOut}
      />

      <StoreConfigModals
        section={activeSection}
        onClose={() => setActiveSection(null)}
      />

      <StaffRbacModal visible={rbacVisible} onClose={() => setRbacVisible(false)} />
    </ScrollView>
  );
}
