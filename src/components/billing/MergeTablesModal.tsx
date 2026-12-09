import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { Combine } from 'lucide-react-native';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { ClayButton } from '@/components/ui/ClayButton';
import { usePos } from '@/store/PosContext';
import { formatVND } from '@/utils/currency';
import type { PosTable } from '@/types/pos';

interface MergeTablesModalProps {
  visible: boolean;
  destinationTable: PosTable | null;
  onClose: () => void;
}

export function MergeTablesModal({
  visible,
  destinationTable,
  onClose,
}: MergeTablesModalProps) {
  const { tables, orders, mergeTables } = usePos();
  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(null);
  const [merging, setMerging] = useState(false);

  if (!destinationTable) return null;

  const destOrder = destinationTable.activeOrderId
    ? orders[destinationTable.activeOrderId]
    : null;
  const candidateSources = tables.filter(
    (t) =>
      t.id !== destinationTable.id &&
      t.status === 'occupied' &&
      Boolean(t.activeOrderId && orders[t.activeOrderId])
  );

  const selectedSource = candidateSources.find((t) => t.id === selectedSourceId);
  const sourceOrder = selectedSource?.activeOrderId
    ? orders[selectedSource.activeOrderId]
    : null;

  const handleConfirmMerge = async () => {
    if (!selectedSourceId) return;
    setMerging(true);
    const res = await mergeTables(selectedSourceId, destinationTable.id);
    setMerging(false);
    if (!res.success) {
      Alert.alert('Không thể gộp bàn', res.error ?? 'Đã xảy ra lỗi');
      return;
    }
    setSelectedSourceId(null);
    onClose();
  };

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title={`Gộp bàn vào ${destinationTable.name}`}
      subtitle="Chọn bàn đang phục vụ để chuyển toàn bộ món sang bàn này"
    >
      <ScrollView className="max-h-64">
        {candidateSources.length === 0 ? (
          <View className="items-center py-8">
            <Text className="text-sm text-brand-muted">
              Không có bàn nào khác đang phục vụ để gộp.
            </Text>
          </View>
        ) : (
          <View className="gap-2">
            {candidateSources.map((src) => {
              const ord = src.activeOrderId ? orders[src.activeOrderId] : null;
              const active = selectedSourceId === src.id;
              return (
                <Pressable
                  key={src.id}
                  onPress={() => setSelectedSourceId(src.id)}
                  className={`min-h-[52px] flex-row items-center justify-between rounded-2xl border px-4 py-3 ${
                    active
                      ? 'border-brand-primary bg-emerald-50'
                      : 'border-clay-border bg-clay-inset'
                  }`}
                >
                  <View>
                    <Text className="text-sm font-bold text-brand-fg">{src.name}</Text>
                    <Text className="text-xs text-brand-muted">
                      {ord?.items.length ?? 0} dòng món
                    </Text>
                  </View>
                  <Text className="text-sm font-extrabold text-brand-dark">
                    {formatVND(ord?.total ?? 0)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>

      {selectedSource && sourceOrder && destOrder ? (
        <View className="mt-4 rounded-2xl bg-amber-50 p-3.5 border border-amber-200">
          <Text className="text-xs font-semibold text-amber-900">
            Sau khi gộp: {selectedSource.name} sẽ trở thành bàn TRỐNG.
          </Text>
          <Text className="mt-1 text-sm font-bold text-brand-dark">
            Tổng tạm tính mới: {formatVND(destOrder.total + sourceOrder.total)}
          </Text>
        </View>
      ) : null}

      <View className="mt-4 flex-row gap-3">
        <ClayButton label="Hủy" variant="inset" onPress={onClose} className="flex-1" />
        <ClayButton
          label="Xác nhận gộp"
          variant="primary"
          loading={merging}
          disabled={!selectedSourceId}
          icon={<Combine size={16} color="#FFFFFF" />}
          onPress={handleConfirmMerge}
          className="flex-1"
        />
      </View>
    </ModalSheet>
  );
}
