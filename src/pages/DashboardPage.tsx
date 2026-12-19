import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Check,
  Copy,
  CreditCard,
  PlusCircle,
} from 'lucide-react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { AppShell } from '../components/AppShell';
import { formatCurrency, formatDateTime } from '../lib/constants';
import type { TransactionRecord, VirtualCard } from '../lib/types';

export function DashboardPage() {
  const { firebaseUser, profile, authReady } = useAuth();
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [cards, setCards] = useState<VirtualCard[]>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!authReady || !firebaseUser?.uid) return;
    const txQuery = query(
      collection(db, 'transactions'),
      where('userId', '==', firebaseUser.uid),
      limit(25)
    );
    const unsubTx = onSnapshot(
      txQuery,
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
        setTransactions(list);
      },
      () => {}
    );

    const cardQuery = query(
      collection(db, 'cards'),
      where('userId', '==', firebaseUser.uid),
      limit(10)
    );
    const unsubCards = onSnapshot(
      cardQuery,
      (snap) => {
        setCards(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VirtualCard, 'id'>) })));
      },
      () => {}
    );

    return () => {
      unsubTx();
      unsubCards();
    };
  }, [authReady, firebaseUser?.uid]);

  const currency = profile?.currency || 'CHF';
  const balance = Number(profile?.balance || 0);

  const handleCopy = async (value: string, key: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // clipboard blocked
    }
  };

  // Build simple running ledger chart data from real transactions
  const chartData = (() => {
    const recent = [...transactions].reverse().slice(-8);
    if (recent.length === 0) {
      return [
        { label: 'Start', value: balance },
        { label: 'Today', value: balance },
      ];
    }
    let running = balance;
    const points = recent
      .slice()
      .reverse()
      .map((tx) => {
        const current = running;
        running = tx.direction === 'credit' ? Math.max(0, running - tx.amount) : running + tx.amount;
        return {
          label: tx.reference.slice(-4),
          value: Number(current.toFixed(2)),
        };
      })
      .reverse();
    return points;
  })();

  const firstName = (profile?.fullName || 'Member').split(/\s+/)[0];

  return (
    <AppShell
      title={`Welcome, ${firstName}`}
      subtitle={`${profile?.country || 'Switzerland'} · ${currency} Account`}
    >
      <div className="space-y-8 animate-cu-in">
        {/* Account Hero Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 bg-[#102C20] text-[#FCFBF8] rounded-2xl p-6 sm:p-8 flex flex-col justify-between min-h-[220px]">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs text-[#C8D3CC]">Available Balance</p>
                <p className="mt-2 font-editorial text-4xl sm:text-5xl tabular-nums tracking-tight text-[#FCFBF8]">
                  {formatCurrency(balance, currency)}
                </p>
              </div>
              <span className="text-xs font-mono text-[#DFC996]">
                {currency} · {profile?.status === 'active' ? 'Active' : profile?.status || 'Active'}
              </span>
            </div>

            <div className="mt-8 pt-5 border-t border-[#1E4E3A] flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap gap-x-8 gap-y-2 text-xs">
                <div>
                  <span className="text-[#A8B8AE] block">Account Number</span>
                  <button
                    type="button"
                    onClick={() => handleCopy(profile?.accountNumber || '', 'acc')}
                    className="inline-flex items-center gap-1.5 font-mono tabular-nums text-[#FCFBF8] mt-0.5 hover:text-[#DFC996]"
                  >
                    <span>{profile?.accountNumber || '—'}</span>
                    {copiedKey === 'acc' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5 opacity-75" />}
                  </button>
                </div>
                {profile?.iban && (
                  <div>
                    <span className="text-[#A8B8AE] block">IBAN</span>
                    <button
                      type="button"
                      onClick={() => handleCopy(profile.iban || '', 'iban')}
                      className="inline-flex items-center gap-1.5 font-mono tabular-nums text-[#FCFBF8] mt-0.5 hover:text-[#DFC996]"
                    >
                      <span>{profile.iban}</span>
                      {copiedKey === 'iban' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5 opacity-75" />}
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                <Link
                  to="/topup"
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#177B57] text-[#FCFBF8] text-xs font-medium rounded-lg hover:bg-[#1E9469] transition-colors whitespace-nowrap"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  Top Up
                </Link>
                <Link
                  to="/transfer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#C6A664] text-[#111412] text-xs font-medium rounded-lg hover:bg-[#DFC996] transition-colors whitespace-nowrap"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  Transfer
                </Link>
                <Link
                  to="/cards"
                  className="inline-flex items-center gap-1.5 px-4 py-2 border border-[#3E6A56] text-[#FCFBF8] text-xs font-medium rounded-lg hover:bg-[#1E4E3A] transition-colors whitespace-nowrap"
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  Cards
                </Link>
              </div>
            </div>
          </div>

          <div className="lg:col-span-4 bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl p-6 flex flex-col justify-between">
            <div>
              <p className="text-xs font-medium text-[#666E68]">Account Snapshot</p>
              <div className="mt-5 divide-y divide-[#ECE8DF]">
                <div className="py-3 flex items-center justify-between text-sm">
                  <span className="text-[#3E4540]">Active Cards</span>
                  <span className="font-mono font-semibold tabular-nums text-[#102C20]">
                    {cards.filter((c) => c.status === 'active').length}
                  </span>
                </div>
                <div className="py-3 flex items-center justify-between text-sm">
                  <span className="text-[#3E4540]">Completed Transfers</span>
                  <span className="font-mono font-semibold tabular-nums text-[#102C20]">
                    {profile?.transferCount || 0}
                  </span>
                </div>
                <div className="py-3 flex items-center justify-between text-sm">
                  <span className="text-[#3E4540]">Daily Limit</span>
                  <span className="font-mono font-semibold tabular-nums text-[#102C20]">
                    {formatCurrency(profile?.dailyTransferLimit || 250000, currency)}
                  </span>
                </div>
              </div>
            </div>

            {!profile?.pinSet && (
              <Link
                to="/profile"
                className="mt-4 block text-center py-2.5 text-xs font-medium text-[#8B1E1E] bg-[#FDF2F2] border border-[#E5B8B8] rounded-lg hover:bg-[#FAE6E6]"
              >
                Set your 4-digit transaction PIN
              </Link>
            )}
          </div>
        </div>

        {/* Balance Curve */}
        <section className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-editorial text-2xl text-[#102C20]">Balance Overview</h2>
              <p className="text-xs text-[#666E68]">Recent ledger progression in {currency}</p>
            </div>
          </div>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="cuFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#177B57" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#177B57" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#666E68' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#666E68' }} axisLine={false} tickLine={false} width={72} />
                <Tooltip
                  formatter={(val: unknown) => formatCurrency(Number(val || 0), currency)}
                  contentStyle={{
                    backgroundColor: '#FCFBF8',
                    borderColor: '#D4CFC4',
                    borderRadius: 10,
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="value"
                  stroke="#102C20"
                  strokeWidth={2}
                  fill="url(#cuFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Recent Activity */}
        <section className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl overflow-hidden">
          <div className="px-6 py-5 border-b border-[#E3DFD6] flex items-center justify-between">
            <h2 className="font-editorial text-2xl text-[#102C20]">Recent Transactions</h2>
            <Link to="/transactions" className="text-xs font-medium text-[#177B57] hover:underline">
              View All
            </Link>
          </div>

          {transactions.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-[#102C20]">No transactions yet</p>
              <p className="text-xs text-[#666E68] mt-1">
                Submit a funding request from Top Up to get started.
              </p>
              <Link
                to="/topup"
                className="mt-4 inline-flex items-center px-4 py-2 bg-[#102C20] text-[#FCFBF8] text-xs font-medium rounded-lg"
              >
                Fund Your Account
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F7F5F0] text-xs text-[#666E68] border-b border-[#E3DFD6]">
                  <tr>
                    <th className="py-3 px-6 font-medium">Description</th>
                    <th className="py-3 px-4 font-medium">Reference</th>
                    <th className="py-3 px-4 font-medium">Date</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-6 font-medium text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECE8DF]">
                  {transactions.slice(0, 6).map((tx) => {
                    const isCredit = tx.direction === 'credit';
                    return (
                      <tr key={tx.id} className="hover:bg-[#FAF8F4]">
                        <td className="py-3.5 px-6">
                          <div className="flex items-center gap-3">
                            <span
                              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                isCredit ? 'bg-[#E9F5EF] text-[#177B57]' : 'bg-[#F3F0EA] text-[#102C20]'
                              }`}
                            >
                              {isCredit ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                            </span>
                            <div>
                              <p className="font-medium text-[#171A18]">{tx.title}</p>
                              <p className="text-xs text-[#666E68]">{tx.counterparty || tx.type.replace(/_/g, ' ')}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs text-[#666E68] whitespace-nowrap">{tx.reference}</td>
                        <td className="py-3.5 px-4 text-xs text-[#666E68] whitespace-nowrap">{formatDateTime(tx.createdAt)}</td>
                        <td className="py-3.5 px-4 text-xs capitalize text-[#3E4540] whitespace-nowrap">{tx.status}</td>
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
        </section>
      </div>
    </AppShell>
  );
}
