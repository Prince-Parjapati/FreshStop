#!/usr/bin/env node
// Build the Android APK on EAS, attach it to a GitHub Release and tell installed apps about it (Supabase `app_versions`).
// Run locally:  SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/release-apk.mjs ["what changed"]
// Also used by .github/workflows/mobile-release.yml. Needs: eas (logged in / EXPO_TOKEN), gh (logged in / GITHUB_TOKEN).
// The service-role key is only ever read from the environment; never commit it.
import { execFileSync } from 'node:child_process';
import { createWriteStream, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const mobile = join(root, 'apps/mobile');
const notes = process.argv[2] || 'Bug fixes and improvements.';
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) { console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (so installed apps learn about the new APK).'); process.exit(1); }
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], ...opts });

console.log('› Building on EAS (this takes a while)…');
const out = run('eas', ['build', '--platform', 'android', '--profile', 'apk', '--non-interactive', '--wait', '--json'], { cwd: mobile, maxBuffer: 1 << 26 });
const build = JSON.parse(out.slice(out.indexOf('[')))[0];
if (!build?.artifacts?.buildUrl) { console.error('EAS build did not produce an APK:', build?.status ?? 'unknown'); process.exit(1); }
const version = String(build.appVersion); const code = Number(build.appBuildVersion);
if (!Number.isInteger(code)) { console.error('Could not read the build number from EAS.'); process.exit(1); }
const tag = `v${version}-b${code}`; const file = join(mkdtempSync(join(tmpdir(), 'apk-')), `MandiKhata-${version}-b${code}.apk`);

console.log(`› Downloading ${tag}…`);
const res = await fetch(build.artifacts.buildUrl); if (!res.ok) throw new Error(`download failed: ${res.status}`);
await pipeline(Readable.fromWeb(res.body), createWriteStream(file));

console.log('› Creating GitHub release…');
run('gh', ['release', 'create', tag, file, '--title', `Mandi Khata ${version} (build ${code})`, '--notes', notes, '--latest'], { cwd: root });
const repoUrl = run('gh', ['repo', 'view', '--json', 'url', '--jq', '.url'], { cwd: root }).trim();
const apkUrl = `${repoUrl}/releases/download/${tag}/${file.split('/').pop()}`;

console.log('› Announcing to installed apps…');
const r = await fetch(`${SUPABASE_URL}/rest/v1/app_versions?on_conflict=version_code`, {
  method: 'POST',
  headers: { apikey: SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`, 'content-type': 'application/json', Prefer: 'resolution=merge-duplicates', },
  body: JSON.stringify({ version_name: version, version_code: code, apk_url: apkUrl, changelog: notes, mandatory: false, min_supported_code: 0 }),
});
if (!r.ok) throw new Error(`app_versions insert failed: ${r.status} ${await r.text()}`);
console.log(`✔ Released ${tag}\n  ${apkUrl}`);
