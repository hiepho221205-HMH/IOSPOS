export interface BankInfo {
  code: string;
  name: string;
}

export const POPULAR_BANKS: BankInfo[] = [
  { code: 'MB', name: 'MB Bank' },
  { code: 'VCB', name: 'Vietcombank' },
  { code: 'TCB', name: 'Techcombank' },
  { code: 'ACB', name: 'ACB' },
  { code: 'VPB', name: 'VPBank' },
  { code: 'TPB', name: 'TPBank' },
  { code: 'BIDV', name: 'BIDV' },
  { code: 'VBA', name: 'Agribank' },
  { code: 'CTG', name: 'VietinBank' },
];

export interface VietQRParams {
  bankCode: string;
  accountNo: string;
  accountName: string;
  amount: number;
  description: string;
  template?: 'compact' | 'compact2' | 'qr_only' | 'print';
}

export function buildVietQRMemo(tableName?: string, orderId?: string): string {
  return `GOC ${tableName || ''} ${orderId || ''}`.replace(/\s+/g, ' ').trim();
}

export function generateVietQRUrl(params: VietQRParams): string {
  const bankCode = (params.bankCode || 'MB').trim().toUpperCase();
  const accountNo = (params.accountNo || '').replace(/\s+/g, '');
  const template = params.template ?? 'compact';
  const safeAmount = Math.max(0, Math.round(params.amount || 0));
  const addInfo = encodeURIComponent(params.description || 'GOC POS');
  const accountName = encodeURIComponent(params.accountName || '');

  return `https://img.vietqr.io/image/${bankCode}-${accountNo}-${template}.png?amount=${safeAmount}&addInfo=${addInfo}&accountName=${accountName}`;
}
