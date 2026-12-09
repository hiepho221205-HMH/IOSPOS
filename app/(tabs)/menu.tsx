import React, { useMemo, useState } from 'react';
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
import {
  FolderPlus,
  Layers,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react-native';
import { usePos } from '@/store/PosContext';
import { ClayButton } from '@/components/ui/ClayButton';
import { CategoryFormModal } from '@/components/menu/CategoryFormModal';
import { MenuItemFormModal } from '@/components/menu/MenuItemFormModal';
import { ToppingManagerModal } from '@/components/menu/ToppingManagerModal';
import { formatVND } from '@/utils/currency';
import type { MenuItem, PosCategory } from '@/types/pos';

export default function MenuScreen() {
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;

  const {
    categories,
    menu,
    toggleProductStock,
    deleteMenuItem,
  } = usePos();

  const [selectedCat, setSelectedCat] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [catModalVisible, setCatModalVisible] = useState(false);
  const [editingCat, setEditingCat] = useState<PosCategory | null>(null);
  const [itemModalVisible, setItemModalVisible] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [toppingModalVisible, setToppingModalVisible] = useState(false);

  const activeCategoryObj = categories.find((c) => c.id === selectedCat) ?? null;

  const filteredMenu = useMemo(() => {
    const q = search.trim().toLowerCase();
    return menu.filter((item) => {
      if (selectedCat !== 'all' && item.categoryId !== selectedCat) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.code?.toLowerCase().includes(q) ?? false) ||
        (item.description?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [menu, search, selectedCat]);

  const categoryRows = useMemo(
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

  const handleDeleteItem = (item: MenuItem) => {
    Alert.alert('Xóa món', `Xóa "${item.name}" khỏi thực đơn?`, [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xóa',
        style: 'destructive',
        onPress: () => deleteMenuItem(item.id),
      },
    ]);
  };

  return (
    <View className="flex-1 bg-clay-bg">
      {/* Top Action Bar */}
      <View className="flex-row flex-wrap items-center justify-between gap-2 border-b border-clay-border bg-clay-card px-4 py-3">
        <View>
          <Text className="text-lg font-bold text-brand-fg">Quản Lý Thực Đơn</Text>
          <Text className="text-xs text-brand-muted">
            {menu.length} món · {categories.length} danh mục
          </Text>
        </View>
        <View className="flex-row flex-wrap gap-2">
          <ClayButton
            label="Topping"
            variant="inset"
            icon={<Layers size={15} color="#15803D" />}
            onPress={() => setToppingModalVisible(true)}
          />
          <ClayButton
            label="Thêm mục"
            variant="secondary"
            icon={<FolderPlus size={15} color="#14532D" />}
            onPress={() => {
              setEditingCat(null);
              setCatModalVisible(true);
            }}
          />
          <ClayButton
            label="Thêm món"
            variant="primary"
            icon={<Plus size={15} color="#FFFFFF" />}
            onPress={() => {
              setEditingItem(null);
              setItemModalVisible(true);
            }}
          />
        </View>
      </View>

      <View className="flex-1 flex-row">
        {/* iPad Left Category Sidebar */}
        {isTablet && (
          <ScrollView className="w-52 border-r border-clay-border bg-clay-card p-3">
            {categoryRows.map((cat) => {
              const active = selectedCat === cat.id;
              return (
                <Pressable
                  key={cat.id}
                  onPress={() => setSelectedCat(cat.id)}
                  className={`mb-1.5 min-h-[44px] flex-row items-center justify-between rounded-2xl px-3.5 py-2.5 ${
                    active ? 'bg-brand-primary' : 'active:bg-clay-inset'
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

        {/* Main Content */}
        <View className="flex-1 p-4">
          {/* iPhone Horizontal Categories */}
          {!isTablet && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              className="mb-3 max-h-11"
              contentContainerStyle={{ gap: 8 }}
            >
              {categoryRows.map((cat) => {
                const active = selectedCat === cat.id;
                return (
                  <Pressable
                    key={cat.id}
                    onPress={() => setSelectedCat(cat.id)}
                    className={`min-h-[38px] flex-row items-center gap-1 rounded-full px-3.5 py-1.5 ${
                      active ? 'bg-brand-primary' : 'bg-clay-card border border-clay-border'
                    }`}
                  >
                    <Text
                      className={`text-xs font-bold ${
                        active ? 'text-white' : 'text-brand-fg'
                      }`}
                    >
                      {cat.name} ({cat.count})
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          {/* Search & Edit Category */}
          <View className="mb-3 flex-row items-center gap-2">
            <View className="flex-1 flex-row items-center gap-2 rounded-2xl border border-clay-border bg-clay-card px-3.5 py-2">
              <Search size={16} color="#64748B" />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Tìm theo tên món, mã món..."
                placeholderTextColor="#94A3B8"
                className="flex-1 text-sm text-brand-fg"
              />
            </View>
            {activeCategoryObj && (
              <ClayButton
                label="Sửa mục"
                variant="inset"
                icon={<Pencil size={14} color="#475569" />}
                onPress={() => {
                  setEditingCat(activeCategoryObj);
                  setCatModalVisible(true);
                }}
              />
            )}
          </View>

          <FlatList
            data={filteredMenu}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ gap: 10, paddingBottom: 24 }}
            ListEmptyComponent={
              <View className="items-center rounded-3xl border border-clay-border bg-clay-card p-8">
                <Text className="text-sm font-bold text-brand-fg">Chưa có món nào</Text>
                <Text className="mt-1 text-xs text-brand-muted">
                  Bấm &quot;Thêm món&quot; để tạo thực đơn mới.
                </Text>
              </View>
            }
            renderItem={({ item }) => {
              const inStock = item.inStock !== false;
              return (
                <View className="flex-row items-center justify-between rounded-3xl border border-clay-border bg-clay-card p-4">
                  <View className="flex-1 pr-3">
                    <View className="flex-row items-center gap-2">
                      {item.code ? (
                        <View className="rounded-lg bg-clay-inset px-2 py-0.5">
                          <Text className="text-[11px] font-bold text-brand-muted">
                            {item.code}
                          </Text>
                        </View>
                      ) : null}
                      <Text className="flex-1 text-sm font-bold text-brand-fg" numberOfLines={1}>
                        {item.name}
                      </Text>
                    </View>
                    <Text className="mt-1 text-sm font-extrabold text-brand-primary">
                      {formatVND(item.basePrice)}
                    </Text>
                  </View>

                  <View className="flex-row items-center gap-2">
                    <Pressable
                      onPress={() => toggleProductStock(item.id)}
                      className={`min-h-[38px] justify-center rounded-xl px-3 py-1.5 ${
                        inStock ? 'bg-emerald-100' : 'bg-red-100'
                      }`}
                    >
                      <Text
                        className={`text-xs font-bold ${
                          inStock ? 'text-brand-dark' : 'text-brand-danger'
                        }`}
                      >
                        {inStock ? 'Còn hàng' : 'Hết hàng'}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        setEditingItem(item);
                        setItemModalVisible(true);
                      }}
                      accessibilityLabel="Sửa món"
                      className="h-10 w-10 items-center justify-center rounded-xl bg-clay-inset"
                    >
                      <Pencil size={15} color="#475569" />
                    </Pressable>
                    <Pressable
                      onPress={() => handleDeleteItem(item)}
                      accessibilityLabel="Xóa món"
                      className="h-10 w-10 items-center justify-center rounded-xl bg-red-50"
                    >
                      <Trash2 size={15} color="#DC2626" />
                    </Pressable>
                  </View>
                </View>
              );
            }}
          />
        </View>
      </View>

      <CategoryFormModal
        visible={catModalVisible}
        editingCategory={editingCat}
        onClose={() => setCatModalVisible(false)}
      />

      <MenuItemFormModal
        visible={itemModalVisible}
        editingItem={editingItem}
        defaultCategoryId={selectedCat}
        onClose={() => setItemModalVisible(false)}
      />

      <ToppingManagerModal
        visible={toppingModalVisible}
        onClose={() => setToppingModalVisible(false)}
      />
    </View>
  );
}
