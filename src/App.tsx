/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AtelierProvider, useAtelier } from './context/AtelierContext';
import { Sidebar } from './components/layout/Sidebar';
import { TopBar } from './components/layout/TopBar';
import { AuthView } from './pages/AuthView';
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
  const { activeTab, setActiveTab, updateSettings } = useAtelier();
  const { membership, tenant, canAccessTab } = useAuth();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Sync authenticated tenant profile & preferences into the shared workspace context.
  useEffect(() => {
    if (!tenant) return;
    updateSettings({
      shopName: tenant.shopName,
      shopSubtitle: tenant.shopSubtitle,
      phone: tenant.phone,
      email: tenant.email,
      address: tenant.address,
      currency: tenant.currency,
      timeZone: tenant.timeZone,
      defaultUnit: tenant.defaultUnit,
      language: tenant.language,
      reminderLeadDays: tenant.reminderLeadDays,
      allowOverpayment: tenant.allowOverpayment,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenant]);

  // Redirect away from tabs restricted for the authenticated user's role.
  useEffect(() => {
    if (membership && !canAccessTab(activeTab)) {
      setActiveTab(membership.role === 'Worker' ? 'workboard' : 'dashboard');
    }
  }, [membership, activeTab, canAccessTab, setActiveTab]);

  const roleLabel = membership?.role || 'Staff';

  const renderActivePage = () => {
    if (!canAccessTab(activeTab)) {
      return (
        <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-8 text-center space-y-3 max-w-md mx-auto mt-10">
          <h2 className="text-lg font-semibold text-on-surface">Access Restricted</h2>
          <p className="text-sm text-on-surface-variant">
            Your current role ({roleLabel}) does not include permission for this section.
          </p>
          <button
            type="button"
            onClick={() => setActiveTab(roleLabel === 'Worker' ? 'workboard' : 'dashboard')}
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

const AuthGate: React.FC = () => {
  const { loading, isAuthenticated } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-background text-on-surface flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-on-surface-variant">Verifying session...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <AuthView />;
  }

  return (
    <AtelierProvider>
      <AtelierShell />
    </AtelierProvider>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <AuthGate />
    </AuthProvider>
  );
}
