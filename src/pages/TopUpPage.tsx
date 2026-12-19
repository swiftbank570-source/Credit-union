import { useEffect, useState } from 'react';
import { Check, Copy, CreditCard, Landmark, Upload } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { addDoc, collection, doc, getDoc, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { makeReference, pushNotification, uploadImageAsset } from '../lib/api';
import {
  DEFAULT_DEPOSIT_SETTINGS,
  formatCurrency,
  sanitizeImageUrl,
  TOPUP_PRESETS,
} from '../lib/constants';
import type { DepositMethod, DepositSettings } from '../lib/types';
import { AppShell } from '../components/AppShell';

type MethodTab = 'bank' | 'card' | 'bitcoin' | 'usdt';
type BankRegion = 'swiss_bank' | 'german_bank';
type UsdtNetwork = 'usdt_trc20' | 'usdt_erc20' | 'usdt_bep20';

export function TopUpPage() {
  const { firebaseUser, profile } = useAuth();
  const [settings, setSettings] = useState<DepositSettings>(DEFAULT_DEPOSIT_SETTINGS);
  const [stage, setStage] = useState<'select' | 'details' | 'submitted'>('select');
  const [methodTab, setMethodTab] = useState<MethodTab>('bank');
  const [bankRegion, setBankRegion] = useState<BankRegion>(
    profile?.country === 'Germany' ? 'german_bank' : 'swiss_bank'
  );
  const [usdtNet, setUsdtNet] = useState<UsdtNetwork>('usdt_trc20');
  const [amountInput, setAmountInput] = useState('1000');
  const [txHash, setTxHash] = useState('');
  const [note, setNote] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedRef, setSubmittedRef] = useState('');

  useEffect(() => {
    getDoc(doc(db, 'settings', 'depositMethods'))
      .then((snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<DepositSettings>;
          setSettings({
            swissBank: { ...DEFAULT_DEPOSIT_SETTINGS.swissBank, ...(data.swissBank || {}) },
            germanBank: { ...DEFAULT_DEPOSIT_SETTINGS.germanBank, ...(data.germanBank || {}) },
            bitcoin: { ...DEFAULT_DEPOSIT_SETTINGS.bitcoin, ...(data.bitcoin || {}) },
            usdt: { ...DEFAULT_DEPOSIT_SETTINGS.usdt, ...(data.usdt || {}) },
          });
        }
      })
      .catch(() => {});
  }, []);

  const currency = profile?.currency || 'CHF';
  const amount = Number(amountInput);

  const selectedMethod: DepositMethod =
    methodTab === 'bank' ? bankRegion : methodTab === 'usdt' ? usdtNet : methodTab;

  const activeBank = bankRegion === 'swiss_bank' ? settings.swissBank : settings.germanBank;

  const activeCryptoAddress =
    methodTab === 'bitcoin'
      ? settings.bitcoin.address
      : usdtNet === 'usdt_trc20'
      ? settings.usdt.trc20Address
      : usdtNet === 'usdt_erc20'
      ? settings.usdt.erc20Address
      : settings.usdt.bep20Address;

  const activeCryptoQr = sanitizeImageUrl(
    methodTab === 'bitcoin'
      ? settings.bitcoin.qrUrl
      : usdtNet === 'usdt_trc20'
      ? settings.usdt.trc20QrUrl
      : usdtNet === 'usdt_erc20'
      ? settings.usdt.erc20QrUrl
      : settings.usdt.bep20QrUrl
  );

  const handleCopy = async (val: string, key: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // ignore
    }
  };

  const handleProceed = () => {
    setError('');
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Please enter a valid deposit amount.');
      return;
    }
    setStage('details');
  };

  const handleSubmitDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile) return;
    setError('');
    setSubmitting(true);
    try {
      let receiptUrl = '';
      if (receiptFile) {
        const uploaded = await uploadImageAsset(receiptFile, 'receipt');
        receiptUrl = uploaded.url;
      }
      const ref = makeReference('DEP');
      const depRef = await addDoc(collection(db, 'deposits'), {
        userId: firebaseUser.uid,
        userEmail: profile.email,
        userName: profile.fullName || profile.email,
        accountNumber: profile.accountNumber,
        method: selectedMethod,
        amount,
        currency,
        status: 'pending',
        txHash: txHash.trim().slice(0, 180),
        receiptUrl: receiptUrl.slice(0, 500),
        note: note.trim().slice(0, 300),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await addDoc(collection(db, 'transactions'), {
        userId: firebaseUser.uid,
        accountNumber: profile.accountNumber,
        reference: ref,
        type: 'deposit',
        direction: 'credit',
        amount,
        currency,
        status: 'pending',
        title: `Deposit request (${selectedMethod.replace(/_/g, ' ')})`,
        description: 'Awaiting verification before balance credit.',
        counterparty: 'CREDIT UNION Clearing',
        relatedId: depRef.id,
        createdBy: firebaseUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await pushNotification({
        userId: firebaseUser.uid,
        title: 'Deposit Request Submitted',
        body: `Your ${formatCurrency(amount, currency)} deposit request is pending verification.`,
        category: 'deposit',
      });

      setSubmittedRef(ref);
      setStage('submitted');
    } catch (err) {
      if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
        handleFirestoreError(err, OperationType.CREATE, 'deposits');
      }
      setError(err instanceof Error ? err.message : 'Unable to submit deposit request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title="Fund Your Account"
      subtitle="Choose your preferred deposit method and amount."
    >
      <div className="max-w-3xl mx-auto animate-cu-in">
        {stage === 'select' && (
          <div className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl p-6 sm:p-8 space-y-7">
            <div>
              <h2 className="font-editorial text-3xl text-[#102C20]">Fund Your Account</h2>
              <p className="text-sm text-[#666E68] mt-1">
                Choose your preferred deposit method and amount.
              </p>
            </div>

            {error && (
              <div className="px-4 py-3 rounded-lg bg-[#FDF2F2] border border-[#E5B8B8] text-sm text-[#8B1E1E]">
                {error}
              </div>
            )}

            <div>
              <p className="text-xs font-medium text-[#3E4540] mb-3">Deposit Method</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { id: 'bank' as const, label: 'Bank Transfer', icon: Landmark },
                  { id: 'card' as const, label: 'Credit / Debit Card', icon: CreditCard },
                  { id: 'bitcoin' as const, label: 'Bitcoin', icon: Landmark },
                  { id: 'usdt' as const, label: 'USDT', icon: Landmark },
                ].map(({ id, label, icon: Icon }) => {
                  const active = methodTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setMethodTab(id)}
                      className={`p-4 rounded-xl border text-left transition-colors ${
                        active
                          ? 'bg-[#102C20] text-[#FCFBF8] border-[#102C20]'
                          : 'bg-[#F7F5F0] text-[#171A18] border-[#DFDBD2] hover:border-[#102C20]'
                      }`}
                    >
                      <Icon className={`w-4 h-4 mb-2 ${active ? 'text-[#DFC996]' : 'text-[#177B57]'}`} />
                      <span className="text-xs font-medium block leading-snug">{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {methodTab === 'bank' && (
              <div className="flex items-center gap-2 p-1 bg-[#F0ECE3] rounded-lg w-fit">
                <button
                  type="button"
                  onClick={() => setBankRegion('swiss_bank')}
                  className={`px-4 py-2 text-xs font-medium rounded-md transition-colors ${
                    bankRegion === 'swiss_bank' ? 'bg-[#FCFBF8] text-[#102C20] shadow-sm' : 'text-[#666E68]'
                  }`}
                >
                  Swiss Bank (CHF)
                </button>
                <button
                  type="button"
                  onClick={() => setBankRegion('german_bank')}
                  className={`px-4 py-2 text-xs font-medium rounded-md transition-colors ${
                    bankRegion === 'german_bank' ? 'bg-[#FCFBF8] text-[#102C20] shadow-sm' : 'text-[#666E68]'
                  }`}
                >
                  German Bank (EUR)
                </button>
              </div>
            )}

            {methodTab === 'usdt' && (
              <div className="flex flex-wrap items-center gap-2 p-1 bg-[#F0ECE3] rounded-lg w-fit">
                {[
                  { id: 'usdt_trc20' as const, label: 'TRC20' },
                  { id: 'usdt_erc20' as const, label: 'ERC20' },
                  { id: 'usdt_bep20' as const, label: 'BEP20' },
                ].map((net) => (
                  <button
                    key={net.id}
                    type="button"
                    onClick={() => setUsdtNet(net.id)}
                    className={`px-4 py-2 text-xs font-medium rounded-md transition-colors ${
                      usdtNet === net.id ? 'bg-[#FCFBF8] text-[#102C20] shadow-sm' : 'text-[#666E68]'
                    }`}
                  >
                    {net.label}
                  </button>
                ))}
              </div>
            )}

            <div>
              <p className="text-xs font-medium text-[#3E4540] mb-3">Select Amount ({currency})</p>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5 mb-4">
                {TOPUP_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAmountInput(String(preset))}
                    className={`py-2.5 text-sm font-mono tabular-nums rounded-lg border transition-colors ${
                      Number(amountInput) === preset
                        ? 'bg-[#177B57] text-[#FCFBF8] border-[#177B57]'
                        : 'bg-[#FCFBF8] text-[#102C20] border-[#D4CFC4] hover:border-[#102C20]'
                    }`}
                  >
                    {preset.toLocaleString()}
                  </button>
                ))}
              </div>

              <label htmlFor="custom-amount" className="block text-xs font-medium text-[#3E4540] mb-1.5">
                Custom Amount ({currency})
              </label>
              <input
                id="custom-amount"
                type="number"
                min={1}
                step="0.01"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                className="w-full px-4 py-3 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg font-mono text-lg tabular-nums focus:outline-none focus:border-[#102C20]"
              />
            </div>

            <button
              type="button"
              onClick={handleProceed}
              className="w-full py-3 bg-[#102C20] text-[#FCFBF8] text-sm font-medium rounded-lg hover:bg-[#177B57] transition-colors"
            >
              Continue to Payment Details
            </button>
          </div>
        )}

        {stage === 'details' && (
          <form onSubmit={handleSubmitDeposit} className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#ECE8DF]">
              <div>
                <p className="text-xs text-[#666E68]">Deposit Summary</p>
                <h2 className="font-editorial text-3xl text-[#102C20] tabular-nums">
                  {formatCurrency(amount, currency)}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setStage('select')}
                className="text-xs font-medium text-[#177B57] hover:underline"
              >
                Change Method / Amount
              </button>
            </div>

            {error && (
              <div className="px-4 py-3 rounded-lg bg-[#FDF2F2] border border-[#E5B8B8] text-sm text-[#8B1E1E]">
                {error}
              </div>
            )}

            {methodTab === 'bank' && (
              <div className="bg-[#F7F5F0] border border-[#DFDBD2] rounded-xl p-5 space-y-3">
                <p className="text-xs font-semibold text-[#102C20]">
                  {bankRegion === 'swiss_bank' ? 'Swiss Bank Transfer Details' : 'German Bank Transfer Details'}
                </p>
                {[
                  { label: 'Bank Name', value: activeBank.bankName, k: 'bn' },
                  { label: 'Account Name', value: activeBank.accountName, k: 'an' },
                  { label: 'IBAN', value: activeBank.iban, k: 'iban' },
                  { label: 'BIC / SWIFT', value: activeBank.bicSwift, k: 'bic' },
                  { label: 'Bank Address', value: activeBank.bankAddress, k: 'addr' },
                  { label: 'Currency', value: activeBank.currency, k: 'cur' },
                ].map((row) => (
                  <div key={row.k} className="flex items-start justify-between gap-4 text-sm">
                    <span className="text-[#666E68] text-xs">{row.label}</span>
                    <button
                      type="button"
                      onClick={() => handleCopy(row.value, row.k)}
                      className="inline-flex items-center gap-1.5 text-right font-mono text-xs text-[#102C20] hover:text-[#177B57]"
                    >
                      <span>{row.value}</span>
                      {copiedKey === row.k ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5 opacity-60" />}
                    </button>
                  </div>
                ))}
              </div>
            )}

            {methodTab === 'card' && (
              <div className="bg-[#F7F5F0] border border-[#DFDBD2] rounded-xl p-5 text-sm text-[#3E4540] leading-relaxed">
                Card funding requests are verified through an authorized payment review desk. Do not enter live card CVV details on this demonstration platform. Submit your request below with any reference note.
              </div>
            )}

            {(methodTab === 'bitcoin' || methodTab === 'usdt') && (
              <div className="bg-[#F7F5F0] border border-[#DFDBD2] rounded-xl p-5 flex flex-col sm:flex-row items-center gap-6">
                <div className="bg-white p-3 rounded-xl border border-[#DFDBD2] shrink-0">
                  {activeCryptoQr ? (
                    <img
                      src={activeCryptoQr}
                      alt="Deposit QR Code"
                      referrerPolicy="no-referrer"
                      className="w-36 h-36 object-contain"
                    />
                  ) : (
                    <QRCodeSVG value={activeCryptoAddress || 'CREDIT_UNION'} size={144} />
                  )}
                </div>
                <div className="space-y-2 min-w-0 flex-1">
                  <p className="text-xs font-semibold text-[#102C20]">
                    {methodTab === 'bitcoin'
                      ? 'Bitcoin (BTC) Address'
                      : `USDT (${usdtNet.replace('usdt_', '').toUpperCase()}) Address`}
                  </p>
                  <p className="font-mono text-xs break-all text-[#171A18] bg-[#FCFBF8] p-3 rounded-lg border border-[#D4CFC4]">
                    {activeCryptoAddress}
                  </p>
                  <button
                    type="button"
                    onClick={() => handleCopy(activeCryptoAddress, 'crypto')}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#177B57] hover:underline"
                  >
                    {copiedKey === 'crypto' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey === 'crypto' ? 'Address copied' : 'Copy address'}
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4">
              <div>
                <label htmlFor="tx-hash" className="block text-xs font-medium text-[#3E4540] mb-1.5">
                  Payment Reference / Transaction Hash (optional)
                </label>
                <input
                  id="tx-hash"
                  type="text"
                  value={txHash}
                  onChange={(e) => setTxHash(e.target.value)}
                  maxLength={180}
                  placeholder="Enter wire reference or blockchain hash"
                  className="w-full px-4 py-2.5 bg-[#FCFBF8] border border-[#D4CFC4] rounded-lg text-sm font-mono focus:outline-none focus:border-[#102C20]"
                />
              </div>

              <div>
                <label htmlFor="dep-receipt" className="block text-xs font-medium text-[#3E4540] mb-1.5">
                  Upload Receipt Proof (PNG, JPEG, WebP — optional)
                </label>
                <label
                  htmlFor="dep-receipt"
                  className="flex items-center justify-center gap-2 px-4 py-3 border border-dashed border-[#B8B2A6] rounded-lg text-xs text-[#3E4540] hover:bg-[#F7F5F0] cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>{receiptFile ? receiptFile.name : 'Choose receipt image'}</span>
                  <input
                    id="dep-receipt"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>

              <div>
                <label htmlFor="dep-note" className="block text-xs font-medium text-[#3E4540] mb-1.5">
                  Note (optional)
                </label>
                <input
                  id="dep-note"
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={300}
                  placeholder="Any helpful context for verification"
                  className="w-full px-4 py-2.5 bg-[#FCFBF8] border border-[#D4CFC4] rounded-lg text-sm focus:outline-none focus:border-[#102C20]"
                />
              </div>
            </div>

            <p className="text-xs text-[#666E68] leading-relaxed">
              Submitting a receipt does not automatically credit your balance. All deposits remain pending until verified through the authorized review process.
            </p>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 bg-[#102C20] text-[#FCFBF8] text-sm font-medium rounded-lg hover:bg-[#177B57] transition-colors disabled:opacity-50"
            >
              {submitting ? 'Submitting request...' : 'Submit Deposit Request for Verification'}
            </button>
          </form>
        )}

        {stage === 'submitted' && (
          <div className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl p-8 text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-full bg-[#EFF7F3] text-[#177B57] flex items-center justify-center">
              <Check className="w-6 h-6" />
            </div>
            <h2 className="font-editorial text-3xl text-[#102C20]">Deposit Request Pending Verification</h2>
            <p className="text-sm text-[#3E4540] max-w-md mx-auto leading-relaxed">
              Your funding request for <strong>{formatCurrency(amount, currency)}</strong> has been recorded with reference <span className="font-mono">{submittedRef}</span>. Your balance will update only once the payment is verified and approved.
            </p>
            <button
              type="button"
              onClick={() => {
                setStage('select');
                setTxHash('');
                setNote('');
                setReceiptFile(null);
              }}
              className="mt-2 px-5 py-2.5 bg-[#102C20] text-[#FCFBF8] text-sm font-medium rounded-lg hover:bg-[#177B57]"
            >
              Submit Another Request
            </button>
          </div>
        )}
      </div>
    </AppShell>
  );
}
