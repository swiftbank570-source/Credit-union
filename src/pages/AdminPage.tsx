import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { collection, limit, onSnapshot, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { AdminShell, type AdminSection } from '../components/AdminShell';
import {
  AdminBalanceView,
  AdminDepositsView,
  AdminOverviewView,
  AdminTransactionsView,
  AdminTransfersView,
  AdminUsersView,
} from '../components/admin/AdminCoreViews';
import {
  AdminCardsView,
  AdminDepositSettingsView,
  AdminLandingView,
  AdminLogsView,
  AdminMessagesView,
  AdminSecurityView,
  AdminSettingsView,
} from '../components/admin/AdminConfigViews';
import type {
  AdminLogRecord,
  CardApplication,
  ChatMessage,
  DepositRecord,
  SecurityReview,
  TransactionRecord,
  TransferRecord,
  UserProfile,
  VirtualCard,
} from '../lib/types';

function toMillis(val: unknown): number {
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return 0;
}

export function AdminPage() {
  const { firebaseUser, isAdmin, authReady } = useAuth();
  const [section, setSection] = useState<AdminSection>('overview');
  const [toast, setToast] = useState<{ msg: string; isError?: boolean } | null>(null);

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [deposits, setDeposits] = useState<DepositRecord[]>([]);
  const [transfers, setTransfers] = useState<TransferRecord[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [cards, setCards] = useState<VirtualCard[]>([]);
  const [cardApplications, setCardApplications] = useState<CardApplication[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [reviews, setReviews] = useState<SecurityReview[]>([]);
  const [logs, setLogs] = useState<AdminLogRecord[]>([]);

  const notify = (msg: string, isError = false) => {
    setToast({ msg, isError });
    window.setTimeout(() => setToast(null), 4000);
  };

  useEffect(() => {
    if (!authReady || !firebaseUser || !isAdmin) return;
    const onErr = (err: Error) => {
      setToast({ msg: err.message, isError: true });
    };
    const unsubs = [
      onSnapshot(query(collection(db, 'users'), limit(150)), (s) => {
        setUsers(s.docs.map((d) => d.data() as UserProfile));
      }, onErr),
      onSnapshot(query(collection(db, 'deposits'), limit(150)), (s) => {
        setDeposits(
          s.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<DepositRecord, 'id'>) }))
            .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt))
        );
      }, onErr),
      onSnapshot(query(collection(db, 'transfers'), limit(150)), (s) => {
        setTransfers(
          s.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<TransferRecord, 'id'>) }))
            .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt))
        );
      }, onErr),
      onSnapshot(query(collection(db, 'transactions'), limit(200)), (s) => {
        setTransactions(
          s.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<TransactionRecord, 'id'>) }))
            .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt))
        );
      }, onErr),
      onSnapshot(query(collection(db, 'cards'), limit(150)), (s) => {
        setCards(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VirtualCard, 'id'>) })));
      }, onErr),
      onSnapshot(query(collection(db, 'cardApplications'), limit(150)), (s) => {
        setCardApplications(
          s.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<CardApplication, 'id'>) }))
            .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt))
        );
      }, onErr),
      onSnapshot(query(collection(db, 'messages'), limit(200)), (s) => {
        setMessages(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) })));
      }, onErr),
      onSnapshot(query(collection(db, 'securityReviews'), limit(150)), (s) => {
        setReviews(s.docs.map((d) => d.data() as SecurityReview));
      }, onErr),
      onSnapshot(query(collection(db, 'adminLogs'), limit(150)), (s) => {
        setLogs(
          s.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<AdminLogRecord, 'id'>) }))
            .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt))
        );
      }, onErr),
    ];
    return () => unsubs.forEach((u) => u());
  }, [authReady, firebaseUser, isAdmin]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F7F5F0] flex items-center justify-center text-sm text-[#666E68]">
        Verifying session...
      </div>
    );
  }

  if (!firebaseUser || !isAdmin) {
    return <Navigate to="/admin/login" replace />;
  }

  const unreadMessages = messages.filter((m) => m.senderRole === 'user' && !m.readByAdmin).length;

  const coreProps = {
    users,
    deposits,
    transfers,
    transactions,
    cardApplications,
    logs,
    adminEmail: firebaseUser.email || 'admin',
    adminUid: firebaseUser.uid,
    onNavigate: setSection,
    notify,
  };

  return (
    <AdminShell active={section} onSelect={setSection} unreadMessages={unreadMessages}>
      {toast && (
        <div
          className={`mb-5 px-4 py-3 rounded-lg text-sm border break-words ${
            toast.isError
              ? 'bg-[#FDF2F2] border-[#E5B8B8] text-[#8B1E1E]'
              : 'bg-[#EFF7F3] border-[#BBDAC9] text-[#145338]'
          }`}
        >
          {toast.msg}
        </div>
      )}

      {section === 'overview' && <AdminOverviewView {...coreProps} />}
      {section === 'users' && <AdminUsersView {...coreProps} />}
      {section === 'deposits' && <AdminDepositsView {...coreProps} />}
      {section === 'transfers' && <AdminTransfersView {...coreProps} />}
      {section === 'transactions' && <AdminTransactionsView {...coreProps} />}
      {section === 'balance' && <AdminBalanceView {...coreProps} />}
      {section === 'cards' && <AdminCardsView applications={cardApplications} cards={cards} notify={notify} />}
      {section === 'security' && (
        <AdminSecurityView
          users={users}
          reviews={reviews}
          adminEmail={firebaseUser.email || 'admin'}
          notify={notify}
        />
      )}
      {section === 'messages' && (
        <AdminMessagesView
          messages={messages}
          adminUid={firebaseUser.uid}
          adminEmail={firebaseUser.email || 'admin'}
          notify={notify}
        />
      )}
      {section === 'landing' && (
        <AdminLandingView adminEmail={firebaseUser.email || 'admin'} notify={notify} />
      )}
      {section === 'depositSettings' && (
        <AdminDepositSettingsView adminEmail={firebaseUser.email || 'admin'} notify={notify} />
      )}
      {section === 'logs' && <AdminLogsView logs={logs} />}
      {section === 'settings' && <AdminSettingsView adminEmail={firebaseUser.email || 'admin'} />}
    </AdminShell>
  );
}
