import {
  addDoc,
  collection,
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import type { CurrencyCode } from './constants';
import type { CardApplication, DepositRecord, SecurityReview, TransferChannel, UserProfile } from './types';

async function getBearerHeaders(): Promise<HeadersInit> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in first.');
  const token = await user.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
  };
}

export type BlobPurpose =
  | 'avatar'
  | 'receipt'
  | 'document'
  | 'logo'
  | 'favicon'
  | 'hero'
  | 'about'
  | 'cards'
  | 'qr_btc'
  | 'qr_trc20'
  | 'qr_erc20'
  | 'qr_bep20';

export interface BlobUploadResult {
  pathname: string;
  url: string;
  contentType: string;
  size: number;
  originalName: string;
  provider: 'vercel-blob' | 'private-local';
  access: 'private';
}

export async function uploadBlobAsset(params: {
  file: File;
  purpose: BlobPurpose;
  replacePathname?: string;
  onProgress?: (percent: number) => void;
}): Promise<BlobUploadResult> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in first.');
  const token = await user.getIdToken();

  const formData = new FormData();
  formData.append('file', params.file);
  formData.append('purpose', params.purpose);
  if (params.replacePathname) {
    formData.append('replacePathname', params.replacePathname);
  }

  return await new Promise<BlobUploadResult>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/blob/upload');
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && params.onProgress) {
        const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
        params.onProgress(pct);
      }
    };

    xhr.onload = () => {
      let data: Partial<BlobUploadResult> & { error?: string } = {};
      try {
        data = JSON.parse(xhr.responseText) as Partial<BlobUploadResult> & { error?: string };
      } catch {
        // ignore parse error
      }
      if (xhr.status >= 200 && xhr.status < 300 && data.pathname) {
        params.onProgress?.(100);
        resolve({
          pathname: data.pathname,
          url: data.url || '',
          contentType: data.contentType || params.file.type || 'application/octet-stream',
          size: Number(data.size || params.file.size),
          originalName: data.originalName || params.file.name,
          provider: data.provider === 'vercel-blob' ? 'vercel-blob' : 'private-local',
          access: 'private',
        });
      } else {
        reject(new Error(data.error || 'File upload failed.'));
      }
    };

    xhr.onerror = () => reject(new Error('Network error while uploading file.'));
    xhr.send(formData);
  });
}

export async function deleteBlobAsset(pathname: string): Promise<void> {
  if (!pathname) return;
  const headers = await getBearerHeaders();
  const response = await fetch('/api/blob/delete', {
    method: 'DELETE',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ pathname }),
  });
  if (!response.ok) {
    let errMsg = 'Unable to delete file.';
    try {
      const data = (await response.json()) as { error?: string };
      if (data.error) errMsg = data.error;
    } catch {
      // ignore
    }
    throw new Error(errMsg);
  }
}

export async function signPrivateBlobUrl(pathname: string): Promise<{ url: string; expiresAt: number }> {
  const headers = await getBearerHeaders();
  const response = await fetch('/api/blob/sign', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ pathname }),
  });
  const data = (await response.json()) as { url?: string; expiresAt?: number; error?: string };
  if (!response.ok || !data.url) {
    throw new Error(data.error || 'Unable to authorize private file access.');
  }
  return { url: data.url, expiresAt: Number(data.expiresAt || 0) };
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export async function saveTransactionPin(uid: string, pin: string): Promise<void> {
  const headers = await getBearerHeaders();
  const response = await fetch('/api/pin/hash', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ pin }),
  });
  const data = (await response.json()) as { hash?: string; salt?: string; error?: string };
  if (!response.ok || !data.hash || !data.salt) {
    throw new Error(data.error || 'Could not secure PIN.');
  }

  const securityPath = `users/${uid}/private/security`;
  try {
    await setDoc(doc(db, 'users', uid, 'private', 'security'), {
      uid,
      pinHash: data.hash,
      pinSalt: data.salt,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'users', uid), {
      pinSet: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, securityPath);
  }
}

export async function verifyTransactionPin(uid: string, pin: string): Promise<boolean> {
  const path = `users/${uid}/private/security`;
  let snap;
  try {
    snap = await getDoc(doc(db, 'users', uid, 'private', 'security'));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
  if (!snap.exists()) return false;
  const creds = snap.data() as { pinHash?: string; pinSalt?: string };
  if (!creds.pinHash || !creds.pinSalt) return false;

  const headers = await getBearerHeaders();
  const response = await fetch('/api/pin/verify', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ pin, hash: creds.pinHash, salt: creds.pinSalt }),
  });
  const data = (await response.json()) as { valid?: boolean };
  return Boolean(data.valid);
}

