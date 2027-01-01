import { apiRequest } from './client';
import { LanguageCode, MeasurementUnit, NavTab, StaffRole } from '../types/atelier';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  isActive: boolean;
  createdAt: string;
}

export interface TenantMembershipDto {
  id: string;
  tenantId: string;
  userId: string;
  name: string;
  email: string;
  role: StaffRole;
  title: string;
  specialty: string;
  status: 'active' | 'deactivated';
  active: boolean;
  initials: string;
  createdAt: string;
  updatedAt: string;
}

export interface TenantProfileDto {
  id: string;
  shopName: string;
  shopSubtitle: string;
  slug: string;
  phone: string;
  email: string;
  address: string;
  currency: 'INR' | 'USD' | 'EUR' | 'GBP';
  timeZone: string;
  defaultUnit: MeasurementUnit;
  language: LanguageCode;
  reminderLeadDays: number;
  allowOverpayment: boolean;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuthBundle {
  user: AuthUser;
  membership: TenantMembershipDto;
  tenant: TenantProfileDto;
  permissions: string[];
  allowedTabs: NavTab[];
  token?: string;
}

export interface StaffInvitationDto {
  id: string;
  email: string;
  fullName: string;
  title: string;
  specialty: string;
  role: StaffRole;
  status: 'pending' | 'accepted' | 'revoked' | 'expired';
  expiresAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  inviteToken?: string;
}

export interface BackendAuditEventDto {
  id: string;
  actor: string;
  actorRole: StaffRole;
  action: string;
  category: string;
  target: string;
  summary: string;
  metadata: Record<string, unknown> | null;
  timestamp: string;
}

export interface RegisterInput {
  shopName: string;
  ownerName: string;
  email: string;
  phone: string;
  password: string;
  shopSubtitle?: string;
  address?: string;
  currency?: TenantProfileDto['currency'];
  defaultUnit?: MeasurementUnit;
  language?: LanguageCode;
  timeZone?: string;
}

export const authApi = {
  register: (input: RegisterInput) =>
    apiRequest<AuthBundle>('/api/v1/auth/register', {
      method: 'POST',
      body: input,
      skipAuthCallback: true,
    }),

  login: (email: string, password: string) =>
    apiRequest<AuthBundle>('/api/v1/auth/login', {
      method: 'POST',
      body: { email, password },
      skipAuthCallback: true,
    }),

  logout: () =>
    apiRequest<{ loggedOut: boolean }>('/api/v1/auth/logout', {
      method: 'POST',
      skipAuthCallback: true,
    }),

  getMe: () =>
    apiRequest<AuthBundle>('/api/v1/auth/me', {
      skipAuthCallback: true,
    }),

  updateOwnProfile: (input: { fullName?: string; currentPassword?: string; newPassword?: string }) =>
    apiRequest<{ user: AuthUser }>('/api/v1/auth/me', {
      method: 'PATCH',
      body: input,
    }),

  acceptInvitation: (input: { token: string; password: string; fullName?: string }) =>
    apiRequest<AuthBundle>('/api/v1/auth/invitations/accept', {
      method: 'POST',
      body: input,
      skipAuthCallback: true,
    }),

  requestRecovery: (email: string) =>
    apiRequest<{ message: string }>('/api/v1/auth/recovery/request', {
      method: 'POST',
      body: { email },
      skipAuthCallback: true,
    }),

  resetRecovery: (token: string, newPassword: string) =>
    apiRequest<{ reset: boolean; message: string }>('/api/v1/auth/recovery/reset', {
      method: 'POST',
      body: { token, newPassword },
      skipAuthCallback: true,
    }),

  getTenant: () => apiRequest<TenantProfileDto>('/api/v1/tenant'),

  updateTenant: (patch: Partial<{
    shopName: string;
    shopSubtitle: string;
    phone: string;
    email: string;
    address: string;
    currency: TenantProfileDto['currency'];
    timeZone: string;
    defaultUnit: MeasurementUnit;
    language: LanguageCode;
    reminderLeadDays: number;
    allowOverpayment: boolean;
  }>) =>
    apiRequest<TenantProfileDto>('/api/v1/tenant', {
      method: 'PATCH',
      body: patch,
    }),

  listStaff: () => apiRequest<{ staff: TenantMembershipDto[] }>('/api/v1/staff'),

  updateStaff: (
    membershipId: string,
    patch: Partial<{ role: StaffRole; status: 'active' | 'deactivated'; title: string; specialty: string }>
  ) =>
    apiRequest<TenantMembershipDto>(`/api/v1/staff/${membershipId}`, {
      method: 'PATCH',
      body: patch,
    }),

  listInvitations: () =>
    apiRequest<{ invitations: StaffInvitationDto[] }>('/api/v1/staff/invitations'),

  createInvitation: (input: {
    email: string;
    fullName: string;
    role: StaffRole;
    title?: string;
    specialty?: string;
  }) =>
    apiRequest<StaffInvitationDto>('/api/v1/staff/invitations', {
      method: 'POST',
      body: input,
    }),

  revokeInvitation: (invitationId: string) =>
    apiRequest<StaffInvitationDto>(`/api/v1/staff/invitations/${invitationId}/revoke`, {
      method: 'POST',
    }),

  listAuditEvents: (params: { search?: string; limit?: number; offset?: number } = {}) => {
    const query = new URLSearchParams();
    if (params.search) query.set('search', params.search);
    if (params.limit !== undefined) query.set('limit', String(params.limit));
    if (params.offset !== undefined) query.set('offset', String(params.offset));
    const qs = query.toString();
    return apiRequest<{
      events: BackendAuditEventDto[];
      total: number;
      limit: number;
      offset: number;
    }>(`/api/v1/audit-events${qs ? `?${qs}` : ''}`);
  },
};
