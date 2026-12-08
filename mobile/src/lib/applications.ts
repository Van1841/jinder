import type { Candidate, CandidateProfile, Job, SwipeDir, User } from '@/core/types';
import { sendApplication, type ApplyPayload } from '@/services/api';
import { useStore } from '@/store';

/** Fields that only mean something on this phone (file paths). They are not sent. */
const LOCAL_ONLY = ['photoUri', 'videoUri', 'resumeUri'] as const;

/** The candidate's profile as it is right now, without paths to files on this phone. */
export function profileSnapshot(p: CandidateProfile): Record<string, unknown> {
  const copy: Record<string, unknown> = { ...p };
  for (const k of LOCAL_ONLY) delete copy[k];
  copy.hasVideo = !!p.videoUri;
  copy.hasResume = !!p.resumeUri;
  return copy;
}

/** The job as it looks now. The server limits snapshots to a few KB, so a very long description is cut. */
export function jobSnapshot(j: Job): Record<string, unknown> {
  const copy: Record<string, unknown> = { ...j };
  if (typeof copy.about === 'string' && copy.about.length > 2000) copy.about = `${copy.about.slice(0, 2000)}…`;
  return copy;
}

/** Build what we save when a job seeker applies (right) or super applies (up). */
export function buildApplication(me: User, job: Job, title: string, dir: Exclude<SwipeDir, 'left'>, note?: string): ApplyPayload | null {
  if (me.role !== 'candidate' || !me.candidate) return null;
  return {
    candidateId: me.id,
    candidateName: me.candidate.name,
    candidateEmail: me.email,
    profile: profileSnapshot(me.candidate),
    jobId: job.id,
    jobTitle: title,
    company: job.company,
    job: jobSnapshot(job),
    kind: dir === 'up' ? 'super' : 'apply',
    ...(dir === 'up' && note ? { note: note.slice(0, 500) } : {}),
    appliedAt: Date.now(),
  };
}

let flushing = false;

/**
 * Send every waiting application to the server, oldest first. Stops at the first one that cannot be delivered (the
 * server is down or there is no connection) and tries again next time. Safe to call as often as you like.
 */
export async function flushApplications(): Promise<void> {
  if (flushing) return;
  flushing = true;
  try {
    for (const item of [...(useStore.getState().outbox ?? [])]) {
      const r = await sendApplication(item);
      if (r === 'retry') break;
      useStore.getState().dropApply(item.candidateId, item.jobId);
    }
  } finally {
    flushing = false;
  }
}

/** Save an application: queue it on the phone first (so it survives being offline), then try to send. */
export function recordApplication(a: ApplyPayload): void {
  useStore.getState().queueApply(a);
  void flushApplications();
}

export type { Candidate };
