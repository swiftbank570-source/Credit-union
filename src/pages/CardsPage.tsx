import { useEffect, useMemo, useState } from 'react';
import { Eye, EyeOff, Plus, X } from 'lucide-react';
import {
  addDoc,
  collection,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { pushNotification } from '../lib/api';
import { CURRENCIES, formatCurrency, formatDateTime, type CurrencyCode } from '../lib/constants';
import type { CardApplication, CardLevel, CardType, VirtualCard } from '../lib/types';
import { AppShell } from '../components/AppShell';
import { VirtualCardVisual } from '../components/VirtualCardVisual';

export function CardsPage() {
  const { firebaseUser, profile, authReady } = useAuth();
  const [cards, setCards] = useState<VirtualCard[]>([]);
  const [applications, setApplications] = useState<CardApplication[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [showApply, setShowApply] = useState(false);
  const [selectedCard, setSelectedCard] = useState<VirtualCard | null>(null);
  const [revealDetails, setRevealDetails] = useState(false);
  const [detailTab, setDetailTab] = useState<'info' | 'billing' | 'activity'>('info');

  // Application form state
  const [cardType, setCardType] = useState<CardType>('Visa');
  const [cardLevel, setCardLevel] = useState<CardLevel>('Gold');
  const [currency, setCurrency] = useState<CurrencyCode>(profile?.currency || 'CHF');
  const [dailyLimit, setDailyLimit] = useState('5000');
  const [cardholderName, setCardholderName] = useState(profile?.fullName || '');
  const [billingAddress, setBillingAddress] = useState('');
  const [city, setCity] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (profile?.currency) setCurrency(profile.currency);
    if (profile?.fullName && !cardholderName) setCardholderName(profile.fullName);
  }, [profile?.currency, profile?.fullName, cardholderName]);

  useEffect(() => {
    if (!authReady || !firebaseUser?.uid) return;
    const unsubCards = onSnapshot(
      query(collection(db, 'cards'), where('userId', '==', firebaseUser.uid), limit(25)),
      (snap) => {
        setCards(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VirtualCard, 'id'>) })));
      },
      () => {}
    );
    const unsubApps = onSnapshot(
      query(collection(db, 'cardApplications'), where('userId', '==', firebaseUser.uid), limit(25)),
      (snap) => {
        setApplications(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<CardApplication, 'id'>),
          }))
        );
      },
      () => {}
    );
    return () => {
      unsubCards();
      unsubApps();
    };
  }, [authReady, firebaseUser?.uid]);

  const filteredCards = useMemo(() => {
    if (statusFilter === 'all') return cards;
    return cards.filter((c) => c.status === statusFilter);
  }, [cards, statusFilter]);

  const activeCardsCount = cards.filter((c) => c.status === 'active').length;
  const pendingAppsCount = applications.filter((a) => a.status === 'pending').length;
  const accountCurrency = profile?.currency || 'CHF';
  const totalCardBalance = cards
    .filter((c) => c.currency === accountCurrency)
    .reduce((sum, c) => sum + Number(c.balance || 0), 0);

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile) return;
    setError('');
    setMessage('');
    const parsedLimit = Number(dailyLimit);
    if (!Number.isFinite(parsedLimit) || parsedLimit <= 0) {
      setError('Daily spending limit must be greater than zero.');
      return;
    }

    setSubmitting(true);
    try {
      await addDoc(collection(db, 'cardApplications'), {
        userId: firebaseUser.uid,
        userEmail: profile.email,
        cardType,
        cardLevel,
        currency,
        dailyLimit: parsedLimit,
        cardholderName: cardholderName.trim().slice(0, 120),
        billingAddress: billingAddress.trim().slice(0, 200),
        city: city.trim().slice(0, 80),
        postalCode: postalCode.trim().slice(0, 24),
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await pushNotification({
        userId: firebaseUser.uid,
        title: 'Card Application Submitted',
        body: `Your ${cardLevel} ${cardType} (${currency}) application is pending review.`,
        category: 'card',
      });
      setMessage('Card application submitted. It will appear here once approved.');
      setShowApply(false);
      setBillingAddress('');
      setCity('');
      setPostalCode('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'cardApplications');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title="Virtual Cards"
      subtitle="Apply for Standard, Gold, or Platinum cards and inspect approved cards."
    >
      <div className="space-y-6 sm:space-y-8 animate-cu-in min-w-0">
        {/* Card Summary Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-5">
          <div className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl p-5 sm:p-6">
            <p className="text-xs text-[#666E68]">Active Cards</p>
            <p className="mt-2 font-editorial text-3xl sm:text-4xl tabular-nums text-[#102C20]">{activeCardsCount}</p>
          </div>
          <div className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl p-5 sm:p-6">
            <p className="text-xs text-[#666E68]">Pending Applications</p>
            <p className="mt-2 font-editorial text-3xl sm:text-4xl tabular-nums text-[#102C20]">{pendingAppsCount}</p>
          </div>
          <div className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl p-5 sm:p-6">
            <p className="text-xs text-[#666E68]">Total Card Balance ({accountCurrency})</p>
            <p className="mt-2 font-editorial text-2xl sm:text-4xl tabular-nums text-[#102C20] break-words">
              {formatCurrency(totalCardBalance, accountCurrency)}
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-editorial text-2xl sm:text-3xl text-[#102C20]">Your Cards</h2>
            {cards.length > 1 && (
              <div className="flex items-center gap-1 p-1 bg-[#F0ECE3] rounded-lg">
                {(['all', 'active', 'suspended'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize ${
                      statusFilter === st ? 'bg-[#FCFBF8] text-[#102C20] shadow-sm' : 'text-[#666E68]'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setShowApply(true);
              setError('');
              setMessage('');
            }}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#102C20] text-[#FCFBF8] text-sm font-medium rounded-lg hover:bg-[#177B57] transition-colors w-full sm:w-auto"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Apply for New Card</span>
          </button>
        </div>

        {message && (
          <div className="px-4 py-3 rounded-lg bg-[#EFF7F3] border border-[#BBDAC9] text-sm text-[#145338] break-words">
            {message}
          </div>
        )}

        {/* Approved Cards Grid */}
        {filteredCards.length === 0 ? (
          <div className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl p-8 sm:p-10 text-center">
            <p className="text-sm font-medium text-[#102C20]">
              {cards.length === 0 ? 'No issued virtual cards yet' : `No ${statusFilter} cards`}
            </p>
            <p className="text-xs text-[#666E68] mt-1">
              Submit an application to request a Visa, Mastercard, or American Express virtual card.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8">
            {filteredCards.map((card) => (
              <div key={card.id} className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl p-4 sm:p-6 space-y-5 min-w-0">
                <VirtualCardVisual
                  card={card}
                  showFullDetails={selectedCard?.id === card.id && revealDetails}
                />
                <div className="pt-4 border-t border-[#ECE8DF] flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-[#666E68]">
                    Daily Limit:{' '}
                    <span className="font-mono text-[#102C20] tabular-nums">
                      {formatCurrency(card.dailyLimit, card.currency)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCard(card);
                      setRevealDetails(false);
                      setDetailTab('info');
                    }}
                    className="text-xs font-medium text-[#177B57] hover:underline"
                  >
                    View Details
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Pending & Historical Applications */}
        <section className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl overflow-hidden min-w-0">
          <div className="px-5 sm:px-6 py-4 border-b border-[#E3DFD6]">
            <h3 className="font-editorial text-2xl text-[#102C20]">Card Applications</h3>
          </div>
          {applications.length === 0 ? (
            <p className="p-6 text-sm text-[#666E68]">No card applications submitted yet.</p>
          ) : (
            <>
              {/* Mobile cards */}
              <div className="md:hidden divide-y divide-[#ECE8DF]">
                {applications.map((app) => (
                  <div key={app.id} className="p-4 space-y-1.5 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-medium text-[#102C20]">{app.cardLevel} {app.cardType}</p>
                      <span className="text-xs capitalize text-[#3E4540] shrink-0">{app.status}</span>
                    </div>
                    <p className="text-xs text-[#3E4540] truncate">{app.cardholderName}</p>
                    <div className="flex items-center justify-between gap-2 text-xs text-[#666E68] pt-1">
                      <span className="font-mono tabular-nums">
                        {formatCurrency(app.dailyLimit, app.currency)}/day
                      </span>
                      <span>{formatDateTime(app.createdAt)}</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#F7F5F0] text-xs text-[#666E68] border-b border-[#E3DFD6]">
                    <tr>
                      <th className="py-3 px-6 font-medium">Card</th>
                      <th className="py-3 px-4 font-medium">Cardholder</th>
                      <th className="py-3 px-4 font-medium">Daily Limit</th>
                      <th className="py-3 px-4 font-medium">Status</th>
                      <th className="py-3 px-6 font-medium">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECE8DF]">
                    {applications.map((app) => (
                      <tr key={app.id}>
                        <td className="py-3.5 px-6 font-medium text-[#102C20]">
                          {app.cardLevel} {app.cardType}
                        </td>
                        <td className="py-3.5 px-4 text-[#3E4540]">{app.cardholderName}</td>
                        <td className="py-3.5 px-4 font-mono text-xs tabular-nums">
                          {formatCurrency(app.dailyLimit, app.currency)}
                        </td>
                        <td className="py-3.5 px-4 text-xs capitalize text-[#3E4540]">{app.status}</td>
                        <td className="py-3.5 px-6 text-xs text-[#666E68] whitespace-nowrap">
                          {formatDateTime(app.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </div>

      {/* Application Modal */}
      {showApply && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 sm:p-4"
          onClick={() => setShowApply(false)}
        >
          <div
            className="w-full max-w-lg bg-[#FCFBF8] border border-[#D4CFC4] rounded-2xl p-5 sm:p-7 max-h-[90dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 mb-5">
              <h3 className="font-editorial text-2xl text-[#102C20]">Apply for Virtual Card</h3>
              <button type="button" onClick={() => setShowApply(false)} className="p-2 rounded-lg hover:bg-[#ECE8DF] shrink-0">
                <X className="w-4 h-4" />
              </button>
            </div>

            {error && (
              <div className="mb-4 px-4 py-2.5 rounded-lg bg-[#FDF2F2] border border-[#E5B8B8] text-xs text-[#8B1E1E] break-words">
                {error}
              </div>
            )}

            <form onSubmit={handleApply} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#3E4540] mb-1">Card Type</label>
                  <select
                    value={cardType}
                    onChange={(e) => setCardType(e.target.value as CardType)}
                    className="w-full px-3.5 py-2.5 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm"
                  >
                    <option value="Visa">Visa</option>
                    <option value="Mastercard">Mastercard</option>
                    <option value="American Express">American Express</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3E4540] mb-1">Card Level</label>
                  <select
                    value={cardLevel}
                    onChange={(e) => setCardLevel(e.target.value as CardLevel)}
                    className="w-full px-3.5 py-2.5 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm"
                  >
                    <option value="Standard">Standard</option>
                    <option value="Gold">Gold</option>
                    <option value="Platinum">Platinum</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#3E4540] mb-1">Currency</label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                    className="w-full px-3.5 py-2.5 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm"
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} — {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3E4540] mb-1">Daily Spending Limit</label>
                  <input
                    type="number"
                    min={100}
                    max={1000000}
                    required
                    value={dailyLimit}
                    onChange={(e) => setDailyLimit(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm font-mono tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#3E4540] mb-1">Cardholder Name</label>
                <input
                  type="text"
                  required
                  value={cardholderName}
                  onChange={(e) => setCardholderName(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#3E4540] mb-1">Billing Address</label>
                <input
                  type="text"
                  required
                  value={billingAddress}
                  onChange={(e) => setBillingAddress(e.target.value)}
                  placeholder="Street and number"
                  className="w-full px-3.5 py-2.5 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#3E4540] mb-1">City</label>
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3E4540] mb-1">Postal Code</label>
                  <input
                    type="text"
                    required
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="pt-2 flex gap-3">
                <button
                  type="button"
                  onClick={() => setShowApply(false)}
                  className="flex-1 py-2.5 border border-[#D4CFC4] rounded-lg text-sm font-medium text-[#3E4540]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2.5 bg-[#102C20] text-[#FCFBF8] rounded-lg text-sm font-medium hover:bg-[#177B57] disabled:opacity-50"
                >
                  {submitting ? 'Submitting...' : 'Submit Application'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Card Details Modal */}
      {selectedCard && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 sm:p-4"
          onClick={() => setSelectedCard(null)}
        >
          <div
            className="w-full max-w-lg bg-[#FCFBF8] border border-[#D4CFC4] rounded-2xl p-5 sm:p-6 space-y-5 max-h-[90dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-editorial text-2xl text-[#102C20] truncate">
                {selectedCard.cardLevel} {selectedCard.cardType}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedCard(null)}
                className="p-2 rounded-lg hover:bg-[#ECE8DF] shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <VirtualCardVisual card={selectedCard} showFullDetails={revealDetails} />

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="grid grid-cols-3 sm:flex items-center gap-1 p-1 bg-[#F0ECE3] rounded-lg">
                {(['info', 'billing', 'activity'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setDetailTab(t)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize ${
                      detailTab === t ? 'bg-[#FCFBF8] text-[#102C20] shadow-sm' : 'text-[#666E68]'
                    }`}
                  >
                    {t === 'info' ? 'Card Info' : t === 'billing' ? 'Billing' : 'Activity'}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setRevealDetails((v) => !v)}
                className="inline-flex items-center justify-center sm:justify-start gap-1.5 text-xs font-medium text-[#177B57] py-1.5"
              >
                {revealDetails ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {revealDetails ? 'Mask Demo Details' : 'Show Demo Details'}
              </button>
            </div>

            {detailTab === 'info' && (
              <div className="divide-y divide-[#ECE8DF] text-sm">
                <div className="py-2.5 flex justify-between gap-3">
                  <span className="text-[#666E68]">Status</span>
                  <span className="capitalize font-medium text-[#102C20]">{selectedCard.status}</span>
                </div>
                <div className="py-2.5 flex justify-between gap-3">
                  <span className="text-[#666E68]">Currency</span>
                  <span className="font-mono text-[#102C20]">{selectedCard.currency}</span>
                </div>
                <div className="py-2.5 flex justify-between gap-3">
                  <span className="text-[#666E68]">Daily Limit</span>
                  <span className="font-mono tabular-nums text-[#102C20]">
                    {formatCurrency(selectedCard.dailyLimit, selectedCard.currency)}
                  </span>
                </div>
                <div className="py-2.5 flex justify-between gap-3">
                  <span className="text-[#666E68]">Issued</span>
                  <span className="text-xs text-[#3E4540] text-right">{formatDateTime(selectedCard.createdAt)}</span>
                </div>
              </div>
            )}

            {detailTab === 'billing' && (
              <div className="text-sm space-y-2 text-[#3E4540] break-words">
                <p><strong>Cardholder:</strong> {selectedCard.cardholderName}</p>
                <p><strong>Address:</strong> {selectedCard.billingAddress || '—'}</p>
                <p><strong>City / Postal:</strong> {selectedCard.city || '—'} {selectedCard.postalCode || ''}</p>
              </div>
            )}

            {detailTab === 'activity' && (
              <p className="text-xs text-[#666E68] py-4">
                No simulated card charges recorded for this card yet.
              </p>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
