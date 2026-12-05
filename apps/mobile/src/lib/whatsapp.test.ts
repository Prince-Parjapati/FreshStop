import { describe, it, expect } from 'vitest';
import { fitText, MAX_ENCODED_TEXT, normalizePhone, waLink } from './whatsapp';
import { reminderText } from './slip';
describe('whatsapp phone + link', () => {
  it.each([
    ['9876543210', '919876543210'], ['98765 43210', '919876543210'], ['+91 98765-43210', '919876543210'], ['(+91)9876543210', '919876543210'],
    ['09876543210', '919876543210'], ['919876543210', '919876543210'], ['00919876543210', '919876543210'], ['+1 415 555 0132', '14155550132'],
  ])('normalizes %s', (raw, want) => expect(normalizePhone(raw)).toBe(want));
  it.each([[''], [null], [undefined], ['12345'], ['abc'], ['1234567890123456']])('rejects %s', (raw) => expect(normalizePhone(raw as any)).toBeNull());
  it('builds a chat link only from a valid number (previously a "+91 98765-43210" party produced a broken link)', () => {
    expect(waLink('+91 98765-43210', 'hi there')).toBe('https://wa.me/919876543210?text=hi%20there');
    expect(waLink('12', 'x')).toBe('https://wa.me/?text=x');     // no chat target: WhatsApp's own picker
    expect(waLink(null, 'x')).toBe('https://wa.me/?text=x');
  });
  it('encodes Hindi and emoji reminders', () => { const u = waLink('9876543210', reminderText('राम', 100000, 'दुकान', true)); expect(u).toContain('https://wa.me/919876543210?text='); expect(decodeURIComponent(u.split('text=')[1]!)).toContain('राम'); });
  it('falls back to the short text when the full one is too long for a link', () => {
    expect(fitText('full', 'short')).toBe('full');
    const long = 'आलू '.repeat(600); expect(encodeURIComponent(long).length).toBeGreaterThan(MAX_ENCODED_TEXT); expect(fitText(long, 'short')).toBe('short');
  });
});
