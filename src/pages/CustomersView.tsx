import React, { useMemo, useState } from 'react';
import {
  Archive,
  BadgeCheck,
  MapPin,
  Plus,
  RotateCcw,
  Ruler,
  Search,
  ShoppingBag,
  UserPlus,
  X,
} from 'lucide-react';
import { useAtelier } from '../context/AtelierContext';
import { MeasurementUnit } from '../types/atelier';
import { Avatar, Modal, StageLabel } from '../components/ui/Common';

export const CustomersView: React.FC = () => {
  const {
    customers,
    orders,
    getCustomerBalance,
    getCustomerOrderCount,
    formatCurrency,
    setNewCustomerModalOpen,
    addMeasurementVersion,
    updateCustomer,
    toggleArchiveCustomer,
    setSelectedOrderIdForDrawer,
    canPerform,
    settings,
    t,
  } = useAtelier();

  const [filterTab, setFilterTab] = useState<'all' | 'vip' | 'active' | 'archived'>('all');
  const [search, setSearch] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(
    customers[0]?.id || null
  );
  const [displayUnit, setDisplayUnit] = useState<MeasurementUnit>(settings.defaultUnit);

  // New measurement modal state
  const [measModalOpen, setMeasModalOpen] = useState(false);
  const [garmentCategory, setGarmentCategory] = useState('Bespoke Suit / Blazer');
  const [sessionLabel, setSessionLabel] = useState('Verified Fit Session');
  const [measUnit, setMeasUnit] = useState<MeasurementUnit>(settings.defaultUnit);
  const [chestBust, setChestBust] = useState('');
  const [waist, setWaist] = useState('');
  const [length, setLength] = useState('');
  const [shoulder, setShoulder] = useState('');
  const [sleeve, setSleeve] = useState('');
  const [fitNotes, setFitNotes] = useState('');
  const [measError, setMeasError] = useState<string | null>(null);

  // Edit profile modal state
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editTier, setEditTier] = useState<'VIP' | 'Standard'>('Standard');

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (filterTab === 'archived') {
        if (!c.archived) return false;
      } else {
        if (c.archived) return false;
        if (filterTab === 'vip' && c.tier !== 'VIP') return false;
        if (filterTab === 'active') {
          const hasActiveOrder = orders.some(
            (o) => o.customerId === c.id && o.stage !== 'Delivered' && o.stage !== 'Cancelled'
          );
          if (!hasActiveOrder) return false;
        }
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.tier.toLowerCase().includes(q)
      );
    });
  }, [customers, orders, filterTab, search]);

  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId) || null;
  const linkedOrders = useMemo(() => {
    if (!selectedCustomer) return [];
    return orders
      .filter((o) => o.customerId === selectedCustomer.id)
      .sort((a, b) => b.orderDate.localeCompare(a.orderDate));
  }, [orders, selectedCustomer]);

  const formatMeasurementValue = (val: number, storedUnit: MeasurementUnit) => {
    if (storedUnit === displayUnit) return `${val.toFixed(1)} ${storedUnit}`;
    const converted = storedUnit === 'in' ? val * 2.54 : val / 2.54;
    return `${converted.toFixed(1)} ${displayUnit} (orig ${val} ${storedUnit})`;
  };

  const openEditProfile = () => {
    if (!selectedCustomer) return;
    setEditName(selectedCustomer.name);
    setEditPhone(selectedCustomer.phone);
    setEditEmail(selectedCustomer.email);
    setEditAddress(selectedCustomer.address);
    setEditTier(selectedCustomer.tier);
    setEditModalOpen(true);
  };

  const handleSaveMeasurement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) return;
    setMeasError(null);
    const res = addMeasurementVersion(selectedCustomer.id, {
      garmentCategory,
      sessionLabel,
      unit: measUnit,
      chestBust: Number(chestBust),
      waist: Number(waist),
      length: Number(length),
      shoulder: shoulder ? Number(shoulder) : undefined,
      sleeve: sleeve ? Number(sleeve) : undefined,
      fitNotes,
    });
    if (!res.ok) {
      setMeasError(res.error || 'Please check required measurement values.');
      return;
    }
    setChestBust('');
    setWaist('');
    setLength('');
    setShoulder('');
    setSleeve('');
    setFitNotes('');
    setMeasModalOpen(false);
  };

  return (
    <div className="flex flex-col lg:flex-row gap-6 items-start">
      {/* Main Customer Directory */}
      <div className="flex-1 min-w-0 w-full space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-on-surface">
              {t.headers.customers.title}
            </h1>
            <p className="text-sm text-on-surface-variant">{t.headers.customers.subtitle}</p>
          </div>
          {canPerform('manage_customers') && (
            <button
              type="button"
              onClick={() => setNewCustomerModalOpen(true)}
              className="bg-primary text-on-primary px-4 py-2.5 rounded-xl text-sm font-medium flex items-center gap-2 hover:opacity-95 whitespace-nowrap self-start"
            >
              <UserPlus className="w-4 h-4" />
              <span>+ Add Customer</span>
            </button>
          )}
        </div>

        {/* Filter Tabs & Search */}
        <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
          <div className="flex items-center gap-1 bg-surface-container-low p-1 rounded-xl border border-outline-variant overflow-x-auto">
            {[
              { id: 'all', label: 'All Customers' },
              { id: 'vip', label: 'VIP' },
              { id: 'active', label: 'Active Orders' },
              { id: 'archived', label: 'Archived' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id as typeof filterTab)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  filterTab === tab.id
                    ? 'bg-surface-container-lowest text-on-surface shadow-xs font-semibold'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by name, phone or tier..."
              className="w-full pl-9 pr-4 py-2 bg-surface-container-lowest border border-outline-variant rounded-xl text-sm text-on-surface focus:outline-none focus:border-primary"
            />
          </div>
        </div>

        {/* Table */}
        <div className="bg-surface-container-lowest border border-outline-variant rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-outline-variant bg-surface-container-low text-on-surface-variant text-xs">
                  <th className="py-3 px-4 font-semibold">Name</th>
                  <th className="py-3 px-4 font-semibold">Phone</th>
                  <th className="py-3 px-4 font-semibold text-right">Total Orders</th>
                  <th className="py-3 px-4 font-semibold">Last Visit</th>
                  <th className="py-3 px-4 font-semibold text-right">Active Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/50 text-sm">
                {filteredCustomers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-on-surface-variant">
                      No matching customer records found.
                    </td>
                  </tr>
                ) : (
                  filteredCustomers.map((c) => {
                    const isSelected = c.id === selectedCustomer?.id;
                    const balance = getCustomerBalance(c.id);
                    const count = getCustomerOrderCount(c.id);

                    return (
                      <tr
                        key={c.id}
                        onClick={() => setSelectedCustomerId(c.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-secondary-container/35'
                            : 'hover:bg-surface-container-low/50'
                        }`}
                      >
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <Avatar src={c.avatarUrl} name={c.name} size="sm" />
                            <div>
                              <div className="font-semibold text-on-surface">{c.name}</div>
                              <div className="text-xs text-on-surface-variant">
                                {c.tier === 'VIP' ? 'VIP Atelier Client' : 'Standard Client'}
                                {c.archived && ' · Archived'}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-on-surface tabular-nums">{c.phone}</td>
                        <td className="py-3.5 px-4 text-right text-on-surface tabular-nums">
                          {count}
                        </td>
                        <td className="py-3.5 px-4 text-on-surface-variant tabular-nums">
                          {c.lastVisit}
                        </td>
                        <td
                          className={`py-3.5 px-4 text-right font-semibold tabular-nums ${
                            balance > 0 ? 'text-on-tertiary-container' : 'text-on-surface'
                          }`}
                        >
                          {formatCurrency(balance)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Customer Detail Side Panel */}
      {selectedCustomer && (
        <aside className="w-full lg:w-[440px] xl:w-[470px] shrink-0 bg-surface-container-lowest border border-outline-variant rounded-xl flex flex-col overflow-hidden">
          {/* Panel Header */}
          <div className="flex justify-between items-center px-5 py-3.5 border-b border-outline-variant bg-surface-container-low">
            <div className="flex items-center gap-2">
              <BadgeCheck className="w-4 h-4 text-primary" />
              <h2 className="text-base font-semibold text-on-surface">Customer Profile</h2>
            </div>
            <button
              type="button"
              onClick={() => setSelectedCustomerId(null)}
              className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
              aria-label="Close customer profile"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 space-y-6 max-h-[calc(100vh-220px)] overflow-y-auto">
            {/* Profile Card */}
            <div className="bg-surface-container-low p-4 rounded-xl border border-outline-variant flex items-start gap-3.5">
              <Avatar
                src={selectedCustomer.avatarUrl}
                name={selectedCustomer.name}
                size="lg"
              />
              <div className="flex-1 min-w-0">
                <div className="flex justify-between items-start gap-2">
                  <h3 className="text-base font-semibold text-on-surface truncate">
                    {selectedCustomer.name}
                  </h3>
                  <span className="bg-secondary-container text-on-secondary-container px-2 py-0.5 rounded text-xs font-semibold shrink-0">
                    {selectedCustomer.tier}
                  </span>
                </div>
                <p className="text-xs text-on-surface-variant mt-0.5 truncate">
                  {selectedCustomer.email || 'No email on file'}
                </p>
                <p className="text-xs text-on-surface-variant tabular-nums">
                  {selectedCustomer.phone}
                </p>
                <div className="mt-2 text-xs text-on-surface flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-on-surface-variant shrink-0" />
                  <span className="truncate">{selectedCustomer.address}</span>
                </div>
              </div>
            </div>

            {/* Measurement History */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-on-surface flex items-center gap-1.5">
                  <Ruler className="w-4 h-4 text-primary" />
                  <span>Measurement History</span>
                </h4>
                <div className="flex items-center gap-2">
                  <div className="flex items-center bg-surface-container p-0.5 rounded-lg text-[11px]">
                    {(['in', 'cm'] as MeasurementUnit[]).map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => setDisplayUnit(u)}
                        className={`px-2 py-0.5 rounded font-medium ${
                          displayUnit === u
                            ? 'bg-surface-container-lowest text-on-surface shadow-xs'
                            : 'text-on-surface-variant'
                        }`}
                      >
                        {u}
                      </button>
                    ))}
                  </div>
                  {canPerform('manage_customers') && (
                    <button
                      type="button"
                      onClick={() => setMeasModalOpen(true)}
                      className="text-primary hover:underline text-xs font-semibold flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>New Version</span>
                    </button>
                  )}
                </div>
              </div>

              {selectedCustomer.measurements.length === 0 ? (
                <div className="p-4 rounded-xl border border-outline-variant bg-surface text-xs text-on-surface-variant text-center">
                  No measurements recorded yet. Record a dated version before cutting.
                </div>
              ) : (
                selectedCustomer.measurements.map((m, idx) => (
                  <div
                    key={m.id}
                    className={`bg-surface border border-outline-variant rounded-xl p-4 space-y-2.5 ${
                      idx > 0 ? 'opacity-90' : ''
                    }`}
                  >
                    <div className="flex justify-between items-center pb-2 border-b border-outline-variant/60">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded text-xs font-bold ${
                            idx === 0
                              ? 'bg-primary text-on-primary'
                              : 'bg-surface-variant text-on-surface'
                          }`}
                        >
                          {m.versionLabel} {idx === 0 ? '(Latest)' : ''}
                        </span>
                        <span className="text-xs text-on-surface-variant tabular-nums">
                          {m.date}
                        </span>
                      </div>
                      <span
                        className={`text-xs font-semibold ${
                          idx === 0 ? 'text-on-tertiary-container' : 'text-on-surface-variant'
                        }`}
                      >
                        {m.sessionLabel}
                      </span>
                    </div>

                    <div className="text-xs font-semibold text-on-surface-variant">
                      Garment Category: {m.garmentCategory}
                    </div>

                    <div className="grid grid-cols-3 gap-2 bg-surface-container-low p-3 rounded-lg tabular-nums">
                      <div>
                        <div className="text-[11px] text-on-surface-variant">Chest / Bust</div>
                        <div className="text-xs font-semibold text-on-surface">
                          {formatMeasurementValue(m.chestBust, m.unit)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-on-surface-variant">Waist</div>
                        <div className="text-xs font-semibold text-on-surface">
                          {formatMeasurementValue(m.waist, m.unit)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-on-surface-variant">Length</div>
                        <div className="text-xs font-semibold text-on-surface">
                          {formatMeasurementValue(m.length, m.unit)}
                        </div>
                      </div>
                    </div>

                    <div className="text-xs text-on-surface bg-surface-container p-2.5 rounded-lg">
                      <span className="font-semibold">Fit Notes:</span> {m.fitNotes}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Linked Order History */}
            <div className="space-y-2.5">
              <h4 className="text-sm font-semibold text-on-surface flex items-center gap-1.5">
                <ShoppingBag className="w-4 h-4 text-primary" />
                <span>Linked Order History</span>
              </h4>
              {linkedOrders.length === 0 ? (
                <div className="p-4 rounded-xl border border-outline-variant bg-surface text-xs text-on-surface-variant text-center">
                  No orders placed yet for this client.
                </div>
              ) : (
                <div className="space-y-2">
                  {linkedOrders.map((ord) => (
                    <button
                      key={ord.id}
                      type="button"
                      onClick={() => setSelectedOrderIdForDrawer(ord.id)}
                      className="w-full text-left flex justify-between items-center p-3 bg-surface border border-outline-variant hover:border-primary/40 rounded-xl transition-colors"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="text-xs font-semibold text-on-surface truncate">
                          {ord.orderNumber} · {ord.garmentCategory}
                        </div>
                        <div className="text-[11px] text-on-surface-variant mt-0.5 tabular-nums">
                          Due: {ord.promisedDate} · Meas: {ord.measurementVersionLabel}
                        </div>
                      </div>
                      <StageLabel stage={ord.stage} />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Panel Footer */}
          <div className="p-4 border-t border-outline-variant bg-surface-container-low flex justify-between gap-2">
            {canPerform('manage_customers') ? (
              <button
                type="button"
                onClick={() => toggleArchiveCustomer(selectedCustomer.id)}
                className="px-3 py-2 border border-outline-variant rounded-lg text-xs font-medium text-on-surface-variant hover:text-on-surface hover:bg-surface-variant flex items-center gap-1.5"
              >
                {selectedCustomer.archived ? (
                  <>
                    <RotateCcw className="w-3.5 h-3.5" /> Restore
                  </>
                ) : (
                  <>
                    <Archive className="w-3.5 h-3.5" /> Archive
                  </>
                )}
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSelectedCustomerId(null)}
                className="px-3.5 py-2 border border-outline-variant rounded-lg text-xs font-medium text-on-surface hover:bg-surface-variant"
              >
                Close
              </button>
              {canPerform('manage_customers') && (
                <button
                  type="button"
                  onClick={openEditProfile}
                  className="px-3.5 py-2 bg-primary text-on-primary rounded-lg text-xs font-semibold hover:opacity-95"
                >
                  Edit Profile
                </button>
              )}
            </div>
          </div>
        </aside>
      )}

      {/* Record New Measurement Version Modal */}
      <Modal
        open={measModalOpen}
        onClose={() => setMeasModalOpen(false)}
        title={`Record New Measurement Version — ${selectedCustomer?.name || ''}`}
        subtitle="Prior measurement versions are preserved read-only for existing orders."
      >
        <form onSubmit={handleSaveMeasurement} className="space-y-4">
          {measError && (
            <div className="p-3 rounded-lg bg-error-container text-on-error-container text-xs font-medium">
              {measError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-on-surface-variant mb-1">
                Garment Category *
              </label>
              <input
                type="text"
                required
                value={garmentCategory}
                onChange={(e) => setGarmentCategory(e.target.value)}
                className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm text-on-surface"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-on-surface-variant mb-1">
                Unit *
              </label>
              <select
                value={measUnit}
                onChange={(e) => setMeasUnit(e.target.value as MeasurementUnit)}
                className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm text-on-surface"
              >
                <option value="in">Inches (in)</option>
                <option value="cm">Centimeters (cm)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-on-surface-variant mb-1">
              Session Label
            </label>
            <input
              type="text"
              value={sessionLabel}
              onChange={(e) => setSessionLabel(e.target.value)}
              className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm text-on-surface"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-on-surface-variant mb-1">
                Chest / Bust ({measUnit}) *
              </label>
              <input
                type="number"
                step="0.1"
                min="1"
                required
                value={chestBust}
                onChange={(e) => setChestBust(e.target.value)}
                className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-on-surface-variant mb-1">
                Waist ({measUnit}) *
              </label>
              <input
                type="number"
                step="0.1"
                min="1"
                required
                value={waist}
                onChange={(e) => setWaist(e.target.value)}
                className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-on-surface-variant mb-1">
                Length ({measUnit}) *
              </label>
              <input
                type="number"
                step="0.1"
                min="1"
                required
                value={length}
                onChange={(e) => setLength(e.target.value)}
                className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-on-surface-variant mb-1">
                Shoulder ({measUnit})
              </label>
              <input
                type="number"
                step="0.1"
                value={shoulder}
                onChange={(e) => setShoulder(e.target.value)}
                className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-on-surface-variant mb-1">
                Sleeve ({measUnit})
              </label>
              <input
                type="number"
                step="0.1"
                value={sleeve}
                onChange={(e) => setSleeve(e.target.value)}
                className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-on-surface-variant mb-1">
              Fit Notes & Posture Preferences
            </label>
            <textarea
              rows={2}
              value={fitNotes}
              onChange={(e) => setFitNotes(e.target.value)}
              placeholder="Shoulder ease, dart adjustments..."
              className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-outline-variant">
            <button
              type="button"
              onClick={() => setMeasModalOpen(false)}
              className="px-4 py-2 border border-outline-variant rounded-lg text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-primary text-on-primary rounded-lg text-sm font-semibold"
            >
              Save New Version
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Profile Modal */}
      <Modal
        open={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        title="Edit Customer Profile"
        subtitle="Prior orders and measurement snapshots remain unchanged."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!selectedCustomer) return;
            updateCustomer(selectedCustomer.id, {
              name: editName,
              phone: editPhone,
              email: editEmail,
              address: editAddress,
              tier: editTier,
            });
            setEditModalOpen(false);
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-medium text-on-surface-variant mb-1">Name</label>
            <input
              type="text"
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-on-surface-variant mb-1">Phone</label>
              <input
                type="text"
                required
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-on-surface-variant mb-1">Tier</label>
              <select
                value={editTier}
                onChange={(e) => setEditTier(e.target.value as 'VIP' | 'Standard')}
                className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm"
              >
                <option value="VIP">VIP</option>
                <option value="Standard">Standard</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-on-surface-variant mb-1">Email</label>
            <input
              type="email"
              value={editEmail}
              onChange={(e) => setEditEmail(e.target.value)}
              className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-on-surface-variant mb-1">Address</label>
            <input
              type="text"
              value={editAddress}
              onChange={(e) => setEditAddress(e.target.value)}
              className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-outline-variant">
            <button
              type="button"
              onClick={() => setEditModalOpen(false)}
              className="px-4 py-2 border border-outline-variant rounded-lg text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-primary text-on-primary rounded-lg text-sm font-semibold"
            >
              Save Changes
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
