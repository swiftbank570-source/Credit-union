import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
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
            const ta = a.createdAt && typeof (a.createdAt as { toMillis?: () => number }).toMillis === 'function'
              ? (a.createdAt as { toMillis: () => number }).toMillis()
              : 0;
            const tb = b.createdAt && typeof (b.createdAt as { toMillis?: () => number }).toMillis === 'function'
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

  return (
    <AppShell title="Transactions" subtitle="Complete account ledger with references and statuses.">
      <div className="space-y-6 animate-cu-in">
        <div className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl p-4 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#666E68] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search reference or counterparty..."
              className="w-full pl-10 pr-4 py-2 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm focus:outline-none focus:border-[#102C20]"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3.5 py-2 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm"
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
            className="px-3.5 py-2 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="completed">Completed</option>
            <option value="rejected">Rejected</option>
            <option value="reversed">Reversed</option>
            <option value="voided">Voided</option>
          </select>
        </div>

        <div className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl overflow-hidden">
          {filtered.length === 0 ? (
            <p className="p-10 text-center text-sm text-[#666E68]">
              No matching transactions found.
            </p>
          ) : (
            <div className="overflow-x-auto">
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
                      <tr key={tx.id} className="hover:bg-[#FAF8F4]">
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
          )}
        </div>
      </div>
    </AppShell>
  );
}
