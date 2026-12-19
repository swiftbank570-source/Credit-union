import { useState } from 'react';
import { Camera, MessageSquare } from 'lucide-react';
import { updatePassword } from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { saveTransactionPin, uploadImageAsset } from '../lib/api';
import {
  generateIban,
  getDefaultCurrencyForCountry,
  sanitizeImageUrl,
  SUPPORTED_COUNTRIES,
} from '../lib/constants';
import { AppShell } from '../components/AppShell';
import { PinKeypad } from '../components/PinKeypad';

export function ProfilePage() {
  const { firebaseUser, profile, setChatOpen } = useAuth();
  const [fullName, setFullName] = useState(profile?.fullName || '');
  const [country, setCountry] = useState(profile?.country || 'Switzerland');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [pwdSaving, setPwdSaving] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [pinSaving, setPinSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const avatarUrl = sanitizeImageUrl(profile?.photoURL);
  const initials = (profile?.fullName || profile?.email || 'CU')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !firebaseUser) return;
    setError('');
    setNotice('');
    setUploadingAvatar(true);
    try {
      const { url } = await uploadImageAsset(file, 'avatar');
      await setDoc(
        doc(db, 'users', firebaseUser.uid),
        { photoURL: url, updatedAt: serverTimestamp() },
        { merge: true }
      );
      setNotice('Profile picture updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload photo.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile) return;
    setError('');
    setNotice('');
    setSavingProfile(true);
    try {
      const nextCurrency = getDefaultCurrencyForCountry(country);
      const updates: Record<string, unknown> = {
        fullName: fullName.trim().slice(0, 120),
        country,
        updatedAt: serverTimestamp(),
      };
      // Only switch currency automatically if balance is zero so currency amounts never mix.
      if (Number(profile.balance || 0) === 0) {
        updates.currency = nextCurrency;
        updates.iban = generateIban(country, profile.accountNumber);
      }
      await setDoc(doc(db, 'users', firebaseUser.uid), updates, { merge: true });
      setNotice('Profile details saved.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${firebaseUser.uid}`);
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser) return;
    setError('');
    setNotice('');
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    setPwdSaving(true);
    try {
      await updatePassword(auth.currentUser, newPassword);
      setNewPassword('');
      setNotice('Password updated successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message.replace(/^Firebase:\s*/i, '') : 'Please sign in again before changing your password.');
    } finally {
      setPwdSaving(false);
    }
  };

  const handlePinUpdate = async () => {
    if (!firebaseUser || newPin.length !== 4) return;
    setError('');
    setNotice('');
    setPinSaving(true);
    try {
      await saveTransactionPin(firebaseUser.uid, newPin);
      setNewPin('');
      setNotice('Transaction PIN updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update transaction PIN.');
    } finally {
      setPinSaving(false);
    }
  };

  return (
    <AppShell title="Profile" subtitle="Manage your personal information, security settings, and support.">
      <div className="max-w-3xl space-y-6 animate-cu-in">
        {notice && (
          <div className="px-4 py-3 rounded-lg bg-[#EFF7F3] border border-[#BBDAC9] text-sm text-[#145338]">
            {notice}
          </div>
        )}
        {error && (
          <div className="px-4 py-3 rounded-lg bg-[#FDF2F2] border border-[#E5B8B8] text-sm text-[#8B1E1E]">
            {error}
          </div>
        )}

        {/* Header Summary */}
        <section className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <div className="relative">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={profile?.fullName || 'Account avatar'}
                  referrerPolicy="no-referrer"
                  className="w-20 h-20 rounded-full object-cover border border-[#D4CFC4]"
                />
              ) : (
                <div className="w-20 h-20 rounded-full bg-[#102C20] text-[#DFC996] text-2xl font-semibold flex items-center justify-center">
                  {initials}
                </div>
              )}
              <label
                htmlFor="avatar-upload"
                aria-label="Upload profile picture"
                className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-[#177B57] text-[#FCFBF8] flex items-center justify-center cursor-pointer hover:bg-[#102C20] transition-colors shadow"
              >
                <Camera className="w-4 h-4" />
                <input
                  id="avatar-upload"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  disabled={uploadingAvatar}
                  onChange={handleAvatarUpload}
                />
              </label>
            </div>
            <div>
              <h2 className="font-editorial text-2xl text-[#102C20]">{profile?.fullName || 'Account Holder'}</h2>
              <p className="text-sm text-[#666E68]">{profile?.email}</p>
              <p className="text-xs font-mono text-[#3E4540] mt-1 tabular-nums">
                {profile?.accountNumber} · {profile?.country || 'Switzerland'} · {profile?.currency || 'CHF'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setChatOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#102C20] text-[#FCFBF8] text-xs font-medium rounded-lg hover:bg-[#177B57] transition-colors whitespace-nowrap"
          >
            <MessageSquare className="w-4 h-4" />
            Start Live Chat
          </button>
        </section>

        {/* Edit Profile */}
        <form onSubmit={handleSaveProfile} className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl p-6 space-y-4">
          <h3 className="font-editorial text-2xl text-[#102C20]">Edit Profile</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#3E4540] mb-1">Full Name</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                className="w-full px-4 py-2.5 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#3E4540] mb-1">Country</label>
              <select
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm"
              >
                {SUPPORTED_COUNTRIES.map((c) => (
                  <option key={c.code} value={c.name}>{c.name}</option>
                ))}
              </select>
            </div>
          </div>
          <button
            type="submit"
            disabled={savingProfile}
            className="px-5 py-2.5 bg-[#102C20] text-[#FCFBF8] text-sm font-medium rounded-lg hover:bg-[#177B57] disabled:opacity-50"
          >
            {savingProfile ? 'Saving...' : 'Save Changes'}
          </button>
        </form>

        {/* Change Password */}
        <form onSubmit={handlePasswordChange} className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl p-6 space-y-4">
          <h3 className="font-editorial text-2xl text-[#102C20]">Change Password</h3>
          <div className="max-w-sm">
            <label className="block text-xs font-medium text-[#3E4540] mb-1">New Password</label>
            <input
              type="password"
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="At least 6 characters"
              className="w-full px-4 py-2.5 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={pwdSaving || !newPassword}
            className="px-5 py-2.5 bg-[#102C20] text-[#FCFBF8] text-sm font-medium rounded-lg hover:bg-[#177B57] disabled:opacity-50"
          >
            {pwdSaving ? 'Updating...' : 'Update Password'}
          </button>
        </form>

        {/* Change Transaction PIN */}
        <section className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl p-6 space-y-5">
          <div>
            <h3 className="font-editorial text-2xl text-[#102C20]">Change Transaction PIN</h3>
            <p className="text-xs text-[#666E68] mt-1">
              Set a new four-digit PIN used to authorize outgoing transfers.
            </p>
          </div>
          <PinKeypad value={newPin} onChange={setNewPin} disabled={pinSaving} />
          <div className="flex justify-center">
            <button
              type="button"
              disabled={pinSaving || newPin.length !== 4}
              onClick={handlePinUpdate}
              className="px-6 py-2.5 bg-[#102C20] text-[#FCFBF8] text-sm font-medium rounded-lg hover:bg-[#177B57] disabled:opacity-40"
            >
              {pinSaving ? 'Saving PIN...' : 'Save New PIN'}
            </button>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
