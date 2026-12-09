import React from 'react';
import { PhasePlaceholderView } from '@/components/common/PhasePlaceholderView';

export default function BaristaScreen() {
  return (
    <PhasePlaceholderView
      title="Màn hình Pha Chế (Barista KDS)"
      phaseLabel="Giai đoạn 3"
      description="Hiển thị hàng đợi đơn FIFO, đánh dấu từng món hoàn thành, âm báo đơn mới qua expo-av và lịch sử pha chế."
    />
  );
}
