import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Archive,
  BadgeCheck,
  MapPin,
  Plus,
  RefreshCw,
  RotateCcw,
  Ruler,
  Search,
  ShoppingBag,
  UserPlus,
  X,
} from 'lucide-react';
import {
  CUSTOMERS_CHANGED_EVENT,
  CustomerDto,
  customersApi,
} from '../api/customers';
import {
  ORDERS_CHANGED_EVENT,
  OrderDto,
  ordersApi,
} from '../api/orders';
import { ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useAtelier } from '../context/AtelierContext';
import { MeasurementUnit, OrderStage } from '../types/atelier';
import { Modal, StageLabel } from '../components/ui/Common';

export const CustomersView: React.FC = () => {
  const {
    setNewCustomerModalOpen,
    setNewOrderModalOpen,
    setSelectedOrderIdForDrawer,
    formatCurrency,
    settings,
    t,
  } = useAtelier();
  const { hasPermission } = useAuth();
  const canManageCustomers = hasPermission('manage_customers');
  const canViewOrders = hasPermission('view_orders');
  const canEditOrders = hasPermission('edit_orders');

  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [filterTab, setFilterTab] = useState<'all' | 'vip' | 'archived'>('all');
  const [search, setSearch] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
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
  const [hip, setHip] = useState('');
  const [fitNotes, setFitNotes] = useState('');
  const [measSubmitting, setMeasSubmitting] = useState(false);
  const [measError, setMeasError] = useState<string | null>(null);
  const [measFieldErrors, setMeasFieldErrors] = useState<Record<string, string>>({});

  // Edit profile modal state
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editTier, setEditTier] = useState<'VIP' | 'Standard'>('Standard');
  const [editNotes, setEditNotes] = useState('');
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Action error banner inside detail panel
  const [actionError, setActionError] = useState<string | null>(null);

  // Linked orders for selected customer (Module 3)
  const [linkedOrders, setLinkedOrders] = useState<OrderDto[]>([]);
  const [linkedOrdersLoading, setLinkedOrdersLoading] = useState(false);
  const [linkedOrdersError, setLinkedOrdersError] = useState<string | null>(null);

  useEffect(() => {
    setDisplayUnit(settings.defaultUnit);
    setMeasUnit(settings.defaultUnit);
  }, [settings.defaultUnit]);

  const loadCustomers = useCallback(
    async (query: string, tab: 'all' | 'vip' | 'archived', selectId?: string) => {
      setLoading(true);
      setListError(null);
      try {
        const res = await customersApi.list({
          search: query.trim() || undefined,
          status: tab === 'archived' ? 'archived' : 'active',
          tier: tab === 'vip' ? 'VIP' : '',
          limit: 100,
        });
        setCustomers(res.customers);
        setTotal(res.total);
        setSelectedCustomerId((prev) => {
          if (selectId) return selectId;
          if (prev && res.customers.some((c) => c.id === prev)) return prev;
          return res.customers[0]?.id || null;
        });
      } catch (err) {
        setListError(
          err instanceof ApiError ? err.message : 'Unable to load customer records from server.'
        );
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadCustomers(search, filterTab);
    }, 200);
    return () => clearTimeout(timer);
  }, [search, filterTab, loadCustomers]);

  useEffect(() => {
    const handler = (event: Event) => {
      const custom = event as CustomEvent<{ customerId?: string }>;
      void loadCustomers(search, filterTab, custom.detail?.customerId);
    };
    window.addEventListener(CUSTOMERS_CHANGED_EVENT, handler);
    return () => window.removeEventListener(CUSTOMERS_CHANGED_EVENT, handler);
  }, [search, filterTab, loadCustomers]);

  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId) || null;
  const measurements = selectedCustomer?.measurements || [];

  const loadLinkedOrders = useCallback(
    async (customerId: string) => {
      if (!canViewOrders) {
        setLinkedOrders([]);
        setLinkedOrdersError(null);
        return;
      }
      setLinkedOrdersLoading(true);
      setLinkedOrdersError(null);
      try {
        const res = await ordersApi.list({ customerId, limit: 50, offset: 0 });
        setLinkedOrders(res.orders);
      } catch (err) {
        setLinkedOrdersError(
          err instanceof ApiError ? err.message : 'Unable to load linked orders.'
        );
      } finally {
        setLinkedOrdersLoading(false);
      }
    },
    [canViewOrders]
  );

  useEffect(() => {
    if (!selectedCustomerId) {
      setLinkedOrders([]);
      setLinkedOrdersError(null);
      return;
    }
    void loadLinkedOrders(selectedCustomerId);
  }, [selectedCustomerId, loadLinkedOrders]);

  useEffect(() => {
    const handler = () => {
      if (selectedCustomerId) {
        void loadLinkedOrders(selectedCustomerId);
      }
    };
    window.addEventListener(ORDERS_CHANGED_EVENT, handler);
    return () => window.removeEventListener(ORDERS_CHANGED_EVENT, handler);
  }, [selectedCustomerId, loadLinkedOrders]);

  const formatMeasurementValue = (val: number, storedUnit: MeasurementUnit) => {
    if (storedUnit === displayUnit) return `${val.toFixed(2).replace(/\.00$/, '.0')} ${storedUnit}`;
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
    setEditNotes(selectedCustomer.notes || '');
    setEditError(null);
    setEditModalOpen(true);
  };

  const handleSaveMeasurement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) return;
    setMeasSubmitting(true);
    setMeasError(null);
    setMeasFieldErrors({});
    try {
      await customersApi.createMeasurement(selectedCustomer.id, {
        garmentCategory: garmentCategory.trim(),
        sessionLabel: sessionLabel.trim() || undefined,
        unit: measUnit,
        chestBust: Number(chestBust),
        waist: Number(waist),
        length: Number(length),
        shoulder: shoulder ? Number(shoulder) : null,
        sleeve: sleeve ? Number(sleeve) : null,
        hip: hip ? Number(hip) : null,
        fitNotes: fitNotes.trim() || undefined,
      });
      setChestBust('');
      setWaist('');
      setLength('');
      setShoulder('');
      setSleeve('');
      setHip('');
      setFitNotes('');
      setMeasModalOpen(false);
      await loadCustomers(search, filterTab, selectedCustomer.id);
    } catch (err) {
      if (err instanceof ApiError) {
        setMeasError(err.message);
        setMeasFieldErrors(err.getFieldErrors());
      } else {
        setMeasError('Could not save measurement version.');
      }
    } finally {
      setMeasSubmitting(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) return;
    setEditSubmitting(true);
    setEditError(null);
    try {
      await customersApi.update(selectedCustomer.id, {
        name: editName.trim(),
        phone: editPhone.trim(),
        email: editEmail.trim(),
        address: editAddress.trim(),
        tier: editTier,
        notes: editNotes.trim(),
      });
      setEditModalOpen(false);
      await loadCustomers(search, filterTab, selectedCustomer.id);
    } catch (err) {
      setEditError(err instanceof ApiError ? err.message : 'Could not update customer profile.');
    } finally {
      setEditSubmitting(false);
    }
  };

  const handleToggleArchive = async () => {
    if (!selectedCustomer) return;
    setActionError(null);
    try {
      if (selectedCustomer.archived) {
        await customersApi.restore(selectedCustomer.id);
      } else {
        await customersApi.archive(selectedCustomer.id);
      }
      await loadCustomers(search, filterTab);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Could not update archive status.');
    }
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
            <p className="text-sm text-on-surface-variant">
              {t.headers.customers.subtitle} · {total} {filterTab === 'archived' ? 'archived' : 'active'} records
            </p>
          </div>
          <div className="flex items-center gap-2 self-start">
            <button
              type="button"
              onClick={() => {
                void loadCustomers(search, filterTab);
              }}
              className="p-2.5 rounded-xl border border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:text-on-surface"
              title="Refresh customers"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            {canManageCustomers && (
              <button
                type="button"
                onClick={() => setNewCustomerModalOpen(true)}
                className="bg-primary text-on-primary px-4 py-2.5 rounded-xl text-sm font-medium flex items-center gap-2 hover:opacity-95 whitespace-nowrap"
              >
                <UserPlus className="w-4 h-4" />
                <span>Add Customer</span>
              </button>
            )}
          </div>
        </div>

        {/* Filter Tabs & Search */}
        <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
          <div className="flex items-center gap-1 bg-surface-container-low p-1 rounded-xl border border-outline-variant overflow-x-auto">
            {[
              { id: 'all', label: 'All Active' },
              { id: 'vip', label: 'VIP' },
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
              placeholder="Search name, phone, email or code..."
              className="w-full pl-9 pr-4 py-2 bg-surface-container-lowest border border-outline-variant rounded-xl text-sm text-on-surface focus:outline-none focus:border-primary"
            />
          </div>
        </div>

        {listError && (
          <div className="p-3.5 rounded-xl bg-error-container text-on-error-container text-xs font-medium flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{listError}</span>
          </div>
        )}

        {/* Table */}
        <div className="bg-surface-container-lowest border border-outline-variant rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-outline-variant bg-surface-container-low text-on-surface-variant text-xs">
                  <th className="py-3 px-4 font-semibold">Client</th>
                  <th className="py-3 px-4 font-semibold">Code</th>
                  <th className="py-3 px-4 font-semibold">Phone</th>
                  <th className="py-3 px-4 font-semibold text-right">Measurements</th>
                  <th className="py-3 px-4 font-semibold">Last Visit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/50 text-sm">
                {loading && customers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-on-surface-variant text-xs">
                      Loading customer directory...
                    </td>
                  </tr>
                ) : customers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-on-surface-variant space-y-2">
                      <p className="text-sm font-medium">No matching customer records found.</p>
                      {canManageCustomers && filterTab === 'all' && !search && (
                        <button
                          type="button"
                          onClick={() => setNewCustomerModalOpen(true)}
                          className="text-xs font-semibold text-primary hover:underline"
                        >
                          Add your first customer
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  customers.map((c) => {
                    const isSelected = c.id === selectedCustomer?.id;
                    return (
                      <tr
                        key={c.id}
                        onClick={() => {
                          setActionError(null);
                          setSelectedCustomerId(c.id);
                        }}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-secondary-container/35'
                            : 'hover:bg-surface-container-low/50'
                        }`}
                      >
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-secondary-container text-on-secondary-container text-xs font-bold flex items-center justify-center shrink-0">
                              {c.initials}
                            </div>
                            <div>
                              <div className="font-semibold text-on-surface">{c.name}</div>
                              <div className="text-xs text-on-surface-variant">
                                {c.tier === 'VIP' ? 'VIP Atelier Client' : 'Standard Client'}
                                {c.archived && ' · Archived'}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs text-on-surface-variant">
                          {c.customerCode}
                        </td>
                        <td className="py-3.5 px-4 text-on-surface tabular-nums">{c.phone}</td>
                        <td className="py-3.5 px-4 text-right text-on-surface tabular-nums">
                          {c.measurementCount}
                        </td>
                        <td className="py-3.5 px-4 text-on-surface-variant tabular-nums">
                          {c.lastVisit}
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
              <h2 className="text-base font-semibold text-on-surface">
                Customer Profile · <span className="font-mono text-xs">{selectedCustomer.customerCode}</span>
              </h2>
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
            {actionError && (
              <div className="p-3 rounded-lg bg-error-container text-on-error-container text-xs font-medium">
                {actionError}
              </div>
            )}

            {/* Profile Card */}
            <div className="bg-surface-container-low p-4 rounded-xl border border-outline-variant flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-full bg-primary-container text-white text-sm font-bold flex items-center justify-center shrink-0">
                {selectedCustomer.initials}
              </div>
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
                {selectedCustomer.address && (
                  <div className="mt-2 text-xs text-on-surface flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-on-surface-variant shrink-0" />
                    <span className="truncate">{selectedCustomer.address}</span>
                  </div>
                )}
                {selectedCustomer.notes && (
                  <p className="mt-2 text-xs text-on-surface-variant">
                    <span className="font-semibold text-on-surface">Notes:</span>{' '}
                    {selectedCustomer.notes}
                  </p>
                )}
              </div>
            </div>

            {/* Measurement History */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-on-surface flex items-center gap-1.5">
                  <Ruler className="w-4 h-4 text-primary" />
                  <span>Measurement History ({measurements.length})</span>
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
                  {canManageCustomers && (
                    <button
                      type="button"
                      onClick={() => {
                        setMeasError(null);
                        setMeasFieldErrors({});
                        setMeasModalOpen(true);
                      }}
                      className="text-primary hover:underline text-xs font-semibold flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>New Version</span>
                    </button>
                  )}
                </div>
              </div>

              {measurements.length === 0 ? (
                <div className="p-4 rounded-xl border border-outline-variant bg-surface text-xs text-on-surface-variant text-center">
                  No measurements recorded yet. Record a dated version before cutting.
                </div>
              ) : (
                measurements.map((m, idx) => (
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
                      {m.garmentCategory} · Recorded by {m.recordedBy}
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
                      {m.shoulder !== null && (
                        <div>
                          <div className="text-[11px] text-on-surface-variant">Shoulder</div>
                          <div className="text-xs font-semibold text-on-surface">
                            {formatMeasurementValue(m.shoulder, m.unit)}
                          </div>
                        </div>
                      )}
                      {m.sleeve !== null && (
                        <div>
                          <div className="text-[11px] text-on-surface-variant">Sleeve</div>
                          <div className="text-xs font-semibold text-on-surface">
                            {formatMeasurementValue(m.sleeve, m.unit)}
                          </div>
                        </div>
                      )}
                      {m.hip !== null && (
                        <div>
                          <div className="text-[11px] text-on-surface-variant">Hip</div>
                          <div className="text-xs font-semibold text-on-surface">
                            {formatMeasurementValue(m.hip, m.unit)}
                          </div>
                        </div>
                      )}
                    </div>

                    {m.fitNotes && (
                      <div className="text-xs text-on-surface bg-surface-container p-2.5 rounded-lg">
                        <span className="font-semibold">Fit Notes:</span> {m.fitNotes}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Linked Order History (Module 3) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-on-surface flex items-center gap-1.5">
                  <ShoppingBag className="w-4 h-4 text-primary" />
                  <span>Linked Order History ({linkedOrders.length})</span>
                </h4>
                {canEditOrders && !selectedCustomer.archived && (
                  <button
                    type="button"
                    onClick={() => setNewOrderModalOpen(true)}
                    className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    New Order
                  </button>
                )}
              </div>

              {!canViewOrders ? (
                <div className="p-4 rounded-xl border border-outline-variant bg-surface text-xs text-on-surface-variant text-center">
                  You do not have permission to view orders.
                </div>
              ) : linkedOrdersLoading ? (
                <div className="p-4 rounded-xl border border-outline-variant bg-surface text-xs text-on-surface-variant text-center">
                  Loading linked orders...
                </div>
              ) : linkedOrdersError ? (
                <div className="p-3 rounded-xl bg-error-container text-on-error-container text-xs font-medium">
                  {linkedOrdersError}
                </div>
              ) : linkedOrders.length === 0 ? (
                <div className="p-4 rounded-xl border border-outline-variant bg-surface text-xs text-on-surface-variant text-center">
                  No orders linked to this customer yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {linkedOrders.map((ord) => (
                    <button
                      key={ord.id}
                      type="button"
                      onClick={() => setSelectedOrderIdForDrawer(ord.id)}
                      className="w-full text-left p-3 rounded-xl border border-outline-variant bg-surface hover:bg-surface-container-low transition-colors space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-primary">
                          {ord.orderNumber}
                        </span>
                        <StageLabel stage={ord.stage as OrderStage} />
                      </div>
                      <div className="text-xs font-medium text-on-surface">
                        {ord.garmentCategory}
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-on-surface-variant tabular-nums">
                        <span>
                          Due {ord.promisedDate} · Meas {ord.measurementVersionLabel}
                        </span>
                        <span className="font-semibold text-on-surface">
                          {formatCurrency(ord.agreedPrice)}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Panel Footer */}
          <div className="p-4 border-t border-outline-variant bg-surface-container-low flex justify-between gap-2">
            {canManageCustomers ? (
              <button
                type="button"
                onClick={() => {
                  void handleToggleArchive();
                }}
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
              {canManageCustomers && (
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
        subtitle="Prior measurement versions are immutable and preserved permanently."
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
                step="0.01"
                required
                value={chestBust}
                onChange={(e) => setChestBust(e.target.value)}
                className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm tabular-nums"
              />
              {measFieldErrors.chestBust && (
                <p className="text-[11px] text-error mt-1">{measFieldErrors.chestBust}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-on-surface-variant mb-1">
                Waist ({measUnit}) *
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={waist}
                onChange={(e) => setWaist(e.target.value)}
                className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm tabular-nums"
              />
              {measFieldErrors.waist && (
                <p className="text-[11px] text-error mt-1">{measFieldErrors.waist}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-on-surface-variant mb-1">
                Length ({measUnit}) *
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={length}
                onChange={(e) => setLength(e.target.value)}
                className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm tabular-nums"
              />
              {measFieldErrors.length && (
                <p className="text-[11px] text-error mt-1">{measFieldErrors.length}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-on-surface-variant mb-1">
                Shoulder ({measUnit})
              </label>
              <input
                type="number"
                step="0.01"
                value={shoulder}
                onChange={(e) => setShoulder(e.target.value)}
                className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm tabular-nums"
              />
              {measFieldErrors.shoulder && (
                <p className="text-[11px] text-error mt-1">{measFieldErrors.shoulder}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-on-surface-variant mb-1">
                Sleeve ({measUnit})
              </label>
              <input
                type="number"
                step="0.01"
                value={sleeve}
                onChange={(e) => setSleeve(e.target.value)}
                className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm tabular-nums"
              />
              {measFieldErrors.sleeve && (
                <p className="text-[11px] text-error mt-1">{measFieldErrors.sleeve}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-on-surface-variant mb-1">
                Hip ({measUnit})
              </label>
              <input
                type="number"
                step="0.01"
                value={hip}
                onChange={(e) => setHip(e.target.value)}
                className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm tabular-nums"
              />
              {measFieldErrors.hip && (
                <p className="text-[11px] text-error mt-1">{measFieldErrors.hip}</p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-on-surface-variant mb-1">
              Fit Notes &amp; Posture Preferences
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
              disabled={measSubmitting}
              className="px-4 py-2 bg-primary text-on-primary rounded-lg text-sm font-semibold disabled:opacity-60"
            >
              {measSubmitting ? 'Saving...' : 'Save New Version'}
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
        <form onSubmit={handleSaveProfile} className="space-y-4">
          {editError && (
            <div className="p-3 rounded-lg bg-error-container text-on-error-container text-xs font-medium">
              {editError}
            </div>
          )}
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
          <div>
            <label className="block text-xs font-medium text-on-surface-variant mb-1">Notes</label>
            <textarea
              rows={2}
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
              className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-outline-variant">
            <button
              type="button"
              onClick={() => setEditModalOpen(false)}
              className="px-4 py-2 border border-outline-variant rounded-lg text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={editSubmitting}
              className="px-4 py-2 bg-primary text-on-primary rounded-lg text-sm font-semibold disabled:opacity-60"
            >
              {editSubmitting ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
