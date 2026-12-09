import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react-native';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { ClayButton } from '@/components/ui/ClayButton';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { usePos } from '@/store/PosContext';
import { formatVND } from '@/utils/currency';
import type { PosTopping } from '@/types/pos';

type ToppingTab = 'all' | 'global' | 'specific';

interface ToppingManagerModalProps {
  visible: boolean;
  onClose: () => void;
}

export function ToppingManagerModal({ visible, onClose }: ToppingManagerModalProps) {
  const {
    toppings,
    addToppingItem,
    updateToppingItem,
    deleteToppingItem,
    toggleToppingStock,
  } = usePos();

  const [filterTab, setFilterTab] = useState<ToppingTab>('all');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<PosTopping | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  const [name, setName] = useState('');
  const [priceStr, setPriceStr] = useState('');
  const [isGlobal, setIsGlobal] = useState(true);
  const [inStock, setInStock] = useState(true);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return toppings.filter((tp) => {
      if (filterTab === 'global' && !tp.isGlobal) return false;
      if (filterTab === 'specific' && tp.isGlobal) return false;
      if (q && !tp.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [filterTab, search, toppings]);

  const openAdd = () => {
    setEditing(null);
    setName('');
    setPriceStr('7000');
    setIsGlobal(true);
    setInStock(true);
    setFormOpen(true);
  };

  const openEdit = (tp: PosTopping) => {
    setEditing(tp);
    setName(tp.name);
    setPriceStr(String(tp.price));
    setIsGlobal(Boolean(tp.isGlobal));
    setInStock(tp.inStock !== false);
    setFormOpen(true);
  };

  const handleSave = async () => {
    const price = Math.max(0, Number(priceStr.replace(/\D/g, '')) || 0);
    const res = editing
      ? await updateToppingItem(editing.id, { name, price, isGlobal, inStock })
      : await addToppingItem({ name, price, isGlobal, inStock });
    if (!res.success) {
      Alert.alert('Lỗi', res.error ?? 'Không thể lưu topping');
      return;
    }
    setFormOpen(false);
  };

  const handleDelete = (tp: PosTopping) => {
    Alert.alert('Xóa topping', `Xóa "${tp.name}" khỏi hệ thống?`, [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xóa',
        style: 'destructive',
        onPress: () => deleteToppingItem(tp.id),
      },
    ]);
  };

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title="Quản Lý Topping"
      subtitle={`${toppings.length} topping đang có`}
      maxWidthClass="max-w-xl"
    >
      {formOpen ? (
        <View className="gap-3.5">
          <Text className="text-sm font-bold text-brand-fg">
            {editing ? `Sửa: ${editing.name}` : 'Thêm Topping mới'}
          </Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Tên topping (vd: Trân châu trắng)"
            placeholderTextColor="#94A3B8"
            className="min-h-[46px] rounded-2xl bg-clay-inset px-4 text-sm text-brand-fg"
          />
          <TextInput
            value={priceStr}
            onChangeText={setPriceStr}
            keyboardType="number-pad"
            placeholder="Giá bán (VND)"
            placeholderTextColor="#94A3B8"
            className="min-h-[46px] rounded-2xl bg-clay-inset px-4 text-sm font-bold text-brand-fg"
          />
          <View className="flex-row items-center justify-between rounded-2xl bg-clay-inset px-4 py-3">
            <View className="flex-1 pr-2">
              <Text className="text-sm font-semibold text-brand-fg">Topping chung (Global)</Text>
              <Text className="text-xs text-brand-muted">
                Áp dụng cho tất cả các món trong thực đơn
              </Text>
            </View>
            <Switch
              value={isGlobal}
              onValueChange={setIsGlobal}
              trackColor={{ false: '#CBD5E1', true: '#15803D' }}
            />
          </View>
          <View className="flex-row items-center justify-between rounded-2xl bg-clay-inset px-4 py-3">
            <Text className="text-sm font-semibold text-brand-fg">Đang còn hàng</Text>
            <Switch
              value={inStock}
              onValueChange={setInStock}
              trackColor={{ false: '#CBD5E1', true: '#15803D' }}
            />
          </View>
          <View className="mt-2 flex-row gap-3">
            <ClayButton
              label="Quay lại"
              variant="inset"
              onPress={() => setFormOpen(false)}
              className="flex-1"
            />
            <ClayButton
              label="Lưu topping"
              variant="primary"
              onPress={handleSave}
              className="flex-1"
            />
          </View>
        </View>
      ) : (
        <View>
          <View className="mb-3 flex-row items-center gap-2">
            <View className="flex-1 flex-row items-center gap-2 rounded-2xl bg-clay-inset px-3 py-2">
              <Search size={15} color="#64748B" />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Tìm topping..."
                placeholderTextColor="#94A3B8"
                className="flex-1 text-sm text-brand-fg"
              />
            </View>
            <ClayButton
              label="Thêm"
              variant="primary"
              icon={<Plus size={16} color="#FFFFFF" />}
              onPress={openAdd}
            />
          </View>

          <View className="mb-3 flex-row gap-2">
            {(
              [
                { key: 'all', label: 'Tất cả' },
                { key: 'global', label: 'Chung' },
                { key: 'specific', label: 'Riêng' },
              ] as const
            ).map((t) => (
              <Pressable
                key={t.key}
                onPress={() => setFilterTab(t.key)}
                className={`min-h-[36px] flex-1 items-center justify-center rounded-xl ${
                  filterTab === t.key ? 'bg-brand-primary' : 'bg-clay-inset'
                }`}
              >
                <Text
                  className={`text-xs font-bold ${
                    filterTab === t.key ? 'text-white' : 'text-brand-fg'
                  }`}
                >
                  {t.label}
                </Text>
              </Pressable>
            ))}
          </View>

          <ScrollView className="max-h-80">
            {filtered.length === 0 ? (
              <Text className="py-8 text-center text-sm text-brand-muted">
                Chưa có topping nào phù hợp.
              </Text>
            ) : (
              <View className="gap-2 pb-2">
                {filtered.map((tp) => (
                  <View
                    key={tp.id}
                    className="flex-row items-center justify-between rounded-2xl border border-clay-border bg-clay-bg p-3"
                  >
                    <View className="flex-1 pr-2">
                      <View className="flex-row items-center gap-2">
                        <Text className="text-sm font-bold text-brand-fg">{tp.name}</Text>
                        <StatusBadge
                          label={tp.isGlobal ? 'Chung' : 'Riêng'}
                          tone={tp.isGlobal ? 'blue' : 'gray'}
                        />
                      </View>
                      <Text className="mt-0.5 text-xs font-semibold text-brand-primary">
                        +{formatVND(tp.price)}
                      </Text>
                    </View>
                    <View className="flex-row items-center gap-1.5">
                      <Pressable
                        onPress={() => toggleToppingStock(tp.id)}
                        className={`min-h-[36px] justify-center rounded-xl px-2.5 py-1.5 ${
                          tp.inStock !== false ? 'bg-emerald-100' : 'bg-red-100'
                        }`}
                      >
                        <Text
                          className={`text-[11px] font-bold ${
                            tp.inStock !== false ? 'text-brand-dark' : 'text-brand-danger'
                          }`}
                        >
                          {tp.inStock !== false ? 'Còn' : 'Hết'}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => openEdit(tp)}
                        className="h-9 w-9 items-center justify-center rounded-xl bg-white border border-clay-border"
                      >
                        <Pencil size={14} color="#475569" />
                      </Pressable>
                      <Pressable
                        onPress={() => handleDelete(tp)}
                        className="h-9 w-9 items-center justify-center rounded-xl bg-red-50"
                      >
                        <Trash2 size={14} color="#DC2626" />
                      </Pressable>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </ScrollView>
        </View>
      )}
    </ModalSheet>
  );
}
