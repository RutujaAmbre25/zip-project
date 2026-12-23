import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  Search,
  Share2,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useAtelier } from '../context/AtelierContext';
import { StageLabel } from '../components/ui/Common';

type ReportCategory =
  | 'Sales & Collections'
  | 'Order Completion'
  | 'Employee Workload'
  | 'Inventory Usage';

type DateRange = 'This Month' | 'Last Quarter' | 'Year to Date';

const MONTHLY_SERIES: Record<DateRange, { label: string; pct: number; revenue: number; highlight?: boolean }[]> = {
  'This Month': [
    { label: 'Jul', pct: 48, revenue: 18400 },
    { label: 'Aug', pct: 62, revenue: 24200 },
    { label: 'Sep', pct: 56, revenue: 21800 },
    { label: 'Oct', pct: 78, revenue: 31500 },
    { label: 'Nov', pct: 90, revenue: 38900 },
    { label: 'Dec', pct: 100, revenue: 44650, highlight: true },
  ],
  'Last Quarter': [
    { label: 'Sep', pct: 64, revenue: 21800 },
    { label: 'Oct', pct: 80, revenue: 31500 },
    { label: 'Nov', pct: 92, revenue: 38900 },
    { label: 'Dec', pct: 100, revenue: 44650, highlight: true },
  ],
  'Year to Date': [
    { label: 'Q1', pct: 52, revenue: 58200 },
    { label: 'Q2', pct: 68, revenue: 74900 },
    { label: 'Q3', pct: 81, revenue: 91200 },
    { label: 'Q4', pct: 100, revenue: 115050, highlight: true },
  ],
};

