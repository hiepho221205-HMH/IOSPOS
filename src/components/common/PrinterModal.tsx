import React from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { Bluetooth, Printer, RefreshCw, X } from 'lucide-react-native';
import { useBluetoothPrint } from '@/hooks/useBluetoothPrint';
import { usePos } from '@/store/PosContext';

interface Props {
  visible: boolean;
  onClose: () => void;
}

export function PrinterModal({ visible, onClose }: Props) {
  const { storeSettings } = usePos();
  const { status, devices, scan, connect, disconnect, printTest, retry } =
    useBluetoothPrint();

  const isScanning = status.state === 'scanning';
  const isConnected = status.state === 'connected' || status.state === 'printing';

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/40 md:items-center md:justify-center">
        <View className="w-full max-w-lg rounded-t-3xl bg-clay-card p-6 md:rounded-3xl">
          <View className="mb-4 flex-row items-center justify-between">
            <View className="flex-row items-center gap-2.5">
              <View className="h-10 w-10 items-center justify-center rounded-2xl bg-emerald-100">
                <Printer size={20} color="#15803D" />
              </View>
              <View>
                <Text className="text-lg font-bold text-brand-fg">
                  Máy In Nhiệt BLE
                </Text>
                <Text className="text-xs text-brand-muted">
                  Khổ giấy: {storeSettings.receiptPaperWidth} · ESC/POS không dấu
                </Text>
              </View>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              className="h-11 w-11 items-center justify-center rounded-full bg-clay-inset active:opacity-75"
            >
              <X size={20} color="#475569" />
            </Pressable>
          </View>

          {status.lastError && (
            <View className="mb-3 flex-row items-center justify-between rounded-2xl bg-red-50 p-3">
              <Text className="flex-1 text-xs text-brand-danger">{status.lastError}</Text>
              <Pressable onPress={retry} className="ml-2 rounded-xl bg-red-600 px-3 py-1.5">
                <Text className="text-xs font-semibold text-white">Thử lại</Text>
              </Pressable>
            </View>
          )}

          <View className="mb-4 flex-row gap-3">
            <Pressable
              onPress={scan}
              disabled={isScanning}
              className="min-h-[44px] flex-1 flex-row items-center justify-center gap-2 rounded-2xl bg-brand-primary px-4 py-3 active:opacity-85"
            >
              {isScanning ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <RefreshCw size={18} color="#FFFFFF" />
              )}
              <Text className="font-semibold text-white">
                {isScanning ? 'Đang quét...' : 'Quét máy in'}
              </Text>
            </Pressable>

            {isConnected && (
              <Pressable
                onPress={() => printTest(storeSettings.receiptPaperWidth)}
                className="min-h-[44px] flex-1 flex-row items-center justify-center gap-2 rounded-2xl bg-emerald-100 px-4 py-3 active:opacity-85"
              >
                <Printer size={18} color="#14532D" />
                <Text className="font-semibold text-brand-dark">In thử</Text>
              </Pressable>
            )}
          </View>

          {isConnected && (
            <View className="mb-4 flex-row items-center justify-between rounded-2xl bg-emerald-50 p-3.5">
              <View className="flex-1">
                <Text className="text-sm font-bold text-brand-dark">
                  {status.deviceName ?? 'Máy in BLE'}
                </Text>
                <Text className="text-xs text-brand-primary">Đang kết nối</Text>
              </View>
              <Pressable
                onPress={disconnect}
                className="min-h-[40px] justify-center rounded-xl bg-white px-3 py-2"
              >
                <Text className="text-xs font-semibold text-brand-danger">Ngắt kết nối</Text>
              </Pressable>
            </View>
          )}

          <ScrollView className="max-h-56">
            {devices.length === 0 ? (
              <View className="items-center py-6">
                <Bluetooth size={28} color="#94A3B8" />
                <Text className="mt-2 text-sm text-brand-muted">
                  Bấm &quot;Quét máy in&quot; để tìm thiết bị BLE xung quanh
                </Text>
              </View>
            ) : (
              devices.map((dev) => (
                <Pressable
                  key={dev.id}
                  onPress={() => connect(dev.id, dev.name)}
                  className="mb-2 min-h-[48px] flex-row items-center justify-between rounded-2xl bg-clay-inset px-4 py-3 active:opacity-80"
                >
                  <View className="flex-1">
                    <Text className="text-sm font-semibold text-brand-fg">{dev.name}</Text>
                    <Text className="text-xs text-brand-muted">{dev.id}</Text>
                  </View>
                  <Text className="text-xs font-bold text-brand-primary">Kết nối</Text>
                </Pressable>
              ))
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
