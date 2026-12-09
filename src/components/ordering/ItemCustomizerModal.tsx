import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Minus, Plus } from 'lucide-react-native';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { ClayButton } from '@/components/ui/ClayButton';
import { formatVND } from '@/utils/currency';
import { calculateItemPricing } from '@/utils/orderMath';
import type {
  EffectiveTopping,
  MenuItem,
  MenuItemSize,
  OrderItem,
  OrderItemTopping,
} from '@/types/pos';

const SWEETNESS_OPTIONS = ['100%', '70%', '50%', '0%'] as const;
const ICE_OPTIONS = ['100%', '70%', 'Không đá', 'Đá riêng'] as const;
const MAX_TOPPING_QTY = 3;

interface ItemCustomizerModalProps {
  visible: boolean;
  item: MenuItem | null;
  availableToppings: EffectiveTopping[];
  onClose: () => void;
  onConfirm: (orderItem: OrderItem) => void;
}

export function ItemCustomizerModal({
  visible,
  item,
  availableToppings,
  onClose,
  onConfirm,
}: ItemCustomizerModalProps) {
  const [selectedSize, setSelectedSize] = useState<MenuItemSize | null>(null);
  const [sweetness, setSweetness] = useState<string>('100%');
  const [ice, setIce] = useState<string>('100%');
  const [toppingQtys, setToppingQtys] = useState<Record<string, number>>({});
  const [quantity, setQuantity] = useState<number>(1);
  const [notes, setNotes] = useState<string>('');

  useEffect(() => {
    if (visible && item) {
      setSelectedSize(item.sizes?.[0] ?? null);
      setSweetness('100%');
      setIce('100%');
      setToppingQtys({});
      setQuantity(1);
      setNotes('');
    }
  }, [item, visible]);

  const selectedToppings = useMemo<OrderItemTopping[]>(() => {
    return availableToppings
      .filter((tp) => (toppingQtys[tp.id] ?? 0) > 0)
      .map((tp) => ({
        id: tp.id,
        name: tp.name,
        price: tp.effectivePrice,
        quantity: toppingQtys[tp.id],
      }));
  }, [availableToppings, toppingQtys]);

  const pricing = useMemo(() => {
    if (!item) return { unitPrice: 0, lineTotal: 0 };
    return calculateItemPricing({
      basePrice: item.basePrice,
      sizePrice: selectedSize?.priceAdjustment ?? 0,
      toppings: selectedToppings,
      quantity,
    });
  }, [item, quantity, selectedSize?.priceAdjustment, selectedToppings]);

  if (!item) return null;

  const isBakery = item.categoryId === 'cat-bakery';

  const adjustTopping = (id: string, delta: number) => {
    Haptics.selectionAsync().catch(() => {});
    setToppingQtys((prev) => {
      const next = Math.min(MAX_TOPPING_QTY, Math.max(0, (prev[id] ?? 0) + delta));
      return { ...prev, [id]: next };
    });
  };

  const handleConfirm = () => {
    const prefParts: string[] = [];
    if (!isBakery) {
      if (sweetness !== '100%') prefParts.push(`Đường: ${sweetness}`);
      if (ice !== '100%') prefParts.push(`Đá: ${ice}`);
    }
    const cleanNotes = notes.trim();
    const combinedNotes = [prefParts.join(', '), cleanNotes].filter(Boolean).join(' • ');

    const configured: OrderItem = {
      id: item.id,
      productId: item.id,
      menuItemId: item.id,
      cartItemId: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: item.name,
      basePrice: item.basePrice,
      size: selectedSize?.id ?? 'Std',
      sizeName: selectedSize?.name ?? 'Mặc định',
      sizePrice: selectedSize?.priceAdjustment ?? 0,
      toppings: selectedToppings,
      quantity,
      printedQuantity: 0,
      unitPrice: pricing.unitPrice,
      lineTotal: pricing.lineTotal,
      totalPrice: pricing.lineTotal,
      notes: combinedNotes || undefined,
      note: combinedNotes || undefined,
    };

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    onConfirm(configured);
    onClose();
  };

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title={item.name}
      subtitle={`Giá gốc: ${formatVND(item.basePrice)}`}
    >
      <ScrollView className="max-h-[420px]" showsVerticalScrollIndicator={false}>
        {/* Size selector */}
        {item.sizes && item.sizes.length > 0 && (
          <View className="mb-4">
            <Text className="mb-2 text-xs font-bold uppercase text-brand-muted">
              Kích cỡ
            </Text>
            <View className="flex-row flex-wrap gap-2">
              {item.sizes.map((sz) => {
                const active = selectedSize?.id === sz.id;
                return (
                  <Pressable
                    key={sz.id}
                    onPress={() => setSelectedSize(sz)}
                    className={`min-h-[44px] flex-1 items-center justify-center rounded-2xl border px-3 py-2 ${
                      active
                        ? 'border-brand-primary bg-emerald-50'
                        : 'border-clay-border bg-clay-inset'
                    }`}
                  >
                    <Text
                      className={`text-sm font-bold ${
                        active ? 'text-brand-dark' : 'text-brand-fg'
                      }`}
                    >
                      {sz.name}
                    </Text>
                    {sz.priceAdjustment > 0 ? (
                      <Text className="text-[11px] text-brand-muted">
                        +{formatVND(sz.priceAdjustment)}
                      </Text>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}

        {/* Sweetness & Ice */}
        {!isBakery && (
          <>
            <View className="mb-4">
              <Text className="mb-2 text-xs font-bold uppercase text-brand-muted">
                Mức ngọt
              </Text>
              <View className="flex-row gap-2">
                {SWEETNESS_OPTIONS.map((opt) => {
                  const active = sweetness === opt;
                  return (
                    <Pressable
                      key={opt}
                      onPress={() => setSweetness(opt)}
                      className={`min-h-[42px] flex-1 items-center justify-center rounded-2xl border px-2 py-2 ${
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
                        {opt}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View className="mb-4">
              <Text className="mb-2 text-xs font-bold uppercase text-brand-muted">
                Lượng đá
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {ICE_OPTIONS.map((opt) => {
                  const active = ice === opt;
                  return (
                    <Pressable
                      key={opt}
                      onPress={() => setIce(opt)}
                      className={`min-h-[42px] flex-1 items-center justify-center rounded-2xl border px-2 py-2 ${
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
                        {opt}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </>
        )}

        {/* Toppings */}
        {availableToppings.length > 0 && (
          <View className="mb-4">
            <Text className="mb-2 text-xs font-bold uppercase text-brand-muted">
              Topping thêm (tối đa {MAX_TOPPING_QTY})
            </Text>
            <View className="gap-2">
              {availableToppings.map((tp) => {
                const qty = toppingQtys[tp.id] ?? 0;
                return (
                  <View
                    key={tp.id}
                    className={`flex-row items-center justify-between rounded-2xl border px-3.5 py-2.5 ${
                      qty > 0
                        ? 'border-emerald-300 bg-emerald-50/70'
                        : 'border-clay-border bg-clay-inset'
                    }`}
                  >
                    <View className="flex-1 pr-2">
                      <Text className="text-sm font-semibold text-brand-fg">{tp.name}</Text>
                      <Text className="text-xs text-brand-muted">
                        +{formatVND(tp.effectivePrice)}
                      </Text>
                    </View>
                    <View className="flex-row items-center gap-2">
                      <Pressable
                        onPress={() => adjustTopping(tp.id, -1)}
                        disabled={qty === 0}
                        className="h-9 w-9 items-center justify-center rounded-xl bg-white border border-clay-border active:opacity-75"
                      >
                        <Minus size={15} color={qty > 0 ? '#1F2A24' : '#94A3B8'} />
                      </Pressable>
                      <Text className="w-5 text-center text-sm font-bold text-brand-fg">
                        {qty}
                      </Text>
                      <Pressable
                        onPress={() => adjustTopping(tp.id, 1)}
                        disabled={qty >= MAX_TOPPING_QTY}
                        className="h-9 w-9 items-center justify-center rounded-xl bg-brand-primary active:opacity-80"
                      >
                        <Plus size={15} color="#FFFFFF" />
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        )}

        {/* Notes */}
        <View className="mb-4">
          <Text className="mb-1.5 text-xs font-bold uppercase text-brand-muted">
            Ghi chú thêm
          </Text>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="Ít sữa, mang về, không ống hút..."
            placeholderTextColor="#94A3B8"
            className="min-h-[46px] rounded-2xl bg-clay-inset px-4 py-2.5 text-sm text-brand-fg"
          />
        </View>
      </ScrollView>

      {/* Footer Quantity + Confirm CTA */}
      <View className="mt-3 flex-row items-center gap-3 border-t border-clay-border pt-3">
        <View className="flex-row items-center gap-2 rounded-2xl bg-clay-inset p-1">
          <Pressable
            onPress={() => setQuantity((q) => Math.max(1, q - 1))}
            className="h-10 w-10 items-center justify-center rounded-xl bg-white"
          >
            <Minus size={16} color="#1F2A24" />
          </Pressable>
          <Text className="w-7 text-center text-base font-bold text-brand-fg">
            {quantity}
          </Text>
          <Pressable
            onPress={() => setQuantity((q) => q + 1)}
            className="h-10 w-10 items-center justify-center rounded-xl bg-white"
          >
            <Plus size={16} color="#1F2A24" />
          </Pressable>
        </View>

        <ClayButton
          label={`Thêm · ${formatVND(pricing.lineTotal)}`}
          variant="primary"
          onPress={handleConfirm}
          className="flex-1"
        />
      </View>
    </ModalSheet>
  );
}
