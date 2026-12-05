// Pure WhatsApp helpers (no native imports) so they are unit-tested in plain Node. The sending itself lives in share.ts.

/**
 * A phone number as WhatsApp wants it: country code + number, digits only. Accepts what shopkeepers actually type or what contacts give:
 * "98765 43210", "+91 98765-43210", "09876543210", "919876543210", "(+91)9876543210". Returns null when it cannot be a mobile number.
 * Bare 10-digit numbers are Indian (the app is India-only); anything already carrying a country code is kept as is.
 */
export function normalizePhone(raw: string | null | undefined, defaultCountry = '91'): string | null {
  let d = String(raw ?? '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);                       // international dialling prefix
  else if (d.startsWith('0') && d.length === 11) d = d.slice(1); // trunk zero before a 10-digit number
  if (d.length === 10) d = defaultCountry + d;
  return d.length >= 11 && d.length <= 15 ? d : null;           // E.164 allows at most 15 digits
}

/** WhatsApp (via wa.me) rejects very long prefilled texts. Above this many encoded characters we send the short version of a slip. */
export const MAX_ENCODED_TEXT = 3000;

/** Link that opens WhatsApp. With a valid phone it opens that exact chat (even if the number is not a saved contact); without, WhatsApp's chat picker. */
export function waLink(phone: string | null | undefined, text: string): string {
  const num = normalizePhone(phone);
  return `https://wa.me/${num ?? ''}?text=${encodeURIComponent(text)}`;
}

/** Pick the full text, or the short one when the full one would not fit in a link. */
export const fitText = (full: string, short: string): string => (encodeURIComponent(full).length <= MAX_ENCODED_TEXT ? full : short);
