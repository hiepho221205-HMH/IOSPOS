import React from 'react';
import { Text, View } from 'react-native';

export type BadgeTone = 'green' | 'amber' | 'gray' | 'red' | 'blue';

const TONE_CLASSES: Record<BadgeTone, { bg: string; text: string }> = {
  green: { bg: 'bg-emerald-100 border-emerald-300', text: 'text-emerald-900' },
  amber: { bg: 'bg-amber-100 border-amber-300', text: 'text-amber-900' },
  gray: { bg: 'bg-clay-inset border-clay-border', text: 'text-slate-700' },
  red: { bg: 'bg-red-100 border-red-300', text: 'text-red-800' },
  blue: { bg: 'bg-sky-100 border-sky-300', text: 'text-sky-900' },
};

interface StatusBadgeProps {
  label: string;
  tone?: BadgeTone;
  className?: string;
}

export function StatusBadge({ label, tone = 'gray', className = '' }: StatusBadgeProps) {
  const colors = TONE_CLASSES[tone];
  return (
    <View
      className={`self-start rounded-full border px-2.5 py-1 ${colors.bg} ${className}`}
    >
      <Text className={`text-[11px] font-bold tracking-wide ${colors.text}`}>
        {label}
      </Text>
    </View>
  );
}
