import React, { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Banknote, QrCode } from 'lucide-react-native';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { ClayButton } from '@/components/ui/ClayButton';
import { VietQRPaymentModal } from '@/components/billing/VietQRPaymentModal';
import { usePos } from '@/store/PosContext';
import { formatVND } from '@/utils/currency';
import { formatShortDate } from '@/utils/dateTime';
import type { PosOrder } from '@/types/pos';

interface HistoricalPaymentModalProps {
  visible: boolean;
  order: PosOrder | null;
  onClose: () => void;
}

export function HistoricalPaymentModal({
  visible,
  order,
  onClose,
}: HistoricalPaymentModalProps) {
  const { storeSettings, processHistoricalPayment } = usePos();
  const [processing, setProcessing] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);

  if (!order) return null;

  const amount =
    order.remainingAmount && order.remainingAmount > 0
      ? order.remainingAmount
      : order.total;

  const handleSettle = async (method: 'cash' | 'vietqr') => {
    setProcessing(true);
    const res = await processHistoricalPayment({
      orderId: order.id,
      paymentMethod: method,
      amount,
    });
    setProcessing(false);
    if (!res.success) {
      Alert.alert('Không thể thu tiền', res.error ?? 'Đã xảy ra lỗi');
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setQrOpen(false);
    onClose();
  };

  return (
    <>
      <ModalSheet
        visible={visible}
        onClose={onClose}
        title="Thu Tiền Đơn Ngày Cũ"
        subtitle={`${order.tableName || order.tableId} · #${order.id.slice(-6)}`}
      >
        <View className="gap-4">
          <View className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
            <Text className="text-xs font-semibold text-amber-900">
              Đơn tạo ngày:{' '}
              {order.businessDate ? formatShortDate(order.businessDate) : 'Ngày cũ'}
            </Text>
            <Text className="mt-1 text-xs text-amber-800">
              Doanh thu sẽ được ghi nhận vào ngày thực thu hôm nay, không làm ảnh hưởng sơ đồ bàn hiện tại.
            </Text>
            <Text className="mt-2 text-2xl font-extrabold text-brand-primary">
              {formatVND(amount)}
            </Text>
          </View>

          <View className="flex-row gap-3">
            <ClayButton
              label="Tiền mặt"
              variant="primary"
              loading={processing}
              icon={<Banknote size={18} color="#FFFFFF" />}
              onPress={() => handleSettle('cash')}
              className="flex-1"
            />
            <ClayButton
              label="VietQR"
              variant="secondary"
              loading={processing}
              icon={<QrCode size={18} color="#14532D" />}
              onPress={() => setQrOpen(true)}
              className="flex-1"
            />
          </View>
        </View>
      </ModalSheet>

      <VietQRPaymentModal
        visible={qrOpen}
        amount={amount}
        tableName={order.tableName || order.tableId}
        orderId={order.id}
        storeSettings={storeSettings}
        onClose={() => setQrOpen(false)}
        onConfirmPaid={() => handleSettle('vietqr')}
      />
    </>
  );
}
