import { useState } from 'react';
import { AlertCircle, Check, CheckCircle2, Copy } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { submitVerifiedTransfer } from '../lib/api';
import { formatCurrency, SUPPORTED_COUNTRIES } from '../lib/constants';
import type { TransferChannel } from '../lib/types';
import { AppShell } from '../components/AppShell';
import { PinKeypad } from '../components/PinKeypad';

const INTL_CHANNELS: { id: TransferChannel; label: string }[] = [
  { id: 'wire', label: 'Wire Transfer' },
  { id: 'crypto', label: 'Cryptocurrency' },
  { id: 'paypal', label: 'PayPal' },
  { id: 'wise', label: 'Wise' },
  { id: 'cashapp', label: 'Cash App' },
  { id: 'other', label: 'More Options' },
];

export function TransferPage() {
  const { profile } = useAuth();
  const [category, setCategory] = useState<'local' | 'international'>('local');
  const [channel, setChannel] = useState<TransferChannel>('wire');
  const [recipientName, setRecipientName] = useState('');
  const [recipientAccount, setRecipientAccount] = useState('');
  const [bicSwift, setBicSwift] = useState('');
  const [bankName, setBankName] = useState('');
  const [country, setCountry] = useState(profile?.country || 'Switzerland');
  const [amountInput, setAmountInput] = useState('');
  const [note, setNote] = useState('');
  const [pin, setPin] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [warning, setWarning] = useState<{ title: string; message: string } | null>(null);
  const [successRef, setSuccessRef] = useState<string | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);

  const currency = profile?.currency || 'CHF';
  const balance = Number(profile?.balance || 0);
  const parsedAmount = Number(amountInput);
  const hasValidAmount = Number.isFinite(parsedAmount) && parsedAmount > 0;
  const remaining = hasValidAmount ? balance - parsedAmount : balance;

  const setPercentAmount = (pct: number) => {
    const val = Math.floor(balance * pct * 100) / 100;
    if (val > 0) setAmountInput(String(val));
  };

  const handleCopyRef = async () => {
    if (!successRef) return;
    try {
      await navigator.clipboard.writeText(successRef);
      setCopiedRef(true);
      window.setTimeout(() => setCopiedRef(false), 1600);
    } catch {
      // ignore
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setWarning(null);
    setSuccessRef(null);

    if (pin.length !== 4) {
      setWarning({
        title: 'Transaction PIN Required',
        message: 'Please enter your four-digit transaction PIN on the keypad below.',
      });
      return;
    }

    const amount = Number(amountInput);
    if (!Number.isFinite(amount) || amount <= 0) {
      setWarning({
        title: 'Invalid Amount',
        message: 'Please enter a transfer amount greater than zero.',
      });
      return;
    }

    if (category === 'international' && channel === 'wire' && !bicSwift.trim()) {
      setWarning({
        title: 'BIC / SWIFT Required',
        message: 'Please provide the recipient bank BIC/SWIFT code for international wire transfers.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const result = await submitVerifiedTransfer({
        user: profile,
        category,
        channel: category === 'local' ? 'local_iban' : channel,
        recipientName,
        recipientAccount,
        bicSwift: category === 'international' ? bicSwift : '',
        bankName: category === 'international' ? bankName : '',
        country: category === 'international' ? country : profile.country || 'Switzerland',
        amount,
        currency,
        note,
        pin,
      });

      if (!result.ok) {
        setWarning({ title: result.title, message: result.message });
        setPin('');
        return;
      }

      setSuccessRef(result.reference);
      setRecipientName('');
      setRecipientAccount('');
      setBicSwift('');
      setBankName('');
      setAmountInput('');
      setNote('');
      setPin('');
    } catch (err) {
      setWarning({
        title: 'Transfer Unavailable',
        message: err instanceof Error ? err.message : 'Unable to process transfer right now.',
      });
      setPin('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title="Transfers"
      subtitle={`Send ${currency} securely via local IBAN or international channels.`}
    >
      <div className="max-w-3xl mx-auto space-y-5 sm:space-y-6 animate-cu-in min-w-0">
        {/* Balance & Mode Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl p-4 sm:p-5">
          <div className="min-w-0">
            <p className="text-xs text-[#666E68]">Available to Transfer</p>
            <p className="font-editorial text-2xl sm:text-3xl text-[#102C20] tabular-nums break-words">
              {formatCurrency(balance, currency)}
            </p>
          </div>
          <div className="grid grid-cols-2 sm:flex items-center gap-1 p-1 bg-[#F0ECE3] rounded-lg w-full sm:w-auto shrink-0">
            <button
              type="button"
              onClick={() => {
                setCategory('local');
                setWarning(null);
              }}
              className={`px-3 sm:px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                category === 'local' ? 'bg-[#102C20] text-[#FCFBF8]' : 'text-[#3E4540]'
              }`}
            >
              Local Transfer
            </button>
            <button
              type="button"
              onClick={() => {
                setCategory('international');
                setWarning(null);
              }}
              className={`px-3 sm:px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                category === 'international' ? 'bg-[#102C20] text-[#FCFBF8]' : 'text-[#3E4540]'
              }`}
            >
              International
            </button>
          </div>
        </div>

        {/* Inline red security restriction warning */}
        {warning && (
          <div
            role="alert"
            className="rounded-xl bg-[#FDF2F2] border border-[#E0A3A3] p-4 sm:p-5 flex items-start gap-3 text-[#8B1E1E]"
          >
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <h3 className="text-sm font-semibold break-words">{warning.title}</h3>
              <p className="text-sm mt-1 leading-relaxed break-words">{warning.message}</p>
            </div>
          </div>
        )}

        {successRef && (
          <div className="rounded-xl bg-[#EFF7F3] border border-[#BBDAC9] p-4 sm:p-5 flex items-start justify-between gap-3 text-[#145338]">
            <div className="flex items-start gap-3 min-w-0">
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <h3 className="text-sm font-semibold">Transfer Completed</h3>
                <p className="text-sm mt-1 break-words">
                  Reference <span className="font-mono font-semibold break-all">{successRef}</span> has been posted to your transaction ledger.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleCopyRef}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-[#BBDAC9] rounded-lg bg-white/70 hover:bg-white shrink-0"
            >
              {copiedRef ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{copiedRef ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl p-5 sm:p-8 space-y-6">
          {category === 'international' && (
            <div>
              <p className="text-xs font-medium text-[#3E4540] mb-2.5">Transfer Channel</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-2.5">
                {INTL_CHANNELS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setChannel(item.id)}
                    className={`px-3 py-2.5 rounded-lg border text-xs font-medium transition-colors ${
                      channel === item.id
                        ? 'bg-[#102C20] text-[#FCFBF8] border-[#102C20]'
                        : 'bg-[#F7F5F0] text-[#171A18] border-[#DFDBD2] hover:border-[#102C20]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="trf-name" className="block text-xs font-medium text-[#3E4540] mb-1.5">
                Recipient Name
              </label>
              <input
                id="trf-name"
                type="text"
                required
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="Full name or company"
                className="w-full px-4 py-2.5 bg-[#FCFBF8] border border-[#D4CFC4] rounded-lg text-sm focus:outline-none focus:border-[#102C20]"
              />
            </div>

            <div>
              <label htmlFor="trf-acc" className="block text-xs font-medium text-[#3E4540] mb-1.5">
                {category === 'local'
                  ? 'Account Number or IBAN'
                  : channel === 'crypto'
                  ? 'Wallet Address'
                  : channel === 'paypal' || channel === 'wise'
                  ? 'Recipient Email / Account Tag'
                  : 'IBAN / Account Number'}
              </label>
              <input
                id="trf-acc"
                type="text"
                required
                value={recipientAccount}
                onChange={(e) => setRecipientAccount(e.target.value)}
                placeholder={category === 'local' ? 'CH93 0076 ... or account number' : 'Recipient destination'}
                className="w-full px-4 py-2.5 bg-[#FCFBF8] border border-[#D4CFC4] rounded-lg text-sm font-mono focus:outline-none focus:border-[#102C20]"
              />
            </div>
          </div>

          {category === 'international' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="trf-bank" className="block text-xs font-medium text-[#3E4540] mb-1.5">
                  Bank / Platform
                </label>
                <input
                  id="trf-bank"
                  type="text"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-4 py-2.5 bg-[#FCFBF8] border border-[#D4CFC4] rounded-lg text-sm focus:outline-none focus:border-[#102C20]"
                />
              </div>
              <div>
                <label htmlFor="trf-bic" className="block text-xs font-medium text-[#3E4540] mb-1.5">
                  BIC / SWIFT
                </label>
                <input
                  id="trf-bic"
                  type="text"
                  value={bicSwift}
                  onChange={(e) => setBicSwift(e.target.value.toUpperCase())}
                  placeholder="e.g. COBADEFFXXX"
                  className="w-full px-4 py-2.5 bg-[#FCFBF8] border border-[#D4CFC4] rounded-lg text-sm font-mono focus:outline-none focus:border-[#102C20]"
                />
              </div>
              <div>
                <label htmlFor="trf-country" className="block text-xs font-medium text-[#3E4540] mb-1.5">
                  Destination Country
                </label>
                <select
                  id="trf-country"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="w-full px-3 py-2.5 bg-[#FCFBF8] border border-[#D4CFC4] rounded-lg text-sm focus:outline-none focus:border-[#102C20]"
                >
                  {SUPPORTED_COUNTRIES.map((c) => (
                    <option key={c.code} value={c.name}>{c.name}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="trf-amount" className="block text-xs font-medium text-[#3E4540]">
                  Amount ({currency})
                </label>
                {balance > 0 && (
                  <div className="flex items-center gap-1.5">
                    {[
                      { label: '25%', pct: 0.25 },
                      { label: '50%', pct: 0.5 },
                      { label: 'Max', pct: 1 },
                    ].map((b) => (
                      <button
                        key={b.label}
                        type="button"
                        onClick={() => setPercentAmount(b.pct)}
                        className="px-2 py-0.5 text-[10px] font-medium border border-[#D4CFC4] rounded bg-[#F7F5F0] text-[#102C20] hover:bg-[#ECE8DF]"
                      >
                        {b.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <input
                id="trf-amount"
                type="number"
                min={0.01}
                step="0.01"
                required
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="0.00"
                className="w-full px-4 py-2.5 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg font-mono text-base tabular-nums focus:outline-none focus:border-[#102C20]"
              />
              {hasValidAmount && (
                <p
                  className={`text-[11px] font-mono tabular-nums ${
                    remaining < 0 ? 'text-[#8B1E1E]' : 'text-[#666E68]'
                  }`}
                >
                  Remaining balance: {formatCurrency(remaining, currency)}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="trf-note" className="block text-xs font-medium text-[#3E4540] mb-1.5">
                Optional Note
              </label>
              <input
                id="trf-note"
                type="text"
                maxLength={300}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Payment reference or memo"
                className="w-full px-4 py-2.5 bg-[#FCFBF8] border border-[#D4CFC4] rounded-lg text-sm focus:outline-none focus:border-[#102C20]"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[#ECE8DF]">
            <PinKeypad
              value={pin}
              onChange={setPin}
              disabled={submitting}
              label="Enter your 4-digit Transaction PIN to authorize"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 bg-[#102C20] text-[#FCFBF8] text-sm font-medium rounded-lg hover:bg-[#177B57] transition-colors disabled:opacity-50"
          >
            {submitting ? 'Verifying & Processing...' : `Send ${currency} Transfer`}
          </button>
        </form>
      </div>
    </AppShell>
  );
}
