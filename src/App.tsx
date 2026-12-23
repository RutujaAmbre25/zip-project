/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { AtelierProvider, useAtelier } from './context/AtelierContext';
import { Sidebar } from './components/layout/Sidebar';
import { TopBar } from './components/layout/TopBar';
import { DashboardView } from './pages/DashboardView';
import { CustomersView } from './pages/CustomersView';
import { OrdersView } from './pages/OrdersView';
import { WorkboardView } from './pages/WorkboardView';
import { InventoryView } from './pages/InventoryView';
import { PaymentsView } from './pages/PaymentsView';
import { DeliveriesView } from './pages/DeliveriesView';
import { ReportsView } from './pages/ReportsView';
import { SettingsView } from './pages/SettingsView';
import {
  NewCustomerModal,
  NewOrderModal,
  OrderDetailDrawer,
  PrintableReceiptModal,
  RecordPaymentModal,
} from './components/modals/QuickModals';

const AtelierShell: React.FC = () => {
  const { activeTab, canAccessTab, setActiveTab, activeStaff } = useAtelier();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const renderActivePage = () => {
    if (!canAccessTab(activeTab)) {
      return (
        <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-8 text-center space-y-3 max-w-md mx-auto mt-10">
          <h2 className="text-lg font-semibold text-on-surface">Access Restricted</h2>
          <p className="text-sm text-on-surface-variant">
            Your current role ({activeStaff.role}) does not include permission for this section.
          </p>
          <button
            type="button"
            onClick={() => setActiveTab(activeStaff.role === 'Worker' ? 'workboard' : 'dashboard')}
            className="px-4 py-2 rounded-lg bg-primary text-on-primary text-sm font-semibold"
          >
            Return to Permitted Workspace
          </button>
        </div>
      );
    }

    switch (activeTab) {
      case 'dashboard':
        return <DashboardView />;
      case 'customers':
        return <CustomersView />;
      case 'orders':
        return <OrdersView />;
      case 'workboard':
        return <WorkboardView />;
      case 'inventory':
        return <InventoryView />;
      case 'payments':
        return <PaymentsView />;
      case 'deliveries':
        return <DeliveriesView />;
      case 'reports':
        return <ReportsView />;
      case 'settings':
        return <SettingsView />;
      default:
        return <DashboardView />;
    }
  };

  return (
    <div className="min-h-screen bg-background text-on-surface flex">
      <Sidebar mobileOpen={mobileNavOpen} onCloseMobile={() => setMobileNavOpen(false)} />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar onOpenMobileNav={() => setMobileNavOpen(true)} />

        <main className="flex-1 p-5 md:p-6 max-w-7xl w-full mx-auto">
          {renderActivePage()}
        </main>

        <footer className="w-full py-4 px-6 text-center text-xs text-on-surface-variant border-t border-outline-variant mt-auto no-print">
          StitchPro Atelier Management Suite · Precision Bespoke Tailoring &amp; Boutique Operations
        </footer>
      </div>

      {/* Global Interactive Modals & Drawers */}
      <NewCustomerModal />
      <NewOrderModal />
      <RecordPaymentModal />
      <OrderDetailDrawer />
      <PrintableReceiptModal />
    </div>
  );
};

export default function App() {
  return (
    <AtelierProvider>
      <AtelierShell />
    </AtelierProvider>
  );
}
