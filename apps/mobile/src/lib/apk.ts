import { create } from 'zustand';
import * as Application from 'expo-application';
import { supabase } from './supabase';

export interface ApkUpdate { name: string; url: string; mandatory: boolean }
interface S { update: ApkUpdate | null; dismissed: boolean; check: () => Promise<void>; dismiss: () => void }
/**
 * New-APK notice. JavaScript fixes reach users over the air (ota.ts) without any install; a NEW APK is only needed when native
 * code changes. The row in `app_versions` (written by the release workflow) tells installed apps about it.
 * mandatory (or this build is older than min_supported_code) -> blocking screen; otherwise a dismissible banner.
 */
export const useApk = create<S>((set) => ({
  update: null, dismissed: false,
  dismiss: () => set({ dismissed: true }),
  check: async () => {
    try {
      const cur = Number(Application.nativeBuildVersion ?? 0);
      if (!cur) return;
      const { data } = await supabase.from('app_versions').select('version_name,version_code,apk_url,mandatory,min_supported_code').order('version_code', { ascending: false }).limit(1).maybeSingle();
      if (!data || !data.apk_url || data.version_code <= cur) { set({ update: null }); return; }
      set({ update: { name: data.version_name, url: data.apk_url, mandatory: !!data.mandatory || (data.min_supported_code ?? 0) > cur } });
    } catch { /* offline: try again next launch */ }
  },
}));
