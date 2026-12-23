import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Ban,
  CheckCircle2,
  CreditCard,
  Hourglass,
  Landmark,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Smartphone,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { TODAY_ISO } from '../data/seedData';
import { useAtelier } from '../context/AtelierContext';
import { PaymentMethod, PaymentRecord } from '../types/atelier';
import { Modal } from '../components/ui/Common';

export const PaymentsView: React.FC = () => {
  const {
    payments,
    orders,
    formatCurrency,
    getOrderPaidAmount,
    getOrderBalanceDue,
    setReceiptModalPaymentId,
    setRecordPaymentModalOpen,
    setRecordPaymentModalOrderId,
    voidPayment,
    canPerform,
    t,
  } = useAtelier();

  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState<'ALL' | PaymentMethod>('ALL');
  const [dateFilter, setDateFilter] = useState<'ALL' | 'TODAY' | 'WEEK'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PAID' | 'PARTIAL' | 'VOIDED'>('ALL');
  const [page, setPage] = useState(1);
  const pageSize = 6;

  // Void / Correction modal
  const [voidTarget, setVoidTarget] = useState<PaymentRecord | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [voidError, setVoidError] = useState('');

  // Dynamic Reconciled Metrics (FR-PAY-02 / FR-PAY-06)
  const metrics = useMemo(() => {
    const validPayments = payments.filter((p) => p.status === 'Valid');
    const totalCollections = validPayments.reduce((sum, p) => sum + p.amount, 0);

    const activeOrders = orders.filter((o) => o.stage !== 'Cancelled');
    const ordersWithBalance = activeOrders.filter((o) => getOrderBalanceDue(o.id) > 0);
    const totalOutstanding = ordersWithBalance.reduce((sum, o) => sum + getOrderBalanceDue(o.id), 0);
    const overdueBalance = ordersWithBalance
      .filter((o) => o.promisedDate < TODAY_ISO)
      .reduce((sum, o) => sum + getOrderBalanceDue(o.id), 0);

    const pendingAdvances = activeOrders
      .filter((o) => o.stage !== 'Delivered' && getOrderBalanceDue(o.id) > 0)
      .reduce((sum, o) => sum + getOrderPaidAmount(o.id), 0);

    const totalAgreed = activeOrders.reduce((sum, o) => sum + o.agreedPrice, 0);
    const depositCoverage =
      totalAgreed > 0 ? Math.round((totalCollections / totalAgreed) * 100) : 0;

    return {
      totalCollections,
      settledOrdersCount: activeOrders.filter((o) => getOrderBalanceDue(o.id) === 0).length,
      totalOutstanding,
      accountsPendingCount: ordersWithBalance.length,
      overdueBalance,
      pendingAdvances,
      depositCoverage,
    };
  }, [payments, orders, getOrderBalanceDue, getOrderPaidAmount]);

  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((p) => {
      if (methodFilter !== 'ALL' && p.method !== methodFilter) return false;
      if (dateFilter === 'TODAY' && p.date !== TODAY_ISO) return false;
      if (dateFilter === 'WEEK' && p.date < '2026-12-10') return false;

      const orderBalance = getOrderBalanceDue(p.orderId);
      if (statusFilter === 'VOIDED' && p.status !== 'Voided') return false;
      if (statusFilter === 'PAID' && (p.status === 'Voided' || orderBalance > 0)) return false;
      if (statusFilter === 'PARTIAL' && (p.status === 'Voided' || orderBalance === 0)) return false;

      if (!q) return true;
      return (
        p.paymentNumber.toLowerCase().includes(q) ||
        p.orderNumber.toLowerCase().includes(q) ||
        p.customerName.toLowerCase().includes(q)
      );
    });
  }, [payments, methodFilter, dateFilter, statusFilter, search, getOrderBalanceDue]);

  const totalPages = Math.max(1, Math.ceil(filteredPayments.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedPayments = filteredPayments.slice((safePage - 1) * pageSize, safePage * pageSize);

  const handleVoidSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidTarget) return;
    const res = voidPayment(voidTarget.id, voidReason);
    if (!res.ok) {
      setVoidError(res.error || 'Could not void payment.');
      return;
    }
    setVoidTarget(null);
    setVoidReason('');
    setVoidError('');
  };

  const methodIcon = (method: PaymentMethod) => {
    if (method === 'Card') return <CreditCard className="w-3.5 h-3.5" />;
    if (method === 'Bank Transfer') return <Landmark className="w-3.5 h-3.5" />;
    if (method === 'UPI') return <Smartphone className="w-3.5 h-3.5" />;
    return <Banknote className="w-3.5 h-3.5" />;
  };

  const methodBadgeStyle: Record<PaymentMethod, string> = {
    Card: 'bg-secondary-container text-on-secondary-container',
    'Bank Transfer': 'bg-primary-fixed text-on-primary-fixed',
    UPI: 'bg-tertiary-fixed text-on-tertiary-fixed',
    Cash: 'bg-surface-container-highest text-on-surface',
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-on-surface">{t.headers.payments.title}</h1>
          <p className="text-sm text-on-surface-variant">{t.headers.payments.subtitle}</p>
        </div>
        {canPerform('record_payment') && (
          <button
            type="button"
            onClick={() => {
              setRecordPaymentModalOrderId(null);
              setRecordPaymentModalOpen(true);
            }}
            className="flex items-center gap-1.5 bg-primary text-on-primary px-4 py-2.5 rounded-xl text-sm font-semibold hover:opacity-95 whitespace-nowrap self-start"
          >
            <Plus className="w-4 h-4" />
            <span>{t.common.recordPayment}</span>
          </button>
        )}
      </div>

      {/* Metrics Bento Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-sm text-on-surface-variant font-medium">
              Total Collections (MTD)
            </span>
            <div className="p-2 bg-secondary-container text-on-secondary-container rounded-lg">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div className="my-3">
            <h2 className="text-3xl font-semibold text-on-surface tabular-nums">
              {formatCurrency(metrics.totalCollections)}
            </h2>
            <p className="text-xs text-on-tertiary-container flex items-center gap-1 mt-1 font-medium">
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Reconciled across {payments.filter((p) => p.status === 'Valid').length} valid entries</span>
            </p>
          </div>
          <div className="text-xs text-on-surface-variant border-t border-outline-variant pt-2.5 flex justify-between">
            <span>Settled Orders</span>
            <span className="font-semibold text-on-surface tabular-nums">
              {metrics.settledOrdersCount} orders
            </span>
          </div>
        </div>

        <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-sm text-on-surface-variant font-medium">
              Outstanding Balances
            </span>
            <div className="p-2 bg-error-container text-on-error-container rounded-lg">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="my-3">
            <h2 className="text-3xl font-semibold text-on-surface tabular-nums">
              {formatCurrency(metrics.totalOutstanding)}
            </h2>
            <p className="text-xs text-error flex items-center gap-1 mt-1 font-medium tabular-nums">
              <span>{metrics.accountsPendingCount} accounts pending clearance</span>
            </p>
          </div>
          <div className="text-xs text-on-surface-variant border-t border-outline-variant pt-2.5 flex justify-between">
            <span>Overdue Follow-ups</span>
            <span className="font-semibold text-error tabular-nums">
              {formatCurrency(metrics.overdueBalance)}
            </span>
          </div>
        </div>

        <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-sm text-on-surface-variant font-medium">
              Active Order Advances
            </span>
            <div className="p-2 bg-primary-fixed text-on-primary-fixed rounded-lg">
              <Hourglass className="w-4 h-4" />
            </div>
          </div>
          <div className="my-3">
            <h2 className="text-3xl font-semibold text-on-surface tabular-nums">
              {formatCurrency(metrics.pendingAdvances)}
            </h2>
            <p className="text-xs text-on-secondary-fixed-variant mt-1">
              Awaiting final fitting or handover settlement
            </p>
          </div>
          <div className="text-xs text-on-surface-variant border-t border-outline-variant pt-2.5 flex justify-between">
            <span>Deposit Coverage</span>
            <span className="font-semibold text-on-surface tabular-nums">
              {metrics.depositCoverage}% average
            </span>
          </div>
        </div>
      </div>

      {/* Filters & Search Toolbar */}
      <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by Payment ID, Order ID, or Customer..."
            className="w-full pl-9 pr-3 py-2 bg-surface-container-low border border-outline-variant rounded-lg text-sm text-on-surface focus:outline-none focus:border-primary"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={methodFilter}
            onChange={(e) => {
              setMethodFilter(e.target.value as 'ALL' | PaymentMethod);
              setPage(1);
            }}
            className="bg-surface-container-low border border-outline-variant rounded-lg px-3 py-2 text-sm text-on-surface"
          >
            <option value="ALL">Method: All</option>
            <option value="UPI">UPI</option>
            <option value="Cash">Cash</option>
            <option value="Bank Transfer">Bank Transfer</option>
            <option value="Card">Card</option>
          </select>

          <select
            value={dateFilter}
            onChange={(e) => {
              setDateFilter(e.target.value as 'ALL' | 'TODAY' | 'WEEK');
              setPage(1);
            }}
            className="bg-surface-container-low border border-outline-variant rounded-lg px-3 py-2 text-sm text-on-surface"
          >
            <option value="ALL">Date Range: This Month</option>
            <option value="TODAY">Today</option>
            <option value="WEEK">This Week</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'ALL' | 'PAID' | 'PARTIAL' | 'VOIDED');
              setPage(1);
            }}
            className="bg-surface-container-low border border-outline-variant rounded-lg px-3 py-2 text-sm text-on-surface"
          >
            <option value="ALL">Status: All</option>
            <option value="PAID">Paid in Full</option>
            <option value="PARTIAL">Partial / Deposit</option>
            <option value="VOIDED">Voided</option>
          </select>

          {(search || methodFilter !== 'ALL' || dateFilter !== 'ALL' || statusFilter !== 'ALL') && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setMethodFilter('ALL');
                setDateFilter('ALL');
                setStatusFilter('ALL');
                setPage(1);
              }}
              className="p-2 border border-outline-variant rounded-lg bg-surface-container-low hover:bg-surface-variant text-on-surface-variant"
              title="Reset filters"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Payments Table */}
      <div className="bg-surface-container-lowest border border-outline-variant rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant text-xs font-semibold text-on-surface-variant">
                <th className="p-4">Payment ID</th>
                <th className="p-4">Order ID</th>
                <th className="p-4">Customer Name</th>
                <th className="p-4 text-right">Order Total</th>
                <th className="p-4 text-right">Payment Amount</th>
                <th className="p-4 text-right">Order Balance Due</th>
                <th className="p-4">Payment Method</th>
                <th className="p-4">Date</th>
                <th className="p-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/60 text-sm text-on-surface">
              {pagedPayments.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-on-surface-variant">
                    No payments match your filter selection.
                  </td>
                </tr>
              ) : (
                pagedPayments.map((payment) => {
                  const ord = orders.find((o) => o.id === payment.orderId);
                  const balanceDue = getOrderBalanceDue(payment.orderId);
                  const isVoid = payment.status === 'Voided';

                  return (
                    <tr
                      key={payment.id}
                      className={`hover:bg-surface-container-low/60 transition-colors ${
                        isVoid ? 'opacity-65' : ''
                      }`}
                    >
                      <td className="p-4 font-mono font-semibold text-primary">
                        <div>{payment.paymentNumber}</div>
                        {isVoid && (
                          <span className="inline-block mt-0.5 text-[11px] px-1.5 py-0.5 rounded bg-error-container text-on-error-container font-sans">
                            Voided
                          </span>
                        )}
                      </td>
                      <td className="p-4 font-mono text-on-surface-variant">
                        {payment.orderNumber}
                      </td>
                      <td className="p-4">
                        <div className="font-medium text-on-surface">{payment.customerName}</div>
                        {payment.voidReason && (
                          <div className="text-xs text-error">Void: {payment.voidReason}</div>
                        )}
                      </td>
                      <td className="p-4 text-right font-semibold tabular-nums">
                        {formatCurrency(ord?.agreedPrice || payment.amount)}
                      </td>
                      <td
                        className={`p-4 text-right font-semibold tabular-nums ${
                          isVoid ? 'line-through text-on-surface-variant' : 'text-on-tertiary-container'
                        }`}
                      >
                        {formatCurrency(payment.amount)}
                      </td>
                      <td
                        className={`p-4 text-right font-medium tabular-nums ${
                          balanceDue > 0 ? 'text-error' : 'text-on-surface-variant'
                        }`}
                      >
                        {formatCurrency(balanceDue)}
                      </td>
                      <td className="p-4">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-medium ${methodBadgeStyle[payment.method]}`}
                        >
                          {methodIcon(payment.method)}
                          <span>{payment.method}</span>
                        </span>
                      </td>
                      <td className="p-4 text-on-surface-variant tabular-nums">{payment.date}</td>
                      <td className="p-4">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setReceiptModalPaymentId(payment.id)}
                            className="p-1.5 hover:bg-surface-variant rounded-lg text-on-surface-variant hover:text-on-surface"
                            title="View Printable Receipt"
                          >
                            <Printer className="w-4 h-4" />
                          </button>

                          {!isVoid && balanceDue > 0 && canPerform('record_payment') && (
                            <button
                              type="button"
                              onClick={() => {
                                setRecordPaymentModalOrderId(payment.orderId);
                                setRecordPaymentModalOpen(true);
                              }}
                              className="p-1.5 hover:bg-surface-variant rounded-lg text-on-surface-variant hover:text-on-surface"
                              title="Record Remaining Balance"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                            </button>
                          )}

                          {!isVoid && canPerform('void_payment') && (
                            <button
                              type="button"
                              onClick={() => {
                                setVoidTarget(payment);
                                setVoidReason('');
                                setVoidError('');
                              }}
                              className="p-1.5 rounded-lg text-error hover:bg-error-container"
                              title="Void / Correct Entry"
                            >
                              <Ban className="w-4 h-4" />
                            </button>
                          )}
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
        <div className="bg-surface-container-low/50 px-4 py-3 border-t border-outline-variant flex items-center justify-between text-xs text-on-surface-variant">
          <span className="tabular-nums">
            Showing {filteredPayments.length === 0 ? 0 : (safePage - 1) * pageSize + 1}-
            {Math.min(safePage * pageSize, filteredPayments.length)} of {filteredPayments.length}{' '}
            transactions
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1 bg-surface-container-lowest border border-outline-variant rounded hover:bg-surface-variant disabled:opacity-50"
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
                    : 'bg-surface-container-lowest border border-outline-variant hover:bg-surface-variant'
                }`}
              >
                {pNum}
              </button>
            ))}
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1 bg-surface-container-lowest border border-outline-variant rounded hover:bg-surface-variant disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Auditable Void Payment Modal (FR-PAY-05) */}
      <Modal
        open={Boolean(voidTarget)}
        onClose={() => setVoidTarget(null)}
        title={`Void Payment ${voidTarget?.paymentNumber || ''}`}
        subtitle="Original financial entry remains visible as Voided for full audit compliance."
      >
        <form onSubmit={handleVoidSubmit} className="space-y-4">
          {voidError && (
            <div className="p-3 rounded-lg bg-error-container text-on-error-container text-xs font-medium">
              {voidError}
            </div>
          )}
          {voidTarget && (
            <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant text-xs space-y-1">
              <div className="font-semibold text-on-surface">
                {voidTarget.customerName} · {voidTarget.orderNumber}
              </div>
              <div className="text-on-surface-variant tabular-nums">
                Amount to reverse: {formatCurrency(voidTarget.amount)} ({voidTarget.method})
              </div>
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-on-surface-variant mb-1">
              Correction / Void Reason *
            </label>
            <textarea
              required
              rows={3}
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              placeholder="e.g., Duplicate bank transfer entry or client payment method switched to card..."
              className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-sm text-on-surface"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setVoidTarget(null)}
              className="px-4 py-2 rounded-lg border border-outline-variant text-sm font-medium text-on-surface"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-error text-on-error text-sm font-semibold"
            >
              Confirm Void Entry
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
