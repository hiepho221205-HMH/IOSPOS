import React from 'react';
import { Text, View } from 'react-native';
import { Printer } from 'lucide-react-native';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { ClayButton } from '@/components/ui/ClayButton';

interface SaveOrderPrintPromptModalProps {
  visible: boolean;
  tableName: string;
  newItemsCount: number;
  isAdditional: boolean;
  onPrintNew: () => void;
  onPrintAll: () => void;
  onSkip: () => void;
}

export function SaveOrderPrintPromptModal({
  visible,
  tableName,
  newItemsCount,
  isAdditional,
  onPrintNew,
  onPrintAll,
  onSkip,
}: SaveOrderPrintPromptModalProps) {
  return (
    <ModalSheet
      visible={visible}
      onClose={onSkip}
      title="Đã lưu đơn hàng"
      subtitle={`${tableName} · Có ${newItemsCount} món mới cần pha chế`}
    >
      <View className="gap-3">
        <Text className="text-sm text-brand-muted">
          Bạn có muốn gửi phiếu pha chế tới máy in nhiệt BLE ngay bây giờ không?
        </Text>

        <ClayButton
          label={isAdditional ? `In chỉ món mới (${newItemsCount})` : 'In phiếu pha chế (BLE)'}
          variant="primary"
          icon={<Printer size={18} color="#FFFFFF" />}
          onPress={onPrintNew}
        />

        {isAdditional && (
          <ClayButton
            label="In toàn bộ các món trên bàn"
            variant="secondary"
            icon={<Printer size={18} color="#14532D" />}
            onPress={onPrintAll}
          />
        )}

        <ClayButton label="Bỏ qua & Quay lại sơ đồ bàn" variant="inset" onPress={onSkip} />
      </View>
    </ModalSheet>
  );
}
