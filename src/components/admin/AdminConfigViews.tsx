import { useEffect, useState } from 'react';
import { Send, Trash2, Upload } from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../../lib/firebase';
import {
  adminApproveCardApplication,
  deleteBlobAsset,
  pushNotification,
  uploadBlobAsset,
  writeAdminLog,
  type BlobPurpose,
} from '../../lib/api';
import {
  DEFAULT_DEPOSIT_SETTINGS,
  DEFAULT_LANDING_CONTENT,
  formatCurrency,
  formatDateTime,
  sanitizeImageUrl,
  type CurrencyCode,
} from '../../lib/constants';
import type {
  AdminLogRecord,
  CardApplication,
  ChatMessage,
  DepositSettings,
  LandingContent,
  SecurityReview,
  UserProfile,
  VirtualCard,
} from '../../lib/types';

interface SharedNotify {
  notify: (msg: string, isError?: boolean) => void;
}

export function AdminCardsView({
  applications,
  cards,
  notify,
}: SharedNotify & { applications: CardApplication[]; cards: VirtualCard[] }) {
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleApprove = async (app: CardApplication) => {
    setBusyId(app.id);
    try {
      await adminApproveCardApplication(app);
      notify(`Approved ${app.cardLevel} ${app.cardType} for ${app.cardholderName}.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to approve card.', true);
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (app: CardApplication) => {
    setBusyId(app.id);
    try {
      await updateDoc(doc(db, 'cardApplications', app.id), {
        status: 'rejected',
        adminNote: 'Rejected by administration.',
        updatedAt: serverTimestamp(),
      });
      await writeAdminLog({
        action: 'REJECT_CARD_APPLICATION',
        targetUserId: app.userId,
        targetLabel: app.cardholderName,
        previousValue: 'pending',
        newValue: 'rejected',
        reason: `Rejected card application ${app.id}`,
      });
      await pushNotification({
        userId: app.userId,
        title: 'Card Application Rejected',
        body: `Your ${app.cardLevel} ${app.cardType} application was not approved.`,
        category: 'card',
      });
      notify('Card application rejected.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to reject.', true);
    } finally {
      setBusyId(null);
    }
  };

  const toggleCardStatus = async (card: VirtualCard, next: VirtualCard['status']) => {
    setBusyId(card.id);
    try {
      await updateDoc(doc(db, 'cards', card.id), {
        status: next,
        updatedAt: serverTimestamp(),
      });
      await writeAdminLog({
        action: `CARD_STATUS_${next.toUpperCase()}`,
        targetUserId: card.userId,
        targetLabel: card.maskedNumber,
        previousValue: card.status,
        newValue: next,
        reason: `Card set to ${next}.`,
      });
      notify(`Card status changed to ${next}.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to update card.', true);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-8">
      <section className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E3DFD6]">
          <h3 className="font-editorial text-2xl text-[#102C20]">Card Applications</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F7F5F0] text-xs text-[#666E68] border-b border-[#E3DFD6]">
              <tr>
                <th className="py-3 px-5 font-medium">Cardholder</th>
                <th className="py-3 px-4 font-medium">Type &amp; Level</th>
                <th className="py-3 px-4 font-medium">Limit</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-5 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE8DF]">
              {applications.map((app) => (
                <tr key={app.id}>
                  <td className="py-3.5 px-5 text-xs">
                    <p className="font-medium text-[#102C20]">{app.cardholderName}</p>
                    <p className="text-[#666E68]">{app.userEmail}</p>
                  </td>
                  <td className="py-3.5 px-4 text-xs">{app.cardLevel} {app.cardType}</td>
                  <td className="py-3.5 px-4 font-mono text-xs tabular-nums">
                    {formatCurrency(app.dailyLimit, app.currency)}
                  </td>
                  <td className="py-3.5 px-4 text-xs capitalize">{app.status}</td>
                  <td className="py-3.5 px-5 text-right whitespace-nowrap space-x-3">
                    {app.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          disabled={busyId === app.id}
                          onClick={() => handleApprove(app)}
                          className="text-xs font-medium text-[#177B57] hover:underline"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={busyId === app.id}
                          onClick={() => handleReject(app)}
                          className="text-xs font-medium text-[#8B1E1E] hover:underline"
                        >
                          Reject
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
              {applications.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-sm text-[#666E68]">No card applications.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E3DFD6]">
          <h3 className="font-editorial text-2xl text-[#102C20]">Issued Cards</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F7F5F0] text-xs text-[#666E68] border-b border-[#E3DFD6]">
              <tr>
                <th className="py-3 px-5 font-medium">Cardholder</th>
                <th className="py-3 px-4 font-medium">Number</th>
                <th className="py-3 px-4 font-medium">Card</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-5 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE8DF]">
              {cards.map((card) => (
                <tr key={card.id}>
                  <td className="py-3.5 px-5 text-xs">{card.cardholderName}</td>
                  <td className="py-3.5 px-4 font-mono text-xs">{card.maskedNumber}</td>
                  <td className="py-3.5 px-4 text-xs">{card.cardLevel} {card.cardType} ({card.currency})</td>
                  <td className="py-3.5 px-4 text-xs capitalize">{card.status}</td>
                  <td className="py-3.5 px-5 text-right whitespace-nowrap space-x-3">
                    {card.status !== 'active' ? (
                      <button
                        type="button"
                        disabled={busyId === card.id}
                        onClick={() => toggleCardStatus(card, 'active')}
                        className="text-xs font-medium text-[#177B57] hover:underline"
                      >
                        Activate
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === card.id}
                        onClick={() => toggleCardStatus(card, 'suspended')}
                        className="text-xs font-medium text-[#8B1E1E] hover:underline"
                      >
                        Suspend
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {cards.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-sm text-[#666E68]">No issued cards.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export function AdminSecurityView({
  users,
  reviews,
  adminEmail,
  notify,
}: SharedNotify & { users: UserProfile[]; reviews: SecurityReview[]; adminEmail: string }) {
  const [selectedUid, setSelectedUid] = useState(users[0]?.uid || '');
  const [active, setActive] = useState(true);
  const [triggerNumber, setTriggerNumber] = useState('1');
  const [warningTitle, setWarningTitle] = useState('Transfer Temporarily Restricted');
  const [warningMessage, setWarningMessage] = useState(
    'This transfer has been paused for an account security review. No funds have been deducted. Please contact our support desk.'
  );
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const existing = reviews.find((r) => r.userId === selectedUid);
    if (existing) {
      setActive(existing.active);
      setTriggerNumber(String(existing.triggerTransferNumber));
      setWarningTitle(existing.warningTitle);
      setWarningMessage(existing.warningMessage);
    }
  }, [selectedUid, reviews]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUid) return;
    setBusy(true);
    try {
      await setDoc(doc(db, 'securityReviews', selectedUid), {
        userId: selectedUid,
        active,
        triggerTransferNumber: Math.max(1, Number(triggerNumber) || 1),
        warningTitle: warningTitle.trim().slice(0, 140),
        warningMessage: warningMessage.trim().slice(0, 800),
        updatedBy: adminEmail,
        updatedAt: serverTimestamp(),
      });
      await writeAdminLog({
        action: 'UPDATE_SECURITY_RESTRICTION',
        targetUserId: selectedUid,
        targetLabel: users.find((u) => u.uid === selectedUid)?.email || selectedUid,
        newValue: `${active ? 'active' : 'inactive'} @ transfer #${triggerNumber}`,
        reason: warningTitle.trim(),
      });
      notify('Security restriction saved.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save restriction.', true);
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async (uid: string) => {
    setBusy(true);
    try {
      await deleteDoc(doc(db, 'securityReviews', uid));
      await writeAdminLog({
        action: 'REMOVE_SECURITY_RESTRICTION',
        targetUserId: uid,
        targetLabel: users.find((u) => u.uid === uid)?.email || uid,
        newValue: 'removed',
        reason: 'Restriction cleared by administrator.',
      });
      notify('Security restriction removed.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to remove restriction.', true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form onSubmit={handleSave} className="lg:col-span-7 bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl p-6 space-y-4">
        <h3 className="font-editorial text-2xl text-[#102C20]">Configure Transfer Restriction</h3>
        <p className="text-xs text-[#666E68]">
          When triggered, transfers stop immediately without deducting balance and display your custom warning inline.
        </p>

        <div>
          <label className="block text-xs font-medium text-[#3E4540] mb-1">Select User</label>
          <select
            value={selectedUid}
            onChange={(e) => setSelectedUid(e.target.value)}
            required
            className="w-full px-3.5 py-2.5 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm"
          >
            <option value="">Choose a user...</option>
            {users.map((u) => (
              <option key={u.uid} value={u.uid}>
                {u.fullName || u.email} (Transfers: {u.transferCount || 0})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#3E4540] mb-1">Restriction Status</label>
            <select
              value={active ? 'active' : 'inactive'}
              onChange={(e) => setActive(e.target.value === 'active')}
              className="w-full px-3.5 py-2.5 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm"
            >
              <option value="active">Active (Block Transfer)</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#3E4540] mb-1">Trigger Transfer Number</label>
            <input
              type="number"
              min={1}
              required
              value={triggerNumber}
              onChange={(e) => setTriggerNumber(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm font-mono"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#3E4540] mb-1">Custom Warning Title</label>
          <input
            type="text"
            required
            maxLength={140}
            value={warningTitle}
            onChange={(e) => setWarningTitle(e.target.value)}
            className="w-full px-3.5 py-2.5 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#3E4540] mb-1">Custom Warning Message</label>
          <textarea
            rows={4}
            required
            maxLength={800}
            value={warningMessage}
            onChange={(e) => setWarningMessage(e.target.value)}
            className="w-full px-3.5 py-2.5 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={busy || !selectedUid}
          className="px-5 py-2.5 bg-[#102C20] text-[#FCFBF8] text-sm font-medium rounded-lg hover:bg-[#177B57] disabled:opacity-50"
        >
          {busy ? 'Saving...' : 'Save Security Rule'}
        </button>
      </form>

      <div className="lg:col-span-5 bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl p-6 space-y-3">
        <h3 className="font-editorial text-2xl text-[#102C20]">Active Restrictions</h3>
        <div className="divide-y divide-[#ECE8DF]">
          {reviews.map((r) => {
            const u = users.find((x) => x.uid === r.userId);
            return (
              <div key={r.userId} className="py-3.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium text-[#102C20] truncate">{u?.email || r.userId}</p>
                  <button
                    type="button"
                    onClick={() => handleRemove(r.userId)}
                    className="text-xs text-[#8B1E1E] hover:underline shrink-0"
                  >
                    Remove
                  </button>
                </div>
                <p className="text-xs text-[#3E4540]">
                  {r.active ? 'Active' : 'Inactive'} · Transfer #{r.triggerTransferNumber}
                </p>
                <p className="text-xs text-[#666E68]">{r.warningTitle}</p>
              </div>
            );
          })}
          {reviews.length === 0 && (
            <p className="py-6 text-xs text-[#666E68]">No security restrictions configured.</p>
          )}
        </div>
      </div>
    </div>
  );
}

export function AdminMessagesView({
  messages,
  adminUid,
  adminEmail,
  notify,
}: SharedNotify & { messages: ChatMessage[]; adminUid: string; adminEmail: string }) {
  const conversations = Array.from(new Set(messages.map((m) => m.conversationId)));
  const [selectedId, setSelectedId] = useState(conversations[0] || '');
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!selectedId && conversations[0]) setSelectedId(conversations[0]);
  }, [conversations, selectedId]);

  const thread = messages
    .filter((m) => m.conversationId === selectedId)
    .sort((a, b) => {
      const ta = a.createdAt && typeof (a.createdAt as { toMillis?: () => number }).toMillis === 'function'
        ? (a.createdAt as { toMillis: () => number }).toMillis()
        : 0;
      const tb = b.createdAt && typeof (b.createdAt as { toMillis?: () => number }).toMillis === 'function'
        ? (b.createdAt as { toMillis: () => number }).toMillis()
        : 0;
      return ta - tb;
    });

  useEffect(() => {
    thread
      .filter((m) => m.senderRole === 'user' && !m.readByAdmin)
      .slice(0, 10)
      .forEach((m) => {
        updateDoc(doc(db, 'messages', m.id), { readByAdmin: true }).catch(() => {});
      });
  }, [thread]);

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !reply.trim()) return;
    setSending(true);
    try {
      await addDoc(collection(db, 'messages'), {
        conversationId: selectedId,
        senderId: adminUid,
        senderName: 'CREDIT UNION Support',
        senderEmail: adminEmail,
        senderRole: 'admin',
        text: reply.trim().slice(0, 1200),
        readByUser: false,
        readByAdmin: true,
        createdAt: serverTimestamp(),
      });
      setReply('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to send reply.', true);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[520px]">
      <div className="md:col-span-4 border-b md:border-b-0 md:border-r border-[#E3DFD6] divide-y divide-[#ECE8DF]">
        <div className="px-4 py-3.5 text-xs font-semibold text-[#102C20] bg-[#F7F5F0]">
          Conversations ({conversations.length})
        </div>
        {conversations.map((cid) => {
          const list = messages.filter((m) => m.conversationId === cid);
          const unread = list.filter((m) => m.senderRole === 'user' && !m.readByAdmin).length;
          const label = list.find((m) => m.senderRole === 'user')?.senderEmail || cid;
          return (
            <button
              key={cid}
              type="button"
              onClick={() => setSelectedId(cid)}
              className={`w-full px-4 py-3.5 text-left flex items-center justify-between gap-2 hover:bg-[#F7F5F0] ${
                selectedId === cid ? 'bg-[#EFF5F2]' : ''
              }`}
            >
              <span className="text-xs font-medium text-[#102C20] truncate">{label}</span>
              {unread > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-[#177B57] text-white rounded-full">
                  {unread}
                </span>
              )}
            </button>
          );
        })}
        {conversations.length === 0 && (
          <p className="p-6 text-xs text-[#666E68]">No chat conversations yet.</p>
        )}
      </div>

      <div className="md:col-span-8 flex flex-col min-w-0">
        <div className="flex-1 p-4 sm:p-5 space-y-3 overflow-y-auto bg-[#F7F5F0] max-h-[420px]">
          {thread.map((msg) => {
            const isAdmin = msg.senderRole === 'admin';
            return (
              <div key={msg.id} className={`flex flex-col ${isAdmin ? 'items-end' : 'items-start'}`}>
                <div
                  className={`max-w-[85%] sm:max-w-[78%] px-3.5 sm:px-4 py-2.5 rounded-2xl text-sm break-words ${
                    isAdmin
                      ? 'bg-[#102C20] text-[#FCFBF8] rounded-br-sm'
                      : 'bg-[#FCFBF8] border border-[#DFDBD2] text-[#171A18] rounded-bl-sm'
                  }`}
                >
                  {msg.text}
                </div>
                <span className="text-[10px] text-[#666E68] mt-1">
                  {isAdmin ? 'Admin Desk' : msg.senderName || 'User'} · {formatDateTime(msg.createdAt)}
                </span>
              </div>
            );
          })}
          {selectedId && thread.length === 0 && (
            <p className="text-xs text-[#666E68]">Select a conversation to view history.</p>
          )}
        </div>

        <form onSubmit={handleReply} className="p-3 sm:p-4 border-t border-[#E3DFD6] flex gap-2">
          <input
            type="text"
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            placeholder="Type reply to member..."
            className="flex-1 min-w-0 px-3.5 sm:px-4 py-2 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm"
          />
          <button
            type="submit"
            disabled={!selectedId || !reply.trim() || sending}
            className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 bg-[#102C20] text-[#FCFBF8] text-xs font-medium rounded-lg disabled:opacity-40 shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Reply</span>
          </button>
        </form>
      </div>
    </div>
  );
}

export function AdminLandingView({ adminEmail, notify }: SharedNotify & { adminEmail: string }) {
  const [form, setForm] = useState<LandingContent>(DEFAULT_LANDING_CONTENT);
  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);

  useEffect(() => {
    getDoc(doc(db, 'settings', 'landing'))
      .then((snap) => {
        if (snap.exists()) {
          setForm({ ...DEFAULT_LANDING_CONTENT, ...(snap.data() as Partial<LandingContent>) });
        }
      })
      .catch(() => {});
  }, []);

  const assetFields: {
    urlKey: 'logoUrl' | 'faviconUrl' | 'heroImageUrl' | 'aboutImageUrl' | 'cardsImageUrl';
    pathKey:
      | 'logoPathname'
      | 'faviconPathname'
      | 'heroImagePathname'
      | 'aboutImagePathname'
      | 'cardsImagePathname';
    purpose: BlobPurpose;
    label: string;
    accept: string;
  }[] = [
    {
      urlKey: 'logoUrl',
      pathKey: 'logoPathname',
      purpose: 'logo',
      label: 'Website Logo',
      accept: 'image/png,image/jpeg,image/webp',
    },
    {
      urlKey: 'faviconUrl',
      pathKey: 'faviconPathname',
      purpose: 'favicon',
      label: 'Favicon',
      accept: 'image/png,image/webp,image/x-icon,.ico',
    },
    {
      urlKey: 'heroImageUrl',
      pathKey: 'heroImagePathname',
      purpose: 'hero',
      label: 'Hero Image',
      accept: 'image/png,image/jpeg,image/webp',
    },
    {
      urlKey: 'aboutImageUrl',
      pathKey: 'aboutImagePathname',
      purpose: 'about',
      label: 'About Image',
      accept: 'image/png,image/jpeg,image/webp',
    },
    {
      urlKey: 'cardsImageUrl',
      pathKey: 'cardsImagePathname',
      purpose: 'cards',
      label: 'Cards Image',
      accept: 'image/png,image/jpeg,image/webp',
    },
  ];

  const handleUpload = async (
    item: (typeof assetFields)[number],
    file?: File
  ) => {
    if (!file) return;
    setUploadingField(item.urlKey);
    setUploadProgress(0);
    try {
      const oldPathname = form[item.pathKey] || undefined;
      const uploaded = await uploadBlobAsset({
        file,
        purpose: item.purpose,
        replacePathname: oldPathname,
        onProgress: setUploadProgress,
      });
      setForm((prev) => ({
        ...prev,
        [item.urlKey]: uploaded.url,
        [item.pathKey]: uploaded.pathname,
      }));
      notify(`${item.label} uploaded. Click Save Landing Page to publish.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Upload failed.', true);
    } finally {
      setUploadingField(null);
      setUploadProgress(0);
    }
  };

  const handleDeleteAsset = async (item: (typeof assetFields)[number]) => {
    const pathname = form[item.pathKey];
    try {
      if (pathname) {
        await deleteBlobAsset(pathname);
      }
      setForm((prev) => ({
        ...prev,
        [item.urlKey]: item.urlKey === 'faviconUrl' ? '/favicon.svg' : '',
        [item.pathKey]: '',
      }));
      notify(`${item.label} removed. Click Save Landing Page to publish.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed.', true);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await setDoc(doc(db, 'settings', 'landing'), {
        ...form,
        updatedBy: adminEmail,
        updatedAt: serverTimestamp(),
      });
      await writeAdminLog({
        action: 'UPDATE_LANDING_PAGE',
        targetLabel: 'settings/landing',
        reason: 'Updated public landing page content and branding assets.',
      });
      notify('Landing page updated live.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save landing page.', true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl p-5 sm:p-6 space-y-5 max-w-4xl">
      <h3 className="font-editorial text-2xl text-[#102C20]">Landing Page Management</h3>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-[#3E4540] mb-1">Brand Name</label>
          <input value={form.brandName} onChange={(e) => setForm({ ...form, brandName: e.target.value })} className="w-full px-3.5 py-2 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm" />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#3E4540] mb-1">Favicon URL (or upload below)</label>
          <input value={form.faviconUrl} onChange={(e) => setForm({ ...form, faviconUrl: e.target.value })} className="w-full px-3.5 py-2 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm" />
        </div>
      </div>

      <div className="space-y-3 pt-2 border-t border-[#ECE8DF]">
        <p className="text-xs font-semibold text-[#102C20]">Branding &amp; Website Assets (Vercel Blob)</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {assetFields.map((item) => {
            const safePreview = sanitizeImageUrl(form[item.urlKey]);
            const isUploading = uploadingField === item.urlKey;
            const hasAsset = Boolean(safePreview || form[item.pathKey]);
            return (
              <div
                key={item.urlKey}
                className="p-3 bg-[#F7F5F0] border border-[#DFDBD2] rounded-xl flex items-center gap-3 min-w-0"
              >
                <div className="w-12 h-12 rounded-lg border border-[#D4CFC4] bg-[#FCFBF8] overflow-hidden shrink-0 flex items-center justify-center">
                  {safePreview ? (
                    <img
                      src={safePreview}
                      alt={item.label}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-[10px] text-[#666E68]">Default</span>
                  )}
                </div>
                <div className="flex-1 min-w-0 space-y-1.5">
                  <p className="text-xs font-medium text-[#102C20] truncate">{item.label}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium border border-[#D4CFC4] bg-[#FCFBF8] rounded-md cursor-pointer hover:bg-[#ECE8DF]">
                      <Upload className="w-3 h-3" />
                      <span>
                        {isUploading
                          ? `${uploadProgress}%`
                          : hasAsset
                          ? 'Replace'
                          : 'Upload'}
                      </span>
                      <input
                        type="file"
                        accept={item.accept}
                        className="hidden"
                        disabled={Boolean(uploadingField)}
                        onChange={(e) => {
                          handleUpload(item, e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    {hasAsset && (
                      <button
                        type="button"
                        disabled={Boolean(uploadingField)}
                        onClick={() => handleDeleteAsset(item)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-[#8B1E1E] hover:underline disabled:opacity-50"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                  {isUploading && (
                    <div className="w-full h-1 bg-[#E3DFD6] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#177B57] transition-all duration-150"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-[#3E4540] mb-1">Hero Heading</label>
        <input value={form.heroHeading} onChange={(e) => setForm({ ...form, heroHeading: e.target.value })} className="w-full px-3.5 py-2 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm" />
      </div>
      <div>
        <label className="block text-xs font-medium text-[#3E4540] mb-1">Hero Description</label>
        <textarea rows={3} value={form.heroDescription} onChange={(e) => setForm({ ...form, heroDescription: e.target.value })} className="w-full px-3.5 py-2 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm" />
      </div>
      <div>
        <label className="block text-xs font-medium text-[#3E4540] mb-1">About Us Heading</label>
        <input value={form.aboutHeading} onChange={(e) => setForm({ ...form, aboutHeading: e.target.value })} className="w-full px-3.5 py-2 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm" />
      </div>
      <div>
        <label className="block text-xs font-medium text-[#3E4540] mb-1">About Us Body</label>
        <textarea rows={3} value={form.aboutBody} onChange={(e) => setForm({ ...form, aboutBody: e.target.value })} className="w-full px-3.5 py-2 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm" />
      </div>
      <div className="space-y-3 pt-2 border-t border-[#ECE8DF]">
        <div className="flex items-center justify-between">
          <label className="text-xs font-semibold text-[#102C20]">Services</label>
          <button
            type="button"
            onClick={() =>
              setForm((prev) => ({
                ...prev,
                services: [...prev.services, { title: 'New Service', description: '' }],
              }))
            }
            className="text-xs text-[#177B57] hover:underline"
          >
            + Add Service
          </button>
        </div>
        {form.services.map((srv, idx) => (
          <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-start">
            <input
              value={srv.title}
              onChange={(e) => {
                const next = [...form.services];
                next[idx] = { ...next[idx], title: e.target.value };
                setForm({ ...form, services: next });
              }}
              placeholder="Service title"
              className="sm:col-span-4 px-3 py-2 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-xs"
            />
            <input
              value={srv.description}
              onChange={(e) => {
                const next = [...form.services];
                next[idx] = { ...next[idx], description: e.target.value };
                setForm({ ...form, services: next });
              }}
              placeholder="Service description"
              className="sm:col-span-7 px-3 py-2 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-xs"
            />
            <button
              type="button"
              onClick={() =>
                setForm({
                  ...form,
                  services: form.services.filter((_, i) => i !== idx),
                })
              }
              className="sm:col-span-1 text-xs text-[#8B1E1E] py-2 hover:underline"
            >
              Remove
            </button>
          </div>
        ))}
      </div>

      <div className="space-y-3 pt-2 border-t border-[#ECE8DF]">
        <div className="flex items-center justify-between">
          <label className="text-xs font-semibold text-[#102C20]">FAQs</label>
          <button
            type="button"
            onClick={() =>
              setForm((prev) => ({
                ...prev,
                faqs: [...prev.faqs, { question: 'New question?', answer: '' }],
              }))
            }
            className="text-xs text-[#177B57] hover:underline"
          >
            + Add FAQ
          </button>
        </div>
        {form.faqs.map((faq, idx) => (
          <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-start">
            <input
              value={faq.question}
              onChange={(e) => {
                const next = [...form.faqs];
                next[idx] = { ...next[idx], question: e.target.value };
                setForm({ ...form, faqs: next });
              }}
              placeholder="Question"
              className="sm:col-span-5 px-3 py-2 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-xs"
            />
            <input
              value={faq.answer}
              onChange={(e) => {
                const next = [...form.faqs];
                next[idx] = { ...next[idx], answer: e.target.value };
                setForm({ ...form, faqs: next });
              }}
              placeholder="Answer"
              className="sm:col-span-6 px-3 py-2 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-xs"
            />
            <button
              type="button"
              onClick={() =>
                setForm({
                  ...form,
                  faqs: form.faqs.filter((_, i) => i !== idx),
                })
              }
              className="sm:col-span-1 text-xs text-[#8B1E1E] py-2 hover:underline"
            >
              Remove
            </button>
          </div>
        ))}
      </div>

      <div>
        <label className="block text-xs font-medium text-[#3E4540] mb-1">Privacy Policy</label>
        <textarea rows={3} value={form.privacyPolicy} onChange={(e) => setForm({ ...form, privacyPolicy: e.target.value })} className="w-full px-3.5 py-2 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <input value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} placeholder="Contact Email" className="px-3.5 py-2 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm" />
        <input value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} placeholder="Contact Phone" className="px-3.5 py-2 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm" />
        <input value={form.contactAddress} onChange={(e) => setForm({ ...form, contactAddress: e.target.value })} placeholder="Address" className="px-3.5 py-2 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm" />
      </div>

      <div>
        <label className="block text-xs font-medium text-[#3E4540] mb-1">Footer Content</label>
        <input value={form.footerText} onChange={(e) => setForm({ ...form, footerText: e.target.value })} className="w-full px-3.5 py-2 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm" />
      </div>

      <button type="submit" disabled={saving} className="px-6 py-2.5 bg-[#102C20] text-[#FCFBF8] text-sm font-medium rounded-lg hover:bg-[#177B57] disabled:opacity-50">
        {saving ? 'Saving...' : 'Save Landing Page'}
      </button>
    </form>
  );
}

export function AdminDepositSettingsView({ adminEmail, notify }: SharedNotify & { adminEmail: string }) {
  const [form, setForm] = useState<DepositSettings>(DEFAULT_DEPOSIT_SETTINGS);
  const [saving, setSaving] = useState(false);
  const [uploadingQr, setUploadingQr] = useState<string | null>(null);
  const [qrProgress, setQrProgress] = useState(0);

  useEffect(() => {
    getDoc(doc(db, 'settings', 'depositMethods'))
      .then((snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<DepositSettings>;
          setForm({
            swissBank: { ...DEFAULT_DEPOSIT_SETTINGS.swissBank, ...(data.swissBank || {}) },
            germanBank: { ...DEFAULT_DEPOSIT_SETTINGS.germanBank, ...(data.germanBank || {}) },
            bitcoin: { ...DEFAULT_DEPOSIT_SETTINGS.bitcoin, ...(data.bitcoin || {}) },
            usdt: { ...DEFAULT_DEPOSIT_SETTINGS.usdt, ...(data.usdt || {}) },
          });
        }
      })
      .catch(() => {});
  }, []);

  const qrPurposeMap: Record<'btc' | 'trc20' | 'erc20' | 'bep20', BlobPurpose> = {
    btc: 'qr_btc',
    trc20: 'qr_trc20',
    erc20: 'qr_erc20',
    bep20: 'qr_bep20',
  };

  const getOldQrPathname = (target: 'btc' | 'trc20' | 'erc20' | 'bep20') => {
    if (target === 'btc') return form.bitcoin.qrPathname;
    if (target === 'trc20') return form.usdt.trc20QrPathname;
    if (target === 'erc20') return form.usdt.erc20QrPathname;
    return form.usdt.bep20QrPathname;
  };

  const uploadQr = async (target: 'btc' | 'trc20' | 'erc20' | 'bep20', file?: File) => {
    if (!file) return;
    setUploadingQr(target);
    setQrProgress(0);
    try {
      const oldPathname = getOldQrPathname(target) || undefined;
      const uploaded = await uploadBlobAsset({
        file,
        purpose: qrPurposeMap[target],
        replacePathname: oldPathname,
        onProgress: setQrProgress,
      });
      setForm((prev) => {
        if (target === 'btc') {
          return { ...prev, bitcoin: { ...prev.bitcoin, qrUrl: uploaded.url, qrPathname: uploaded.pathname } };
        }
        if (target === 'trc20') {
          return { ...prev, usdt: { ...prev.usdt, trc20QrUrl: uploaded.url, trc20QrPathname: uploaded.pathname } };
        }
        if (target === 'erc20') {
          return { ...prev, usdt: { ...prev.usdt, erc20QrUrl: uploaded.url, erc20QrPathname: uploaded.pathname } };
        }
        return { ...prev, usdt: { ...prev.usdt, bep20QrUrl: uploaded.url, bep20QrPathname: uploaded.pathname } };
      });
      notify(`${target.toUpperCase()} QR image uploaded. Save settings to publish.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'QR upload failed.', true);
    } finally {
      setUploadingQr(null);
      setQrProgress(0);
    }
  };

  const removeQr = async (target: 'btc' | 'trc20' | 'erc20' | 'bep20') => {
    const pathname = getOldQrPathname(target);
    try {
      if (pathname) {
        await deleteBlobAsset(pathname);
      }
      setForm((prev) => {
        if (target === 'btc') return { ...prev, bitcoin: { ...prev.bitcoin, qrUrl: '', qrPathname: '' } };
        if (target === 'trc20') return { ...prev, usdt: { ...prev.usdt, trc20QrUrl: '', trc20QrPathname: '' } };
        if (target === 'erc20') return { ...prev, usdt: { ...prev.usdt, erc20QrUrl: '', erc20QrPathname: '' } };
        return { ...prev, usdt: { ...prev.usdt, bep20QrUrl: '', bep20QrPathname: '' } };
      });
      notify(`${target.toUpperCase()} QR image removed. Save settings to publish.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to delete QR image.', true);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await setDoc(doc(db, 'settings', 'depositMethods'), {
        ...form,
        updatedBy: adminEmail,
        updatedAt: serverTimestamp(),
      });
      await writeAdminLog({
        action: 'UPDATE_DEPOSIT_SETTINGS',
        targetLabel: 'settings/depositMethods',
        reason: 'Updated Swiss/German bank transfer and crypto deposit settings.',
      });
      notify('Deposit settings saved.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save deposit settings.', true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-4xl">
      {/* Swiss Bank */}
      <section className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl p-6 space-y-4">
        <h3 className="font-editorial text-2xl text-[#102C20]">Swiss Bank Transfer (CHF)</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <input value={form.swissBank.bankName} onChange={(e) => setForm({ ...form, swissBank: { ...form.swissBank, bankName: e.target.value } })} placeholder="Bank Name" className="px-3.5 py-2 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm" />
          <input value={form.swissBank.accountName} onChange={(e) => setForm({ ...form, swissBank: { ...form.swissBank, accountName: e.target.value } })} placeholder="Account Name" className="px-3.5 py-2 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm" />
          <input value={form.swissBank.iban} onChange={(e) => setForm({ ...form, swissBank: { ...form.swissBank, iban: e.target.value } })} placeholder="IBAN" className="px-3.5 py-2 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm font-mono" />
          <input value={form.swissBank.bicSwift} onChange={(e) => setForm({ ...form, swissBank: { ...form.swissBank, bicSwift: e.target.value } })} placeholder="BIC/SWIFT" className="px-3.5 py-2 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm font-mono" />
          <input value={form.swissBank.bankAddress} onChange={(e) => setForm({ ...form, swissBank: { ...form.swissBank, bankAddress: e.target.value } })} placeholder="Bank Address" className="px-3.5 py-2 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm" />
          <select value={form.swissBank.currency} onChange={(e) => setForm({ ...form, swissBank: { ...form.swissBank, currency: e.target.value as CurrencyCode } })} className="px-3.5 py-2 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm">
            <option value="CHF">CHF</option><option value="EUR">EUR</option><option value="USD">USD</option><option value="GBP">GBP</option>
          </select>
        </div>
      </section>

      {/* German Bank */}
      <section className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl p-6 space-y-4">
        <h3 className="font-editorial text-2xl text-[#102C20]">German Bank Transfer (EUR)</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <input value={form.germanBank.bankName} onChange={(e) => setForm({ ...form, germanBank: { ...form.germanBank, bankName: e.target.value } })} placeholder="Bank Name" className="px-3.5 py-2 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm" />
          <input value={form.germanBank.accountName} onChange={(e) => setForm({ ...form, germanBank: { ...form.germanBank, accountName: e.target.value } })} placeholder="Account Name" className="px-3.5 py-2 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm" />
          <input value={form.germanBank.iban} onChange={(e) => setForm({ ...form, germanBank: { ...form.germanBank, iban: e.target.value } })} placeholder="IBAN" className="px-3.5 py-2 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm font-mono" />
          <input value={form.germanBank.bicSwift} onChange={(e) => setForm({ ...form, germanBank: { ...form.germanBank, bicSwift: e.target.value } })} placeholder="BIC/SWIFT" className="px-3.5 py-2 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm font-mono" />
          <input value={form.germanBank.bankAddress} onChange={(e) => setForm({ ...form, germanBank: { ...form.germanBank, bankAddress: e.target.value } })} placeholder="Bank Address" className="px-3.5 py-2 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm" />
          <select value={form.germanBank.currency} onChange={(e) => setForm({ ...form, germanBank: { ...form.germanBank, currency: e.target.value as CurrencyCode } })} className="px-3.5 py-2 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-sm">
            <option value="EUR">EUR</option><option value="CHF">CHF</option><option value="USD">USD</option><option value="GBP">GBP</option>
          </select>
        </div>
      </section>

      {/* Crypto independent settings + QR uploads */}
      <section className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl p-6 space-y-5">
        <h3 className="font-editorial text-2xl text-[#102C20]">Bitcoin &amp; USDT Networks (Independent QR Uploads)</h3>

        {[
          { label: 'Bitcoin (BTC)', key: 'btc' as const, value: form.bitcoin.address, qr: form.bitcoin.qrUrl, path: form.bitcoin.qrPathname, set: (v: string) => setForm({ ...form, bitcoin: { ...form.bitcoin, address: v } }) },
          { label: 'USDT — TRC20', key: 'trc20' as const, value: form.usdt.trc20Address, qr: form.usdt.trc20QrUrl, path: form.usdt.trc20QrPathname, set: (v: string) => setForm({ ...form, usdt: { ...form.usdt, trc20Address: v } }) },
          { label: 'USDT — ERC20', key: 'erc20' as const, value: form.usdt.erc20Address, qr: form.usdt.erc20QrUrl, path: form.usdt.erc20QrPathname, set: (v: string) => setForm({ ...form, usdt: { ...form.usdt, erc20Address: v } }) },
          { label: 'USDT — BEP20', key: 'bep20' as const, value: form.usdt.bep20Address, qr: form.usdt.bep20QrUrl, path: form.usdt.bep20QrPathname, set: (v: string) => setForm({ ...form, usdt: { ...form.usdt, bep20Address: v } }) },
        ].map((row) => {
          const safeQr = sanitizeImageUrl(row.qr);
          const isBusy = uploadingQr === row.key;
          return (
            <div key={row.key} className="flex flex-col sm:flex-row sm:items-center gap-4 pb-4 border-b border-[#ECE8DF] last:border-b-0 last:pb-0">
              <div className="flex-1 space-y-1.5 min-w-0">
                <label className="block text-xs font-medium text-[#3E4540]">{row.label} Address</label>
                <input value={row.value} onChange={(e) => row.set(e.target.value)} className="w-full px-3.5 py-2 bg-[#F7F5F0] border border-[#D4CFC4] rounded-lg text-xs font-mono" />
                {isBusy && (
                  <div className="w-full h-1 bg-[#E3DFD6] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#177B57] transition-all duration-150"
                      style={{ width: `${qrProgress}%` }}
                    />
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                {safeQr && (
                  <img
                    src={safeQr}
                    alt={`${row.label} QR`}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded border border-[#D4CFC4] object-cover bg-white"
                  />
                )}
                <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs border border-[#D4CFC4] bg-[#F7F5F0] rounded-lg cursor-pointer hover:bg-[#ECE8DF]">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{isBusy ? `${qrProgress}%` : safeQr ? 'Replace QR' : 'Upload QR'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    disabled={Boolean(uploadingQr)}
                    onChange={(e) => {
                      uploadQr(row.key, e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>
                {(safeQr || row.path) && (
                  <button
                    type="button"
                    disabled={Boolean(uploadingQr)}
                    onClick={() => removeQr(row.key)}
                    className="inline-flex items-center gap-1 px-2 py-2 text-xs text-[#8B1E1E] hover:underline disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </section>

      <button type="submit" disabled={saving} className="px-6 py-3 bg-[#102C20] text-[#FCFBF8] text-sm font-medium rounded-lg hover:bg-[#177B57] disabled:opacity-50">
        {saving ? 'Saving...' : 'Save Deposit Settings'}
      </button>
    </form>
  );
}

export function AdminLogsView({ logs }: { logs: AdminLogRecord[] }) {
  return (
    <div className="bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-[#F7F5F0] text-xs text-[#666E68] border-b border-[#E3DFD6]">
            <tr>
              <th className="py-3 px-5 font-medium">Admin</th>
              <th className="py-3 px-4 font-medium">Action</th>
              <th className="py-3 px-4 font-medium">Target</th>
              <th className="py-3 px-4 font-medium">Change</th>
              <th className="py-3 px-4 font-medium">Reason</th>
              <th className="py-3 px-5 font-medium">Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#ECE8DF]">
            {logs.map((log) => (
              <tr key={log.id}>
                <td className="py-3 px-5 text-xs">{log.adminEmail}</td>
                <td className="py-3 px-4 text-xs font-medium text-[#102C20]">{log.action.replace(/_/g, ' ')}</td>
                <td className="py-3 px-4 text-xs">{log.targetLabel || log.targetUserId || '—'}</td>
                <td className="py-3 px-4 text-xs text-[#666E68]">
                  {log.previousValue ? `${log.previousValue} → ` : ''}{log.newValue || '—'}
                </td>
                <td className="py-3 px-4 text-xs">{log.reason}</td>
                <td className="py-3 px-5 text-xs text-[#666E68] whitespace-nowrap">{formatDateTime(log.createdAt)}</td>
              </tr>
            ))}
            {logs.length === 0 && (
              <tr>
                <td colSpan={6} className="p-8 text-center text-sm text-[#666E68]">No audit entries recorded yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminSettingsView({ adminEmail }: { adminEmail: string }) {
  const [blobInfo, setBlobInfo] = useState<{
    blobConfigured: boolean;
    blobProvider: string;
    blobStore: string;
    blobAccess: string;
  } | null>(null);

  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then((data) => {
        if (data && typeof data.blobConfigured === 'boolean') {
          setBlobInfo({
            blobConfigured: data.blobConfigured,
            blobProvider: String(data.blobProvider || 'private-local'),
            blobStore: String(data.blobStore || 'credit-union-blob'),
            blobAccess: String(data.blobAccess || 'private'),
          });
        }
      })
      .catch(() => {});
  }, []);

  return (
    <div className="max-w-2xl bg-[#FCFBF8] border border-[#E3DFD6] rounded-2xl p-6 space-y-5">
      <h3 className="font-editorial text-2xl text-[#102C20]">Platform Settings</h3>
      <div className="divide-y divide-[#ECE8DF] text-sm">
        <div className="py-3 flex flex-col sm:flex-row sm:justify-between gap-1">
          <span className="text-[#666E68]">Brand Identity</span>
          <span className="font-medium text-[#102C20]">CREDIT UNION</span>
        </div>
        <div className="py-3 flex flex-col sm:flex-row sm:justify-between gap-1">
          <span className="text-[#666E68]">Primary Jurisdictions</span>
          <span className="font-medium text-[#102C20]">Switzerland (CHF) &amp; Germany (EUR)</span>
        </div>
        <div className="py-3 flex flex-col sm:flex-row sm:justify-between gap-1">
          <span className="text-[#666E68]">Current Administrator</span>
          <span className="font-mono text-xs text-[#102C20] break-all">{adminEmail}</span>
        </div>
        <div className="py-3 flex flex-col sm:flex-row sm:justify-between gap-1">
          <span className="text-[#666E68]">Deposit Settlement</span>
          <span className="text-xs text-[#3E4540]">Manual verification required before balance credit</span>
        </div>
        <div className="py-3 flex flex-col sm:flex-row sm:justify-between gap-1">
          <span className="text-[#666E68]">File Storage</span>
          <span className="text-xs font-mono text-[#102C20]">
            Vercel Blob ({blobInfo?.blobStore || 'credit-union-blob'} · {blobInfo?.blobAccess || 'private'})
          </span>
        </div>
        <div className="py-3 flex flex-col sm:flex-row sm:justify-between gap-1">
          <span className="text-[#666E68]">Storage Connection</span>
          <span className="text-xs font-medium text-[#177B57]">
            {blobInfo?.blobConfigured
              ? 'Connected via BLOB_READ_WRITE_TOKEN'
              : 'Preview private local storage (token injected on Vercel)'}
          </span>
        </div>
      </div>
      <p className="text-xs text-[#666E68] leading-relaxed break-words">
        Private files (profile photos, deposit receipts, and bank documents) require Firebase Authentication, server-side ownership or admin checks, and short-lived signed download URLs. Public branding assets and payment QR codes are served only from locked branding and payment-qr prefixes while keeping the Blob store private.
      </p>
    </div>
  );
}
