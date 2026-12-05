import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';
// "Last backup" is per account: another login on this phone must not see (or reset) this account's backup reminder.
const key = async () => { const uid = (await supabase.auth.getSession()).data.session?.user.id; return uid ? `last_backup_at_${uid}` : null; };
export const markBackup = async () => { const k = await key(); if (k) await AsyncStorage.setItem(k, String(Date.now())).catch(() => {}); };
export const lastBackupAt = async (): Promise<number | null> => { const k = await key(); if (!k) return null; const v = Number(await AsyncStorage.getItem(k).catch(() => null)); return v > 0 ? v : null; };
