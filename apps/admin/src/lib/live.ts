import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from './supabase';
/** Refetch the given query keys instantly when any of the tables change (Supabase realtime). Polling stays as a fallback. */
export function useLive(tables: string[], keys: string[]) {
  const qc = useQueryClient();
  useEffect(() => {
    const ch = supabase.channel('live-' + tables.join('-') + '-' + Math.random().toString(36).slice(2, 7));
    for (const table of tables) ch.on('postgres_changes', { event: '*', schema: 'public', table }, () => keys.forEach((k) => qc.invalidateQueries({ queryKey: [k] })));
    ch.subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [tables.join(','), keys.join(',')]);
}
/** Latest valid expiry among a customer's licences (null = lifetime or none). */
export const paidUntil = (lics?: { status: string; expires_at: string | null }[] | null): { lifetime: boolean; until: string | null } => {
  const live = (lics ?? []).filter((l) => l.status === 'ACTIVE' && (!l.expires_at || new Date(l.expires_at) > new Date()));
  if (live.some((l) => !l.expires_at)) return { lifetime: true, until: null };
  const t = live.map((l) => new Date(l.expires_at!).getTime()); return { lifetime: false, until: t.length ? new Date(Math.max(...t)).toISOString() : null };
};
export const fmtDate = (v?: string | null) => (v ? new Date(v).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
export const trialOf = (u: { status: string; trial_ends_at?: string | null }, lics?: { status: string; expires_at: string | null }[] | null) => {
  if (u.status === 'ACTIVE') {
    const p = paidUntil(lics); if (p.lifetime) return { label: 'PAID · lifetime', tone: 'badge-green', days: null as number | null };
    if (p.until) { const d = Math.ceil((new Date(p.until).getTime() - Date.now()) / 86400000); return { label: `PAID · till ${fmtDate(p.until)}`, tone: d <= 14 ? 'badge-amber' : 'badge-green', days: d }; }
    return { label: 'PAID', tone: 'badge-green', days: null as number | null };
  }
  if (u.status === 'EXPIRED') return { label: 'EXPIRED', tone: 'badge-red', days: 0 };
  if (u.status === 'BLOCKED') return { label: 'BLOCKED', tone: 'badge-red', days: null };
  if (!u.trial_ends_at) return { label: 'NOT STARTED', tone: 'badge-gray', days: null };
  const ms = new Date(u.trial_ends_at).getTime() - Date.now();
  if (ms > 0) { const d = Math.ceil(ms / 86400000); return { label: `TRIAL · ${d}d left`, tone: d <= 1 ? 'badge-amber' : 'badge-green', days: d }; }
  return { label: 'TRIAL ENDED', tone: 'badge-red', days: 0 };
};
export const ago = (iso?: string | null) => {
  if (!iso) return '—'; const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'just now'; if (m < 60) return `${m}m ago`; if (m < 1440) return `${Math.floor(m / 60)}h ago`; return `${Math.floor(m / 1440)}d ago`;
};
