import { create } from 'zustand';
import * as Updates from 'expo-updates';
import { AppState } from 'react-native';
import { quiesceDb } from '../db/expo';

interface S { checking: boolean; downloading: boolean; pending: boolean; error: string; lastChecked: number; check: (force?: boolean, applyNow?: boolean) => Promise<void>; apply: () => Promise<void>; }
/** Over-the-air JS updates (same behaviour as MandiMart): check on launch/foreground, download silently, apply on restart. */
export const useOta = create<S>((set, get) => ({
  checking: false, downloading: false, pending: false, error: '', lastChecked: 0,
  check: async (force = false, applyNow = false) => {
    const s = get();
    if (__DEV__ || !Updates.isEnabled || s.checking || s.downloading || s.pending) return;
    if (!force && Date.now() - s.lastChecked < 30 * 60000) return;
    set({ checking: true, error: '', lastChecked: Date.now() });
    try {
      const r = await Updates.checkForUpdateAsync();
      if (r.isAvailable) { set({ checking: false, downloading: true }); await Updates.fetchUpdateAsync(); set({ downloading: false, pending: true }); if (applyNow) await get().apply(); }
      else set({ checking: false });
    } catch (e: any) { set({ checking: false, downloading: false, error: e?.message ?? 'Update check failed' }); }
  },
  apply: async () => { try { await quiesceDb(); await Updates.reloadAsync(); }   // never restart while a database call is in flight (it fails with 'NativeStatement … has been rejected')
     catch (e: any) { set({ error: e?.message ?? 'Could not restart' }); } },
}));
/**
 * Zero-touch updates: on a cold start the new JavaScript bundle is downloaded and applied straight away (nothing to lose yet);
 * while the app is in use it downloads silently and is applied the next time the user comes back to the app.
 * The "Update ready" banner stays as a manual shortcut. Native changes (new APK) are handled by apk.ts.
 */
export function startAutoUpdate(): () => void {
  useOta.getState().check(true, true);
  const sub = AppState.addEventListener('change', (st) => {
    if (st !== 'active') return;
    const o = useOta.getState();
    if (o.pending) o.apply(); else o.check();
  });
  return () => sub.remove();
}
export const otaInfo = () => ({ enabled: !__DEV__ && Updates.isEnabled, updateId: Updates.updateId ?? '', channel: Updates.channel ?? '', runtime: Updates.runtimeVersion ?? '' });
