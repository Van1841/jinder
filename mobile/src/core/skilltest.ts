import { CATEGORY_IDS } from './catalog';
import { questionsFor } from './questions';
import type { CategoryId, Grade, Proof, TestResult } from './types';

/**
 * Skill-test rules and scoring. Pure functions, no UI.
 *
 * NOTE: tests run on the device, so they show effort and knowledge but are NOT tamper-proof. Treat the
 * labels as "in-app skill test", not "verified". Server-side grading is on the roadmap.
 */

export const QUESTIONS_PER_TEST = 5;
export const SECONDS_PER_QUESTION = 30;
export const PASS_PCT = 60;
/** After an attempt the same test is locked for this long (stops guess-and-retry). */
export const RETAKE_COOLDOWN_MS = 60 * 60 * 1000;

export const gradeFor = (pct: number): Grade => (pct >= 90 ? 'A' : pct >= 75 ? 'B' : pct >= PASS_PCT ? 'C' : 'F');

export interface SessionItem {
  qid: string;
  /** Display order of the original option indexes. Option 0 is always the correct one. */
  order: number[];
}

export interface TestSession {
  category: CategoryId;
  items: SessionItem[];
}

export function shuffle<T>(arr: readonly T[], rng: () => number = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** A fresh attempt: questions and their options in a new random order. */
export function buildSession(category: CategoryId, rng: () => number = Math.random): TestSession {
  const qs = shuffle(questionsFor(category), rng).slice(0, QUESTIONS_PER_TEST);
  return { category, items: qs.map((q) => ({ qid: q.id, order: shuffle([0, 1, 2, 3], rng) })) };
}

/**
 * `picked[i]` is the ORIGINAL option index the candidate chose for question i (0 = correct), or null
 * for no answer / time ran out. Unanswered questions score as wrong.
 */
export function scoreSession(
  session: TestSession,
  picked: (number | null)[],
  userId: string,
  now: number,
): TestResult & { missed: number[] } {
  const total = session.items.length;
  const missed: number[] = [];
  let correct = 0;
  session.items.forEach((_, i) => {
    if (picked[i] === 0) correct++;
    else missed.push(i);
  });
  const pct = total ? Math.round((correct / total) * 100) : 0;
  const grade = gradeFor(pct);
  return { userId, category: session.category, correct, total, pct, grade, passed: pct >= PASS_PCT, at: now, missed };
}

/** Milliseconds until this test may be taken again (0 = available now). */
export function retakeWaitMs(lastAttemptAt: number | undefined, now: number): number {
  if (lastAttemptAt === undefined) return 0;
  return Math.max(0, lastAttemptAt + RETAKE_COOLDOWN_MS - now);
}

/* ---------------- reading results ---------------- */

export function bestResult(results: TestResult[], userId: string, category: CategoryId): TestResult | undefined {
  return results.filter((r) => r.userId === userId && r.category === category).sort((a, b) => b.pct - a.pct || b.at - a.at)[0];
}

export function lastAttemptAt(results: TestResult[], userId: string, category: CategoryId): number | undefined {
  const times = results.filter((r) => r.userId === userId && r.category === category).map((r) => r.at);
  return times.length ? Math.max(...times) : undefined;
}

/** Best result per category for one user, as a list (for showing badges). */
export function bestResults(results: TestResult[], userId: string): TestResult[] {
  return CATEGORY_IDS.map((c) => bestResult(results, userId, c)).filter((r): r is TestResult => !!r);
}

export function proofFor(results: TestResult[], userId: string, hasVideo: boolean, hasResume = false): Proof {
  const best: Proof['best'] = {};
  const passed: CategoryId[] = [];
  for (const r of bestResults(results, userId)) {
    best[r.category] = r.pct;
    if (r.passed) passed.push(r.category);
  }
  return { passed, best, hasVideo, hasResume };
}

/* ---------------- profile strength ---------------- */

export interface Strength {
  pct: number;
  /** What would raise it, most valuable first. */
  todo: ('bio' | 'skills' | 'video' | 'test' | 'resume')[];
}

/**
 * A simple, explainable 0-100 score. 30 points for having the basics, then: passed skill test in your main
 * field 20, video intro 15, CV uploaded 15, real bio 10, three or more skills 10.
 */
export function profileStrength(
  p: { bio: string; skills: string[]; category: CategoryId; videoUri?: string },
  proof: Proof,
): Strength {
  let pct = 30;
  const todo: Strength['todo'] = [];
  if (proof.passed.includes(p.category)) pct += 20;
  else todo.push('test');
  if (proof.hasVideo) pct += 15;
  else todo.push('video');
  if (proof.hasResume) pct += 15;
  else todo.push('resume');
  if (p.bio.trim().length >= 60) pct += 10;
  else todo.push('bio');
  if (p.skills.length >= 3) pct += 10;
  else todo.push('skills');
  return { pct, todo };
}