export function makeReference(prefix: string): string {
  const stamp = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${prefix}-${stamp}-${rand}`;
}

export async function writeAdminLog(entry: {
  action: string;
  targetUserId?: string;
  targetLabel?: string;
  previousValue?: string;
  newValue?: string;
  reason: string;
}): Promise<void> {
  const admin = auth.currentUser;
  if (!admin) throw new Error('Administrator authentication required.');
  try {
    await addDoc(collection(db, 'adminLogs'), {
      adminUid: admin.uid,
      adminEmail: admin.email || 'admin',
      action: entry.action.slice(0, 120),
      targetUserId: entry.targetUserId || '',
      targetLabel: (entry.targetLabel || '').slice(0, 160),
      previousValue: (entry.previousValue || '').slice(0, 500),
      newValue: (entry.newValue || '').slice(0, 500),
      reason: entry.reason.slice(0, 400),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'adminLogs');
  }
}

export async function pushNotification(entry: {
  userId: string;
  title: string;
  body: string;
  category: 'account' | 'deposit' | 'transfer' | 'card' | 'security' | 'support';
}): Promise<void> {
  try {
    await addDoc(collection(db, 'notifications'), {
      userId: entry.userId,
      title: entry.title.slice(0, 120),
      body: entry.body.slice(0, 400),
      category: entry.category,
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'notifications');
  }
}

export interface TransferSubmission {
  user: UserProfile;
  category: 'local' | 'international';
  channel: TransferChannel;
  recipientName: string;
  recipientAccount: string;
  bicSwift?: string;
  bankName?: string;
  country?: string;
  amount: number;
  currency: CurrencyCode;
  note?: string;
  pin: string;
}

export type TransferResult =
  | { ok: true; reference: string }
  | { ok: false; blocked?: boolean; title: string; message: string };

export async function submitVerifiedTransfer(payload: TransferSubmission): Promise<TransferResult> {
  const { user, amount, currency, pin } = payload;

  if (user.status !== 'active') {
    return {
      ok: false,
      title: 'Account Restricted',
      message: `Your account is currently ${user.status}. Outgoing transfers are paused until your account status is restored.`,
    };
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, title: 'Invalid Amount', message: 'Please enter a transfer amount greater than zero.' };
  }

  if (currency !== user.currency) {
    return {
      ok: false,
      title: 'Currency Mismatch',
      message: `Transfers from this account must use ${user.currency} to keep balances accurate.`,
    };
  }

  if (amount > (user.dailyTransferLimit || 250000)) {
    return {
      ok: false,
      title: 'Limit Exceeded',
      message: `This transfer exceeds your daily limit of ${(user.dailyTransferLimit || 250000).toLocaleString()} ${user.currency}.`,
    };
  }

  const pinValid = await verifyTransactionPin(user.uid, pin);
  if (!pinValid) {
    return {
      ok: false,
      title: 'Incorrect Transaction PIN',
      message: 'The four-digit transaction PIN you entered did not match. Please try again.',
    };
  }

  // Check administrator-configured security restriction BEFORE touching funds.
  let review: SecurityReview | null = null;
  try {
    const revSnap = await getDoc(doc(db, 'securityReviews', user.uid));
    if (revSnap.exists()) {
      review = revSnap.data() as SecurityReview;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `securityReviews/${user.uid}`);
  }

  const nextTransferNumber = (user.transferCount || 0) + 1;
  if (review && review.active && nextTransferNumber >= review.triggerTransferNumber) {
    // Do NOT deduct money and do NOT record a successful transfer.
    return {
      ok: false,
      blocked: true,
      title: review.warningTitle,
      message: review.warningMessage,
    };
  }

  const reference = makeReference('TRF');
  const userRef = doc(db, 'users', user.uid);
  const transferRef = doc(collection(db, 'transfers'));
  const txRef = doc(collection(db, 'transactions'));

  try {
    await runTransaction(db, async (tx) => {
      const freshSnap = await tx.get(userRef);
      if (!freshSnap.exists()) {
        throw new Error('Account record not found.');
      }
      const fresh = freshSnap.data() as UserProfile;
      if (fresh.status !== 'active') {
        throw new Error('Account is not active.');
      }
      const currentBalance = Number(fresh.balance || 0);
      if (amount > currentBalance) {
        throw new Error('INSUFFICIENT_FUNDS');
      }
      const nextBalance = Math.round((currentBalance - amount) * 100) / 100;

      tx.update(userRef, {
        balance: nextBalance,
        transferCount: (fresh.transferCount || 0) + 1,
        updatedAt: serverTimestamp(),
      });

      tx.set(transferRef, {
        userId: user.uid,
        userEmail: user.email,
        userName: user.fullName || user.email,
        accountNumber: user.accountNumber,
        reference,
        category: payload.category,
        channel: payload.channel,
        recipientName: payload.recipientName.trim().slice(0, 120),
        recipientAccount: payload.recipientAccount.trim().slice(0, 120),
        bicSwift: (payload.bicSwift || '').trim().slice(0, 32),
        bankName: (payload.bankName || '').trim().slice(0, 120),
        country: (payload.country || '').trim().slice(0, 80),
        amount,
        currency,
        note: (payload.note || '').trim().slice(0, 300),
        status: 'completed',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(txRef, {
        userId: user.uid,
        accountNumber: user.accountNumber,
        reference,
        type: 'transfer_out',
        direction: 'debit',
        amount,
        currency,
        status: 'completed',
        title: `Transfer to ${payload.recipientName.trim().slice(0, 80)}`,
        description: payload.note?.trim() || `${payload.category === 'local' ? 'Local' : 'International'} transfer (${payload.channel})`,
        counterparty: payload.recipientName.trim().slice(0, 120),
        relatedId: transferRef.id,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'INSUFFICIENT_FUNDS') {
      return {
        ok: false,
        title: 'Insufficient Balance',
        message: `You do not have enough ${currency} available to complete this transfer.`,
      };
    }
    handleFirestoreError(err, OperationType.WRITE, 'transfers');
  }

  await pushNotification({
    userId: user.uid,
    title: 'Transfer Completed',
    body: `${currency} ${amount.toLocaleString(undefined, { minimumFractionDigits: 2 })} sent to ${payload.recipientName}. Reference: ${reference}.`,
    category: 'transfer',
  });

  return { ok: true, reference };
}

export async function adminApproveDeposit(deposit: DepositRecord, adminNote: string): Promise<void> {
  const admin = auth.currentUser;
  if (!admin) throw new Error('Administrator authentication required.');
  const userRef = doc(db, 'users', deposit.userId);
  const depositRef = doc(db, 'deposits', deposit.id);
  const txRef = doc(collection(db, 'transactions'));
  const logRef = doc(collection(db, 'adminLogs'));
  const notifRef = doc(collection(db, 'notifications'));
  const reference = makeReference('DEP');

  try {
    await runTransaction(db, async (tx) => {
      const [depSnap, userSnap] = await Promise.all([tx.get(depositRef), tx.get(userRef)]);
      if (!depSnap.exists()) throw new Error('Deposit not found.');
      if (!userSnap.exists()) throw new Error('User not found.');
      const currentDep = depSnap.data() as DepositRecord;
      if (currentDep.status === 'approved') throw new Error('Deposit is already approved.');

      const userData = userSnap.data() as UserProfile;
      const prevBal = Number(userData.balance || 0);
      const nextBal = Math.round((prevBal + Number(currentDep.amount)) * 100) / 100;

      tx.update(depositRef, {
        status: 'approved',
        adminNote: adminNote.slice(0, 300),
        reviewedBy: admin.email || admin.uid,
        updatedAt: serverTimestamp(),
      });

      tx.update(userRef, {
        balance: nextBal,
        updatedAt: serverTimestamp(),
      });

      tx.set(txRef, {
        userId: deposit.userId,
        accountNumber: userData.accountNumber,
        reference,
        type: 'deposit',
        direction: 'credit',
        amount: Number(currentDep.amount),
        currency: currentDep.currency,
        status: 'completed',
        title: `Verified deposit (${currentDep.method.replace(/_/g, ' ')})`,
        description: adminNote || 'Payment verified and credited by administration.',
        counterparty: 'CREDIT UNION Clearing',
        relatedId: deposit.id,
        createdBy: admin.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(logRef, {
        adminUid: admin.uid,
        adminEmail: admin.email || 'admin',
        action: 'APPROVE_DEPOSIT',
        targetUserId: deposit.userId,
        targetLabel: userData.email,
        previousValue: `${userData.currency} ${prevBal.toFixed(2)}`,
        newValue: `${userData.currency} ${nextBal.toFixed(2)}`,
        reason: adminNote || `Approved deposit ${deposit.id}`,
        createdAt: serverTimestamp(),
      });

      tx.set(notifRef, {
        userId: deposit.userId,
        title: 'Deposit Verified & Credited',
        body: `Your deposit of ${currentDep.currency} ${Number(currentDep.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })} has been verified.`,
        category: 'deposit',
        read: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `deposits/${deposit.id}`);
  }
}

export async function adminManualBalanceAdjustment(params: {
  targetUser: UserProfile;
  amount: number;
  reason: string;
}): Promise<void> {
  const admin = auth.currentUser;
  if (!admin) throw new Error('Administrator authentication required.');
  const userRef = doc(db, 'users', params.targetUser.uid);
  const txRef = doc(collection(db, 'transactions'));
  const logRef = doc(collection(db, 'adminLogs'));
  const notifRef = doc(collection(db, 'notifications'));
  const reference = makeReference('ADJ');

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists()) throw new Error('User not found.');
      const userData = snap.data() as UserProfile;
      const prevBal = Number(userData.balance || 0);
      const nextBal = Math.round((prevBal + Number(params.amount)) * 100) / 100;

      tx.update(userRef, {
        balance: nextBal,
        updatedAt: serverTimestamp(),
      });

      tx.set(txRef, {
        userId: params.targetUser.uid,
        accountNumber: userData.accountNumber,
        reference,
        type: 'adjustment',
        direction: 'credit',
        amount: Number(params.amount),
        currency: userData.currency,
        status: 'completed',
        title: 'Administrative balance credit',
        description: params.reason.slice(0, 400),
        counterparty: admin.email || 'Administration',
        relatedId: logRef.id,
        createdBy: admin.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(logRef, {
        adminUid: admin.uid,
        adminEmail: admin.email || 'admin',
        action: 'MANUAL_BALANCE_CREDIT',
        targetUserId: params.targetUser.uid,
        targetLabel: userData.email,
        previousValue: `${userData.currency} ${prevBal.toFixed(2)}`,
        newValue: `${userData.currency} ${nextBal.toFixed(2)}`,
        reason: params.reason.slice(0, 400),
        createdAt: serverTimestamp(),
      });

      tx.set(notifRef, {
        userId: params.targetUser.uid,
        title: 'Account Balance Updated',
        body: `An authorized credit of ${userData.currency} ${params.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })} was posted to your account.`,
        category: 'account',
        read: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${params.targetUser.uid}`);
  }
}

