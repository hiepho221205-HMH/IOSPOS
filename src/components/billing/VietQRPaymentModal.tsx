import React from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { CheckCircle2, QrCode } from 'lucide-react-native';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { ClayButton } from '@/components/ui/ClayButton';
import { formatVND } from '@/utils/currency';
import { buildVietQRMemo, generateVietQRUrl } from '@/utils/vietqr';
import type { StoreSettings } from '@/types/pos';

interface VietQRPaymentModalProps {
  visible: boolean;
  amount: number;
  tableName: string;
  orderId: string;
  storeSettings: StoreSettings;
  onClose: () => void;
  onConfirmPaid: () => void;
}

export function VietQRPaymentModal({
  visible,
  amount,
  tableName,
  orderId,
  storeSettings,
  onClose,
  onConfirmPaid,
}: VietQRPaymentModalProps) {
  const bankCode = storeSettings.bankCode || 'MB';
  const bankName = storeSettings.bankName || bankCode;
  const accountNo = storeSettings.bankAccount || '0988776655';
  const accountName = (storeSettings.bankAccountName || 'QUAN CA PHE GOC').toUpperCase();
  const memo = buildVietQRMemo(tableName, orderId);

  const qrUrl = generateVietQRUrl({
    bankCode,
    accountNo,
    accountName,
    amount,
    description: memo,
    template: 'compact',
  });

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title="Thanh Toán VietQR"
      subtitle={`${tableName} · #${orderId.slice(-6)}`}
    >
      <View className="items-center">
        <View className="mb-4 items-center justify-center rounded-3xl border border-clay-border bg-white p-4">
          <Image
            source={{ uri: qrUrl }}
            style={{ width: 220, height: 220 }}
            resizeMode="contain"
          />
        </View>

        <Text className="text-2xl font-extrabold text-brand-primary">
          {formatVND(amount)}
        </Text>

        <View className="mt-4 w-full gap-2 rounded-2xl bg-clay-inset p-4">
          <View className="flex-row justify-between">
            <Text className="text-xs text-brand-muted">Ngân hàng</Text>
            <Text className="text-xs font-bold text-brand-fg">{bankName}</Text>
          </View>
          <View className="flex-row justify-between">
            <Text className="text-xs text-brand-muted">Số tài khoản</Text>
            <Text className="text-xs font-bold text-brand-fg">{accountNo}</Text>
          </View>
          <View className="flex-row justify-between">
            <Text className="text-xs text-brand-muted">Chủ tài khoản</Text>
            <Text className="text-xs font-bold text-brand-fg">{accountName}</Text>
          </View>
          <View className="flex-row justify-between">
            <Text className="text-xs text-brand-muted">Nội dung CK</Text>
            <Text className="text-xs font-bold text-brand-dark">{memo}</Text>
          </View>
        </View>

        <View className="mt-5 w-full flex-row gap-3">
          <ClayButton label="Đóng" variant="inset" onPress={onClose} className="flex-1" />
          <ClayButton
            label="Đã nhận tiền"
            variant="primary"
            icon={<CheckCircle2 size={18} color="#FFFFFF" />}
            onPress={onConfirmPaid}
            className="flex-1"
          />
        </View>

        <View className="mt-2 flex-row items-center gap-1">
          <QrCode size={12} color="#64748B" />
          <Text className="text-[11px] text-brand-muted">
            Quét bằng ứng dụng ngân hàng bất kỳ hỗ trợ Napas 247
          </Text>
        </View>
      </View>
    </ModalSheet>
  );
}
