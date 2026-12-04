import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { create } from 'zustand';
import { supabase } from './supabase';
import { decryptBackup, encryptBackup, envelopeSalt, generateSalt, saltFromText, saltToText } from './backup';
import { KEEP_COPIES, backupName, mustPruneBeforeUpload, parseBackupTime, toDelete } from './cloudNames';
import { markBackup } from './backupMeta';
import type { Repo } from '../db/repo';

/**
 * Encrypted cloud copy of the customer's books (Supabase Storage, free plan). The phone compresses + encrypts with a passphrase only the
 * customer knows; the server stores ciphertext it cannot read. Newest 3 copies are kept. See supabase/migrations/0007_cloud_backup.sql.
 */
const BUCKET = 'backups';
const MAX_BYTES = 14 * 1024 * 1024;   // bucket limit is 15 MB
const k = { pass: (u: string) => `cloud_pass_${u}`, salt: (u: string) => `cloud_salt_${u}`, fp: (u: string) => `cloud_fp_${u}`, last: (u: string) => `cloud_last_${u}` };
export interface CloudCopy { name: string; at: number; size?: number }

interface S { busy: boolean; enabled: boolean; last: number | null; error: string; load: () => Promise<void> }
export const useCloud = create<S>((set) => ({
  busy: false, enabled: false, last: null, error: '',
  load: async () => {
    const uid = await uidNow(); if (!uid) return set({ enabled: false, last: null });
    set({ enabled: !!(await SecureStore.getItemAsync(k.pass(uid))), last: Number(await AsyncStorage.getItem(k.last(uid))) || null });
  },
}));

async function uidNow() { return (await supabase.auth.getSession()).data.session?.user.id ?? null; }
const need = async () => { const u = await uidNow(); if (!u) throw new Error('Please log in first.'); return u; };

export async function listCloud(): Promise<CloudCopy[]> {
  const uid = await need();
  const { data, error } = await supabase.storage.from(BUCKET).list(uid, { limit: 50, sortBy: { column: 'name', order: 'desc' } });
  if (error) throw new Error(error.message);
  return (data ?? []).flatMap((o: any) => { const at = parseBackupTime(o.name); return at === null ? [] : [{ name: `${uid}/${o.name}`, at, size: o.metadata?.size as number | undefined }]; }).sort((a, b) => b.at - a.at);
}
async function download(name: string): Promise<string> {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(name, 120);
  if (error || !data) throw new Error(error?.message ?? 'Could not reach the cloud copy');
  const res = await fetch(data.signedUrl); if (!res.ok) throw new Error(`Download failed (${res.status})`);
  return res.text();
}
async function removeNames(names: string[]) { if (names.length) { const { error } = await supabase.storage.from(BUCKET).remove(names); if (error) throw new Error(error.message); } }

let running = false;
/** Upload an encrypted copy if the books changed since the last one. Returns what happened. */
export async function backupToCloud(repo: Repo, opts: { force?: boolean } = {}): Promise<'uploaded' | 'unchanged' | 'off' | 'busy'> {
  const uid = await uidNow(); if (!uid) return 'off';
  const pass = await SecureStore.getItemAsync(k.pass(uid)); if (!pass) return 'off';
  if (running) return 'busy';
  running = true; useCloud.setState({ busy: true, error: '' });
  try {
    const fp = await repo.fingerprint();
    if (!opts.force && fp === (await AsyncStorage.getItem(k.fp(uid)))) return 'unchanged';
    const saltText = await SecureStore.getItemAsync(k.salt(uid));
    const salt = saltText ? saltFromText(saltText) : generateSalt(); if (!saltText) await SecureStore.setItemAsync(k.salt(uid), saltToText(salt));
    await new Promise((r) => setTimeout(r, 0));   // let the UI paint before the CPU-heavy part
    const text = encryptBackup(await repo.exportAll(), pass, { compress: true, salt });
    if (text.length > MAX_BYTES) throw new Error('Your data is too large for the free cloud backup. Use "Create backup & share" instead.');
    const copies = await listCloud();
    if (mustPruneBeforeUpload(copies.length)) await removeNames(toDelete(copies.map((c) => c.name), KEEP_COPIES - 1));   // make room first
    const at = Date.now(); const name = backupName(uid, at);
    const { error } = await supabase.storage.from(BUCKET).upload(name, text, { contentType: 'application/octet-stream', upsert: false });
    if (error) throw new Error(error.message);
    await removeNames(toDelete([...copies.map((c) => c.name), name], KEEP_COPIES)).catch(() => {});   // old copies are best-effort
    await AsyncStorage.multiSet([[k.fp(uid), fp], [k.last(uid), String(at)]]); await markBackup();
    useCloud.setState({ last: at, enabled: true });
    return 'uploaded';
  } catch (e: any) { useCloud.setState({ error: e?.message ?? 'Cloud backup failed' }); throw e; }
  finally { running = false; useCloud.setState({ busy: false }); }
}

