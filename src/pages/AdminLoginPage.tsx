import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Shield } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BrandLogo } from '../components/BrandLogo';

export function AdminLoginPage() {
  const { firebaseUser, isAdmin, authReady, loginWithEmail, loginWithGoogle, logout } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (authReady && firebaseUser && isAdmin) {
      navigate('/admin');
    }
  }, [authReady, firebaseUser, isAdmin, navigate]);

  const handleEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await loginWithEmail(email.trim(), password);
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
    } catch (err) {
      setError(err instanceof Error ? err.message.replace(/^Firebase:\s*/i, '') : 'Google sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#111412] text-[#FCFBF8] flex flex-col justify-center items-center p-6">
      <div className="w-full max-w-md bg-[#181C1A] border border-[#2B312E] rounded-2xl p-8 space-y-6">
        <div className="flex items-center justify-between">
          <Link to="/">
            <BrandLogo tone="light" size="sm" />
          </Link>
          <Shield className="w-5 h-5 text-[#C6A664]" />
        </div>

        <div>
          <h1 className="font-editorial text-3xl text-[#FCFBF8]">Administrator Access</h1>
          <p className="text-xs text-[#A8B0AA] mt-1.5 leading-relaxed">
            Restricted to verified CREDIT UNION administrators. All administrative actions are permanently logged.
          </p>
        </div>

        {firebaseUser && !isAdmin && (
          <div className="px-4 py-3 rounded-lg bg-[#3A1B1B] border border-[#6E3434] text-xs text-[#F5CACA] space-y-2">
            <p>
              Signed in as <strong>{firebaseUser.email}</strong>, which does not have verified administrator privileges.
            </p>
            <button
              type="button"
              onClick={() => logout()}
              className="underline font-medium"
            >
              Sign out and switch account
            </button>
          </div>
        )}

        {error && (
          <div className="px-4 py-3 rounded-lg bg-[#3A1B1B] border border-[#6E3434] text-xs text-[#F5CACA]">
            {error}
          </div>
        )}

        <form onSubmit={handleEmail} className="space-y-4">
          <div>
            <label htmlFor="adm-email" className="block text-xs text-[#C8D3CC] mb-1.5">
              Administrator Email
            </label>
            <input
              id="adm-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-4 py-2.5 bg-[#111412] border border-[#343B37] rounded-lg text-sm text-[#FCFBF8] focus:outline-none focus:border-[#C6A664]"
            />
          </div>
          <div>
            <label htmlFor="adm-pwd" className="block text-xs text-[#C8D3CC] mb-1.5">
              Password
            </label>
            <input
              id="adm-pwd"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-4 py-2.5 bg-[#111412] border border-[#343B37] rounded-lg text-sm text-[#FCFBF8] focus:outline-none focus:border-[#C6A664]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 bg-[#C6A664] text-[#111412] text-sm font-semibold rounded-lg hover:bg-[#DFC996] transition-colors disabled:opacity-50"
          >
            {loading ? 'Verifying...' : 'Sign In to Admin Panel'}
          </button>
        </form>

        <div className="flex items-center gap-3">
          <div className="flex-1 h-px bg-[#2B312E]" />
          <span className="text-[11px] text-[#7E8781]">or</span>
          <div className="flex-1 h-px bg-[#2B312E]" />
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={handleGoogle}
          className="w-full py-2.5 bg-[#232825] border border-[#343B37] text-[#FCFBF8] text-sm font-medium rounded-lg hover:bg-[#2B312E] transition-colors"
        >
          Continue with Google
        </button>

        <p className="text-center text-xs text-[#7E8781]">
          <Link to="/" className="hover:text-[#FCFBF8]">Return to public site</Link>
        </p>
      </div>
    </div>
  );
}
