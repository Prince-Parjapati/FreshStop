import { amountInWords, formatINR } from '@mandimart/shared';
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
export type Lang = 'en' | 'hi';
export interface SlipData { shop: { name: string; nameHi?: string; address?: string; phone?: string; gstin?: string }; txn: any; items: any[]; party: string; partyHi?: string | null; prevBalance: number | null; lang?: Lang; }
const L = {
  en: { SALE: 'SALE RECEIPT / PARCHI', PURCHASE: 'PURCHASE / PATTI', RECEIPT: 'DEPOSIT SLIP', PAYMENT: 'PAYMENT VOUCHER', no: 'Bill No.', date: 'Date', party: 'Party', sno: 'S.No.', item: 'Item / Maal', qty: 'Qty', rate: 'Rate (₹)', amt: 'Amount (₹)', gross: 'Gross', com: 'Commission', del: 'Delivery', cur: 'Current Bill', net: 'Net payable', prev: 'Previous Balance', total: 'Total Balance', remain: 'Remaining Balance', dr: 'DR', cr: 'CR', thanks: 'Thank you! Visit Again 🙏', sign: 'Signature', amount: 'Amount', mode: 'Mode', narr: 'Narration' },
  hi: { SALE: 'बिक्री रसीद / परची', PURCHASE: 'खरीद / पट्टी', RECEIPT: 'जमा रसीद', PAYMENT: 'भुगतान वाउचर', no: 'बिल नं.', date: 'दिनांक', party: 'पार्टी', sno: 'क्र.सं.', item: 'माल / वस्तु', qty: 'मात्रा', rate: 'भाव (₹)', amt: 'रकम (₹)', gross: 'कुल माल', com: 'कमीशन/आढ़त', del: 'मज़दूरी/भाड़ा', cur: 'इस बिल की रकम', net: 'देय रकम', prev: 'पिछला बकाया', total: 'कुल बकाया', remain: 'शेष बकाया', dr: 'जमा लेना', cr: 'जमा देना', thanks: 'धन्यवाद! पुनः पधारें 🙏', sign: 'हस्ताक्षर', amount: 'रकम', mode: 'तरीका', narr: 'विवरण' },
};
const bal = (p: number, l: Lang) => (p === 0 ? '₹0' : `${formatINR(Math.abs(p))} ${p > 0 ? L[l].dr : L[l].cr}`);
const closingOf = (t: any, prev: number) => (t.type === 'RECEIPT' ? prev - t.total_paise : t.type === 'PAYMENT' ? prev + t.total_paise : prev + (t.type === 'PURCHASE' ? -1 : 1) * t.total_paise);
const totals = (items: any[]) => ({ com: items.reduce((s, i) => s + i.commission_paise, 0), del: items.reduce((s, i) => s + i.delivery_paise, 0), gross: items.reduce((s, i) => s + i.gross_paise, 0) });

