import { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, X } from 'lucide-react';
import {
  addDoc,
  collection,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  doc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import type { ChatMessage } from '../lib/types';
import { formatDateTime } from '../lib/constants';

export function LiveChatWidget() {
  const { firebaseUser, profile, authReady, chatOpen, setChatOpen } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const uid = firebaseUser?.uid;

  useEffect(() => {
    if (!authReady || !uid) {
      setMessages([]);
      return;
    }
    const q = query(
      collection(db, 'messages'),
      where('conversationId', '==', uid),
      limit(80)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ChatMessage, 'id'>),
          }))
          .sort((a, b) => {
            const ta = a.createdAt && typeof (a.createdAt as { toMillis?: () => number }).toMillis === 'function'
              ? (a.createdAt as { toMillis: () => number }).toMillis()
              : 0;
            const tb = b.createdAt && typeof (b.createdAt as { toMillis?: () => number }).toMillis === 'function'
              ? (b.createdAt as { toMillis: () => number }).toMillis()
              : 0;
            return ta - tb;
          });
        setMessages(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'messages');
      }
    );
    return () => unsub();
  }, [authReady, uid]);

  useEffect(() => {
    if (!chatOpen || !uid) return;
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    const unread = messages.filter((m) => m.senderRole === 'admin' && !m.readByUser);
    unread.slice(0, 10).forEach((m) => {
      updateDoc(doc(db, 'messages', m.id), { readByUser: true }).catch(() => {});
    });
  }, [chatOpen, messages, uid]);

  if (!uid) return null;

  const unreadCount = messages.filter((m) => m.senderRole === 'admin' && !m.readByUser).length;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      await addDoc(collection(db, 'messages'), {
        conversationId: uid,
        senderId: uid,
        senderName: profile?.fullName || firebaseUser?.displayName || firebaseUser?.email || 'Account Holder',
        senderEmail: firebaseUser?.email || '',
        senderRole: 'user',
        text: text.slice(0, 1200),
        readByUser: true,
        readByAdmin: false,
        createdAt: serverTimestamp(),
      });
      setDraft('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'messages');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className={
        chatOpen
          ? 'fixed left-3 right-3 bottom-20 sm:left-auto sm:right-5 sm:bottom-5 z-40'
          : 'fixed bottom-20 lg:bottom-5 right-3 sm:right-5 z-40'
      }
    >
      {chatOpen ? (
        <div className="w-full sm:w-[370px] h-[min(460px,68dvh)] bg-[#FCFBF8] border border-[#D4CFC4] rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-cu-in">
          <div className="bg-[#102C20] text-[#FCFBF8] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold tracking-wide truncate">CREDIT UNION Support</h3>
              <p className="text-[11px] text-[#C8D3CC] mt-0.5 truncate">Private banking desk</p>
            </div>
            <button
              type="button"
              onClick={() => setChatOpen(false)}
              aria-label="Close live chat"
              className="p-2 rounded-lg hover:bg-[#1E4E3A] transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3 bg-[#F7F5F0]">
            {messages.length === 0 && (
              <div className="text-center py-8 px-4">
                <p className="text-sm font-medium text-[#102C20]">Start a conversation</p>
                <p className="text-xs text-[#666E68] mt-1.5 leading-relaxed">
                  Ask our team about deposits, transfers, card applications, or account verification.
                </p>
              </div>
            )}
            {messages.map((msg) => {
              const mine = msg.senderRole === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[85%] px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed break-words ${
                      mine
                        ? 'bg-[#102C20] text-[#FCFBF8] rounded-br-sm'
                        : 'bg-[#FCFBF8] text-[#171A18] border border-[#DFDBD2] rounded-bl-sm'
                    }`}
                  >
                    {msg.text}
                  </div>
                  <span className="text-[10px] text-[#666E68] mt-1 px-1">
                    {mine ? 'You' : 'Support Desk'} · {formatDateTime(msg.createdAt)}
                  </span>
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>

          <form onSubmit={handleSend} className="p-3 border-t border-[#DFDBD2] bg-[#FCFBF8] flex items-center gap-2">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Write a message..."
              maxLength={1200}
              className="flex-1 min-w-0 px-3.5 py-2.5 text-sm bg-[#F7F5F0] border border-[#D4CFC4] rounded-xl focus:outline-none focus:border-[#102C20]"
            />
            <button
              type="submit"
              disabled={!draft.trim() || sending}
              aria-label="Send message"
              className="p-2.5 min-w-[42px] min-h-[42px] flex items-center justify-center bg-[#177B57] text-[#FCFBF8] rounded-xl hover:bg-[#102C20] transition-colors disabled:opacity-40 shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setChatOpen(true)}
          className="relative inline-flex items-center gap-2 px-4 py-3 bg-[#102C20] text-[#FCFBF8] rounded-full shadow-lg hover:bg-[#163C2C] transition-colors text-sm font-medium min-h-[44px]"
        >
          <MessageSquare className="w-4 h-4 text-[#DFC996]" />
          <span className="hidden sm:inline">Support</span>
          {unreadCount > 0 && (
            <span className="ml-0.5 px-1.5 py-0.5 text-[10px] font-semibold bg-[#C6A664] text-[#111412] rounded-full tabular-nums">
              {unreadCount}
            </span>
          )}
        </button>
      )}
    </div>
  );
}
