import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  INITIAL_AUDIT_EVENTS,
  INITIAL_CUSTOMERS,
  INITIAL_INVENTORY,
  INITIAL_ORDERS,
  INITIAL_PAYMENTS,
  INITIAL_SETTINGS,
  INITIAL_STAFF,
  INITIAL_STOCK_MOVEMENTS,
  INITIAL_WORKBOARD_TASKS,
  TODAY_ISO,
} from '../data/seedData';
import { TRANSLATIONS, TranslationPack } from '../data/translations';
import {
  AuditEvent,
  Customer,
  MaterialCategory,
  MaterialItem,
  MeasurementUnit,
  MeasurementVersion,
  MovementType,
  NavTab,
  Order,
  OrderPriority,
  OrderStage,
  PaymentMethod,
  PaymentRecord,
  ShopSettings,
  StaffMember,
  StaffRole,
  StockMovement,
  WorkboardStage,
  WorkboardTask,
} from '../types/atelier';

const STORAGE_KEY = 'stitchease_atelier_state_v2';

interface StoredState {
  settings: ShopSettings;
  staff: StaffMember[];
  activeStaffId: string;
  customers: Customer[];
  orders: Order[];
  tasks: WorkboardTask[];
  inventory: MaterialItem[];
  movements: StockMovement[];
  payments: PaymentRecord[];
  auditEvents: AuditEvent[];
  dismissedReminderIds: string[];
}

interface ActionResult {
  ok: boolean;
  error?: string;
  id?: string;
}

export const ORDER_STAGE_FLOW: OrderStage[] = [
  'Measured',
  'Cutting',
  'Stitching',
  'Fitting & Alteration',
  'Quality Check',
  'Ready',
  'Delivered',
];

const CURRENCY_SYMBOL: Record<ShopSettings['currency'], string> = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  INR: '₹',
};

interface AtelierContextValue {
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  globalSearch: string;
  setGlobalSearch: (q: string) => void;
  settings: ShopSettings;
  updateSettings: (patch: Partial<ShopSettings>) => void;
  t: TranslationPack;
  formatCurrency: (amount: number) => string;
  staff: StaffMember[];
  activeStaff: StaffMember;
  setActiveStaffId: (id: string) => void;
  canAccessTab: (tab: NavTab) => boolean;
  canPerform: (action: 'manage_shop' | 'manage_customers' | 'edit_orders' | 'void_payment' | 'record_payment' | 'manage_inventory' | 'manage_deliveries' | 'assign_tasks') => boolean;
  customers: Customer[];
  orders: Order[];
  tasks: WorkboardTask[];
  inventory: MaterialItem[];
  movements: StockMovement[];
  payments: PaymentRecord[];
  auditEvents: AuditEvent[];
  dismissedReminderIds: string[];
  dismissReminder: (id: string) => void;
  getOrderPaidAmount: (orderId: string) => number;
  getOrderBalanceDue: (orderId: string) => number;
  getCustomerBalance: (customerId: string) => number;
  getCustomerOrderCount: (customerId: string) => number;
  selectedOrderIdForDrawer: string | null;
  setSelectedOrderIdForDrawer: (id: string | null) => void;
  receiptModalPaymentId: string | null;
  setReceiptModalPaymentId: (id: string | null) => void;
  receiptModalOrderId: string | null;
  setReceiptModalOrderId: (id: string | null) => void;
  newOrderModalOpen: boolean;
  setNewOrderModalOpen: (open: boolean) => void;
  newCustomerModalOpen: boolean;
  setNewCustomerModalOpen: (open: boolean) => void;
  recordPaymentModalOrderId: string | null;
  setRecordPaymentModalOrderId: (orderId: string | null) => void;
  recordPaymentModalOpen: boolean;
  setRecordPaymentModalOpen: (open: boolean) => void;
  // CRUD mutations
  addCustomer: (input: {
    name: string;
    phone: string;
    email: string;
    address: string;
    tier: 'VIP' | 'Standard';
    notes?: string;
    forceDuplicate?: boolean;
  }) => ActionResult & { duplicateWarning?: string };
  updateCustomer: (id: string, patch: Partial<Customer>) => ActionResult;
  toggleArchiveCustomer: (id: string) => ActionResult;
  addMeasurementVersion: (
    customerId: string,
    input: {
      garmentCategory: string;
      sessionLabel: string;
      unit: MeasurementUnit;
      chestBust: number;
      waist: number;
      length: number;
      shoulder?: number;
      sleeve?: number;
      hip?: number;
      fitNotes: string;
    }
  ) => ActionResult;
  createOrder: (input: {
    customerId: string;
    measurementVersionId: string;
    garmentCategory: string;
    orderDate: string;
    promisedDate: string;
    promisedTimeLabel?: string;
    priority: OrderPriority;
    assignedWorkerId: string;
    agreedPrice: number;
    advanceAmount?: number;
    advanceMethod?: PaymentMethod;
    designNotes: string[];
    referenceUrl?: string;
    referenceTitle?: string;
    idempotencyKey?: string;
  }) => ActionResult;
  transitionOrderStage: (orderId: string, nextStage: OrderStage, note?: string) => ActionResult;
  cancelOrder: (orderId: string, reason: string) => ActionResult;
  reviseOrderPromisedDate: (orderId: string, newDate: string, reason: string) => ActionResult;
  addDesignRevision: (orderId: string, instructions: string) => ActionResult;
  addDesignReference: (orderId: string, title: string, imageUrl: string, type: 'Swatch' | 'Sketch' | 'Reference') => ActionResult;
  markOrderDelivered: (orderId: string, handoverNotes: string) => ActionResult;
  addWorkboardTask: (input: {
    orderNumber: string;
    garmentTitle: string;
    clientName: string;
    stage: WorkboardStage;
    assigneeId: string;
    dueDate: string;
    dueLabel: string;
  }) => ActionResult;
  moveTaskStage: (taskId: string, nextStage: WorkboardStage) => ActionResult;
  reassignTask: (taskId: string, assigneeId: string) => ActionResult;
  flagTaskBlocker: (taskId: string, reason: string) => ActionResult;
  clearTaskBlocker: (taskId: string) => ActionResult;
  addMaterialItem: (input: {
    sku: string;
    name: string;
    category: MaterialCategory;
    stockBalance: number;
    unit: MaterialItem['unit'];
    unitCost: number;
    lowStockThreshold: number;
  }) => ActionResult;
  recordStockMovement: (input: {
    materialId: string;
    type: MovementType;
    quantity: number;
    reason: string;
    orderNumber?: string;
    allowNegativeOverride?: boolean;
  }) => ActionResult;
  reorderLowStockAll: () => void;
  recordPayment: (input: {
    orderId: string;
    amount: number;
    method: PaymentMethod;
    date: string;
    referenceNote?: string;
    idempotencyKey?: string;
  }) => ActionResult;
  voidPayment: (paymentId: string, reason: string) => ActionResult;
  addStaffMember: (input: {
    name: string;
    title: string;
    role: StaffRole;
    specialty: string;
  }) => ActionResult;
  updateStaffRoleOrStatus: (staffId: string, patch: { role?: StaffRole; active?: boolean }) => ActionResult;
  logReportExport: (reportType: string, rowCount: number) => void;
  resetDemoData: () => void;
}

