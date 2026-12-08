import { useEffect } from 'react';
import { Linking, Platform } from 'react-native';
import { feedQuery } from '@/core/external';
import { fetchExternalJobs } from '@/services/api';
import { getMe, useStore } from '@/store';

/** Refresh the saved copy at most this often per search (the server itself only refreshes a few times a day). */
const STALE_MS = 30 * 60_000;

/** Candidate side: keep the real job postings up to date for the current search. Fails soft (keeps the saved copy). */
export function useExternalJobsSync() {
  const me = useStore((s) => getMe(s));
  const c = me?.role === 'candidate' ? me.candidate : undefined;
  const key = c ? feedQuery().key : null;
  useEffect(() => {
    if (!c || !key) return;
    const { external } = useStore.getState();
    if (external.queryKey === key && external.fetchedAt && Date.now() - external.fetchedAt < STALE_MS) return;
    let cancelled = false;
    const q = feedQuery();
    void fetchExternalJobs({ country: q.country, categories: q.categories }).then((r) => {
      if (!r || cancelled) return;
      useStore.getState().setExternal({ jobs: r.jobs, sources: r.sources, updatedAt: r.updatedAt, queryKey: key });
    });
    return () => {
      cancelled = true;
    };
    // c is read through `key`: the search settings it depends on.
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Open the posting on the source's own website. Returns false if it could not be opened. */
export async function openPosting(url: string): Promise<boolean> {
  if (!/^https?:\/\//i.test(url)) return false;
  try {
    if (Platform.OS === 'web') {
      if (typeof window === 'undefined') return false;
      window.open(url, '_blank', 'noopener,noreferrer');
      return true;
    }
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
}

export { postedAgo } from '@/core/external';
