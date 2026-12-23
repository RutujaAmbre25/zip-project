import React, { useMemo, useState } from 'react';
import { Eye, FileEdit, Plus, Printer, RotateCcw, Search } from 'lucide-react';
import { ORDER_STAGE_FLOW, useAtelier } from '../context/AtelierContext';
import { OrderPriority, OrderStage } from '../types/atelier';
import { Avatar, StageLabel } from '../components/ui/Common';

export const OrdersView: React.FC = () => {
  const {
    orders,
    customers,
    staff,
    getOrderBalanceDue,
    formatCurrency,
    setSelectedOrderIdForDrawer,
    setReceiptModalOrderId,
    setNewOrderModalOpen,
    transitionOrderStage,
    canPerform,
    t,
  } = useAtelier();

  const [statusFilter, setStatusFilter] = useState<'ALL' | OrderStage>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | OrderPriority>('ALL');
  const [workerFilter, setWorkerFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'ALL' && o.stage !== statusFilter) return false;
      if (priorityFilter !== 'ALL' && o.priority !== priorityFilter) return false;
      if (workerFilter !== 'ALL' && o.assignedWorkerId !== workerFilter) return false;
      if (!q) return true;
      const cust = customers.find((c) => c.id === o.customerId);
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.garmentCategory.toLowerCase().includes(q) ||
        (cust && (cust.name.toLowerCase().includes(q) || cust.phone.toLowerCase().includes(q)))
      );
    });
  }, [orders, customers, statusFilter, priorityFilter, workerFilter, search]);

  const handleQuickAdvance = (orderId: string, currentStage: OrderStage) => {
    const idx = ORDER_STAGE_FLOW.indexOf(currentStage);
    if (idx >= 0 && idx < ORDER_STAGE_FLOW.length - 1) {
      transitionOrderStage(orderId, ORDER_STAGE_FLOW[idx + 1]);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-on-surface">{t.headers.orders.title}</h1>
          <p className="text-sm text-on-surface-variant">{t.headers.orders.subtitle}</p>
        </div>
        {canPerform('edit_orders') && (
          <button
            type="button"
            onClick={() => setNewOrderModalOpen(true)}
            className="flex items-center gap-1.5 bg-primary text-on-primary px-4 py-2.5 rounded-xl text-sm font-semibold hover:opacity-95 whitespace-nowrap self-start"
          >
            <Plus className="w-4 h-4" />
            <span>{t.common.newOrder}</span>
          </button>
        )}
      </div>

      {/* Filters & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search order # or client..."
              className="pl-9 pr-3 py-2 bg-surface-container-lowest border border-outline-variant rounded-lg text-sm text-on-surface focus:outline-none focus:border-primary w-56"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | OrderStage)}
            className="bg-surface-container-lowest border border-outline-variant rounded-lg px-3 py-2 text-sm text-on-surface"
          >
            <option value="ALL">Status: All</option>
            {ORDER_STAGE_FLOW.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
            <option value="Cancelled">Cancelled</option>
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'ALL' | OrderPriority)}
            className="bg-surface-container-lowest border border-outline-variant rounded-lg px-3 py-2 text-sm text-on-surface"
          >
            <option value="ALL">Priority: All</option>
            <option value="Urgent">Urgent</option>
            <option value="Normal">Normal</option>
            <option value="Low">Low</option>
          </select>

          <select
            value={workerFilter}
            onChange={(e) => setWorkerFilter(e.target.value)}
            className="bg-surface-container-lowest border border-outline-variant rounded-lg px-3 py-2 text-sm text-on-surface"
          >
            <option value="ALL">Worker: All</option>
            {staff.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>

          {(statusFilter !== 'ALL' || priorityFilter !== 'ALL' || workerFilter !== 'ALL' || search) && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter('ALL');
                setPriorityFilter('ALL');
                setWorkerFilter('ALL');
                setSearch('');
              }}
              className="p-2 border border-outline-variant rounded-lg bg-surface-container-lowest hover:bg-surface-variant text-on-surface-variant"
              title="Reset filters"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="text-xs text-on-surface-variant tabular-nums">
          Showing <span className="font-semibold text-on-surface">{filteredOrders.length}</span> of{' '}
          <span className="font-semibold text-on-surface">{orders.length}</span> Orders
        </div>
      </div>

      {/* Data Table */}
      <div className="bg-surface-container-lowest rounded-xl border border-outline-variant overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant text-xs text-on-surface-variant">
                <th className="p-3.5 font-semibold">Order ID</th>
                <th className="p-3.5 font-semibold">Customer Name & Phone</th>
                <th className="p-3.5 font-semibold">Garment Category</th>
                <th className="p-3.5 font-semibold">Version</th>
                <th className="p-3.5 font-semibold">Promised Date</th>
                <th className="p-3.5 font-semibold">Status Stage</th>
                <th className="p-3.5 font-semibold">Worker</th>
                <th className="p-3.5 font-semibold text-right">Price & Balance</th>
                <th className="p-3.5 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/50 text-sm">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-on-surface-variant">
                    No orders match your current filters.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order) => {
                  const cust = customers.find((c) => c.id === order.customerId);
                  const worker = staff.find((s) => s.id === order.assignedWorkerId);
                  const balance = getOrderBalanceDue(order.id);
                  const canAdvance =
                    order.stage !== 'Delivered' &&
                    order.stage !== 'Cancelled' &&
                    canPerform('edit_orders');

                  return (
                    <tr
                      key={order.id}
                      className="hover:bg-surface-container-low/60 transition-colors"
                    >
                      <td className="p-3.5 font-mono font-semibold text-primary">
                        {order.orderNumber}
                      </td>
                      <td className="p-3.5">
                        <div className="font-semibold text-on-surface">{cust?.name}</div>
                        <div className="text-xs text-on-surface-variant tabular-nums">
                          {cust?.phone}
                        </div>
                      </td>
                      <td className="p-3.5 text-on-surface">{order.garmentCategory}</td>
                      <td className="p-3.5">
                        <span className="bg-surface-variant px-2 py-0.5 rounded text-xs font-semibold font-mono">
                          {order.measurementVersionLabel}
                        </span>
                      </td>
                      <td className="p-3.5 text-on-surface tabular-nums">
                        {order.promisedDate}
                      </td>
                      <td className="p-3.5">
                        <StageLabel stage={order.stage} />
                      </td>
                      <td className="p-3.5">
                        <div className="flex items-center gap-2">
                          <Avatar
                            src={worker?.avatarUrl}
                            name={worker?.name || 'Staff'}
                            size="xs"
                          />
                          <span className="text-xs text-on-surface">{worker?.name}</span>
                        </div>
                      </td>
                      <td className="p-3.5 text-right tabular-nums">
                        <div className="font-semibold text-on-surface">
                          {formatCurrency(order.agreedPrice)}
                        </div>
                        <div
                          className={`text-xs ${
                            balance > 0 ? 'text-error' : 'text-on-tertiary-container'
                          }`}
                        >
                          {balance > 0 ? `Bal: ${formatCurrency(balance)}` : 'Paid in Full'}
                        </div>
                      </td>
                      <td className="p-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setSelectedOrderIdForDrawer(order.id)}
                            className="p-1.5 hover:bg-surface-variant rounded-lg text-on-surface-variant hover:text-on-surface"
                            title="View Details"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {canAdvance && (
                            <button
                              type="button"
                              onClick={() => handleQuickAdvance(order.id, order.stage)}
                              className="p-1.5 hover:bg-surface-variant rounded-lg text-on-surface-variant hover:text-on-surface"
                              title="Advance Stage"
                            >
                              <FileEdit className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setReceiptModalOrderId(order.id)}
                            className="p-1.5 hover:bg-surface-variant rounded-lg text-on-surface-variant hover:text-on-surface"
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
      </div>
    </div>
  );
};
