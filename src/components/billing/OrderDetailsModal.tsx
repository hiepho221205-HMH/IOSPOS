import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { CreditCard, Plus, Printer } from 'lucide-react-native';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { ClayButton } from '@/components/ui/ClayButton';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { usePos } from '@/store/PosContext';
import { useBluetoothPrint } from '@/hooks/useBluetoothPrint';
import { formatVND } from '@/utils/currency';
import { formatVietnamTime } from '@/utils/dateTime';
import type { PosOrder, PosTable } from '@/types/pos';

interface OrderDetailsModalProps {
  visible: boolean;
  table: PosTable | null;
  order: PosOrder | null;
  onClose: () => void;
  onAddMoreItems: (table: PosTable) => void;
  onOpenCheckout: (table: PosTable) => void;
}

export function OrderDetailsModal({
  visible,
  table,
  order,
  onClose,
  onAddMoreItems,
  onOpenCheckout,
}: OrderDetailsModalProps) {
  const { currentRole, storeSettings, markOrderItemsPrinted } = usePos();
  const { printKitchenTicketThermal } = useBluetoothPrint();

  if (!table || !order) return null;

  const isBarista = currentRole === 'barista';

  const handlePrintAllKitchen = async () => {
    printKitchenTicketThermal({
      tableName: table.name,
      orderId: order.id,
      items: order.items,
      scope: 'all',
      paperWidth: storeSettings.receiptPaperWidth,
    });
    await markOrderItemsPrinted(order.id);
  };

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title={`Chi tiết · ${table.name}`}
      subtitle={`Đơn #${order.id.slice(-6)} · Tạo lúc ${formatVietnamTime(order.createdAt)}`}
    >
      <View className="mb-3 flex-row items-center justify-between">
        <StatusBadge
          label={order.baristaStatus === 'completed' ? 'ĐÃ PHA CHẾ' : 'ĐANG PHỤC VỤ'}
          tone={order.baristaStatus === 'completed' ? 'amber' : 'green'}
        />
        <Text className="text-base font-extrabold text-brand-dark">
          {formatVND(order.total)}
        </Text>
      </View>

      <ScrollView className="max-h-72" showsVerticalScrollIndicator={false}>
        <View className="gap-2 pb-2">
          {order.items.map((it, idx) => (
            <View
              key={it.cartItemId ?? `${it.id}-${idx}`}
              className="rounded-2xl border border-clay-border bg-clay-bg p-3"
            >
              <View className="flex-row items-start justify-between">
                <View className="flex-1 pr-2">
                  <Text className="text-sm font-bold text-brand-fg">
                    {it.quantity}x {it.name}
                    {it.sizeName && it.sizeName !== 'Mặc định' ? ` (${it.sizeName})` : ''}
                  </Text>
                  {it.toppings?.map((tp, tIdx) => (
                    <Text key={`${tp.name}-${tIdx}`} className="text-xs text-brand-muted">
                      + {(tp.quantity ?? 1) > 1 ? `${tp.quantity}x ` : ''}
                      {tp.name}
                    </Text>
                  ))}
                  {it.notes || it.note ? (
                    <Text className="mt-0.5 text-xs italic text-amber-800">
                      * {it.notes || it.note}
                    </Text>
                  ) : null}
                </View>
                <Text className="text-sm font-bold text-brand-dark">
                  {formatVND(it.lineTotal ?? it.basePrice * it.quantity)}
                </Text>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>

      <View className="mt-4 gap-2.5 border-t border-clay-border pt-3">
        {!isBarista && (
          <View className="flex-row gap-2.5">
            <ClayButton
              label="Gọi thêm"
              variant="secondary"
              icon={<Plus size={16} color="#14532D" />}
              onPress={() => {
                onClose();
                onAddMoreItems(table);
              }}
              className="flex-1"
            />
            <ClayButton
              label="Thanh toán"
              variant="primary"
              icon={<CreditCard size={16} color="#FFFFFF" />}
              onPress={() => {
                onClose();
                onOpenCheckout(table);
              }}
              className="flex-1"
            />
          </View>
        )}

        <ClayButton
          label="In lại phiếu pha chế (BLE)"
          variant="inset"
          icon={<Printer size={16} color="#475569" />}
          onPress={handlePrintAllKitchen}
        />
      </View>
    </ModalSheet>
  );
}
