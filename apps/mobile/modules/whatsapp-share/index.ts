import { requireOptionalNativeModule } from 'expo';

export type ShareFileOptions = {
  /** file:// URI (or absolute path) inside the app's cache or files directory. */
  uri: string;
  mimeType: string;
  /** Recipient phone with country code; digits only are used. Omit to let the user pick a chat. */
  phone?: string | null;
  caption?: string | null;
};

type WhatsAppShareNativeModule = {
  getInstalledPackages(): string[];
  shareFile(options: ShareFileOptions): Promise<string>;
  measureHtmlHeight(html: string, cssWidth: number): Promise<number>;
};

/** Null on iOS/web, or on an Android binary built before this module was added. */
const native = requireOptionalNativeModule<WhatsAppShareNativeModule>('WhatsAppShare');

export const isWhatsAppShareAvailable = native != null;

export function getInstalledWhatsAppPackages(): string[] {
  return native?.getInstalledPackages() ?? [];
}

export async function shareFileToWhatsApp(options: ShareFileOptions): Promise<string> {
  if (!native) throw new Error('WhatsAppShare native module is unavailable');
  return native.shareFile(options);
}

export async function measureHtmlHeight(html: string, cssWidth: number): Promise<number | null> {
  if (!native) return null;
  try {
    return await native.measureHtmlHeight(html, cssWidth);
  } catch (e) {
    console.warn('measureHtmlHeight failed', e);
    return null;
  }
}
