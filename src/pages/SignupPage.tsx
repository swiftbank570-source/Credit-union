import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { saveTransactionPin } from '../lib/api';
import {
  generateIban,
  getDefaultCurrencyForCountry,
  SUPPORTED_COUNTRIES,
  VAULT_TEXTURE_IMAGE,
} from '../lib/constants';
import { BrandLogo } from '../components/BrandLogo';
import { PinKeypad } from '../components/PinKeypad';

export function SignupPage() {
  const { firebaseUser, profile, registerWithEmail, loginWithGoogle } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Step 2: Personal Info
  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState('30');
  const [country, setCountry] = useState('Switzerland');
  const [profileEmail, setProfileEmail] = useState('');

  // Step 3: 4-Digit Transaction PIN
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinStage, setPinStage] = useState<'create' | 'confirm'>('create');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Pre-fill Google user name and email when advancing to Step 2
  useEffect(() => {
    if (firebaseUser) {
      setFullName((prev) => prev || profile?.fullName || firebaseUser.displayName || '');
      setProfileEmail((prev) => prev || firebaseUser.email || '');
      if (profile?.onboardingComplete) {
        navigate('/dashboard');
      } else if (profile?.pinSet) {
        navigate('/dashboard');
      } else if (step === 1 && !loading) {
        setStep(2);
      }
    }
  }, [firebaseUser, profile, navigate, step, loading]);

  const handleStep1Email = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const user = await registerWithEmail(email.trim(), password);
      setProfileEmail(user.email || email.trim());
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message.replace(/^Firebase:\s*/i, '') : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setLoading(true);
    try {
      const user = await loginWithGoogle();
      setFullName(user.displayName || '');
      setProfileEmail(user.email || '');
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message.replace(/^Firebase:\s*/i, '') : 'Google sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleStep2Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!firebaseUser) {
      setError('Please complete step 1 first.');
      setStep(1);
      return;
    }
    const parsedAge = Number(age);
    if (!fullName.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (!Number.isFinite(parsedAge) || parsedAge < 18 || parsedAge > 120) {
      setError('Age must be between 18 and 120.');
      return;
    }

    const currency = getDefaultCurrencyForCountry(country);
    const iban = profile?.accountNumber ? generateIban(country, profile.accountNumber) : undefined;

    setLoading(true);
    try {
      await setDoc(
        doc(db, 'users', firebaseUser.uid),
        {
          fullName: fullName.trim().slice(0, 120),
          age: parsedAge,
          country,
          currency,
          ...(iban ? { iban } : {}),
          onboardingStep: 3,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setStep(3);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${firebaseUser.uid}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (step !== 3) return;
    if (pinStage === 'create' && pin.length === 4) {
      setError('');
      const t = window.setTimeout(() => setPinStage('confirm'), 220);
      return () => window.clearTimeout(t);
    }
    if (pinStage === 'confirm' && confirmPin.length === 4) {
      if (confirmPin !== pin) {
        setError('PINs did not match. Please try again.');
        setConfirmPin('');
        return;
      }
      if (!firebaseUser) return;
      setLoading(true);
      setError('');
      saveTransactionPin(firebaseUser.uid, pin)
        .then(async () => {
          await setDoc(
            doc(db, 'users', firebaseUser.uid),
            { onboardingComplete: true, onboardingStep: 3, updatedAt: serverTimestamp() },
            { merge: true }
          );
          navigate('/dashboard');
        })
        .catch((err) => {
          setError(err instanceof Error ? err.message : 'Could not save transaction PIN.');
          setConfirmPin('');
        })
        .finally(() => setLoading(false));
    }
  }, [step, pinStage, pin, confirmPin, firebaseUser, navigate]);

  const selectedCurrency = getDefaultCurrencyForCountry(country);

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#F7F5F0]">
      <div className="hidden lg:flex lg:col-span-5 relative bg-[#102C20] text-[#FCFBF8] flex-col justify-between p-12 overflow-hidden">
        <img
          src={VAULT_TEXTURE_IMAGE}
          alt="Fluted dark green stone"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#091B13] via-[#102C20]/70 to-[#102C20]/60" />

        <div className="relative z-10">
          <Link to="/">
            <BrandLogo tone="light" />
          </Link>
        </div>

        <div className="relative z-10 space-y-6">
          <h2 className="font-editorial text-4xl leading-[1.1]">
            Open your multi-currency account in three steps
          </h2>
          <ol className="space-y-4 text-sm">
            {[
              { n: 1, t: 'Account registration', d: 'Use email and password or Google sign-in.' },
              { n: 2, t: 'Personal information', d: 'Switzerland defaults to CHF; Germany defaults to EUR.' },
              { n: 3, t: 'Four-digit transaction PIN', d: 'Secures every outgoing transfer.' },
            ].map((item) => (
              <li key={item.n} className="flex items-start gap-3">
                <span
                  className={`w-6 h-6 rounded-full text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5 ${
                    step >= item.n
                      ? 'bg-[#C6A664] text-[#111412]'
                      : 'border border-[#5A7568] text-[#C8D3CC]'
                  }`}
                >
                  {item.n}
                </span>
                <div>
                  <p className="font-medium text-[#FCFBF8]">{item.t}</p>
                  <p className="text-xs text-[#C8D3CC] mt-0.5">{item.d}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <p className="relative z-10 text-xs text-[#A8B8AE]">
          CREDIT UNION · Zurich &amp; Frankfurt
        </p>
      </div>

      <div className="lg:col-span-7 flex flex-col justify-center items-center px-6 py-12">
        <div className="w-full max-w-md">
          <div className="lg:hidden mb-8">
            <Link to="/">
              <BrandLogo />
            </Link>
          </div>

          <p className="text-xs font-medium text-[#177B57] mb-2">Step {step} of 3</p>
          <h1 className="font-editorial text-4xl text-[#102C20]">
            {step === 1
              ? 'Create Account'
              : step === 2
              ? 'Personal Information'
              : pinStage === 'create'
              ? 'Set Transaction PIN'
              : 'Confirm Transaction PIN'}
          </h1>

          {error && (
            <div className="mt-5 px-4 py-3 rounded-lg bg-[#FDF2F2] border border-[#E5B8B8] text-sm text-[#8B1E1E]">
              {error}
            </div>
          )}

          {step === 1 && (
            <>
              <button
                type="button"
                disabled={loading}
                onClick={handleGoogle}
                className="mt-6 w-full py-2.5 px-4 border border-[#CEC8BC] bg-[#FCFBF8] rounded-lg text-sm font-medium text-[#171A18] hover:bg-[#ECE8DF] transition-colors flex items-center justify-center gap-2.5 disabled:opacity-50"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/>
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                </svg>
                Continue with Google
              </button>

              <div className="my-6 flex items-center gap-4">
                <div className="flex-1 h-px bg-[#DED9CE]" />
                <span className="text-xs text-[#666E68]">or register with email</span>
                <div className="flex-1 h-px bg-[#DED9CE]" />
              </div>

              <form onSubmit={handleStep1Email} className="space-y-4">
                <div>
                  <label htmlFor="su-email" className="block text-xs font-medium text-[#3E4540] mb-1.5">
                    Email Address
                  </label>
                  <input
                    id="su-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full px-4 py-2.5 bg-[#FCFBF8] border border-[#D4CFC4] rounded-lg text-sm focus:outline-none focus:border-[#102C20]"
                  />
                </div>
                <div>
                  <label htmlFor="su-pass" className="block text-xs font-medium text-[#3E4540] mb-1.5">
                    Password
                  </label>
                  <input
                    id="su-pass"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full px-4 py-2.5 bg-[#FCFBF8] border border-[#D4CFC4] rounded-lg text-sm focus:outline-none focus:border-[#102C20]"
                  />
                </div>
                <div>
                  <label htmlFor="su-confirm" className="block text-xs font-medium text-[#3E4540] mb-1.5">
                    Confirm Password
                  </label>
                  <input
                    id="su-confirm"
                    type="password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat password"
                    className="w-full px-4 py-2.5 bg-[#FCFBF8] border border-[#D4CFC4] rounded-lg text-sm focus:outline-none focus:border-[#102C20]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 bg-[#102C20] text-[#FCFBF8] text-sm font-medium rounded-lg hover:bg-[#177B57] transition-colors disabled:opacity-50"
                >
                  {loading ? 'Creating account...' : 'Continue to Step 2'}
                </button>
              </form>
            </>
          )}

          {step === 2 && (
            <form onSubmit={handleStep2Submit} className="mt-6 space-y-4">
              <div>
                <label htmlFor="pi-name" className="block text-xs font-medium text-[#3E4540] mb-1.5">
                  Full Name
                </label>
                <input
                  id="pi-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="First and last name"
                  className="w-full px-4 py-2.5 bg-[#FCFBF8] border border-[#D4CFC4] rounded-lg text-sm focus:outline-none focus:border-[#102C20]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="pi-age" className="block text-xs font-medium text-[#3E4540] mb-1.5">
                    Age
                  </label>
                  <input
                    id="pi-age"
                    type="number"
                    min={18}
                    max={120}
                    required
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    className="w-full px-4 py-2.5 bg-[#FCFBF8] border border-[#D4CFC4] rounded-lg text-sm tabular-nums focus:outline-none focus:border-[#102C20]"
                  />
                </div>

                <div>
                  <label htmlFor="pi-country" className="block text-xs font-medium text-[#3E4540] mb-1.5">
                    Country
                  </label>
                  <select
                    id="pi-country"
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[#FCFBF8] border border-[#D4CFC4] rounded-lg text-sm focus:outline-none focus:border-[#102C20]"
                  >
                    {SUPPORTED_COUNTRIES.map((c) => (
                      <option key={c.code} value={c.name}>
                        {c.name} ({c.defaultCurrency})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="pi-email" className="block text-xs font-medium text-[#3E4540] mb-1.5">
                  Email
                </label>
                <input
                  id="pi-email"
                  type="email"
                  readOnly
                  value={profileEmail || firebaseUser?.email || ''}
                  className="w-full px-4 py-2.5 bg-[#ECE8DF] border border-[#D4CFC4] rounded-lg text-sm text-[#3E4540]"
                />
              </div>

              <div className="px-4 py-3 rounded-lg bg-[#EFF7F3] border border-[#C6DFD1] text-xs text-[#102C20]">
                Account currency assigned automatically: <strong>{selectedCurrency}</strong>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 bg-[#102C20] text-[#FCFBF8] text-sm font-medium rounded-lg hover:bg-[#177B57] transition-colors disabled:opacity-50"
              >
                {loading ? 'Saving profile...' : 'Continue to PIN Setup'}
              </button>
            </form>
          )}

          {step === 3 && (
            <div className="mt-8">
              <PinKeypad
                value={pinStage === 'create' ? pin : confirmPin}
                onChange={(val) => (pinStage === 'create' ? setPin(val) : setConfirmPin(val))}
                disabled={loading}
                label={
                  loading
                    ? 'Securing your PIN...'
                    : pinStage === 'create'
                    ? 'Choose a 4-digit PIN for transfers'
                    : 'Re-enter your 4-digit PIN to confirm'
                }
              />

              {pinStage === 'confirm' && !loading && (
                <button
                  type="button"
                  onClick={() => {
                    setPin('');
                    setConfirmPin('');
                    setPinStage('create');
                    setError('');
                  }}
                  className="mt-6 w-full text-center text-xs text-[#666E68] hover:text-[#102C20]"
                >
                  Start over
                </button>
              )}
            </div>
          )}

          {step === 1 && (
            <p className="mt-8 text-center text-sm text-[#666E68]">
              Already have an account?{' '}
              <Link to="/login" className="text-[#102C20] font-medium hover:underline">
                Sign in
              </Link>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
