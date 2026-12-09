import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Lock, Search, ShieldCheck, Unlock } from 'lucide-react-native';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { usePos } from '@/store/PosContext';
import type { AppRole, StaffProfile } from '@/types/pos';

const ALL_ROLES: AppRole[] = ['admin', 'manager', 'staff', 'barista'];

interface StaffRbacModalProps {
  visible: boolean;
  onClose: () => void;
}

export function StaffRbacModal({ visible, onClose }: StaffRbacModalProps) {
  const {
    staffList,
    currentUser,
    syncStaffWithCloud,
    changeUserRole,
    toggleStaffStatus,
  } = usePos();

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<AppRole | 'all'>('all');
  const [selectedStaff, setSelectedStaff] = useState<StaffProfile | null>(null);

  useEffect(() => {
    if (visible) {
      syncStaffWithCloud();
    }
  }, [syncStaffWithCloud, visible]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return staffList.filter((s) => {
      if (roleFilter !== 'all' && s.role !== roleFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        (s.phone?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [roleFilter, search, staffList]);

  const handleSelectRole = async (staff: StaffProfile, nextRole: AppRole) => {
    if (staff.role === nextRole) return;
    const res = await changeUserRole(staff.id, nextRole);
    if (!res.success) {
      Alert.alert('Không thể đổi vai trò', res.error ?? 'Đã xảy ra lỗi');
      return;
    }
    setSelectedStaff((prev) => (prev ? { ...prev, role: nextRole } : null));
  };

  const handleToggleLock = (staff: StaffProfile) => {
    const isLocking = staff.status === 'active';
    Alert.alert(
      isLocking ? 'Tạm ngưng tài khoản' : 'Mở khóa tài khoản',
      isLocking
        ? `Khóa quyền truy cập của ${staff.name}? Thiết bị đang đăng nhập sẽ bị đăng xuất ngay lập tức.`
        : `Kích hoạt lại tài khoản của ${staff.name}?`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: isLocking ? 'Khóa tài khoản' : 'Mở khóa',
          style: isLocking ? 'destructive' : 'default',
          onPress: async () => {
            const res = await toggleStaffStatus(staff.id);
            if (!res.success) {
              Alert.alert('Không thể thực hiện', res.error ?? 'Đã xảy ra lỗi');
            }
          },
        },
      ]
    );
  };

  return (
    <ModalSheet
      visible={visible}
      onClose={() => {
        setSelectedStaff(null);
        onClose();
      }}
      title="Nhân Sự & Phân Quyền (RBAC)"
      subtitle={`${staffList.length} tài khoản · Bảo vệ Admin cuối cùng`}
      maxWidthClass="max-w-xl"
    >
      {/* Search & Role Filter */}
      <View className="mb-3 flex-row items-center gap-2 rounded-2xl bg-clay-inset px-3.5 py-2">
        <Search size={15} color="#64748B" />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Tìm nhân viên theo tên hoặc email..."
          placeholderTextColor="#94A3B8"
          className="flex-1 text-sm text-brand-fg"
        />
      </View>

      <View className="mb-3 flex-row gap-1.5">
        {(['all', ...ALL_ROLES] as const).map((r) => (
          <Pressable
            key={r}
            onPress={() => setRoleFilter(r)}
            className={`min-h-[34px] flex-1 items-center justify-center rounded-xl px-2 ${
              roleFilter === r ? 'bg-brand-primary' : 'bg-clay-inset'
            }`}
          >
            <Text
              className={`text-[11px] font-bold uppercase ${
                roleFilter === r ? 'text-white' : 'text-brand-fg'
              }`}
            >
              {r === 'all' ? 'Tất cả' : r}
            </Text>
          </Pressable>
        ))}
      </View>

      <ScrollView className="max-h-96" showsVerticalScrollIndicator={false}>
        {filtered.length === 0 ? (
          <Text className="py-8 text-center text-sm text-brand-muted">
            Chưa có danh sách nhân sự từ Supabase.
          </Text>
        ) : (
          <View className="gap-2.5 pb-4">
            {filtered.map((staff) => {
              const isSelf = staff.id === currentUser?.id;
              const isExpanded = selectedStaff?.id === staff.id;
              const isActive = staff.status === 'active';

              return (
                <View
                  key={staff.id}
                  className="rounded-2xl border border-clay-border bg-clay-bg p-3.5"
                >
                  <Pressable
                    onPress={() => setSelectedStaff(isExpanded ? null : staff)}
                    className="flex-row items-center justify-between gap-2"
                  >
                    <View className="flex-1">
                      <View className="flex-row items-center gap-2">
                        <Text className="text-sm font-bold text-brand-fg">
                          {staff.name} {isSelf ? '(Bạn)' : ''}
                        </Text>
                        <StatusBadge
                          label={staff.role.toUpperCase()}
                          tone={staff.role === 'admin' ? 'blue' : 'green'}
                        />
                      </View>
                      <Text className="mt-0.5 text-xs text-brand-muted">{staff.email}</Text>
                    </View>

                    <View className="flex-row items-center gap-2">
                      <StatusBadge
                        label={isActive ? 'Hoạt động' : 'Đã khóa'}
                        tone={isActive ? 'green' : 'red'}
                      />
                      <Pressable
                        onPress={() => handleToggleLock(staff)}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        className={`h-9 w-9 items-center justify-center rounded-xl ${
                          isActive ? 'bg-red-50' : 'bg-emerald-100'
                        }`}
                      >
                        {isActive ? (
                          <Lock size={15} color="#DC2626" />
                        ) : (
                          <Unlock size={15} color="#15803D" />
                        )}
                      </Pressable>
                    </View>
                  </Pressable>

                  {isExpanded && (
                    <View className="mt-3 border-t border-clay-border pt-3">
                      <View className="mb-2 flex-row items-center gap-1.5">
                        <ShieldCheck size={14} color="#15803D" />
                        <Text className="text-xs font-bold text-brand-muted">
                          Chọn vai trò mới cho {staff.name}
                        </Text>
                      </View>
                      <View className="flex-row gap-2">
                        {ALL_ROLES.map((r) => {
                          const current = staff.role === r;
                          return (
                            <Pressable
                              key={r}
                              onPress={() => handleSelectRole(staff, r)}
                              className={`min-h-[38px] flex-1 items-center justify-center rounded-xl border ${
                                current
                                  ? 'border-brand-primary bg-emerald-50'
                                  : 'border-clay-border bg-white'
                              }`}
                            >
                              <Text
                                className={`text-xs font-bold uppercase ${
                                  current ? 'text-brand-dark' : 'text-brand-muted'
                                }`}
                              >
                                {r}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </ModalSheet>
  );
}
