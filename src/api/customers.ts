import { apiRequest } from './client';
import { MeasurementUnit } from '../types/atelier';

export interface MeasurementVersionDto {
  id: string;
  customerId: string;
  versionNumber: number;
  versionLabel: string;
  date: string;
  sessionLabel: string;
  garmentCategory: string;
  unit: MeasurementUnit;
  chestBust: number;
  waist: number;
  length: number;
  shoulder: number | null;
  sleeve: number | null;
  hip: number | null;
  fitNotes: string;
  recordedBy: string;
  createdAt: string;
}

export interface CustomerDto {
  id: string;
  customerCode: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  tier: 'VIP' | 'Standard';
  notes: string;
  archived: boolean;
  lastVisit: string;
  initials: string;
  measurementCount: number;
  measurements?: MeasurementVersionDto[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateCustomerInput {
  name: string;
  phone: string;
  email?: string;
  address?: string;
  tier?: 'VIP' | 'Standard';
  notes?: string;
  forceDuplicate?: boolean;
}

export interface UpdateCustomerInput {
  name?: string;
  phone?: string;
  email?: string;
  address?: string;
  tier?: 'VIP' | 'Standard';
  notes?: string;
}

export interface CreateMeasurementInput {
  garmentCategory: string;
  sessionLabel?: string;
  unit: MeasurementUnit;
  chestBust: number;
  waist: number;
  length: number;
  shoulder?: number | null;
  sleeve?: number | null;
  hip?: number | null;
  fitNotes?: string;
}

export interface DuplicateCandidateDto {
  id: string;
  customerCode: string;
  name: string;
  phone: string;
  email: string;
  archived: boolean;
}

// Lightweight browser event so modals opened from TopBar/Dashboard refresh CustomersView.
export const CUSTOMERS_CHANGED_EVENT = 'stitchease:customers-changed';

export function emitCustomersChanged(customerId?: string): void {
  window.dispatchEvent(new CustomEvent(CUSTOMERS_CHANGED_EVENT, { detail: { customerId } }));
}

export const customersApi = {
  list: (params: {
    search?: string;
    status?: 'active' | 'archived' | 'all';
    tier?: 'VIP' | 'Standard' | '';
    limit?: number;
    offset?: number;
  } = {}) => {
    const query = new URLSearchParams();
    if (params.search) query.set('search', params.search);
    if (params.status) query.set('status', params.status);
    if (params.tier) query.set('tier', params.tier);
    if (params.limit !== undefined) query.set('limit', String(params.limit));
    if (params.offset !== undefined) query.set('offset', String(params.offset));
    const qs = query.toString();
    return apiRequest<{
      customers: CustomerDto[];
      total: number;
      limit: number;
      offset: number;
    }>(`/api/v1/customers${qs ? `?${qs}` : ''}`);
  },

  get: (customerId: string) => apiRequest<CustomerDto>(`/api/v1/customers/${customerId}`),

  create: (input: CreateCustomerInput) =>
    apiRequest<CustomerDto>('/api/v1/customers', {
      method: 'POST',
      body: input,
    }),

  update: (customerId: string, input: UpdateCustomerInput) =>
    apiRequest<CustomerDto>(`/api/v1/customers/${customerId}`, {
      method: 'PATCH',
      body: input,
    }),

  archive: (customerId: string) =>
    apiRequest<CustomerDto>(`/api/v1/customers/${customerId}/archive`, {
      method: 'POST',
    }),

  restore: (customerId: string) =>
    apiRequest<CustomerDto>(`/api/v1/customers/${customerId}/restore`, {
      method: 'POST',
    }),

  listMeasurements: (customerId: string) =>
    apiRequest<{ measurements: MeasurementVersionDto[] }>(
      `/api/v1/customers/${customerId}/measurements`
    ),

  createMeasurement: (customerId: string, input: CreateMeasurementInput) =>
    apiRequest<MeasurementVersionDto>(`/api/v1/customers/${customerId}/measurements`, {
      method: 'POST',
      body: input,
    }),
};
