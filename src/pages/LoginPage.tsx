import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BrandLogo } from '../components/BrandLogo';
import { VAULT_TEXTURE_IMAGE } from '../lib/constants';

export function LoginPage() {
  const { loginWithEmail, loginWithGoogle, resetPassword } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [resetMode, setResetMode] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      if (resetMode) {
        await resetPassword(email.trim());
        setNotice('Password reset instructions have been sent to your email address.');
        setResetMode(false);
      } else {
        await loginWithEmail(email.trim(), password);
        navigate('/dashboard');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message.replace(/^Firebase:\s*/i, '') : 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setLoading(true);
    try {
      await loginWithGoogle();
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message.replace(/^Firebase:\s*/i, '') : 'Google sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#F7F5F0]">
      <div className="hidden lg:flex lg:col-span-5 relative bg-[#102C20] text-[#FCFBF8] flex-col justify-between p-12 overflow-hidden">
        <img
          src={VAULT_TEXTURE_IMAGE}
          alt="Fluted forest green architectural stone"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#091B13] via-[#102C20]/70 to-[#102C20]/60" />

        <div className="relative z-10">
          <Link to="/">
            <BrandLogo tone="light" />
          </Link>
        </div>

        <div className="relative z-10 max-w-sm">
          <h2 className="font-editorial text-4xl leading-[1.1] text-[#FCFBF8]">
            European digital banking with quiet precision
          </h2>
          <p className="mt-4 text-sm text-[#C8D3CC] leading-relaxed">
            Access CHF, EUR, USD, and GBP accounts, review pending verifications, manage virtual cards, and contact our desk directly.
          </p>
        </div>

        <p className="relative z-10 text-xs text-[#A8B8AE]">
          Zurich · Frankfurt · Secure Session Access
        </p>
      </div>

      <div className="lg:col-span-7 flex flex-col justify-center items-center px-6 py-12">
        <div className="w-full max-w-md">
          <div className="lg:hidden mb-8">
            <Link to="/">
              <BrandLogo />
            </Link>
          </div>

          <h1 className="font-editorial text-4xl text-[#102C20]">
            {resetMode ? 'Reset Password' : 'Sign In'}
          </h1>
          <p className="mt-2 text-sm text-[#666E68]">
            {resetMode
              ? 'Enter your registered email address to receive a reset link.'
              : 'Welcome back to your CREDIT UNION account.'}
          </p>

          {error && (
            <div className="mt-5 px-4 py-3 rounded-lg bg-[#FDF2F2] border border-[#E5B8B8] text-sm text-[#8B1E1E]">
              {error}
            </div>
          )}
          {notice && (
            <div className="mt-5 px-4 py-3 rounded-lg bg-[#EFF7F3] border border-[#BBDAC9] text-sm text-[#145338]">
              {notice}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-medium text-[#3E4540] mb-1.5">
                Email Address
              </label>
              <input
                id="login-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full px-4 py-2.5 bg-[#FCFBF8] border border-[#D4CFC4] rounded-lg text-sm focus:outline-none focus:border-[#102C20]"
              />
            </div>

            {!resetMode && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="login-password" className="text-xs font-medium text-[#3E4540]">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setResetMode(true);
                      setError('');
                    }}
                    className="text-xs text-[#177B57] hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPwd ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full px-4 py-2.5 pr-11 bg-[#FCFBF8] border border-[#D4CFC4] rounded-lg text-sm focus:outline-none focus:border-[#102C20]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    aria-label={showPwd ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#666E68] hover:text-[#102C20]"
                  >
                    {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-[#102C20] text-[#FCFBF8] text-sm font-medium rounded-lg hover:bg-[#177B57] transition-colors disabled:opacity-50"
            >
              {loading ? 'Please wait...' : resetMode ? 'Send Reset Link' : 'Sign In'}
            </button>

            {resetMode && (
              <button
                type="button"
                onClick={() => setResetMode(false)}
                className="w-full py-2 text-xs text-[#666E68] hover:text-[#102C20]"
              >
                Back to sign in
              </button>
            )}
          </form>

          {!resetMode && (
            <>
              <div className="my-6 flex items-center gap-4">
                <div className="flex-1 h-px bg-[#DED9CE]" />
                <span className="text-xs text-[#666E68]">or</span>
                <div className="flex-1 h-px bg-[#DED9CE]" />
              </div>

              <button
                type="button"
                disabled={loading}
                onClick={handleGoogle}
                className="w-full py-2.5 px-4 border border-[#CEC8BC] bg-[#FCFBF8] rounded-lg text-sm font-medium text-[#171A18] hover:bg-[#ECE8DF] transition-colors flex items-center justify-center gap-2.5 disabled:opacity-50"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/>
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                </svg>
                Continue with Google
              </button>
            </>
          )}

          <p className="mt-8 text-center text-sm text-[#666E68]">
            New to CREDIT UNION?{' '}
            <Link to="/signup" className="text-[#102C20] font-medium hover:underline">
              Open an account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