export const ReportsView: React.FC = () => {
  const {
    orders,
    customers,
    payments,
    staff,
    tasks,
    inventory,
    getOrderPaidAmount,
    getOrderBalanceDue,
    formatCurrency,
    setSelectedOrderIdForDrawer,
    logReportExport,
    t,
  } = useAtelier();

  const [category, setCategory] = useState<ReportCategory>('Sales & Collections');
  const [dateRange, setDateRange] = useState<DateRange>('This Month');
  const [search, setSearch] = useState('');
  const [exportSuccess, setExportSuccess] = useState<string | null>(null);

  const rangeStart =
    dateRange === 'This Month'
      ? '2026-12-01'
      : dateRange === 'Last Quarter'
      ? '2026-10-01'
      : '2026-01-01';

  const scopedOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (o.orderDate < rangeStart) return false;
      if (!q) return true;
      const cust = customers.find((c) => c.id === o.customerId);
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.garmentCategory.toLowerCase().includes(q) ||
        (cust && cust.name.toLowerCase().includes(q))
      );
    });
  }, [orders, customers, rangeStart, search]);

  const kpis = useMemo(() => {
    const validPayments = payments.filter((p) => p.status === 'Valid' && p.date >= rangeStart);
    const collected = validPayments.reduce((s, p) => s + p.amount, 0);
    const nonCancelled = scopedOrders.filter((o) => o.stage !== 'Cancelled');
    const totalOrderValue = nonCancelled.reduce((s, o) => s + o.agreedPrice, 0);
    const completed = nonCancelled.filter(
      (o) => o.stage === 'Ready' || o.stage === 'Delivered'
    ).length;
    const avgOrderValue = nonCancelled.length > 0 ? totalOrderValue / nonCancelled.length : 0;

    return {
      collected,
      totalOrderValue,
      completed,
      inProgress: nonCancelled.filter((o) => o.stage !== 'Delivered').length,
      avgOrderValue,
    };
  }, [payments, scopedOrders, rangeStart]);

  const garmentDistribution = useMemo(() => {
    const active = scopedOrders.filter((o) => o.stage !== 'Cancelled');
    if (active.length === 0) return [];
    const counts: Record<string, number> = {};
    active.forEach((o) => {
      const group = o.garmentCategory.toLowerCase().includes('suit') ||
        o.garmentCategory.toLowerCase().includes('tuxedo') ||
        o.garmentCategory.toLowerCase().includes('blazer')
        ? 'Bespoke Suits & Blazers'
        : o.garmentCategory.toLowerCase().includes('gown') ||
          o.garmentCategory.toLowerCase().includes('dress')
        ? 'Evening Gowns & Bridal'
        : o.garmentCategory.toLowerCase().includes('coat')
        ? 'Overcoats & Outerwear'
        : 'Shirts & Separates';
      counts[group] = (counts[group] || 0) + 1;
    });

    return Object.entries(counts)
      .map(([label, count]) => ({
        label,
        count,
        pct: Math.round((count / active.length) * 100),
      }))
      .sort((a, b) => b.count - a.count);
  }, [scopedOrders]);

  const handleExportCsv = () => {
    let headers: string[] = [];
    let rows: string[][] = [];

    if (category === 'Sales & Collections' || category === 'Order Completion') {
      headers = ['Order Number', 'Client Name', 'Garment', 'Order Date', 'Promised Date', 'Stage', 'Agreed Price', 'Paid', 'Balance Due'];
      rows = scopedOrders.map((o) => {
        const cust = customers.find((c) => c.id === o.customerId);
        return [
          o.orderNumber,
          cust?.name || 'Client',
          o.garmentCategory,
          o.orderDate,
          o.promisedDate,
          o.stage,
          o.agreedPrice.toFixed(2),
          getOrderPaidAmount(o.id).toFixed(2),
          getOrderBalanceDue(o.id).toFixed(2),
        ];
      });
    } else if (category === 'Employee Workload') {
      headers = ['Staff Name', 'Role', 'Specialty', 'Active Status', 'Assigned Tasks', 'Completed This Week'];
      rows = staff.map((s) => [
        s.name,
        s.role,
        s.specialty,
        s.active ? 'Active' : 'Deactivated',
        String(tasks.filter((tk) => tk.assigneeId === s.id).length),
        String(s.completedThisWeek),
      ]);
    } else {
      headers = ['SKU', 'Material Name', 'Category', 'Stock Balance', 'Unit', 'Unit Cost', 'Inventory Value'];
      rows = inventory.map((m) => [
        m.sku,
        m.name,
        m.category,
        String(m.stockBalance),
        m.unit,
        m.unitCost.toFixed(2),
        (m.stockBalance * m.unitCost).toFixed(2),
      ]);
    }

    const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;
    const csvContent = [
      headers.map(escapeCsv).join(','),
      ...rows.map((r) => r.map(escapeCsv).join(',')),
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `StitchPro_${category.replace(/\s+/g, '_')}_${dateRange.replace(/\s+/g, '_')}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    logReportExport(category, rows.length);
    setExportSuccess(`Exported ${rows.length} ${category} rows (${dateRange}) — logged to audit trail.`);
    setTimeout(() => setExportSuccess(null), 4000);
  };

  const chartBars = MONTHLY_SERIES[dateRange];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-on-surface">{t.headers.reports.title}</h1>
          <p className="text-sm text-on-surface-variant">{t.headers.reports.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          className="flex items-center gap-1.5 bg-primary text-on-primary px-4 py-2.5 rounded-xl text-sm font-semibold hover:opacity-95 whitespace-nowrap self-start"
        >
          <Download className="w-4 h-4" />
          <span>{t.common.exportCsv}</span>
        </button>
      </div>

      {exportSuccess && (
        <div className="p-3 rounded-xl bg-tertiary-fixed/50 border border-tertiary-fixed-dim text-on-tertiary-fixed text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{exportSuccess}</span>
        </div>
      )}

      {/* Controls Bar: Categories & Date Ranges */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3 bg-surface-container-lowest p-3.5 rounded-xl border border-outline-variant shadow-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              'Sales & Collections',
              'Order Completion',
              'Employee Workload',
              'Inventory Usage',
            ] as ReportCategory[]
          ).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                category === cat
                  ? 'bg-primary text-on-primary'
                  : 'bg-surface-container text-on-surface hover:bg-surface-container-highest'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 bg-surface-container-low p-1 rounded-xl border border-outline-variant">
          {(['This Month', 'Last Quarter', 'Year to Date'] as DateRange[]).map((rng) => (
            <button
              key={rng}
              type="button"
              onClick={() => setDateRange(rng)}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                dateRange === rng
                  ? 'bg-surface-container-lowest text-on-surface shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {rng}
            </button>
          ))}
        </div>
      </div>

      {/* 4 Summary Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface-container-lowest p-5 rounded-xl border border-outline-variant shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-xs font-medium text-on-surface-variant">Total Order Value</span>
            <span className="p-1.5 rounded-lg bg-secondary-container text-on-secondary-container">
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>
          <div className="my-3">
            <h2 className="text-2xl font-semibold text-on-surface tabular-nums">
              {formatCurrency(kpis.totalOrderValue)}
            </h2>
            <p className="text-xs text-on-tertiary-container font-medium mt-1 tabular-nums">
              Collected: {formatCurrency(kpis.collected)}
            </p>
          </div>
          <div className="w-full bg-surface-container h-1.5 rounded-full overflow-hidden">
            <div
              className="bg-primary h-full transition-all"
              style={{
                width: `${
                  kpis.totalOrderValue > 0
                    ? Math.min(100, Math.round((kpis.collected / kpis.totalOrderValue) * 100))
                    : 0
                }%`,
              }}
            />
          </div>
        </div>

        <div className="bg-surface-container-lowest p-5 rounded-xl border border-outline-variant shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-xs font-medium text-on-surface-variant">Ready / Delivered</span>
            <span className="p-1.5 rounded-lg bg-secondary-container text-on-secondary-container">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <div className="my-3">
            <h2 className="text-2xl font-semibold text-on-surface tabular-nums">
              {kpis.completed} Garments
            </h2>
            <p className="text-xs text-on-surface-variant mt-1">
              In selected period ({dateRange})
            </p>
          </div>
          <div className="w-full bg-surface-container h-1.5 rounded-full overflow-hidden">
            <div className="bg-primary h-full w-4/5" />
          </div>
        </div>

        <div className="bg-surface-container-lowest p-5 rounded-xl border border-outline-variant shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-xs font-medium text-on-surface-variant">Active Pipeline</span>
            <span className="p-1.5 rounded-lg bg-surface-container-high text-on-surface">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div className="my-3">
            <h2 className="text-2xl font-semibold text-on-surface tabular-nums">
              {kpis.inProgress} Commissions
            </h2>
            <p className="text-xs text-on-surface-variant mt-1">
              Across cutting, stitching &amp; fitting
            </p>
          </div>
          <div className="w-full bg-surface-container h-1.5 rounded-full overflow-hidden">
            <div className="bg-secondary h-full w-3/5" />
          </div>
        </div>

        <div className="bg-surface-container-lowest p-5 rounded-xl border border-outline-variant shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-xs font-medium text-on-surface-variant">Average Order Value</span>
            <span className="p-1.5 rounded-lg bg-secondary-container text-on-secondary-container">
              <Wallet className="w-4 h-4" />
            </span>
          </div>
          <div className="my-3">
            <h2 className="text-2xl font-semibold text-on-surface tabular-nums">
              {formatCurrency(kpis.avgOrderValue)}
            </h2>
            <p className="text-xs text-on-tertiary-container font-medium mt-1">
              Bespoke atelier average
            </p>
          </div>
          <div className="w-full bg-surface-container h-1.5 rounded-full overflow-hidden">
            <div className="bg-primary h-full w-2/3" />
          </div>
        </div>
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-surface-container-lowest p-5 rounded-xl border border-outline-variant shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-center mb-4">
            <div>
              <h3 className="text-base font-semibold text-on-surface flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-primary" />
                <span>Revenue &amp; Collections Trend</span>
              </h3>
              <p className="text-xs text-on-surface-variant">
                Breakdown of bespoke tailoring commissions ({dateRange})
              </p>
            </div>
          </div>

          <div className="h-56 w-full flex items-end justify-between gap-4 pt-8 px-3 border-b border-outline-variant">
            {chartBars.map((bar) => (
              <div
                key={bar.label}
                className="flex-1 flex flex-col items-center gap-2 h-full justify-end group"
              >
                <span className="text-[11px] font-medium text-on-surface-variant opacity-0 group-hover:opacity-100 transition-opacity tabular-nums">
                  {formatCurrency(bar.revenue)}
                </span>
                <div
                  className={`w-full rounded-t transition-all ${
                    bar.highlight
                      ? 'bg-primary shadow-sm'
                      : 'bg-primary-container/80 group-hover:bg-primary'
                  }`}
                  style={{ height: `${bar.pct}%` }}
                />
                <span
                  className={`text-xs pb-1 ${
                    bar.highlight ? 'font-semibold text-primary' : 'text-on-surface-variant'
                  }`}
                >
                  {bar.label}
                </span>
              </div>
            ))}
          </div>

          <div className="flex justify-between items-center mt-3 text-xs text-on-surface-variant">
            <span>Hover bars to inspect period commission totals</span>
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-primary-container" />
                Standard
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-primary" />
                Current Peak
              </span>
            </div>
          </div>
        </div>

        <div className="bg-surface-container-lowest p-5 rounded-xl border border-outline-variant shadow-sm flex flex-col justify-between">
          <div>
            <h3 className="text-base font-semibold text-on-surface mb-1">Garment Distribution</h3>
            <p className="text-xs text-on-surface-variant mb-5">
              Categories by active order volume
            </p>
            {garmentDistribution.length === 0 ? (
              <p className="text-xs text-on-surface-variant py-8 text-center">
                No orders in selected period.
              </p>
            ) : (
              <div className="space-y-4">
                {garmentDistribution.map((item, idx) => (
                  <div key={item.label}>
                    <div className="flex justify-between text-xs mb-1.5">
                      <span className="font-medium text-on-surface">{item.label}</span>
                      <span className="text-on-surface-variant tabular-nums">{item.pct}%</span>
                    </div>
                    <div className="w-full bg-surface-container h-2 rounded-full overflow-hidden">
                      <div
                        className={`h-full ${
                          idx === 0 ? 'bg-primary' : idx === 1 ? 'bg-secondary' : 'bg-primary-container'
                        }`}
                        style={{ width: `${item.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="pt-3 border-t border-outline-variant mt-5 flex justify-between items-center text-xs text-on-surface-variant">
            <span>Reconciled live from orders</span>
            <span className="font-semibold text-on-surface tabular-nums">
              {scopedOrders.length} records
            </span>
          </div>
        </div>
      </div>

      {/* Detailed Ledger Table */}
      <div className="bg-surface-container-lowest rounded-xl border border-outline-variant shadow-sm overflow-hidden">
        <div className="p-4 border-b border-outline-variant flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div>
            <h3 className="text-base font-semibold text-on-surface">{category} Ledger</h3>
            <p className="text-xs text-on-surface-variant">
              Itemized records reconciled for {dateRange}
            </p>
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-52">
              <Search className="w-3.5 h-3.5 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter ledger..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-outline-variant bg-surface-container-low text-xs text-on-surface"
              />
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-outline-variant text-on-surface text-xs font-semibold hover:bg-surface-container whitespace-nowrap"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          {category === 'Employee Workload' ? (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant text-xs text-on-surface-variant uppercase">
                  <th className="p-3.5 font-semibold">Staff Member</th>
                  <th className="p-3.5 font-semibold">Role</th>
                  <th className="p-3.5 font-semibold">Specialty</th>
                  <th className="p-3.5 font-semibold text-right">Assigned Tasks</th>
                  <th className="p-3.5 font-semibold text-right">Completed This Week</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/60 text-sm text-on-surface">
                {staff.map((member) => (
                  <tr key={member.id} className="hover:bg-surface-container-low/50">
                    <td className="p-3.5 font-semibold">{member.name}</td>
                    <td className="p-3.5 text-on-surface-variant">{member.role}</td>
                    <td className="p-3.5">{member.specialty}</td>
                    <td className="p-3.5 text-right tabular-nums">
                      {tasks.filter((tk) => tk.assigneeId === member.id).length}
                    </td>
                    <td className="p-3.5 text-right font-semibold tabular-nums">
                      {member.completedThisWeek}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : category === 'Inventory Usage' ? (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant text-xs text-on-surface-variant uppercase">
                  <th className="p-3.5 font-semibold">SKU</th>
                  <th className="p-3.5 font-semibold">Material</th>
                  <th className="p-3.5 font-semibold">Category</th>
                  <th className="p-3.5 font-semibold text-right">Current Balance</th>
                  <th className="p-3.5 font-semibold text-right">Asset Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/60 text-sm text-on-surface">
                {inventory.map((m) => (
                  <tr key={m.id} className="hover:bg-surface-container-low/50">
                    <td className="p-3.5 font-mono text-xs text-primary font-semibold">{m.sku}</td>
                    <td className="p-3.5 font-semibold">{m.name}</td>
                    <td className="p-3.5 text-on-surface-variant">{m.category}</td>
                    <td className="p-3.5 text-right tabular-nums">
                      {m.stockBalance} {m.unit}
                    </td>
                    <td className="p-3.5 text-right font-semibold tabular-nums">
                      {formatCurrency(m.stockBalance * m.unitCost)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant text-xs text-on-surface-variant uppercase">
                  <th className="p-3.5 font-semibold">Order ID</th>
                  <th className="p-3.5 font-semibold">Client Name</th>
                  <th className="p-3.5 font-semibold">Garment Type</th>
                  <th className="p-3.5 font-semibold">Stage</th>
                  <th className="p-3.5 font-semibold text-right">Agreed Price</th>
                  <th className="p-3.5 font-semibold text-right">Balance Due</th>
                  <th className="p-3.5 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/60 text-sm text-on-surface">
                {scopedOrders.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-on-surface-variant">
                      No orders exist for the selected period and filter criteria.
                    </td>
                  </tr>
                ) : (
                  scopedOrders.map((order) => {
                    const cust = customers.find((c) => c.id === order.customerId);
                    const bal = getOrderBalanceDue(order.id);
                    return (
                      <tr key={order.id} className="hover:bg-surface-container-low/50">
                        <td className="p-3.5 font-mono font-semibold text-primary">
                          {order.orderNumber}
                        </td>
                        <td className="p-3.5 font-medium">{cust?.name || 'Client'}</td>
                        <td className="p-3.5">{order.garmentCategory}</td>
                        <td className="p-3.5">
                          <StageLabel stage={order.stage} />
                        </td>
                        <td className="p-3.5 text-right font-semibold tabular-nums">
                          {formatCurrency(order.agreedPrice)}
                        </td>
                        <td
                          className={`p-3.5 text-right tabular-nums ${
                            bal > 0 ? 'text-error font-medium' : 'text-on-surface-variant'
                          }`}
                        >
                          {formatCurrency(bal)}
                        </td>
                        <td className="p-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedOrderIdForDrawer(order.id)}
                            className="p-1.5 text-on-surface-variant hover:text-on-surface rounded hover:bg-surface-variant"
                            title="Inspect Order"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
