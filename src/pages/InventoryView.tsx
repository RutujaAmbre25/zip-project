import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  ClipboardList,
  Edit3,
  History,
  Plus,
  Search,
} from 'lucide-react';
import { useAtelier } from '../context/AtelierContext';
import { MaterialCategory, MaterialItem, MovementType } from '../types/atelier';
import { Modal } from '../components/ui/Common';

type StockStatus = 'In Stock' | 'Low Stock' | 'Out of Stock';

function getStockStatus(item: MaterialItem): StockStatus {
  if (item.stockBalance <= 0) return 'Out of Stock';
  if (item.stockBalance <= item.lowStockThreshold) return 'Low Stock';
  return 'In Stock';
}

export const InventoryView: React.FC = () => {
  const {
    inventory,
    movements,
    orders,
    formatCurrency,
    addMaterialItem,
    recordStockMovement,
    reorderLowStockAll,
    canPerform,
    t,
  } = useAtelier();

  const canManage = canPerform('manage_inventory') || canPerform('edit_orders');

  const [categoryFilter, setCategoryFilter] = useState<'ALL' | MaterialCategory>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | StockStatus>('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 5;

  // Add Material modal
  const [addOpen, setAddOpen] = useState(false);
  const [newSku, setNewSku] = useState('');
  const [newName, setNewName] = useState('');
  const [newCat, setNewCat] = useState<MaterialCategory>('Fabric');
  const [newStock, setNewStock] = useState('25');
  const [newUnit, setNewUnit] = useState<MaterialItem['unit']>('meters');
  const [newCost, setNewCost] = useState('32');
  const [newThreshold, setNewThreshold] = useState('10');
  const [addError, setAddError] = useState('');

  // Stock Movement modal
  const [moveItem, setMoveItem] = useState<MaterialItem | null>(null);
  const [moveType, setMoveType] = useState<MovementType>('Receipt');
  const [moveQty, setMoveQty] = useState('10');
  const [moveOrderNumber, setMoveOrderNumber] = useState('');
  const [moveReason, setMoveReason] = useState('');
  const [allowOverride, setAllowOverride] = useState(false);
  const [moveError, setMoveError] = useState('');

  // History modal
  const [historyMaterialId, setHistoryMaterialId] = useState<string | null>(null);
  const [allHistoryOpen, setAllHistoryOpen] = useState(false);

  const lowStockItems = useMemo(
    () => inventory.filter((m) => m.stockBalance <= m.lowStockThreshold),
    [inventory]
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inventory.filter((item) => {
      if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
      if (statusFilter !== 'ALL' && getStockStatus(item) !== statusFilter) return false;
      if (!q) return true;
      return (
        item.sku.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [inventory, categoryFilter, statusFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedItems = filteredItems.slice((safePage - 1) * pageSize, safePage * pageSize);

  const openMovementModal = (item: MaterialItem, type: MovementType) => {
    setMoveItem(item);
    setMoveType(type);
    setMoveQty(type === 'Receipt' ? '15' : '2.5');
    setMoveOrderNumber('');
    setMoveReason(
      type === 'Receipt'
        ? 'Supplier delivery received'
        : type === 'Consumption'
        ? 'Cut for garment production'
        : 'Physical stock count adjustment'
    );
    setAllowOverride(false);
    setMoveError('');
  };

  const handleAddMaterial = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addMaterialItem({
      sku: newSku,
      name: newName,
      category: newCat,
      stockBalance: Number(newStock) || 0,
      unit: newUnit,
      unitCost: Number(newCost) || 0,
      lowStockThreshold: Number(newThreshold) || 5,
    });
    if (!res.ok) {
      setAddError(res.error || 'Could not create material item.');
      return;
    }
    setAddOpen(false);
    setNewSku('');
    setNewName('');
    setAddError('');
  };

  const handleRecordMovement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveItem) return;
    const res = recordStockMovement({
      materialId: moveItem.id,
      type: moveType,
      quantity: Number(moveQty) || 0,
      reason: moveReason,
      orderNumber: moveOrderNumber || undefined,
      allowNegativeOverride: allowOverride,
    });
    if (!res.ok) {
      setMoveError(res.error || 'Could not record stock movement.');
      return;
    }
    setMoveItem(null);
  };

  const visibleMovements = useMemo(() => {
    if (historyMaterialId) {
      return movements.filter((m) => m.materialId === historyMaterialId);
    }
    return movements;
  }, [movements, historyMaterialId]);

  const catStyle: Record<MaterialCategory, string> = {
    Fabric: 'bg-secondary-container text-on-secondary-container',
    Lining: 'bg-primary-fixed text-on-primary-fixed',
    Trims: 'bg-surface-variant text-on-surface-variant',
    Accessories: 'bg-secondary-container text-on-secondary-container',
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-on-surface">{t.headers.inventory.title}</h1>
          <p className="text-sm text-on-surface-variant">{t.headers.inventory.subtitle}</p>
        </div>
        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => {
              setHistoryMaterialId(null);
              setAllHistoryOpen(true);
            }}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-outline-variant bg-surface-container-lowest text-sm font-medium text-on-surface hover:bg-surface-container-low whitespace-nowrap"
          >
            <History className="w-4 h-4" />
            <span>Movements Log</span>
          </button>
          {canManage && (
            <button
              type="button"
              onClick={() => {
                setAddError('');
                setAddOpen(true);
              }}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-on-primary text-sm font-semibold hover:opacity-95 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{t.common.addMaterial}</span>
            </button>
          )}
        </div>
      </div>

      {/* Low Stock & Out of Stock Alerts Banner */}
      {lowStockItems.length > 0 && (
        <div className="bg-error-container border border-error/20 p-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-error shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-semibold text-on-error-container">
                Low Stock & Out of Stock Alerts
              </h2>
              <p className="text-xs text-on-error-container/90 mt-0.5">
                {lowStockItems.length} {lowStockItems.length === 1 ? 'material requires' : 'materials require'}{' '}
                replenishment ({lowStockItems.map((i) => i.name).join(', ')}) to avoid production bottlenecks.
              </p>
            </div>
          </div>
          {canManage && (
            <button
              type="button"
              onClick={reorderLowStockAll}
              className="bg-error text-on-error px-4 py-2 rounded-lg text-xs font-semibold hover:opacity-90 whitespace-nowrap self-start sm:self-auto"
            >
              Reorder All
            </button>
          )}
        </div>
      )}

      {/* Filters Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search SKU or material..."
              className="pl-9 pr-3 py-2 bg-surface-container-lowest border border-outline-variant rounded-lg text-sm text-on-surface focus:outline-none focus:border-primary w-60"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value as 'ALL' | MaterialCategory);
              setPage(1);
            }}
            className="bg-surface-container-lowest border border-outline-variant rounded-lg px-3 py-2 text-sm text-on-surface"
          >
            <option value="ALL">All Categories</option>
            <option value="Fabric">Fabric</option>
            <option value="Lining">Lining</option>
            <option value="Trims">Trims</option>
            <option value="Accessories">Accessories</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'ALL' | StockStatus);
              setPage(1);
            }}
            className="bg-surface-container-lowest border border-outline-variant rounded-lg px-3 py-2 text-sm text-on-surface"
          >
            <option value="ALL">All Statuses</option>
            <option value="In Stock">In Stock</option>
            <option value="Low Stock">Low Stock</option>
            <option value="Out of Stock">Out of Stock</option>
          </select>
        </div>

        <div className="text-xs text-on-surface-variant tabular-nums">
          Total Catalogue Value:{' '}
          <span className="font-semibold text-on-surface">
            {formatCurrency(
              inventory.reduce((sum, item) => sum + item.stockBalance * item.unitCost, 0)
            )}
          </span>
        </div>
      </div>

      {/* Inventory Table */}
      <div className="bg-surface-container-lowest border border-outline-variant rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-outline-variant bg-surface-container-low text-on-surface-variant text-xs uppercase tracking-wider">
                <th className="p-4 font-semibold">Material ID</th>
                <th className="p-4 font-semibold">Item Name</th>
                <th className="p-4 font-semibold">Category</th>
                <th className="p-4 font-semibold text-right">Current Stock Balance</th>
                <th className="p-4 font-semibold">Unit</th>
                <th className="p-4 font-semibold text-right">Unit Cost</th>
                <th className="p-4 font-semibold">Status</th>
                <th className="p-4 font-semibold text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/60 text-sm text-on-surface">
              {pagedItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-on-surface-variant">
                    No materials match your search criteria.
                  </td>
                </tr>
              ) : (
                pagedItems.map((item) => {
                  const status = getStockStatus(item);
                  const statusBadge =
                    status === 'In Stock'
                      ? 'bg-tertiary-fixed text-on-tertiary-fixed'
                      : status === 'Low Stock'
                      ? 'bg-error-container text-on-error-container'
                      : 'bg-surface-variant text-on-surface-variant';
                  const dotColor =
                    status === 'In Stock'
                      ? 'bg-on-tertiary-fixed'
                      : status === 'Low Stock'
                      ? 'bg-error'
                      : 'bg-outline';

                  return (
                    <tr key={item.id} className="hover:bg-surface-container-low/50 transition-colors">
                      <td className="p-4 font-mono text-xs text-on-surface-variant font-semibold">
                        {item.sku}
                      </td>
                      <td className="p-4 font-semibold text-on-surface">{item.name}</td>
                      <td className="p-4">
                        <span
                          className={`px-2.5 py-0.5 rounded-md text-xs font-medium ${catStyle[item.category]}`}
                        >
                          {item.category}
                        </span>
                      </td>
                      <td
                        className={`p-4 text-right font-semibold tabular-nums ${
                          status !== 'In Stock' ? 'text-error' : 'text-on-surface'
                        }`}
                      >
                        {item.stockBalance}
                      </td>
                      <td className="p-4 text-on-surface-variant">{item.unit}</td>
                      <td className="p-4 text-right tabular-nums">{formatCurrency(item.unitCost)}</td>
                      <td className="p-4">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-semibold ${statusBadge}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
                          {status}
                        </span>
                      </td>
                      <td className="p-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          {canManage && (
                            <>
                              <button
                                type="button"
                                onClick={() => openMovementModal(item, 'Receipt')}
                                className="p-1.5 hover:bg-surface-variant rounded-lg text-on-surface-variant hover:text-primary"
                                title="Receive Stock"
                              >
                                <ArrowDownToLine className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openMovementModal(item, 'Consumption')}
                                className="p-1.5 hover:bg-surface-variant rounded-lg text-on-surface-variant hover:text-primary"
                                title="Record Consumption"
                              >
                                <ArrowUpFromLine className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openMovementModal(item, 'Adjustment')}
                                className="p-1.5 hover:bg-surface-variant rounded-lg text-on-surface-variant hover:text-primary"
                                title="Adjust Stock"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setHistoryMaterialId(item.id);
                              setAllHistoryOpen(true);
                            }}
                            className="p-1.5 hover:bg-surface-variant rounded-lg text-on-surface-variant hover:text-primary"
                            title="Movement History"
                          >
                            <ClipboardList className="w-4 h-4" />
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
        <div className="px-4 py-3 bg-surface-container-low/40 border-t border-outline-variant flex items-center justify-between text-xs text-on-surface-variant">
          <span className="tabular-nums">
            Showing {filteredItems.length === 0 ? 0 : (safePage - 1) * pageSize + 1}-
            {Math.min(safePage * pageSize, filteredItems.length)} of {filteredItems.length} inventory
            items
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

      {/* Add Material Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add Fabric or Material Item"
        subtitle="Unique SKU is enforced within the atelier catalogue."
      >
        <form onSubmit={handleAddMaterial} className="space-y-4">
          {addError && (
            <div className="p-3 rounded-lg bg-error-container text-on-error-container text-xs font-medium">
              {addError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                Material SKU *
              </label>
              <input
                type="text"
                required
                value={newSku}
                onChange={(e) => setNewSku(e.target.value)}
                placeholder="MAT-1031"
                className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-sm text-on-surface font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                Category *
              </label>
              <select
                value={newCat}
                onChange={(e) => setNewCat(e.target.value as MaterialCategory)}
                className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-sm text-on-surface"
              >
                <option value="Fabric">Fabric</option>
                <option value="Lining">Lining</option>
                <option value="Trims">Trims</option>
                <option value="Accessories">Accessories</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-on-surface-variant mb-1">
              Material Name *
            </label>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g., Belgian Flax Linen (Ivory)"
              className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-sm text-on-surface"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                Initial Stock
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                required
                value={newStock}
                onChange={(e) => setNewStock(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-sm text-on-surface tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                Unit
              </label>
              <select
                value={newUnit}
                onChange={(e) => setNewUnit(e.target.value as MaterialItem['unit'])}
                className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-sm text-on-surface"
              >
                <option value="meters">meters</option>
                <option value="yards">yards</option>
                <option value="pcs">pcs</option>
                <option value="spools">spools</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                Unit Cost
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                required
                value={newCost}
                onChange={(e) => setNewCost(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-sm text-on-surface tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                Low Threshold
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                required
                value={newThreshold}
                onChange={(e) => setNewThreshold(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-sm text-on-surface tabular-nums"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-outline-variant">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="px-4 py-2 rounded-lg border border-outline-variant text-sm font-medium text-on-surface"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-primary text-on-primary text-sm font-semibold"
            >
              Create Material
            </button>
          </div>
        </form>
      </Modal>

      {/* Stock Movement Modal (FR-INV-02/03/05) */}
      <Modal
        open={Boolean(moveItem)}
        onClose={() => setMoveItem(null)}
        title={moveItem ? `${moveType} · ${moveItem.name}` : 'Stock Movement'}
        subtitle={
          moveItem
            ? `SKU: ${moveItem.sku} · Current Balance: ${moveItem.stockBalance} ${moveItem.unit}`
            : ''
        }
      >
        <form onSubmit={handleRecordMovement} className="space-y-4">
          {moveError && (
            <div className="p-3 rounded-lg bg-error-container text-on-error-container text-xs font-medium">
              {moveError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                Movement Type
              </label>
              <select
                value={moveType}
                onChange={(e) => setMoveType(e.target.value as MovementType)}
                className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-sm text-on-surface"
              >
                <option value="Receipt">Receipt (+)</option>
                <option value="Consumption">Consumption (-)</option>
                <option value="Adjustment">Adjustment (+)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                Quantity ({moveItem?.unit}) *
              </label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                required
                value={moveQty}
                onChange={(e) => setMoveQty(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-sm text-on-surface tabular-nums"
              />
            </div>
          </div>

          {moveType === 'Consumption' && (
            <div>
              <label className="block text-xs font-semibold text-on-surface-variant mb-1">
                Associate with Order # (Optional)
              </label>
              <select
                value={moveOrderNumber}
                onChange={(e) => setMoveOrderNumber(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-sm text-on-surface"
              >
                <option value="">-- Not tied to specific order --</option>
                {orders.map((o) => (
                  <option key={o.id} value={o.orderNumber}>
                    {o.orderNumber} · {o.garmentCategory}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-on-surface-variant mb-1">
              Reason / Supplier Reference *
            </label>
            <input
              type="text"
              required
              value={moveReason}
              onChange={(e) => setMoveReason(e.target.value)}
              placeholder="e.g., Cut for #SE-1094 or Bolt replenishment"
              className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-sm text-on-surface"
            />
          </div>

          {moveType === 'Consumption' && canPerform('manage_inventory') && (
            <label className="flex items-center gap-2 text-xs text-on-surface-variant cursor-pointer">
              <input
                type="checkbox"
                checked={allowOverride}
                onChange={(e) => setAllowOverride(e.target.checked)}
                className="rounded border-outline-variant"
              />
              <span>Authorize negative balance override (logged to audit trail)</span>
            </label>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-outline-variant">
            <button
              type="button"
              onClick={() => setMoveItem(null)}
              className="px-4 py-2 rounded-lg border border-outline-variant text-sm font-medium text-on-surface"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-primary text-on-primary text-sm font-semibold"
            >
              Record Movement
            </button>
          </div>
        </form>
      </Modal>

      {/* Stock Movement History Modal */}
      <Modal
        open={allHistoryOpen}
        onClose={() => setAllHistoryOpen(false)}
        title="Stock Movement History"
        subtitle="Append-only inventory audit ledger across receipts, order consumptions, and adjustments."
        maxWidth="max-w-2xl"
      >
        <div className="space-y-3">
          {visibleMovements.length === 0 ? (
            <p className="text-sm text-on-surface-variant text-center py-6">
              No movements recorded yet for this selection.
            </p>
          ) : (
            visibleMovements.map((mov) => (
              <div
                key={mov.id}
                className="p-3 rounded-lg border border-outline-variant bg-surface-container-low flex items-start justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-on-surface">
                      {mov.materialName}
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded bg-surface-variant text-on-surface font-medium">
                      {mov.type}
                    </span>
                    {mov.orderNumber && (
                      <span className="text-xs font-mono text-primary font-semibold">
                        {mov.orderNumber}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-on-surface-variant mt-0.5">{mov.reason}</p>
                  <p className="text-[11px] text-on-surface-variant mt-1 tabular-nums">
                    {mov.actor} · {mov.timestamp}
                  </p>
                </div>
                <div className="text-right shrink-0 tabular-nums">
                  <div
                    className={`text-sm font-semibold ${
                      mov.quantityDelta >= 0 ? 'text-on-tertiary-container' : 'text-error'
                    }`}
                  >
                    {mov.quantityDelta >= 0 ? `+${mov.quantityDelta}` : mov.quantityDelta}
                  </div>
                  <div className="text-[11px] text-on-surface-variant">
                    {mov.previousBalance} → {mov.newBalance}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </Modal>
    </div>
  );
};
