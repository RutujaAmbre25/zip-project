export type NavTab =
  | 'dashboard'
  | 'customers'
  | 'orders'
  | 'workboard'
  | 'inventory'
  | 'payments'
  | 'deliveries'
  | 'reports'
  | 'settings';

export type StaffRole = 'Owner' | 'Manager' | 'Designer' | 'Worker' | 'Cashier';

export type LanguageCode = 'en' | 'es' | 'fr' | 'hi' | 'mr';

export type MeasurementUnit = 'in' | 'cm';

export type OrderStage =
  | 'Measured'
  | 'Cutting'
  | 'Stitching'
  | 'Fitting & Alteration'
  | 'Quality Check'
  | 'Ready'
  | 'Delivered'
  | 'Cancelled';

export type WorkboardStage =
  | 'Cutting'
  | 'Stitching'
  | 'Fitting & Alteration'
  | 'Quality Check'
  | 'Ready for Handover';

export type OrderPriority = 'Urgent' | 'Normal' | 'Low';

export type PaymentMethod = 'Card' | 'Bank Transfer' | 'Cash' | 'UPI';

export type PaymentStatus = 'Valid' | 'Voided' | 'Adjusted';

export type MaterialCategory = 'Fabric' | 'Lining' | 'Trims' | 'Accessories';

export type MovementType = 'Receipt' | 'Consumption' | 'Adjustment';

export interface StaffMember {
  id: string;
  name: string;
  title: string;
  role: StaffRole;
  specialty: string;
  avatarUrl: string;
  initials: string;
  active: boolean;
  completedThisWeek: number;
}

export interface MeasurementVersion {
  id: string;
  versionLabel: string;
  date: string;
  sessionLabel: string;
  garmentCategory: string;
  unit: MeasurementUnit;
  chestBust: number;
  waist: number;
  length: number;
  shoulder?: number;
  sleeve?: number;
  hip?: number;
  fitNotes: string;
  recordedBy: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  tier: 'VIP' | 'Standard';
  avatarUrl: string;
  lastVisit: string;
  notes?: string;
  archived: boolean;
  measurements: MeasurementVersion[];
}

export interface DesignReference {
  id: string;
  title: string;
  imageUrl: string;
  type: 'Swatch' | 'Sketch' | 'Reference';
  uploadedAt: string;
  uploadedBy: string;
}

export interface DesignRevision {
  id: string;
  revisionLabel: string;
  instructions: string;
  updatedAt: string;
  updatedBy: string;
}

export interface OrderStatusHistory {
  id: string;
  fromStatus: OrderStage | 'Created';
  toStatus: OrderStage;
  actor: string;
  timestamp: string;
  note?: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerId: string;
  garmentCategory: string;
  measurementVersionId: string;
  measurementVersionLabel: string;
  orderDate: string; // YYYY-MM-DD
  promisedDate: string; // YYYY-MM-DD
  originalPromisedDate: string; // YYYY-MM-DD
  promisedTimeLabel?: string; // e.g., "4:00 PM"
  priority: OrderPriority;
  stage: OrderStage;
  assignedWorkerId: string;
  agreedPrice: number;
  designNotes: string[];
  designReferences: DesignReference[];
  designRevisions: DesignRevision[];
  statusHistory: OrderStatusHistory[];
  handoverNotes?: string;
  deliveredAt?: string;
  deliveredBy?: string;
  cancellationReason?: string;
  idempotencyKey?: string;
}

export interface WorkboardTask {
  id: string;
  orderNumber: string;
  orderId?: string;
  garmentTitle: string;
  clientName: string;
  stage: WorkboardStage;
  assigneeId: string;
  dueLabel: string;
  dueDate: string; // YYYY-MM-DD
  isUrgent?: boolean;
  blockerReason?: string;
  notes?: string;
}

export interface MaterialItem {
  id: string;
  sku: string;
  name: string;
  category: MaterialCategory;
  stockBalance: number;
  unit: 'meters' | 'pcs' | 'yards' | 'spools';
  unitCost: number;
  lowStockThreshold: number;
  alertDismissed?: boolean;
}

export interface StockMovement {
  id: string;
  materialId: string;
  materialName: string;
  type: MovementType;
  quantityDelta: number;
  previousBalance: number;
  newBalance: number;
  orderNumber?: string;
  reason: string;
  actor: string;
  timestamp: string;
}

export interface PaymentRecord {
  id: string;
  paymentNumber: string;
  orderId: string;
  orderNumber: string;
  customerName: string;
  amount: number;
  method: PaymentMethod;
  date: string; // YYYY-MM-DD
  recordedBy: string;
  status: PaymentStatus;
  referenceNote?: string;
  voidReason?: string;
  voidedBy?: string;
  voidedAt?: string;
  idempotencyKey?: string;
}

export interface AuditEvent {
  id: string;
  actor: string;
  actorRole: StaffRole;
  action: string;
  target: string;
  summary: string;
  timestamp: string;
  category: 'order' | 'payment' | 'measurement' | 'customer' | 'inventory' | 'task' | 'delivery' | 'admin';
}

export interface ShopSettings {
  shopName: string;
  shopSubtitle: string;
  address: string;
  phone: string;
  email: string;
  currency: 'USD' | 'EUR' | 'GBP' | 'INR';
  timeZone: string;
  defaultUnit: MeasurementUnit;
  language: LanguageCode;
  reminderLeadDays: number;
  allowOverpayment: boolean;
  darkMode: boolean;
}
