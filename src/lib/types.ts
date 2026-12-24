import type { CurrencyCode } from './constants';

export interface UserProfile {
  uid: string;
  email: string;
  fullName?: string;
  age?: number;
  country?: string;
  currency: CurrencyCode;
  accountNumber: string;
  iban?: string;
  balance: number;
  role: 'user' | 'admin';
  status: 'active' | 'blocked' | 'suspended';
  photoURL?: string;
  photoPathname?: string;
  pinSet?: boolean;
  onboardingStep?: number;
  onboardingComplete?: boolean;
  transferCount: number;
  dailyTransferLimit?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserDocumentRecord {
  id: string;
  userId: string;
  name: string;
  pathname: string;
  contentType: string;
  size: number;
  category: 'statement' | 'identity' | 'proof_of_address' | 'other';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TransactionRecord {
  id: string;
  userId: string;
  accountNumber: string;
  reference: string;
  type: 'deposit' | 'transfer_out' | 'transfer_in' | 'adjustment' | 'reversal';
  direction: 'credit' | 'debit';
  amount: number;
  currency: CurrencyCode;
  status: 'pending' | 'completed' | 'rejected' | 'reversed' | 'voided';
  title: string;
  description?: string;
  counterparty?: string;
  relatedId?: string;
  createdBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type DepositMethod =
  | 'swiss_bank'
  | 'german_bank'
  | 'bank_transfer'
  | 'card'
  | 'bitcoin'
  | 'usdt_trc20'
  | 'usdt_erc20'
  | 'usdt_bep20';

export interface DepositRecord {
  id: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  accountNumber: string;
  method: DepositMethod;
  amount: number;
  currency: CurrencyCode;
  status: 'pending' | 'verified' | 'approved' | 'rejected';
  txHash?: string;
  receiptUrl?: string;
  receiptPathname?: string;
  receiptName?: string;
  receiptMime?: string;
  receiptSize?: number;
  note?: string;
  adminNote?: string;
  reviewedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type TransferChannel = 'local_iban' | 'wire' | 'crypto' | 'paypal' | 'wise' | 'cashapp' | 'other';

export interface TransferRecord {
  id: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  accountNumber: string;
  reference: string;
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
  status: 'pending' | 'completed' | 'rejected' | 'blocked';
  adminNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type CardType = 'Visa' | 'Mastercard' | 'American Express';
export type CardLevel = 'Standard' | 'Gold' | 'Platinum';

export interface VirtualCard {
  id: string;
  userId: string;
  applicationId?: string;
  cardType: CardType;
  cardLevel: CardLevel;
  currency: CurrencyCode;
  maskedNumber: string;
  demoNumber?: string;
  expiry: string;
  demoCode?: string;
  cardholderName: string;
  billingAddress?: string;
  city?: string;
  postalCode?: string;
  dailyLimit: number;
  balance: number;
  status: 'active' | 'suspended' | 'cancelled';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CardApplication {
  id: string;
  userId: string;
  userEmail?: string;
  cardType: CardType;
  cardLevel: CardLevel;
  currency: CurrencyCode;
  dailyLimit: number;
  cardholderName: string;
  billingAddress: string;
  city: string;
  postalCode: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName?: string;
  senderEmail?: string;
  senderRole: 'user' | 'admin';
  text: string;
  readByUser: boolean;
  readByAdmin: boolean;
  createdAt?: unknown;
}

export interface SecurityReview {
  userId: string;
  active: boolean;
  triggerTransferNumber: number;
  warningTitle: string;
  warningMessage: string;
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface NotificationRecord {
  id: string;
  userId: string;
  title: string;
  body: string;
  category: 'account' | 'deposit' | 'transfer' | 'card' | 'security' | 'support';
  read: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminLogRecord {
  id: string;
  adminUid: string;
  adminEmail: string;
  action: string;
  targetUserId?: string;
  targetLabel?: string;
  previousValue?: string;
  newValue?: string;
  reason: string;
  createdAt?: unknown;
}

export interface LandingContent {
  brandName: string;
  logoUrl: string;
  logoPathname?: string;
  faviconUrl: string;
  faviconPathname?: string;
  heroHeading: string;
  heroDescription: string;
  heroImageUrl: string;
  heroImagePathname?: string;
  aboutHeading: string;
  aboutBody: string;
  aboutImageUrl: string;
  aboutImagePathname?: string;
  cardsImageUrl: string;
  cardsImagePathname?: string;
  services: { title: string; description: string }[];
  faqs: { question: string; answer: string }[];
  privacyPolicy: string;
  contactEmail: string;
  contactPhone: string;
  contactAddress: string;
  footerText: string;
}

export interface BankTransferSetting {
  bankName: string;
  accountName: string;
  iban: string;
  bicSwift: string;
  bankAddress: string;
  currency: CurrencyCode;
}

export interface DepositSettings {
  swissBank: BankTransferSetting;
  germanBank: BankTransferSetting;
  bitcoin: {
    address: string;
    qrUrl: string;
    qrPathname?: string;
  };
  usdt: {
    trc20Address: string;
    trc20QrUrl: string;
    trc20QrPathname?: string;
    erc20Address: string;
    erc20QrUrl: string;
    erc20QrPathname?: string;
    bep20Address: string;
    bep20QrUrl: string;
    bep20QrPathname?: string;
  };
}
