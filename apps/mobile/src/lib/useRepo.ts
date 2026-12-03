import { useEffect, useState } from 'react';
import { getRepo } from '../db/expo';
import type { Repo } from '../db/repo';
import { localISO } from '@mandimart/shared';
/** Today's date in the phone's local timezone (never UTC: a mandi trades before 5:30 am IST). */
export const today = () => localISO();
export function useRepo(): Repo | null {
  const [r, setR] = useState<Repo | null>(null);
  useEffect(() => { getRepo().then(setR); }, []);
  return r;
}