/** Shared print styles: deep-forest header band, slate neutrals, hairline rules, tabular figures (matches the app theme). */
const CSS = `@page{margin:0}*{box-sizing:border-box}body{margin:0;font-family:-apple-system,'Segoe UI',Roboto,'Noto Sans','Noto Sans Devanagari',sans-serif;font-size:13px;line-height:1.45;color:#0B0B0C;font-variant-numeric:tabular-nums}
.page{padding:0 0 24px}.hd{background:#0E0E10;color:#fff;padding:22px 26px 18px}.hd h1{margin:0;font-size:22px;letter-spacing:-.2px;font-weight:700}.hd .sub{margin-top:4px;font-size:12px;color:#FF7A82}
.chip{display:inline-block;margin-top:12px;padding:4px 10px;border-radius:6px;background:#ffffff1f;color:#fff;font-size:11px;font-weight:700;letter-spacing:.8px}
.wrap{padding:0 26px}.meta{display:flex;gap:0;margin:18px 0 6px;border:1px solid #E6E6EA;border-radius:10px;overflow:hidden}.meta>div{flex:1;padding:10px 12px;border-right:1px solid #E6E6EA}.meta>div:last-child{border-right:0}
.lb{font-size:10px;font-weight:700;letter-spacing:.7px;text-transform:uppercase;color:#5B5B63}.v{margin-top:2px;font-size:14px;font-weight:600}
table{width:100%;border-collapse:collapse;margin-top:14px}th{padding:8px 6px;font-size:10px;font-weight:700;letter-spacing:.7px;text-transform:uppercase;color:#5B5B63;text-align:left;border-bottom:1.5px solid #0B0B0C}td{padding:9px 6px;border-bottom:1px solid #E6E6EA;text-align:left;vertical-align:top}.r{text-align:right}.mut{color:#5B5B63}
.tot{width:62%;margin-left:auto;margin-top:6px}.tot td{padding:6px 6px;border-bottom:1px solid #E6E6EA}.tot td:first-child{color:#5B5B63}
.bill{margin:12px 0 0 auto;width:62%;padding:12px 14px;border-radius:10px;background:#FDECEC;display:flex;justify-content:space-between;align-items:baseline}.bill .a{font-size:20px;font-weight:700;color:#D71920}
.bal{display:flex;gap:10px;margin-top:16px}.bal>div{flex:1;border:1px solid #E6E6EA;border-radius:10px;padding:10px 12px}.bal .big{margin-top:2px;font-size:16px;font-weight:700}.dr{color:#D71920}.cr{color:#9E1520}
.amtbox{margin-top:16px;padding:16px;border-radius:10px;background:#FDECEC}.amtbox .a{font-size:26px;font-weight:700;color:#D71920;margin-top:2px}
.words{margin-top:14px;font-size:12px;color:#5B5B63;font-style:italic}.nar{margin-top:10px;font-size:12px}
.ft{display:flex;justify-content:space-between;align-items:flex-end;margin-top:34px;font-size:12px;color:#5B5B63}.sig{border-top:1px solid #0B0B0C;padding-top:4px;min-width:130px;text-align:center}`;
const balHtml = (p: number, l: Lang) => `<span class="${p > 0 ? 'dr' : p < 0 ? 'cr' : ''}">${bal(p, l)}</span>`;

