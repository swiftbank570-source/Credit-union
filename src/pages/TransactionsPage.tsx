import { useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Check, Copy, Download, Search, X } from 'lucide-react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { formatCurrency, formatDateTime } from '../lib/constants';
import type { TransactionRecord } from '../lib/types';
import { AppShell } from '../components/AppShell';

export function TransactionsPage() {
  const { firebaseUser, authReady } = useAuth();
  const [items, setItems] = useState<TransactionRecord[]>([]);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selected, setSelected] = useState<TransactionRecord | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);

  useEffect(() => {
    if (!authReady || !firebaseUser?.uid) return;
    const q = query(
      collection(db, 'transactions'),
      where('userId', '==', firebaseUser.uid),
      limit(100)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<TransactionRecord, 'id'>) }))
          .sort((a, b) => {
            const ta =
              a.createdAt && typeof (a.createdAt as { toMillis?: () => number }).toMillis === 'function'
                ? (a.createdAt as { toMillis: () => number }).toMillis()
                : 0;
            const tb =
              b.createdAt && typeof (b.createdAt as { toMillis?: () => number }).toMillis === 'function'
                ? (b.createdAt as { toMillis: () => number }).toMillis()
                : 0;
            return tb - ta;
          });
        setItems(list);
      },
      () => {}
    );
    return () => unsub();
  }, [authReady, firebaseUser?.uid]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return items.filter((tx) => {
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (statusFilter !== 'all' && tx.status !== statusFilter) return false;
      if (!term) return true;
      return (
        tx.reference.toLowerCase().includes(term) ||
        tx.title.toLowerCase().includes(term) ||
        (tx.counterparty || '').toLowerCase().includes(term)
      );
    });
  }, [items, search, typeFilter, statusFilter]);

  const handleExportCsv = () => {
    if (filtered.length === 0) return;
    const escape = (val: string) => `"${val.replace(/"/g, '""')}"`;
    const headers = ['Reference', 'Title', 'Type', 'Direction', 'Amount', 'Currency', 'Status', 'Counterparty', 'Date'];
    const rows = filtered.map((tx) =>
      [
        tx.reference,
        tx.title,
        tx.type,
        tx.direction,
        String(tx.amount),
        tx.currency,
        tx.status,
        tx.counterparty || '',
        formatDateTime(tx.createdAt),
      ]
        .map(escape)
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `credit-union-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopyRef = async (ref: string) => {
    try {
      await navigator.clipboard.writeText(ref);
      setCopiedRef(true);
      window.setTimeout(() => setCopiedRef(false), 1600);
    } catch {
      // ignore
    }
  };

  return (
    <AppShell title="Transactions" subtitle="Complete account ledger with references and statuses.">
      <div className="space-y-5 sm:space-y-6 animate-cu-in min-w-0">
        <div className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row gap-2.5 sm:gap-3">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#666E68] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search reference or counterparty..."
              className="w-full pl-10 pr-4 py-2.5 sm:py-2 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm focus:outline-none focus:border-[#102C20]"
            />
          </div>
          <div className="grid grid-cols-2 sm:flex gap-2.5">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="px-3 py-2.5 sm:py-2 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-xs sm:text-sm"
            >
              <option value="all">All Types</option>
              <option value="deposit">Deposits</option>
              <option value="transfer_out">Transfers Out</option>
              <option value="adjustment">Adjustments</option>
              <option value="reversal">Reversals</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2.5 sm:py-2 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-xs sm:text-sm"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="completed">Completed</option>
              <option value="rejected">Rejected</option>
              <option value="reversed">Reversed</option>
              <option value="voided">Voided</option>
            </select>
          </div>
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 border border-[#D4CFC4] bg-[#FCFBF8] hover:bg-[#ECE8DF] text-xs font-medium text-[#102C20] rounded-lg disabled:opacity-40 shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>

        <div className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl overflow-hidden min-w-0">
          {filtered.length === 0 ? (
            <p className="p-10 text-center text-sm text-[#666E68]">
              No matching transactions found.
            </p>
          ) : (
            <>
              {/* Mobile Cards */}
              <div className="md:hidden divide-y divide-[#ECE8DF]">
                {filtered.map((tx) => {
                  const isCredit = tx.direction === 'credit';
                  return (
                    <button
                      key={tx.id}
                      type="button"
                      onClick={() => setSelected(tx)}
                      className="w-full p-4 text-left flex items-start justify-between gap-3 hover:bg-[#FAF8F4] transition-colors"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span
                          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                            isCredit ? 'bg-[#E9F5EF] text-[#177B57]' : 'bg-[#F3F0EA] text-[#102C20]'
                          }`}
                        >
                          {isCredit ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#171A18] truncate">{tx.title}</p>
                          <p className="text-[11px] font-mono text-[#666E68] truncate">{tx.reference}</p>
                          <p className="text-[11px] text-[#666E68] mt-1 capitalize">
                            {tx.status} · {formatDateTime(tx.createdAt)}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`font-mono text-xs font-semibold tabular-nums shrink-0 text-right ${
                          isCredit ? 'text-[#177B57]' : 'text-[#171A18]'
                        }`}
                      >
                        {isCredit ? '+' : '−'} {formatCurrency(tx.amount, tx.currency)}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#F7F5F0] text-xs text-[#666E68] border-b border-[#E3DFD6]">
                    <tr>
                      <th className="py-3 px-6 font-medium">Reference</th>
                      <th className="py-3 px-4 font-medium">Details</th>
                      <th className="py-3 px-4 font-medium">Type</th>
                      <th className="py-3 px-4 font-medium">Status</th>
                      <th className="py-3 px-4 font-medium">Date</th>
                      <th className="py-3 px-6 font-medium text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECE8DF]">
                    {filtered.map((tx) => {
                      const isCredit = tx.direction === 'credit';
                      return (
                        <tr
                          key={tx.id}
                          onClick={() => setSelected(tx)}
                          className="hover:bg-[#FAF8F4] cursor-pointer"
                        >
                          <td className="py-3.5 px-6 font-mono text-xs text-[#102C20] whitespace-nowrap">{tx.reference}</td>
                          <td className="py-3.5 px-4">
                            <p className="font-medium text-[#171A18]">{tx.title}</p>
                            {tx.description && <p className="text-xs text-[#666E68]">{tx.description}</p>}
                          </td>
                          <td className="py-3.5 px-4 text-xs capitalize text-[#3E4540] whitespace-nowrap">
                            {tx.type.replace(/_/g, ' ')}
                          </td>
                          <td className="py-3.5 px-4 text-xs capitalize text-[#3E4540] whitespace-nowrap">
                            {tx.status}
                          </td>
                          <td className="py-3.5 px-4 text-xs text-[#666E68] whitespace-nowrap">
                            {formatDateTime(tx.createdAt)}
                          </td>
                          <td
                            className={`py-3.5 px-6 text-right font-mono font-medium tabular-nums whitespace-nowrap ${
                              isCredit ? 'text-[#177B57]' : 'text-[#171A18]'
                            }`}
                          >
                            {isCredit ? '+' : '−'} {formatCurrency(tx.amount, tx.currency)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Transaction Detail Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 sm:p-4"
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full max-w-md bg-[#FCFBF8] border border-[#D4CFC4] rounded-2xl p-5 sm:p-6 space-y-4 max-h-[90dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs text-[#666E68] capitalize">{selected.type.replace(/_/g, ' ')}</p>
                <h3 className="font-editorial text-2xl text-[#102C20] break-words">{selected.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-2 rounded-lg hover:bg-[#ECE8DF] shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 rounded-xl bg-[#F7F5F0] border border-[#DFDBD2]">
              <p className="text-[11px] text-[#666E68]">Amount</p>
              <p
                className={`font-editorial text-3xl tabular-nums mt-0.5 ${
                  selected.direction === 'credit' ? 'text-[#177B57]' : 'text-[#102C20]'
                }`}
              >
                {selected.direction === 'credit' ? '+' : '−'} {formatCurrency(selected.amount, selected.currency)}
              </p>
            </div>

            <div className="divide-y divide-[#ECE8DF] text-xs sm:text-sm">
              <div className="py-2.5 flex items-center justify-between gap-3">
                <span className="text-[#666E68] shrink-0">Reference</span>
                <button
                  type="button"
                  onClick={() => handleCopyRef(selected.reference)}
                  className="inline-flex items-center gap-1.5 font-mono text-xs text-[#102C20] hover:text-[#177B57] break-all text-right"
                >
                  <span>{selected.reference}</span>
                  {copiedRef ? <Check className="w-3.5 h-3.5 shrink-0" /> : <Copy className="w-3.5 h-3.5 shrink-0" />}
                </button>
              </div>
              <div className="py-2.5 flex justify-between gap-3">
                <span className="text-[#666E68] shrink-0">Status</span>
                <span className="capitalize font-medium text-[#102C20]">{selected.status}</span>
              </div>
              <div className="py-2.5 flex justify-between gap-3">
                <span className="text-[#666E68] shrink-0">Counterparty</span>
                <span className="text-right text-[#3E4540] break-words">{selected.counterparty || '—'}</span>
              </div>
              <div className="py-2.5 flex justify-between gap-3">
                <span className="text-[#666E68] shrink-0">Date</span>
                <span className="text-right text-[#3E4540]">{formatDateTime(selected.createdAt)}</span>
              </div>
              {selected.description && (
                <div className="py-2.5 space-y-1">
                  <span className="text-[#666E68] block">Description</span>
                  <p className="text-xs text-[#3E4540] leading-relaxed break-words">{selected.description}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
