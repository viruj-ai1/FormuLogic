import React, { useId, useState } from 'react';
import { AlertCircle } from 'lucide-react';

export interface ScoreInputProps {
  value: number | '';
  onChange: (value: number | '') => void;
  label: string;
  min?: number;
  max?: number;
  showError?: boolean;
  className?: string;
}

export const ScoreInput: React.FC<ScoreInputProps> = ({
  value,
  onChange,
  label,
  min = 1,
  max = 5,
  showError = false,
  className = '',
}) => {
  const [touched, setTouched] = useState(false);
  const errorId = useId();

  const isValid =
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= min &&
    value <= max;

  const isInvalid = !isValid && (touched || showError);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      const next = typeof value === 'number' ? Math.min(max, value + 1) : min;
      onChange(next);
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = typeof value === 'number' ? Math.max(min, value - 1) : min;
      onChange(next);
      return;
    }

    if (
      e.key === 'Backspace' ||
      e.key === 'Delete' ||
      e.key === 'Tab' ||
      e.key === 'Escape' ||
      e.key === 'Enter' ||
      e.key === 'ArrowLeft' ||
      e.key === 'ArrowRight' ||
      e.key === 'Home' ||
      e.key === 'End'
    ) {
      return;
    }

    if (/^[1-5]$/.test(e.key)) {
      const num = Number(e.key);
      if (num >= min && num <= max) {
        e.preventDefault();
        onChange(num);
        return;
      }
    }

    e.preventDefault();
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').trim();
    if (/^[1-5]$/.test(pasted)) {
      const num = Number(pasted);
      if (num >= min && num <= max) {
        onChange(num);
      }
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    if (raw === '') {
      onChange('');
      return;
    }
    const lastChar = raw.slice(-1);
    if (/^[1-5]$/.test(lastChar)) {
      const num = Number(lastChar);
      if (num >= min && num <= max) {
        onChange(num);
      }
    }
  };

  return (
    <div className="space-y-1">
      <input
        type="text"
        inputMode="numeric"
        pattern="[1-5]"
        maxLength={1}
        autoComplete="off"
        aria-label={label}
        aria-invalid={isInvalid}
        aria-describedby={isInvalid ? errorId : undefined}
        value={value === '' ? '' : String(value)}
        onFocus={(e) => e.currentTarget.select()}
        onBlur={() => setTouched(true)}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        onChange={handleChange}
        className={`w-full rounded-lg border px-2 py-1.5 text-sm bg-[var(--surface-card)] ${
          isInvalid
            ? 'border-[var(--color-danger)] focus:outline-none focus:ring-2 focus:ring-[var(--color-danger)]/30'
            : 'border-[var(--border)]'
        } ${className}`}
      />
      {isInvalid && (
        <p
          id={errorId}
          role="alert"
          className="flex items-center gap-1 text-[11px] text-[var(--color-danger)] leading-tight"
        >
          <AlertCircle className="h-3 w-3 shrink-0" />
          <span>Enter a score from 1 to 5</span>
        </p>
      )}
    </div>
  );
};
