import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eye, FileEdit, Plus, Printer, RotateCcw, Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useAtelier } from '../context/AtelierContext';
import {
  OrderDto,
  OrderPriorityApi,
  OrderStageApi,
  ORDERS_CHANGED_EVENT,
  ordersApi,
} from '../api/orders';
import { ApiError } from '../api/client';
import { Avatar, StageLabel } from '../components/ui/Common';

const ORDER_STAGE_FLOW: OrderStageApi[] = [
  'Measured',
  'Cutting',
  'Stitching',
  'Fitting & Alteration',
  'Quality Check',
  'Ready',
  'Delivered',
];

export const OrdersView: React.FC = () => {
  const { hasPermission, membership } = useAuth();
  const {
    formatCurrency,
    getOrderPaidAmount,
    getOrderBalanceDue,
    setSelectedOrderIdForDrawer,
    setReceiptModalOrderId,
    setNewOrderModalOpen,
  } = useAtelier();

  // ─── State ───────────────────────────────────────────────────────────────
  const [orders, setOrders] = useState<OrderDto[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [stageFilter, setStageFilter] = useState<'ALL' | OrderStageApi>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | OrderPriorityApi>('ALL');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const canEdit = hasPermission('edit_orders');

  // ─── Fetch ────────────────────────────────────────────────────────────────
  const fetchOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await ordersApi.list({
        stage: stageFilter !== 'ALL' ? stageFilter : '',
        priority: priorityFilter !== 'ALL' ? priorityFilter : '',
        search: debouncedSearch,
        limit: 200,
        offset: 0,
      });
      setOrders(result.orders);
      setTotal(result.total);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load orders.');
    } finally {
      setLoading(false);
    }
  }, [stageFilter, priorityFilter, debouncedSearch]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  // Refresh when another component (e.g. NewOrderModal, OrderDetailDrawer) mutates orders.
  useEffect(() => {
    const handler = () => fetchOrders();
    window.addEventListener(ORDERS_CHANGED_EVENT, handler);
    return () => window.removeEventListener(ORDERS_CHANGED_EVENT, handler);
  }, [fetchOrders]);

  // ─── Search debounce ─────────────────────────────────────────────────────
  const handleSearchChange = (value: string) => {
    setSearch(value);
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => setDebouncedSearch(value.trim()), 350);
  };

  useEffect(() => () => { if (debounceTimer.current) clearTimeout(debounceTimer.current); }, []);

  // ─── Quick-advance stage ──────────────────────────────────────────────────
  const handleQuickAdvance = async (order: OrderDto) => {
    const idx = ORDER_STAGE_FLOW.indexOf(order.stage as OrderStageApi);
    if (idx < 0 || idx >= ORDER_STAGE_FLOW.length - 1) return;
    const nextStage = ORDER_STAGE_FLOW[idx + 1];
    try {
      await ordersApi.transition(order.id, { toStage: nextStage });
      fetchOrders();
    } catch {
      // Drawer shows detailed error; silent here to avoid double UI noise
    }
  };

  // ─── Balance helper (falls back to 0 when payments not yet tracked locally) ─
  const getBalance = (order: OrderDto): number => {
    // Try local payment store first (populated once payments module is wired)
    try {
      return getOrderBalanceDue(order.id);
    } catch {
      return order.agreedPrice;
    }
  };

  const getPaid = (order: OrderDto): number => {
    try {
      return getOrderPaidAmount(order.id);
    } catch {
      return 0;
    }
  };

  // ─── Reset filters ────────────────────────────────────────────────────────
  const hasFilters = stageFilter !== 'ALL' || priorityFilter !== 'ALL' || search;

  const resetFilters = () => {
    setStageFilter('ALL');
    setPriorityFilter('ALL');
    setSearch('');
    setDebouncedSearch('');
  };

  // ─── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-on-surface">Stitching Orders</h1>
          <p className="text-sm text-on-surface-variant">
            Manage bespoke order lifecycle, designer studio, and delivery tracking.
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() => setNewOrderModalOpen(true)}
            className="flex items-center gap-1.5 bg-primary text-on-primary px-4 py-2.5 rounded-xl text-sm font-semibold hover:opacity-95 whitespace-nowrap self-start"
          >
            <Plus className="w-4 h-4" />
            <span>New Order</span>
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Search order # or client..."
              className="pl-9 pr-3 py-2 bg-surface-container-lowest border border-outline-variant rounded-lg text-sm text-on-surface focus:outline-none focus:border-primary w-56"
            />
          </div>

          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value as 'ALL' | OrderStageApi)}
            className="bg-surface-container-lowest border border-outline-variant rounded-lg px-3 py-2 text-sm text-on-surface"
          >
            <option value="ALL">Status: All</option>
            {ORDER_STAGE_FLOW.map((st) => (
              <option key={st} value={st}>{st}</option>
            ))}
            <option value="Cancelled">Cancelled</option>
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'ALL' | OrderPriorityApi)}
            className="bg-surface-container-lowest border border-outline-variant rounded-lg px-3 py-2 text-sm text-on-surface"
          >
            <option value="ALL">Priority: All</option>
            <option value="Urgent">Urgent</option>
            <option value="Normal">Normal</option>
            <option value="Low">Low</option>
          </select>

          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="p-2 border border-outline-variant rounded-lg bg-surface-container-lowest hover:bg-surface-variant text-on-surface-variant"
              title="Reset filters"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="text-xs text-on-surface-variant tabular-nums">
          Showing{' '}
          <span className="font-semibold text-on-surface">{orders.length}</span> of{' '}
          <span className="font-semibold text-on-surface">{total}</span> Orders
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="p-4 rounded-xl bg-error-container text-on-error-container text-sm font-medium">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="bg-surface-container-lowest rounded-xl border border-outline-variant overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant text-xs text-on-surface-variant">
                <th className="p-3.5 font-semibold">Order ID</th>
                <th className="p-3.5 font-semibold">Customer</th>
                <th className="p-3.5 font-semibold">Garment</th>
                <th className="p-3.5 font-semibold">Version</th>
                <th className="p-3.5 font-semibold">Promised Date</th>
                <th className="p-3.5 font-semibold">Stage</th>
                <th className="p-3.5 font-semibold">Assigned To</th>
                <th className="p-3.5 font-semibold text-right">Price & Balance</th>
                <th className="p-3.5 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/50 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center">
                    <div className="flex items-center justify-center gap-2 text-on-surface-variant text-sm">
                      <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                      Loading orders...
                    </div>
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-on-surface-variant text-sm">
                    {hasFilters ? 'No orders match your current filters.' : 'No orders yet. Create the first one.'}
                  </td>
                </tr>
              ) : (
                orders.map((order) => {
                  const balance = getBalance(order);
                  const paid = getPaid(order);
                  const canAdvance =
                    order.stage !== 'Delivered' &&
                    order.stage !== 'Cancelled' &&
                    canEdit;

                  return (
                    <tr
                      key={order.id}
                      className="hover:bg-surface-container-low/60 transition-colors"
                    >
                      <td className="p-3.5 font-mono font-semibold text-primary">
                        {order.orderNumber}
                      </td>
                      <td className="p-3.5">
                        <div className="font-semibold text-on-surface">{order.customer.name}</div>
                        <div className="text-xs text-on-surface-variant tabular-nums">
                          {order.customer.phone}
                        </div>
                      </td>
                      <td className="p-3.5 text-on-surface">{order.garmentCategory}</td>
                      <td className="p-3.5">
                        <span className="bg-surface-variant px-2 py-0.5 rounded text-xs font-semibold font-mono">
                          {order.measurementVersionLabel}
                        </span>
                      </td>
                      <td className="p-3.5 text-on-surface tabular-nums">{order.promisedDate}</td>
                      <td className="p-3.5">
                        <StageLabel stage={order.stage as import('../types/atelier').OrderStage} />
                      </td>
                      <td className="p-3.5">
                        <div className="flex items-center gap-2">
                          {order.assignee ? (
                            <>
                              <Avatar name={order.assignee.name} size="xs" />
                              <span className="text-xs text-on-surface">{order.assignee.name}</span>
                            </>
                          ) : (
                            <span className="text-xs text-on-surface-variant italic">Unassigned</span>
                          )}
                        </div>
                      </td>
                      <td className="p-3.5 text-right tabular-nums">
                        <div className="font-semibold text-on-surface">
                          {formatCurrency(order.agreedPrice)}
                        </div>
                        <div
                          className={`text-xs ${
                            paid > 0 && balance <= 0
                              ? 'text-on-tertiary-container'
                              : 'text-error'
                          }`}
                        >
                          {paid > 0 && balance <= 0 ? 'Paid in Full' : `Bal: ${formatCurrency(order.agreedPrice)}`}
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
                              onClick={() => handleQuickAdvance(order)}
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
