import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Bluetooth, BluetoothConnected, Printer } from 'lucide-react-native';
import type { BlePrinterStatus } from '@/utils/bluetoothPrinter';

interface Props {
  status: BlePrinterStatus;
  onPress: () => void;
}

export function BluetoothStatusBadge({ status, onPress }: Props) {
  const isConnected = status.state === 'connected' || status.state === 'printing';
  const isError = status.state === 'error';

  const bgClass = isConnected
    ? 'bg-emerald-100 border-emerald-300'
    : isError
      ? 'bg-red-100 border-red-300'
      : 'bg-clay-inset border-clay-border';

  const textClass = isConnected
    ? 'text-brand-dark'
    : isError
      ? 'text-brand-danger'
      : 'text-brand-muted';

  const label =
    status.state === 'printing'
      ? `Đang in (${status.queueLength})`
      : isConnected
        ? status.deviceName ?? 'Đã kết nối BLE'
        : isError
          ? 'Lỗi BLE'
          : 'Máy in BLE';

  return (
    <Pressable
      onPress={onPress}
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      accessibilityRole="button"
      accessibilityLabel="Quản lý máy in nhiệt Bluetooth"
      className={`min-h-[40px] flex-row items-center gap-2 rounded-full border px-3 py-1.5 active:opacity-80 ${bgClass}`}
    >
      <View>
        {status.state === 'printing' ? (
          <Printer size={16} color="#14532D" />
        ) : isConnected ? (
          <BluetoothConnected size={16} color="#15803D" />
        ) : (
          <Bluetooth size={16} color={isError ? '#DC2626' : '#475569'} />
        )}
      </View>
      <Text className={`text-xs font-semibold ${textClass}`} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}
