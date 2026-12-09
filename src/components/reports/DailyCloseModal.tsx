import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { CheckCircle2, Printer } from 'lucide-react-native';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { ClayButton } from '@/components/ui/ClayButton';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { usePos } from '@/store/PosContext';
import { useBluetoothPrint } from '@/hooks/useBluetoothPrint';
import { calculateDailySummary } from '@/utils/dailySettlement';
import { formatVND } from '@/utils/currency';
import { formatShortDate, getVietnamTodayString } from '@/utils/dateTime';

interface DailyCloseModalProps {
  visible: boolean;
  onClose: () => void;
}

export function DailyCloseModal({ visible, onClose }: DailyCloseModalProps) {
  const { orderHistory, dailyClosures, storeSettings, closeDailyRevenue } = usePos();
  const { printDailyCloseThermal } = useBluetoothPrint();
  const [saving, setSaving] = useState(false);

  const todayStr = getVietnamTodayString();
  const existingClosure = dailyClosures[todayStr];
  const liveSummary = calculateDailySummary(
    orderHistory,
    todayStr,
    Boolean(existingClosure)
  );

  const handleCloseDay = async () => {
    setSaving(true);
    await closeDailyRevenue(todayStr);
    setSaving(false);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  };

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title={`Chốt Doanh Thu · ${formatShortDate(todayStr)}`}
      subtitle={existingClosure ? 'Đã chốt sổ trong ngày' : 'Đang mở ca'}
      maxWidthClass="max-w-xl"
    >
      <ScrollView className="max-h-[440px]" showsVerticalScrollIndicator={false}>
        <View className="gap-3 pb-3">
          <View className="flex-row items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
            <View>
              <Text className="text-xs font-semibold text-brand-dark">Tổng doanh thu</Text>
              <Text className="mt-1 text-2xl font-extrabold text-brand-primary">
                {formatVND(liveSummary.totalRevenue)}
              </Text>
            </View>
            <StatusBadge
              label={existingClosure ? 'ĐÃ CHỐT SỔ' : 'CHƯA CHỐT'}
              tone={existingClosure ? 'green' : 'amber'}
            />
          </View>

          <View className="flex-row gap-2.5">
            <View className="flex-1 rounded-2xl bg-clay-inset p-3.5">
              <Text className="text-xs text-brand-muted">Tiền mặt</Text>
              <Text className="mt-0.5 text-base font-bold text-brand-fg">
                {formatVND(liveSummary.cashTotal)}
              </Text>
            </View>
            <View className="flex-1 rounded-2xl bg-clay-inset p-3.5">
              <Text className="text-xs text-brand-muted">VietQR</Text>
              <Text className="mt-0.5 text-base font-bold text-brand-fg">
                {formatVND(liveSummary.qrTotal)}
              </Text>
            </View>
          </View>

          <View className="flex-row gap-2.5">
            <View className="flex-1 rounded-2xl bg-clay-inset p-3.5">
              <Text className="text-xs text-brand-muted">Tổng số đơn</Text>
              <Text className="mt-0.5 text-base font-bold text-brand-fg">
                {liveSummary.totalOrders}
              </Text>
            </View>
            <View className="flex-1 rounded-2xl bg-clay-inset p-3.5">
              <Text className="text-xs text-brand-muted">TB / đơn</Text>
              <Text className="mt-0.5 text-base font-bold text-brand-fg">
                {formatVND(liveSummary.averageOrderValue)}
              </Text>
            </View>
          </View>

          {liveSummary.topProducts.length > 0 && (
            <View className="rounded-2xl border border-clay-border bg-clay-bg p-3.5">
              <Text className="mb-2 text-xs font-bold uppercase text-brand-muted">
                Top món bán chạy hôm nay
              </Text>
              <View className="gap-1.5">
                {liveSummary.topProducts.map((p, idx) => (
                  <View key={p.name} className="flex-row items-center justify-between">
                    <Text className="flex-1 text-sm font-semibold text-brand-fg" numberOfLines={1}>
                      {idx + 1}. {p.name}
                    </Text>
                    <Text className="text-xs font-bold text-brand-dark">
                      {p.quantity} ly · {formatVND(p.revenue)}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          )}
        </View>
      </ScrollView>

      <View className="mt-3 flex-row gap-3 border-t border-clay-border pt-3">
        <ClayButton
          label="In phiếu chốt ca"
          variant="inset"
          icon={<Printer size={16} color="#475569" />}
          onPress={() => printDailyCloseThermal(liveSummary, storeSettings)}
          className="flex-1"
        />
        <ClayButton
          label={existingClosure ? 'Cập nhật chốt sổ' : 'Xác nhận chốt ca'}
          variant="primary"
          loading={saving}
          icon={<CheckCircle2 size={16} color="#FFFFFF" />}
          onPress={handleCloseDay}
          className="flex-1"
        />
      </View>
    </ModalSheet>
  );
}
