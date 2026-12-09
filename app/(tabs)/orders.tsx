import React from 'react';
import { PhasePlaceholderView } from '@/components/common/PhasePlaceholderView';

export default function OrdersScreen() {
  return (
    <PhasePlaceholderView
      title="Lịch Sử Đơn Hàng"
      phaseLabel="Giai đoạn 3"
      description="Tra cứu đơn hàng đã hoàn tất, đơn hủy, đơn chuyển ngày (unpaid_carried_over) và thanh toán bổ sung."
    />
  );
}