export function slipHtml(d: SlipData): string {
  const lang = d.lang ?? 'en', l = L[lang], t = d.txn, isBill = t.type === 'SALE' || t.type === 'PURCHASE';
  const add = t.type === 'SALE' || (t.type === 'PURCHASE' && Math.abs(t.total_paise - totals(d.items).gross) === totals(d.items).com + totals(d.items).del && t.total_paise >= totals(d.items).gross);
  // a deducted (negative) commission flips the sign shown, so it never prints "+-₹100"
  const sg = (v: number) => ((add ? v : -v) < 0 ? '-' : '+') + formatINR(Math.abs(v));
  const rows = d.items.map((i, n) => `<tr><td class="mut">${n + 1}</td><td>${esc(lang === 'hi' && i.item_name_hi ? i.item_name_hi : i.item_name)}</td><td>${i.qty} ${esc(i.unit)}</td><td class="r">${formatINR(i.rate_paise)}</td><td class="r"><b>${formatINR(i.gross_paise)}</b></td></tr>`).join('');
  const { com, del, gross } = totals(d.items);
  const prev = d.prevBalance ?? 0, closing = closingOf(t, prev);
  const name = lang === 'hi' && d.shop.nameHi ? d.shop.nameHi : d.shop.name;
  const sub = [d.shop.address ? esc(d.shop.address) : '', d.shop.phone ? '📞 ' + esc(d.shop.phone) : '', d.shop.gstin ? 'GSTIN ' + esc(d.shop.gstin) : ''].filter(Boolean).join(' · ');
  return `<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${CSS}</style></head><body><div class="page">
<div class="hd"><h1>${esc(name || 'Mandi Khata')}</h1>${sub ? `<div class="sub">${sub}</div>` : ''}<span class="chip">${l[t.type as 'SALE'] ?? t.type}</span></div>
<div class="wrap">
<div class="meta"><div><div class="lb">${l.no}</div><div class="v">${esc(t.voucher_no)}</div></div><div><div class="lb">${l.date}</div><div class="v">${esc(t.date)}</div></div><div style="flex:1.4"><div class="lb">${l.party}</div><div class="v">${esc(d.party)}${d.partyHi ? ` <span class="mut" style="font-weight:400">(${esc(d.partyHi)})</span>` : ''}</div></div></div>
${isBill ? `<table><tr><th>${l.sno}</th><th>${l.item}</th><th>${l.qty}</th><th class="r">${l.rate}</th><th class="r">${l.amt}</th></tr>${rows}</table>
<table class="tot"><tr><td>${l.gross}</td><td class="r">${formatINR(gross)}</td></tr>${com ? `<tr><td>${l.com}</td><td class="r">${sg(com)}</td></tr>` : ''}${del ? `<tr><td>${l.del}</td><td class="r">${sg(del)}</td></tr>` : ''}</table>
<div class="bill"><span class="lb" style="color:#0E0E10">${t.type === 'PURCHASE' ? l.net : l.cur}</span><span class="a">${formatINR(t.total_paise)}</span></div>`
  : `<div class="amtbox"><div class="lb">${l.amount}</div><div class="a">${formatINR(t.total_paise)}</div><div class="mut" style="margin-top:4px">${esc(t.mode)}${t.bank_name ? ' · ' + esc(t.bank_name) : ''}${t.cheque_no ? ' · #' + esc(t.cheque_no) : ''}${t.ref_no ? ' · ' + esc(t.ref_no) : ''}</div></div>`}
${t.narration ? `<div class="nar"><span class="lb">${l.narr}</span> ${esc(t.narration)}</div>` : ''}
<div class="bal"><div><div class="lb">${l.prev}</div><div class="big">${balHtml(prev, lang)}</div></div><div><div class="lb">${t.type === 'RECEIPT' || t.type === 'PAYMENT' ? l.remain : l.total}</div><div class="big">${balHtml(closing, lang)}</div></div></div>
<div class="words">${esc(amountInWords(t.total_paise))}</div>
<div class="ft"><span>${l.thanks}</span><span class="sig">${l.sign}</span></div>
</div></div></body></html>`;
}
/** WhatsApp-formatted slip text (same layout as the original MandiMart message). */
export function whatsappMessage(d: SlipData): string {
  const lang = d.lang ?? 'en', l = L[lang], t = d.txn, isBill = t.type === 'SALE' || t.type === 'PURCHASE';
  const { com, del, gross } = totals(d.items); const prev = d.prevBalance ?? 0, closing = closingOf(t, prev); const line = '━━━━━━━━━━━━━━━━━━━━━';
  let m = `🏪 *${(d.shop.name || 'Mandi Khata').toUpperCase()}*\n`; if (d.shop.phone) m += `📞 ${d.shop.phone}\n`;
  m += `${line}\n📄 *${l[t.type as 'SALE'] ?? t.type}*\n🔢 *${l.no}:* ${t.voucher_no}\n📅 *${l.date}:* ${t.date}\n👤 *${l.party}:* ${d.party}${d.partyHi ? ` (${d.partyHi})` : ''}\n${line}\n`;
  if (isBill) {
    d.items.forEach((i, n) => { m += `${n + 1}. *${i.item_name}*\n   • ${i.qty} ${i.unit} @ ₹${(i.rate_paise / 100).toFixed(2)} = ₹${(i.gross_paise / 100).toFixed(2)}\n`; if (i.commission_paise || i.delivery_paise) m += `   • ${[i.commission_paise ? `${l.com}: ${i.commission_paise < 0 ? '-' : ''}₹${(Math.abs(i.commission_paise) / 100).toFixed(2)}` : '', i.delivery_paise ? `${l.del}: ₹${(i.delivery_paise / 100).toFixed(2)}` : ''].filter(Boolean).join(' | ')}\n`; });
    m += `${line}\n• ${l.gross}: ${formatINR(gross)}\n`; if (com) m += `• ${l.com}: ${formatINR(com)}\n`; if (del) m += `• ${l.del}: ${formatINR(del)}\n`;
    m += `🧾 *${t.type === 'PURCHASE' ? l.net : l.cur}: ${formatINR(t.total_paise)}*\n`;
  } else m += `💰 *${l.amount}: ${formatINR(t.total_paise)}* (${t.mode})\n`;
  m += `⏮️ *${l.prev}:* ${bal(prev, lang)}\n${line}\n🔴 *${l.total}:* *${bal(closing, lang)}*\n${line}\n🙏 ${l.thanks}`;
  return m;
}
/** Same slip without the item lines: used when the full message is too long to fit in a WhatsApp link. */
export function whatsappShortMessage(d: SlipData): string {
  const lang = d.lang ?? 'en', l = L[lang], t = d.txn, isBill = t.type === 'SALE' || t.type === 'PURCHASE';
  const prev = d.prevBalance ?? 0, closing = closingOf(t, prev); const line = '━━━━━━━━━━━━━━━━━━━━━';
  return `🏪 *${(d.shop.name || 'Mandi Khata').toUpperCase()}*\n${line}\n📄 *${l[t.type as 'SALE'] ?? t.type}* · ${t.voucher_no} · ${t.date}\n👤 ${d.party}\n`
    + `🧾 *${isBill ? (t.type === 'PURCHASE' ? l.net : l.cur) : l.amount}: ${formatINR(t.total_paise)}*\n⏮️ ${l.prev}: ${bal(prev, lang)}\n🔴 *${l.total}:* *${bal(closing, lang)}*\n${line}\n🙏 ${l.thanks}`;
}
export function statementHtml(shop: string, party: string, from: string, to: string, ledger: { opening: number; rows: any[]; closing: number }): string {
  const side = (v: number) => (v >= 0 ? 'Dr' : 'Cr');
  const cls = (v: number) => (v > 0 ? 'dr' : v < 0 ? 'cr' : '');
  const r = ledger.rows.map((x) => `<tr><td>${esc(x.date)}</td><td>${esc(x.voucher_no)}</td><td class="r">${x.dr ? formatINR(x.dr) : ''}</td><td class="r">${x.cr ? formatINR(x.cr) : ''}</td><td class="r"><b class="${cls(x.balance)}">${formatINR(Math.abs(x.balance))} ${side(x.balance)}</b></td></tr>`).join('');
  return `<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${CSS}</style></head><body><div class="page">
<div class="hd"><h1>${esc(shop)}</h1><div class="sub">Account statement</div><span class="chip">STATEMENT</span></div>
<div class="wrap"><div class="meta"><div style="flex:1.4"><div class="lb">Party</div><div class="v">${esc(party)}</div></div><div><div class="lb">Period</div><div class="v">${esc(from)} – ${esc(to)}</div></div></div>
<div class="bal"><div><div class="lb">Opening</div><div class="big"><span class="${cls(ledger.opening)}">${formatINR(Math.abs(ledger.opening))} ${side(ledger.opening)}</span></div></div><div><div class="lb">Closing</div><div class="big"><span class="${cls(ledger.closing)}">${formatINR(Math.abs(ledger.closing))} ${side(ledger.closing)}</span></div></div></div>
<table><tr><th>Date</th><th>Vch</th><th class="r">Debit</th><th class="r">Credit</th><th class="r">Balance</th></tr>${r}</table>
</div></div></body></html>`;
}
export const reminderText = (name: string, balance: number, shop: string, hi = true) =>
  hi ? `नमस्ते ${name} जी, ${shop} की ओर से: आपका बकाया ${formatINR(balance, { decimals: false })} है। कृपया जल्द भुगतान करें। धन्यवाद 🙏`
     : `Hello ${name}, your outstanding balance with ${shop} is ${formatINR(balance, { decimals: false })}. Please pay soon. Thank you.`;
export { waLink } from './whatsapp';
