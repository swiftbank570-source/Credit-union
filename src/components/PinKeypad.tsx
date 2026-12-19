import { Delete } from 'lucide-react';

interface PinKeypadProps {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  label?: string;
}

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'back'];

export function PinKeypad({ value, onChange, disabled = false, label }: PinKeypadProps) {
  const handlePress = (key: string) => {
    if (disabled) return;
    if (key === 'back') {
      onChange(value.slice(0, -1));
      return;
    }
    if (key && value.length < 4) {
      onChange(value + key);
    }
  };

  return (
    <div className="w-full max-w-[290px] mx-auto">
      {label && (
        <p className="text-center text-sm font-medium text-[#3E4540] mb-5">{label}</p>
      )}
      <div className="flex items-center justify-center gap-5 mb-7" role="status" aria-label={`${value.length} of 4 digits entered`}>
        {[0, 1, 2, 3].map((idx) => {
          const filled = idx < value.length;
          return (
            <span
              key={idx}
              className={`w-4 h-4 rounded-full border transition-all duration-150 ${
                filled
                  ? 'bg-[#102C20] border-[#102C20] animate-pin-pop scale-105'
                  : 'bg-transparent border-[#B8B2A6]'
              }`}
            />
          );
        })}
      </div>

      <div className="grid grid-cols-3 gap-3">
        {DIGITS.map((key, idx) => {
          if (key === '') {
            return <div key={`empty-${idx}`} />;
          }
          if (key === 'back') {
            return (
              <button
                key="back"
                type="button"
                disabled={disabled || value.length === 0}
                onClick={() => handlePress('back')}
                aria-label="Delete last digit"
                className="h-14 rounded-xl border border-[#DFDBD2] bg-[#FCFBF8] text-[#171A18] flex items-center justify-center hover:bg-[#ECE8DF] active:scale-[0.97] transition-all disabled:opacity-40"
              >
                <Delete className="w-5 h-5" strokeWidth={1.6} />
              </button>
            );
          }
          return (
            <button
              key={key}
              type="button"
              disabled={disabled}
              onClick={() => handlePress(key)}
              className="h-14 rounded-xl border border-[#DFDBD2] bg-[#FCFBF8] text-xl font-medium tabular-nums text-[#102C20] hover:bg-[#102C20] hover:text-[#FCFBF8] hover:border-[#102C20] active:scale-[0.97] transition-all disabled:opacity-40"
            >
              {key}
            </button>
          );
        })}
      </div>
    </div>
  );
}
