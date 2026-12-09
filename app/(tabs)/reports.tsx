import React from 'react';
import { PhasePlaceholderView } from '@/components/common/PhasePlaceholderView';

export default function ReportsScreen() {
  return (
    <PhasePlaceholderView
      title="Báo Cáo Doanh Thu & Chốt Ca"
      phaseLabel="Giai đoạn 4"
      description="Tổng hợp doanh thu tiền mặt / QR theo ngày, đối soát ca làm việc và in phiếu chốt ca qua BLE."
    />
  );
}
