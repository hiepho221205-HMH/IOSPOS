import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import {
  ArrowLeft,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
} from 'lucide-react-native';
import { usePos } from '@/store/PosContext';
import { useBluetoothPrint } from '@/hooks/useBluetoothPrint';
import { ClayButton } from '@/components/ui/ClayButton';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { ItemCustomizerModal } from '@/components/ordering/ItemCustomizerModal';
import { SaveOrderPrintPromptModal } from '@/components/ordering/SaveOrderPrintPromptModal';
import { formatCompactVND, formatVND } from '@/utils/currency';
import {
  calculateItemPricing,
  computeKitchenItemsToPrint,
  isSameOrderItem,
} from '@/utils/orderMath';
import type { MenuItem, OrderItem, PosOrder } from '@/types/pos';

export default function OrderScreen() {
  const { tableId } = useLocalSearchParams<{ tableId: string }>();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;

  const {
    tables,
    orders,
    categories,
    menu,
    storeSettings,
    getProductToppings,
    saveOrderForTable,
    markOrderItemsPrinted,
  } = usePos();
  const { printKitchenTicketThermal } = useBluetoothPrint();

  const table = tables.find((t) => t.id === tableId);
  const existingOrder = table?.activeOrderId ? orders[table.activeOrderId] : undefined;

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [cartItems, setCartItems] = useState<OrderItem[]>([]);
  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);
  const [mobileCartVisible, setMobileCartVisible] = useState(false);
  const [printPromptOrder, setPrintPromptOrder] = useState<PosOrder | null>(null);

  const loadedVersionRef = useRef<number | null>(null);

  useEffect(() => {
    if (existingOrder && !isDirty) {
      setCartItems(existingOrder.items.map((it) => ({ ...it })));
      loadedVersionRef.current = existingOrder.version ?? 1;
    } else if (!existingOrder && !isDirty) {
      setCartItems([]);
      loadedVersionRef.current = null;
    }
  }, [existingOrder, isDirty]);

  const filteredMenu = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menu.filter((item) => {
      if (selectedCategoryId !== 'all' && item.categoryId !== selectedCategoryId) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.code?.toLowerCase().includes(q) ?? false) ||
        (item.description?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [menu, searchQuery, selectedCategoryId]);

  const totalItemCount = useMemo(
    () => cartItems.reduce((sum, it) => sum + (it.quantity || 0), 0),
    [cartItems]
  );

  const subtotal = useMemo(
    () => cartItems.reduce((sum, it) => sum + (it.lineTotal ?? it.basePrice * it.quantity), 0),
    [cartItems]
  );

  const handleAddConfiguredItem = (configured: OrderItem) => {
    setCartItems((prev) => {
      const idx = prev.findIndex((it) => isSameOrderItem(it, configured));
      if (idx >= 0) {
        const target = prev[idx];
        const nextQty = target.quantity + configured.quantity;
        const nextPrice = calculateItemPricing({
          basePrice: target.basePrice,
          sizePrice: target.sizePrice,
          toppings: target.toppings,
          quantity: nextQty,
        });
        const copy = [...prev];
        copy[idx] = {
          ...target,
          quantity: nextQty,
          unitPrice: nextPrice.unitPrice,
          lineTotal: nextPrice.lineTotal,
          totalPrice: nextPrice.lineTotal,
        };
        return copy;
      }
      return [...prev, configured];
    });
    setIsDirty(true);
  };

  const adjustCartQty = (index: number, delta: number) => {
    Haptics.selectionAsync().catch(() => {});
    setCartItems((prev) => {
      const target = prev[index];
      if (!target) return prev;
      const nextQty = target.quantity + delta;
      if (nextQty <= 0) {
        return prev.filter((_, i) => i !== index);
      }
      const nextPrice = calculateItemPricing({
        basePrice: target.basePrice,
        sizePrice: target.sizePrice,
        toppings: target.toppings,
        quantity: nextQty,
      });
      const copy = [...prev];
      copy[index] = {
        ...target,
        quantity: nextQty,
        unitPrice: nextPrice.unitPrice,
        lineTotal: nextPrice.lineTotal,
        totalPrice: nextPrice.lineTotal,
      };
      return copy;
    });
    setIsDirty(true);
  };

  const handleSaveOrder = async () => {
    if (!table || cartItems.length === 0) return;
    setSaving(true);
    const res = await saveOrderForTable(table.id, cartItems, loadedVersionRef.current);
    setSaving(false);

    if (res.conflict && res.currentOrder) {
      Alert.alert(
        'Đơn hàng đã được cập nhật từ máy khác',
        'Hệ thống đã tải lại danh sách món mới nhất. Vui lòng kiểm tra và lưu lại.'
      );
      setCartItems(res.currentOrder.items);
      loadedVersionRef.current = res.currentOrder.version ?? 1;
      setIsDirty(false);
      return;
    }

    if (!res.success || !res.order) {
      Alert.alert('Không thể lưu đơn', res.error ?? 'Đã xảy ra lỗi');
      return;
    }

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setIsDirty(false);
    setMobileCartVisible(false);

    const diff = computeKitchenItemsToPrint(res.order.items);
    if (storeSettings.kitchenTicketPromptOnSave !== false && diff.hasChanges) {
      setPrintPromptOrder(res.order);
    } else {
      router.back();
    }
  };

  const handleBack = () => {
    if (!isDirty) {
      router.back();
      return;
    }
    Alert.alert('Chưa lưu các món vừa chọn', 'Bạn muốn lưu đơn trước khi thoát?', [
      { text: 'Ở lại', style: 'cancel' },
      { text: 'Hủy thay đổi', style: 'destructive', onPress: () => router.back() },
      { text: 'Lưu & Thoát', onPress: handleSaveOrder },
    ]);
  };

  const handlePrintKitchen = async (scope: 'new' | 'all') => {
    if (!printPromptOrder || !table) return;
    const diff = computeKitchenItemsToPrint(printPromptOrder.items);
    printKitchenTicketThermal({
      tableName: table.name,
      orderId: printPromptOrder.id,
      items: scope === 'all' ? diff.allItems : diff.itemsToPrint,
      scope,
      paperWidth: storeSettings.receiptPaperWidth,
    });
    await markOrderItemsPrinted(printPromptOrder.id);
    setPrintPromptOrder(null);
    router.back();
  };

  const renderCartList = () => (
    <View className="flex-1">
      {cartItems.length === 0 ? (
        <View className="flex-1 items-center justify-center py-10">
          <ShoppingBag size={32} color="#94A3B8" />
          <Text className="mt-2 text-sm text-brand-muted">Chưa chọn món nào</Text>
        </View>
      ) : (
        <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
          <View className="gap-2.5 pb-4">
            {cartItems.map((it, idx) => (
              <View
                key={it.cartItemId ?? `${it.id}-${idx}`}
                className="rounded-2xl border border-clay-border bg-clay-bg p-3"
              >
                <View className="flex-row items-start justify-between gap-2">
                  <View className="flex-1">
                    <Text className="text-sm font-bold text-brand-fg">{it.name}</Text>
                    {it.sizeName && it.sizeName !== 'Mặc định' ? (
                      <Text className="text-xs text-brand-muted">Size: {it.sizeName}</Text>
                    ) : null}
                    {it.toppings?.map((tp, tIdx) => (
                      <Text key={`${tp.id ?? tp.name}-${tIdx}`} className="text-xs text-brand-muted">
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
                    {formatCompactVND(it.lineTotal ?? it.basePrice * it.quantity)}
                  </Text>
                </View>

                <View className="mt-2.5 flex-row items-center justify-between">
                  <Pressable
                    onPress={() => adjustCartQty(idx, -it.quantity)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    className="h-8 w-8 items-center justify-center rounded-xl bg-red-50"
                  >
                    <Trash2 size={14} color="#DC2626" />
                  </Pressable>
                  <View className="flex-row items-center gap-2">
                    <Pressable
                      onPress={() => adjustCartQty(idx, -1)}
                      className="h-9 w-9 items-center justify-center rounded-xl bg-white border border-clay-border"
                    >
                      <Minus size={14} color="#1F2A24" />
                    </Pressable>
                    <Text className="w-6 text-center text-sm font-bold text-brand-fg">
                      {it.quantity}
                    </Text>
                    <Pressable
                      onPress={() => adjustCartQty(idx, 1)}
                      className="h-9 w-9 items-center justify-center rounded-xl bg-brand-primary"
                    >
                      <Plus size={14} color="#FFFFFF" />
                    </Pressable>
                  </View>
                </View>
              </View>
            ))}
          </View>
        </ScrollView>
      )}

      <View className="border-t border-clay-border pt-3">
        <View className="mb-3 flex-row items-center justify-between">
          <Text className="text-sm font-semibold text-brand-muted">
            Tạm tính ({totalItemCount} món)
          </Text>
          <Text className="text-lg font-extrabold text-brand-dark">
            {formatVND(subtotal)}
          </Text>
        </View>
        <ClayButton
          label={saving ? 'Đang lưu...' : 'Lưu đơn hàng'}
          variant="primary"
          loading={saving}
          disabled={cartItems.length === 0}
          onPress={handleSaveOrder}
        />
      </View>
    </View>
  );

  const categoryItems = useMemo(
    () => [
      { id: 'all', name: 'Tất cả', count: menu.length },
      ...categories.map((c) => ({
        id: c.id,
        name: c.name,
        count: menu.filter((m) => m.categoryId === c.id).length,
      })),
    ],
    [categories, menu]
  );

  const menuColumns = isTablet ? (width >= 1100 ? 3 : 2) : 1;
  const promptDiff = printPromptOrder ? computeKitchenItemsToPrint(printPromptOrder.items) : null;

  return (
    <SafeAreaView className="flex-1 bg-clay-bg" edges={['top', 'bottom', 'left', 'right']}>
      {/* Header */}
      <View className="flex-row items-center justify-between border-b border-clay-border bg-clay-card px-4 py-3">
        <View className="flex-row items-center gap-3">
          <Pressable
            onPress={handleBack}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            className="h-11 w-11 items-center justify-center rounded-2xl bg-clay-inset active:opacity-75"
          >
            <ArrowLeft size={20} color="#1F2A24" />
          </Pressable>
          <View>
            <Text className="text-base font-bold text-brand-fg">
              Gọi món · {table?.name ?? 'Bàn'}
            </Text>
            <View className="mt-0.5 flex-row items-center gap-2">
              <StatusBadge
                label={existingOrder ? 'CÓ KHÁCH' : 'TRỐNG'}
                tone={existingOrder ? 'green' : 'gray'}
              />
              {isDirty ? <StatusBadge label="Chưa lưu" tone="amber" /> : null}
            </View>
          </View>
        </View>

        <View className="w-44 md:w-64 flex-row items-center gap-2 rounded-2xl bg-clay-inset px-3 py-2">
          <Search size={16} color="#64748B" />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Tìm món..."
            placeholderTextColor="#94A3B8"
            className="flex-1 text-sm text-brand-fg"
          />
        </View>
      </View>

      {/* Main Responsive Content */}
      <View className="flex-1 flex-row">
        {/* iPad Left Category Sidebar */}
        {isTablet && (
          <ScrollView className="w-48 border-r border-clay-border bg-clay-card p-3">
            {categoryItems.map((cat) => {
              const active = selectedCategoryId === cat.id;
              return (
                <Pressable
                  key={cat.id}
                  onPress={() => setSelectedCategoryId(cat.id)}
                  className={`mb-1.5 min-h-[44px] flex-row items-center justify-between rounded-2xl px-3.5 py-2.5 ${
                    active ? 'bg-brand-primary' : 'bg-transparent active:bg-clay-inset'
                  }`}
                >
                  <Text
                    className={`flex-1 text-sm font-semibold ${
                      active ? 'text-white' : 'text-brand-fg'
                    }`}
                    numberOfLines={1}
                  >
                    {cat.name}
                  </Text>
                  <Text
                    className={`ml-2 text-xs font-bold ${
                      active ? 'text-emerald-100' : 'text-brand-muted'
                    }`}
                  >
                    {cat.count}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        {/* Center Menu Area */}
        <View className="flex-1">
          {/* iPhone Horizontal Category Pills */}
          {!isTablet && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              className="max-h-14 border-b border-clay-border bg-clay-card px-3 py-2"
              contentContainerStyle={{ gap: 8, alignItems: 'center' }}
            >
              {categoryItems.map((cat) => {
                const active = selectedCategoryId === cat.id;
                return (
                  <Pressable
                    key={cat.id}
                    onPress={() => setSelectedCategoryId(cat.id)}
                    className={`min-h-[38px] flex-row items-center gap-1.5 rounded-full px-3.5 py-1.5 ${
                      active ? 'bg-brand-primary' : 'bg-clay-inset'
                    }`}
                  >
                    <Text
                      className={`text-xs font-bold ${
                        active ? 'text-white' : 'text-brand-fg'
                      }`}
                    >
                      {cat.name}
                    </Text>
                    <Text
                      className={`text-[11px] font-semibold ${
                        active ? 'text-emerald-100' : 'text-brand-muted'
                      }`}
                    >
                      ({cat.count})
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          {filteredMenu.length === 0 ? (
            <View className="flex-1 items-center justify-center p-6">
              <Text className="text-base font-bold text-brand-fg">Không có món nào</Text>
              <Text className="mt-1 text-center text-sm text-brand-muted">
                Hãy đồng bộ dữ liệu thực đơn từ Supabase hoặc đổi từ khóa tìm kiếm.
              </Text>
            </View>
          ) : (
            <FlatList
              key={menuColumns}
              data={filteredMenu}
              numColumns={menuColumns}
              keyExtractor={(item) => item.id}
              columnWrapperStyle={menuColumns > 1 ? { gap: 12 } : undefined}
              contentContainerStyle={{ padding: 14, gap: 12, paddingBottom: isTablet ? 24 : 96 }}
              renderItem={({ item }) => {
                const outOfStock = item.inStock === false;
                return (
                  <Pressable
                    onPress={() => !outOfStock && setCustomizingItem(item)}
                    disabled={outOfStock}
                    className={`flex-1 flex-row items-center justify-between rounded-3xl border border-clay-border bg-clay-card p-4 active:opacity-85 ${
                      outOfStock ? 'opacity-45' : ''
                    }`}
                  >
                    <View className="flex-1 pr-3">
                      <Text className="text-sm font-bold text-brand-fg" numberOfLines={2}>
                        {item.name}
                      </Text>
                      {item.description ? (
                        <Text className="mt-0.5 text-xs text-brand-muted" numberOfLines={1}>
                          {item.description}
                        </Text>
                      ) : null}
                      <Text className="mt-1.5 text-sm font-extrabold text-brand-primary">
                        {formatVND(item.basePrice)}
                        {outOfStock ? ' · Hết hàng' : ''}
                      </Text>
                    </View>
                    <View className="h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100">
                      <Plus size={20} color="#14532D" />
                    </View>
                  </Pressable>
                );
              }}
            />
          )}
        </View>

        {/* iPad Right Live Cart Panel */}
        {isTablet && (
          <View className="w-80 border-l border-clay-border bg-clay-card p-4">
            <View className="mb-3 flex-row items-center justify-between">
              <Text className="text-base font-bold text-brand-fg">Giỏ hàng</Text>
              <StatusBadge label={`${totalItemCount} món`} tone="green" />
            </View>
            {renderCartList()}
          </View>
        )}
      </View>

      {/* iPhone Sticky Bottom Cart Bar */}
      {!isTablet && (
        <View className="absolute bottom-0 left-0 right-0 flex-row items-center gap-3 border-t border-clay-border bg-clay-card px-4 py-3">
          <Pressable
            onPress={() => setMobileCartVisible(true)}
            className="min-h-[46px] flex-1 flex-row items-center gap-3 rounded-2xl bg-clay-inset px-3.5 py-2"
          >
            <View className="h-9 w-9 items-center justify-center rounded-xl bg-brand-primary">
              <Text className="text-sm font-extrabold text-white">{totalItemCount}</Text>
            </View>
            <View className="flex-1">
              <Text className="text-xs text-brand-muted">Xem giỏ hàng</Text>
              <Text className="text-sm font-extrabold text-brand-dark">
                {formatVND(subtotal)}
              </Text>
            </View>
          </Pressable>
          <ClayButton
            label="Lưu đơn"
            variant="primary"
            loading={saving}
            disabled={cartItems.length === 0}
            onPress={handleSaveOrder}
            className="px-6"
          />
        </View>
      )}

      {/* iPhone Cart Bottom Sheet */}
      <ModalSheet
        visible={mobileCartVisible}
        onClose={() => setMobileCartVisible(false)}
        title={`Giỏ hàng · ${table?.name ?? ''}`}
        subtitle={`${totalItemCount} món đã chọn`}
      >
        <View className="h-[460px]">{renderCartList()}</View>
      </ModalSheet>

      {/* Item Customizer */}
      <ItemCustomizerModal
        visible={Boolean(customizingItem)}
        item={customizingItem}
        availableToppings={customizingItem ? getProductToppings(customizingItem.id) : []}
        onClose={() => setCustomizingItem(null)}
        onConfirm={handleAddConfiguredItem}
      />

      {/* Kitchen Print Prompt on Save */}
      <SaveOrderPrintPromptModal
        visible={Boolean(printPromptOrder && promptDiff)}
        tableName={table?.name ?? ''}
        newItemsCount={
          promptDiff?.itemsToPrint.reduce((s, it) => s + it.qtyToPrint, 0) ?? 0
        }
        isAdditional={Boolean(promptDiff?.isAdditional)}
        onPrintNew={() => handlePrintKitchen('new')}
        onPrintAll={() => handlePrintKitchen('all')}
        onSkip={() => {
          setPrintPromptOrder(null);
          router.back();
        }}
      />
    </SafeAreaView>
  );
}
