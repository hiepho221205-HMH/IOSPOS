import React from 'react';
import { Text, View } from 'react-native';

interface Props {
  title: string;
  phaseLabel: string;
  description: string;
}

export function PhasePlaceholderView({ title, phaseLabel, description }: Props) {
  return (
    <View className="flex-1 bg-clay-bg p-4 md:p-6">
      <View className="rounded-3xl border border-clay-border bg-clay-card p-6">
        <View className="mb-2 self-start rounded-full bg-emerald-100 px-3 py-1">
          <Text className="text-xs font-bold text-brand-dark">{phaseLabel}</Text>
        </View>
        <Text className="text-xl font-bold text-brand-fg">{title}</Text>
        <Text className="mt-2 text-sm leading-5 text-brand-muted">{description}</Text>
      </View>
    </View>
  );
}
