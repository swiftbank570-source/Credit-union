import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  CreditCard,
  Globe,
  History,
  Landmark,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  Menu,
  MessageSquare,
  Settings,
  ShieldAlert,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BrandLogo } from './BrandLogo';

export type AdminSection =
  | 'overview'
  | 'users'
  | 'deposits'
  | 'transfers'
  | 'transactions'
  | 'balance'
  | 'cards'
  | 'security'
  | 'messages'
  | 'landing'
  | 'depositSettings'
  | 'logs'
  | 'settings';

const ADMIN_MENU: { id: AdminSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'deposits', label: 'Deposits', icon: Landmark },
  { id: 'transfers', label: 'Transfers', icon: ArrowLeftRight },
  { id: 'transactions', label: 'Transactions', icon: ListOrdered },
  { id: 'balance', label: 'Balance Management', icon: Wallet },
  { id: 'cards', label: 'Cards', icon: CreditCard },
  { id: 'security', label: 'Security Management', icon: ShieldAlert },
  { id: 'messages', label: 'Messages', icon: MessageSquare },
  { id: 'landing', label: 'Landing Page Management', icon: Globe },
  { id: 'depositSettings', label: 'Deposit Settings', icon: Landmark },
  { id: 'logs', label: 'Admin Activity Log', icon: History },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function AdminShell({
  active,
  onSelect,
  unreadMessages = 0,
  children,
}: {
  active: AdminSection;
  onSelect: (section: AdminSection) => void;
  unreadMessages?: number;
  children: React.ReactNode;
}) {
  const { firebaseUser, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/admin/login');
  };

  const activeItem = ADMIN_MENU.find((m) => m.id === active);

  const menuList = (
    <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
      {ADMIN_MENU.map(({ id, label, icon: Icon }) => {
        const isCurrent = active === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => {
              onSelect(id);
              setSidebarOpen(false);
            }}
            className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors text-left ${
              isCurrent
                ? 'bg-[#1E4E3A] text-[#FCFBF8]'
                : 'text-[#C8D3CC] hover:bg-[#163C2C] hover:text-[#FCFBF8]'
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Icon className={`w-4 h-4 shrink-0 ${isCurrent ? 'text-[#DFC996]' : ''}`} />
              <span className="truncate">{label}</span>
            </span>
            {id === 'messages' && unreadMessages > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-[#C6A664] text-[#111412] rounded-full tabular-nums">
                {unreadMessages}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#F4F2EC] text-[#171A18] flex overflow-x-clip">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-72 lg:flex-col bg-[#111412] text-[#FCFBF8] shrink-0">
        <div className="h-[72px] px-5 flex items-center justify-between border-b border-[#252A27]">
          <BrandLogo tone="light" size="sm" />
        </div>
        {menuList}
        <div className="p-3 border-t border-[#252A27]">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium text-[#C8D3CC] hover:bg-[#1E2320] hover:text-[#FCFBF8] transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Mobile Hamburger Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setSidebarOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] bg-[#111412] text-[#FCFBF8] flex flex-col z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-[#252A27]">
              <BrandLogo tone="light" size="sm" />
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label="Close sidebar"
                className="p-1.5 rounded-lg hover:bg-[#252A27]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {menuList}
            <div className="p-3 border-t border-[#252A27]">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium text-[#C8D3CC]"
              >
                <LogOut className="w-4 h-4" />
                <span>Logout</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 sm:h-[72px] bg-[#FCFBF8]/95 backdrop-blur border-b border-[#E3DFD6] px-3 sm:px-8 flex items-center justify-between gap-2 sm:gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open admin menu"
              className="lg:hidden p-2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[#102C20] hover:bg-[#ECE8DF] shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-editorial text-xl sm:text-2xl text-[#102C20] truncate">
                {activeItem?.label || 'Overview'}
              </h1>
              <p className="text-[11px] sm:text-xs text-[#666E68] truncate hidden sm:block">
                Administration · {firebaseUser?.email}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="px-3 py-2 text-xs font-medium text-[#102C20] border border-[#D4CFC4] rounded-lg hover:bg-[#ECE8DF] whitespace-nowrap shrink-0"
          >
            User View
          </button>
        </header>

        <main className="flex-1 p-3.5 sm:p-8 max-w-[1400px] w-full mx-auto min-w-0 overflow-x-clip">
          {children}
        </main>
      </div>
    </div>
  );
}
