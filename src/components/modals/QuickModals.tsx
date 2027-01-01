import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, Plus, Printer, X } from 'lucide-react';
import { customersApi, emitCustomersChanged } from '../../api/customers';
import { ApiError } from '../../api/client';
import { SKETCH_THREE_PIECE, SWATCH_NAVY_WOOL, TODAY_ISO } from '../../data/seedData';
import { ORDER_STAGE_FLOW, useAtelier } from '../../context/AtelierContext';
import { OrderPriority, OrderStage, PaymentMethod } from '../../types/atelier';
import { DesignImage, Modal, StageLabel } from '../ui/Common';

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
    customers,
    staff,
    createOrder,
    settings,
  } = useAtelier();

  const activeCustomers = customers.filter((c) => !c.archived);
  const activeWorkers = staff.filter((s) => s.active);

  const [customerId, setCustomerId] = useState(activeCustomers[0]?.id || '');
  const [measurementVersionId, setMeasurementVersionId] = useState('');
  const [garmentCategory, setGarmentCategory] = useState('Bespoke Three-Piece Suit');
  const [promisedDate, setPromisedDate] = useState('2026-12-24');
  const [priority, setPriority] = useState<OrderPriority>('Normal');
  const [assignedWorkerId, setAssignedWorkerId] = useState(activeWorkers[0]?.id || '');
  const [agreedPrice, setAgreedPrice] = useState('1450');
  const [advanceAmount, setAdvanceAmount] = useState('500');
  const [advanceMethod, setAdvanceMethod] = useState<PaymentMethod>('Card');
  const [designNotesText, setDesignNotesText] = useState('');
  const [attachSwatch, setAttachSwatch] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [idempKey, setIdempKey] = useState(() => `ord-key-${Date.now()}`);

  const selectedCustomer = activeCustomers.find((c) => c.id === customerId);

  useEffect(() => {
    if (selectedCustomer && selectedCustomer.measurements.length > 0) {
      setMeasurementVersionId(selectedCustomer.measurements[0].id);
    } else {
      setMeasurementVersionId('baseline');
    }
  }, [customerId, newOrderModalOpen]);

  const handleClose = () => {
    setError(null);
    setIdempKey(`ord-key-${Date.now()}`);
    setNewOrderModalOpen(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = createOrder({
      customerId,
      measurementVersionId,
      garmentCategory,
      orderDate: TODAY_ISO,
      promisedDate,
      priority,
      assignedWorkerId,
      agreedPrice: Number(agreedPrice),
      advanceAmount: Number(advanceAmount) || 0,
      advanceMethod,
      designNotes: designNotesText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      referenceUrl: attachSwatch ? SWATCH_NAVY_WOOL : undefined,
      referenceTitle: attachSwatch ? 'Atelier Wool Swatch' : undefined,
      idempotencyKey: idempKey,
    });
    if (!res.ok) {
      setError(res.error || 'Failed to create order.');
      return;
    }
    handleClose();
  };

  return (
    <Modal
      open={newOrderModalOpen}
      onClose={handleClose}
      title="Create Stitching Order"
      subtitle="Link a customer measurement version, set promised date, and record optional advance."
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-lg bg-error-container text-on-error-container text-xs font-medium">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-on-surface-variant mb-1">
              Customer *
            </label>
            <select
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm text-on-surface focus:outline-none focus:border-primary"
            >
              {activeCustomers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.phone})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-on-surface-variant mb-1">
              Measurement Version (Frozen on Order)
            </label>
            <select
              value={measurementVersionId}
              onChange={(e) => setMeasurementVersionId(e.target.value)}
              className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm text-on-surface focus:outline-none focus:border-primary"
            >
              {selectedCustomer && selectedCustomer.measurements.length > 0 ? (
                selectedCustomer.measurements.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.versionLabel} — {m.garmentCategory} ({m.date})
                  </option>
                ))
              ) : (
                <option value="baseline">Baseline Profile (No version recorded yet)</option>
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
              onChange={(e) => setPriority(e.target.value as OrderPriority)}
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
              Promised Delivery Date * (Order Date: {TODAY_ISO})
            </label>
            <input
              type="date"
              required
              value={promisedDate}
              onChange={(e) => setPromisedDate(e.target.value)}
              className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm text-on-surface focus:outline-none focus:border-primary"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-on-surface-variant mb-1">
              Assigned Master / Tailor *
            </label>
            <select
              value={assignedWorkerId}
              onChange={(e) => setAssignedWorkerId(e.target.value)}
              className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm text-on-surface focus:outline-none focus:border-primary"
            >
              {activeWorkers.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.role})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-surface-container-low p-3.5 rounded-xl border border-outline-variant">
          <div>
            <label className="block text-xs font-medium text-on-surface-variant mb-1">
              Agreed Price ({settings.currency}) *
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
          <div>
            <label className="block text-xs font-medium text-on-surface-variant mb-1">
              Initial Advance
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={advanceAmount}
              onChange={(e) => setAdvanceAmount(e.target.value)}
              className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm tabular-nums text-on-surface focus:outline-none focus:border-primary"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-on-surface-variant mb-1">
              Advance Method
            </label>
            <select
              value={advanceMethod}
              onChange={(e) => setAdvanceMethod(e.target.value as PaymentMethod)}
              className="w-full px-3 py-2 bg-surface border border-outline-variant rounded-lg text-sm text-on-surface focus:outline-none focus:border-primary"
            >
              <option value="UPI">UPI</option>
              <option value="Card">Card</option>
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="Cash">Cash</option>
            </select>
          </div>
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
            className="px-4 py-2 border border-outline-variant rounded-lg text-sm font-medium text-on-surface hover:bg-surface-variant"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-4 py-2 bg-primary text-on-primary rounded-lg text-sm font-semibold hover:opacity-95"
          >
            Create Order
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
    orders,
    customers,
    staff,
    getOrderPaidAmount,
    getOrderBalanceDue,
    formatCurrency,
    transitionOrderStage,
    addDesignRevision,
    addDesignReference,
    cancelOrder,
    setReceiptModalOrderId,
    setRecordPaymentModalOrderId,
    setRecordPaymentModalOpen,
    canPerform,
  } = useAtelier();

  const [newInstruction, setNewInstruction] = useState('');
  const [newRefTitle, setNewRefTitle] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [showCancelBox, setShowCancelBox] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!selectedOrderIdForDrawer) return null;
  const order = orders.find((o) => o.id === selectedOrderIdForDrawer);
  if (!order) return null;

  const customer = customers.find((c) => c.id === order.customerId);
  const worker = staff.find((s) => s.id === order.assignedWorkerId);
  const paid = getOrderPaidAmount(order.id);
  const balance = getOrderBalanceDue(order.id);
  const measSnapshot = customer?.measurements.find((m) => m.id === order.measurementVersionId);

  const currentIdx = ORDER_STAGE_FLOW.indexOf(order.stage);
  const nextStage: OrderStage | null =
    currentIdx >= 0 && currentIdx < ORDER_STAGE_FLOW.length - 1
      ? ORDER_STAGE_FLOW[currentIdx + 1]
      : null;

  const handleStageUpdate = (stage: OrderStage) => {
    const res = transitionOrderStage(order.id, stage);
    if (!res.ok) setFeedback(res.error || 'Cannot update stage');
    else setFeedback(`Moved to ${stage}`);
  };

  return (
    <div className="fixed inset-0 bg-primary/40 backdrop-blur-[2px] z-50 flex justify-end no-print">
      <div className="w-full max-w-xl bg-surface h-full shadow-2xl flex flex-col border-l border-outline-variant">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-outline-variant bg-surface-container-low">
          <div>
            <div className="flex items-center gap-2">
              <StageLabel stage={order.stage} />
              <span className="text-xs text-on-surface-variant">{order.priority} Priority</span>
            </div>
            <h3 className="text-lg font-semibold text-on-surface mt-1 font-mono">
              Order {order.orderNumber} Details
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              setSelectedOrderIdForDrawer(null);
              setFeedback(null);
              setShowCancelBox(false);
            }}
            className="p-2 hover:bg-surface-variant rounded-lg text-on-surface-variant hover:text-on-surface"
            aria-label="Close drawer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 p-6 overflow-y-auto space-y-6">
          {feedback && (
            <div className="p-3 rounded-lg bg-secondary-container text-on-secondary-container text-xs font-medium flex justify-between items-center">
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
              <p className="text-sm font-semibold text-on-surface">{customer?.name}</p>
              <p className="text-xs text-on-surface-variant mt-0.5">{customer?.phone}</p>
              <p className="text-xs text-on-surface-variant mt-1">
                Assigned: <span className="font-medium text-on-surface">{worker?.name}</span>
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
                <span className="text-xs text-on-surface-variant">{measSnapshot.date}</span>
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
                Agreed Price: <span className="font-semibold text-on-surface">{formatCurrency(order.agreedPrice)}</span>
              </div>
              <div className="text-on-tertiary-container">
                Paid: <span className="font-semibold">{formatCurrency(paid)}</span>
              </div>
            </div>
            <div className="text-right tabular-nums">
              <div className="text-xs text-on-surface-variant">Balance Due</div>
              <div className={`text-base font-bold ${balance > 0 ? 'text-error' : 'text-on-tertiary-container'}`}>
                {formatCurrency(balance)}
              </div>
            </div>
          </div>

          {/* Design References & Swatches */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-sm font-semibold text-on-surface">Design References & Swatches</h4>
            </div>
            {order.designReferences.length > 0 && (
              <div className="grid grid-cols-2 gap-3 mb-3">
                {order.designReferences.map((ref) => (
                  <div
                    key={ref.id}
                    className="rounded-xl overflow-hidden border border-outline-variant h-32 bg-surface-container relative"
                  >
                    <DesignImage src={ref.imageUrl} alt={ref.title} />
                    <div className="absolute bottom-0 inset-x-0 bg-black/65 px-2.5 py-1 text-[11px] text-white truncate">
                      {ref.type}: {ref.title}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {canPerform('edit_orders') && (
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
                  onClick={() => {
                    if (!newRefTitle.trim()) return;
                    addDesignReference(order.id, newRefTitle, SKETCH_THREE_PIECE, 'Sketch');
                    setNewRefTitle('');
                    setFeedback('Design reference attached.');
                  }}
                  className="px-3 py-1.5 bg-surface-container hover:bg-surface-variant border border-outline-variant rounded-lg text-xs font-medium text-on-surface whitespace-nowrap"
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
              {order.designNotes.map((n, idx) => (
                <p key={idx}>• {n}</p>
              ))}
              {order.designRevisions.length > 0 && (
                <div className="pt-2 border-t border-outline-variant/50 space-y-1.5">
                  <div className="font-semibold text-on-surface-variant">Revision History</div>
                  {order.designRevisions.map((rev) => (
                    <div key={rev.id} className="text-xs text-on-surface-variant">
                      <span className="font-semibold text-on-surface">{rev.revisionLabel}</span> ({rev.updatedBy}, {rev.updatedAt}): {rev.instructions}
                    </div>
                  ))}
                </div>
              )}
            </div>
            {canPerform('edit_orders') && (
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
                  onClick={() => {
                    if (!newInstruction.trim()) return;
                    addDesignRevision(order.id, newInstruction);
                    setNewInstruction('');
                    setFeedback('Approved instruction revision recorded.');
                  }}
                  className="px-3 py-1.5 bg-primary text-on-primary rounded-lg text-xs font-semibold whitespace-nowrap"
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
              {order.statusHistory.map((h) => (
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
                    {h.timestamp}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {showCancelBox && (
            <div className="p-3.5 rounded-xl bg-error-container/50 border border-error/30 space-y-2">
              <label className="block text-xs font-semibold text-on-error-container">
                Cancellation Reason (Required — existing payments remain auditable)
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
                  onClick={() => {
                    const res = cancelOrder(order.id, cancelReason);
                    if (!res.ok) setFeedback(res.error || 'Reason required');
                    else {
                      setShowCancelBox(false);
                      setCancelReason('');
                      setFeedback('Order cancelled.');
                    }
                  }}
                  className="px-3 py-1 text-xs rounded bg-error text-on-error font-semibold"
                >
                  Confirm Cancel
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-4 border-t border-outline-variant bg-surface-container-low">
          <div className="flex items-center gap-2">
            {canPerform('edit_orders') && order.stage !== 'Cancelled' && order.stage !== 'Delivered' && (
              <button
                type="button"
                onClick={() => setShowCancelBox((v) => !v)}
                className="px-3 py-2 border border-error/40 text-error rounded-lg text-xs font-semibold hover:bg-error-container/40"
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
            {balance > 0 && canPerform('record_payment') && (
              <button
                type="button"
                onClick={() => {
                  setRecordPaymentModalOrderId(order.id);
                  setRecordPaymentModalOpen(true);
                }}
                className="px-3.5 py-2 bg-secondary-container text-on-secondary-container rounded-lg text-xs font-semibold hover:opacity-90 flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Record Payment
              </button>
            )}
            {nextStage && (
              <button
                type="button"
                onClick={() => handleStageUpdate(nextStage)}
                className="px-4 py-2 bg-primary text-on-primary rounded-lg text-xs font-semibold hover:opacity-90"
              >
                Advance to {nextStage}
              </button>
            )}
          </div>
        </div>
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
    getOrderPaidAmount,
    getOrderBalanceDue,
  } = useAtelier();

  const payment = receiptModalPaymentId
    ? payments.find((p) => p.id === receiptModalPaymentId)
    : null;
  const order = receiptModalOrderId
    ? orders.find((o) => o.id === receiptModalOrderId)
    : payment
    ? orders.find((o) => o.id === payment.orderId)
    : null;

  if (!payment && !order) return null;

  const customer = order ? customers.find((c) => c.id === order.customerId) : null;
  const orderPayments = order
    ? payments.filter((p) => p.orderId === order.id && p.status === 'Valid')
    : [];
  const totalPaid = order ? getOrderPaidAmount(order.id) : payment?.amount || 0;
  const balance = order ? getOrderBalanceDue(order.id) : 0;

  const close = () => {
    setReceiptModalPaymentId(null);
    setReceiptModalOrderId(null);
  };

  return (
    <Modal
      open={true}
      onClose={close}
      title={payment ? `Payment Receipt ${payment.paymentNumber}` : `Atelier Invoice ${order?.orderNumber}`}
      subtitle="Customer-facing receipt (internal tailoring notes excluded)"
      maxWidth="max-w-lg"
    >
      <div className="space-y-5 text-sm text-on-surface">
        <div className="flex justify-between items-start pb-4 border-b border-outline-variant">
          <div>
            <h4 className="text-base font-bold text-on-surface">{settings.shopName}</h4>
            <p className="text-xs text-on-surface-variant">{settings.address}</p>
            <p className="text-xs text-on-surface-variant">{settings.phone}</p>
          </div>
          <div className="text-right font-mono text-xs">
            <div className="font-semibold text-primary">
              {payment ? payment.paymentNumber : order?.orderNumber}
            </div>
            <div className="text-on-surface-variant">{payment ? payment.date : order?.orderDate}</div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 text-xs">
          <div>
            <div className="text-on-surface-variant">Billed To</div>
            <div className="font-semibold text-on-surface mt-0.5">
              {customer?.name || payment?.customerName}
            </div>
            <div className="text-on-surface-variant">{customer?.phone}</div>
          </div>
          <div className="text-right">
            <div className="text-on-surface-variant">Garment & Promised Date</div>
            <div className="font-semibold text-on-surface mt-0.5">
              {order?.garmentCategory || 'Bespoke Commission'}
            </div>
            <div className="text-on-surface-variant tabular-nums">
              Due: {order?.promisedDate || '—'}
            </div>
          </div>
        </div>

        <div className="bg-surface-container-low rounded-xl p-4 border border-outline-variant space-y-2 text-xs tabular-nums">
          <div className="flex justify-between">
            <span className="text-on-surface-variant">Agreed Order Total</span>
            <span className="font-semibold">{formatCurrency(order?.agreedPrice || payment?.amount || 0)}</span>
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
