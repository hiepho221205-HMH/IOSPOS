import React, { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  Banknote,
  Combine,
  Lock,
  Printer,
  QrCode,
  Split,
  Unlock,
} from 'lucide-react-native';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { ClayButton } from '@/components/ui/ClayButton';
import { VietQRPaymentModal } from '@/components/billing/VietQRPaymentModal';
import { MergeTablesModal } from '@/components/billing/MergeTablesModal';
import { usePos } from '@/store/PosContext';
import { useBluetoothPrint } from '@/hooks/useBluetoothPrint';
import { formatVND } from '@/utils/currency';
import type { PosTable } from '@/types/pos';

const DISCOUNT_PRESETS = [0, 5, 10, 15, 20] as const;

interface BillCheckoutModalProps {
  visible: boolean;
  table: PosTable | null;
  onClose: () => void;
}

export function BillCheckoutModal({ visible, table, onClose }: BillCheckoutModalProps) {
  const {
    tables,
    orders,
    currentUser,
    currentRole,
    storeSettings,
    isTableBillingLocked,
    acquireBillingLock,
    releaseBillingLock,
    updateBillAdjustments,
    processPartialPayment,
    fullCheckout,
  } = usePos();
  const { printReceiptThermal } = useBluetoothPrint();

  const [surchargeInput, setSurchargeInput] = useState('0');
  const [splitMode, setSplitMode] = useState(false);
  const [splitCashInput, setSplitCashInput] = useState('');
  const [vietQrAmount, setVietQrAmount] = useState<number | null>(null);
  const [mergeVisible, setMergeVisible] = useState(false);
  const [processing, setProcessing] = useState(false);

  const liveTable = table ? tables.find((t) => t.id === table.id) ?? table : null;
  const order = liveTable?.activeOrderId ? orders[liveTable.activeOrderId] : null;

  const isLocked = isTableBillingLocked(liveTable);
  const isLockedByOther = Boolean(
    isLocked && liveTable?.billingLock?.lockedById !== currentUser?.id
  );
  const canForceUnlock = currentRole === 'admin' || currentRole === 'manager';

  useEffect(() => {
    if (!visible || !table?.id) return;
    acquireBillingLock(table.id);
    setSplitMode(false);
    setSplitCashInput('');
    return () => {
      releaseBillingLock(table.id);
    };
  }, [acquireBillingLock, releaseBillingLock, table?.id, visible]);

  useEffect(() => {
    if (order) {
      setSurchargeInput(String(order.surcharge ?? 0));
    }
  }, [order?.id, order?.surcharge]);

  if (!liveTable || !order) return null;

  const remaining =
    order.remainingAmount !== undefined ? order.remainingAmount : order.total;
  const parsedSplitCash = Math.max(0, Number(splitCashInput.replace(/\D/g, '')) || 0);
  const splitQrRemainder = Math.max(0, remaining - parsedSplitCash);

  const handleApplySurcharge = () => {
    const num = Math.max(0, Number(surchargeInput.replace(/\D/g, '')) || 0);
    updateBillAdjustments(liveTable.id, { surcharge: num });
  };

  const handleCashCheckout = async () => {
    setProcessing(true);
    const res = await fullCheckout(liveTable.id, 'cash');
    setProcessing(false);
    if (!res.success) {
      Alert.alert('Lỗi thanh toán', res.error ?? 'Không thể hoàn tất thanh toán');
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    onClose();
  };

  const handleConfirmVietQR = async () => {
    const amountPaid = vietQrAmount ?? remaining;
    setVietQrAmount(null);
    setProcessing(true);
    if (amountPaid < remaining) {
      const res = await processPartialPayment(liveTable.id, {
        method: 'vietqr',
        amount: amountPaid,
      });
      setProcessing(false);
      if (res.finalized) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        onClose();
      }
      return;
    }
    const res = await fullCheckout(liveTable.id, 'vietqr');
    setProcessing(false);
    if (!res.success) {
      Alert.alert('Lỗi thanh toán', res.error ?? 'Không thể hoàn tất thanh toán');
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    onClose();
  };

  const handleSplitConfirm = async () => {
    if (parsedSplitCash <= 0 || parsedSplitCash >= remaining) {
      Alert.alert(
        'Số tiền tách không hợp lệ',
        `Nhập số tiền mặt lớn hơn 0 và nhỏ hơn ${formatVND(remaining)}.`
      );
      return;
    }
    setProcessing(true);
    const res = await processPartialPayment(liveTable.id, {
      method: 'cash',
      amount: parsedSplitCash,
      note: 'Thanh toán tiền mặt (tách bill)',
    });
    setProcessing(false);
    if (!res.success) {
      Alert.alert('Lỗi thanh toán', res.error ?? 'Không thể ghi nhận tiền mặt');
      return;
    }
    setSplitCashInput('');
    setSplitMode(false);
    // Open VietQR for the remaining balance automatically
    setVietQrAmount(splitQrRemainder);
  };

  if (isLockedByOther) {
    return (
      <ModalSheet visible={visible} onClose={onClose} title="Bàn Đang Được Tính Tiền">
        <View className="items-center gap-4 py-4">
          <View className="h-14 w-14 items-center justify-center rounded-full bg-amber-100">
            <Lock size={28} color="#B45309" />
          </View>
          <Text className="text-center text-sm text-brand-fg">
            Bàn <Text className="font-bold">{liveTable.name}</Text> hiện đang được tính tiền bởi{' '}
            <Text className="font-bold">{liveTable.billingLock?.staffName}</Text>.
          </Text>
          <View className="w-full flex-row gap-3">
            <ClayButton label="Đóng" variant="inset" onPress={onClose} className="flex-1" />
            {canForceUnlock && (
              <ClayButton
                label="Mở khóa cưỡng chế"
                variant="amber"
                icon={<Unlock size={16} color="#92400E" />}
                onPress={() => {
                  releaseBillingLock(liveTable.id, true);
                  acquireBillingLock(liveTable.id);
                }}
                className="flex-1"
              />
            )}
          </View>
        </View>
      </ModalSheet>
    );
  }

  return (
    <>
      <ModalSheet
        visible={visible}
        onClose={onClose}
        title={`Thanh Toán · ${liveTable.name}`}
        subtitle={`Đơn #${order.id.slice(-6)} · ${order.items.length} dòng món`}
        maxWidthClass="max-w-xl"
      >
        <ScrollView className="max-h-[460px]" showsVerticalScrollIndicator={false}>
          {/* Discount % */}
          <View className="mb-4">
            <Text className="mb-2 text-xs font-bold uppercase text-brand-muted">
              Giảm giá (%)
            </Text>
            <View className="flex-row gap-2">
              {DISCOUNT_PRESETS.map((pct) => {
                const active = (order.discountPercent ?? 0) === pct;
                return (
                  <Pressable
                    key={pct}
                    onPress={() => updateBillAdjustments(liveTable.id, { discountPercent: pct })}
                    className={`min-h-[40px] flex-1 items-center justify-center rounded-2xl border ${
                      active
                        ? 'border-brand-primary bg-emerald-50'
                        : 'border-clay-border bg-clay-inset'
                    }`}
                  >
                    <Text
                      className={`text-xs font-bold ${
                        active ? 'text-brand-dark' : 'text-brand-fg'
                      }`}
                    >
                      {pct}%
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Surcharge */}
          <View className="mb-4">
            <Text className="mb-1.5 text-xs font-bold uppercase text-brand-muted">
              Phụ thu (VND)
            </Text>
            <View className="flex-row gap-2">
              <TextInput
                value={surchargeInput}
                onChangeText={setSurchargeInput}
                onEndEditing={handleApplySurcharge}
                keyboardType="number-pad"
                placeholder="0"
                className="min-h-[44px] flex-1 rounded-2xl bg-clay-inset px-4 text-sm font-semibold text-brand-fg"
              />
              <ClayButton label="Áp dụng" variant="inset" onPress={handleApplySurcharge} />
            </View>
          </View>

          {/* Summary Box */}
          <View className="mb-4 gap-1.5 rounded-2xl border border-clay-border bg-clay-bg p-4">
            <View className="flex-row justify-between">
              <Text className="text-xs text-brand-muted">Tạm tính</Text>
              <Text className="text-xs font-semibold text-brand-fg">
                {formatVND(order.subtotal ?? order.total)}
              </Text>
            </View>
            {(order.discountPercent ?? 0) > 0 && (
              <View className="flex-row justify-between">
                <Text className="text-xs text-brand-muted">
                  Giảm giá ({order.discountPercent}%)
                </Text>
                <Text className="text-xs font-semibold text-brand-danger">
                  -{formatVND(
                    Math.round((order.subtotal ?? order.total) * ((order.discountPercent ?? 0) / 100))
                  )}
                </Text>
              </View>
            )}
            {(order.surcharge ?? 0) > 0 && (
              <View className="flex-row justify-between">
                <Text className="text-xs text-brand-muted">Phụ thu</Text>
                <Text className="text-xs font-semibold text-brand-fg">
                  +{formatVND(order.surcharge ?? 0)}
                </Text>
              </View>
            )}
            {(order.paidAmount ?? 0) > 0 && (
              <View className="flex-row justify-between">
                <Text className="text-xs font-semibold text-emerald-700">Đã thanh toán</Text>
                <Text className="text-xs font-bold text-emerald-700">
                  -{formatVND(order.paidAmount ?? 0)}
                </Text>
              </View>
            )}
            <View className="mt-1 flex-row justify-between border-t border-clay-border pt-2">
              <Text className="text-sm font-bold text-brand-fg">Cần thanh toán</Text>
              <Text className="text-xl font-extrabold text-brand-primary">
                {formatVND(remaining)}
              </Text>
            </View>
          </View>

          {/* Split Payment Panel */}
          {splitMode && (
            <View className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
              <Text className="text-xs font-bold uppercase text-brand-dark">
                Tách thanh toán (Tiền mặt + VietQR)
              </Text>
              <TextInput
                value={splitCashInput}
                onChangeText={setSplitCashInput}
                keyboardType="number-pad"
                placeholder="Nhập số tiền mặt khách đưa..."
                placeholderTextColor="#64748B"
                className="mt-2 min-h-[44px] rounded-2xl bg-white px-4 text-sm font-bold text-brand-fg"
              />
              <Text className="mt-2 text-xs text-brand-muted">
                Còn lại chuyển VietQR:{' '}
                <Text className="font-bold text-brand-dark">
                  {formatVND(splitQrRemainder)}
                </Text>
              </Text>
              <ClayButton
                label={`Thu ${formatVND(parsedSplitCash)} tiền mặt & mở VietQR`}
                variant="primary"
                loading={processing}
                onPress={handleSplitConfirm}
                className="mt-3"
              />
            </View>
          )}
        </ScrollView>

        {/* Primary Checkout Actions */}
        <View className="mt-3 gap-2.5 border-t border-clay-border pt-3">
          <View className="flex-row gap-2.5">
            <ClayButton
              label={`Tiền mặt`}
              variant="primary"
              loading={processing}
              icon={<Banknote size={18} color="#FFFFFF" />}
              onPress={handleCashCheckout}
              className="flex-1"
            />
            <ClayButton
              label="VietQR"
              variant="secondary"
              loading={processing}
              icon={<QrCode size={18} color="#14532D" />}
              onPress={() => setVietQrAmount(remaining)}
              className="flex-1"
            />
          </View>

          <View className="flex-row gap-2">
            <ClayButton
              label={splitMode ? 'Đóng tách bill' : 'Tách Tiền mặt + QR'}
              variant="inset"
              icon={<Split size={15} color="#15803D" />}
              onPress={() => setSplitMode((v) => !v)}
              className="flex-1"
            />
            <ClayButton
              label="Gộp bàn"
              variant="inset"
              icon={<Combine size={15} color="#475569" />}
              onPress={() => setMergeVisible(true)}
            />
            <ClayButton
              label="In bill"
              variant="inset"
              icon={<Printer size={15} color="#475569" />}
              onPress={() => printReceiptThermal(order, storeSettings)}
            />
          </View>
        </View>
      </ModalSheet>

      <VietQRPaymentModal
        visible={vietQrAmount !== null}
        amount={vietQrAmount ?? remaining}
        tableName={liveTable.name}
        orderId={order.id}
        storeSettings={storeSettings}
        onClose={() => setVietQrAmount(null)}
        onConfirmPaid={handleConfirmVietQR}
      />

      <MergeTablesModal
        visible={mergeVisible}
        destinationTable={liveTable}
        onClose={() => setMergeVisible(false)}
      />
    </>
  );
}
