import { describe, expect, it } from 'vitest';
import { blankLine, nextLine, partyCommission } from './entryLine';

describe('new sale/purchase line', () => {
  const filled = { ...blankLine('5'), itemName: 'Tomato', qty: '10', rate: '20', total: '200', del: '15' };
  it('a new line copies nothing from a filled line', () => {
    const n = nextLine({ default_commission_pct: null });
    expect(n).toEqual(blankLine(''));
    for (const k of ['itemName', 'qty', 'rate', 'total', 'com', 'del'] as const) expect(n[k]).toBe('');
    expect(filled.com).toBe('5');   // the previous line is untouched
  });
  it('only the party default commission is applied', () => {
    expect(nextLine({ default_commission_pct: 3 }).com).toBe('3');
    expect(nextLine({ default_commission_pct: 3 })).toEqual(blankLine('3'));
  });
  it('no party selected yet -> fully blank', () => { expect(nextLine()).toEqual(blankLine('')); expect(partyCommission(null)).toBe(''); });
  it('returns a fresh object each time', () => expect(nextLine()).not.toBe(nextLine()));
});
