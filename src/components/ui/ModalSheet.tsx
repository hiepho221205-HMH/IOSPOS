import React from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  Text,
  View,
} from 'react-native';
import { X } from 'lucide-react-native';

interface ModalSheetProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export function ModalSheet({
  visible,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'max-w-lg',
  children,
}: ModalSheetProps) {
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1 justify-end bg-black/45 md:items-center md:justify-center md:p-6"
      >
        <View
          className={`max-h-[90%] w-full ${maxWidthClass} rounded-t-3xl bg-clay-card p-5 md:rounded-3xl md:p-6`}
        >
          <View className="mb-4 flex-row items-center justify-between border-b border-clay-border pb-3">
            <View className="flex-1 pr-3">
              <Text className="text-lg font-bold text-brand-fg" numberOfLines={1}>
                {title}
              </Text>
              {subtitle ? (
                <Text className="mt-0.5 text-xs text-brand-muted" numberOfLines={1}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel="Đóng"
              className="h-11 w-11 items-center justify-center rounded-full bg-clay-inset active:opacity-75"
            >
              <X size={20} color="#475569" />
            </Pressable>
          </View>
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
