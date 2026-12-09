import React, { useEffect, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { ClayButton } from '@/components/ui/ClayButton';
import { usePos } from '@/store/PosContext';

interface AddEditTableModalProps {
  visible: boolean;
  onClose: () => void;
}

export function AddEditTableModal({ visible, onClose }: AddEditTableModalProps) {
  const { tables, addTable } = usePos();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setName(`Bàn ${String(tables.length + 1).padStart(2, '0')}`);
      setError(null);
    }
  }, [tables.length, visible]);

  const handleSubmit = async () => {
    const res = await addTable(name);
    if (!res.success) {
      setError(res.error ?? 'Không thể thêm bàn');
      return;
    }
    onClose();
  };

  return (
    <ModalSheet visible={visible} onClose={onClose} title="Thêm Bàn Mới">
      <View className="gap-4">
        <View>
          <Text className="mb-1.5 text-xs font-semibold text-brand-muted">
            Tên hoặc số bàn
          </Text>
          <TextInput
            value={name}
            onChangeText={(t) => {
              setName(t);
              setError(null);
            }}
            placeholder="Ví dụ: Bàn 05"
            placeholderTextColor="#94A3B8"
            autoFocus
            className="min-h-[48px] rounded-2xl bg-clay-inset px-4 py-3 text-base text-brand-fg"
          />
          {error ? (
            <Text className="mt-1.5 text-xs font-medium text-brand-danger">{error}</Text>
          ) : null}
        </View>

        <View className="flex-row gap-3">
          <ClayButton label="Hủy" variant="inset" onPress={onClose} className="flex-1" />
          <ClayButton label="Thêm bàn" variant="primary" onPress={handleSubmit} className="flex-1" />
        </View>
      </View>
    </ModalSheet>
  );
}
