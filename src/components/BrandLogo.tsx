import { sanitizeImageUrl } from '../lib/constants';

interface BrandLogoProps {
  logoUrl?: string;
  brandName?: string;
  tone?: 'dark' | 'light';
  size?: 'sm' | 'md';
}

export function BrandLogo({
  logoUrl,
  brandName = 'CREDIT UNION',
  tone = 'dark',
  size = 'md',
}: BrandLogoProps) {
  const safeLogo = sanitizeImageUrl(logoUrl);
  const textColor = tone === 'light' ? 'text-[#FCFBF8]' : 'text-[#102C20]';
  const dim = size === 'sm' ? 'w-7 h-7' : 'w-8 h-8';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      {safeLogo ? (
        <img
          src={safeLogo}
          alt={brandName}
          referrerPolicy="no-referrer"
          className={`${dim} rounded-lg object-cover shrink-0`}
        />
      ) : (
        <svg
          className={`${dim} shrink-0`}
          viewBox="0 0 64 64"
          fill="none"
          aria-hidden="true"
        >
          <rect
            width="64"
            height="64"
            rx="14"
            fill={tone === 'light' ? '#1E4E3A' : '#102C20'}
          />
          <rect
            x="16"
            y="16"
            width="32"
            height="32"
            rx="7"
            stroke="#C6A664"
            strokeWidth="2.4"
          />
          <path
            d="M36 25.5C34.2 24.3 31.8 24 29.6 24.8C26.4 26 24.5 28.9 24.5 32C24.5 35.1 26.4 38 29.6 39.2C31.8 40 34.2 39.7 36 38.5"
            stroke="#FCFBF8"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d="M33.5 28.5V35.5C33.5 37.5 35 39 37 39C39 39 40.5 37.5 40.5 35.5V28.5"
            stroke="#C6A664"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </svg>
      )}
      <span
        className={`font-semibold tracking-[0.14em] uppercase ${
          size === 'sm' ? 'text-xs' : 'text-[13px]'
        } ${textColor}`}
      >
        {brandName}
      </span>
    </span>
  );
}
