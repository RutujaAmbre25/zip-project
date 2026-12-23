import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Eye,
  Info,
  Plus,
  Printer,
  Ruler,
  ShoppingBag,
  TrendingUp,
  UserPlus,
} from 'lucide-react';
import { TODAY_ISO } from '../data/seedData';
import { useAtelier } from '../context/AtelierContext';
import { Avatar, Modal, StageLabel } from '../components/ui/Common';

export const DashboardView: React.FC = () => {
  const {
    orders,
    customers,
    staff,
    payments,
    auditEvents,
    getOrderBalanceDue,
    formatCurrency,
    setActiveTab,
    setSelectedOrderIdForDrawer,
    setReceiptModalOrderId,
    setNewOrderModalOpen,
    setNewCustomerModalOpen,
    canPerform,
    t,
  } = useAtelier();

  const [activityModalOpen, setActivityModalOpen] = useState(false);

  const metrics = useMemo(() => {
    const active = orders.filter((o) => o.stage !== 'Delivered' && o.stage !== 'Cancelled');
    const dueToday = active.filter((o) => o.promisedDate === TODAY_ISO);
    const overdue = active.filter((o) => o.promisedDate < TODAY_ISO);
    const monthlyCollections = payments
      .filter((p) => p.status === 'Valid' && p.date.startsWith('2026-12'))
      .reduce((sum, p) => sum + p.amount, 0);

    return {
      activeCount: active.length,
      dueTodayCount: dueToday.length,
      overdueCount: overdue.length,
      monthlyCollections,
    };
  }, [orders, payments]);

  const urgentOrders = useMemo(() => {
    return orders
      .filter((o) => o.stage !== 'Delivered' && o.stage !== 'Cancelled')
      .sort((a, b) => a.promisedDate.localeCompare(b.promisedDate))
      .slice(0, 5);
  }, [orders]);

  const stageCounts = useMemo(() => {
    const active = orders.filter((o) => o.stage !== 'Delivered' && o.stage !== 'Cancelled');
    const total = Math.max(1, active.length);
    const measured = active.filter((o) => o.stage === 'Measured').length;
    const cutting = active.filter((o) => o.stage === 'Cutting').length;
    const stitching = active.filter(
      (o) => o.stage === 'Stitching' || o.stage === 'Fitting & Alteration'
    ).length;
    const qc = active.filter((o) => o.stage === 'Quality Check' || o.stage === 'Ready').length;
    return [
      { label: 'Measurements Taken', count: measured, pct: Math.round((measured / total) * 100), color: 'bg-primary' },
      { label: 'Cutting & Prep', count: cutting, pct: Math.round((cutting / total) * 100), color: 'bg-secondary' },
      { label: 'Stitching & Assembly', count: stitching, pct: Math.round((stitching / total) * 100), color: 'bg-primary-container' },
      { label: 'Final Quality & Ready', count: qc, pct: Math.round((qc / total) * 100), color: 'bg-tertiary-container' },
    ];
  }, [orders]);

  return (
    <div className="space-y-8">
      {/* 1. Welcome Header */}
      <section className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-surface-container-lowest p-6 rounded-xl border border-outline-variant">
        <div>
          <span className="text-xs font-semibold text-on-surface-variant">
            Executive Dashboard
          </span>
          <h1 className="text-2xl sm:text-3xl font-semibold text-on-surface mt-1 tracking-tight">
            {t.headers.dashboard.title}
          </h1>
          <p className="text-sm text-on-surface-variant mt-1">
            {t.headers.dashboard.subtitle}
          </p>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          {canPerform('edit_orders') && (
            <button
              type="button"
              onClick={() => setNewOrderModalOpen(true)}
              className="flex items-center gap-1.5 px-4 py-2.5 bg-primary text-on-primary rounded-xl text-sm font-medium hover:opacity-95 transition-opacity whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{t.common.newOrder}</span>
            </button>
          )}
          {canPerform('manage_customers') && (
            <button
              type="button"
              onClick={() => setNewCustomerModalOpen(true)}
              className="flex items-center gap-1.5 px-4 py-2.5 bg-surface-container-high text-on-surface rounded-xl text-sm font-medium hover:bg-surface-variant transition-colors whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4" />
              <span>{t.common.newCustomer}</span>
            </button>
          )}
        </div>
      </section>

      {/* 2. Key Metrics Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setActiveTab('orders')}
          className="text-left bg-surface-container-lowest p-5 rounded-xl border border-outline-variant hover:border-primary/40 transition-colors flex flex-col justify-between"
        >
          <div className="flex items-center justify-between w-full">
            <span className="text-sm text-on-surface-variant font-medium">Active Orders</span>
            <div className="p-2 bg-secondary-container text-on-secondary-container rounded-xl">
              <ShoppingBag className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <div className="text-3xl font-bold text-on-surface tabular-nums">
              {metrics.activeCount}
            </div>
            <div className="flex items-center gap-1 text-xs text-on-tertiary-container mt-1">
              <TrendingUp className="w-3.5 h-3.5" />
              <span>In active atelier pipeline</span>
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('deliveries')}
          className="text-left bg-surface-container-lowest p-5 rounded-xl border border-outline-variant hover:border-primary/40 transition-colors flex flex-col justify-between"
        >
          <div className="flex items-center justify-between w-full">
            <span className="text-sm text-on-surface-variant font-medium">Due Today</span>
            <div className="p-2 bg-tertiary-fixed text-on-tertiary-fixed rounded-xl">
              <CalendarClock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <div className="text-3xl font-bold text-on-surface tabular-nums">
              {metrics.dueTodayCount}
            </div>
            <div className="text-xs text-on-surface-variant mt-1">
              Scheduled for handover today
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('deliveries')}
          className="text-left bg-surface-container-lowest p-5 rounded-xl border border-outline-variant hover:border-error/40 transition-colors flex flex-col justify-between"
        >
          <div className="flex items-center justify-between w-full">
            <span className="text-sm text-on-surface-variant font-medium">Overdue</span>
            <div className="p-2 bg-error-container text-on-error-container rounded-xl">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <div className="text-3xl font-bold text-error tabular-nums">
              {metrics.overdueCount}
            </div>
            <div className="text-xs text-error mt-1">
              {metrics.overdueCount > 0 ? 'Requires immediate follow-up' : 'All deliveries on track'}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('payments')}
          className="text-left bg-surface-container-lowest p-5 rounded-xl border border-outline-variant hover:border-primary/40 transition-colors flex flex-col justify-between"
        >
          <div className="flex items-center justify-between w-full">
            <span className="text-sm text-on-surface-variant font-medium">Monthly Collections</span>
            <div className="p-2 bg-primary-fixed text-on-primary-fixed rounded-xl">
              <CreditCard className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <div className="text-3xl font-bold text-on-surface tabular-nums">
              {formatCurrency(metrics.monthlyCollections)}
            </div>
            <div className="flex items-center gap-1 text-xs text-on-tertiary-container mt-1">
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Reconciled December receipts</span>
            </div>
          </div>
        </button>
      </section>

      {/* 3. Urgent Deliveries & Due Today */}
      <section className="bg-surface-container-lowest rounded-xl border border-outline-variant overflow-hidden">
        <div className="p-5 flex items-center justify-between border-b border-outline-variant">
          <div>
            <h2 className="text-lg font-semibold text-on-surface">
              Urgent Deliveries & Due Today
            </h2>
            <p className="text-xs text-on-surface-variant">
              Orders requiring prompt delivery or final assembly.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            className="text-sm font-semibold text-primary hover:underline whitespace-nowrap"
          >
            View All Orders
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-container-low text-on-surface-variant text-xs border-b border-outline-variant">
                <th className="py-3 px-4 font-semibold">Order ID</th>
                <th className="py-3 px-4 font-semibold">Customer Name</th>
                <th className="py-3 px-4 font-semibold">Garment</th>
                <th className="py-3 px-4 font-semibold">Promised Date</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold">Assigned Worker</th>
                <th className="py-3 px-4 font-semibold text-right">Balance Due</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/40 text-sm text-on-surface">
              {urgentOrders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-on-surface-variant">
                    No active urgent orders found. Create a new order to get started.
                  </td>
                </tr>
              ) : (
                urgentOrders.map((order) => {
                  const cust = customers.find((c) => c.id === order.customerId);
                  const worker = staff.find((s) => s.id === order.assignedWorkerId);
                  const balance = getOrderBalanceDue(order.id);
                  const isOverdue = order.promisedDate < TODAY_ISO;
                  const isToday = order.promisedDate === TODAY_ISO;

                  return (
                    <tr
                      key={order.id}
                      className="hover:bg-surface-container-low/50 transition-colors"
                    >
                      <td className="py-3.5 px-4 font-mono font-medium text-primary">
                        {order.orderNumber}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <Avatar src={cust?.avatarUrl} name={cust?.name || 'Client'} size="sm" />
                          <span className="font-medium">{cust?.name || 'Client'}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">{order.garmentCategory}</td>
                      <td
                        className={`py-3.5 px-4 font-medium tabular-nums ${
                          isOverdue || isToday ? 'text-error' : 'text-on-surface-variant'
                        }`}
                      >
                        {isOverdue
                          ? `Overdue (${order.promisedDate})`
                          : isToday
                          ? `Today, ${order.promisedTimeLabel || '5:00 PM'}`
                          : order.promisedDate}
                      </td>
                      <td className="py-3.5 px-4">
                        <StageLabel stage={isOverdue ? 'Delayed' : order.stage} />
                      </td>
                      <td className="py-3.5 px-4 text-on-surface-variant">{worker?.name}</td>
                      <td className="py-3.5 px-4 text-right font-medium tabular-nums">
                        {formatCurrency(balance)}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setSelectedOrderIdForDrawer(order.id)}
                            className="p-2 hover:bg-surface-container rounded-lg text-on-surface-variant hover:text-on-surface"
                            title="View Order Details"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setReceiptModalOrderId(order.id)}
                            className="p-2 hover:bg-surface-container rounded-lg text-on-surface-variant hover:text-on-surface"
                            title="Print Receipt"
                          >
                            <Printer className="w-4 h-4" />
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
      </section>

      {/* 4. Activity Stream & Production Stages */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4 pb-6">
        <div className="lg:col-span-2 bg-surface-container-lowest p-6 rounded-xl border border-outline-variant flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-on-surface">Atelier Activity Stream</h2>
              <span className="text-xs text-on-surface-variant">Recent audit events</span>
            </div>
            <div className="space-y-3.5">
              {auditEvents.slice(0, 4).map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-start gap-3 pb-3 border-b last:border-b-0 border-outline-variant/40"
                >
                  <div className="p-2 bg-secondary-container text-on-secondary-container rounded-full mt-0.5">
                    {ev.category === 'payment' ? (
                      <CreditCard className="w-3.5 h-3.5" />
                    ) : ev.category === 'measurement' ? (
                      <Ruler className="w-3.5 h-3.5" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-on-surface truncate">{ev.action}</p>
                      <span className="text-xs text-on-surface-variant whitespace-nowrap tabular-nums">
                        {ev.timestamp}
                      </span>
                    </div>
                    <p className="text-xs text-on-surface-variant mt-0.5">{ev.summary}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActivityModalOpen(true)}
            className="w-full mt-4 py-2.5 bg-surface-container-low hover:bg-surface-container text-on-surface rounded-xl text-sm font-medium transition-colors"
          >
            View All Activity Logs
          </button>
        </div>

        <div className="bg-surface-container-lowest p-6 rounded-xl border border-outline-variant flex flex-col justify-between">
          <div>
            <h2 className="text-lg font-semibold text-on-surface mb-4">Production Stages</h2>
            <div className="space-y-4">
              {stageCounts.map((s) => (
                <div key={s.label}>
                  <div className="flex justify-between text-sm mb-1.5">
                    <span className="font-medium text-on-surface">{s.label}</span>
                    <span className="text-on-surface-variant tabular-nums">{s.count} orders</span>
                  </div>
                  <div className="w-full bg-surface-container h-2 rounded-full overflow-hidden">
                    <div
                      className={`${s.color} h-full rounded-full transition-all`}
                      style={{ width: `${Math.max(8, s.pct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 p-3 bg-surface-container-low rounded-xl border border-outline-variant/60 flex items-center gap-2.5">
            <Info className="w-4 h-4 text-on-tertiary-container shrink-0" />
            <p className="text-xs text-on-surface-variant">
              All active atelier workbenches synced with live measurement snapshots.
            </p>
          </div>
        </div>
      </section>

      <Modal
        open={activityModalOpen}
        onClose={() => setActivityModalOpen(false)}
        title="Atelier Audit & Activity Log"
        subtitle="Chronological record of order, measurement, payment, and inventory events."
        maxWidth="max-w-2xl"
      >
        <div className="space-y-3">
          {auditEvents.map((ev) => (
            <div
              key={ev.id}
              className="p-3 rounded-xl border border-outline-variant bg-surface-container-low/50 text-xs"
            >
              <div className="flex justify-between font-semibold text-on-surface">
                <span>{ev.action}</span>
                <span className="text-on-surface-variant tabular-nums">{ev.timestamp}</span>
              </div>
              <div className="text-on-surface-variant mt-0.5">{ev.summary}</div>
              <div className="text-[11px] text-on-surface-variant mt-1">
                Actor: {ev.actor} ({ev.actorRole}) · Target: {ev.target}
              </div>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
};