export async function adminApproveCardApplication(application: CardApplication): Promise<void> {
  const admin = auth.currentUser;
  if (!admin) throw new Error('Administrator authentication required.');
  const appRef = doc(db, 'cardApplications', application.id);
  const cardRef = doc(collection(db, 'cards'));
  const logRef = doc(collection(db, 'adminLogs'));
  const notifRef = doc(collection(db, 'notifications'));

  const prefix =
    application.cardType === 'Visa'
      ? '4532'
      : application.cardType === 'Mastercard'
      ? '5412'
      : '3782';
  const g2 = String(1000 + Math.floor(Math.random() * 9000));
  const g3 = String(1000 + Math.floor(Math.random() * 9000));
  const g4 = String(1000 + Math.floor(Math.random() * 9000));
  const demoNumber = `${prefix} ${g2} ${g3} ${g4}`;
  const maskedNumber = `${prefix} •••• •••• ${g4}`;
  const expiryYear = String(new Date().getFullYear() + 4).slice(-2);
  const expiryMonth = String(1 + Math.floor(Math.random() * 12)).padStart(2, '0');
  const demoCode = String(100 + Math.floor(Math.random() * 900));

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(appRef);
      if (!snap.exists()) throw new Error('Application not found.');
      tx.update(appRef, {
        status: 'approved',
        adminNote: 'Approved and issued as virtual card.',
        updatedAt: serverTimestamp(),
      });

      tx.set(cardRef, {
        userId: application.userId,
        applicationId: application.id,
        cardType: application.cardType,
        cardLevel: application.cardLevel,
        currency: application.currency,
        maskedNumber,
        demoNumber,
        expiry: `${expiryMonth}/${expiryYear}`,
        demoCode,
        cardholderName: application.cardholderName,
        billingAddress: application.billingAddress,
        city: application.city,
        postalCode: application.postalCode,
        dailyLimit: Number(application.dailyLimit),
        balance: 0,
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(logRef, {
        adminUid: admin.uid,
        adminEmail: admin.email || 'admin',
        action: 'APPROVE_CARD_APPLICATION',
        targetUserId: application.userId,
        targetLabel: application.userEmail || application.cardholderName,
        previousValue: 'pending',
        newValue: `active (${application.cardType} ${application.cardLevel})`,
        reason: `Approved card application ${application.id}`,
        createdAt: serverTimestamp(),
      });

      tx.set(notifRef, {
        userId: application.userId,
        title: 'Virtual Card Approved',
        body: `Your ${application.cardLevel} ${application.cardType} card (${application.currency}) is now active on your Cards page.`,
        category: 'card',
        read: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `cardApplications/${application.id}`);
  }
}
