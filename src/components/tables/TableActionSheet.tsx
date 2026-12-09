import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import {
  ArrowRightLeft,
  Combine,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react-native';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { ClayButton } from '@/components/ui/ClayButton';
import { usePos } from '@/store/PosContext';
import type { PosTable } from '@/types/pos';

type SheetMode = 'menu' | 'transfer' | 'merge' | 'rename';

interface TableActionSheetProps {
  visible: boolean;
  table: PosTable | null;
  onClose: () => void;
  onOpenOrder: (table: PosTable) => void;
}

export function TableActionSheet({
  visible,
  table,
  onClose,
  onOpenOrder,
}: TableActionSheetProps) {
  const {
    tables,
    orders,
    transferTable,
    mergeTables,
    updateTable,
    deleteTable,
  } = usePos();
  const [mode, setMode] = useState<SheetMode>('menu');
  const [renameText, setRenameText] = useState('');

  if (!table) return null;

  const isOccupied = Boolean(table.activeOrderId && orders[table.activeOrderId]);
  const emptyTables = tables.filter((t) => t.id !== table.id && t.status === 'empty' && !t.activeOrderId);
  const otherOccupiedTables = tables.filter(
    (t) => t.id !== table.id && t.status === 'occupied' && Boolean(t.activeOrderId && orders[t.activeOrderId])
  );

  const resetAndClose = () => {
    setMode('menu');
    onClose();
  };

  const handleTransfer = async (toTableId: string) => {
    const res = await transferTable(table.id, toTableId);
    if (!res.success) {
      Alert.alert('Không thể chuyển bàn', res.error ?? 'Đã xảy ra lỗi');
      return;
    }
    resetAndClose();
  };

  const handleMerge = async (targetTableId: string) => {
    const res = await mergeTables(table.id, targetTableId);
    if (!res.success) {
      Alert.alert('Không thể gộp bàn', res.error ?? 'Đã xảy ra lỗi');
      return;
    }
    resetAndClose();
  };

  const handleSaveRename = async () => {
    const trimmed = renameText.trim();
    if (!trimmed) return;
    const res = await updateTable(table.id, { name: trimmed });
    if (!res.success) {
      Alert.alert('Lỗi đổi tên', res.error ?? 'Không thể đổi tên bàn');
      return;
    }
    resetAndClose();
  };

  const handleConfirmDeleteTable = () => {
    Alert.alert(
      'Xóa bàn',
      `Bạn chắc chắn muốn xóa ${table.name}?`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa',
          style: 'destructive',
          onPress: async () => {
            const res = await deleteTable(table.id);
            if (!res.success) {
              Alert.alert('Không thể xóa', res.error ?? 'Đã xảy ra lỗi');
              return;
            }
            resetAndClose();
          },
        },
      ]
    );
  };

  return (
    <ModalSheet
      visible={visible}
      onClose={resetAndClose}
      title={table.name}
      subtitle={
        mode === 'menu'
          ? isOccupied
            ? 'Tùy chọn bàn đang phục vụ'
            : 'Tùy chọn bàn trống'
          : mode === 'transfer'
            ? 'Chọn bàn trống để chuyển sang'
            : mode === 'merge'
              ? 'Chọn bàn đang có khách để gộp vào'
              : 'Đổi tên bàn'
      }
    >
      {mode === 'menu' && (
        <View className="gap-2.5">
          <ClayButton
            label={isOccupied ? 'Gọi thêm món' : 'Mở bàn & Gọi món'}
            variant="primary"
            icon={<Plus size={18} color="#FFFFFF" />}
            onPress={() => {
              resetAndClose();
              onOpenOrder(table);
            }}
          />

          {isOccupied && (
            <>
              <ClayButton
                label={`Chuyển sang bàn trống (${emptyTables.length})`}
                variant="inset"
                disabled={emptyTables.length === 0}
                icon={<ArrowRightLeft size={18} color="#15803D" />}
                onPress={() => setMode('transfer')}
              />
              <ClayButton
                label={`Gộp vào bàn khác (${otherOccupiedTables.length})`}
                variant="inset"
                disabled={otherOccupiedTables.length === 0}
                icon={<Combine size={18} color="#15803D" />}
                onPress={() => setMode('merge')}
              />
            </>
          )}

          <ClayButton
            label="Đổi tên bàn"
            variant="inset"
            icon={<Pencil size={18} color="#475569" />}
            onPress={() => {
              setRenameText(table.name);
              setMode('rename');
            }}
          />

          {!isOccupied && (
            <ClayButton
              label="Xóa bàn này"
              variant="danger"
              icon={<Trash2 size={18} color="#DC2626" />}
              onPress={handleConfirmDeleteTable}
            />
          )}
        </View>
      )}

      {mode === 'transfer' && (
        <View>
          <ScrollView className="max-h-64">
            <View className="flex-row flex-wrap gap-2">
              {emptyTables.map((t) => (
                <Pressable
                  key={t.id}
                  onPress={() => handleTransfer(t.id)}
                  className="min-h-[46px] min-w-[30%] flex-1 items-center justify-center rounded-2xl border border-clay-border bg-clay-inset px-3 py-3 active:bg-emerald-100"
                >
                  <Text className="text-sm font-bold text-brand-fg">{t.name}</Text>
                </Pressable>
              ))}
            </View>
          </ScrollView>
          <ClayButton
            label="Quay lại"
            variant="ghost"
            onPress={() => setMode('menu')}
            className="mt-3"
          />
        </View>
      )}

      {mode === 'merge' && (
        <View>
          <ScrollView className="max-h-64">
            <View className="gap-2">
              {otherOccupiedTables.map((t) => (
                <Pressable
                  key={t.id}
                  onPress={() => handleMerge(t.id)}
                  className="min-h-[48px] flex-row items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 active:opacity-80"
                >
                  <Text className="text-sm font-bold text-brand-dark">{t.name}</Text>
                  <Text className="text-xs font-semibold text-brand-primary">
                    Gộp vào bàn này
                  </Text>
                </Pressable>
              ))}
            </View>
          </ScrollView>
          <ClayButton
            label="Quay lại"
            variant="ghost"
            onPress={() => setMode('menu')}
            className="mt-3"
          />
        </View>
      )}

      {mode === 'rename' && (
        <View className="gap-4">
          <TextInput
            value={renameText}
            onChangeText={setRenameText}
            placeholder="Nhập tên bàn mới..."
            placeholderTextColor="#94A3B8"
            autoFocus
            className="min-h-[48px] rounded-2xl bg-clay-inset px-4 py-3 text-base text-brand-fg"
          />
          <View className="flex-row gap-3">
            <ClayButton
              label="Hủy"
              variant="inset"
              onPress={() => setMode('menu')}
              className="flex-1"
            />
            <ClayButton
              label="Lưu tên"
              variant="primary"
              onPress={handleSaveRename}
              className="flex-1"
            />
          </View>
        </View>
      )}
    </ModalSheet>
  );
}
