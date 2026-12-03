/** Indian financial year (Apr–Mar). fyStartMonth is 1-12, default 4. */
export function financialYear(date: Date, fyStartMonth = 4): { start: Date; end: Date; label: string; short: string } {
  const m = date.getMonth() + 1;
  const startYear = m >= fyStartMonth ? date.getFullYear() : date.getFullYear() - 1;
  const start = new Date(startYear, fyStartMonth - 1, 1);
  const end = new Date(startYear + 1, fyStartMonth - 1, 0);
  const a = String(startYear), b = String(startYear + 1);
  return { start, end, label: `${a}-${b}`, short: a.slice(2) + b.slice(2) };
}
export const VOUCHER_PREFIX: Record<string, string> = { SALE: 'SL', PURCHASE: 'PU', RECEIPT: 'RC', PAYMENT: 'PY', JOURNAL: 'JV', CONTRA: 'CT', EXPENSE: 'EX' };
/** Same format as the original MandiMart: SL-2025-00001 (FY start year, 5-digit sequence). */
export function voucherNo(type: string, fyStartYear: number, seq: number, prefix?: string): string {
  return `${prefix ?? VOUCHER_PREFIX[type] ?? 'VC'}-${fyStartYear}-${String(seq).padStart(5, '0')}`;
}

/**
 * Calendar date as YYYY-MM-DD in the device's LOCAL timezone.
 * Never use `toISOString().slice(0, 10)` for this: it is UTC, so for India (UTC+5:30) every entry made between
 * midnight and 05:30 — the busiest hours of a mandi — would be filed under yesterday.
 */
export function localISO(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
/** Local date `n` days before `from` (default today), as YYYY-MM-DD. */
export function daysAgoISO(n: number, from: Date = new Date()): string {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() - n);
  return localISO(d);
}
/** Previous calendar day of a YYYY-MM-DD string (timezone independent). */
export function prevDayISO(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return localISO(new Date(y!, m! - 1, d! - 1));
}
