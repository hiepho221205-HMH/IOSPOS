import React from 'react';
import { ActivityIndicator, Pressable, Text, type PressableProps } from 'react-native';
import * as Haptics from 'expo-haptics';

type ButtonVariant = 'primary' | 'secondary' | 'inset' | 'danger' | 'amber' | 'ghost';

interface ClayButtonProps extends Omit<PressableProps, 'children'> {
  label: string;
  variant?: ButtonVariant;
  icon?: React.ReactNode;
  loading?: boolean;
  haptic?: boolean;
  className?: string;
  textClassName?: string;
}

const VARIANT_BG: Record<ButtonVariant, string> = {
  primary: 'bg-brand-primary border border-brand-primary',
  secondary: 'bg-emerald-100 border border-emerald-200',
  inset: 'bg-clay-inset border border-clay-border',
  danger: 'bg-red-50 border border-red-200',
  amber: 'bg-amber-100 border border-amber-300',
  ghost: 'bg-transparent border border-transparent',
};

const VARIANT_TEXT: Record<ButtonVariant, string> = {
  primary: 'text-white',
  secondary: 'text-brand-dark',
  inset: 'text-brand-fg',
  danger: 'text-brand-danger',
  amber: 'text-amber-900',
  ghost: 'text-brand-muted',
};

export function ClayButton({
  label,
  variant = 'primary',
  icon,
  loading = false,
  haptic = true,
  disabled,
  onPress,
  className = '',
  textClassName = '',
  ...rest
}: ClayButtonProps) {
  const handlePress: PressableProps['onPress'] = (e) => {
    if (haptic && !disabled && !loading) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
    onPress?.(e);
  };

  return (
    <Pressable
      onPress={handlePress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={label}
      className={`min-h-[44px] flex-row items-center justify-center gap-2 rounded-2xl px-4 py-2.5 active:scale-[0.98] active:opacity-85 ${
        VARIANT_BG[variant]
      } ${disabled ? 'opacity-45' : ''} ${className}`}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={variant === 'primary' ? '#FFFFFF' : '#15803D'}
        />
      ) : (
        icon
      )}
      <Text
        className={`text-sm font-bold ${VARIANT_TEXT[variant]} ${textClassName}`}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );
}
