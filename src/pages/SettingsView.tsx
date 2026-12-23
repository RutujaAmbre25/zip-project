import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  LifeBuoy,
  RefreshCw,
  ShieldCheck,
  Store,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAtelier } from '../context/AtelierContext';
import { LanguageCode, MeasurementUnit, ShopSettings, StaffRole } from '../types/atelier';
import { Avatar, Modal } from '../components/ui/Common';

const ROLES: StaffRole[] = ['Owner', 'Manager', 'Designer', 'Worker', 'Cashier'];

export const SettingsView: React.FC = () => {
  const {
    settings,
    updateSettings,
    staff,
    activeStaff,
    setActiveStaffId,
    canPerform,
    addStaffMember,
    updateStaffRoleOrStatus,
    auditEvents,
    resetDemoData,
    t,
  } = useAtelier();

  const isOwner = canPerform('manage_shop');

  // Shop profile form state
  const [shopName, setShopName] = useState(settings.shopName);
  const [shopSubtitle, setShopSubtitle] = useState(settings.shopSubtitle);
  const [phone, setPhone] = useState(settings.phone);
  const [email, setEmail] = useState(settings.email);
  const [address, setAddress] = useState(settings.address);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);

  // Invite Staff modal
  const [inviteOpen, setInviteOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newRole, setNewRole] = useState<StaffRole>('Worker');
  const [newSpecialty, setNewSpecialty] = useState('');
  const [inviteError, setInviteError] = useState('');

  // Support ticket (FR-ADM-04)
  const [supportCat, setSupportCat] = useState('Workflow / Orders');
  const [supportDesc, setSupportDesc] = useState('');
  const [supportRef, setSupportRef] = useState<string | null>(null);

  // Audit filter
  const [auditSearch, setAuditSearch] = useState('');

  const filteredAudit = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return auditEvents;
    return auditEvents.filter(
      (ev) =>
        ev.action.toLowerCase().includes(q) ||
        ev.actor.toLowerCase().includes(q) ||
        ev.target.toLowerCase().includes(q) ||
        ev.summary.toLowerCase().includes(q)
    );
  }, [auditEvents, auditSearch]);

  const handleSaveShopProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopName.trim() || !phone.trim()) return;
    updateSettings({
      shopName: shopName.trim(),
      shopSubtitle: shopSubtitle.trim(),
      phone: phone.trim(),
      email: email.trim(),
      address: address.trim(),
    });
    setProfileMsg('Shop profile saved.');
    setTimeout(() => setProfileMsg(null), 3000);
  };

  const handleInviteStaff = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addStaffMember({
      name: newName,
      title: newTitle,
      role: newRole,
      specialty: newSpecialty,
    });
    if (!res.ok) {
      setInviteError(res.error || 'Could not add staff member.');
      return;
    }
    setInviteOpen(false);
    setNewName('');
    setNewTitle('');
    setNewSpecialty('');
    setInviteError('');
  };

  const handleSubmitSupport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supportDesc.trim()) return;
    const refId = `SUP-${Math.floor(10000 + Math.random() * 89999)}`;
    setSupportRef(refId);
    setSupportDesc('');
  };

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
          onClick={resetDemoData}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-outline-variant bg-surface-container-lowest text-xs font-semibold text-on-surface hover:bg-surface-container-low self-start"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Reset Demo Data</span>
        </button>
      </div>

      {/* Role & Active User Persona Switcher (RBAC Testing) */}
      <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-on-surface flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-primary" />
              <span>Active Staff Session &amp; Role Permissions</span>
            </h2>
            <p className="text-xs text-on-surface-variant mt-0.5">
              Switch between active staff personas to verify Owner, Manager, Designer, Worker, and
              Cashier role gates across modules.
            </p>
          </div>
          <span className="text-xs px-2.5 py-1 rounded-md bg-secondary-container text-on-secondary-container font-semibold self-start">
            Current: {activeStaff.name} ({activeStaff.role})
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {staff
            .filter((s) => s.active)
            .map((member) => {
              const selected = member.id === activeStaff.id;
              return (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => setActiveStaffId(member.id)}
                  className={`p-3 rounded-xl border text-left flex items-center gap-3 transition-all ${
                    selected
                      ? 'border-primary bg-secondary-container/50 shadow-xs'
                      : 'border-outline-variant bg-surface-container-low/50 hover:bg-surface-container-low'
                  }`}
                >
                  <Avatar src={member.avatarUrl} name={member.name} size="sm" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-on-surface truncate">
                      {member.name}
                    </div>
                    <div className="text-[11px] text-on-surface-variant truncate">
                      {member.role} · {member.title}
                    </div>
                  </div>
                </button>
              );
            })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Shop Profile & Localization */}
        <form
          onSubmit={handleSaveShopProfile}
          className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-outline-variant pb-3">
            <h2 className="text-base font-semibold text-on-surface flex items-center gap-2">
              <Store className="w-4 h-4 text-primary" />
              <span>Atelier Profile &amp; Preferences</span>
            </h2>
            {!isOwner && (
              <span className="text-[11px] text-on-surface-variant">Owner permission required</span>
            )}
          </div>

          {profileMsg && (
            <div className="p-2.5 rounded-lg bg-tertiary-fixed/50 text-on-tertiary-fixed text-xs font-medium flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              <span>{profileMsg}</span>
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
                disabled={!isOwner}
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-sm text-on-surface disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                Tagline / Subtitle
              </label>
              <input
                type="text"
                disabled={!isOwner}
                value={shopSubtitle}
                onChange={(e) => setShopSubtitle(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-sm text-on-surface disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                Contact Phone *
              </label>
              <input
                type="text"
                required
                disabled={!isOwner}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-sm text-on-surface disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                Atelier Email
              </label>
              <input
                type="email"
                disabled={!isOwner}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-sm text-on-surface disabled:opacity-60"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-on-surface-variant mb-1">
              Studio Address
            </label>
            <input
              type="text"
              disabled={!isOwner}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-sm text-on-surface disabled:opacity-60"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-1">
            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                Currency
              </label>
              <select
                value={settings.currency}
                disabled={!isOwner}
                onChange={(e) =>
                  updateSettings({ currency: e.target.value as ShopSettings['currency'] })
                }
                className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-sm text-on-surface disabled:opacity-60"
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
                value={settings.defaultUnit}
                disabled={!isOwner}
                onChange={(e) =>
                  updateSettings({ defaultUnit: e.target.value as MeasurementUnit })
                }
                className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-sm text-on-surface disabled:opacity-60"
              >
                <option value="in">Inches (in)</option>
                <option value="cm">Centimeters (cm)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                Language Pack
              </label>
              <select
                value={settings.language}
                onChange={(e) => updateSettings({ language: e.target.value as LanguageCode })}
                className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-sm text-on-surface"
              >
                <option value="en">English (EN)</option>
                <option value="es">Español (ES)</option>
                <option value="fr">Français (FR)</option>
                <option value="hi">हिन्दी (HI)</option>
                <option value="mr">मराठी (MR)</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-outline-variant">
            <label className="flex items-center gap-2 text-xs text-on-surface cursor-pointer">
              <input
                type="checkbox"
                disabled={!isOwner}
                checked={settings.allowOverpayment}
                onChange={(e) => updateSettings({ allowOverpayment: e.target.checked })}
                className="rounded border-outline-variant"
              />
              <span>Allow client overpayments / credits</span>
            </label>

            {isOwner && (
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-primary text-on-primary text-xs font-semibold"
              >
                Save Shop Profile
              </button>
            )}
          </div>
        </form>

        {/* Staff & Roles Administration */}
        <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-outline-variant pb-3">
            <h2 className="text-base font-semibold text-on-surface flex items-center gap-2">
              <Users className="w-4 h-4 text-primary" />
              <span>Staff &amp; Role Management</span>
            </h2>
            {isOwner && (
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

          <div className="divide-y divide-outline-variant/60 max-h-80 overflow-y-auto">
            {staff.map((member) => (
              <div key={member.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar src={member.avatarUrl} name={member.name} size="sm" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-on-surface truncate">
                      {member.name}
                    </div>
                    <div className="text-xs text-on-surface-variant truncate">
                      {member.title} · {member.active ? 'Active' : 'Deactivated'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <select
                    value={member.role}
                    disabled={!isOwner}
                    onChange={(e) =>
                      updateStaffRoleOrStatus(member.id, { role: e.target.value as StaffRole })
                    }
                    className="px-2 py-1 rounded border border-outline-variant bg-surface-container-low text-xs text-on-surface disabled:opacity-60"
                    aria-label={`Role for ${member.name}`}
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>

                  {isOwner && member.id !== activeStaff.id && (
                    <button
                      type="button"
                      onClick={() =>
                        updateStaffRoleOrStatus(member.id, { active: !member.active })
                      }
                      className={`px-2.5 py-1 rounded text-xs font-semibold ${
                        member.active
                          ? 'bg-error-container text-on-error-container'
                          : 'bg-tertiary-fixed text-on-tertiary-fixed'
                      }`}
                    >
                      {member.active ? 'Deactivate' : 'Reactivate'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Operational Audit Log + Support Route */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-surface-container-lowest border border-outline-variant rounded-xl p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-on-surface">Operational Audit Trail</h2>
            <input
              type="text"
              value={auditSearch}
              onChange={(e) => setAuditSearch(e.target.value)}
              placeholder="Search audit events..."
              className="px-3 py-1.5 rounded-lg border border-outline-variant bg-surface-container-low text-xs text-on-surface sm:w-56"
            />
          </div>

          <div className="divide-y divide-outline-variant/60 max-h-72 overflow-y-auto">
            {filteredAudit.map((ev) => (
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
                  <div className="tabular-nums">{ev.timestamp}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Support Route (FR-ADM-04) */}
        <form
          onSubmit={handleSubmitSupport}
          className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 space-y-3 flex flex-col justify-between"
        >
          <div className="space-y-3">
            <h2 className="text-base font-semibold text-on-surface flex items-center gap-2">
              <LifeBuoy className="w-4 h-4 text-primary" />
              <span>Atelier Support Desk</span>
            </h2>
            <p className="text-xs text-on-surface-variant">
              Report operational or billing discrepancies to receive a tracked support reference.
            </p>
            {supportRef && (
              <div className="p-2.5 rounded-lg bg-tertiary-fixed/50 text-on-tertiary-fixed text-xs font-medium">
                Issue logged under reference <span className="font-mono font-bold">{supportRef}</span>.
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                Category
              </label>
              <select
                value={supportCat}
                onChange={(e) => setSupportCat(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-xs text-on-surface"
              >
                <option value="Workflow / Orders">Workflow / Orders</option>
                <option value="Payments & Receipts">Payments &amp; Receipts</option>
                <option value="Measurements & Fit">Measurements &amp; Fit</option>
                <option value="Access & Permissions">Access &amp; Permissions</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                Description *
              </label>
              <textarea
                required
                rows={3}
                value={supportDesc}
                onChange={(e) => setSupportDesc(e.target.value)}
                placeholder="Describe the issue or request..."
                className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-xs text-on-surface"
              />
            </div>
          </div>
          <button
            type="submit"
            className="w-full py-2 rounded-lg bg-primary text-on-primary text-xs font-semibold"
          >
            Submit Support Issue
          </button>
        </form>
      </div>

      {/* Invite Staff Modal */}
      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite Staff Member"
        subtitle="Creates an active atelier staff account with assigned role permissions."
      >
        <form onSubmit={handleInviteStaff} className="space-y-4">
          {inviteError && (
            <div className="p-3 rounded-lg bg-error-container text-on-error-container text-xs font-medium">
              {inviteError}
            </div>
          )}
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
              className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-sm text-on-surface"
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
                className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-sm text-on-surface"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                Role *
              </label>
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as StaffRole)}
                className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-sm text-on-surface"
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
              className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-sm text-on-surface"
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
              className="px-4 py-2 rounded-lg bg-primary text-on-primary text-sm font-semibold"
            >
              Add Staff Account
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
