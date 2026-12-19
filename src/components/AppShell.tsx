import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  Bell,
  CreditCard,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  Menu,
  PlusCircle,
  Shield,
  User,
  X,
} from 'lucide-react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { BrandLogo } from './BrandLogo';
import { formatDateTime, sanitizeImageUrl } from '../lib/constants';
import type { NotificationRecord } from '../lib/types';

const NAV_ITEMS = [
  { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
  { label: 'Top Up', path: '/topup', icon: PlusCircle },
  { label: 'Transfers', path: '/transfer', icon: ArrowLeftRight },
  { label: 'Cards', path: '/cards', icon: CreditCard },
  { label: 'Transactions', path: '/transactions', icon: ListOrdered },
  { label: 'Profile', path: '/profile', icon: User },
];

export function AppShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const { firebaseUser, profile, isAdmin, logout, authReady } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);

  useEffect(() => {
    if (!authReady || !firebaseUser?.uid) return;
    const q = query(
      collection(db, 'notifications'),
      where('userId', '==', firebaseUser.uid),
      limit(20)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationRecord, 'id'>) }))
          .sort((a, b) => {
            const ta = a.createdAt && typeof (a.createdAt as { toMillis?: () => number }).toMillis === 'function'
              ? (a.createdAt as { toMillis: () => number }).toMillis()
              : 0;
            const tb = b.createdAt && typeof (b.createdAt as { toMillis?: () => number }).toMillis === 'function'
              ? (b.createdAt as { toMillis: () => number }).toMillis()
              : 0;
            return tb - ta;
          });
        setNotifications(list);
      },
      () => {}
    );
    return () => unsub();
  }, [authReady, firebaseUser?.uid]);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const avatarUrl = sanitizeImageUrl(profile?.photoURL);
  const initials = (profile?.fullName || profile?.email || 'CU')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleMarkRead = async (n: NotificationRecord) => {
    if (n.read) return;
    try {
      await updateDoc(doc(db, 'notifications', n.id), {
        read: true,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // ignore non-critical notification toggle failure
    }
  };

  const handleSignOut = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#171A18] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-[#102C20] text-[#FCFBF8] shrink-0 border-r border-[#1E4E3A]">
        <div className="h-20 px-6 flex items-center border-b border-[#1E4E3A]">
          <Link to="/dashboard">
            <BrandLogo tone="light" />
          </Link>
        </div>

        <nav className="flex-1 px-4 py-6 space-y-1">
          {NAV_ITEMS.map(({ label, path, icon: Icon }) => {
            const active = location.pathname === path;
            return (
              <Link
                key={path}
                to={path}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#1E4E3A] text-[#FCFBF8]'
                    : 'text-[#C8D3CC] hover:bg-[#163C2C] hover:text-[#FCFBF8]'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#DFC996]' : ''}`} strokeWidth={1.8} />
                <span>{label}</span>
              </Link>
            );
          })}
          {isAdmin && (
            <Link
              to="/admin"
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium text-[#DFC996] hover:bg-[#163C2C] transition-colors mt-4 whitespace-nowrap"
            >
              <Shield className="w-4 h-4 shrink-0" strokeWidth={1.8} />
              <span>Admin Panel</span>
            </Link>
          )}
        </nav>

        <div className="p-4 border-t border-[#1E4E3A]">
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium text-[#C8D3CC] hover:bg-[#163C2C] hover:text-[#FCFBF8] transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" strokeWidth={1.8} />
            <span>Log Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setSidebarOpen(false)} />
          <aside className="relative w-72 bg-[#102C20] text-[#FCFBF8] flex flex-col z-10">
            <div className="h-18 px-5 flex items-center justify-between border-b border-[#1E4E3A]">
              <BrandLogo tone="light" size="sm" />
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label="Close navigation"
                className="p-2 rounded-lg hover:bg-[#163C2C]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-4 py-5 space-y-1">
              {NAV_ITEMS.map(({ label, path, icon: Icon }) => {
                const active = location.pathname === path;
                return (
                  <Link
                    key={path}
                    to={path}
                    onClick={() => setSidebarOpen(false)}
                    className={`flex items-center gap-3 px-3.5 py-3 rounded-lg text-sm font-medium ${
                      active ? 'bg-[#1E4E3A] text-[#FCFBF8]' : 'text-[#C8D3CC]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{label}</span>
                  </Link>
                );
              })}
              {isAdmin && (
                <Link
                  to="/admin"
                  onClick={() => setSidebarOpen(false)}
                  className="flex items-center gap-3 px-3.5 py-3 rounded-lg text-sm font-medium text-[#DFC996]"
                >
                  <Shield className="w-4 h-4" />
                  <span>Admin Panel</span>
                </Link>
              )}
            </nav>
            <div className="p-4 border-t border-[#1E4E3A]">
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full flex items-center gap-3 px-3.5 py-3 rounded-lg text-sm font-medium text-[#C8D3CC]"
              >
                <LogOut className="w-4 h-4" />
                <span>Log Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-18 bg-[#FCFBF8] border-b border-[#E3DFD6] px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 rounded-lg text-[#102C20] hover:bg-[#ECE8DF]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-editorial text-2xl sm:text-[26px] leading-tight text-[#102C20] truncate">
                {title}
              </h1>
              {subtitle && (
                <p className="text-xs text-[#666E68] truncate hidden sm:block">{subtitle}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Notifications"
                className="relative p-2 rounded-lg border border-[#E3DFD6] bg-[#FCFBF8] text-[#102C20] hover:bg-[#ECE8DF] transition-colors"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#177B57] text-[#FCFBF8] text-[10px] font-semibold flex items-center justify-center tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-[#FCFBF8] border border-[#D4CFC4] rounded-xl shadow-xl overflow-hidden z-40">
                  <div className="px-4 py-3 border-b border-[#E3DFD6] flex items-center justify-between">
                    <span className="text-sm font-semibold text-[#102C20]">Notifications</span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs text-[#666E68] hover:text-[#102C20]"
                    >
                      Close
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[#ECE8DF]">
                    {notifications.length === 0 ? (
                      <p className="p-4 text-xs text-[#666E68] text-center">No notifications yet.</p>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => handleMarkRead(n)}
                          className={`w-full text-left px-4 py-3 hover:bg-[#F7F5F0] transition-colors ${
                            n.read ? 'opacity-75' : 'bg-[#F3F7F4]'
                          }`}
                        >
                          <p className="text-xs font-semibold text-[#102C20]">{n.title}</p>
                          <p className="text-xs text-[#3E4540] mt-0.5 leading-relaxed">{n.body}</p>
                          <p className="text-[10px] text-[#666E68] mt-1">{formatDateTime(n.createdAt)}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <Link
              to="/profile"
              className="inline-flex items-center gap-2.5 pl-2 pr-3 py-1 rounded-lg hover:bg-[#ECE8DF] transition-colors"
            >
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={profile?.fullName || 'Profile'}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full object-cover border border-[#D4CFC4]"
                />
              ) : (
                <span className="w-8 h-8 rounded-full bg-[#102C20] text-[#DFC996] text-xs font-semibold flex items-center justify-center">
                  {initials}
                </span>
              )}
              <span className="hidden sm:inline text-sm font-medium text-[#102C20] max-w-[140px] truncate">
                {profile?.fullName || 'Account'}
              </span>
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-[1280px] w-full mx-auto">
          {profile?.status && profile.status !== 'active' && (
            <div className="mb-6 px-4 py-3 rounded-xl bg-[#FDF2F2] border border-[#E5B8B8] text-[#8B1E1E] text-sm">
              Your account status is currently <strong>{profile.status}</strong>. Please contact support via live chat for assistance.
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
