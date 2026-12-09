import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Coffee, Lock, Mail } from 'lucide-react-native';
import { usePos } from '@/store/PosContext';
import { isSupabaseConfigured } from '@/lib/supabase';

export default function LoginScreen() {
  const { signIn, isAccountSuspended } = usePos();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      setError('Vui lòng nhập đầy đủ email và mật khẩu.');
      return;
    }
    setError(null);
    setLoading(true);
    const res = await signIn(email.trim(), password);
    setLoading(false);
    if (res.error) {
      setError(res.error);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-clay-bg">
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        className="flex-1 items-center justify-center px-6"
      >
        <View className="w-full max-w-md rounded-3xl border border-clay-border bg-clay-card p-7 shadow-sm">
          <View className="mb-6 items-center">
            <View className="mb-3 h-16 w-16 items-center justify-center rounded-3xl bg-emerald-100">
              <Coffee size={32} color="#15803D" />
            </View>
            <Text className="text-2xl font-bold text-brand-fg">GÓC - Phê &amp; Trà</Text>
            <Text className="mt-1 text-sm text-brand-muted">
              Hệ thống POS iOS &amp; In Nhiệt BLE
            </Text>
          </View>

          {!isSupabaseConfigured && (
            <View className="mb-4 rounded-2xl bg-amber-50 p-3">
              <Text className="text-xs text-amber-800">
                Chưa cấu hình biến môi trường Supabase (.env). Vui lòng thêm
                EXPO_PUBLIC_SUPABASE_URL và EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY.
              </Text>
            </View>
          )}

          {isAccountSuspended && (
            <View className="mb-4 rounded-2xl bg-red-50 p-3">
              <Text className="text-xs font-semibold text-brand-danger">
                Tài khoản của bạn đã bị tạm ngưng bởi quản trị viên.
              </Text>
            </View>
          )}

          {error && (
            <View className="mb-4 rounded-2xl bg-red-50 p-3">
              <Text className="text-xs font-medium text-brand-danger">{error}</Text>
            </View>
          )}

          <View className="mb-4">
            <Text className="mb-1.5 text-xs font-semibold text-brand-muted">Email</Text>
            <View className="min-h-[48px] flex-row items-center gap-2.5 rounded-2xl bg-clay-inset px-4">
              <Mail size={18} color="#475569" />
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="staff@goccoffee.vn"
                placeholderTextColor="#94A3B8"
                autoCapitalize="none"
                keyboardType="email-address"
                className="flex-1 py-3 text-base text-brand-fg"
              />
            </View>
          </View>

          <View className="mb-6">
            <Text className="mb-1.5 text-xs font-semibold text-brand-muted">Mật khẩu</Text>
            <View className="min-h-[48px] flex-row items-center gap-2.5 rounded-2xl bg-clay-inset px-4">
              <Lock size={18} color="#475569" />
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="••••••••"
                placeholderTextColor="#94A3B8"
                secureTextEntry
                className="flex-1 py-3 text-base text-brand-fg"
              />
            </View>
          </View>

          <Pressable
            onPress={handleLogin}
            disabled={loading}
            className="min-h-[50px] items-center justify-center rounded-2xl bg-brand-primary px-6 py-3.5 active:opacity-85"
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text className="text-base font-bold text-white">Đăng nhập</Text>
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
