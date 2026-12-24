import { useState } from 'react';
import { Check, Copy, RotateCw } from 'lucide-react';
import type { VirtualCard } from '../lib/types';
import { formatCurrency } from '../lib/constants';

interface VirtualCardVisualProps {
  card: VirtualCard;
  showFullDetails?: boolean;
}

const LEVEL_STYLES: Record<
  VirtualCard['cardLevel'],
  { front: string; back: string; accent: string; chip: string; muted: string }
> = {
  Standard: {
    front: 'bg-gradient-to-br from-[#102C20] via-[#163C2C] to-[#0B1F17] text-[#FCFBF8]',
    back: 'bg-gradient-to-br from-[#0D241A] to-[#163C2C] text-[#FCFBF8]',
    accent: 'text-[#DFC996]',
    chip: 'from-[#DFC996] via-[#C6A664] to-[#987B3B]',
    muted: 'text-[#C8D3CC]',
  },
  Gold: {
    front: 'bg-gradient-to-br from-[#9D7E3F] via-[#C6A664] to-[#7B612B] text-[#111412]',
    back: 'bg-gradient-to-br from-[#7B612B] to-[#9D7E3F] text-[#FCFBF8]',
    accent: 'text-[#111412]',
    chip: 'from-[#F5E8C8] via-[#DFC996] to-[#B0904F]',
    muted: 'text-[#2D2614]',
  },
  Platinum: {
    front: 'bg-gradient-to-br from-[#1C201E] via-[#2B312E] to-[#111412] text-[#FCFBF8]',
    back: 'bg-gradient-to-br from-[#111412] to-[#282E2B] text-[#FCFBF8]',
    accent: 'text-[#DFC996]',
    chip: 'from-[#E4E7E5] via-[#BFC5C1] to-[#8C938E]',
    muted: 'text-[#B8BFBA]',
  },
};

export function VirtualCardVisual({ card, showFullDetails = false }: VirtualCardVisualProps) {
  const [flipped, setFlipped] = useState(false);
  const [copied, setCopied] = useState(false);
  const theme = LEVEL_STYLES[card.cardLevel] || LEVEL_STYLES.Standard;

  const displayNumber = showFullDetails && card.demoNumber ? card.demoNumber : card.maskedNumber;

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(displayNumber.replace(/\s+/g, ''));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <div className="space-y-3">
      <div
        role="button"
        tabIndex={0}
        onClick={() => setFlipped((f) => !f)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setFlipped((f) => !f);
          }
        }}
        className="perspective-1200 w-full aspect-[1.586/1] max-w-[400px] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#177B57] rounded-2xl"
        aria-label={`Flip ${card.cardLevel} ${card.cardType} card`}
      >
        <div
          className={`relative w-full h-full preserve-3d ${flipped ? 'rotate-y-180' : ''}`}
        >
          {/* Front Face */}
          <div
            className={`absolute inset-0 backface-hidden rounded-2xl p-4 sm:p-6 flex flex-col justify-between shadow-lg overflow-hidden ${theme.front}`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] sm:text-[11px] font-semibold tracking-[0.2em] uppercase opacity-90 truncate">
                  CREDIT UNION
                </p>
                <p className={`text-[10px] sm:text-[11px] mt-0.5 truncate ${theme.muted}`}>
                  {card.cardLevel} · {card.currency}
                </p>
              </div>
              <span className="text-[11px] sm:text-xs font-semibold tracking-wide shrink-0">
                {card.cardType}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div
                className={`w-8 h-6 sm:w-10 sm:h-7 rounded-md bg-gradient-to-br ${theme.chip} opacity-95`}
              />
              <span className={`text-[10px] sm:text-[11px] font-mono ${theme.muted}`}>
                {card.status === 'active' ? 'Active' : card.status === 'suspended' ? 'Suspended' : 'Cancelled'}
              </span>
            </div>

            <div className="space-y-2 sm:space-y-3 min-w-0">
              <p className="font-mono text-[clamp(0.875rem,4vw,1.125rem)] tracking-[0.08em] sm:tracking-[0.14em] tabular-nums truncate">
                {displayNumber}
              </p>
              <div className="flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <p className={`text-[9px] sm:text-[10px] tracking-wider uppercase ${theme.muted}`}>
                    Cardholder
                  </p>
                  <p className="text-[11px] sm:text-xs font-medium tracking-wide truncate mt-0.5">
                    {card.cardholderName}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className={`text-[9px] sm:text-[10px] tracking-wider uppercase ${theme.muted}`}>
                    Expires
                  </p>
                  <p className="text-[11px] sm:text-xs font-mono tabular-nums mt-0.5">{card.expiry}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Back Face */}
          <div
            className={`absolute inset-0 backface-hidden rotate-y-180 rounded-2xl overflow-hidden flex flex-col justify-between shadow-lg ${theme.back}`}
          >
            <div className="w-full h-9 sm:h-11 bg-[#0A0C0B] mt-4 sm:mt-6" />
            <div className="px-4 sm:px-6 space-y-2 sm:space-y-3">
              <div className="flex items-center gap-2 sm:gap-3">
                <div className="flex-1 h-8 sm:h-9 rounded bg-[#ECE8DF] flex items-center justify-end px-3 text-[#111412] font-mono text-xs tracking-widest">
                  {showFullDetails ? card.demoCode || 'DEMO' : '•••'}
                </div>
                <span className="text-[9px] sm:text-[10px] tracking-wider uppercase opacity-75 shrink-0">
                  Demo Code
                </span>
              </div>
              <p className="text-[10px] sm:text-[11px] leading-snug sm:leading-relaxed opacity-80">
                Simulated virtual card for CREDIT UNION demonstration. Do not enter live banking credentials.
              </p>
            </div>
            <div className="px-4 sm:px-6 pb-4 sm:pb-5 flex flex-wrap items-center justify-between gap-2 text-[10px] sm:text-[11px] opacity-85">
              <span>Bal: {formatCurrency(card.balance, card.currency)}</span>
              <span>Limit: {formatCurrency(card.dailyLimit, card.currency)}/d</span>
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 max-w-[400px]">
        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#102C20] border border-[#D4CFC4] bg-[#FCFBF8] rounded-lg hover:bg-[#ECE8DF] transition-colors whitespace-nowrap"
        >
          <RotateCw className="w-3.5 h-3.5" />
          Flip Card
        </button>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#102C20] border border-[#D4CFC4] bg-[#FCFBF8] rounded-lg hover:bg-[#ECE8DF] transition-colors whitespace-nowrap"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-[#177B57]" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? 'Copied' : 'Copy Number'}
        </button>
      </div>
    </div>
  );
}
