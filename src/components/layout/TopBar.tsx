import React, { useMemo, useState } from 'react';
import { Bell, Check, Globe, Menu, Moon, Search, Sun } from 'lucide-react';
import { authApi } from '../../api/auth';
import { TODAY_ISO } from '../../data/seedData';
import { useAuth } from '../../context/AuthContext';
import { useAtelier } from '../../context/AtelierContext';
import { LanguageCode } from '../../types/atelier';

const LANGUAGES: { code: LanguageCode; label: string }[] = [
  { code: 'en', label: 'EN' },
  { code: 'es', label: 'ES' },
  { code: 'fr', label: 'FR' },
  { code: 'hi', label: 'HI' },
  { code: 'mr', label: 'MR' },
];

export const TopBar: React.FC<{ onOpenMobileNav: () => void }> = ({ onOpenMobileNav }) => {
  const {
    activeTab,
    globalSearch,
    setGlobalSearch,
    orders,
    customers,
    dismissedReminderIds,
    dismissReminder,
    setSelectedOrderIdForDrawer,
    setActiveTab,
    settings,
    updateSettings,
    t,
  } = useAtelier();
  const { membership, tenant, hasPermission, applyTenantUpdate } = useAuth();

  const handleLanguageChange = async (language: LanguageCode) => {
    updateSettings({ language });
    if (hasPermission('manage_shop')) {
      try {
        const updated = await authApi.updateTenant({ language });
        applyTenantUpdate(updated);
      } catch {
        // Local UI language still updates; SettingsView displays explicit error feedback.
      }
    }
  };

  const [notifOpen, setNotifOpen] = useState(false);

  const reminders = useMemo(() => {
    return orders
      .filter(
        (o) =>
          o.stage !== 'Delivered' &&
          o.stage !== 'Cancelled' &&
          o.promisedDate <= TODAY_ISO &&
          !dismissedReminderIds.includes(o.id)
      )
      .map((o) => {
        const cust = customers.find((c) => c.id === o.customerId);
        const isOverdue = o.promisedDate < TODAY_ISO;
        return {
          id: o.id,
          orderNumber: o.orderNumber,
          garment: o.garmentCategory,
          customerName: cust?.name || 'Client',
          isOverdue,
          dueLabel: isOverdue ? `Overdue (${o.promisedDate})` : `Due Today, ${o.promisedTimeLabel || '4:00 PM'}`,
        };
      });
  }, [orders, customers, dismissedReminderIds]);

  const quickSearchMatches = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return [];
    const matchedOrders = orders
      .filter((o) => {
        const cust = customers.find((c) => c.id === o.customerId);
        return (
          o.orderNumber.toLowerCase().includes(q) ||
          o.garmentCategory.toLowerCase().includes(q) ||
          (cust && cust.name.toLowerCase().includes(q))
        );
      })
      .slice(0, 4)
      .map((o) => ({
        kind: 'Order' as const,
        id: o.id,
        label: `${o.orderNumber} · ${o.garmentCategory}`,
        sub: customers.find((c) => c.id === o.customerId)?.name || '',
      }));

    const matchedCustomers = customers
      .filter(
        (c) =>
          !c.archived &&
          (c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q))
      )
      .slice(0, 3)
      .map((c) => ({
        kind: 'Customer' as const,
        id: c.id,
        label: c.name,
        sub: c.phone,
      }));

    return [...matchedOrders, ...matchedCustomers];
  }, [globalSearch, orders, customers]);

  return (
    <header className="flex justify-between items-center w-full px-6 py-3.5 bg-surface border-b border-outline-variant sticky top-0 z-30 no-print">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileNav}
          className="md:hidden p-2 rounded-lg text-on-surface hover:bg-surface-variant"
          aria-label="Open menu"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="min-w-0">
          <span className="text-lg font-semibold text-on-surface truncate block">
            {activeTab === 'dashboard' ? tenant?.shopName || 'StitchEase' : t.nav[activeTab]}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        {/* Global Search */}
        <div className="relative hidden sm:block w-72">
          <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={globalSearch}
            onChange={(e) => setGlobalSearch(e.target.value)}
            placeholder={t.common.searchPlaceholder}
            className="w-full pl-9 pr-4 py-2 bg-surface-container-low border border-outline-variant rounded-xl text-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
          />
          {quickSearchMatches.length > 0 && (
            <div className="absolute left-0 right-0 mt-1.5 bg-surface-container-lowest border border-outline-variant rounded-xl shadow-lg overflow-hidden z-40">
              {quickSearchMatches.map((m) => (
                <button
                  key={`${m.kind}-${m.id}`}
                  type="button"
                  onClick={() => {
                    if (m.kind === 'Order') {
                      setSelectedOrderIdForDrawer(m.id);
                    } else {
                      setActiveTab('customers');
                    }
                    setGlobalSearch('');
                  }}
                  className="w-full px-3.5 py-2.5 text-left hover:bg-surface-container-low flex items-center justify-between border-b last:border-b-0 border-outline-variant/40"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-on-surface truncate">{m.label}</div>
                    <div className="text-xs text-on-surface-variant truncate">{m.sub}</div>
                  </div>
                  <span className="text-[11px] font-medium text-on-surface-variant ml-2 shrink-0">
                    {m.kind}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Language Selector */}
        <div className="hidden lg:flex items-center gap-1 bg-surface-container-low border border-outline-variant rounded-xl px-2 py-1">
          <Globe className="w-3.5 h-3.5 text-on-surface-variant" />
          <select
            value={settings.language}
            onChange={(e) => {
              void handleLanguageChange(e.target.value as LanguageCode);
            }}
            aria-label="Interface language"
            className="bg-transparent text-xs font-medium text-on-surface focus:outline-none cursor-pointer pr-1"
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code} className="bg-surface text-on-surface">
                {l.label}
              </option>
            ))}
          </select>
        </div>

        {/* Theme Switch */}
        <button
          type="button"
          onClick={() => updateSettings({ darkMode: !settings.darkMode })}
          className="p-2 rounded-xl bg-surface-container-low hover:bg-surface-container text-on-surface transition-colors"
          title={settings.darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          aria-label="Toggle color theme"
        >
          {settings.darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        {/* Notifications / In-App Reminders */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((v) => !v)}
            className="p-2 rounded-xl bg-surface-container-low hover:bg-surface-container text-on-surface relative transition-colors"
            aria-label="In-app delivery reminders"
          >
            <Bell className="w-4 h-4" />
            {reminders.length > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-error text-on-error text-[10px] font-bold flex items-center justify-center tabular-nums">
                {reminders.length}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 bg-surface-container-lowest border border-outline-variant rounded-xl shadow-xl z-40 overflow-hidden">
              <div className="px-4 py-3 border-b border-outline-variant bg-surface-container-low flex items-center justify-between">
                <span className="text-sm font-semibold text-on-surface">{t.common.reminders}</span>
                <span className="text-xs text-on-surface-variant tabular-nums">
                  {reminders.length} pending
                </span>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-outline-variant/40">
                {reminders.length === 0 ? (
                  <div className="p-4 text-xs text-on-surface-variant text-center">
                    {t.common.noNotifications}
                  </div>
                ) : (
                  reminders.map((r) => (
                    <div key={r.id} className="p-3.5 flex items-start justify-between gap-2 hover:bg-surface-container-low/50">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedOrderIdForDrawer(r.id);
                          setNotifOpen(false);
                        }}
                        className="text-left flex-1 min-w-0"
                      >
                        <div className="text-xs font-semibold text-on-surface truncate">
                          {r.orderNumber} · {r.garment}
                        </div>
                        <div className="text-xs text-on-surface-variant truncate">
                          {r.customerName}
                        </div>
                        <div
                          className={`text-[11px] font-medium mt-0.5 ${
                            r.isOverdue ? 'text-error' : 'text-on-tertiary-container'
                          }`}
                        >
                          {r.dueLabel}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => dismissReminder(r.id)}
                        className="p-1 rounded hover:bg-surface-container text-on-surface-variant hover:text-on-surface"
                        title="Dismiss reminder"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Active User Badge */}
        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          className="hidden sm:flex items-center gap-2 pl-1"
          title={`Signed in as ${membership?.name || 'Staff'} (${membership?.role || ''})`}
        >
          <div className="w-8 h-8 rounded-full bg-primary-container text-white text-xs font-bold flex items-center justify-center shrink-0">
            {membership?.initials || 'ST'}
          </div>
        </button>
      </div>
    </header>
  );
};
