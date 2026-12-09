import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { ClayButton } from '@/components/ui/ClayButton';
import { usePos } from '@/store/PosContext';
import { formatVND } from '@/utils/currency';
import type { MenuItem } from '@/types/pos';

interface MenuItemFormModalProps {
  visible: boolean;
  editingItem: MenuItem | null;
  defaultCategoryId: string;
  onClose: () => void;
}

export function MenuItemFormModal({
  visible,
  editingItem,
  defaultCategoryId,
  onClose,
}: MenuItemFormModalProps) {
  const {
    categories,
    menu,
    toppings,
    productToppings,
    addMenuItem,
    updateMenuItem,
  } = usePos();

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [priceStr, setPriceStr] = useState('');
  const [description, setDescription] = useState('');
  const [inStock, setInStock] = useState(true);
  const [selectedToppingIds, setSelectedToppingIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setError(null);
    if (editingItem) {
      setName(editingItem.name);
      setCode(editingItem.code ?? '');
      setCategoryId(editingItem.categoryId);
      setPriceStr(String(editingItem.basePrice));
      setDescription(editingItem.description ?? '');
      setInStock(editingItem.inStock !== false);
      const linked = productToppings
        .filter((pt) => pt.productId === editingItem.id)
        .map((pt) => pt.toppingId);
      setSelectedToppingIds(linked);
    } else {
      setName('');
      setCode(`M${String(menu.length + 1).padStart(2, '0')}`);
      setCategoryId(
        defaultCategoryId !== 'all'
          ? defaultCategoryId
          : categories[0]?.id ?? 'cat-coffee'
      );
      setPriceStr('');
      setDescription('');
      setInStock(true);
      setSelectedToppingIds([]);
    }
  }, [categories, defaultCategoryId, editingItem, menu.length, productToppings, visible]);

  const toggleTopping = (id: string) => {
    setSelectedToppingIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSave = async () => {
    const basePrice = Math.max(0, Number(priceStr.replace(/\D/g, '')) || 0);
    const toppingLinks = selectedToppingIds.map((tid) => ({
      toppingId: tid,
      priceOverride: null,
    }));

    const res = editingItem
      ? await updateMenuItem(editingItem.id, {
          name,
          code,
          categoryId,
          basePrice,
          description,
          inStock,
          toppingLinks,
        })
      : await addMenuItem({
          name,
          code,
          categoryId,
          basePrice,
          description,
          inStock,
          toppingLinks,
        });

    if (!res.success) {
      setError(res.error ?? 'Không thể lưu món');
      return;
    }
    onClose();
  };

  const specificToppings = toppings.filter((tp) => !tp.isGlobal);

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title={editingItem ? 'Chỉnh Sửa Món' : 'Thêm Món Mới'}
      maxWidthClass="max-w-xl"
    >
      <ScrollView className="max-h-[460px]" showsVerticalScrollIndicator={false}>
        <View className="gap-3.5 pb-4">
          {error ? (
            <View className="rounded-2xl bg-red-50 p-3">
              <Text className="text-xs font-semibold text-brand-danger">{error}</Text>
            </View>
          ) : null}

          <View className="flex-row gap-3">
            <View className="flex-1">
              <Text className="mb-1 text-xs font-semibold text-brand-muted">Tên món *</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Cà phê sữa đá"
                placeholderTextColor="#94A3B8"
                className="min-h-[46px] rounded-2xl bg-clay-inset px-3.5 text-sm text-brand-fg"
              />
            </View>
            <View className="w-24">
              <Text className="mb-1 text-xs font-semibold text-brand-muted">Mã</Text>
              <TextInput
                value={code}
                onChangeText={setCode}
                autoCapitalize="characters"
                placeholder="M01"
                placeholderTextColor="#94A3B8"
                className="min-h-[46px] rounded-2xl bg-clay-inset px-3 text-sm font-bold text-brand-fg"
              />
            </View>
          </View>

          <View>
            <Text className="mb-1 text-xs font-semibold text-brand-muted">Giá bán (VND) *</Text>
            <TextInput
              value={priceStr}
              onChangeText={setPriceStr}
              keyboardType="number-pad"
              placeholder="29000"
              placeholderTextColor="#94A3B8"
              className="min-h-[46px] rounded-2xl bg-clay-inset px-3.5 text-sm font-bold text-brand-fg"
            />
          </View>

          <View>
            <Text className="mb-1.5 text-xs font-semibold text-brand-muted">Danh mục</Text>
            <View className="flex-row flex-wrap gap-2">
              {categories.map((cat) => {
                const active = categoryId === cat.id;
                return (
                  <Pressable
                    key={cat.id}
                    onPress={() => setCategoryId(cat.id)}
                    className={`min-h-[38px] justify-center rounded-full border px-3.5 py-1.5 ${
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
                      {cat.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View>
            <Text className="mb-1 text-xs font-semibold text-brand-muted">Mô tả ngắn</Text>
            <TextInput
              value={description}
              onChangeText={setDescription}
              placeholder="Ghi chú hương vị, thành phần..."
              placeholderTextColor="#94A3B8"
              className="min-h-[46px] rounded-2xl bg-clay-inset px-3.5 text-sm text-brand-fg"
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

          {specificToppings.length > 0 && (
            <View>
              <Text className="mb-1.5 text-xs font-semibold text-brand-muted">
                Gắn Topping riêng cho món này
              </Text>
              <View className="gap-1.5">
                {specificToppings.map((tp) => {
                  const checked = selectedToppingIds.includes(tp.id);
                  return (
                    <Pressable
                      key={tp.id}
                      onPress={() => toggleTopping(tp.id)}
                      className={`min-h-[44px] flex-row items-center justify-between rounded-2xl border px-3.5 py-2 ${
                        checked
                          ? 'border-emerald-300 bg-emerald-50'
                          : 'border-clay-border bg-clay-inset'
                      }`}
                    >
                      <View className="flex-row items-center gap-2.5">
                        <View
                          className={`h-5 w-5 items-center justify-center rounded-md border ${
                            checked
                              ? 'border-brand-primary bg-brand-primary'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {checked ? <Check size={12} color="#FFFFFF" /> : null}
                        </View>
                        <Text className="text-sm font-semibold text-brand-fg">{tp.name}</Text>
                      </View>
                      <Text className="text-xs font-bold text-brand-muted">
                        +{formatVND(tp.price)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}
        </View>
      </ScrollView>

      <View className="mt-3 flex-row gap-3 border-t border-clay-border pt-3">
        <ClayButton label="Hủy" variant="inset" onPress={onClose} className="flex-1" />
        <ClayButton
          label={editingItem ? 'Lưu thay đổi' : 'Thêm món'}
          variant="primary"
          onPress={handleSave}
          className="flex-1"
        />
      </View>
    </ModalSheet>
  );
}
