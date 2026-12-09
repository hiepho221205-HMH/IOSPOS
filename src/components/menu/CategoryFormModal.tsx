import React, { useEffect, useState } from 'react';
import { Alert, Text, TextInput, View } from 'react-native';
import { Trash2 } from 'lucide-react-native';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { ClayButton } from '@/components/ui/ClayButton';
import { usePos } from '@/store/PosContext';
import type { PosCategory } from '@/types/pos';

interface CategoryFormModalProps {
  visible: boolean;
  editingCategory: PosCategory | null;
  onClose: () => void;
}

export function CategoryFormModal({
  visible,
  editingCategory,
  onClose,
}: CategoryFormModalProps) {
  const { addCategory, updateCategory, deleteCategory } = usePos();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setName(editingCategory?.name ?? '');
      setError(null);
    }
  }, [editingCategory, visible]);

  const handleSave = async () => {
    const res = editingCategory
      ? await updateCategory(editingCategory.id, { name })
      : await addCategory({ name });
    if (!res.success) {
      setError(res.error ?? 'Không thể lưu danh mục');
      return;
    }
    onClose();
  };

  const handleDelete = () => {
    if (!editingCategory) return;
    Alert.alert(
      'Xóa danh mục',
      `Xóa danh mục "${editingCategory.name}"? Các món thuộc mục này sẽ được chuyển sang danh mục còn lại.`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa',
          style: 'destructive',
          onPress: async () => {
            await deleteCategory(editingCategory.id);
            onClose();
          },
        },
      ]
    );
  };

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title={editingCategory ? 'Sửa Danh Mục' : 'Thêm Danh Mục Mới'}
    >
      <View className="gap-4">
        <View>
          <Text className="mb-1.5 text-xs font-semibold text-brand-muted">Tên danh mục</Text>
          <TextInput
            value={name}
            onChangeText={(t) => {
              setName(t);
              setError(null);
            }}
            placeholder="Ví dụ: Cà phê, Trà trái cây..."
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
          <ClayButton
            label={editingCategory ? 'Cập nhật' : 'Thêm mới'}
            variant="primary"
            onPress={handleSave}
            className="flex-1"
          />
        </View>

        {editingCategory && (
          <ClayButton
            label="Xóa danh mục này"
            variant="danger"
            icon={<Trash2 size={16} color="#DC2626" />}
            onPress={handleDelete}
          />
        )}
      </View>
    </ModalSheet>
  );
}
