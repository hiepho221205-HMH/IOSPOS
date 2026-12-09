import React, { useState } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { Tabs, usePathname, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  BarChart3,
  ChefHat,
  ClipboardList,
  Coffee,
  Grid2X2,
  Settings,
  Wifi,
  WifiOff,
} from 'lucide-react-native';
import { usePos } from '@/store/PosContext';
import { useBluetoothPrint } from '@/hooks/useBluetoothPrint';
import { BluetoothStatusBadge } from '@/components/common/BluetoothStatusBadge';
import { PrinterModal } from '@/components/common/PrinterModal';

export default function TabsLayout() {
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;
  const pathname = usePathname();
  const router = useRouter();
  const {
    currentRole,
    currentUser,
    isOnline,
    outboxPendingCount,
    canManageMenu,
    canViewReports,
    canAccessKds,
    canAccessSettings,
  } = usePos();
  const { status: bleStatus } = useBluetoothPrint();
  const [printerModalVisible, setPrinterModalVisible] = useState(false);

  const isBarista = currentRole === 'barista';

  const tabletNavItems = [
    { name: 'tables', label: 'Bàn', href: '/(tabs)/tables', visible: true, icon: Grid2X2 },
    { name: 'barista', label: 'Pha chế', href: '/(tabs)/barista', visible: canAccessKds, icon: ChefHat },
    { name: 'menu', label: 'Thực đơn', href: '/(tabs)/menu', visible: canManageMenu, icon: Coffee },
    { name: 'orders', label: 'Đơn hàng', href: '/(tabs)/orders', visible: !isBarista, icon: ClipboardList },
    { name: 'reports', label: 'Báo cáo', href: '/(tabs)/reports', visible: canViewReports, icon: BarChart3 },
    { name: 'settings', label: 'Cài đặt', href: '/(tabs)/settings', visible: canAccessSettings, icon: Settings },
  ].filter((item) => item.visible);

  return (
    <SafeAreaView className="flex-1 bg-clay-bg" edges={['top', 'left', 'right']}>
      {/* Top Status Header */}
      <View className="flex-row items-center justify-between border-b border-clay-border bg-clay-card px-4 py-2.5">
        <View className="flex-row items-center gap-2.5">
          <Text className="text-base font-bold text-brand-fg">GÓC POS</Text>
          <View className="rounded-full bg-emerald-100 px-2.5 py-0.5">
            <Text className="text-xs font-bold uppercase text-brand-dark">{currentRole}</Text>
          </View>
          <View className="flex-row items-center gap-1 rounded-full bg-clay-inset px-2.5 py-0.5">
            {isOnline ? (
              <Wifi size={12} color="#15803D" />
            ) : (
              <WifiOff size={12} color="#DC2626" />
            )}
            <Text className="text-xs font-medium text-brand-muted">
              {isOnline ? 'Online' : 'Offline'}
            </Text>
          </View>
          {outboxPendingCount > 0 && (
            <View className="rounded-full bg-amber-100 px-2.5 py-0.5">
              <Text className="text-xs font-bold text-amber-800">
                Outbox: {outboxPendingCount}
              </Text>
            </View>
          )}
        </View>

        <View className="flex-row items-center gap-2">
          <BluetoothStatusBadge
            status={bleStatus}
            onPress={() => setPrinterModalVisible(true)}
          />
        </View>
      </View>

      <View className="flex-1 flex-row">
        {/* iPad Sidebar Navigation */}
        {isTablet && (
          <View className="w-56 border-r border-clay-border bg-clay-card p-3">
            <Text className="mb-3 px-2 text-xs font-semibold text-brand-muted" numberOfLines={1}>
              {currentUser?.name ?? 'Nhân viên'}
            </Text>
            {tabletNavItems.map((item) => {
              const active = pathname.includes(item.name);
              const Icon = item.icon;
              return (
                <Pressable
                  key={item.name}
                  onPress={() => router.push(item.href as never)}
                  className={`mb-1.5 min-h-[46px] flex-row items-center gap-3 rounded-2xl px-3.5 py-2.5 ${
                    active ? 'bg-brand-primary' : 'bg-transparent active:bg-clay-inset'
                  }`}
                >
                  <Icon size={18} color={active ? '#FFFFFF' : '#475569'} />
                  <Text
                    className={`text-sm font-semibold ${
                      active ? 'text-white' : 'text-brand-fg'
                    }`}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}

        <View className="flex-1">
          <Tabs
            screenOptions={{
              headerShown: false,
              tabBarActiveTintColor: '#15803D',
              tabBarInactiveTintColor: '#64748B',
              tabBarStyle: isTablet
                ? { display: 'none' }
                : {
                    backgroundColor: '#FFFFFF',
                    borderTopColor: '#E2E8E4',
                    height: 64,
                    paddingBottom: 8,
                    paddingTop: 6,
                  },
            }}
          >
            <Tabs.Screen
              name="tables"
              options={{
                title: 'Bàn',
                tabBarIcon: ({ color, size }) => <Grid2X2 size={size} color={color} />,
              }}
            />
            <Tabs.Screen
              name="barista"
              options={{
                title: 'Pha chế',
                href: canAccessKds ? '/(tabs)/barista' : null,
                tabBarIcon: ({ color, size }) => <ChefHat size={size} color={color} />,
              }}
            />
            <Tabs.Screen
              name="menu"
              options={{
                title: 'Thực đơn',
                href: canManageMenu ? '/(tabs)/menu' : null,
                tabBarIcon: ({ color, size }) => <Coffee size={size} color={color} />,
              }}
            />
            <Tabs.Screen
              name="orders"
              options={{
                title: 'Đơn hàng',
                href: !isBarista ? '/(tabs)/orders' : null,
                tabBarIcon: ({ color, size }) => <ClipboardList size={size} color={color} />,
              }}
            />
            <Tabs.Screen
              name="reports"
              options={{
                title: 'Báo cáo',
                href: canViewReports ? '/(tabs)/reports' : null,
                tabBarIcon: ({ color, size }) => <BarChart3 size={size} color={color} />,
              }}
            />
            <Tabs.Screen
              name="settings"
              options={{
                title: 'Cài đặt',
                href: canAccessSettings ? '/(tabs)/settings' : null,
                tabBarIcon: ({ color, size }) => <Settings size={size} color={color} />,
              }}
            />
          </Tabs>
        </View>
      </View>

      <PrinterModal
        visible={printerModalVisible}
        onClose={() => setPrinterModalVisible(false)}
      />
    </SafeAreaView>
  );
}
