import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import {
  Banknote,
  BarChart3,
  ClipboardCheck,
  QrCode,
  TrendingUp,
} from 'lucide-react-native';
import { usePos } from '@/store/PosContext';
import { ClayButton } from '@/components/ui/ClayButton';
import { DailyCloseModal } from '@/components/reports/DailyCloseModal';
import { computeReportRangeMetrics, type DayBarPoint } from '@/utils/dailySettlement';
import { formatCompactVND, formatVND } from '@/utils/currency';
import { formatShortDate, getVietnamTodayString } from '@/utils/dateTime';

const TIME_FILTERS = [
  { key: 1, label: 'Hôm nay' },
  { key: 3, label: '3 ngày' },
  { key: 7, label: '7 ngày' },
  { key: 30, label: '30 ngày' },
] as const;

export default function ReportsScreen() {
  const { orderHistory } = usePos();
  const [days, setDays] = useState<number>(1);
  const [selectedBar, setSelectedBar] = useState<DayBarPoint | null>(null);
  const [closeModalVisible, setCloseModalVisible] = useState(false);

  const todayStr = getVietnamTodayString();
  const metrics = useMemo(
    () => computeReportRangeMetrics(orderHistory, days, todayStr),
    [days, orderHistory, todayStr]
  );

  return (
    <ScrollView className="flex-1 bg-clay-bg p-4" contentContainerStyle={{ paddingBottom: 32 }}>
      {/* Header */}
      <View className="mb-4 flex-row items-center justify-between gap-2">
        <View className="flex-row items-center gap-2.5">
          <View className="h-10 w-10 items-center justify-center rounded-2xl bg-emerald-100">
            <BarChart3 size={20} color="#15803D" />
          </View>
          <View>
            <Text className="text-xl font-bold text-brand-fg">Báo Cáo Doanh Thu</Text>
            <Text className="text-xs text-brand-muted">
              Tính theo ngày thực thu (UTC+7)
            </Text>
          </View>
        </View>
        <ClayButton
          label="Chốt ca"
          variant="primary"
          icon={<ClipboardCheck size={16} color="#FFFFFF" />}
          onPress={() => setCloseModalVisible(true)}
        />
      </View>

      {/* Time Range Segmented Filter */}
      <View className="mb-4 flex-row rounded-2xl bg-clay-inset p-1">
        {TIME_FILTERS.map((f) => {
          const active = days === f.key;
          return (
            <Pressable
              key={f.key}
              onPress={() => {
                setDays(f.key);
                setSelectedBar(null);
              }}
              className={`min-h-[40px] flex-1 items-center justify-center rounded-xl px-2 ${
                active ? 'bg-white shadow-sm' : ''
              }`}
            >
              <Text
                className={`text-xs font-bold ${
                  active ? 'text-brand-primary' : 'text-brand-muted'
                }`}
              >
                {f.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Hero Revenue Card */}
      <View className="mb-4 rounded-3xl border border-emerald-200 bg-emerald-50/90 p-5">
        <Text className="text-xs font-bold uppercase text-brand-dark">
          Tổng doanh thu ({TIME_FILTERS.find((t) => t.key === days)?.label})
        </Text>
        <Text className="mt-1 text-3xl font-extrabold text-brand-primary">
          {formatVND(metrics.totalRevenue)}
        </Text>
        <View className="mt-3 flex-row gap-4">
          <Text className="text-xs font-semibold text-brand-dark">
            Đơn hàng: <Text className="font-extrabold">{metrics.totalOrdersCount}</Text>
          </Text>
          <Text className="text-xs font-semibold text-brand-dark">
            TB/đơn: <Text className="font-extrabold">{formatCompactVND(metrics.averageOrderValue)}</Text>
          </Text>
          {days > 1 && (
            <Text className="text-xs font-semibold text-brand-dark">
              TB/ngày: <Text className="font-extrabold">{formatCompactVND(metrics.averagePerDay)}</Text>
            </Text>
          )}
        </View>
      </View>

      {/* Payment Method Breakdown */}
      <View className="mb-4 flex-row gap-3">
        <View className="flex-1 rounded-3xl border border-clay-border bg-clay-card p-4">
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-1.5">
              <Banknote size={16} color="#15803D" />
              <Text className="text-xs font-bold text-brand-muted">Tiền mặt</Text>
            </View>
            <Text className="text-xs font-extrabold text-brand-primary">
              {metrics.cashPercent}%
            </Text>
          </View>
          <Text className="mt-1.5 text-lg font-extrabold text-brand-fg">
            {formatVND(metrics.cashTotal)}
          </Text>
          <View className="mt-2.5 h-2 overflow-hidden rounded-full bg-clay-inset">
            <View
              className="h-full rounded-full bg-brand-primary"
              style={{ width: `${metrics.cashPercent}%` }}
            />
          </View>
        </View>

        <View className="flex-1 rounded-3xl border border-clay-border bg-clay-card p-4">
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-1.5">
              <QrCode size={16} color="#0284C7" />
              <Text className="text-xs font-bold text-brand-muted">VietQR</Text>
            </View>
            <Text className="text-xs font-extrabold text-sky-700">{metrics.qrPercent}%</Text>
          </View>
          <Text className="mt-1.5 text-lg font-extrabold text-brand-fg">
            {formatVND(metrics.qrTotal)}
          </Text>
          <View className="mt-2.5 h-2 overflow-hidden rounded-full bg-clay-inset">
            <View
              className="h-full rounded-full bg-sky-600"
              style={{ width: `${metrics.qrPercent}%` }}
            />
          </View>
        </View>
      </View>

      {/* Interactive Bar Chart (when days > 1) */}
      {days > 1 && (
        <View className="mb-4 rounded-3xl border border-clay-border bg-clay-card p-4">
          <View className="mb-3 flex-row items-center justify-between">
            <View className="flex-row items-center gap-1.5">
              <TrendingUp size={16} color="#15803D" />
              <Text className="text-sm font-bold text-brand-fg">Biểu đồ theo ngày</Text>
            </View>
            {selectedBar ? (
              <Text className="text-xs font-bold text-brand-primary">
                {formatShortDate(selectedBar.date)}: {formatVND(selectedBar.revenue)} (
                {selectedBar.orderCount} đơn)
              </Text>
            ) : (
              <Text className="text-xs text-brand-muted">Chạm vào cột để xem</Text>
            )}
          </View>

          <View className="h-40 flex-row items-end gap-1 pt-4">
            {metrics.dailyBars.map((bar) => {
              const pct =
                metrics.maxDayRevenue > 0
                  ? Math.max(6, Math.round((bar.revenue / metrics.maxDayRevenue) * 100))
                  : 6;
              const isSelected = selectedBar?.date === bar.date;
              return (
                <Pressable
                  key={bar.date}
                  onPress={() => setSelectedBar(bar)}
                  className="flex-1 items-center justify-end"
                >
                  <View
                    className={`w-full rounded-t-lg ${
                      isSelected
                        ? 'bg-brand-primary'
                        : bar.revenue > 0
                          ? 'bg-emerald-300'
                          : 'bg-clay-inset'
                    }`}
                    style={{ height: `${pct}%` }}
                  />
                  {days <= 7 && (
                    <Text className="mt-1.5 text-[10px] font-semibold text-brand-muted">
                      {bar.label}
                    </Text>
                  )}
                </Pressable>
              );
            })}
          </View>
          {days > 7 && metrics.dailyBars.length >= 2 && (
            <View className="mt-2 flex-row justify-between">
              <Text className="text-[10px] font-semibold text-brand-muted">
                {metrics.dailyBars[0].label}
              </Text>
              <Text className="text-[10px] font-semibold text-brand-muted">
                {metrics.dailyBars[Math.floor(metrics.dailyBars.length / 2)].label}
              </Text>
              <Text className="text-[10px] font-semibold text-brand-muted">
                {metrics.dailyBars[metrics.dailyBars.length - 1].label}
              </Text>
            </View>
          )}
        </View>
      )}

      {/* Hourly Distribution */}
      <View className="mb-4 rounded-3xl border border-clay-border bg-clay-card p-4">
        <Text className="mb-3 text-sm font-bold text-brand-fg">Phân bổ theo khung giờ</Text>
        <View className="gap-2.5">
          {metrics.hourlyDistribution.map((b) => {
            const pct =
              metrics.totalRevenue > 0
                ? Math.round((b.revenue / metrics.totalRevenue) * 100)
                : 0;
            return (
              <View key={b.key}>
                <View className="mb-1 flex-row justify-between">
                  <Text className="text-xs font-semibold text-brand-fg">{b.label}</Text>
                  <Text className="text-xs font-bold text-brand-dark">
                    {b.count} đơn · {formatVND(b.revenue)}
                  </Text>
                </View>
                <View className="h-2 overflow-hidden rounded-full bg-clay-inset">
                  <View
                    className="h-full rounded-full bg-emerald-500"
                    style={{ width: `${pct}%` }}
                  />
                </View>
              </View>
            );
          })}
        </View>
      </View>

      {/* Top 5 Products */}
      <View className="rounded-3xl border border-clay-border bg-clay-card p-4">
        <Text className="mb-3 text-sm font-bold text-brand-fg">Top 5 món bán chạy</Text>
        {metrics.topProducts.length === 0 ? (
          <Text className="py-4 text-center text-xs text-brand-muted">
            Chưa có dữ liệu bán hàng trong khoảng thời gian này.
          </Text>
        ) : (
          <View className="gap-2.5">
            {metrics.topProducts.map((p, idx) => (
              <View
                key={p.name}
                className="flex-row items-center justify-between rounded-2xl bg-clay-bg px-3.5 py-2.5"
              >
                <View className="flex-1 flex-row items-center gap-2.5 pr-2">
                  <View className="h-7 w-7 items-center justify-center rounded-xl bg-emerald-100">
                    <Text className="text-xs font-extrabold text-brand-dark">
                      {idx + 1}
                    </Text>
                  </View>
                  <Text className="flex-1 text-sm font-bold text-brand-fg" numberOfLines={1}>
                    {p.name}
                  </Text>
                </View>
                <View className="items-end">
                  <Text className="text-xs font-extrabold text-brand-primary">
                    {p.quantity} ly
                  </Text>
                  <Text className="text-[11px] text-brand-muted">
                    {formatVND(p.revenue)}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        )}
      </View>

      <DailyCloseModal
        visible={closeModalVisible}
        onClose={() => setCloseModalVisible(false)}
      />
    </ScrollView>
  );
}
