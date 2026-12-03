import AsyncStorage from '@react-native-async-storage/async-storage';
const K = 'last_backup_at';
export const markBackup = () => AsyncStorage.setItem(K, String(Date.now())).catch(() => {});
export const lastBackupAt = async (): Promise<number | null> => { const v = Number(await AsyncStorage.getItem(K).catch(() => null)); return v > 0 ? v : null; };
