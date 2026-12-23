import React, { useId, useState } from 'react';

export interface SanitizeNumericOptions {
  allowNegative?: boolean;
  allowDecimal?: boolean;
  maxDecimals?: number;
}

/**
 * Sanitizes raw text/pasted input to a valid numeric string (or intermediate typing state).
 * - Strips all characters except 0-9, optional single ".", and optional leading "-".
 * - Supports intermediate typing states: "", ".", "0.", "-", "-.".
 */
export function sanitizeNumericInput(
  raw: string,
  { allowNegative = false, allowDecimal = true, maxDecimals }: SanitizeNumericOptions = {}
): string {
  if (!raw) return '';

  let s = raw.trim();
  let negativePrefix = '';

  if (allowNegative && s.startsWith('-')) {
    negativePrefix = '-';
    s = s.slice(1);
  }

  // Strip everything except digits and '.'
  const allowedPattern = allowDecimal ? /[^0-9.]/g : /[^0-9]/g;
  s = s.replace(allowedPattern, '');

  if (allowDecimal && s.includes('.')) {
    const firstDot = s.indexOf('.');
    const intPart = s.slice(0, firstDot);
    let decPart = s.slice(firstDot + 1).replace(/\./g, '');
    if (maxDecimals != null && maxDecimals >= 0) {
      decPart = decPart.slice(0, maxDecimals);
    }
    s = `${intPart}.${decPart}`;
  }

  return `${negativePrefix}${s}`;
}

export interface NumericInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> {
  value: string | number;
  onChange: (value: string) => void;
  allowNegative?: boolean;
  allowDecimal?: boolean;
  min?: number;
  max?: number;
  maxDecimals?: number;
  unit?: string;
  error?: string;
  wrapperClassName?: string;
}

export const NumericInput: React.FC<NumericInputProps> = ({
  value,
  onChange,
  allowNegative = false,
  allowDecimal = true,
  min,
  max,
  maxDecimals,
  unit,
  error: externalError,
  wrapperClassName,
  className = '',
  onBlur,
  onPaste,
  'aria-invalid': ariaInvalidProp,
  'aria-describedby': ariaDescribedByProp,
  ...rest
}) => {
  const [rangeError, setRangeError] = useState<string>('');
  const errId = useId();

  const strValue = value === null || value === undefined ? '' : String(value);

  const validateBounds = (valStr: string): string => {
    if (!valStr || valStr === '.' || valStr === '-' || valStr === '-.') return '';
    const num = Number(valStr);
    if (!Number.isFinite(num)) return 'Enter a valid number.';
    if (min !== undefined && max !== undefined && (num < min || num > max)) {
      return `Must be between ${min} and ${max}`;
    }
    if (min !== undefined && num < min) {
      return `Must be at least ${min}`;
    }
    if (max !== undefined && num > max) {
      return `Must be at most ${max}`;
    }
    return '';
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const cleaned = sanitizeNumericInput(e.target.value, {
      allowNegative,
      allowDecimal,
      maxDecimals,
    });
    if (rangeError) {
      setRangeError(validateBounds(cleaned));
    }
    onChange(cleaned);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text');
    const input = e.currentTarget;
    const start = input.selectionStart ?? strValue.length;
    const end = input.selectionEnd ?? strValue.length;
    const merged = strValue.slice(0, start) + pasted + strValue.slice(end);
    const cleaned = sanitizeNumericInput(merged, {
      allowNegative,
      allowDecimal,
      maxDecimals,
    });
    if (rangeError) {
      setRangeError(validateBounds(cleaned));
    }
    onChange(cleaned);
    onPaste?.(e);
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    let next = strValue.trim();
    if (next === '' || next === '.' || next === '-' || next === '-.') {
      next = '';
      if (next !== strValue) onChange('');
      setRangeError('');
    } else {
      if (next.endsWith('.')) {
        next = next.slice(0, -1);
        if (next === '' || next === '-') next = '';
        if (next !== strValue) onChange(next);
      }
      setRangeError(validateBounds(next));
    }
    onBlur?.(e);
  };

  const activeError = externalError || rangeError;
  const isInvalid = Boolean(ariaInvalidProp) || Boolean(activeError);
  const describedBy =
    [ariaDescribedByProp, activeError ? errId : undefined].filter(Boolean).join(' ') || undefined;

  const inputEl = (
    <input
      {...rest}
      type="text"
      inputMode={allowDecimal ? 'decimal' : 'numeric'}
      value={strValue}
      onChange={handleChange}
      onPaste={handlePaste}
      onBlur={handleBlur}
      aria-invalid={isInvalid || undefined}
      aria-describedby={describedBy}
      className={className}
    />
  );

  if (unit || activeError) {
    return (
      <div className={wrapperClassName ?? 'inline-flex flex-col'}>
        {unit ? (
          <div className="inline-flex items-center">
            {inputEl}
            <span className="text-[10px] text-[var(--text-secondary)] pl-1 select-none">
              {unit}
            </span>
          </div>
        ) : (
          inputEl
        )}
        {activeError && (
          <span id={errId} role="alert" className="mt-1 text-[11px] font-medium text-rose-700">
            {activeError}
          </span>
        )}
      </div>
    );
  }

  return inputEl;
};
