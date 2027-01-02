/**
 * Typed frontend API client for Module 3: Orders & Designer Studio.
 * All calls go through the shared apiRequest helper (Bearer token + JSON envelope).
 */
import { apiRequest } from './client';
import { CustomerDto } from './customers';

// ─── Enumerations ────────────────────────────────────────────────────────────

export type OrderStageApi =
  | 'Measured'
  | 'Cutting'
  | 'Stitching'
  | 'Fitting & Alteration'
  | 'Quality Check'
  | 'Ready'
  | 'Delivered'
  | 'Cancelled';

export type OrderPriorityApi = 'Urgent' | 'Normal' | 'Low';
export type DesignRefType = 'Swatch' | 'Sketch' | 'Reference';

// ─── Response DTOs ───────────────────────────────────────────────────────────

export interface AssigneeDto {
  id: string;
  name: string;
  role: string;
  title: string;
  initials: string;
}

export interface OrderCustomerDto {
  id: string;
  customerCode: string;
  name: string;
  phone: string;
  tier: CustomerDto['tier'];
}

export interface StatusHistoryItemDto {
  id: string;
  fromStatus: string;
  toStatus: string;
  actor: string;
  note: string;
  timestamp: string;
}

export interface DesignRevisionDto {
  id: string;
  revisionNumber: number;
  revisionLabel: string;
  instructions: string;
  updatedBy: string;
  updatedAt: string;
}

export interface DesignReferenceDto {
  id: string;
  title: string;
  referenceUrl: string;
  type: DesignRefType;
  uploadedBy: string;
  uploadedAt: string;
}

export interface MeasurementSnapshotDto {
  id: string;
  versionLabel: string;
  date?: string;
  recordedBy?: string;
  garmentCategory: string;
  unit: 'in' | 'cm';
  chestBust: number;
  waist: number;
  length: number;
  shoulder: number | null;
  sleeve: number | null;
  hip: number | null;
  fitNotes: string;
}

export interface OrderDto {
  id: string;
  orderNumber: string;
  customerId: string;
  customer: OrderCustomerDto;
  measurementVersionId: string | null;
  measurementVersionLabel: string;
  garmentCategory: string;
  orderDate: string;
  promisedDate: string;
  originalPromisedDate: string;
  promisedTimeLabel: string;
  priority: OrderPriorityApi;
  stage: OrderStageApi;
  assignedMembershipId: string | null;
  assignee: AssigneeDto | null;
  agreedPrice: number;
  designNotes: string[];
  cancellationReason: string;
  handoverNotes: string;
  deliveredAt: string | null;
  deliveredBy: string | null;
  createdAt: string;
  updatedAt: string;
  // Detail-only fields (present when fetched individually):
  measurementSnapshot?: MeasurementSnapshotDto | null;
  statusHistory?: StatusHistoryItemDto[];
  designRevisions?: DesignRevisionDto[];
  designReferences?: DesignReferenceDto[];
}

export interface OrderListDto {
  orders: OrderDto[];
  total: number;
  limit: number;
  offset: number;
}

export interface AssignableStaffDto {
  staff: AssigneeDto[];
}

// ─── Input types ─────────────────────────────────────────────────────────────

export interface CreateOrderInput {
  customerId: string;
  measurementVersionId?: string | null;
  garmentCategory: string;
  orderDate?: string;
  promisedDate: string;
  promisedTimeLabel?: string;
  priority?: OrderPriorityApi;
  assignedMembershipId?: string | null;
  agreedPrice: number;
  designNotes?: string[];
  idempotencyKey?: string;
}

export interface UpdateOrderInput {
  garmentCategory?: string;
  promisedDate?: string;
  promisedTimeLabel?: string;
  priority?: OrderPriorityApi;
  assignedMembershipId?: string | null;
  designNotes?: string[];
  handoverNotes?: string;
}

export interface TransitionOrderInput {
  toStage: OrderStageApi;
  note?: string;
  handoverNotes?: string;
}

