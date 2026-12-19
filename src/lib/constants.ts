export type CurrencyCode = 'CHF' | 'EUR' | 'USD' | 'GBP';

export interface CountryOption {
  name: string;
  code: string;
  defaultCurrency: CurrencyCode;
  ibanPrefix: string;
}

export const SUPPORTED_COUNTRIES: CountryOption[] = [
  { name: 'Switzerland', code: 'CH', defaultCurrency: 'CHF', ibanPrefix: 'CH' },
  { name: 'Germany', code: 'DE', defaultCurrency: 'EUR', ibanPrefix: 'DE' },
  { name: 'Austria', code: 'AT', defaultCurrency: 'EUR', ibanPrefix: 'AT' },
  { name: 'France', code: 'FR', defaultCurrency: 'EUR', ibanPrefix: 'FR' },
  { name: 'Italy', code: 'IT', defaultCurrency: 'EUR', ibanPrefix: 'IT' },
  { name: 'Netherlands', code: 'NL', defaultCurrency: 'EUR', ibanPrefix: 'NL' },
  { name: 'Belgium', code: 'BE', defaultCurrency: 'EUR', ibanPrefix: 'BE' },
  { name: 'Luxembourg', code: 'LU', defaultCurrency: 'EUR', ibanPrefix: 'LU' },
  { name: 'Ireland', code: 'IE', defaultCurrency: 'EUR', ibanPrefix: 'IE' },
  { name: 'Spain', code: 'ES', defaultCurrency: 'EUR', ibanPrefix: 'ES' },
  { name: 'Portugal', code: 'PT', defaultCurrency: 'EUR', ibanPrefix: 'PT' },
  { name: 'United Kingdom', code: 'GB', defaultCurrency: 'GBP', ibanPrefix: 'GB' },
  { name: 'Denmark', code: 'DK', defaultCurrency: 'EUR', ibanPrefix: 'DK' },
  { name: 'Sweden', code: 'SE', defaultCurrency: 'EUR', ibanPrefix: 'SE' },
  { name: 'Norway', code: 'NO', defaultCurrency: 'EUR', ibanPrefix: 'NO' },
  { name: 'Finland', code: 'FI', defaultCurrency: 'EUR', ibanPrefix: 'FI' },
  { name: 'Poland', code: 'PL', defaultCurrency: 'EUR', ibanPrefix: 'PL' },
  { name: 'Czech Republic', code: 'CZ', defaultCurrency: 'EUR', ibanPrefix: 'CZ' },
  { name: 'Greece', code: 'GR', defaultCurrency: 'EUR', ibanPrefix: 'GR' },
  { name: 'Nigeria', code: 'NG', defaultCurrency: 'USD', ibanPrefix: 'NG' },
  { name: 'USA', code: 'US', defaultCurrency: 'USD', ibanPrefix: 'US' },
  { name: 'Canada', code: 'CA', defaultCurrency: 'USD', ibanPrefix: 'CA' },
  { name: 'Australia', code: 'AU', defaultCurrency: 'USD', ibanPrefix: 'AU' },
];

export const CURRENCIES: { code: CurrencyCode; label: string; symbol: string }[] = [
  { code: 'CHF', label: 'Swiss Franc', symbol: 'CHF' },
  { code: 'EUR', label: 'Euro', symbol: '€' },
  { code: 'USD', label: 'US Dollar', symbol: '$' },
  { code: 'GBP', label: 'British Pound', symbol: '£' },
];

export const TOPUP_PRESETS = [100, 500, 1000, 5000, 10000];

export const HERO_IMAGE = '/src/assets/images/hero_zurich_banking_1797703821591.jpg';
export const CARDS_IMAGE = '/src/assets/images/cards_atelier_showcase_1797703821936.jpg';
export const ARCHITECTURE_IMAGE = '/src/assets/images/alpine_wealth_architecture_1797703821612.jpg';
export const VAULT_TEXTURE_IMAGE = '/src/assets/images/security_vault_texture_1797703822854.jpg';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'benjamingeorge138@gmail.com';

export function getDefaultCurrencyForCountry(countryName: string): CurrencyCode {
  const match = SUPPORTED_COUNTRIES.find((c) => c.name === countryName);
  return match ? match.defaultCurrency : 'EUR';
}

export function formatCurrency(amount: number, currency: CurrencyCode): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat(currency === 'CHF' ? 'de-CH' : 'en-GB', {
      style: 'currency',
      currency,
      currencyDisplay: 'code',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safeAmount);
  } catch {
    return `${currency} ${safeAmount.toFixed(2)}`;
  }
}

export function generateAccountNumber(): string {
  const seg1 = Math.floor(1000 + Math.random() * 9000);
  const seg2 = Math.floor(1000 + Math.random() * 9000);
  const seg3 = Math.floor(10 + Math.random() * 90);
  return `7842${seg1}${seg2}${seg3}`;
}

export function generateIban(countryName: string, accountNumber: string): string {
  const match = SUPPORTED_COUNTRIES.find((c) => c.name === countryName);
  const prefix = match?.ibanPrefix || 'CH';
  const check = String(10 + Math.floor(Math.random() * 89));
  const padded = accountNumber.padEnd(16, '0').slice(0, 16);
  const groups = padded.match(/.{1,4}/g) || [padded];
  return `${prefix}${check} 0024 ${groups.join(' ')}`;
}

