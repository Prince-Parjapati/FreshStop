import { useEffect, useState } from 'react';
import { getRepo, onRepoReset } from '../db/expo';
import type { Repo } from '../db/repo';
import { localISO } from '@mandimart/shared';
/** Today's date in the phone's local timezone (never UTC: a mandi trades before 5:30 am IST). */
export const today = () => localISO();
/** The signed-in account's repo (null while loading or signed out). Re-resolves when the account changes, so a screen never keeps another user's books. */
export function useRepo(): Repo | null {
  const [r, setR] = useState<Repo | null>(null);
  useEffect(() => {
    let live = true;
    const load = () => { setR(null); getRepo().then((x) => { if (live) setR(x); }).catch(() => {}); };
    load();
    const off = onRepoReset(load);
    return () => { live = false; off(); };
  }, []);
  return r;
}