export interface ListOrdersParams {
  stage?: OrderStageApi | '';
  priority?: OrderPriorityApi | '';
  search?: string;
  customerId?: string;
  assignedMembershipId?: string;
  limit?: number;
  offset?: number;
}

// ─── Browser event (mirrors the customer pattern) ────────────────────────────

export const ORDERS_CHANGED_EVENT = 'stitchease:orders-changed';

export function emitOrdersChanged(orderId?: string): void {
  window.dispatchEvent(new CustomEvent(ORDERS_CHANGED_EVENT, { detail: { orderId } }));
}

// ─── API client ──────────────────────────────────────────────────────────────

export const ordersApi = {
  /** List and filter orders for the authenticated tenant. */
  list: (params: ListOrdersParams = {}) => {
    const q = new URLSearchParams();
    if (params.stage) q.set('stage', params.stage);
    if (params.priority) q.set('priority', params.priority);
    if (params.search) q.set('search', params.search);
    if (params.customerId) q.set('customerId', params.customerId);
    if (params.assignedMembershipId) q.set('assignedMembershipId', params.assignedMembershipId);
    if (params.limit !== undefined) q.set('limit', String(params.limit));
    if (params.offset !== undefined) q.set('offset', String(params.offset));
    const qs = q.toString();
    return apiRequest<OrderListDto>(`/api/v1/orders${qs ? `?${qs}` : ''}`);
  },

  /** Fetch single order with full detail (measurement snapshot, history, design studio). */
  get: (orderId: string) => apiRequest<OrderDto>(`/api/v1/orders/${orderId}`),

  /** List active staff members available for assignment. */
  listAssignableStaff: () => apiRequest<AssignableStaffDto>('/api/v1/orders/assignable-staff'),

  /** Create a new stitching order (idempotent via Idempotency-Key header). */
  create: (input: CreateOrderInput, idempotencyKey?: string) => {
    const headers: Record<string, string> = {};
    if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
    return apiRequest<OrderDto>('/api/v1/orders', {
      method: 'POST',
      headers,
      body: {
        customerId: input.customerId,
        measurementVersionId: input.measurementVersionId ?? null,
        garmentCategory: input.garmentCategory,
        orderDate: input.orderDate,
        promisedDate: input.promisedDate,
        promisedTimeLabel: input.promisedTimeLabel,
        priority: input.priority ?? 'Normal',
        assignedMembershipId: input.assignedMembershipId ?? null,
        agreedPrice: input.agreedPrice,
        designNotes: input.designNotes ?? [],
        idempotencyKey: idempotencyKey,
      },
    });
  },

  /** Update editable fields (preserves originalPromisedDate and measurement link). */
  update: (orderId: string, input: UpdateOrderInput) =>
    apiRequest<OrderDto>(`/api/v1/orders/${orderId}`, {
      method: 'PATCH',
      body: input,
    }),

  /** Advance or roll back one stage in the lifecycle. */
  transition: (orderId: string, input: TransitionOrderInput) =>
    apiRequest<OrderDto>(`/api/v1/orders/${orderId}/transition`, {
      method: 'POST',
      body: input,
    }),

  /** Cancel an order with a mandatory reason. */
  cancel: (orderId: string, reason: string) =>
    apiRequest<OrderDto>(`/api/v1/orders/${orderId}/cancel`, {
      method: 'POST',
      body: { reason },
    }),

  /** Add an approved design instruction revision. */
  addDesignRevision: (orderId: string, instructions: string) =>
    apiRequest<OrderDto>(`/api/v1/orders/${orderId}/design-revisions`, {
      method: 'POST',
      body: { instructions },
    }),

  /** Attach a validated swatch/sketch/reference URL. */
  addDesignReference: (
    orderId: string,
    title: string,
    referenceUrl: string,
    type: DesignRefType
  ) =>
    apiRequest<OrderDto>(`/api/v1/orders/${orderId}/design-references`, {
      method: 'POST',
      body: { title, referenceUrl, type },
    }),
};