export function formatDateTime(value: unknown): string {
  if (!value) return '—';
  let date: Date | null = null;
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    date = (value as { toDate: () => Date }).toDate();
  } else if (value instanceof Date) {
    date = value;
  } else if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) date = parsed;
  }
  if (!date) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function sanitizeImageUrl(url?: string): string {
  if (!url) return '';
  if (url.startsWith('/') && !url.startsWith('//')) return url;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return url;
    return '';
  } catch {
    return '';
  }
}

export const DEFAULT_LANDING_CONTENT = {
  brandName: 'CREDIT UNION',
  logoUrl: '',
  faviconUrl: '/favicon.svg',
  heroHeading: 'European banking built on Swiss clarity and German discipline',
  heroDescription:
    'Multi-currency accounts in CHF, EUR, USD, and GBP with structured IBAN transfers, virtual cards, transparent deposit verification, and dedicated support from Zurich and Frankfurt.',
  heroImageUrl: HERO_IMAGE,
  aboutHeading: 'Quiet stewardship across twenty-three jurisdictions',
  aboutBody:
    'CREDIT UNION brings together the institutional rigor of Swiss private banking and the everyday reliability of German cooperative finance. Every account is denominated in its native currency so balances, deposits, and transfers stay clear and consistent.',
  aboutImageUrl: ARCHITECTURE_IMAGE,
  cardsImageUrl: CARDS_IMAGE,
  services: [
    {
      title: '01. Multi-Currency Accounts',
      description: 'Hold and manage CHF, EUR, USD, and GBP accounts with dedicated account numbers and IBAN formats tailored for Switzerland and Germany.',
    },
    {
      title: '02. Local & International Transfers',
      description: 'Initiate IBAN, wire, PayPal, Wise, Cash App, and digital asset transfers protected by four-digit PIN checks and clear status controls.',
    },
    {
      title: '03. Virtual Card Suite',
      description: 'Apply for Standard, Gold, or Platinum Visa, Mastercard, and American Express virtual cards with custom spending limits and billing addresses.',
    },
    {
      title: '04. Dedicated Live Support',
      description: 'Message our banking desk directly from your profile or dashboard widget with real-time conversation history.',
    },
  ],
  faqs: [
    {
      question: 'Which currencies are supported on CREDIT UNION?',
      answer: 'Accounts support Swiss Franc (CHF), Euro (EUR), US Dollar (USD), and British Pound (GBP). Swiss accounts default to CHF and German accounts default to EUR.',
    },
    {
      question: 'How are deposits verified?',
      answer: 'Bank transfers, card funding, Bitcoin, and USDT deposits remain pending until verified by an authorized administrator. Uploaded receipts never credit balances automatically.',
    },
    {
      question: 'How do virtual card applications work?',
      answer: 'Submit your preferred card network, tier, currency, spending limit, and billing details. Once approved by an administrator, your virtual card appears instantly in your Cards view.',
    },
    {
      question: 'Is this a licensed real-money bank?',
      answer: 'No. This platform is an independent demonstration banking application. No live banking rails or real payment settlement occurs without licensed provider integrations.',
    },
  ],
  privacyPolicy:
    'Account holder information, transaction records, and hashed transaction PIN credentials are isolated per account using strict access controls. Administrative actions are permanently logged for audit accountability. Personal data is never sold to third parties.',
  contactEmail: 'desk@creditunion-eu.example',
  contactPhone: '+41 44 580 12 40',
  contactAddress: 'Bahnhofstrasse 42, 8001 Zurich · Taunusanlage 18, 60325 Frankfurt',
  footerText: '© 2026 CREDIT UNION. Independent digital banking platform demonstration. Real settlement requires licensed financial providers.',
};

export const DEFAULT_DEPOSIT_SETTINGS = {
  swissBank: {
    bankName: 'Helvetia Cooperative Bank Zurich',
    accountName: 'CREDIT UNION Client Clearing CH',
    iban: 'CH93 0076 2011 6238 5295 7',
    bicSwift: 'CRESCHZZ80A',
    bankAddress: 'Paradeplatz 8, 8001 Zurich, Switzerland',
    currency: 'CHF' as CurrencyCode,
  },
  germanBank: {
    bankName: 'Rhein-Main Genossenschaftsbank AG',
    accountName: 'CREDIT UNION Treuhandkonto DE',
    iban: 'DE89 3704 0044 0532 0130 00',
    bicSwift: 'COBADEFFXXX',
    bankAddress: 'Taunusanlage 18, 60325 Frankfurt am Main, Germany',
    currency: 'EUR' as CurrencyCode,
  },
  bitcoin: {
    address: 'bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh',
    qrUrl: '',
  },
  usdt: {
    trc20Address: 'TNPeeaaFB7K9cmo4uQpcU32zGK8G1NYqeL',
    trc20QrUrl: '',
    erc20Address: '0x71C7656EC7ab88b098defB751B7401B5f6d8976F',
    erc20QrUrl: '',
    bep20Address: '0x95222290DD7278Aa3Ddd389Cc1E1d165CC4BAfe5',
    bep20QrUrl: '',
  },
};
