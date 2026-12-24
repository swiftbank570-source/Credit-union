import { useEffect, useState } from 'react';
import {
  Camera,
  Download,
  Eye,
  EyeOff,
  FileText,
  MessageSquare,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { updatePassword } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import {
  deleteBlobAsset,
  formatFileSize,
  saveTransactionPin,
  signPrivateBlobUrl,
  uploadBlobAsset,
} from '../lib/api';
import {
  formatDateTime,
  generateIban,
  getDefaultCurrencyForCountry,
  SUPPORTED_COUNTRIES,
} from '../lib/constants';
import type { UserDocumentRecord } from '../lib/types';
import { AppShell } from '../components/AppShell';
import { PinKeypad } from '../components/PinKeypad';
import { clearSignedBlobCache, PrivateImage } from '../components/PrivateMedia';

const DOC_CATEGORIES: { value: UserDocumentRecord['category']; label: string }[] = [
  { value: 'identity', label: 'Identity Document' },
  { value: 'proof_of_address', label: 'Proof of Address' },
  { value: 'statement', label: 'Bank Statement' },
  { value: 'other', label: 'Other Document' },
];

export function ProfilePage() {
  const { firebaseUser, profile, ensureUserProfile, setChatOpen } = useAuth();
  const [fullName, setFullName] = useState(profile?.fullName || '');
  const [country, setCountry] = useState(profile?.country || 'Switzerland');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarProgress, setAvatarProgress] = useState(0);
  const [deletingAvatar, setDeletingAvatar] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [pwdSaving, setPwdSaving] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [pinSaving, setPinSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Private bank documents state
  const [documents, setDocuments] = useState<UserDocumentRecord[]>([]);
  const [docCategory, setDocCategory] = useState<UserDocumentRecord['category']>('identity');
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [docProgress, setDocProgress] = useState(0);
  const [docBusyId, setDocBusyId] = useState<string | null>(null);
  const [docPreview, setDocPreview] = useState<{
    name: string;
    url: string;
    contentType: string;
  } | null>(null);

  // Keep editable form fields synced after refresh once profile loads from Firestore.
  useEffect(() => {
    if (!profile) return;
    setFullName(profile.fullName || '');
    if (profile.country) setCountry(profile.country);
  }, [profile?.uid, profile?.fullName, profile?.country]);

  // Listen to user's private bank documents metadata.
  useEffect(() => {
    if (!firebaseUser?.uid) return;
    const q = query(collection(db, 'users', firebaseUser.uid, 'documents'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<UserDocumentRecord, 'id'>) }))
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
        setDocuments(list);
      },
      () => {}
    );
    return () => unsub();
  }, [firebaseUser?.uid]);

  const hasPhoto = Boolean(profile?.photoPathname || profile?.photoURL);
  const initials = (profile?.fullName || profile?.email || 'CU')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !firebaseUser) return;
    setError('');
    setNotice('');
    setUploadingAvatar(true);
    setAvatarProgress(0);
    try {
      await ensureUserProfile(firebaseUser);
      const oldPathname = profile?.photoPathname || '';
      const uploaded = await uploadBlobAsset({
        file,
        purpose: 'avatar',
        replacePathname: oldPathname || undefined,
        onProgress: setAvatarProgress,
      });
      if (oldPathname) clearSignedBlobCache(oldPathname);
      await updateDoc(doc(db, 'users', firebaseUser.uid), {
        photoPathname: uploaded.pathname,
        photoURL: '',
        updatedAt: serverTimestamp(),
      });
      setNotice('Profile picture updated securely.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload photo.');
    } finally {
      setUploadingAvatar(false);
      setAvatarProgress(0);
    }
  };

  const handleDeleteAvatar = async () => {
    if (!firebaseUser || !hasPhoto) return;
    setError('');
    setNotice('');
    setDeletingAvatar(true);
    try {
      const oldPathname = profile?.photoPathname || '';
      if (oldPathname) {
        await deleteBlobAsset(oldPathname);
        clearSignedBlobCache(oldPathname);
      }
      await updateDoc(doc(db, 'users', firebaseUser.uid), {
        photoPathname: '',
        photoURL: '',
        updatedAt: serverTimestamp(),
      });
      setNotice('Profile picture removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete profile picture.');
    } finally {
      setDeletingAvatar(false);
    }
  };

  const handleUploadDocument = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !firebaseUser) return;
    setError('');
    setNotice('');
    setUploadingDoc(true);
    setDocProgress(0);
    try {
      const uploaded = await uploadBlobAsset({
        file,
        purpose: 'document',
        onProgress: setDocProgress,
      });
      await addDoc(collection(db, 'users', firebaseUser.uid, 'documents'), {
        userId: firebaseUser.uid,
        name: uploaded.originalName.slice(0, 160),
        pathname: uploaded.pathname,
        contentType: uploaded.contentType,
        size: uploaded.size,
        category: docCategory,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNotice('Document uploaded to private vault.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload document.');
    } finally {
      setUploadingDoc(false);
      setDocProgress(0);
    }
  };

  const handleViewDocument = async (docRec: UserDocumentRecord) => {
    setError('');
    setDocBusyId(docRec.id);
    try {
      const { url } = await signPrivateBlobUrl(docRec.pathname);
      setDocPreview({ name: docRec.name, url, contentType: docRec.contentType });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open document.');
    } finally {
      setDocBusyId(null);
    }
  };

  const handleDeleteDocument = async (docRec: UserDocumentRecord) => {
    if (!firebaseUser) return;
    setError('');
    setNotice('');
    setDocBusyId(docRec.id);
    try {
      await deleteBlobAsset(docRec.pathname);
      clearSignedBlobCache(docRec.pathname);
      await deleteDoc(doc(db, 'users', firebaseUser.uid, 'documents', docRec.id));
      setNotice('Document permanently deleted.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete document.');
    } finally {
      setDocBusyId(null);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile) return;
    setError('');
    setNotice('');
    setSavingProfile(true);
    try {
      await ensureUserProfile(firebaseUser);
      const nextCurrency = getDefaultCurrencyForCountry(country);
      const updates: Record<string, unknown> = {
        fullName: fullName.trim().slice(0, 120),
        country,
        updatedAt: serverTimestamp(),
      };
      if (Number(profile.balance || 0) === 0) {
        updates.currency = nextCurrency;
        updates.iban = generateIban(country, profile.accountNumber);
      }
      await updateDoc(doc(db, 'users', firebaseUser.uid), updates);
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
      setError(
        err instanceof Error
          ? err.message.replace(/^Firebase:\s*/i, '')
          : 'Please sign in again before changing your password.'
      );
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
    <AppShell title="Profile" subtitle="Manage your personal information, private documents, and security settings.">
      <div className="max-w-3xl space-y-5 sm:space-y-6 animate-cu-in min-w-0">
        {notice && (
          <div className="px-4 py-3 rounded-lg bg-[#EFF7F3] border border-[#BBDAC9] text-sm text-[#145338] break-words">
            {notice}
          </div>
        )}
        {error && (
          <div className="px-4 py-3 rounded-lg bg-[#FDF2F2] border border-[#E5B8B8] text-sm text-[#8B1E1E] break-words">
            {error}
          </div>
        )}

        {/* Header Summary */}
        <section className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="flex items-center gap-4 sm:gap-5 min-w-0">
              <div className="relative shrink-0">
                <PrivateImage
                  pathname={profile?.photoPathname}
                  fallbackUrl={profile?.photoURL}
                  alt={profile?.fullName || 'Account avatar'}
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-full object-cover border border-[#D4CFC4]"
                  fallbackNode={
                    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#102C20] text-[#DFC996] text-xl sm:text-2xl font-semibold flex items-center justify-center">
                      {initials}
                    </div>
                  }
                />
                <label
                  htmlFor="avatar-upload"
                  aria-label="Upload or replace profile picture"
                  className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-[#177B57] text-[#FCFBF8] flex items-center justify-center cursor-pointer hover:bg-[#102C20] transition-colors shadow"
                >
                  <Camera className="w-4 h-4" />
                  <input
                    id="avatar-upload"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    disabled={uploadingAvatar || deletingAvatar}
                    onChange={handleAvatarUpload}
                  />
                </label>
              </div>
              <div className="min-w-0">
                <h2 className="font-editorial text-xl sm:text-2xl text-[#102C20] truncate">
                  {profile?.fullName || 'Account Holder'}
                </h2>
                <p className="text-xs sm:text-sm text-[#666E68] break-all">{profile?.email}</p>
                <p className="text-[11px] sm:text-xs font-mono text-[#3E4540] mt-1 tabular-nums break-words">
                  {profile?.accountNumber} · {profile?.country || 'Switzerland'} · {profile?.currency || 'CHF'}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <label
                    htmlFor="avatar-upload"
                    className="text-xs font-medium text-[#177B57] hover:underline cursor-pointer"
                  >
                    {uploadingAvatar
                      ? `Uploading ${avatarProgress}%...`
                      : hasPhoto
                      ? 'Replace photo'
                      : 'Upload photo'}
                  </label>
                  {hasPhoto && (
                    <button
                      type="button"
                      disabled={deletingAvatar || uploadingAvatar}
                      onClick={handleDeleteAvatar}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#8B1E1E] hover:underline disabled:opacity-50"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>{deletingAvatar ? 'Removing...' : 'Remove'}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setChatOpen(true)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#102C20] text-[#FCFBF8] text-xs font-medium rounded-lg hover:bg-[#177B57] transition-colors whitespace-nowrap w-full sm:w-auto shrink-0"
            >
              <MessageSquare className="w-4 h-4" />
              Start Live Chat
            </button>
          </div>

          {uploadingAvatar && (
            <div className="space-y-1">
              <div className="w-full h-1.5 bg-[#ECE8DF] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#177B57] transition-all duration-150"
                  style={{ width: `${avatarProgress}%` }}
                />
              </div>
              <p className="text-[11px] text-[#666E68]">Uploading privately to secure storage ({avatarProgress}%)...</p>
            </div>
          )}
        </section>

        {/* Security Status Overview */}
        <section className="grid grid-cols-3 gap-3 sm:gap-4">
          <div className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-xl p-3.5 sm:p-4 min-w-0">
            <p className="text-[11px] text-[#666E68] truncate">Account Status</p>
            <p className="mt-1 text-xs sm:text-sm font-semibold capitalize text-[#102C20] flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#177B57] shrink-0" />
              <span className="truncate">{profile?.status || 'active'}</span>
            </p>
          </div>
          <div className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-xl p-3.5 sm:p-4 min-w-0">
            <p className="text-[11px] text-[#666E68] truncate">Transaction PIN</p>
            <p className="mt-1 text-xs sm:text-sm font-semibold text-[#102C20] truncate">
              {profile?.pinSet ? 'Configured' : 'Not set'}
            </p>
          </div>
          <div className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-xl p-3.5 sm:p-4 min-w-0">
            <p className="text-[11px] text-[#666E68] truncate">Currency</p>
            <p className="mt-1 text-xs sm:text-sm font-mono font-semibold text-[#102C20] truncate">
              {profile?.currency || 'CHF'}
            </p>
          </div>
        </section>

        {/* Private Bank Documents */}
        <section className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl p-5 sm:p-6 space-y-4">
          <div>
            <h3 className="font-editorial text-2xl text-[#102C20]">Bank Documents</h3>
            <p className="text-xs text-[#666E68] mt-1">
              Files are stored privately and accessible only to your account and authorized administrators via short-lived links.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <select
              value={docCategory}
              onChange={(e) => setDocCategory(e.target.value as UserDocumentRecord['category'])}
              className="px-3.5 py-2.5 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm sm:w-52"
            >
              {DOC_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
            <label
              htmlFor="bank-doc-upload"
              className={`flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-dashed border-[#B8B2A6] bg-[#F7F5F0] text-xs font-medium text-[#102C20] hover:bg-[#ECE8DF] cursor-pointer ${
                uploadingDoc ? 'opacity-60 pointer-events-none' : ''
              }`}
            >
              <Upload className="w-4 h-4 text-[#177B57] shrink-0" />
              <span>{uploadingDoc ? `Uploading ${docProgress}%...` : 'Upload Document (PDF, PNG, JPEG, WebP · max 10 MB)'}</span>
              <input
                id="bank-doc-upload"
                type="file"
                accept="image/png,image/jpeg,image/webp,application/pdf"
                className="hidden"
                disabled={uploadingDoc}
                onChange={handleUploadDocument}
              />
            </label>
          </div>

          {uploadingDoc && (
            <div className="w-full h-1.5 bg-[#ECE8DF] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#177B57] transition-all duration-150"
                style={{ width: `${docProgress}%` }}
              />
            </div>
          )}

          <div className="divide-y divide-[#ECE8DF] border border-[#E3DFD6] rounded-xl overflow-hidden">
            {documents.map((docRec) => (
              <div
                key={docRec.id}
                className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#FCFBF8]"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <FileText className="w-4 h-4 text-[#177B57] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#102C20] truncate">{docRec.name}</p>
                    <p className="text-[11px] text-[#666E68]">
                      {DOC_CATEGORIES.find((c) => c.value === docRec.category)?.label || docRec.category} ·{' '}
                      {formatFileSize(docRec.size)} · {formatDateTime(docRec.createdAt)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                  <button
                    type="button"
                    disabled={docBusyId === docRec.id}
                    onClick={() => handleViewDocument(docRec)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#177B57] hover:underline disabled:opacity-50"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>View</span>
                  </button>
                  <button
                    type="button"
                    disabled={docBusyId === docRec.id}
                    onClick={() => handleDeleteDocument(docRec)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#8B1E1E] hover:underline disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            ))}
            {documents.length === 0 && (
              <p className="px-4 py-6 text-xs text-[#666E68] text-center">No documents uploaded yet.</p>
            )}
          </div>
        </section>

        {/* Edit Profile */}
        <form onSubmit={handleSaveProfile} className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl p-5 sm:p-6 space-y-4">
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
            className="w-full sm:w-auto px-5 py-2.5 bg-[#102C20] text-[#FCFBF8] text-sm font-medium rounded-lg hover:bg-[#177B57] disabled:opacity-50"
          >
            {savingProfile ? 'Saving...' : 'Save Changes'}
          </button>
        </form>

        {/* Change Password */}
        <form onSubmit={handlePasswordChange} className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl p-5 sm:p-6 space-y-4">
          <h3 className="font-editorial text-2xl text-[#102C20]">Change Password</h3>
          <div className="max-w-sm">
            <label className="block text-xs font-medium text-[#3E4540] mb-1">New Password</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full pl-4 pr-10 py-2.5 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#666E68] hover:text-[#102C20]"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <button
            type="submit"
            disabled={pwdSaving || !newPassword}
            className="w-full sm:w-auto px-5 py-2.5 bg-[#102C20] text-[#FCFBF8] text-sm font-medium rounded-lg hover:bg-[#177B57] disabled:opacity-50"
          >
            {pwdSaving ? 'Updating...' : 'Update Password'}
          </button>
        </form>

        {/* Change Transaction PIN */}
        <section className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl p-5 sm:p-6 space-y-5">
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
              className="w-full sm:w-auto px-6 py-2.5 bg-[#102C20] text-[#FCFBF8] text-sm font-medium rounded-lg hover:bg-[#177B57] disabled:opacity-40"
            >
              {pinSaving ? 'Saving PIN...' : 'Save New PIN'}
            </button>
          </div>
        </section>
      </div>

      {/* Private Document Preview Modal */}
      {docPreview && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3 sm:p-4"
          onClick={() => setDocPreview(null)}
        >
          <div
            className="bg-[#FCFBF8] p-4 sm:p-5 rounded-2xl max-w-2xl w-full max-h-[90dvh] flex flex-col gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold text-[#102C20] truncate">{docPreview.name}</p>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={`${docPreview.url}&download=1`}
                  download={docPreview.name}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-[#102C20] text-[#FCFBF8] rounded-lg hover:bg-[#177B57]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </a>
                <button
                  type="button"
                  onClick={() => setDocPreview(null)}
                  aria-label="Close document preview"
                  className="p-1.5 rounded-lg hover:bg-[#ECE8DF]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            {docPreview.contentType === 'application/pdf' ? (
              <iframe
                src={docPreview.url}
                title={docPreview.name}
                sandbox="allow-same-origin"
                className="w-full h-[65vh] rounded-lg border border-[#D4CFC4] bg-white"
              />
            ) : (
              <img
                src={docPreview.url}
                alt={docPreview.name}
                className="w-full max-h-[70vh] object-contain rounded-lg bg-[#F7F5F0]"
              />
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
