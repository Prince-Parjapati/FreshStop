import { create } from 'zustand';
import * as Updates from 'expo-updates';

interface S { checking: boolean; downloading: boolean; pending: boolean; error: string; lastChecked: number; check: (force?: boolean) => Promise<void>; apply: () => Promise<void>; }
/** Over-the-air JS updates (same behaviour as MandiMart): check on launch/foreground, download silently, apply on restart. */
export const useOta = create<S>((set, get) => ({
  checking: false, downloading: false, pending: false, error: '', lastChecked: 0,
  check: async (force = false) => {
    const s = get();
    if (__DEV__ || !Updates.isEnabled || s.checking || s.downloading || s.pending) return;
    if (!force && Date.now() - s.lastChecked < 30 * 60000) return;
    set({ checking: true, error: '', lastChecked: Date.now() });
    try {
      const r = await Updates.checkForUpdateAsync();
      if (r.isAvailable) { set({ checking: false, downloading: true }); await Updates.fetchUpdateAsync(); set({ downloading: false, pending: true }); }
      else set({ checking: false });
    } catch (e: any) { set({ checking: false, downloading: false, error: e?.message ?? 'Update check failed' }); }
  },
  apply: async () => { try { await Updates.reloadAsync(); } catch (e: any) { set({ error: e?.message ?? 'Could not restart' }); } },
}));
export const otaInfo = () => ({ enabled: !__DEV__ && Updates.isEnabled, updateId: Updates.updateId ?? '', channel: Updates.channel ?? '', runtime: Updates.runtimeVersion ?? '' });
