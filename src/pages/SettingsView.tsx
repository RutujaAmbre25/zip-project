import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  KeyRound,
  MailPlus,
  RefreshCw,
  ShieldCheck,
  Store,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  BackendAuditEventDto,
  StaffInvitationDto,
  TenantMembershipDto,
  authApi,
} from '../api/auth';
import { ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useAtelier } from '../context/AtelierContext';
import { LanguageCode, MeasurementUnit, ShopSettings, StaffRole } from '../types/atelier';
import { Modal } from '../components/ui/Common';

const ROLES: StaffRole[] = ['Owner', 'Manager', 'Designer', 'Worker', 'Cashier'];

export const SettingsView: React.FC = () => {
  const { updateSettings, t } = useAtelier();
  const {
    user,
    membership,
    tenant,
    hasPermission,
    applyTenantUpdate,
    applyUserUpdate,
    logout,
  } = useAuth();

  const canManageShop = hasPermission('manage_shop');
  const canManageStaff = hasPermission('manage_staff');
  const canViewStaff = hasPermission('view_staff');
  const canViewAudit = hasPermission('view_audit');

  // Shop profile form state (synced from authenticated tenant)
  const [shopName, setShopName] = useState(tenant?.shopName || '');
  const [shopSubtitle, setShopSubtitle] = useState(tenant?.shopSubtitle || '');
  const [phone, setPhone] = useState(tenant?.phone || '');
  const [email, setEmail] = useState(tenant?.email || '');
  const [address, setAddress] = useState(tenant?.address || '');
  const [currency, setCurrency] = useState<ShopSettings['currency']>(tenant?.currency || 'INR');
  const [defaultUnit, setDefaultUnit] = useState<MeasurementUnit>(tenant?.defaultUnit || 'in');
  const [language, setLanguage] = useState<LanguageCode>(tenant?.language || 'en');
  const [timeZone, setTimeZone] = useState(tenant?.timeZone || 'Asia/Kolkata');
  const [reminderLeadDays, setReminderLeadDays] = useState(tenant?.reminderLeadDays ?? 2);
  const [allowOverpayment, setAllowOverpayment] = useState(tenant?.allowOverpayment ?? false);
  const [savingShop, setSavingShop] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  useEffect(() => {
    if (!tenant) return;
    setShopName(tenant.shopName);
    setShopSubtitle(tenant.shopSubtitle);
    setPhone(tenant.phone);
    setEmail(tenant.email);
    setAddress(tenant.address);
    setCurrency(tenant.currency);
    setDefaultUnit(tenant.defaultUnit);
    setLanguage(tenant.language);
    setTimeZone(tenant.timeZone);
    setReminderLeadDays(tenant.reminderLeadDays);
    setAllowOverpayment(tenant.allowOverpayment);
  }, [tenant]);

  // Own account profile & password change
  const [ownName, setOwnName] = useState(user?.fullName || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingAccount, setSavingAccount] = useState(false);
  const [accountMsg, setAccountMsg] = useState<string | null>(null);
  const [accountErr, setAccountErr] = useState<string | null>(null);

  useEffect(() => {
    if (user) setOwnName(user.fullName);
  }, [user]);

  // Real Staff & Invitations state
  const [staffList, setStaffList] = useState<TenantMembershipDto[]>([]);
  const [invitations, setInvitations] = useState<StaffInvitationDto[]>([]);
  const [staffLoading, setStaffLoading] = useState(false);
  const [staffErr, setStaffErr] = useState<string | null>(null);
  const [lastIssuedInvite, setLastIssuedInvite] = useState<{
    email: string;
    token: string;
    link: string;
  } | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  // Invite Staff modal
  const [inviteOpen, setInviteOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newRole, setNewRole] = useState<StaffRole>('Worker');
  const [newSpecialty, setNewSpecialty] = useState('');
  const [inviting, setInviting] = useState(false);
  const [inviteError, setInviteError] = useState('');

  // Real Audit trail state
  const [auditEvents, setAuditEvents] = useState<BackendAuditEventDto[]>([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditSearch, setAuditSearch] = useState('');
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditErr, setAuditErr] = useState<string | null>(null);

  const loadStaffAndInvites = useCallback(async () => {
    if (!canViewStaff && !canManageStaff) return;
    setStaffLoading(true);
    setStaffErr(null);
    try {
      const [staffRes, inviteRes] = await Promise.all([
        authApi.listStaff(),
        canManageStaff ? authApi.listInvitations() : Promise.resolve({ invitations: [] }),
      ]);
      setStaffList(staffRes.staff);
      setInvitations(inviteRes.invitations);
    } catch (err) {
      setStaffErr(err instanceof ApiError ? err.message : 'Failed to load staff records.');
    } finally {
      setStaffLoading(false);
    }
  }, [canViewStaff, canManageStaff]);

  const loadAudit = useCallback(
    async (query: string) => {
      if (!canViewAudit) return;
      setAuditLoading(true);
      setAuditErr(null);
      try {
        const res = await authApi.listAuditEvents({ search: query, limit: 60 });
        setAuditEvents(res.events);
        setAuditTotal(res.total);
      } catch (err) {
        setAuditErr(err instanceof ApiError ? err.message : 'Failed to load audit events.');
      } finally {
        setAuditLoading(false);
      }
    },
    [canViewAudit]
  );

  useEffect(() => {
    void loadStaffAndInvites();
  }, [loadStaffAndInvites]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadAudit(auditSearch);
    }, 250);
    return () => clearTimeout(timer);
  }, [auditSearch, loadAudit]);

  const handleSaveShopProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageShop) return;
    setSavingShop(true);
    setProfileMsg(null);
    setProfileErr(null);
    try {
      const updated = await authApi.updateTenant({
        shopName: shopName.trim(),
        shopSubtitle: shopSubtitle.trim(),
        phone: phone.trim(),
        email: email.trim(),
        address: address.trim(),
        currency,
        defaultUnit,
        language,
        timeZone: timeZone.trim(),
        reminderLeadDays: Number(reminderLeadDays),
        allowOverpayment,
      });
      applyTenantUpdate(updated);
      updateSettings({
        shopName: updated.shopName,
        shopSubtitle: updated.shopSubtitle,
        phone: updated.phone,
        email: updated.email,
        address: updated.address,
        currency: updated.currency,
        defaultUnit: updated.defaultUnit,
        language: updated.language,
        timeZone: updated.timeZone,
        reminderLeadDays: updated.reminderLeadDays,
        allowOverpayment: updated.allowOverpayment,
      });
      setProfileMsg('Shop profile saved to the server.');
      void loadAudit(auditSearch);
    } catch (err) {
      setProfileErr(err instanceof ApiError ? err.message : 'Could not save shop profile.');
    } finally {
      setSavingShop(false);
    }
  };

  const handleUpdateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAccount(true);
    setAccountMsg(null);
    setAccountErr(null);
    try {
      const payload: { fullName?: string; currentPassword?: string; newPassword?: string } = {};
      if (ownName.trim() && ownName.trim() !== user?.fullName) {
        payload.fullName = ownName.trim();
      }
      if (newPassword) {
        payload.currentPassword = currentPassword;
        payload.newPassword = newPassword;
      }
      const res = await authApi.updateOwnProfile(payload);
      applyUserUpdate(res.user);
      setCurrentPassword('');
      setNewPassword('');
      setAccountMsg('Account updated.');
      void loadStaffAndInvites();
      void loadAudit(auditSearch);
    } catch (err) {
      setAccountErr(err instanceof ApiError ? err.message : 'Could not update account.');
    } finally {
      setSavingAccount(false);
    }
  };

  const handleInviteStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviting(true);
    setInviteError('');
    try {
      const created = await authApi.createInvitation({
        email: newEmail.trim(),
        fullName: newName.trim(),
        title: newTitle.trim() || undefined,
        role: newRole,
        specialty: newSpecialty.trim() || undefined,
      });
      if (created.inviteToken) {
        const link = `${window.location.origin}/?invite=${encodeURIComponent(created.inviteToken)}`;
        setLastIssuedInvite({ email: created.email, token: created.inviteToken, link });
      }
      setInviteOpen(false);
      setNewEmail('');
      setNewName('');
      setNewTitle('');
      setNewSpecialty('');
      await loadStaffAndInvites();
      void loadAudit(auditSearch);
    } catch (err) {
      setInviteError(err instanceof ApiError ? err.message : 'Could not create invitation.');
    } finally {
      setInviting(false);
    }
  };

  const handleUpdateStaff = async (
    membershipId: string,
    patch: { role?: StaffRole; status?: 'active' | 'deactivated' }
  ) => {
    setStaffErr(null);
    try {
      await authApi.updateStaff(membershipId, patch);
      await loadStaffAndInvites();
      void loadAudit(auditSearch);
    } catch (err) {
      setStaffErr(err instanceof ApiError ? err.message : 'Could not update staff member.');
    }
  };

  const handleRevokeInvite = async (invitationId: string) => {
    setStaffErr(null);
    try {
      await authApi.revokeInvitation(invitationId);
      await loadStaffAndInvites();
      void loadAudit(auditSearch);
    } catch (err) {
      setStaffErr(err instanceof ApiError ? err.message : 'Could not revoke invitation.');
    }
  };

  const handleCopyInviteLink = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const inputClass =
    'w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-sm text-on-surface disabled:opacity-60';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-on-surface">{t.headers.settings.title}</h1>
          <p className="text-sm text-on-surface-variant">{t.headers.settings.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            void logout();
          }}
          className="px-3.5 py-2 rounded-xl border border-outline-variant bg-surface-container-lowest text-xs font-semibold text-on-surface hover:border-error hover:text-error self-start"
        >
          Sign Out
        </button>
      </div>

      {/* Authenticated Session Summary */}
      <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-primary-container text-white text-sm font-bold flex items-center justify-center shrink-0">
            {membership?.initials || 'ST'}
          </div>
          <div>
            <h2 className="text-sm font-semibold text-on-surface flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-primary" />
              <span>
                {membership?.name} · {membership?.role}
              </span>
            </h2>
            <p className="text-xs text-on-surface-variant">
              {user?.email} · Workspace: <span className="font-mono">{tenant?.slug}</span>
            </p>
          </div>
        </div>
        <span className="text-xs px-2.5 py-1 rounded-md bg-secondary-container text-on-secondary-container font-semibold self-start sm:self-auto">
          Server-verified session
        </span>
      </div>

      {/* Shop Profile + Own Account */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleSaveShopProfile}
          className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-outline-variant pb-3">
            <h2 className="text-base font-semibold text-on-surface flex items-center gap-2">
              <Store className="w-4 h-4 text-primary" />
              <span>Atelier Profile &amp; Preferences</span>
            </h2>
            {!canManageShop && (
              <span className="text-[11px] text-on-surface-variant">Owner permission required</span>
            )}
          </div>

          {profileMsg && (
            <div className="p-2.5 rounded-lg bg-tertiary-fixed/50 text-on-tertiary-fixed text-xs font-medium flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              <span>{profileMsg}</span>
            </div>
          )}
          {profileErr && (
            <div className="p-2.5 rounded-lg bg-error-container text-on-error-container text-xs font-medium flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4" />
              <span>{profileErr}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                Shop Name *
              </label>
              <input
                type="text"
                required
                disabled={!canManageShop}
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                Tagline / Subtitle
              </label>
              <input
                type="text"
                disabled={!canManageShop}
                value={shopSubtitle}
                onChange={(e) => setShopSubtitle(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                Contact Phone *
              </label>
              <input
                type="text"
                required
                disabled={!canManageShop}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                Atelier Email
              </label>
              <input
                type="email"
                disabled={!canManageShop}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                Studio Address
              </label>
              <input
                type="text"
                disabled={!canManageShop}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                Time Zone
              </label>
              <input
                type="text"
                disabled={!canManageShop}
                value={timeZone}
                onChange={(e) => setTimeZone(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                Currency
              </label>
              <select
                value={currency}
                disabled={!canManageShop}
                onChange={(e) => setCurrency(e.target.value as ShopSettings['currency'])}
                className={inputClass}
              >
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                Default Unit
              </label>
              <select
                value={defaultUnit}
                disabled={!canManageShop}
                onChange={(e) => setDefaultUnit(e.target.value as MeasurementUnit)}
                className={inputClass}
              >
                <option value="in">Inches (in)</option>
                <option value="cm">cm</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                Language
              </label>
              <select
                value={language}
                disabled={!canManageShop}
                onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                className={inputClass}
              >
                <option value="en">EN</option>
                <option value="es">ES</option>
                <option value="fr">FR</option>
                <option value="hi">HI</option>
                <option value="mr">MR</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                Lead Days
              </label>
              <input
                type="number"
                min={0}
                max={30}
                disabled={!canManageShop}
                value={reminderLeadDays}
                onChange={(e) => setReminderLeadDays(Number(e.target.value))}
                className={inputClass}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-outline-variant">
            <label className="flex items-center gap-2 text-xs text-on-surface cursor-pointer">
              <input
                type="checkbox"
                disabled={!canManageShop}
                checked={allowOverpayment}
                onChange={(e) => setAllowOverpayment(e.target.checked)}
                className="rounded border-outline-variant"
              />
              <span>Allow client overpayments / credits</span>
            </label>

            {canManageShop && (
              <button
                type="submit"
                disabled={savingShop}
                className="px-4 py-2 rounded-lg bg-primary text-on-primary text-xs font-semibold disabled:opacity-60"
              >
                {savingShop ? 'Saving...' : 'Save Shop Profile'}
              </button>
            )}
          </div>
        </form>

        {/* Own Account Security */}
        <form
          onSubmit={handleUpdateAccount}
          className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 space-y-4"
        >
          <div className="border-b border-outline-variant pb-3">
            <h2 className="text-base font-semibold text-on-surface flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-primary" />
              <span>My Account &amp; Password</span>
            </h2>
          </div>

          {accountMsg && (
            <div className="p-2.5 rounded-lg bg-tertiary-fixed/50 text-on-tertiary-fixed text-xs font-medium flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              <span>{accountMsg}</span>
            </div>
          )}
          {accountErr && (
            <div className="p-2.5 rounded-lg bg-error-container text-on-error-container text-xs font-medium flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4" />
              <span>{accountErr}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-on-surface-variant mb-1">
              Display Name
            </label>
            <input
              type="text"
              required
              value={ownName}
              onChange={(e) => setOwnName(e.target.value)}
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                Current Password
              </label>
              <input
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Required to change password"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                New Password
              </label>
              <input
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 8 chars, letters & numbers"
                className={inputClass}
              />
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-outline-variant">
            <button
              type="submit"
              disabled={savingAccount}
              className="px-4 py-2 rounded-lg bg-primary text-on-primary text-xs font-semibold disabled:opacity-60"
            >
              {savingAccount ? 'Updating...' : 'Update Account'}
            </button>
          </div>
        </form>
      </div>

      {/* Staff & Roles + Invitations */}
      {(canViewStaff || canManageStaff) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-outline-variant pb-3">
              <h2 className="text-base font-semibold text-on-surface flex items-center gap-2">
                <Users className="w-4 h-4 text-primary" />
                <span>Staff &amp; Role Management</span>
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void loadStaffAndInvites();
                  }}
                  className="p-1.5 rounded-lg border border-outline-variant text-on-surface-variant hover:text-on-surface"
                  title="Refresh staff list"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${staffLoading ? 'animate-spin' : ''}`} />
                </button>
                {canManageStaff && (
                  <button
                    type="button"
                    onClick={() => {
                      setInviteError('');
                      setInviteOpen(true);
                    }}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-semibold"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Invite Staff</span>
                  </button>
                )}
              </div>
            </div>

            {staffErr && (
              <div className="p-2.5 rounded-lg bg-error-container text-on-error-container text-xs font-medium flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4" />
                <span>{staffErr}</span>
              </div>
            )}

            <div className="divide-y divide-outline-variant/60 max-h-80 overflow-y-auto">
              {staffList.map((member) => (
                <div key={member.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-secondary-container text-on-secondary-container text-xs font-bold flex items-center justify-center shrink-0">
                      {member.initials}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-on-surface truncate">
                        {member.name}
                      </div>
                      <div className="text-xs text-on-surface-variant truncate">
                        {member.email} · {member.status === 'active' ? 'Active' : 'Deactivated'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={member.role}
                      disabled={!canManageStaff}
                      onChange={(e) => {
                        void handleUpdateStaff(member.id, { role: e.target.value as StaffRole });
                      }}
                      className="px-2 py-1 rounded border border-outline-variant bg-surface-container-low text-xs text-on-surface disabled:opacity-60"
                      aria-label={`Role for ${member.name}`}
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>

                    {canManageStaff && member.id !== membership?.id && (
                      <button
                        type="button"
                        onClick={() => {
                          void handleUpdateStaff(member.id, {
                            status: member.status === 'active' ? 'deactivated' : 'active',
                          });
                        }}
                        className={`px-2.5 py-1 rounded text-xs font-semibold ${
                          member.status === 'active'
                            ? 'bg-error-container text-on-error-container'
                            : 'bg-tertiary-fixed text-on-tertiary-fixed'
                        }`}
                      >
                        {member.status === 'active' ? 'Deactivate' : 'Reactivate'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {!staffLoading && staffList.length === 0 && (
                <p className="py-6 text-center text-xs text-on-surface-variant">
                  No staff records found.
                </p>
              )}
            </div>
          </div>

          {canManageStaff && (
            <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 space-y-4">
              <div className="border-b border-outline-variant pb-3">
                <h2 className="text-base font-semibold text-on-surface flex items-center gap-2">
                  <MailPlus className="w-4 h-4 text-primary" />
                  <span>Staff Invitations</span>
                </h2>
              </div>

              {lastIssuedInvite && (
                <div className="p-3 rounded-xl bg-tertiary-fixed/40 border border-tertiary-fixed text-xs space-y-2">
                  <div className="font-semibold text-on-tertiary-fixed">
                    One-time invite created for {lastIssuedInvite.email}
                  </div>
                  <p className="text-on-surface-variant break-all font-mono text-[11px]">
                    {lastIssuedInvite.link}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      void handleCopyInviteLink(lastIssuedInvite.link);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-primary text-on-primary text-[11px] font-semibold"
                  >
                    <Copy className="w-3 h-3" />
                    <span>{copiedInvite ? 'Copied!' : 'Copy Invite Link'}</span>
                  </button>
                </div>
              )}

              <div className="divide-y divide-outline-variant/60 max-h-64 overflow-y-auto">
                {invitations.map((inv) => (
                  <div key={inv.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-on-surface truncate">
                        {inv.fullName} ({inv.role})
                      </div>
                      <div className="text-xs text-on-surface-variant truncate">
                        {inv.email} · {inv.status}
                      </div>
                    </div>
                    {inv.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => {
                          void handleRevokeInvite(inv.id);
                        }}
                        className="px-2.5 py-1 rounded text-xs font-semibold bg-error-container text-on-error-container shrink-0"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                ))}
                {invitations.length === 0 && (
                  <p className="py-6 text-center text-xs text-on-surface-variant">
                    No invitations sent yet.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Real Backend Audit Trail */}
      {canViewAudit && (
        <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-on-surface">Operational Audit Trail</h2>
              <p className="text-xs text-on-surface-variant">
                {auditTotal} server-recorded events for this shop workspace
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Search audit events..."
                className="px-3 py-1.5 rounded-lg border border-outline-variant bg-surface-container-low text-xs text-on-surface sm:w-56"
              />
              <button
                type="button"
                onClick={() => {
                  void loadAudit(auditSearch);
                }}
                className="p-1.5 rounded-lg border border-outline-variant text-on-surface-variant hover:text-on-surface"
                title="Refresh audit events"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${auditLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {auditErr && (
            <div className="p-2.5 rounded-lg bg-error-container text-on-error-container text-xs font-medium">
              {auditErr}
            </div>
          )}

          <div className="divide-y divide-outline-variant/60 max-h-80 overflow-y-auto">
            {auditEvents.map((ev) => (
              <div key={ev.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-on-surface">
                    {ev.action} · <span className="font-mono text-primary">{ev.target}</span>
                  </div>
                  <div className="text-on-surface-variant mt-0.5">{ev.summary}</div>
                </div>
                <div className="text-right shrink-0 text-on-surface-variant">
                  <div className="font-medium text-on-surface">
                    {ev.actor} ({ev.actorRole})
                  </div>
                  <div className="tabular-nums">{new Date(ev.timestamp).toLocaleString()}</div>
                </div>
              </div>
            ))}
            {!auditLoading && auditEvents.length === 0 && (
              <p className="py-6 text-center text-xs text-on-surface-variant">
                No audit events match your search.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Invite Staff Modal */}
      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite Staff Member"
        subtitle="Generates a single-use invitation link valid for 72 hours."
      >
        <form onSubmit={handleInviteStaff} className="space-y-4">
          {inviteError && (
            <div className="p-3 rounded-lg bg-error-container text-on-error-container text-xs font-medium">
              {inviteError}
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-on-surface-variant mb-1">
              Staff Email *
            </label>
            <input
              type="email"
              required
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="staff@youratelier.com"
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-on-surface-variant mb-1">
              Full Name *
            </label>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g., Luca Moreau"
              className={inputClass}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                Job Title
              </label>
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g., Pattern Cutter"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                Role *
              </label>
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as StaffRole)}
                className={inputClass}
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-on-surface-variant mb-1">
              Specialty
            </label>
            <input
              type="text"
              value={newSpecialty}
              onChange={(e) => setNewSpecialty(e.target.value)}
              placeholder="e.g., Bridal Silk & Lace"
              className={inputClass}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setInviteOpen(false)}
              className="px-4 py-2 rounded-lg border border-outline-variant text-sm font-medium text-on-surface"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={inviting}
              className="px-4 py-2 rounded-lg bg-primary text-on-primary text-sm font-semibold disabled:opacity-60"
            >
              {inviting ? 'Creating Invite...' : 'Send Invitation'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
