import { useEffect } from 'react';
import { fetchVerified } from '@/services/api';
import { useStore } from '@/store';

const CHECK_EVERY_MS = 10 * 60_000;
const lastChecked = new Map<string, number>();

/**
 * Keep the blue ticks of the people on screen up to date: asks our server which of these ids are verified
 * (at most once per person every 10 minutes). If the server cannot be reached, whatever was known before stays.
 */
export function useVerifiedSync(ids: string[]) {
  const key = [...new Set(ids.filter(Boolean))].sort().join(',');
  useEffect(() => {
    const now = Date.now();
    const due = key.split(',').filter((id) => id && now - (lastChecked.get(id) ?? 0) > CHECK_EVERY_MS);
    if (!due.length) return;
    due.forEach((id) => lastChecked.set(id, now));
    let cancelled = false;
    void fetchVerified(due).then((verified) => {
      if (cancelled) return;
      if (verified) useStore.getState().setVerified(due, verified);
      else due.forEach((id) => lastChecked.delete(id)); // could not ask: try again next time
    });
    return () => {
      cancelled = true;
    };
  }, [key]);
}
