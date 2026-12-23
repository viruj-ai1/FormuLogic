import { sanitizeNumericInput } from './NumericInput';

function expectEqual(actual: string, expected: string, label: string) {
  if (actual !== expected) {
    throw new Error(`${label}: expected "${expected}", got "${actual}"`);
  }
}

export function runNumericInputTests() {
  expectEqual(sanitizeNumericInput('99jk'), '99', 'typing 99jk');
  expectEqual(sanitizeNumericInput('1.2.3'), '1.23', 'multiple dots');
  expectEqual(sanitizeNumericInput('abc'), '', 'pasting abc');
  expectEqual(sanitizeNumericInput('.'), '.', 'leading dot while typing');
  expectEqual(sanitizeNumericInput('0.'), '0.', 'zero dot while typing');
  expectEqual(sanitizeNumericInput('-10.5'), '10.5', 'negative blocked by default');
  expectEqual(sanitizeNumericInput('-10.5', { allowNegative: true }), '-10.5', 'negative allowed');
  expectEqual(sanitizeNumericInput('-', { allowNegative: true }), '-', 'lone minus while typing');
  expectEqual(sanitizeNumericInput('12.5', { allowDecimal: false }), '125', 'integer rejects dot');
  expectEqual(sanitizeNumericInput('.', { allowDecimal: false }), '', 'integer rejects lone dot');
  expectEqual(sanitizeNumericInput('1.23456', { maxDecimals: 4 }), '1.2345', 'maxDecimals=4');
}
