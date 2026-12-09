/**
 * Format number to Vietnamese Dong currency string
 * Example: 45000 -> "45.000đ"
 */
export function formatVND(amount: number): string {
  if (typeof amount !== 'number' || Number.isNaN(amount)) {
    return '0đ';
  }
  return `${Math.round(amount).toLocaleString('vi-VN')}đ`;
}

/**
 * Format compact VND for badges or space-constrained areas
 * Example: 45000 -> "45k"
 */
export function formatCompactVND(amount: number): string {
  if (typeof amount !== 'number' || Number.isNaN(amount)) {
    return '0k';
  }
  if (amount >= 1_000_000) {
    return `${(amount / 1_000_000).toFixed(1).replace('.0', '')}tr`;
  }
  if (amount >= 1_000) {
    return `${Math.round(amount / 1_000)}k`;
  }
  return `${amount}đ`;
}
