import { useMemo, useState } from 'react';
import { Check, Download, FileText, Search, X } from 'lucide-react';
import {
  addDoc,
  collection,
  doc,
  runTransaction,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  adminApproveDeposit,
  adminManualBalanceAdjustment,
  formatFileSize,
  makeReference,
  pushNotification,
  signPrivateBlobUrl,
  writeAdminLog,
} from '../../lib/api';
import { formatCurrency, formatDateTime, sanitizeImageUrl } from '../../lib/constants';
import type {
  AdminLogRecord,
  CardApplication,
  DepositRecord,
  TransactionRecord,
  TransferRecord,
  UserProfile,
} from '../../lib/types';
import type { AdminSection } from '../AdminShell';

export interface CoreDataProps {
  users: UserProfile[];
  deposits: DepositRecord[];
  transfers: TransferRecord[];
  transactions: TransactionRecord[];
  cardApplications: CardApplication[];
  logs: AdminLogRecord[];
  adminEmail: string;
  adminUid: string;
  onNavigate: (section: AdminSection) => void;
  notify: (msg: string, isError?: boolean) => void;
}

export function AdminOverviewView({
  users,
  deposits,
  transfers,
  logs,
  onNavigate,
}: CoreDataProps) {
  const activeUsers = users.filter((u) => u.status === 'active').length;
  const blockedUsers = users.filter((u) => u.status !== 'active').length;
  const pendingDeposits = deposits.filter((d) => d.status === 'pending').length;
  const pendingTransfers = transfers.filter((t) => t.status === 'pending').length;

  const cards: { label: string; value: number; target: AdminSection }[] = [
    { label: 'Total Users', value: users.length, target: 'users' },
    { label: 'Active Users', value: activeUsers, target: 'users' },
    { label: 'Blocked / Suspended', value: blockedUsers, target: 'users' },
    { label: 'Total Deposits', value: deposits.length, target: 'deposits' },
    { label: 'Pending Deposits', value: pendingDeposits, target: 'deposits' },
    { label: 'Total Transfers', value: transfers.length, target: 'transfers' },
    { label: 'Pending Transfers', value: pendingTransfers, target: 'transfers' },
  ];

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-7 gap-3 sm:gap-4">
        {cards.map((c) => (
          <button
            key={c.label}
            type="button"
            onClick={() => onNavigate(c.target)}
            className="bg-[#FCFBF8] border border-[#E3DFD6] hover:border-[#102C20] rounded-xl p-3.5 sm:p-4 text-left transition-colors min-w-0"
          >
            <p className="text-[11px] text-[#666E68] truncate">{c.label}</p>
            <p className="mt-1.5 sm:mt-2 font-editorial text-2xl sm:text-3xl tabular-nums text-[#102C20]">{c.value}</p>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E3DFD6] flex justify-between items-center">
            <h3 className="font-editorial text-xl text-[#102C20]">Recent Users</h3>
            <button type="button" onClick={() => onNavigate('users')} className="text-xs text-[#177B57] hover:underline">
              Manage
            </button>
          </div>
          <div className="divide-y divide-[#ECE8DF]">
            {users.slice(0, 5).map((u) => (
              <div key={u.uid} className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium text-[#171A18] truncate">{u.fullName || u.email}</p>
                  <p className="text-xs text-[#666E68] truncate">{u.country || '—'} · {u.accountNumber}</p>
                </div>
                <span className="font-mono text-xs tabular-nums text-[#102C20] shrink-0">
                  {formatCurrency(u.balance, u.currency)}
                </span>
              </div>
            ))}
            {users.length === 0 && <p className="p-5 text-xs text-[#666E68]">No users yet.</p>}
          </div>
        </div>

        <div className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E3DFD6] flex justify-between items-center">
            <h3 className="font-editorial text-xl text-[#102C20]">Recent Deposits</h3>
            <button type="button" onClick={() => onNavigate('deposits')} className="text-xs text-[#177B57] hover:underline">
              Review
            </button>
          </div>
          <div className="divide-y divide-[#ECE8DF]">
            {deposits.slice(0, 5).map((d) => (
              <div key={d.id} className="px-5 py-3 flex items-center justify-between text-sm">
                <div className="min-w-0">
                  <p className="font-medium text-[#171A18] truncate">{d.userName || d.userEmail || d.accountNumber}</p>
                  <p className="text-xs text-[#666E68] capitalize">{d.method.replace(/_/g, ' ')} · {d.status}</p>
                </div>
                <span className="font-mono text-xs tabular-nums text-[#102C20] shrink-0">
                  {formatCurrency(d.amount, d.currency)}
                </span>
              </div>
            ))}
            {deposits.length === 0 && <p className="p-5 text-xs text-[#666E68]">No deposits yet.</p>}
          </div>
        </div>

        <div className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E3DFD6] flex justify-between items-center">
            <h3 className="font-editorial text-xl text-[#102C20]">Recent Transfers</h3>
            <button type="button" onClick={() => onNavigate('transfers')} className="text-xs text-[#177B57] hover:underline">
              View All
            </button>
          </div>
          <div className="divide-y divide-[#ECE8DF]">
            {transfers.slice(0, 5).map((t) => (
              <div key={t.id} className="px-5 py-3 flex items-center justify-between text-sm">
                <div className="min-w-0">
                  <p className="font-medium text-[#171A18] truncate">{t.recipientName}</p>
                  <p className="text-xs text-[#666E68] capitalize">{t.category} · {t.status}</p>
                </div>
                <span className="font-mono text-xs tabular-nums text-[#102C20] shrink-0">
                  {formatCurrency(t.amount, t.currency)}
                </span>
              </div>
            ))}
            {transfers.length === 0 && <p className="p-5 text-xs text-[#666E68]">No transfers yet.</p>}
          </div>
        </div>

        <div className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E3DFD6] flex justify-between items-center">
            <h3 className="font-editorial text-xl text-[#102C20]">Recent Admin Activity</h3>
            <button type="button" onClick={() => onNavigate('logs')} className="text-xs text-[#177B57] hover:underline">
              Full Log
            </button>
          </div>
          <div className="divide-y divide-[#ECE8DF]">
            {logs.slice(0, 5).map((l) => (
              <div key={l.id} className="px-5 py-3 text-xs">
                <p className="font-medium text-[#102C20]">{l.action.replace(/_/g, ' ')}</p>
                <p className="text-[#666E68] mt-0.5 truncate">{l.targetLabel || l.adminEmail} · {formatDateTime(l.createdAt)}</p>
              </div>
            ))}
            {logs.length === 0 && <p className="p-5 text-xs text-[#666E68]">No logged actions yet.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}

export function AdminUsersView({
  users,
  deposits,
  transfers,
  transactions,
  cardApplications,
  notify,
}: CoreDataProps) {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<UserProfile | null>(null);
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return users;
    return users.filter(
      (u) =>
        (u.fullName || '').toLowerCase().includes(term) ||
        u.email.toLowerCase().includes(term) ||
        u.accountNumber.toLowerCase().includes(term) ||
        (u.country || '').toLowerCase().includes(term)
    );
  }, [users, search]);

  const setStatus = async (user: UserProfile, status: UserProfile['status']) => {
    setBusy(true);
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        status,
        updatedAt: serverTimestamp(),
      });
      await writeAdminLog({
        action: `SET_USER_STATUS_${status.toUpperCase()}`,
        targetUserId: user.uid,
        targetLabel: user.email,
        previousValue: user.status,
        newValue: status,
        reason: `Account status changed to ${status} by administrator.`,
      });
      await pushNotification({
        userId: user.uid,
        title: `Account Status: ${status}`,
        body: `Your account status has been updated to ${status}.`,
        category: 'security',
      });
      setSelected((prev) => (prev?.uid === user.uid ? { ...prev, status } : prev));
      notify(`Updated ${user.email} to ${status}.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to update user status.', true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-[#666E68] absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, email, country, or account..."
          className="w-full pl-10 pr-4 py-2.5 bg-[#FCFBF8] border border-[#D4CFC4] rounded-lg text-sm"
        />
      </div>

      <div className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F7F5F0] text-xs text-[#666E68] border-b border-[#E3DFD6]">
              <tr>
                <th className="py-3 px-5 font-medium">User</th>
                <th className="py-3 px-4 font-medium">Account</th>
                <th className="py-3 px-4 font-medium">Country</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Balance</th>
                <th className="py-3 px-5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE8DF]">
              {filtered.map((u) => (
                <tr key={u.uid} className="hover:bg-[#FAF8F4]">
                  <td className="py-3.5 px-5">
                    <p className="font-medium text-[#102C20]">{u.fullName || 'Unnamed'}</p>
                    <p className="text-xs text-[#666E68]">{u.email}</p>
                  </td>
                  <td className="py-3.5 px-4 font-mono text-xs tabular-nums">{u.accountNumber}</td>
                  <td className="py-3.5 px-4 text-xs text-[#3E4540]">{u.country || '—'}</td>
                  <td className="py-3.5 px-4 text-xs capitalize font-medium">{u.status}</td>
                  <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums">
                    {formatCurrency(u.balance, u.currency)}
                  </td>
                  <td className="py-3.5 px-5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => setSelected(u)}
                      className="text-xs font-medium text-[#177B57] hover:underline mr-3"
                    >
                      Inspect
                    </button>
                    {u.status === 'blocked' ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setStatus(u, 'active')}
                        className="text-xs font-medium text-[#102C20] hover:underline"
                      >
                        Unblock
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setStatus(u, 'blocked')}
                        className="text-xs font-medium text-[#8B1E1E] hover:underline"
                      >
                        Block
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-sm text-[#666E68]">
                    No users match your search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 sm:p-4" onClick={() => setSelected(null)}>
          <div className="w-full max-w-2xl bg-[#FCFBF8] border border-[#D4CFC4] rounded-2xl p-5 sm:p-6 max-h-[90dvh] overflow-y-auto space-y-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-editorial text-2xl text-[#102C20] break-words">{selected.fullName || selected.email}</h3>
                <p className="text-xs text-[#666E68] break-all">{selected.email} · {selected.accountNumber} · {selected.iban}</p>
              </div>
              <button type="button" onClick={() => setSelected(null)} className="p-2 rounded-lg hover:bg-[#ECE8DF] shrink-0">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 bg-[#F7F5F0] rounded-lg">
                <p className="text-[#666E68]">Balance</p>
                <p className="font-mono font-semibold mt-1">{formatCurrency(selected.balance, selected.currency)}</p>
              </div>
              <div className="p-3 bg-[#F7F5F0] rounded-lg">
                <p className="text-[#666E68]">Status</p>
                <p className="font-semibold capitalize mt-1">{selected.status}</p>
              </div>
              <div className="p-3 bg-[#F7F5F0] rounded-lg">
                <p className="text-[#666E68]">Country</p>
                <p className="font-semibold mt-1">{selected.country || '—'}</p>
              </div>
              <div className="p-3 bg-[#F7F5F0] rounded-lg">
                <p className="text-[#666E68]">Transfers</p>
                <p className="font-mono font-semibold mt-1">{selected.transferCount || 0}</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {(['active', 'suspended', 'blocked'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  disabled={busy || selected.status === st}
                  onClick={() => setStatus(selected, st)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-medium capitalize border ${
                    selected.status === st
                      ? 'bg-[#102C20] text-[#FCFBF8] border-[#102C20]'
                      : 'border-[#D4CFC4] hover:bg-[#ECE8DF]'
                  }`}
                >
                  Set {st}
                </button>
              ))}
            </div>

            <div className="space-y-3 text-xs">
              <p className="font-semibold text-[#102C20]">
                Activity Summary: {transactions.filter((t) => t.userId === selected.uid).length} transactions ·{' '}
                {deposits.filter((d) => d.userId === selected.uid).length} deposits ·{' '}
                {transfers.filter((t) => t.userId === selected.uid).length} transfers ·{' '}
                {cardApplications.filter((a) => a.userId === selected.uid).length} card applications
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminDepositsView({ deposits, notify }: CoreDataProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<{
    url: string;
    name: string;
    mime: string;
    size?: number;
  } | null>(null);
  const [loadingReceiptId, setLoadingReceiptId] = useState<string | null>(null);

  const handleOpenReceipt = async (dep: DepositRecord) => {
    if (dep.receiptPathname) {
      setLoadingReceiptId(dep.id);
      try {
        const { url } = await signPrivateBlobUrl(dep.receiptPathname);
        setReceiptPreview({
          url,
          name: dep.receiptName || `receipt-${dep.id}`,
          mime: dep.receiptMime || (dep.receiptPathname.endsWith('.pdf') ? 'application/pdf' : 'image/png'),
          size: dep.receiptSize,
        });
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Unable to authorize receipt preview.', true);
      } finally {
        setLoadingReceiptId(null);
      }
      return;
    }
    const legacySafe = sanitizeImageUrl(dep.receiptUrl);
    if (legacySafe) {
      setReceiptPreview({
        url: legacySafe,
        name: dep.receiptName || 'Uploaded Receipt',
        mime: dep.receiptMime || 'image/png',
        size: dep.receiptSize,
      });
    }
  };

  const handleVerify = async (dep: DepositRecord) => {
    setBusyId(dep.id);
    try {
      await updateDoc(doc(db, 'deposits', dep.id), {
        status: 'verified',
        updatedAt: serverTimestamp(),
      });
      await writeAdminLog({
        action: 'VERIFY_DEPOSIT',
        targetUserId: dep.userId,
        targetLabel: dep.userEmail || dep.accountNumber,
        previousValue: dep.status,
        newValue: 'verified',
        reason: `Payment hash/receipt verified for deposit ${dep.id}`,
      });
      notify('Deposit marked as verified.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to verify deposit.', true);
    } finally {
      setBusyId(null);
    }
  };

  const handleApprove = async (dep: DepositRecord) => {
    setBusyId(dep.id);
    try {
      await adminApproveDeposit(dep, 'Verified payment and credited account balance.');
      notify(`Approved and credited ${formatCurrency(dep.amount, dep.currency)}.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to approve deposit.', true);
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (dep: DepositRecord) => {
    setBusyId(dep.id);
    try {
      await updateDoc(doc(db, 'deposits', dep.id), {
        status: 'rejected',
        adminNote: 'Rejected during payment verification.',
        updatedAt: serverTimestamp(),
      });
      await writeAdminLog({
        action: 'REJECT_DEPOSIT',
        targetUserId: dep.userId,
        targetLabel: dep.userEmail || dep.accountNumber,
        previousValue: dep.status,
        newValue: 'rejected',
        reason: `Rejected deposit ${dep.id}`,
      });
      await pushNotification({
        userId: dep.userId,
        title: 'Deposit Request Rejected',
        body: `Your deposit request of ${formatCurrency(dep.amount, dep.currency)} could not be verified.`,
        category: 'deposit',
      });
      notify('Deposit rejected.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to reject deposit.', true);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F7F5F0] text-xs text-[#666E68] border-b border-[#E3DFD6]">
              <tr>
                <th className="py-3 px-5 font-medium">User</th>
                <th className="py-3 px-4 font-medium">Method</th>
                <th className="py-3 px-4 font-medium">Reference / Hash</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Amount</th>
                <th className="py-3 px-5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE8DF]">
              {deposits.map((dep) => {
                const hasPrivateReceipt = Boolean(dep.receiptPathname);
                const legacySafeReceipt = !hasPrivateReceipt ? sanitizeImageUrl(dep.receiptUrl) : '';
                const hasReceipt = hasPrivateReceipt || Boolean(legacySafeReceipt);
                return (
                  <tr key={dep.id} className="hover:bg-[#FAF8F4]">
                    <td className="py-3.5 px-5">
                      <p className="font-medium text-[#102C20]">{dep.userName || dep.userEmail}</p>
                      <p className="text-xs font-mono text-[#666E68]">{dep.accountNumber}</p>
                    </td>
                    <td className="py-3.5 px-4 text-xs capitalize">{dep.method.replace(/_/g, ' ')}</td>
                    <td className="py-3.5 px-4 text-xs font-mono max-w-[200px] truncate">
                      {dep.txHash || '—'}
                      {hasReceipt && (
                        <button
                          type="button"
                          disabled={loadingReceiptId === dep.id}
                          onClick={() => handleOpenReceipt(dep)}
                          className="inline-flex items-center gap-1 text-[#177B57] font-sans hover:underline mt-0.5 disabled:opacity-50"
                        >
                          <FileText className="w-3 h-3 shrink-0" />
                          <span>
                            {loadingReceiptId === dep.id ? 'Authorizing...' : 'View Private Receipt'}
                          </span>
                        </button>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs capitalize">{dep.status}</td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums">
                      {formatCurrency(dep.amount, dep.currency)}
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap space-x-2">
                      {dep.status === 'pending' && (
                        <button
                          type="button"
                          disabled={busyId === dep.id}
                          onClick={() => handleVerify(dep)}
                          className="text-xs text-[#102C20] hover:underline"
                        >
                          Verify
                        </button>
                      )}
                      {(dep.status === 'pending' || dep.status === 'verified') && (
                        <>
                          <button
                            type="button"
                            disabled={busyId === dep.id}
                            onClick={() => handleApprove(dep)}
                            className="text-xs font-medium text-[#177B57] hover:underline"
                          >
                            Approve &amp; Credit
                          </button>
                          <button
                            type="button"
                            disabled={busyId === dep.id}
                            onClick={() => handleReject(dep)}
                            className="text-xs font-medium text-[#8B1E1E] hover:underline"
                          >
                            Reject
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
              {deposits.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-sm text-[#666E68]">
                    No deposit requests yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {receiptPreview && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3 sm:p-4"
          onClick={() => setReceiptPreview(null)}
        >
          <div
            className="bg-[#FCFBF8] p-4 sm:p-5 rounded-2xl max-w-2xl w-full max-h-[90dvh] flex flex-col gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="text-sm font-semibold text-[#102C20] block truncate">
                  {receiptPreview.name}
                </span>
                <span className="text-[11px] text-[#666E68]">
                  Private receipt · Short-lived authorized link
                  {receiptPreview.size ? ` · ${formatFileSize(receiptPreview.size)}` : ''}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={
                    receiptPreview.url.includes('/api/blob/file')
                      ? `${receiptPreview.url}&download=1`
                      : receiptPreview.url
                  }
                  download={receiptPreview.name}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-[#102C20] text-[#FCFBF8] rounded-lg hover:bg-[#177B57]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </a>
                <button
                  type="button"
                  onClick={() => setReceiptPreview(null)}
                  aria-label="Close receipt preview"
                  className="p-1.5 rounded-lg hover:bg-[#ECE8DF]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            {receiptPreview.mime === 'application/pdf' ? (
              <iframe
                src={receiptPreview.url}
                title="Deposit receipt PDF"
                sandbox="allow-same-origin"
                className="w-full h-[65vh] rounded-lg border border-[#D4CFC4] bg-white"
              />
            ) : (
              <img
                src={receiptPreview.url}
                alt="Deposit receipt proof"
                referrerPolicy="no-referrer"
                className="w-full max-h-[70vh] object-contain rounded-lg bg-[#F7F5F0]"
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminTransfersView({ transfers, notify }: CoreDataProps) {
  const [busyId, setBusyId] = useState<string | null>(null);

  const setTransferStatus = async (trf: TransferRecord, next: TransferRecord['status']) => {
    setBusyId(trf.id);
    try {
      await updateDoc(doc(db, 'transfers', trf.id), {
        status: next,
        updatedAt: serverTimestamp(),
      });
      await writeAdminLog({
        action: `TRANSFER_STATUS_${next.toUpperCase()}`,
        targetUserId: trf.userId,
        targetLabel: trf.reference,
        previousValue: trf.status,
        newValue: next,
        reason: `Transfer status updated to ${next}.`,
      });
      notify(`Transfer ${trf.reference} marked ${next}.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to update transfer.', true);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-[#F7F5F0] text-xs text-[#666E68] border-b border-[#E3DFD6]">
            <tr>
              <th className="py-3 px-5 font-medium">Reference</th>
              <th className="py-3 px-4 font-medium">Sender</th>
              <th className="py-3 px-4 font-medium">Recipient</th>
              <th className="py-3 px-4 font-medium">Channel</th>
              <th className="py-3 px-4 font-medium">Status</th>
              <th className="py-3 px-4 font-medium text-right">Amount</th>
              <th className="py-3 px-5 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#ECE8DF]">
            {transfers.map((t) => (
              <tr key={t.id}>
                <td className="py-3.5 px-5 font-mono text-xs">{t.reference}</td>
                <td className="py-3.5 px-4 text-xs">{t.userName || t.userEmail || t.accountNumber}</td>
                <td className="py-3.5 px-4 text-xs">
                  <p className="font-medium text-[#102C20]">{t.recipientName}</p>
                  <p className="font-mono text-[11px] text-[#666E68]">{t.recipientAccount}</p>
                </td>
                <td className="py-3.5 px-4 text-xs capitalize">{t.channel.replace(/_/g, ' ')}</td>
                <td className="py-3.5 px-4 text-xs capitalize">{t.status}</td>
                <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums">
                  {formatCurrency(t.amount, t.currency)}
                </td>
                <td className="py-3.5 px-5 text-right whitespace-nowrap space-x-2">
                  {t.status !== 'completed' && (
                    <button
                      type="button"
                      disabled={busyId === t.id}
                      onClick={() => setTransferStatus(t, 'completed')}
                      className="text-xs text-[#177B57] hover:underline"
                    >
                      Complete
                    </button>
                  )}
                  {t.status !== 'rejected' && (
                    <button
                      type="button"
                      disabled={busyId === t.id}
                      onClick={() => setTransferStatus(t, 'rejected')}
                      className="text-xs text-[#8B1E1E] hover:underline"
                    >
                      Reject
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {transfers.length === 0 && (
              <tr>
                <td colSpan={7} className="p-8 text-center text-sm text-[#666E68]">
                  No transfers recorded yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminTransactionsView({ transactions, adminUid, notify }: CoreDataProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selected, setSelected] = useState<TransactionRecord | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (statusFilter !== 'all' && tx.status !== statusFilter) return false;
      if (!term) return true;
      return (
        tx.id.toLowerCase().includes(term) ||
        tx.reference.toLowerCase().includes(term) ||
        tx.accountNumber.toLowerCase().includes(term) ||
        tx.title.toLowerCase().includes(term)
      );
    });
  }, [transactions, search, typeFilter, statusFilter]);

  const handleSaveCorrection = async () => {
    if (!selected || !reason.trim()) {
      notify('Please provide a reason for the audit log.', true);
      return;
    }
    setBusy(true);
    try {
      await updateDoc(doc(db, 'transactions', selected.id), {
        title: editTitle.trim().slice(0, 140),
        description: editDesc.trim().slice(0, 400),
        updatedAt: serverTimestamp(),
      });
      await writeAdminLog({
        action: 'CORRECT_TRANSACTION_METADATA',
        targetUserId: selected.userId,
        targetLabel: selected.reference,
        previousValue: selected.title,
        newValue: editTitle.trim(),
        reason: reason.trim(),
      });
      setSelected(null);
      setReason('');
      notify('Transaction note updated and logged.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `transactions/${selected.id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleReversal = async (tx: TransactionRecord) => {
    if (!reason.trim()) {
      notify('Enter an audit reason before reversing a transaction.', true);
      return;
    }
    setBusy(true);
    try {
      const userRef = doc(db, 'users', tx.userId);
      const txRef = doc(db, 'transactions', tx.id);
      const revRef = doc(collection(db, 'transactions'));
      await runTransaction(db, async (tr) => {
        const uSnap = await tr.get(userRef);
        if (!uSnap.exists()) throw new Error('User not found.');
        const u = uSnap.data() as UserProfile;
        const delta = tx.direction === 'debit' ? tx.amount : -tx.amount;
        const nextBal = Math.max(0, Math.round((Number(u.balance || 0) + delta) * 100) / 100);
        tr.update(txRef, { status: 'reversed', updatedAt: serverTimestamp() });
        tr.update(userRef, { balance: nextBal, updatedAt: serverTimestamp() });
        tr.set(revRef, {
          userId: tx.userId,
          accountNumber: tx.accountNumber,
          reference: makeReference('REV'),
          type: 'reversal',
          direction: tx.direction === 'debit' ? 'credit' : 'debit',
          amount: tx.amount,
          currency: tx.currency,
          status: 'completed',
          title: `Reversal of ${tx.reference}`,
          description: reason.trim().slice(0, 400),
          counterparty: tx.counterparty || 'Ledger Reversal',
          relatedId: tx.id,
          createdBy: adminUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await writeAdminLog({
        action: 'REVERSE_TRANSACTION',
        targetUserId: tx.userId,
        targetLabel: tx.reference,
        previousValue: tx.status,
        newValue: 'reversed',
        reason: reason.trim(),
      });
      setSelected(null);
      setReason('');
      notify('Reversal entry created preserving the original record.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to reverse transaction.', true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#666E68] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search transaction ID, reference, or account number..."
            className="w-full pl-10 pr-4 py-2.5 bg-[#FCFBF8] border border-[#D4CFC4] rounded-lg text-sm"
          />
        </div>
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="px-3 py-2.5 bg-[#FCFBF8] border border-[#D4CFC4] rounded-lg text-sm">
          <option value="all">All Types</option>
          <option value="deposit">Deposit</option>
          <option value="transfer_out">Transfer Out</option>
          <option value="adjustment">Adjustment</option>
          <option value="reversal">Reversal</option>
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2.5 bg-[#FCFBF8] border border-[#D4CFC4] rounded-lg text-sm">
          <option value="all">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="completed">Completed</option>
          <option value="rejected">Rejected</option>
          <option value="reversed">Reversed</option>
          <option value="voided">Voided</option>
        </select>
      </div>

      <div className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F7F5F0] text-xs text-[#666E68] border-b border-[#E3DFD6]">
              <tr>
                <th className="py-3 px-5 font-medium">Reference</th>
                <th className="py-3 px-4 font-medium">Account</th>
                <th className="py-3 px-4 font-medium">Title</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Amount</th>
                <th className="py-3 px-5 font-medium text-right">Manage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE8DF]">
              {filtered.map((tx) => (
                <tr key={tx.id}>
                  <td className="py-3 px-5 font-mono text-xs">{tx.reference}</td>
                  <td className="py-3 px-4 font-mono text-xs">{tx.accountNumber}</td>
                  <td className="py-3 px-4 text-xs">{tx.title}</td>
                  <td className="py-3 px-4 text-xs capitalize">{tx.status}</td>
                  <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                    {tx.direction === 'credit' ? '+' : '−'} {formatCurrency(tx.amount, tx.currency)}
                  </td>
                  <td className="py-3 px-5 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setSelected(tx);
                        setEditTitle(tx.title);
                        setEditDesc(tx.description || '');
                        setReason('');
                      }}
                      className="text-xs font-medium text-[#177B57] hover:underline"
                    >
                      Details
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-[#FCFBF8] border border-[#D4CFC4] rounded-2xl p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-editorial text-2xl text-[#102C20]">{selected.reference}</h3>
              <button type="button" onClick={() => setSelected(null)}><X className="w-4 h-4" /></button>
            </div>
            <div>
              <label className="block text-xs text-[#3E4540] mb-1">Title</label>
              <input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} className="w-full px-3 py-2 border border-[#D4CFC4] rounded-lg text-sm" />
            </div>
            <div>
              <label className="block text-xs text-[#3E4540] mb-1">Description</label>
              <input value={editDesc} onChange={(e) => setEditDesc(e.target.value)} className="w-full px-3 py-2 border border-[#D4CFC4] rounded-lg text-sm" />
            </div>
            <div>
              <label className="block text-xs text-[#3E4540] mb-1">Audit Reason (required)</label>
              <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Explain correction or reversal" className="w-full px-3 py-2 border border-[#D4CFC4] rounded-lg text-sm" />
            </div>
            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                disabled={busy}
                onClick={handleSaveCorrection}
                className="px-4 py-2 bg-[#102C20] text-[#FCFBF8] text-xs font-medium rounded-lg"
              >
                Save Correction
              </button>
              {selected.status === 'completed' && selected.type !== 'reversal' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleReversal(selected)}
                  className="px-4 py-2 bg-[#8B1E1E] text-[#FCFBF8] text-xs font-medium rounded-lg"
                >
                  Create Reversal Entry
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminBalanceView({ users, adminEmail, notify }: CoreDataProps) {
  const [selectedUid, setSelectedUid] = useState(users[0]?.uid || '');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const targetUser = users.find((u) => u.uid === selectedUid) || null;
  const parsedAmount = Number(amount);

  const handleConfirm = async () => {
    if (!targetUser || !Number.isFinite(parsedAmount) || parsedAmount <= 0 || !reason.trim()) return;
    setBusy(true);
    try {
      await adminManualBalanceAdjustment({
        targetUser,
        amount: parsedAmount,
        reason: reason.trim(),
      });
      setAmount('');
      setReason('');
      setConfirming(false);
      notify(`Added ${formatCurrency(parsedAmount, targetUser.currency)} to ${targetUser.email}.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to adjust balance.', true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-xl bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl p-6 sm:p-8 space-y-5">
      <div>
        <h2 className="font-editorial text-3xl text-[#102C20]">Manual Balance Adjustment</h2>
        <p className="text-xs text-[#666E68] mt-1">
          Every credit creates a permanent ledger transaction and audit log entry under {adminEmail}.
        </p>
      </div>

      <div>
        <label className="block text-xs font-medium text-[#3E4540] mb-1">Select User</label>
        <select
          value={selectedUid}
          onChange={(e) => {
            setSelectedUid(e.target.value);
            setConfirming(false);
          }}
          className="w-full px-3.5 py-2.5 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm"
        >
          <option value="">Choose an account...</option>
          {users.map((u) => (
            <option key={u.uid} value={u.uid}>
              {u.fullName || u.email} ({u.accountNumber}) — {formatCurrency(u.balance, u.currency)}
            </option>
          ))}
        </select>
      </div>

      {targetUser && (
        <div className="p-4 rounded-xl bg-[#F7F5F0] border border-[#DFDBD2] flex justify-between items-center text-sm">
          <span className="text-[#666E68]">Current Balance</span>
          <span className="font-mono font-semibold text-[#102C20] tabular-nums">
            {formatCurrency(targetUser.balance, targetUser.currency)}
          </span>
        </div>
      )}

      <div>
        <label className="block text-xs font-medium text-[#3E4540] mb-1">
          Amount to Credit ({targetUser?.currency || 'CHF'})
        </label>
        <input
          type="number"
          min={0.01}
          step="0.01"
          value={amount}
          onChange={(e) => {
            setAmount(e.target.value);
            setConfirming(false);
          }}
          className="w-full px-4 py-2.5 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg font-mono tabular-nums"
        />
      </div>

      <div>
        <label className="block text-xs font-medium text-[#3E4540] mb-1">Reason (required for audit trail)</label>
        <input
          type="text"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={400}
          placeholder="e.g. Verified wire settlement reference"
          className="w-full px-4 py-2.5 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm"
        />
      </div>

      {!confirming ? (
        <button
          type="button"
          disabled={!targetUser || !Number.isFinite(parsedAmount) || parsedAmount <= 0 || !reason.trim()}
          onClick={() => setConfirming(true)}
          className="w-full py-3 bg-[#102C20] text-[#FCFBF8] text-sm font-medium rounded-lg hover:bg-[#177B57] disabled:opacity-40"
        >
          Review &amp; Confirm Credit
        </button>
      ) : (
        <div className="p-4 rounded-xl bg-[#EFF7F3] border border-[#BBDAC9] space-y-3">
          <p className="text-sm text-[#102C20]">
            Confirm crediting <strong>{targetUser && formatCurrency(parsedAmount, targetUser.currency)}</strong> to{' '}
            <strong>{targetUser?.email}</strong>?
          </p>
          <p className="text-xs text-[#3E4540] break-words">Reason: {reason} · Admin: {adminEmail}</p>
          <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={handleConfirm}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 bg-[#177B57] text-[#FCFBF8] text-xs font-medium rounded-lg"
            >
              <Check className="w-4 h-4 shrink-0" />
              <span>{busy ? 'Processing...' : 'Confirm & Post Ledger Entry'}</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="px-4 py-2.5 border border-[#B8B2A6] text-xs rounded-lg"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
