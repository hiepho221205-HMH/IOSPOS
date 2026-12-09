export type AppRole = 'admin' | 'manager' | 'staff' | 'barista';

export type TableStatus = 'empty' | 'occupied' | 'awaiting_payment';

export type OrderStatus =
  | 'serving'
  | 'awaiting_payment'
  | 'completed'
  | 'cancelled'
  | 'unpaid_carried_over';

export type PaymentMethod = 'cash' | 'vietqr' | 'qr' | 'transfer' | 'split';

export type OutboxActionType = 'SAVE_ORDER' | 'CHECKOUT';
export type OutboxStatus = 'pending' | 'syncing' | 'completed' | 'conflict';

export interface BillingLock {
  lockedById: string;
  staffName: string;
  lockedAt: number;
}

export interface PosTable {
  id: string;
  name: string;
  capacity?: number;
  status: TableStatus;
  activeOrderId: string | null;
  customerCount?: number;
  seatedAt?: string | null;
  updatedAt?: string;
  isDemo?: boolean;
  branchId?: string | null;
  billingLock?: BillingLock | null;
}

export interface PosCategory {
  id: string;
  name: string;
  icon?: string;
  sortOrder?: number;
}

export interface MenuItemSize {
  id: string;
  name: string;
  priceAdjustment: number;
}

export interface MenuItem {
  id: string;
  code?: string;
  name: string;
  categoryId: string;
  basePrice: number;
  description?: string;
  sizes?: MenuItemSize[];
  inStock?: boolean;
}

export interface PosTopping {
  id: string;
  name: string;
  price: number;
  inStock?: boolean;
  isGlobal?: boolean;
}

export interface ProductToppingLink {
  productId: string;
  toppingId: string;
  priceOverride?: number | null;
}

export interface EffectiveTopping extends PosTopping {
  effectivePrice: number;
}

export interface OrderItemTopping {
  id?: string;
  name: string;
  price: number;
  quantity?: number;
}

export interface OrderItem {
  id: string;
  cartItemId?: string;
  productId?: string;
  menuItemId?: string;
  name: string;
  basePrice: number;
  size?: string;
  sizeName?: string;
  sizePrice?: number;
  unitPrice?: number;
  lineTotal?: number;
  totalPrice?: number;
  quantity: number;
  printedQuantity?: number;
  toppings?: OrderItemTopping[];
  notes?: string;
  note?: string;
  originalTable?: string;
}

export interface SplitPaymentEntry {
  method: PaymentMethod;
  amount: number;
  note?: string;
  timestamp: string;
  paymentId?: string;
}

export interface PosOrder {
  id: string;
  tableId: string;
  tableName?: string;
  status: OrderStatus;
  baristaStatus?: 'pending' | 'completed';
  baristaCompletedAt?: string | null;
  cashier?: string;
  customerCount?: number;
  items: OrderItem[];
  discountPercent?: number;
  surcharge?: number;
  subtotal?: number;
  total: number;
  paidAmount?: number;
  remainingAmount?: number;
  splitPayments?: SplitPaymentEntry[];
  paymentMethod?: PaymentMethod;
  paymentStatus?: 'paid' | 'unpaid' | 'partial';
  businessDate?: string;
  paidAt?: string;
  paymentBusinessDate?: string;
  createdAt: string;
  finishedAt?: string;
  carriedOverAt?: string;
  notes?: string;
  version?: number;
}

export interface PosPayment {
  id: string;
  orderId: string;
  amount: number;
  paymentMethod: PaymentMethod;
  paymentStatus: 'paid' | 'pending' | 'failed';
  paidAt: string;
  businessDate: string;
  cashierId?: string;
  idempotencyKey?: string;
  notes?: string;
}

export interface OutboxRecord {
  id?: number;
  actionType: OutboxActionType;
  orderId: string;
  payload: unknown;
  status: OutboxStatus;
  errorDetails?: string | null;
  createdAt: string;
  idempotencyKey: string;
}

export interface DailyClosureRecord {
  date: string;
  closedAt: string;
  totalRevenue: number;
  totalOrders: number;
  cashTotal: number;
  qrTotal: number;
  notes?: string;
}

export interface StoreSettings {
  storeId: string;
  storeName: string;
  storeAddress?: string;
  contactPhone?: string;
  receiptPaperWidth: '58mm' | '80mm';
  thermalPrintMode: 'text_no_accents' | 'graphic_accents';
  receiptFooter?: string;
  wifiPassword?: string;
  wifiOnReceipt?: boolean;
  bankCode?: string;
  bankName?: string;
  bankAccount?: string;
  bankAccountName?: string;
  vietqrEnabled?: boolean;
  kitchenTicketPromptOnSave?: boolean;
}

export interface StaffProfile {
  id: string;
  email: string;
  name: string;
  role: AppRole;
  status: 'active' | 'suspended' | 'paused' | 'inactive';
  avatarUrl?: string;
  phone?: string;
}
