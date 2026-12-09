import '../global.css';
import React, { useEffect } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Slot, useRouter, useSegments } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { PosProvider, usePos } from '@/store/PosContext';

function AuthGate() {
  const { isAuthLoading, isAuthenticated, currentRole } = usePos();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isAuthLoading) return;
    const inAuthGroup = segments[0] === '(auth)';

    if (!isAuthenticated && !inAuthGroup) {
      router.replace('/(auth)/login');
    } else if (isAuthenticated && inAuthGroup) {
      if (currentRole === 'barista') {
        router.replace('/(tabs)/barista');
      } else {
        router.replace('/(tabs)/tables');
      }
    }
  }, [currentRole, isAuthLoading, isAuthenticated, router, segments]);

  if (isAuthLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-clay-bg px-6">
        <ActivityIndicator size="large" color="#15803D" />
        <Text className="mt-4 text-sm font-medium text-brand-muted">
          Đang kiểm tra phiên làm việc...
        </Text>
      </View>
    );
  }

  return <Slot />;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <PosProvider>
        <StatusBar style="dark" />
        <AuthGate />
      </PosProvider>
    </SafeAreaProvider>
  );
}