const AtelierContext = createContext<AtelierContextValue | null>(null);

function loadInitialState(): StoredState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredState;
      if (parsed && parsed.customers && parsed.orders && parsed.settings) {
        return parsed;
      }
    }
  } catch {
    // Fallback to initial seed
  }
  return {
    settings: INITIAL_SETTINGS,
    staff: INITIAL_STAFF,
    activeStaffId: INITIAL_STAFF[0].id,
    customers: INITIAL_CUSTOMERS,
    orders: INITIAL_ORDERS,
    tasks: INITIAL_WORKBOARD_TASKS,
    inventory: INITIAL_INVENTORY,
    movements: INITIAL_STOCK_MOVEMENTS,
    payments: INITIAL_PAYMENTS,
    auditEvents: INITIAL_AUDIT_EVENTS,
    dismissedReminderIds: [],
  };
}

export const AtelierProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<StoredState>(loadInitialState);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [globalSearch, setGlobalSearch] = useState('');
  const [selectedOrderIdForDrawer, setSelectedOrderIdForDrawer] = useState<string | null>(null);
  const [receiptModalPaymentId, setReceiptModalPaymentId] = useState<string | null>(null);
  const [receiptModalOrderId, setReceiptModalOrderId] = useState<string | null>(null);
  const [newOrderModalOpen, setNewOrderModalOpen] = useState(false);
  const [newCustomerModalOpen, setNewCustomerModalOpen] = useState(false);
  const [recordPaymentModalOpen, setRecordPaymentModalOpen] = useState(false);
  const [recordPaymentModalOrderId, setRecordPaymentModalOrderId] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota issues
    }
  }, [state]);

  useEffect(() => {
    const root = document.documentElement;
    if (state.settings.darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.settings.darkMode]);

  const activeStaff = useMemo(
    () => state.staff.find((s) => s.id === state.activeStaffId) || state.staff[0],
    [state.staff, state.activeStaffId]
  );

  const t = TRANSLATIONS[state.settings.language] || TRANSLATIONS.en;

  const formatCurrency = (amount: number) => {
    const sym = CURRENCY_SYMBOL[state.settings.currency] || '₹';
    const locale = state.settings.currency === 'INR' ? 'en-IN' : 'en-US';
    return `${sym}${amount.toLocaleString(locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const pushAudit = (
    prev: StoredState,
    action: string,
    target: string,
    summary: string,
    category: AuditEvent['category']
  ): AuditEvent[] => {
    const actor = prev.staff.find((s) => s.id === prev.activeStaffId) || prev.staff[0];
    const nowLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const event: AuditEvent = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      actor: actor.name,
      actorRole: actor.role,
      action,
      target,
      summary,
      timestamp: `Today, ${nowLabel}`,
      category,
    };
    return [event, ...prev.auditEvents].slice(0, 60);
  };

  const canAccessTab = (tab: NavTab): boolean => {
    const role = activeStaff.role;
    if (role === 'Owner' || role === 'Manager') return true;
    if (role === 'Designer') {
      return ['dashboard', 'customers', 'orders', 'workboard', 'inventory', 'settings'].includes(tab);
    }
    if (role === 'Worker') {
      return ['workboard', 'settings'].includes(tab);
    }
    if (role === 'Cashier') {
      return ['dashboard', 'orders', 'payments', 'deliveries', 'reports', 'settings'].includes(tab);
    }
    return true;
  };

  const canPerform = (
    action:
      | 'manage_shop'
      | 'manage_customers'
      | 'edit_orders'
      | 'void_payment'
      | 'record_payment'
      | 'manage_inventory'
      | 'manage_deliveries'
      | 'assign_tasks'
  ): boolean => {
    const role = activeStaff.role;
    switch (action) {
      case 'manage_shop':
        return role === 'Owner';
      case 'void_payment':
        return role === 'Owner' || role === 'Manager';
      case 'record_payment':
      case 'manage_deliveries':
        return role === 'Owner' || role === 'Manager' || role === 'Cashier';
      case 'manage_customers':
      case 'edit_orders':
        return role === 'Owner' || role === 'Manager' || role === 'Designer';
      case 'manage_inventory':
      case 'assign_tasks':
        return role === 'Owner' || role === 'Manager';
      default:
        return false;
    }
  };

  // Switch away from restricted tab if active role changes
  useEffect(() => {
    if (!canAccessTab(activeTab)) {
      setActiveTab(activeStaff.role === 'Worker' ? 'workboard' : 'dashboard');
    }
  }, [activeStaff.role]);

  const getOrderPaidAmount = (orderId: string): number => {
    return state.payments
      .filter((p) => p.orderId === orderId && p.status === 'Valid')
      .reduce((sum, p) => sum + p.amount, 0);
  };

  const getOrderBalanceDue = (orderId: string): number => {
    const order = state.orders.find((o) => o.id === orderId);
    if (!order || order.stage === 'Cancelled') return 0;
    return Math.max(0, order.agreedPrice - getOrderPaidAmount(orderId));
  };

  const getCustomerBalance = (customerId: string): number => {
    return state.orders
      .filter((o) => o.customerId === customerId && o.stage !== 'Cancelled')
      .reduce((sum, o) => sum + getOrderBalanceDue(o.id), 0);
  };

  const getCustomerOrderCount = (customerId: string): number => {
    return state.orders.filter((o) => o.customerId === customerId).length;
  };

  const updateSettings = (patch: Partial<ShopSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
      auditEvents: pushAudit(
        prev,
        'Updated atelier settings',
        prev.settings.shopName,
        `Updated configuration (${Object.keys(patch).join(', ')}).`,
        'admin'
      ),
    }));
  };

  const setActiveStaffId = (id: string) => {
    setState((prev) => ({ ...prev, activeStaffId: id }));
  };

  const dismissReminder = (id: string) => {
    setState((prev) => ({
      ...prev,
      dismissedReminderIds: prev.dismissedReminderIds.includes(id)
        ? prev.dismissedReminderIds
        : [...prev.dismissedReminderIds, id],
    }));
  };

  const addCustomer: AtelierContextValue['addCustomer'] = (input) => {
    const name = input.name.trim();
    const phone = input.phone.trim();
    if (!name || !phone) {
      return { ok: false, error: 'Customer name and phone number are required.' };
    }
    const normalizedPhone = phone.replace(/\D/g, '');
    const potentialDup = state.customers.find(
      (c) =>
        c.phone.replace(/\D/g, '') === normalizedPhone ||
        c.name.toLowerCase() === name.toLowerCase()
    );
    if (potentialDup && !input.forceDuplicate) {
      return {
        ok: false,
        duplicateWarning: `Possible duplicate found: ${potentialDup.name} (${potentialDup.phone}). Review before creating another record.`,
      };
    }

    const newCustomer: Customer = {
      id: `cust-${Date.now()}`,
      name,
      phone,
      email: input.email.trim(),
      address: input.address.trim() || 'On-file Atelier Client',
      tier: input.tier,
      avatarUrl: '',
      lastVisit: TODAY_ISO,
      notes: input.notes?.trim() || '',
      archived: false,
      measurements: [],
    };

    setState((prev) => ({
      ...prev,
      customers: [newCustomer, ...prev.customers],
      auditEvents: pushAudit(
        prev,
        'Created customer profile',
        newCustomer.name,
        `Added ${newCustomer.tier} client record (${newCustomer.phone}).`,
        'customer'
      ),
    }));
    return { ok: true, id: newCustomer.id };
  };

  const updateCustomer: AtelierContextValue['updateCustomer'] = (id, patch) => {
    setState((prev) => ({
      ...prev,
      customers: prev.customers.map((c) => (c.id === id ? { ...c, ...patch } : c)),
      auditEvents: pushAudit(
        prev,
        'Updated customer profile',
        patch.name || id,
        `Updated customer contact details.`,
        'customer'
      ),
    }));
    return { ok: true, id };
  };

  const toggleArchiveCustomer: AtelierContextValue['toggleArchiveCustomer'] = (id) => {
    const target = state.customers.find((c) => c.id === id);
    if (!target) return { ok: false, error: 'Customer not found.' };
    setState((prev) => ({
      ...prev,
      customers: prev.customers.map((c) => (c.id === id ? { ...c, archived: !c.archived } : c)),
      auditEvents: pushAudit(
        prev,
        target.archived ? 'Restored customer profile' : 'Archived customer profile',
        target.name,
        'Financial and order history preserved.',
        'customer'
      ),
    }));
    return { ok: true, id };
  };

  const addMeasurementVersion: AtelierContextValue['addMeasurementVersion'] = (customerId, input) => {
    if (!input.garmentCategory.trim()) {
      return { ok: false, error: 'Garment category is required.' };
    }
    if (input.chestBust <= 0 || input.waist <= 0 || input.length <= 0) {
      return { ok: false, error: 'Chest/Bust, Waist, and Length must be greater than zero.' };
    }
    const customer = state.customers.find((c) => c.id === customerId);
    if (!customer) return { ok: false, error: 'Customer not found.' };

    const nextNum = customer.measurements.length + 1;
    const versionLabel = `v${nextNum}`;
    const newVersion: MeasurementVersion = {
      id: `meas-${Date.now()}`,
      versionLabel,
      date: TODAY_ISO,
      sessionLabel: input.sessionLabel.trim() || 'Fit Session',
      garmentCategory: input.garmentCategory.trim(),
      unit: input.unit,
      chestBust: input.chestBust,
      waist: input.waist,
      length: input.length,
      shoulder: input.shoulder,
      sleeve: input.sleeve,
      hip: input.hip,
      fitNotes: input.fitNotes.trim() || 'Standard atelier ease.',
      recordedBy: activeStaff.name,
    };

    setState((prev) => ({
      ...prev,
      customers: prev.customers.map((c) =>
        c.id === customerId
          ? { ...c, lastVisit: TODAY_ISO, measurements: [newVersion, ...c.measurements] }
          : c
      ),
      auditEvents: pushAudit(
        prev,
        `Recorded measurement ${versionLabel}`,
        customer.name,
        `${input.garmentCategory} (${input.unit}) recorded; prior versions preserved.`,
        'measurement'
      ),
    }));
    return { ok: true, id: newVersion.id };
  };

  const createOrder: AtelierContextValue['createOrder'] = (input) => {
    if (input.idempotencyKey && state.orders.some((o) => o.idempotencyKey === input.idempotencyKey)) {
      return { ok: false, error: 'Duplicate submission prevented; order already exists.' };
    }
    const customer = state.customers.find((c) => c.id === input.customerId);
    if (!customer) return { ok: false, error: 'Please select a valid customer.' };
    if (!input.garmentCategory.trim()) return { ok: false, error: 'Garment category is required.' };
    if (input.promisedDate < input.orderDate) {
      return { ok: false, error: 'Promised delivery date cannot be earlier than the order date.' };
    }
    if (input.agreedPrice <= 0) {
      return { ok: false, error: 'Agreed order price must be greater than zero.' };
    }
    const worker = state.staff.find((s) => s.id === input.assignedWorkerId && s.active);
    if (!worker) {
      return { ok: false, error: 'Please assign an active staff member.' };
    }

    const meas = customer.measurements.find((m) => m.id === input.measurementVersionId);
    const nextNum = 1095 + state.orders.length;
    const orderNumber = `#SE-${nextNum}`;
    const orderId = `ord-${Date.now()}`;
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const newOrder: Order = {
      id: orderId,
      orderNumber,
      customerId: customer.id,
      garmentCategory: input.garmentCategory.trim(),
      measurementVersionId: meas?.id || 'baseline',
      measurementVersionLabel: meas?.versionLabel || 'Baseline',
      orderDate: input.orderDate,
      promisedDate: input.promisedDate,
      originalPromisedDate: input.promisedDate,
      promisedTimeLabel: input.promisedTimeLabel || '5:00 PM',
      priority: input.priority,
      stage: 'Measured',
      assignedWorkerId: worker.id,
      agreedPrice: input.agreedPrice,
      designNotes: input.designNotes.filter((n) => n.trim().length > 0),
      designReferences: input.referenceUrl
        ? [
            {
              id: `ref-${Date.now()}`,
              title: input.referenceTitle || 'Design Reference',
              imageUrl: input.referenceUrl,
              type: 'Reference',
              uploadedAt: TODAY_ISO,
              uploadedBy: activeStaff.name,
            },
          ]
        : [],
      designRevisions: [
        {
          id: `rev-${Date.now()}`,
          revisionLabel: 'Rev 1.0 (Initial)',
          instructions: input.designNotes.join(' ') || 'Standard bespoke tailoring specifications.',
          updatedAt: `${TODAY_ISO} ${nowTime}`,
          updatedBy: activeStaff.name,
        },
      ],
      statusHistory: [
        {
          id: `sh-${Date.now()}`,
          fromStatus: 'Created',
          toStatus: 'Measured',
          actor: activeStaff.name,
          timestamp: `${TODAY_ISO} ${nowTime}`,
          note: `Linked measurement ${meas?.versionLabel || 'Baseline'}`,
        },
      ],
      idempotencyKey: input.idempotencyKey,
    };

    const newPayments: PaymentRecord[] = [];
    if (input.advanceAmount && input.advanceAmount > 0) {
      if (input.advanceAmount > input.agreedPrice && !state.settings.allowOverpayment) {
        return { ok: false, error: 'Advance payment cannot exceed agreed order price.' };
      }
      newPayments.push({
        id: `pay-${Date.now()}`,
        paymentNumber: `#PAY-${9022 + state.payments.length}`,
        orderId,
        orderNumber,
        customerName: customer.name,
        amount: input.advanceAmount,
        method: input.advanceMethod || 'Card',
        date: input.orderDate,
        recordedBy: activeStaff.name,
        status: 'Valid',
        referenceNote: 'Initial order advance',
      });
    }

    const newTask: WorkboardTask = {
      id: `task-${Date.now()}`,
      orderNumber,
      orderId,
      garmentTitle: newOrder.garmentCategory,
      clientName: customer.name,
      stage: 'Cutting',
      assigneeId: worker.id,
      dueLabel: input.promisedDate === TODAY_ISO ? 'Today' : input.promisedDate,
      dueDate: input.promisedDate,
      isUrgent: input.priority === 'Urgent',
    };

    setState((prev) => ({
      ...prev,
      orders: [newOrder, ...prev.orders],
      payments: [...newPayments, ...prev.payments],
      tasks: [newTask, ...prev.tasks],
      auditEvents: pushAudit(
        prev,
        `Created order ${orderNumber}`,
        customer.name,
        `${newOrder.garmentCategory} assigned to ${worker.name}, due ${newOrder.promisedDate}.`,
        'order'
      ),
    }));
    return { ok: true, id: orderId };
  };

  const transitionOrderStage: AtelierContextValue['transitionOrderStage'] = (orderId, nextStage, note) => {
    const order = state.orders.find((o) => o.id === orderId);
    if (!order) return { ok: false, error: 'Order not found.' };
    if (order.stage === 'Cancelled' || order.stage === 'Delivered') {
      return { ok: false, error: `Orders in ${order.stage} state cannot transition.` };
    }
    if (nextStage === 'Delivered' && !canPerform('manage_deliveries')) {
      return { ok: false, error: 'Only Owner, Manager, or Cashier can mark an order Delivered.' };
    }

    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              stage: nextStage,
              deliveredAt: nextStage === 'Delivered' ? `${TODAY_ISO} ${nowTime}` : o.deliveredAt,
              deliveredBy: nextStage === 'Delivered' ? activeStaff.name : o.deliveredBy,
              statusHistory: [
                ...o.statusHistory,
                {
                  id: `sh-${Date.now()}`,
                  fromStatus: o.stage,
                  toStatus: nextStage,
                  actor: activeStaff.name,
                  timestamp: `${TODAY_ISO} ${nowTime}`,
                  note,
                },
              ],
            }
          : o
      ),
      auditEvents: pushAudit(
        prev,
        `Order ${order.orderNumber} moved to ${nextStage}`,
        order.orderNumber,
        `Stage changed from ${order.stage} to ${nextStage}.`,
        'order'
      ),
    }));
    return { ok: true, id: orderId };
  };

  const cancelOrder: AtelierContextValue['cancelOrder'] = (orderId, reason) => {
    if (!reason.trim()) return { ok: false, error: 'A cancellation reason is required.' };
    const order = state.orders.find((o) => o.id === orderId);
    if (!order) return { ok: false, error: 'Order not found.' };
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              stage: 'Cancelled',
              cancellationReason: reason.trim(),
              statusHistory: [
                ...o.statusHistory,
                {
                  id: `sh-${Date.now()}`,
                  fromStatus: o.stage,
                  toStatus: 'Cancelled',
                  actor: activeStaff.name,
                  timestamp: `${TODAY_ISO} ${nowTime}`,
                  note: reason.trim(),
                },
              ],
            }
          : o
      ),
      auditEvents: pushAudit(
        prev,
        `Cancelled order ${order.orderNumber}`,
        order.orderNumber,
        `Reason: ${reason.trim()}. Existing payments preserved for review.`,
        'order'
      ),
    }));
    return { ok: true, id: orderId };
  };

  const reviseOrderPromisedDate: AtelierContextValue['reviseOrderPromisedDate'] = (orderId, newDate, reason) => {
    if (!newDate || !reason.trim()) {
      return { ok: false, error: 'Revised date and reason are required.' };
    }
    const order = state.orders.find((o) => o.id === orderId);
    if (!order) return { ok: false, error: 'Order not found.' };
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              promisedDate: newDate,
              statusHistory: [
                ...o.statusHistory,
                {
                  id: `sh-${Date.now()}`,
                  fromStatus: o.stage,
                  toStatus: o.stage,
                  actor: activeStaff.name,
                  timestamp: `${TODAY_ISO} ${nowTime}`,
                  note: `Revised promised date from ${o.promisedDate} to ${newDate} (${reason.trim()})`,
                },
              ],
            }
          : o
      ),
      auditEvents: pushAudit(
        prev,
        `Revised delivery date for ${order.orderNumber}`,
        order.orderNumber,
        `New date ${newDate} (original ${order.originalPromisedDate} preserved). Reason: ${reason.trim()}`,
        'delivery'
      ),
    }));
    return { ok: true, id: orderId };
  };

  const addDesignRevision: AtelierContextValue['addDesignRevision'] = (orderId, instructions) => {
    if (!instructions.trim()) return { ok: false, error: 'Design instruction cannot be empty.' };
    const order = state.orders.find((o) => o.id === orderId);
    if (!order) return { ok: false, error: 'Order not found.' };
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const revNum = order.designRevisions.length + 1;
    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              designNotes: [instructions.trim(), ...o.designNotes],
              designRevisions: [
                {
                  id: `rev-${Date.now()}`,
                  revisionLabel: `Rev 1.${revNum} (Approved)`,
                  instructions: instructions.trim(),
                  updatedAt: `${TODAY_ISO} ${nowTime}`,
                  updatedBy: activeStaff.name,
                },
                ...o.designRevisions,
              ],
            }
          : o
      ),
      auditEvents: pushAudit(
        prev,
        `Updated design instructions for ${order.orderNumber}`,
        order.orderNumber,
        `Added revision 1.${revNum}.`,
        'order'
      ),
    }));
    return { ok: true, id: orderId };
  };

  const addDesignReference: AtelierContextValue['addDesignReference'] = (orderId, title, imageUrl, type) => {
    if (!title.trim() || !imageUrl.trim()) {
      return { ok: false, error: 'Reference title and valid image URL are required.' };
    }
    const order = state.orders.find((o) => o.id === orderId);
    if (!order) return { ok: false, error: 'Order not found.' };
    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              designReferences: [
                ...o.designReferences,
                {
                  id: `ref-${Date.now()}`,
                  title: title.trim(),
                  imageUrl: imageUrl.trim(),
                  type,
                  uploadedAt: TODAY_ISO,
                  uploadedBy: activeStaff.name,
                },
              ],
            }
          : o
      ),
      auditEvents: pushAudit(
        prev,
        `Attached ${type.toLowerCase()} reference`,
        order.orderNumber,
        `Added "${title.trim()}".`,
        'order'
      ),
    }));
    return { ok: true, id: orderId };
  };

  const markOrderDelivered: AtelierContextValue['markOrderDelivered'] = (orderId, handoverNotes) => {
    const order = state.orders.find((o) => o.id === orderId);
    if (!order) return { ok: false, error: 'Order not found.' };
    if (!canPerform('manage_deliveries')) {
      return { ok: false, error: 'Permission denied for delivery handover.' };
    }
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              stage: 'Delivered',
              handoverNotes: handoverNotes.trim() || o.handoverNotes,
              deliveredAt: `${TODAY_ISO} ${nowTime}`,
              deliveredBy: activeStaff.name,
              statusHistory: [
                ...o.statusHistory,
                {
                  id: `sh-${Date.now()}`,
                  fromStatus: o.stage,
                  toStatus: 'Delivered',
                  actor: activeStaff.name,
                  timestamp: `${TODAY_ISO} ${nowTime}`,
                  note: handoverNotes.trim() || 'Handed over to client',
                },
              ],
            }
          : o
      ),
      auditEvents: pushAudit(
        prev,
        `Delivered order ${order.orderNumber}`,
        order.orderNumber,
        `Handover confirmed by ${activeStaff.name}.`,
        'delivery'
      ),
    }));
    return { ok: true, id: orderId };
  };

  const addWorkboardTask: AtelierContextValue['addWorkboardTask'] = (input) => {
    const worker = state.staff.find((s) => s.id === input.assigneeId && s.active);
    if (!worker) return { ok: false, error: 'Selected employee is inactive or invalid.' };
    if (!input.garmentTitle.trim() || !input.clientName.trim()) {
      return { ok: false, error: 'Garment title and client name are required.' };
    }
    const newTask: WorkboardTask = {
      id: `task-${Date.now()}`,
      orderNumber: input.orderNumber.trim() || `#SE-${9500 + state.tasks.length}`,
      garmentTitle: input.garmentTitle.trim(),
      clientName: input.clientName.trim(),
      stage: input.stage,
      assigneeId: worker.id,
      dueLabel: input.dueLabel || input.dueDate,
      dueDate: input.dueDate,
    };
    setState((prev) => ({
      ...prev,
      tasks: [newTask, ...prev.tasks],
      auditEvents: pushAudit(
        prev,
        `Assigned task ${newTask.orderNumber}`,
        worker.name,
        `${newTask.garmentTitle} placed in ${newTask.stage}.`,
        'task'
      ),
    }));
    return { ok: true, id: newTask.id };
  };

  const moveTaskStage: AtelierContextValue['moveTaskStage'] = (taskId, nextStage) => {
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task) return { ok: false, error: 'Task not found.' };
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              stage: nextStage,
              dueLabel: nextStage === 'Ready for Handover' ? 'Ready' : t.dueLabel,
            }
          : t
      ),
      auditEvents: pushAudit(
        prev,
        `Task ${task.orderNumber} moved to ${nextStage}`,
        task.orderNumber,
        `Updated by ${activeStaff.name}.`,
        'task'
      ),
    }));
    return { ok: true, id: taskId };
  };

  const reassignTask: AtelierContextValue['reassignTask'] = (taskId, assigneeId) => {
    const worker = state.staff.find((s) => s.id === assigneeId && s.active);
    if (!worker) return { ok: false, error: 'Cannot assign to deactivated or unknown staff.' };
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task) return { ok: false, error: 'Task not found.' };
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, assigneeId } : t)),
      auditEvents: pushAudit(
        prev,
        `Reassigned task ${task.orderNumber}`,
        worker.name,
        `Assigned to ${worker.name}.`,
        'task'
      ),
    }));
    return { ok: true, id: taskId };
  };

  const flagTaskBlocker: AtelierContextValue['flagTaskBlocker'] = (taskId, reason) => {
    if (!reason.trim()) return { ok: false, error: 'Please provide a blocker reason.' };
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task) return { ok: false, error: 'Task not found.' };
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId ? { ...t, blockerReason: reason.trim(), isUrgent: true } : t
      ),
      auditEvents: pushAudit(
        prev,
        `Flagged blocker on ${task.orderNumber}`,
        task.orderNumber,
        reason.trim(),
        'task'
      ),
    }));
    return { ok: true, id: taskId };
  };

  const clearTaskBlocker: AtelierContextValue['clearTaskBlocker'] = (taskId) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, blockerReason: undefined } : t)),
    }));
    return { ok: true, id: taskId };
  };

  const addMaterialItem: AtelierContextValue['addMaterialItem'] = (input) => {
    const sku = input.sku.trim().toUpperCase();
    if (!sku || !input.name.trim()) {
      return { ok: false, error: 'SKU and material name are required.' };
    }
    if (state.inventory.some((m) => m.sku.toUpperCase() === sku)) {
      return { ok: false, error: `Duplicate SKU "${sku}" already exists in inventory.` };
    }
    const newItem: MaterialItem = {
      id: `mat-${Date.now()}`,
      sku,
      name: input.name.trim(),
      category: input.category,
      stockBalance: Math.max(0, input.stockBalance),
      unit: input.unit,
      unitCost: Math.max(0, input.unitCost),
      lowStockThreshold: Math.max(0, input.lowStockThreshold),
    };
    setState((prev) => ({
      ...prev,
      inventory: [newItem, ...prev.inventory],
      auditEvents: pushAudit(
        prev,
        `Added material ${newItem.sku}`,
        newItem.name,
        `Initial stock: ${newItem.stockBalance} ${newItem.unit}.`,
        'inventory'
      ),
    }));
    return { ok: true, id: newItem.id };
  };

  const recordStockMovement: AtelierContextValue['recordStockMovement'] = (input) => {
    const item = state.inventory.find((m) => m.id === input.materialId);
    if (!item) return { ok: false, error: 'Material not found.' };
    if (!input.reason.trim()) return { ok: false, error: 'A movement reason/reference is required.' };
    if (input.quantity <= 0) return { ok: false, error: 'Quantity must be greater than zero.' };

    const delta = input.type === 'Consumption' ? -input.quantity : input.quantity;
    const nextBalance = Number((item.stockBalance + delta).toFixed(2));
    if (nextBalance < 0 && !input.allowNegativeOverride) {
      return {
        ok: false,
        error: `Insufficient stock (${item.stockBalance} ${item.unit} available). Enable manager override to force adjustment.`,
      };
    }

    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const movement: StockMovement = {
      id: `mov-${Date.now()}`,
      materialId: item.id,
      materialName: item.name,
      type: input.type,
      quantityDelta: delta,
      previousBalance: item.stockBalance,
      newBalance: Math.max(0, nextBalance),
      orderNumber: input.orderNumber?.trim() || undefined,
      reason: input.reason.trim(),
      actor: activeStaff.name,
      timestamp: `${TODAY_ISO} ${nowTime}`,
    };

    setState((prev) => ({
      ...prev,
      inventory: prev.inventory.map((m) =>
        m.id === item.id ? { ...m, stockBalance: movement.newBalance, alertDismissed: false } : m
      ),
      movements: [movement, ...prev.movements],
      auditEvents: pushAudit(
        prev,
        `${input.type}: ${item.sku}`,
        item.name,
        `${delta > 0 ? '+' : ''}${delta} ${item.unit} (${input.reason.trim()}).`,
        'inventory'
      ),
    }));
    return { ok: true, id: movement.id };
  };

  const reorderLowStockAll = () => {
    const lowItems = state.inventory.filter((m) => m.stockBalance <= m.lowStockThreshold);
    if (lowItems.length === 0) return;
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const newMovements: StockMovement[] = lowItems.map((item, idx) => {
      const restockAmt = Math.max(20, item.lowStockThreshold * 2);
      return {
        id: `mov-${Date.now()}-${idx}`,
        materialId: item.id,
        materialName: item.name,
        type: 'Receipt',
        quantityDelta: restockAmt,
        previousBalance: item.stockBalance,
        newBalance: Number((item.stockBalance + restockAmt).toFixed(2)),
        reason: 'Atelier batch replenishment order',
        actor: activeStaff.name,
        timestamp: `${TODAY_ISO} ${nowTime}`,
      };
    });

    setState((prev) => ({
      ...prev,
      inventory: prev.inventory.map((m) => {
        const mov = newMovements.find((nm) => nm.materialId === m.id);
        return mov ? { ...m, stockBalance: mov.newBalance, alertDismissed: false } : m;
      }),
      movements: [...newMovements, ...prev.movements],
      auditEvents: pushAudit(
        prev,
        `Replenished ${lowItems.length} low-stock materials`,
        'Inventory Batch',
        lowItems.map((i) => i.sku).join(', '),
        'inventory'
      ),
    }));
  };

  const recordPayment: AtelierContextValue['recordPayment'] = (input) => {
    if (input.idempotencyKey && state.payments.some((p) => p.idempotencyKey === input.idempotencyKey)) {
      return { ok: false, error: 'Duplicate payment submission blocked; existing record preserved.' };
    }
    const order = state.orders.find((o) => o.id === input.orderId);
    if (!order) return { ok: false, error: 'Please select a valid order.' };
    if (input.amount <= 0) return { ok: false, error: 'Payment amount must be greater than zero.' };
    const balance = getOrderBalanceDue(order.id);
    if (input.amount > balance && !state.settings.allowOverpayment) {
      return {
        ok: false,
        error: `Amount exceeds remaining balance (${formatCurrency(balance)}).`,
      };
    }
    const customer = state.customers.find((c) => c.id === order.customerId);
    const paymentId = `pay-${Date.now()}`;
    const paymentNumber = `#PAY-${9022 + state.payments.length}`;

    const newPayment: PaymentRecord = {
      id: paymentId,
      paymentNumber,
      orderId: order.id,
      orderNumber: order.orderNumber,
      customerName: customer?.name || 'Atelier Client',
      amount: Number(input.amount.toFixed(2)),
      method: input.method,
      date: input.date || TODAY_ISO,
      recordedBy: activeStaff.name,
      status: 'Valid',
      referenceNote: input.referenceNote?.trim() || 'Client payment',
      idempotencyKey: input.idempotencyKey,
    };

    setState((prev) => ({
      ...prev,
      payments: [newPayment, ...prev.payments],
      auditEvents: pushAudit(
        prev,
        `Payment received (${formatCurrency(newPayment.amount)})`,
        order.orderNumber,
        `${newPayment.method} recorded for ${newPayment.customerName}.`,
        'payment'
      ),
    }));
    return { ok: true, id: paymentId };
  };

  const voidPayment: AtelierContextValue['voidPayment'] = (paymentId, reason) => {
    if (!canPerform('void_payment')) {
      return { ok: false, error: 'Only Owner or Manager roles may void or correct a payment.' };
    }
    if (!reason.trim()) return { ok: false, error: 'A correction/void reason is required for audit trail.' };
    const target = state.payments.find((p) => p.id === paymentId);
    if (!target) return { ok: false, error: 'Payment record not found.' };
    if (target.status === 'Voided') return { ok: false, error: 'Payment is already voided.' };
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    setState((prev) => ({
      ...prev,
      payments: prev.payments.map((p) =>
        p.id === paymentId
          ? {
              ...p,
              status: 'Voided',
              voidReason: reason.trim(),
              voidedBy: activeStaff.name,
              voidedAt: `${TODAY_ISO} ${nowTime}`,
            }
          : p
      ),
      auditEvents: pushAudit(
        prev,
        `Voided payment ${target.paymentNumber}`,
        target.orderNumber,
        `Voided ${formatCurrency(target.amount)} — Reason: ${reason.trim()}.`,
        'payment'
      ),
    }));
    return { ok: true, id: paymentId };
  };

  const addStaffMember: AtelierContextValue['addStaffMember'] = (input) => {
    if (!input.name.trim()) return { ok: false, error: 'Staff member name is required.' };
    const parts = input.name.trim().split(/\s+/);
    const initials = parts.map((p) => p[0]?.toUpperCase() || '').join('').slice(0, 2);
    const newStaff: StaffMember = {
      id: `staff-${Date.now()}`,
      name: input.name.trim(),
      title: input.title.trim() || input.role,
      role: input.role,
      specialty: input.specialty.trim() || 'General Tailoring',
      avatarUrl: '',
      initials,
      active: true,
      completedThisWeek: 0,
    };
    setState((prev) => ({
      ...prev,
      staff: [...prev.staff, newStaff],
      auditEvents: pushAudit(
        prev,
        `Invited staff ${newStaff.name}`,
        newStaff.role,
        `Added ${newStaff.name} as ${newStaff.role}.`,
        'admin'
      ),
    }));
    return { ok: true, id: newStaff.id };
  };

  const updateStaffRoleOrStatus: AtelierContextValue['updateStaffRoleOrStatus'] = (staffId, patch) => {
    const target = state.staff.find((s) => s.id === staffId);
    if (!target) return { ok: false, error: 'Staff member not found.' };
    if (staffId === state.activeStaffId && patch.active === false) {
      return { ok: false, error: 'Cannot deactivate the currently active user session.' };
    }
    setState((prev) => ({
      ...prev,
      staff: prev.staff.map((s) => (s.id === staffId ? { ...s, ...patch } : s)),
      auditEvents: pushAudit(
        prev,
        `Updated staff account ${target.name}`,
        target.name,
        `Role: ${patch.role || target.role}, Active: ${patch.active ?? target.active}.`,
        'admin'
      ),
    }));
    return { ok: true, id: staffId };
  };

  const logReportExport = (reportType: string, rowCount: number) => {
    setState((prev) => ({
      ...prev,
      auditEvents: pushAudit(
        prev,
        `Exported ${reportType} report`,
        'Reports',
        `Downloaded CSV with ${rowCount} records.`,
        'admin'
      ),
    }));
  };

  const resetDemoData = () => {
    localStorage.removeItem(STORAGE_KEY);
    setState({
      settings: INITIAL_SETTINGS,
      staff: INITIAL_STAFF,
      activeStaffId: INITIAL_STAFF[0].id,
      customers: INITIAL_CUSTOMERS,
      orders: INITIAL_ORDERS,
      tasks: INITIAL_WORKBOARD_TASKS,
      inventory: INITIAL_INVENTORY,
      movements: INITIAL_STOCK_MOVEMENTS,
      payments: INITIAL_PAYMENTS,
      auditEvents: INITIAL_AUDIT_EVENTS,
      dismissedReminderIds: [],
    });
  };

  return (
    <AtelierContext.Provider
      value={{
        activeTab,
        setActiveTab,
        globalSearch,
        setGlobalSearch,
        settings: state.settings,
        updateSettings,
        t,
        formatCurrency,
        staff: state.staff,
        activeStaff,
        setActiveStaffId,
        canAccessTab,
        canPerform,
        customers: state.customers,
        orders: state.orders,
        tasks: state.tasks,
        inventory: state.inventory,
        movements: state.movements,
        payments: state.payments,
        auditEvents: state.auditEvents,
        dismissedReminderIds: state.dismissedReminderIds,
        dismissReminder,
        getOrderPaidAmount,
        getOrderBalanceDue,
        getCustomerBalance,
        getCustomerOrderCount,
        selectedOrderIdForDrawer,
        setSelectedOrderIdForDrawer,
        receiptModalPaymentId,
        setReceiptModalPaymentId,
        receiptModalOrderId,
        setReceiptModalOrderId,
        newOrderModalOpen,
        setNewOrderModalOpen,
        newCustomerModalOpen,
        setNewCustomerModalOpen,
        recordPaymentModalOrderId,
        setRecordPaymentModalOrderId,
        recordPaymentModalOpen,
        setRecordPaymentModalOpen,
        addCustomer,
        updateCustomer,
        toggleArchiveCustomer,
        addMeasurementVersion,
        createOrder,
        transitionOrderStage,
        cancelOrder,
        reviseOrderPromisedDate,
        addDesignRevision,
        addDesignReference,
        markOrderDelivered,
        addWorkboardTask,
        moveTaskStage,
        reassignTask,
        flagTaskBlocker,
        clearTaskBlocker,
        addMaterialItem,
        recordStockMovement,
        reorderLowStockAll,
        recordPayment,
        voidPayment,
        addStaffMember,
        updateStaffRoleOrStatus,
        logReportExport,
        resetDemoData,
      }}
    >
      {children}
    </AtelierContext.Provider>
  );
};

export function useAtelier() {
  const ctx = useContext(AtelierContext);
  if (!ctx) throw new Error('useAtelier must be used within AtelierProvider');
  return ctx;
}
