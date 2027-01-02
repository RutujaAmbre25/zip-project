import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Check, Plus, Printer, X } from 'lucide-react';
import { CustomerDto, customersApi, emitCustomersChanged } from '../../api/customers';
import {
  AssigneeDto,
  OrderDto,
  OrderPriorityApi,
  OrderStageApi,
  emitOrdersChanged,
  ordersApi,
} from '../../api/orders';
import { ApiError } from '../../api/client';
import { SKETCH_THREE_PIECE, SWATCH_NAVY_WOOL, TODAY_ISO } from '../../data/seedData';
import { useAuth } from '../../context/AuthContext';
import { ORDER_STAGE_FLOW, useAtelier } from '../../context/AtelierContext';
import { OrderStage, PaymentMethod } from '../../types/atelier';
import { DesignImage, Modal, StageLabel } from '../ui/Common';

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
}

function formatIsoTimestamp(iso: string): string {
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return iso;
    return dt.toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function formatApiError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    const fieldErrors = err.getFieldErrors();
    const fieldMessages = Object.values(fieldErrors).filter(Boolean);
    if (fieldMessages.length > 0) {
      return `${err.message} ${fieldMessages.join(' ')}`;
    }
    return err.message;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}

export const NewCustomerModal: React.FC = () => {
  const { newCustomerModalOpen, setNewCustomerModalOpen } = useAtelier();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [tier, setTier] = useState<'VIP' | 'Standard'>('Standard');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dupWarning, setDupWarning] = useState<string | null>(null);

  const reset = () => {
    setName('');
    setPhone('');
    setEmail('');
    setAddress('');
    setTier('Standard');
    setNotes('');
    setSubmitting(false);
    setError(null);
    setDupWarning(null);
  };

  const handleClose = () => {
    reset();
    setNewCustomerModalOpen(false);
  };

  const handleSubmit = async (e: React.FormEvent, forceDuplicate = false) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const created = await customersApi.create({
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        address: address.trim(),
        tier,
        notes: notes.trim(),
        forceDuplicate,
      });
      emitCustomersChanged(created.id);
      handleClose();
    } catch (err) {
      if (err instanceof ApiError) {
        const details = err.details as { code?: string } | null;
        if (err.status === 409 && details?.code === 'DUPLICATE_CUSTOMER_WARNING') {
          setDupWarning(err.message);
        } else {
          setError(err.message);
        }
      } else {
        setError('Could not save customer.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={newCustomerModalOpen}
      onClose={handleClose}
      title="Add Customer Profile"
      subtitle="Create a unique atelier client profile with contact & preference notes."
    >
      <form onSubmit={(e) => handleSubmit(e, false)} className="space-y-4">
        {error && (
          <div className="p-3 rounded-lg bg-error-container text-on-error-container text-xs font-medium">
            {error}
          </div>
        )}
        {dupWarning && (
          <div className="p-3 rounded-lg bg-error-container/70 border border-error/30 text-on-error-container text-xs space-y-2">
            <div className="flex items-start gap-2 font-medium">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{dupWarning}</span>
            </div>
            <button
              type="button"
              onClick={(e) => handleSubmit(e, true)}
              className="px-3 py-1.5 bg-error text-on-error rounded-md text-xs font-semibold"
            >
              Create Anyway
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-on-surface-variant mb-1">
              Full Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setDupWarning(null);
              }}
              placeholder="e.g. Camille Laurent"
              className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm text-on-surface focus:outline-none focus:border-primary"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-on-surface-variant mb-1">
              Phone Number *
            </label>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                setDupWarning(null);
              }}
              placeholder="+1 (555) 234-5678"
              className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm text-on-surface focus:outline-none focus:border-primary"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-on-surface-variant mb-1">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="client@example.com"
              className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm text-on-surface focus:outline-none focus:border-primary"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-on-surface-variant mb-1">
              Client Tier
            </label>
            <select
              value={tier}
              onChange={(e) => setTier(e.target.value as 'VIP' | 'Standard')}
              className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm text-on-surface focus:outline-none focus:border-primary"
            >
              <option value="Standard">Standard Client</option>
              <option value="VIP">VIP Atelier Client</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-on-surface-variant mb-1">Address</label>
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Street, Suite / Apt"
            className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm text-on-surface focus:outline-none focus:border-primary"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-on-surface-variant mb-1">
            Atelier Style Notes
          </label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Lining preferences, posture notes..."
            className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm text-on-surface focus:outline-none focus:border-primary"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-outline-variant">
          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-2 border border-outline-variant rounded-lg text-sm font-medium text-on-surface hover:bg-surface-variant"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 bg-primary text-on-primary rounded-lg text-sm font-semibold hover:opacity-95 disabled:opacity-60"
          >
            {submitting ? 'Saving...' : 'Save Customer'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

export const NewOrderModal: React.FC = () => {
  const {
    newOrderModalOpen,
    setNewOrderModalOpen,
    setNewCustomerModalOpen,
    settings,
  } = useAtelier();
  const { tenant } = useAuth();

  const [activeCustomers, setActiveCustomers] = useState<CustomerDto[]>([]);
  const [assignableStaff, setAssignableStaff] = useState<AssigneeDto[]>([]);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [optionsError, setOptionsError] = useState<string | null>(null);

  const [customerId, setCustomerId] = useState('');
  const [measurementVersionId, setMeasurementVersionId] = useState('');
  const [garmentCategory, setGarmentCategory] = useState('Bespoke Three-Piece Suit');
  const [orderDate, setOrderDate] = useState(() => getTodayIso());
  const [promisedDate, setPromisedDate] = useState(() => addDaysIso(getTodayIso(), 7));
  const [priority, setPriority] = useState<OrderPriorityApi>('Normal');
  const [assignedMembershipId, setAssignedMembershipId] = useState('');
  const [agreedPrice, setAgreedPrice] = useState('1450');
  const [designNotesText, setDesignNotesText] = useState('');
  const [attachSwatch, setAttachSwatch] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [idempKey, setIdempKey] = useState(() => `ord-key-${Date.now()}`);

  const loadOptions = useCallback(async () => {
    setLoadingOptions(true);
    setOptionsError(null);
    try {
      const [custRes, staffRes] = await Promise.all([
        customersApi.list({ status: 'active', limit: 200 }),
        ordersApi.listAssignableStaff(),
      ]);
      setActiveCustomers(custRes.customers);
      setAssignableStaff(staffRes.staff);
      setCustomerId((prev) =>
        prev && custRes.customers.some((c) => c.id === prev)
          ? prev
          : custRes.customers[0]?.id || ''
      );
      setAssignedMembershipId((prev) =>
        prev && staffRes.staff.some((s) => s.id === prev)
          ? prev
          : staffRes.staff[0]?.id || ''
      );
    } catch (err) {
      setOptionsError(
        formatApiError(err, 'Could not load customers and staff from the server.')
      );
    } finally {
      setLoadingOptions(false);
    }
  }, []);

  useEffect(() => {
    if (!newOrderModalOpen) return;
    const today = getTodayIso();
    setOrderDate(today);
    setPromisedDate((prev) => (prev && prev >= today ? prev : addDaysIso(today, 7)));
    setIdempKey(`ord-key-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
    setError(null);
    void loadOptions();
  }, [newOrderModalOpen, loadOptions]);

  const selectedCustomer = activeCustomers.find((c) => c.id === customerId);
  const customerMeasurements = selectedCustomer?.measurements || [];

  useEffect(() => {
    if (customerMeasurements.length > 0) {
      setMeasurementVersionId(customerMeasurements[0].id);
    } else {
      setMeasurementVersionId('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerId, selectedCustomer?.id, customerMeasurements.length]);

  const handleClose = () => {
    setError(null);
    setOptionsError(null);
    setSubmitting(false);
    setIdempKey(`ord-key-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
    setNewOrderModalOpen(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!customerId) {
      setError('Please select a customer before creating an order.');
      return;
    }
    if (garmentCategory.trim().length < 2) {
      setError('Garment / item name must be at least 2 characters.');
      return;
    }
    if (!promisedDate || promisedDate < orderDate) {
      setError('Promised delivery date cannot be earlier than the order date.');
      return;
    }
    const price = Number(agreedPrice);
    if (!Number.isFinite(price) || price <= 0) {
      setError('Agreed price must be greater than 0.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await ordersApi.create(
        {
          customerId,
          measurementVersionId: measurementVersionId || null,
          garmentCategory: garmentCategory.trim(),
          orderDate,
          promisedDate,
          priority,
          assignedMembershipId: assignedMembershipId || null,
          agreedPrice: price,
          designNotes: designNotesText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
        },
        idempKey
      );

      if (attachSwatch) {
        try {
          await ordersApi.addDesignReference(
            created.id,
            'Atelier Wool Swatch',
            SWATCH_NAVY_WOOL,
            'Swatch'
          );
        } catch {
          // Order itself succeeded; surface event so list refreshes even if swatch attach failed.
          emitOrdersChanged(created.id);
          setError(
            `Order ${created.orderNumber} was created, but attaching the default fabric swatch failed. You can attach it from Order Details.`
          );
          setSubmitting(false);
          return;
        }
      }

      emitOrdersChanged(created.id);
      setDesignNotesText('');
      handleClose();
    } catch (err) {
      setError(formatApiError(err, 'Failed to create order. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  const currencyCode = tenant?.currency || settings.currency;

  return (
    <Modal
      open={newOrderModalOpen}
      onClose={handleClose}
      title="Create Stitching Order"
      subtitle="Link a customer measurement version, set promised date, and save directly to your shop."
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {optionsError && (
          <div className="p-3 rounded-lg bg-error-container text-on-error-container text-xs font-medium flex items-center justify-between gap-3">
            <span>{optionsError}</span>
            <button
              type="button"
              onClick={() => void loadOptions()}
              className="px-2.5 py-1 rounded bg-surface text-on-surface border border-outline-variant text-xs font-semibold shrink-0"
            >
              Retry
            </button>
          </div>
        )}
        {error && (
          <div className="p-3 rounded-lg bg-error-container text-on-error-container text-xs font-medium">
            {error}
          </div>
        )}

        {!loadingOptions && !optionsError && activeCustomers.length === 0 && (
          <div className="p-3.5 rounded-lg bg-surface-container-low border border-outline-variant text-xs text-on-surface flex items-center justify-between gap-3">
            <span>No active customers found. Add a customer first to create an order.</span>
            <button
              type="button"
              onClick={() => {
                handleClose();
                setNewCustomerModalOpen(true);
              }}
              className="px-3 py-1.5 rounded-lg bg-primary text-on-primary font-semibold shrink-0"
            >
              Add Customer
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-on-surface-variant mb-1">
              Customer *
            </label>
            <select
              required
              disabled={loadingOptions || activeCustomers.length === 0}
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm text-on-surface focus:outline-none focus:border-primary disabled:opacity-60"
            >
              {loadingOptions ? (
                <option value="">Loading customers...</option>
              ) : activeCustomers.length === 0 ? (
                <option value="">No active customers</option>
              ) : (
                activeCustomers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.phone})
                  </option>
                ))
              )}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-on-surface-variant mb-1">
              Measurement Version (Frozen on Order)
            </label>
            <select
              disabled={loadingOptions || !customerId}
              value={measurementVersionId}
              onChange={(e) => setMeasurementVersionId(e.target.value)}
              className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm text-on-surface focus:outline-none focus:border-primary disabled:opacity-60"
            >
              {customerMeasurements.length > 0 ? (
                customerMeasurements.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.versionLabel} — {m.garmentCategory} ({m.date})
                  </option>
                ))
              ) : (
                <option value="">Baseline Profile (No version recorded yet)</option>
              )}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-on-surface-variant mb-1">
              Garment / Item *
            </label>
            <input
              type="text"
              required
              value={garmentCategory}
              onChange={(e) => setGarmentCategory(e.target.value)}
              className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm text-on-surface focus:outline-none focus:border-primary"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-on-surface-variant mb-1">
              Priority
            </label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as OrderPriorityApi)}
              className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm text-on-surface focus:outline-none focus:border-primary"
            >
              <option value="Urgent">Urgent</option>
              <option value="Normal">Normal</option>
              <option value="Low">Low</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-on-surface-variant mb-1">
              Promised Delivery Date * (Order Date: {orderDate})
            </label>
            <input
              type="date"
              required
              min={orderDate}
              value={promisedDate}
              onChange={(e) => setPromisedDate(e.target.value)}
              className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm text-on-surface focus:outline-none focus:border-primary"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-on-surface-variant mb-1">
              Assigned Master / Tailor
            </label>
            <select
              disabled={loadingOptions}
              value={assignedMembershipId}
              onChange={(e) => setAssignedMembershipId(e.target.value)}
              className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm text-on-surface focus:outline-none focus:border-primary disabled:opacity-60"
            >
              <option value="">Unassigned</option>
              {assignableStaff.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.role})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-surface-container-low p-3.5 rounded-xl border border-outline-variant items-center">
          <div>
            <label className="block text-xs font-medium text-on-surface-variant mb-1">
              Agreed Price ({currencyCode}) *
            </label>
            <input
              type="number"
              min="1"
              step="0.01"
              required
              value={agreedPrice}
              onChange={(e) => setAgreedPrice(e.target.value)}
              className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm tabular-nums text-on-surface focus:outline-none focus:border-primary"
            />
          </div>
          <p className="text-xs text-on-surface-variant">
            Advance payment recording will activate when the Payments backend module is connected.
          </p>
        </div>

        <div>
          <label className="block text-xs font-medium text-on-surface-variant mb-1">
            Design & Tailoring Instructions (one per line)
          </label>
          <textarea
            rows={3}
            value={designNotesText}
            onChange={(e) => setDesignNotesText(e.target.value)}
            placeholder="e.g. 2.75in peaked lapel&#10;Mother-of-pearl buttons"
            className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm text-on-surface focus:outline-none focus:border-primary"
          />
        </div>

        <label className="flex items-center gap-2 text-xs text-on-surface cursor-pointer">
          <input
            type="checkbox"
            checked={attachSwatch}
            onChange={(e) => setAttachSwatch(e.target.checked)}
            className="rounded border-outline-variant"
          />
          <span>Attach default Italian Navy Herringbone fabric swatch reference</span>
        </label>

        <div className="flex justify-end gap-2 pt-2 border-t border-outline-variant">
          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            className="px-4 py-2 border border-outline-variant rounded-lg text-sm font-medium text-on-surface hover:bg-surface-variant disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || loadingOptions || activeCustomers.length === 0}
            className="px-4 py-2 bg-primary text-on-primary rounded-lg text-sm font-semibold hover:opacity-95 disabled:opacity-60"
          >
            {submitting ? 'Creating Order...' : 'Create Order'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

export const RecordPaymentModal: React.FC = () => {
  const {
    recordPaymentModalOpen,
    setRecordPaymentModalOpen,
    recordPaymentModalOrderId,
    setRecordPaymentModalOrderId,
    orders,
    customers,
    getOrderBalanceDue,
    recordPayment,
    formatCurrency,
  } = useAtelier();

  const openOrders = orders.filter(
    (o) => o.stage !== 'Cancelled' && getOrderBalanceDue(o.id) > 0
  );

  const [orderId, setOrderId] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('Card');
  const [date, setDate] = useState(TODAY_ISO);
  const [referenceNote, setReferenceNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [idempKey, setIdempKey] = useState(() => `pay-key-${Date.now()}`);

  useEffect(() => {
    if (recordPaymentModalOpen) {
      const targetId = recordPaymentModalOrderId || openOrders[0]?.id || '';
      setOrderId(targetId);
      if (targetId) {
        setAmount(String(getOrderBalanceDue(targetId)));
      }
      setIdempKey(`pay-key-${Date.now()}`);
      setError(null);
    }
  }, [recordPaymentModalOpen, recordPaymentModalOrderId]);

  const handleClose = () => {
    setRecordPaymentModalOrderId(null);
    setRecordPaymentModalOpen(false);
    setError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = recordPayment({
      orderId,
      amount: Number(amount),
      method,
      date,
      referenceNote,
      idempotencyKey: idempKey,
    });
    if (!res.ok) {
      setError(res.error || 'Could not record payment.');
      return;
    }
    handleClose();
  };

  const selectedBalance = orderId ? getOrderBalanceDue(orderId) : 0;

  return (
    <Modal
      open={recordPaymentModalOpen}
      onClose={handleClose}
      title="Record Client Payment"
      subtitle="Advances and final settlements automatically recalculate order balance."
    >
      {openOrders.length === 0 ? (
        <div className="py-6 text-center text-sm text-on-surface-variant">
          All active orders are currently paid in full.
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-error-container text-on-error-container text-xs font-medium">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-on-surface-variant mb-1">
              Order with Balance Due *
            </label>
            <select
              value={orderId}
              onChange={(e) => {
                setOrderId(e.target.value);
                setAmount(String(getOrderBalanceDue(e.target.value)));
              }}
              className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm text-on-surface focus:outline-none focus:border-primary"
            >
              {openOrders.map((o) => {
                const cust = customers.find((c) => c.id === o.customerId);
                return (
                  <option key={o.id} value={o.id}>
                    {o.orderNumber} — {cust?.name} (Due: {formatCurrency(getOrderBalanceDue(o.id))})
                  </option>
                );
              })}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-on-surface-variant mb-1">
                Payment Amount * (Max {formatCurrency(selectedBalance)})
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm tabular-nums text-on-surface focus:outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-on-surface-variant mb-1">
                Payment Method *
              </label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm text-on-surface focus:outline-none focus:border-primary"
              >
                <option value="UPI">UPI</option>
                <option value="Card">Card</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cash">Cash</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-on-surface-variant mb-1">
                Payment Date
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm text-on-surface focus:outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-on-surface-variant mb-1">
                Reference / Note
              </label>
              <input
                type="text"
                value={referenceNote}
                onChange={(e) => setReferenceNote(e.target.value)}
                placeholder="Receipt ref or advance note"
                className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm text-on-surface focus:outline-none focus:border-primary"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-outline-variant">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 border border-outline-variant rounded-lg text-sm font-medium text-on-surface hover:bg-surface-variant"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-primary text-on-primary rounded-lg text-sm font-semibold hover:opacity-95"
            >
              Confirm Payment
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
};

export const OrderDetailDrawer: React.FC = () => {
  const {
    selectedOrderIdForDrawer,
    setSelectedOrderIdForDrawer,
    formatCurrency,
    setReceiptModalOrderId,
  } = useAtelier();
  const { hasPermission } = useAuth();
  const canEditOrders = hasPermission('edit_orders');

  const [order, setOrder] = useState<OrderDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [newInstruction, setNewInstruction] = useState('');
  const [newRefTitle, setNewRefTitle] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [showCancelBox, setShowCancelBox] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const fetchOrder = useCallback(async (orderId: string) => {
    setLoading(true);
    setLoadError(null);
    try {
      const detail = await ordersApi.get(orderId);
      setOrder(detail);
    } catch (err) {
      setOrder(null);
      setLoadError(formatApiError(err, 'Failed to load order details.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedOrderIdForDrawer) {
      setOrder(null);
      setLoadError(null);
      setFeedback(null);
      setActionError(null);
      setShowCancelBox(false);
      return;
    }
    setFeedback(null);
    setActionError(null);
    setShowCancelBox(false);
    setCancelReason('');
    setNewInstruction('');
    setNewRefTitle('');
    void fetchOrder(selectedOrderIdForDrawer);
  }, [selectedOrderIdForDrawer, fetchOrder]);

  if (!selectedOrderIdForDrawer) return null;

  const closeDrawer = () => {
    setSelectedOrderIdForDrawer(null);
    setFeedback(null);
    setActionError(null);
    setShowCancelBox(false);
  };

  const currentIdx = order ? ORDER_STAGE_FLOW.indexOf(order.stage as OrderStage) : -1;
  const nextStage: OrderStageApi | null =
    currentIdx >= 0 && currentIdx < ORDER_STAGE_FLOW.length - 1
      ? (ORDER_STAGE_FLOW[currentIdx + 1] as OrderStageApi)
      : null;

  const handleStageUpdate = async (stage: OrderStageApi) => {
    if (!order) return;
    setActionBusy(true);
    setActionError(null);
    setFeedback(null);
    try {
      const updated = await ordersApi.transition(order.id, { toStage: stage });
      setOrder(updated);
      emitOrdersChanged(updated.id);
      setFeedback(`Moved to ${stage}.`);
    } catch (err) {
      setActionError(formatApiError(err, 'Could not update order stage.'));
    } finally {
      setActionBusy(false);
    }
  };

  const handleAttachReference = async () => {
    if (!order) return;
    const title = newRefTitle.trim();
    if (title.length < 2) {
      setActionError('Reference title must be at least 2 characters.');
      return;
    }
    setActionBusy(true);
    setActionError(null);
    setFeedback(null);
    try {
      const updated = await ordersApi.addDesignReference(
        order.id,
        title,
        SKETCH_THREE_PIECE,
        'Sketch'
      );
      setOrder(updated);
      emitOrdersChanged(updated.id);
      setNewRefTitle('');
      setFeedback('Design reference attached.');
    } catch (err) {
      setActionError(formatApiError(err, 'Could not attach design reference.'));
    } finally {
      setActionBusy(false);
    }
  };

  const handleAddRevision = async () => {
    if (!order) return;
    const instructions = newInstruction.trim();
    if (instructions.length < 3) {
      setActionError('Design instruction must be at least 3 characters.');
      return;
    }
    setActionBusy(true);
    setActionError(null);
    setFeedback(null);
    try {
      const updated = await ordersApi.addDesignRevision(order.id, instructions);
      setOrder(updated);
      emitOrdersChanged(updated.id);
      setNewInstruction('');
      setFeedback('Approved instruction revision recorded.');
    } catch (err) {
      setActionError(formatApiError(err, 'Could not save design revision.'));
    } finally {
      setActionBusy(false);
    }
  };

  const handleCancelOrder = async () => {
    if (!order) return;
    const reason = cancelReason.trim();
    if (reason.length < 3) {
      setActionError('Cancellation reason must be at least 3 characters.');
      return;
    }
    setActionBusy(true);
    setActionError(null);
    setFeedback(null);
    try {
      const updated = await ordersApi.cancel(order.id, reason);
      setOrder(updated);
      emitOrdersChanged(updated.id);
      setShowCancelBox(false);
      setCancelReason('');
      setFeedback('Order cancelled.');
    } catch (err) {
      setActionError(formatApiError(err, 'Could not cancel order.'));
    } finally {
      setActionBusy(false);
    }
  };

  const measSnapshot = order?.measurementSnapshot || null;
  const designReferences = order?.designReferences || [];
  const designRevisions = order?.designRevisions || [];
  const statusHistory = order?.statusHistory || [];
  const isTerminal = order ? order.stage === 'Cancelled' || order.stage === 'Delivered' : false;

  return (
    <div className="fixed inset-0 bg-primary/40 backdrop-blur-[2px] z-50 flex justify-end no-print">
      <div className="w-full max-w-xl bg-surface h-full shadow-2xl flex flex-col border-l border-outline-variant">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-outline-variant bg-surface-container-low">
          <div>
            {order && (
              <div className="flex items-center gap-2">
                <StageLabel stage={order.stage as OrderStage} />
                <span className="text-xs text-on-surface-variant">{order.priority} Priority</span>
              </div>
            )}
            <h3 className="text-lg font-semibold text-on-surface mt-1 font-mono">
              {order ? `Order ${order.orderNumber} Details` : 'Order Details'}
            </h3>
          </div>
          <button
            type="button"
            onClick={closeDrawer}
            className="p-2 hover:bg-surface-variant rounded-lg text-on-surface-variant hover:text-on-surface"
            aria-label="Close drawer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 p-6 overflow-y-auto space-y-6">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-on-surface-variant text-sm">
              <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
              <span>Loading order details...</span>
            </div>
          ) : loadError || !order ? (
            <div className="space-y-3">
              <div className="p-4 rounded-xl bg-error-container text-on-error-container text-sm font-medium">
                {loadError || 'Order not found.'}
              </div>
              <button
                type="button"
                onClick={() => void fetchOrder(selectedOrderIdForDrawer)}
                className="px-4 py-2 rounded-lg bg-primary text-on-primary text-xs font-semibold"
              >
                Retry
              </button>
            </div>
          ) : (
            <>
              {actionError && (
                <div className="p-3 rounded-lg bg-error-container text-on-error-container text-xs font-medium flex justify-between items-center gap-2">
                  <span>{actionError}</span>
                  <button type="button" onClick={() => setActionError(null)}>
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              {feedback && (
                <div className="p-3 rounded-lg bg-secondary-container text-on-secondary-container text-xs font-medium flex justify-between items-center gap-2">
                  <span>{feedback}</span>
                  <button type="button" onClick={() => setFeedback(null)}>
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Client & Garment Info */}
              <div className="bg-surface-container-lowest p-4 rounded-xl border border-outline-variant grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-on-surface-variant">Client</p>
                  <p className="text-sm font-semibold text-on-surface">{order.customer.name}</p>
                  <p className="text-xs text-on-surface-variant mt-0.5">{order.customer.phone}</p>
                  <p className="text-xs text-on-surface-variant mt-1">
                    Assigned:{' '}
                    <span className="font-medium text-on-surface">
                      {order.assignee?.name || 'Unassigned'}
                    </span>
                  </p>
                </div>
                <div>
                  <p className="text-xs text-on-surface-variant">Garment Category</p>
                  <p className="text-sm font-semibold text-on-surface">{order.garmentCategory}</p>
                  <p className="text-xs text-primary font-semibold mt-0.5">
                    Measurement Version {order.measurementVersionLabel}
                  </p>
                  <p className="text-xs text-on-surface-variant mt-1 tabular-nums">
                    Due: {order.promisedDate}
                    {order.originalPromisedDate !== order.promisedDate && (
                      <span> (Orig: {order.originalPromisedDate})</span>
                    )}
                  </p>
                </div>
              </div>

              {/* Measurement Snapshot Used */}
              {measSnapshot && (
                <div className="bg-surface-container-low p-3.5 rounded-xl border border-outline-variant">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-on-surface">
                      Referenced Measurement Snapshot ({measSnapshot.versionLabel})
                    </span>
                    <span className="text-xs text-on-surface-variant">
                      {measSnapshot.date || ''}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                    <div>
                      <span className="text-on-surface-variant">Chest/Bust: </span>
                      <span className="font-semibold text-on-surface">
                        {measSnapshot.chestBust} {measSnapshot.unit}
                      </span>
                    </div>
                    <div>
                      <span className="text-on-surface-variant">Waist: </span>
                      <span className="font-semibold text-on-surface">
                        {measSnapshot.waist} {measSnapshot.unit}
                      </span>
                    </div>
                    <div>
                      <span className="text-on-surface-variant">Length: </span>
                      <span className="font-semibold text-on-surface">
                        {measSnapshot.length} {measSnapshot.unit}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Lifecycle Stepper */}
              <div>
                <h4 className="text-sm font-semibold text-on-surface mb-2">Production Lifecycle</h4>
                <div className="bg-surface-container-lowest p-4 rounded-xl border border-outline-variant overflow-x-auto">
                  <div className="flex items-center justify-between min-w-[440px]">
                    {['Measured', 'Cutting', 'Stitching', 'Quality Check', 'Ready'].map((step, i) => {
                      const flowIdx = ORDER_STAGE_FLOW.indexOf(step as OrderStage);
                      const active = currentIdx >= flowIdx;
                      const isCurrent = order.stage === step;
                      return (
                        <React.Fragment key={step}>
                          <div className="flex flex-col items-center">
                            <div
                              className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold ${
                                isCurrent
                                  ? 'bg-secondary-container text-on-secondary-container ring-2 ring-primary'
                                  : active
                                  ? 'bg-primary text-on-primary'
                                  : 'bg-surface-variant text-on-surface-variant'
                              }`}
                            >
                              {active && !isCurrent ? <Check className="w-3.5 h-3.5" /> : i + 1}
                            </div>
                            <span className="text-[11px] font-medium text-on-surface mt-1 whitespace-nowrap">
                              {step === 'Quality Check' ? 'Quality' : step}
                            </span>
                          </div>
                          {i < 4 && (
                            <div
                              className={`flex-1 h-0.5 mx-1.5 ${
                                currentIdx > flowIdx ? 'bg-primary' : 'bg-outline-variant'
                              }`}
                            />
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Financial Summary */}
              <div className="bg-surface-container-lowest p-4 rounded-xl border border-outline-variant flex items-center justify-between">
                <div className="space-y-0.5 text-xs tabular-nums">
                  <div className="text-on-surface-variant">
                    Agreed Price:{' '}
                    <span className="font-semibold text-on-surface">
                      {formatCurrency(order.agreedPrice)}
                    </span>
                  </div>
                  <div className="text-on-surface-variant">
                    Order Date: <span className="font-medium text-on-surface">{order.orderDate}</span>
                  </div>
                </div>
                <div className="text-right tabular-nums">
                  <div className="text-xs text-on-surface-variant">Status</div>
                  <div
                    className={`text-sm font-bold ${
                      order.stage === 'Cancelled' ? 'text-error' : 'text-on-surface'
                    }`}
                  >
                    {order.stage === 'Cancelled'
                      ? 'Cancelled'
                      : `Total ${formatCurrency(order.agreedPrice)}`}
                  </div>
                </div>
              </div>

              {order.cancellationReason && (
                <div className="p-3.5 rounded-xl bg-error-container/50 border border-error/30 text-xs text-on-error-container">
                  <span className="font-semibold">Cancellation Reason:</span>{' '}
                  {order.cancellationReason}
                </div>
              )}

              {/* Design References & Swatches */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-sm font-semibold text-on-surface">
                    Design References & Swatches
                  </h4>
                </div>
                {designReferences.length > 0 && (
                  <div className="grid grid-cols-2 gap-3 mb-3">
                    {designReferences.map((ref) => (
                      <div
                        key={ref.id}
                        className="rounded-xl overflow-hidden border border-outline-variant h-32 bg-surface-container relative"
                      >
                        <DesignImage src={ref.referenceUrl} alt={ref.title} />
                        <div className="absolute bottom-0 inset-x-0 bg-black/65 px-2.5 py-1 text-[11px] text-white truncate">
                          {ref.type}: {ref.title}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {canEditOrders && !isTerminal && (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newRefTitle}
                      onChange={(e) => setNewRefTitle(e.target.value)}
                      placeholder="Add swatch or sketch label..."
                      className="flex-1 px-3 py-1.5 bg-surface border border-outline-variant rounded-lg text-xs text-on-surface"
                    />
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => void handleAttachReference()}
                      className="px-3 py-1.5 bg-surface-container hover:bg-surface-variant border border-outline-variant rounded-lg text-xs font-medium text-on-surface whitespace-nowrap disabled:opacity-60"
                    >
                      + Attach Sketch
                    </button>
                  </div>
                )}
              </div>

              {/* Atelier Notes & Design Revisions */}
              <div>
                <h4 className="text-sm font-semibold text-on-surface mb-2">
                  Atelier Notes & Approved Revisions
                </h4>
                <div className="bg-surface-container-lowest p-4 rounded-xl border border-outline-variant text-xs text-on-surface space-y-2">
                  {order.designNotes.length === 0 && designRevisions.length === 0 ? (
                    <p className="text-on-surface-variant">No design notes recorded yet.</p>
                  ) : (
                    order.designNotes.map((n, idx) => <p key={idx}>• {n}</p>)
                  )}
                  {designRevisions.length > 0 && (
                    <div className="pt-2 border-t border-outline-variant/50 space-y-1.5">
                      <div className="font-semibold text-on-surface-variant">Revision History</div>
                      {designRevisions.map((rev) => (
                        <div key={rev.id} className="text-xs text-on-surface-variant">
                          <span className="font-semibold text-on-surface">{rev.revisionLabel}</span> (
                          {rev.updatedBy}, {formatIsoTimestamp(rev.updatedAt)}): {rev.instructions}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                {canEditOrders && !isTerminal && (
                  <div className="flex gap-2 mt-2">
                    <input
                      type="text"
                      value={newInstruction}
                      onChange={(e) => setNewInstruction(e.target.value)}
                      placeholder="Add approved instruction revision..."
                      className="flex-1 px-3 py-1.5 bg-surface border border-outline-variant rounded-lg text-xs text-on-surface"
                    />
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => void handleAddRevision()}
                      className="px-3 py-1.5 bg-primary text-on-primary rounded-lg text-xs font-semibold whitespace-nowrap disabled:opacity-60"
                    >
                      Save Revision
                    </button>
                  </div>
                )}
              </div>

              {/* Status History */}
              <div>
                <h4 className="text-sm font-semibold text-on-surface mb-2">Status Audit Trail</h4>
                <div className="space-y-1.5 text-xs">
                  {statusHistory.map((h) => (
                    <div
                      key={h.id}
                      className="flex items-center justify-between py-1.5 px-3 rounded-lg bg-surface-container-low"
                    >
                      <span>
                        <span className="font-semibold text-on-surface">{h.toStatus}</span>
                        <span className="text-on-surface-variant"> by {h.actor}</span>
                        {h.note && <span className="text-on-surface-variant"> — {h.note}</span>}
                      </span>
                      <span className="text-on-surface-variant tabular-nums shrink-0 ml-2">
                        {formatIsoTimestamp(h.timestamp)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {showCancelBox && (
                <div className="p-3.5 rounded-xl bg-error-container/50 border border-error/30 space-y-2">
                  <label className="block text-xs font-semibold text-on-error-container">
                    Cancellation Reason (Required — existing history remains auditable)
                  </label>
                  <input
                    type="text"
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="State reason for cancellation..."
                    className="w-full px-3 py-1.5 bg-surface border border-outline-variant rounded-lg text-xs text-on-surface"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowCancelBox(false)}
                      className="px-3 py-1 text-xs rounded border border-outline-variant bg-surface"
                    >
                      Keep Order
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => void handleCancelOrder()}
                      className="px-3 py-1 text-xs rounded bg-error text-on-error font-semibold disabled:opacity-60"
                    >
                      Confirm Cancel
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        {order && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-4 border-t border-outline-variant bg-surface-container-low">
            <div className="flex items-center gap-2">
              {canEditOrders && !isTerminal && (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => setShowCancelBox((v) => !v)}
                  className="px-3 py-2 border border-error/40 text-error rounded-lg text-xs font-semibold hover:bg-error-container/40 disabled:opacity-60"
                >
                  Cancel Order
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setReceiptModalOrderId(order.id)}
                className="px-3.5 py-2 bg-surface-container text-on-surface rounded-lg text-xs font-semibold hover:bg-surface-variant flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Receipt
              </button>
              {canEditOrders && nextStage && (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => void handleStageUpdate(nextStage)}
                  className="px-4 py-2 bg-primary text-on-primary rounded-lg text-xs font-semibold hover:opacity-90 disabled:opacity-60"
                >
                  Advance to {nextStage}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const PrintableReceiptModal: React.FC = () => {
  const {
    receiptModalPaymentId,
    setReceiptModalPaymentId,
    receiptModalOrderId,
    setReceiptModalOrderId,
    payments,
    orders,
    customers,
    settings,
    formatCurrency,
    getOrderBalanceDue,
  } = useAtelier();
  const { tenant } = useAuth();

  const payment = receiptModalPaymentId
    ? payments.find((p) => p.id === receiptModalPaymentId)
    : null;
  const localOrder = receiptModalOrderId
    ? orders.find((o) => o.id === receiptModalOrderId)
    : payment
    ? orders.find((o) => o.id === payment.orderId)
    : null;

  const [apiOrder, setApiOrder] = useState<OrderDto | null>(null);
  const [loadingApiOrder, setLoadingApiOrder] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  useEffect(() => {
    if (!receiptModalOrderId || localOrder) {
      setApiOrder(null);
      setApiError(null);
      setLoadingApiOrder(false);
      return;
    }
    let active = true;
    setLoadingApiOrder(true);
    setApiError(null);
    ordersApi
      .get(receiptModalOrderId)
      .then((res) => {
        if (active) setApiOrder(res);
      })
      .catch((err) => {
        if (active) setApiError(formatApiError(err, 'Unable to load order invoice.'));
      })
      .finally(() => {
        if (active) setLoadingApiOrder(false);
      });
    return () => {
      active = false;
    };
  }, [receiptModalOrderId, localOrder]);

  if (!receiptModalPaymentId && !receiptModalOrderId) return null;
  if (!payment && !localOrder && !loadingApiOrder && !apiOrder && !apiError) return null;

  const close = () => {
    setReceiptModalPaymentId(null);
    setReceiptModalOrderId(null);
    setApiOrder(null);
    setApiError(null);
  };

  const shopName = tenant?.shopName || settings.shopName;
  const shopAddress = tenant?.address || settings.address;
  const shopPhone = tenant?.phone || settings.phone;

  if (loadingApiOrder) {
    return (
      <Modal
        open={true}
        onClose={close}
        title="Atelier Invoice"
        subtitle="Loading order details..."
        maxWidth="max-w-lg"
      >
        <div className="py-10 text-center text-sm text-on-surface-variant">
          Loading invoice...
        </div>
      </Modal>
    );
  }

  if (apiError && !localOrder && !payment) {
    return (
      <Modal
        open={true}
        onClose={close}
        title="Atelier Invoice"
        subtitle="Could not load order"
        maxWidth="max-w-lg"
      >
        <div className="space-y-4">
          <div className="p-3 rounded-lg bg-error-container text-on-error-container text-xs font-medium">
            {apiError}
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={close}
              className="px-4 py-2 border border-outline-variant rounded-lg text-xs font-medium text-on-surface hover:bg-surface-variant"
            >
              Close
            </button>
          </div>
        </div>
      </Modal>
    );
  }

  const order = localOrder;
  const customer = order ? customers.find((c) => c.id === order.customerId) : null;
  const orderPayments = order
    ? payments.filter((p) => p.orderId === order.id && p.status === 'Valid')
    : [];
  const displayOrderNumber = payment
    ? payment.paymentNumber
    : apiOrder?.orderNumber || order?.orderNumber;
  const displayDate = payment
    ? payment.date
    : apiOrder?.orderDate || order?.orderDate;
  const displayCustomerName =
    apiOrder?.customer.name || customer?.name || payment?.customerName;
  const displayCustomerPhone = apiOrder?.customer.phone || customer?.phone;
  const displayGarment =
    apiOrder?.garmentCategory || order?.garmentCategory || 'Bespoke Commission';
  const displayPromisedDate =
    apiOrder?.promisedDate || order?.promisedDate || '—';
  const agreedPrice = apiOrder
    ? apiOrder.agreedPrice
    : order?.agreedPrice || payment?.amount || 0;
  const balance = apiOrder
    ? apiOrder.stage === 'Cancelled'
      ? 0
      : apiOrder.agreedPrice
    : order
    ? getOrderBalanceDue(order.id)
    : 0;

  return (
    <Modal
      open={true}
      onClose={close}
      title={payment ? `Payment Receipt ${payment.paymentNumber}` : `Atelier Invoice ${displayOrderNumber}`}
      subtitle="Customer-facing receipt (internal tailoring notes excluded)"
      maxWidth="max-w-lg"
    >
      <div className="space-y-5 text-sm text-on-surface">
        <div className="flex justify-between items-start pb-4 border-b border-outline-variant">
          <div>
            <h4 className="text-base font-bold text-on-surface">{shopName}</h4>
            <p className="text-xs text-on-surface-variant">{shopAddress}</p>
            <p className="text-xs text-on-surface-variant">{shopPhone}</p>
          </div>
          <div className="text-right font-mono text-xs">
            <div className="font-semibold text-primary">{displayOrderNumber}</div>
            <div className="text-on-surface-variant">{displayDate}</div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 text-xs">
          <div>
            <div className="text-on-surface-variant">Billed To</div>
            <div className="font-semibold text-on-surface mt-0.5">{displayCustomerName}</div>
            <div className="text-on-surface-variant">{displayCustomerPhone}</div>
          </div>
          <div className="text-right">
            <div className="text-on-surface-variant">Garment & Promised Date</div>
            <div className="font-semibold text-on-surface mt-0.5">{displayGarment}</div>
            <div className="text-on-surface-variant tabular-nums">Due: {displayPromisedDate}</div>
          </div>
        </div>

        <div className="bg-surface-container-low rounded-xl p-4 border border-outline-variant space-y-2 text-xs tabular-nums">
          <div className="flex justify-between">
            <span className="text-on-surface-variant">Agreed Order Total</span>
            <span className="font-semibold">{formatCurrency(agreedPrice)}</span>
          </div>
          {orderPayments.map((p) => (
            <div key={p.id} className="flex justify-between text-on-surface-variant">
              <span>
                {p.paymentNumber} ({p.method} · {p.date})
              </span>
              <span className="text-on-tertiary-container font-medium">
                -{formatCurrency(p.amount)}
              </span>
            </div>
          ))}
          <div className="flex justify-between pt-2 border-t border-outline-variant font-semibold text-sm">
            <span>Remaining Balance</span>
            <span className={balance > 0 ? 'text-error' : 'text-on-tertiary-container'}>
              {formatCurrency(balance)}
            </span>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 no-print">
          <button
            type="button"
            onClick={close}
            className="px-4 py-2 border border-outline-variant rounded-lg text-xs font-medium text-on-surface hover:bg-surface-variant"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 bg-primary text-on-primary rounded-lg text-xs font-semibold flex items-center gap-1.5 hover:opacity-95"
          >
            <Printer className="w-3.5 h-3.5" />
            Print Receipt
          </button>
        </div>
      </div>
    </Modal>
  );
};
