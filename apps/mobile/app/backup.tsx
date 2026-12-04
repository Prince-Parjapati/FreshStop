import { useEffect, useState } from 'react';
import { KScroll as ScrollView } from '../src/ui/kit';
import { Alert, View } from 'react-native';
import { Stack } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import * as FS from 'expo-file-system/legacy';
import { useRepo } from '../src/lib/useRepo';
import { decryptBackup, encryptBackup } from '../src/lib/backup';
import { shareText } from '../src/lib/share';
import { localISO } from '@mandimart/shared';
import { lastBackupAt, markBackup } from '../src/lib/backupMeta';
import { Banner, Button, Card, PasswordField, Screen, T } from '../src/ui/kit';
import { useT } from '../src/i18n';
import { backupToCloud, deleteAllCloud, disableCloud, enableCloud, listCloud, restoreFromCloud, storedPassphrase, useCloud, type CloudCopy } from '../src/lib/cloud';


const ago = (at: number) => new Date(at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const kb = (n?: number) => (n ? ` · ${Math.max(1, Math.round(n / 1024))} KB` : '');
const confirm = (title: string, body: string, ok: string) => new Promise<boolean>((res) => Alert.alert(title, body, [{ text: 'Cancel', onPress: () => res(false) }, { text: ok, style: 'destructive', onPress: () => res(true) }]));

/** Automatic encrypted cloud copy (Supabase Storage). New phone: log in, enter the passphrase, restore. */
function CloudBackup() {
  const repo = useRepo(); const { enabled, last, error, busy: auto, load } = useCloud();
  const [copies, setCopies] = useState<CloudCopy[] | null>(null); const [pw, setPw] = useState(''); const [pw2, setPw2] = useState('');
  const [msg, setMsg] = useState<{ t: string; e?: boolean } | null>(null); const [busy, setBusy] = useState(false);
  const refresh = async () => { await load(); setCopies(await listCloud().catch(() => null)); };
  useEffect(() => { refresh(); }, []);
  const run = async (fn: () => Promise<string>) => { setBusy(true); setMsg(null); try { setMsg({ t: await fn() }); } catch (e: any) { setMsg({ t: e.message, e: true }); } finally { setBusy(false); await refresh(); } };

  const turnOn = () => run(async () => {
    if (pw !== pw2) throw new Error('The two passphrases do not match.');
    await enableCloud(repo!, pw); setPw(''); setPw2(''); return 'Cloud backup is on. Your books are saved online (encrypted) and update automatically.';
  });
  const restore = (c: CloudCopy) => run(async () => {
    const pass = enabled ? (await storedPassphrase()) ?? pw : pw; if (!pass) throw new Error('Enter your cloud passphrase.');
    if (!(await confirm('Restore this copy?', `Copy of ${ago(c.at)}. This REPLACES all data on this phone.`, 'Restore'))) return 'Cancelled';
    await restoreFromCloud(repo!, c.name, pass); setPw(''); return 'Restored. Your books are back on this phone.';
  });
  const backupNow = () => run(async () => ((await backupToCloud(repo!, { force: true })) === 'uploaded' ? 'Saved to the cloud.' : 'Nothing to do.'));
  const turnOff = () => run(async () => {
    if (!(await confirm('Turn off and delete?', 'The cloud copy will be deleted. Your data on this phone stays.', 'Delete cloud copy'))) return 'Cancelled';
    await disableCloud(true); return 'Cloud backup is off and the cloud copy was deleted.';
  });
  const wipeForNew = () => run(async () => {
    if (!(await confirm('Delete the old cloud copy?', 'You will not be able to restore it any more (for example if you forgot the passphrase). Then you can start a new cloud backup from this phone.', 'Delete'))) return 'Cancelled';
    await deleteAllCloud(); return 'Old cloud copy deleted. You can turn on cloud backup now.';
  });

  const found = !!copies?.length;
  return (
    <Card style={{ gap: 10 }}>
      <T bold>Cloud backup (automatic)</T>
      {enabled ? <>
        <T muted>On. Your books are saved online, encrypted with your passphrase, whenever they change — so you can get them back on any phone.</T>
        <T size="xs" muted>{last ? `Last cloud backup: ${ago(last)}` : 'Waiting for the first backup…'}{auto ? ' · saving…' : ''}</T>
        {!!error && <Banner tone="error" text={`Last attempt failed: ${error}`} />}
        <Button label="Back up to cloud now" onPress={backupNow} loading={busy} disabled={!repo || auto} />
      </> : found ? <>
        <Banner text={`Your data is in the cloud (latest copy ${ago(copies![0]!.at)}). Enter your cloud passphrase to put it on this phone.`} />
      </> : <>
        <T muted>Keep an encrypted copy online so your books survive a lost or changed phone. Only you can read it: it is locked with a passphrase that we never see.</T>
        <T size="xs" muted>Choose a passphrase you will remember. If you forget it, even we cannot recover the cloud copy.</T>
      </>}
      {!enabled && <>
        <PasswordField label="Cloud passphrase" value={pw} onChangeText={setPw} />
        {!found && <PasswordField label="Repeat passphrase" value={pw2} onChangeText={setPw2} />}
        {!found && <Button label="Turn on cloud backup" onPress={turnOn} loading={busy} disabled={!repo || pw.length < 8} />}
      </>}
      {copies === null && <T size="xs" muted>Could not reach the cloud. Check your internet connection.</T>}
      {found && <View style={{ gap: 8 }}>
        <T size="sm" muted>{enabled ? 'Restore an earlier copy' : 'Restore to this phone'}</T>
        {copies!.map((c, i) => <Button key={c.name} kind={i === 0 ? 'primary' : 'ghost'} label={`${i === 0 ? 'Restore latest' : 'Restore'} · ${ago(c.at)}${kb(c.size)}`} onPress={() => restore(c)} disabled={!repo || busy || (!enabled && pw.length < 8)} />)}
      </View>}
      {msg && <Banner tone={msg.e ? 'error' : 'warn'} text={msg.t} />}
      {enabled && <Button kind="danger" label="Turn off & delete cloud copy" onPress={turnOff} disabled={busy} />}
      {!enabled && found && <Button kind="ghost" label="I forgot my passphrase — delete the cloud copy" onPress={wipeForNew} disabled={busy} />}
    </Card>
  );
}

export default function Backup() {
  const repo = useRepo(); const t = useT(); const [pw, setPw] = useState(''); const [msg, setMsg] = useState<{ t: string; e?: boolean } | null>(null); const [busy, setBusy] = useState(false); const [last, setLast] = useState<number | null>(null);
  useEffect(() => { lastBackupAt().then(setLast); }, [msg]);
  const run = async (fn: () => Promise<string>) => { setBusy(true); try { setMsg({ t: await fn() }); } catch (e: any) { setMsg({ t: e.message, e: true }); } finally { setBusy(false); } };
  const exportIt = () => run(async () => {
    if (pw.length < 6) throw new Error('Password must be at least 6 characters (remember it — it cannot be recovered)');
    const f = `mandikhata-${localISO()}.mkbackup`;
    await shareText(f, encryptBackup(await repo!.exportAll(), pw), 'application/octet-stream'); await markBackup(); return 'Backup created. Save it to Google Drive / WhatsApp.';
  });
  const importIt = () => run(async () => {
    const r = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true }); if (r.canceled) return 'Cancelled';
    const dump = decryptBackup(await FS.readAsStringAsync(r.assets[0]!.uri), pw);
    const ok = await new Promise<boolean>((res) => Alert.alert('Restore?', 'This REPLACES all current data on this phone.', [{ text: 'Cancel', onPress: () => res(false) }, { text: 'Restore', style: 'destructive', onPress: () => res(true) }]));
    if (!ok) return 'Cancelled';
    await repo!.exportAll().then((cur) => shareText('before-restore.mkbackup', encryptBackup(cur, pw), 'application/octet-stream')).catch(() => {});
    await repo!.importAll(dump); return 'Restored successfully.';
  });
  return (
    <Screen style={{ paddingTop: 40 }}><Stack.Screen options={{ headerShown: true, title: t('backup') }} />
      <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 40 }}>
        <CloudBackup />
        <Card style={{ gap: 8 }}><T bold>Backup file (manual)</T><T muted>Backups are encrypted (AES-256) with your password. Keep them on Google Drive or send to yourself on WhatsApp. Your data lives only on this phone — back up regularly.</T>
          <PasswordField label="Backup password" value={pw} onChangeText={setPw} />
          <T size="xs" muted>{last ? `Last backup: ${new Date(last).toLocaleString('en-IN')}` : 'No backup made yet.'}</T></Card>
        {msg && <Banner tone={msg.e ? 'error' : 'warn'} text={msg.t} />}
        <Button label="Create backup & share" onPress={exportIt} loading={busy} disabled={!repo} />
        <Button kind="ghost" label="Restore from backup file" onPress={importIt} disabled={!repo || busy} />
      </ScrollView></Screen>
  );
}
