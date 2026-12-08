import type { Match, User } from '@/core/types';
import type { TrFn } from '@/i18n';
import { allJobs, getCandidate } from '@/store';
import type { useStore } from '@/store';
import { jobTitle } from './display';

type S = ReturnType<typeof useStore.getState>;

/** Who is on the other side of a match, from the point of view of the signed-in user. */
export function counterpart(s: Pick<S, 'users' | 'jobs'>, me: User, m: Match, t: TrFn): { name: string; line: string; photoUri?: string } {
  const job = allJobs(s).find((j) => j.id === m.jobId);
  const title = job ? jobTitle(t, job) : '';
  if (me.role === 'candidate') {
    const company = job?.company ?? s.users.find((u) => u.id === m.companyId)?.company?.name ?? '—';
    return { name: company, line: title, photoUri: s.users.find((u) => u.id === m.companyId)?.company?.photoUri };
  }
  const cand = getCandidate(s, m.candidateId);
  return { name: cand?.name ?? '—', line: title, photoUri: cand?.photoUri };
}
