import React from 'react';
import { PhasePlaceholderView } from '@/components/common/PhasePlaceholderView';

export default function MenuScreen() {
  return (
    <PhasePlaceholderView
      title="Quản Lý Thực Đơn & Topping"
      phaseLabel="Giai đoạn 3"
      description="Quản lý danh mục, món nước, topping và trạng thái còn hàng đồng bộ trực tiếp với Supabase."
    />
  );
}
