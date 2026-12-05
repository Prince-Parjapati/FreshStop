import { Alert, Linking, Platform } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FS from 'expo-file-system/legacy';
import { getInstalledWhatsAppPackages, isWhatsAppShareAvailable, shareFileToWhatsApp } from '../../modules/whatsapp-share';
import { normalizePhone, waLink } from './whatsapp';

/** Render HTML to a PDF in the cache folder under a stable name (an older file of the same name is replaced). */
export async function makePdf(html: string, name: string): Promise<string> {
  const { uri } = await Print.printToFileAsync({ html });
  const dest = FS.cacheDirectory + name.replace(/[^\w-]/g, '_') + '.pdf';
  try { await FS.deleteAsync(dest, { idempotent: true }); } catch { /* nothing to replace */ }
  await FS.moveAsync({ from: uri, to: dest });
  return dest;
}
export async function sharePdf(html: string, name = 'document') {
  const dest = await makePdf(html, name);
  await Sharing.shareAsync(dest, { mimeType: 'application/pdf', dialogTitle: name });
}
export async function shareText(fileName: string, content: string, mime = 'text/csv') {
  const p = FS.cacheDirectory + fileName; await FS.writeAsStringAsync(p, content); await Sharing.shareAsync(p, { mimeType: mime });
}
export const toCsv = (rows: Record<string, unknown>[]) => { if (!rows.length) return ''; const k = Object.keys(rows[0]!); return [k.join(','), ...rows.map((r) => k.map((c) => JSON.stringify(r[c] ?? '')).join(','))].join('\n'); };

export const printHtml = (html: string) => Print.printAsync({ html });

export type WhatsAppOutcome =
  | { ok: true; how: 'direct' | 'sheet' | 'chat' | 'picker' }
  | { ok: false; error: string };

/**
 * Open WhatsApp with `text` ready to send.
 *  - valid phone  -> that exact chat (works even if the number is not in the phone's contacts)  [how: 'chat']
 *  - no/bad phone -> WhatsApp's own chat picker                                                 [how: 'picker']
 * Never throws: a missing WhatsApp or a refused link comes back as { ok: false, error } for the screen to show.
 */
export async function sendWhatsAppText(phone: string | null | undefined, text: string): Promise<WhatsAppOutcome> {
  try {
    await Linking.openURL(waLink(phone, text));
    return { ok: true, how: normalizePhone(phone) ? 'chat' : 'picker' };
  } catch {
    return { ok: false, error: 'Could not open WhatsApp. Make sure WhatsApp is installed on this phone.' };
  }
}

/** Fire-and-forget for buttons (reminders, support links): opens the chat, or tells the user why it could not. */
export async function openWhatsApp(phone: string | null | undefined, text: string): Promise<void> {
  const r = await sendWhatsAppText(phone, text);
  if (!r.ok) Alert.alert('WhatsApp', r.error);
}

/**
 * Send a PDF through WhatsApp.
 *  1. Android with the native module and WhatsApp / WhatsApp Business installed: opens the customer's chat with the PDF attached.
 *  2. Anything else (older build, iOS, WhatsApp missing, native call failed): the system share sheet, where the user picks WhatsApp.
 * Never throws for WhatsApp problems; only a failure of the share sheet itself comes back as { ok: false }.
 */
export async function sendPdfToWhatsApp(pdfUri: string, phone: string | null | undefined, caption: string): Promise<WhatsAppOutcome> {
  const num = normalizePhone(phone);
  if (Platform.OS === 'android' && isWhatsAppShareAvailable && getInstalledWhatsAppPackages().length > 0) {
    try {
      await shareFileToWhatsApp({ uri: pdfUri, mimeType: 'application/pdf', phone: num, caption });
      return { ok: true, how: 'direct' };
    } catch (e) { console.warn('Direct WhatsApp share failed, using the share sheet', e); }
  }
  try {
    await Sharing.shareAsync(pdfUri, { mimeType: 'application/pdf', dialogTitle: 'Send via WhatsApp' });
    return { ok: true, how: 'sheet' };
  } catch (e: any) { return { ok: false, error: e?.message ?? 'Could not open the share sheet.' }; }
}
