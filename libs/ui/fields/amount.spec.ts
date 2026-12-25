import { describe, expect, it } from 'vitest';
import { formatAmount, parseAmount } from './amount';

describe('formatAmount', () => {
  it('groups rupees the Indian way with two decimals', () => {
    expect(formatAmount(1234567.5)).toBe('12,34,567.50');
    expect(formatAmount(999)).toBe('999.00');
    expect(formatAmount(0)).toBe('0.00');
  });
  it('shows nothing for no value', () => {
    expect(formatAmount(null)).toBe('');
  });
});

describe('parseAmount', () => {
  it('reads grouped or plain text', () => {
    expect(parseAmount('12,34,567.50')).toBe(1234567.5);
    expect(parseAmount(' 250 ')).toBe(250);
    expect(parseAmount('')).toBeNull();
  });
  it('refuses more than two decimals, letters and negative amounts', () => {
    expect(parseAmount('1.005')).toBeNaN();
    expect(parseAmount('12a')).toBeNaN();
    expect(parseAmount('-5')).toBeNaN();
  });
  it('refuses amounts too large to hold exactly, so no digit is silently changed', () => {
    expect(parseAmount('9'.repeat(400))).toBeNaN();
    expect(parseAmount('1' + '0'.repeat(13))).toBeNaN();
    expect(parseAmount('99,99,99,99,99,999.99')).toBe(9999999999999.99);
  });
});
