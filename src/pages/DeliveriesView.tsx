import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  Eye,
  Plus,
  Printer,
  Search,
  Truck,
} from 'lucide-react';
import { TODAY_ISO } from '../data/seedData';
import { useAtelier } from '../context/AtelierContext';
import { Order } from '../types/atelier';
import { Modal, StageLabel } from '../components/ui/Common';

type DeliveryTab = 'due_today' | 'upcoming' | 'overdue' | 'ready' | 'delivered';

export const DeliveriesView: React.FC = () => {
  const {
    orders,
    customers,
    staff,
    getOrderBalanceDue,
    formatCurrency,
    transitionOrderStage,
    markOrderDelivered,
    reviseOrderPromisedDate,
    setSelectedOrderIdForDrawer,
    setReceiptModalOrderId,
    setNewOrderModalOpen,
    setRecordPaymentModalOrderId,
    setRecordPaymentModalOpen,
    canPerform,
    t,
  } = useAtelier();

  const canManageDeliveries = canPerform('manage_deliveries');

  const [tab, setTab] = useState<DeliveryTab>('due_today');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'date' | 'customer'>('date');
  const [page, setPage] = useState(1);
  const pageSize = 6;

  // Handover / Mark Delivered modal
  const [deliverOrder, setDeliverOrder] = useState<Order | null>(null);
  const [handoverNotes, setHandoverNotes] = useState('');
  const [deliverError, setDeliverError] = useState('');

  // Revise Promised Date modal (PRD §11.7)
  const [reviseOrder, setReviseOrder] = useState<Order | null>(null);
  const [revisedDate, setRevisedDate] = useState('');
  const [reviseReason, setReviseReason] = useState('');
  const [reviseError, setReviseError] = useState('');

  const buckets = useMemo(() => {
    const active = orders.filter((o) => o.stage !== 'Cancelled');
    return {
      due_today: active.filter((o) => o.stage !== 'Delivered' && o.promisedDate === TODAY_ISO),
      upcoming: active.filter((o) => o.stage !== 'Delivered' && o.promisedDate > TODAY_ISO),
      overdue: active.filter((o) => o.stage !== 'Delivered' && o.promisedDate < TODAY_ISO),
      ready: active.filter((o) => o.stage === 'Ready'),
      delivered: active.filter((o) => o.stage === 'Delivered'),
    };
  }, [orders]);

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = buckets[tab].filter((o) => {
      if (!q) return true;
      const cust = customers.find((c) => c.id === o.customerId);
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.garmentCategory.toLowerCase().includes(q) ||
        (cust && (cust.name.toLowerCase().includes(q) || cust.phone.toLowerCase().includes(q)))
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'customer') {
        const na = customers.find((c) => c.id === a.customerId)?.name || '';
        const nb = customers.find((c) => c.id === b.customerId)?.name || '';
        return na.localeCompare(nb);
      }
      return a.promisedDate.localeCompare(b.promisedDate);
    });
  }, [buckets, tab, search, sortBy, customers]);

  const totalPages = Math.max(1, Math.ceil(filteredList.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedOrders = filteredList.slice((safePage - 1) * pageSize, safePage * pageSize);

  const openDeliverModal = (order: Order) => {
    setDeliverOrder(order);
    setHandoverNotes(order.handoverNotes || '');
    setDeliverError('');
  };

  const handleConfirmDelivered = (e: React.FormEvent) => {
    e.preventDefault();
    if (!deliverOrder) return;
    const res = markOrderDelivered(deliverOrder.id, handoverNotes);
    if (!res.ok) {
      setDeliverError(res.error || 'Could not mark order delivered.');
      return;
    }
    setDeliverOrder(null);
  };

  const openReviseModal = (order: Order) => {
    setReviseOrder(order);
    setRevisedDate(order.promisedDate);
    setReviseReason('');
    setReviseError('');
  };

  const handleReviseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviseOrder) return;
    const res = reviseOrderPromisedDate(reviseOrder.id, revisedDate, reviseReason);
    if (!res.ok) {
      setReviseError(res.error || 'Could not revise delivery date.');
      return;
    }
    setReviseOrder(null);
  };

  const tabMeta: { id: DeliveryTab; label: string; count: number }[] = [
    { id: 'due_today', label: 'Due Today', count: buckets.due_today.length },
    { id: 'upcoming', label: 'Upcoming Deliveries', count: buckets.upcoming.length },
    { id: 'overdue', label: 'Overdue', count: buckets.overdue.length },
    { id: 'ready', label: 'Ready for Handover', count: buckets.ready.length },
    { id: 'delivered', label: 'Delivered', count: buckets.delivered.length },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-on-surface">{t.headers.deliveries.title}</h1>
          <p className="text-sm text-on-surface-variant">{t.headers.deliveries.subtitle}</p>
        </div>
        {canPerform('edit_orders') && (
          <button
            type="button"
            onClick={() => setNewOrderModalOpen(true)}
            className="flex items-center gap-1.5 bg-primary text-on-primary px-4 py-2.5 rounded-xl text-sm font-semibold hover:opacity-95 whitespace-nowrap self-start"
          >
            <Plus className="w-4 h-4" />
            <span>New Dispatch</span>
          </button>
        )}
      </div>

      {/* 4 Metrics Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface-container-lowest p-4 rounded-xl border border-outline-variant flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-xs font-medium text-on-surface-variant">Due Today</span>
            <span className="p-1.5 bg-secondary-container text-on-secondary-container rounded-lg">
              <CalendarClock className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-3">
            <h2 className="text-2xl font-semibold text-on-surface tabular-nums">
              {buckets.due_today.length} Orders
            </h2>
            <p className="text-xs text-on-surface-variant mt-1">
              Scheduled for today&apos;s atelier handover
            </p>
          </div>
        </div>

        <div className="bg-surface-container-lowest p-4 rounded-xl border border-outline-variant flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-xs font-medium text-on-surface-variant">Ready for Handover</span>
            <span className="p-1.5 bg-tertiary-fixed text-on-tertiary-fixed rounded-lg">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-3">
            <h2 className="text-2xl font-semibold text-on-surface tabular-nums">
              {buckets.ready.length} Orders
            </h2>
            <p className="text-xs text-on-surface-variant mt-1">
              Pressed &amp; staged on client pickup rack
            </p>
          </div>
        </div>

        <div className="bg-surface-container-lowest p-4 rounded-xl border border-outline-variant flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-xs font-medium text-on-surface-variant">Overdue</span>
            <span className="p-1.5 bg-error-container text-on-error-container rounded-lg">
              <AlertTriangle className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-3">
            <h2 className="text-2xl font-semibold text-on-surface tabular-nums">
              {buckets.overdue.length} Orders
            </h2>
            <p
              className={`text-xs mt-1 ${
                buckets.overdue.length > 0 ? 'text-error font-medium' : 'text-on-surface-variant'
              }`}
            >
              {buckets.overdue.length > 0
                ? 'Requires immediate follow-up'
                : 'No overdue commitments'}
            </p>
          </div>
        </div>

        <div className="bg-surface-container-lowest p-4 rounded-xl border border-outline-variant flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-xs font-medium text-on-surface-variant">Delivered</span>
            <span className="p-1.5 bg-surface-container-high text-on-surface rounded-lg">
              <CheckCheck className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-3">
            <h2 className="text-2xl font-semibold text-on-surface tabular-nums">
              {buckets.delivered.length} Orders
            </h2>
            <p className="text-xs text-on-surface-variant mt-1">
              Completed &amp; confirmed handovers
            </p>
          </div>
        </div>
      </div>

      {/* Tabs & Controls */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3 border-b border-outline-variant pb-3">
        <div className="flex items-center gap-2 overflow-x-auto w-full lg:w-auto pb-1 lg:pb-0">
          {tabMeta.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setPage(1);
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                tab === item.id
                  ? 'bg-primary text-on-primary'
                  : 'text-on-surface-variant hover:bg-surface-variant hover:text-on-surface'
              }`}
            >
              {item.label} ({item.count})
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 w-full lg:w-auto">
          <div className="relative flex-1 lg:w-56">
            <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search order or client..."
              className="w-full pl-9 pr-3 py-1.5 bg-surface-container-lowest border border-outline-variant rounded-lg text-sm text-on-surface focus:outline-none focus:border-primary"
            />
          </div>
          <button
            type="button"
            onClick={() => setSortBy((s) => (s === 'date' ? 'customer' : 'date'))}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-surface-container-low border border-outline-variant rounded-lg text-xs font-semibold text-on-surface hover:bg-surface-variant whitespace-nowrap"
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
            <span>Sort: {sortBy === 'date' ? 'Date' : 'Client'}</span>
          </button>
        </div>
      </div>

      {/* Deliveries Table */}
      <div className="bg-surface-container-lowest rounded-xl border border-outline-variant overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant text-xs font-semibold text-on-surface-variant">
                <th className="p-4">Order ID</th>
                <th className="p-4">Customer Name &amp; Phone</th>
                <th className="p-4">Garment</th>
                <th className="p-4">Promised Date</th>
                <th className="p-4">Assigned Worker</th>
                <th className="p-4">Status</th>
                <th className="p-4">Handover Notes</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/60 text-sm text-on-surface">
              {pagedOrders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-on-surface-variant">
                    No deliveries found in this queue.
                  </td>
                </tr>
              ) : (
                pagedOrders.map((order) => {
                  const cust = customers.find((c) => c.id === order.customerId);
                  const worker = staff.find((s) => s.id === order.assignedWorkerId);
                  const isOverdue =
                    order.promisedDate < TODAY_ISO && order.stage !== 'Delivered';
                  const isToday = order.promisedDate === TODAY_ISO;
                  const balanceDue = getOrderBalanceDue(order.id);
                  const wasRevised = order.originalPromisedDate !== order.promisedDate;

                  return (
                    <tr key={order.id} className="hover:bg-surface-container-low/60 transition-colors">
                      <td className="p-4 font-mono font-semibold text-primary">
                        <div>{order.orderNumber}</div>
                        {balanceDue > 0 && (
                          <div className="text-[11px] text-error font-sans tabular-nums">
                            Due: {formatCurrency(balanceDue)}
                          </div>
                        )}
                      </td>
                      <td className="p-4">
                        <div className="font-semibold text-on-surface">{cust?.name}</div>
                        <div className="text-xs text-on-surface-variant tabular-nums">
                          {cust?.phone}
                        </div>
                      </td>
                      <td className="p-4 text-on-surface">{order.garmentCategory}</td>
                      <td className="p-4 tabular-nums">
                        <div
                          className={`font-medium ${
                            isOverdue ? 'text-error' : 'text-on-surface'
                          }`}
                        >
                          {isToday
                            ? `Today, ${order.promisedTimeLabel || '4:00 PM'}`
                            : order.promisedDate}
                        </div>
                        {wasRevised && (
                          <div className="text-[11px] text-on-surface-variant">
                            Orig: {order.originalPromisedDate}
                          </div>
                        )}
                      </td>
                      <td className="p-4 text-on-surface-variant">{worker?.name || 'Atelier'}</td>
                      <td className="p-4">
                        <StageLabel stage={isOverdue ? 'Delayed' : order.stage} />
                      </td>
                      <td className="p-4 text-xs text-on-surface-variant max-w-[220px]">
                        {order.handoverNotes || 'Standard atelier garment bag'}
                      </td>
                      <td className="p-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          {canManageDeliveries &&
                            order.stage !== 'Ready' &&
                            order.stage !== 'Delivered' && (
                              <button
                                type="button"
                                onClick={() =>
                                  transitionOrderStage(order.id, 'Ready', 'Marked Ready in Delivery Queue')
                                }
                                className="p-1.5 text-on-surface-variant hover:text-primary hover:bg-surface-variant rounded-lg"
                                title="Mark Ready for Handover"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                              </button>
                            )}

                          {canManageDeliveries && order.stage !== 'Delivered' && (
                            <button
                              type="button"
                              onClick={() => openDeliverModal(order)}
                              className="p-1.5 text-on-surface-variant hover:text-primary hover:bg-surface-variant rounded-lg"
                              title="Mark Delivered & Capture Notes"
                            >
                              <Truck className="w-4 h-4" />
                            </button>
                          )}

                          {canManageDeliveries && order.stage !== 'Delivered' && (
                            <button
                              type="button"
                              onClick={() => openReviseModal(order)}
                              className="p-1.5 text-on-surface-variant hover:text-primary hover:bg-surface-variant rounded-lg"
                              title="Revise Promised Date"
                            >
                              <CalendarClock className="w-4 h-4" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setReceiptModalOrderId(order.id)}
                            className="p-1.5 text-on-surface-variant hover:text-primary hover:bg-surface-variant rounded-lg"
                            title="Print Receipt"
                          >
                            <Printer className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => setSelectedOrderIdForDrawer(order.id)}
                            className="p-1.5 text-on-surface-variant hover:text-primary hover:bg-surface-variant rounded-lg"
                            title="View Details"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-outline-variant bg-surface-container-low/50 text-xs text-on-surface-variant">
          <span className="tabular-nums">
            Showing {filteredList.length === 0 ? 0 : (safePage - 1) * pageSize + 1}-
            {Math.min(safePage * pageSize, filteredList.length)} of {filteredList.length} orders
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1 border border-outline-variant rounded bg-surface-container-lowest hover:bg-surface-variant disabled:opacity-50"
            >
              Previous
            </button>
            {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pNum) => (
              <button
                key={pNum}
                type="button"
                onClick={() => setPage(pNum)}
                className={`px-3 py-1 rounded ${
                  pNum === safePage
                    ? 'bg-primary text-on-primary font-semibold'
                    : 'border border-outline-variant bg-surface-container-lowest hover:bg-surface-variant'
                }`}
              >
                {pNum}
              </button>
            ))}
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1 border border-outline-variant rounded bg-surface-container-lowest hover:bg-surface-variant disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Confirm Delivery Handover Modal (FR-DEL-02 / FR-DEL-05) */}
      <Modal
        open={Boolean(deliverOrder)}
        onClose={() => setDeliverOrder(null)}
        title={`Confirm Delivery Handover · ${deliverOrder?.orderNumber || ''}`}
        subtitle="Delivered status records actor, timestamp, and handover confirmation notes."
      >
        {deliverOrder && (
          <form onSubmit={handleConfirmDelivered} className="space-y-4">
            {deliverError && (
              <div className="p-3 rounded-lg bg-error-container text-on-error-container text-xs font-medium">
                {deliverError}
              </div>
            )}

            {getOrderBalanceDue(deliverOrder.id) > 0 && (
              <div className="p-3 rounded-lg bg-error-container/70 border border-error/30 text-on-error-container text-xs flex items-center justify-between gap-2">
                <span>
                  Remaining balance: {formatCurrency(getOrderBalanceDue(deliverOrder.id))}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const oid = deliverOrder.id;
                    setDeliverOrder(null);
                    setRecordPaymentModalOrderId(oid);
                    setRecordPaymentModalOpen(true);
                  }}
                  className="px-2.5 py-1 bg-error text-on-error rounded font-semibold whitespace-nowrap"
                >
                  Collect Balance
                </button>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                Handover Notes (Recipient, Fit Sign-off, Packaging)
              </label>
              <textarea
                rows={3}
                value={handoverNotes}
                onChange={(e) => setHandoverNotes(e.target.value)}
                placeholder="e.g., Client completed final fitting sign-off; garment pressed with cedar hanger."
                className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-sm text-on-surface"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeliverOrder(null)}
                className="px-4 py-2 rounded-lg border border-outline-variant text-sm font-medium text-on-surface"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-primary text-on-primary text-sm font-semibold"
              >
                Mark Delivered
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Revise Promised Date Modal (PRD §11.7) */}
      <Modal
        open={Boolean(reviseOrder)}
        onClose={() => setReviseOrder(null)}
        title={`Revise Delivery Commitment · ${reviseOrder?.orderNumber || ''}`}
        subtitle={`Original promised date (${reviseOrder?.originalPromisedDate || ''}) remains preserved in history.`}
      >
        <form onSubmit={handleReviseSubmit} className="space-y-4">
          {reviseError && (
            <div className="p-3 rounded-lg bg-error-container text-on-error-container text-xs font-medium">
              {reviseError}
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-on-surface-variant mb-1">
              Revised Promised Date *
            </label>
            <input
              type="date"
              required
              value={revisedDate}
              onChange={(e) => setRevisedDate(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-sm text-on-surface"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-on-surface-variant mb-1">
              Reason for Revision *
            </label>
            <textarea
              required
              rows={2}
              value={reviseReason}
              onChange={(e) => setReviseReason(e.target.value)}
              placeholder="e.g., Client requested sleeve alteration fitting on Dec 19..."
              className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-sm text-on-surface"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setReviseOrder(null)}
              className="px-4 py-2 rounded-lg border border-outline-variant text-sm font-medium text-on-surface"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-primary text-on-primary text-sm font-semibold"
            >
              Save Commitment
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
