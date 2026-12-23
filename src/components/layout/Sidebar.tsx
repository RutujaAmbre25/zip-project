import React from 'react';
import {
  BarChart3,
  KanbanSquare,
  LayoutDashboard,
  Package,
  Settings,
  ShoppingBag,
  Truck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useAtelier } from '../../context/AtelierContext';
import { NavTab } from '../../types/atelier';
import { Avatar } from '../ui/Common';

const NAV_ITEMS: { id: NavTab; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', icon: LayoutDashboard },
  { id: 'customers', icon: Users },
  { id: 'orders', icon: ShoppingBag },
  { id: 'workboard', icon: KanbanSquare },
  { id: 'inventory', icon: Package },
  { id: 'payments', icon: Wallet },
  { id: 'deliveries', icon: Truck },
  { id: 'reports', icon: BarChart3 },
  { id: 'settings', icon: Settings },
];

export const Sidebar: React.FC<{
  mobileOpen: boolean;
  onCloseMobile: () => void;
}> = ({ mobileOpen, onCloseMobile }) => {
  const { activeTab, setActiveTab, activeStaff, canAccessTab, t, settings } = useAtelier();

  const handleSelect = (tab: NavTab) => {
    setActiveTab(tab);
    onCloseMobile();
  };

  const navContent = (
    <div className="flex flex-col justify-between h-full p-4 bg-surface-container-low border-r border-outline-variant w-64">
      <div className="flex flex-col gap-6">
        {/* Brand Header */}
        <div className="flex items-center justify-between px-2 py-1">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-primary-container text-white flex items-center justify-center font-bold text-sm tracking-tight shrink-0">
              SP
            </div>
            <div className="min-w-0">
              <div className="text-base font-semibold text-on-surface leading-tight truncate">
                StitchPro
              </div>
              <div className="text-xs text-on-surface-variant truncate">
                {settings.shopSubtitle}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            className="md:hidden p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex flex-col gap-1" aria-label="Primary Sidebar">
          {NAV_ITEMS.map(({ id, icon: Icon }) => {
            const allowed = canAccessTab(id);
            if (!allowed) return null;
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleSelect(id)}
                className={`flex items-center gap-3.5 px-3.5 py-2.5 rounded-lg text-sm transition-colors text-left w-full whitespace-nowrap ${
                  isActive
                    ? 'bg-secondary-container text-on-secondary-container font-semibold'
                    : 'text-on-surface-variant hover:bg-surface-variant hover:text-on-surface font-medium'
                }`}
              >
                <Icon className="w-[18px] h-[18px] shrink-0" />
                <span>{t.nav[id]}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Staff Profile Footer */}
      <button
        type="button"
        onClick={() => handleSelect('settings')}
        className="flex items-center gap-2.5 p-2.5 bg-surface-container hover:bg-surface-container-high rounded-xl transition-colors text-left w-full"
        title="Manage active staff role & shop settings"
      >
        <Avatar src={activeStaff.avatarUrl} name={activeStaff.name} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-on-surface truncate">{activeStaff.name}</p>
          <p className="text-xs text-on-surface-variant truncate">
            {activeStaff.title} · {activeStaff.role}
          </p>
        </div>
      </button>
    </div>
  );

  return (
    <>
      <aside className="hidden md:flex flex-shrink-0 h-screen sticky top-0 z-20 no-print">
        {navContent}
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden no-print">
          <div
            className="fixed inset-0 bg-primary/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{navContent}</div>
        </div>
      )}
    </>
  );
};