/** Turn cloud backup on. If this account already has cloud copies, the passphrase must match them (so copies never end up under two different passphrases). */
export async function enableCloud(repo: Repo, passphrase: string) {
  if (passphrase.length < 8) throw new Error('Passphrase must be at least 8 characters (remember it — it cannot be recovered).');
  const uid = await need(); const copies = await listCloud(); let salt = generateSalt();
  if (copies.length) {
    const text = await download(copies[0]!.name);
    decryptBackup(text, passphrase);   // throws "Wrong password or corrupt file"
    salt = envelopeSalt(text) ?? salt;
  }
  await SecureStore.setItemAsync(k.pass(uid), passphrase); await SecureStore.setItemAsync(k.salt(uid), saltToText(salt));
  await useCloud.getState().load();
  try { await backupToCloud(repo, { force: true }); } catch (e) { await disableCloud(false); throw e; }
}
export async function restoreFromCloud(repo: Repo, name: string, passphrase: string) {
  const uid = await need(); const text = await download(name);
  const dump = decryptBackup(text, passphrase);
  await repo.importAll(dump);
  await SecureStore.setItemAsync(k.pass(uid), passphrase);
  const salt = envelopeSalt(text); if (salt) await SecureStore.setItemAsync(k.salt(uid), saltToText(salt));
  await AsyncStorage.multiSet([[k.fp(uid), await repo.fingerprint()], [k.last(uid), String(parseBackupTime(name) ?? Date.now())]]); await markBackup();
  await useCloud.getState().load();
}
export async function deleteAllCloud() { const uid = await uidNow(); if (!uid) return; await removeNames((await listCloud()).map((c) => c.name)); }
export async function disableCloud(deleteRemote: boolean) {
  const uid = await need(); if (deleteRemote) await deleteAllCloud();
  for (const key of [k.pass(uid), k.salt(uid)]) await SecureStore.deleteItemAsync(key).catch(() => {});
  await AsyncStorage.multiRemove([k.fp(uid), k.last(uid)]); await useCloud.getState().load();
}
export async function storedPassphrase() { const uid = await uidNow(); return uid ? SecureStore.getItemAsync(k.pass(uid)) : null; }
/** New phone: this account has a cloud copy, so the app should offer to restore it. */
export const cloudCopyExists = async () => { try { return (await listCloud()).length > 0; } catch { return false; } };

/** Automatic backups: shortly after launch, when the app is opened or sent to the background, and every 30 minutes — only uploads when the books changed. */
export function startCloudAutoBackup(getRepo: () => Promise<Repo>): () => void {
  let last = 0, stopped = false;
  const tick = async (gap: number) => {
    if (stopped || running || Date.now() - last < gap) return; last = Date.now();
    try { await backupToCloud(await getRepo()); } catch { /* recorded in useCloud.error; retried on the next tick */ }
  };
  useCloud.getState().load();
  const first = setTimeout(() => tick(0), 20_000);
  const sub = AppState.addEventListener('change', (s) => { if (s === 'active') tick(15 * 60_000); else if (s === 'background') tick(2 * 60_000); });
  const timer = setInterval(() => tick(25 * 60_000), 30 * 60_000);
  return () => { stopped = true; clearTimeout(first); clearInterval(timer); sub.remove(); };
}
