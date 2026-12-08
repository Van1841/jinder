import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { NO_FILTERS, type JobFilters } from '@/core/filters';
import { candidateLikesBack, companyLikesBack, rankJobs, superLeft } from '@/core/logic';
import { DEMO_DATA, EXTERNAL_JOBS, LOCAL_ACCOUNTS } from '@/config';
import { isDemoJob, pruneExternal, type ExternalSource } from '@/core/external';
import { SEED_CANDIDATES, SEED_JOBS, SEED_RESUME, SEED_TESTS, SEED_VIDEO } from '@/core/seed';
import { bestResult, bestResults, lastAttemptAt, proofFor, retakeWaitMs } from '@/core/skilltest';
import type {
  Candidate,
  CandidateProfile,
  Change,
  ChatMessage,
  CompanyProfile,
  Job,
  Lang,
  Match,
  Proof,
  Role,
  CategoryId,
  Swipe,
  SwipeDir,
  TestResult,
  User,
} from '@/core/types';
import { tr } from '@/i18n';
import { authDeleteAccount, authLogin, authLogout, authMe, authSaveProfile, authSignup, type ApplyPayload, type ServerUser, type VerifyState } from '@/services/api';

/**
 * App state, persisted on-device (a cache, so the app opens fast and works offline).
 *
 * Accounts live in the server's Postgres (see `LOCAL_ACCOUNTS` in config.ts): the phone keeps only a sign-in token and
 * a cached copy of the signed-in profile. Passwords are never stored on the phone. With `LOCAL_ACCOUNTS` on (dev only)
 * the old on-device accounts are used instead.
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

async function hashPassword(salt: string, password: string) {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${password}`);
}

export type AuthResult = { ok: true } | { ok: false; error: 'errRequired' | 'errShort' | 'errEmail' | 'errExists' | 'errWrong' | 'errServer' };

interface TwState {
  /** swipe count when ThirdWheel last spoke up, so it does not nag. */
  lastNudgeAt: number | null;
  undo: { userId: string; profile: CandidateProfile; changes: Change[] } | null;
  reports: { at: number; text: string }[];
}

/** Real postings from outside job sources, saved on the phone so the deck works offline. */
interface ExternalState {
  jobs: Job[];
  sources: ExternalSource[];
  /** When the server's copy was last refreshed, and what we asked for (so a changed search refreshes it). */
  updatedAt: number | null;
  fetchedAt: number | null;
  queryKey: string | null;
}

const emptyExternal: ExternalState = { jobs: [], sources: [], updatedAt: null, fetchedAt: null, queryKey: null };

interface State {
  hydrated: boolean;
  lang: Lang | null;
  users: User[];
  session: string | null;
  /** Sign-in token from the server (server accounts only). */
  token: string | null;
  /** The profile changed on this phone and the server has not got it yet. */
  profileDirty: boolean;
  jobs: Job[];
  external: ExternalState;
  /** Outside postings the person swiped right on, kept even after the source stops listing them. */
  saved: Job[];
  /** Jobs the person reported (hidden from their deck). Kept so a server can receive them later. */
  reportedJobs: { id: string; at: number }[];
  swipes: Swipe[];
  /** My own blue-tick request, by user id. */
  verif: Record<string, VerifyState>;
  /** People we know have a blue tick (checked on our server). */
  verified: Record<string, true>;
  /** Notifications switched on in the app (the admin's messages). Default on; the phone's own permission still applies. */
  pushEnabled: boolean;
  /** This phone's notification address, once our server has it. */
  pushToken: string | null;
  /** The swipe tutorial has been seen on this phone. */
  tutorialSeen: boolean;
  /** Applications not yet confirmed saved on our server (offline, or the server was down). Sent again later. */
  outbox: ApplyPayload[];
  /** When each super apply was used, so the daily limit survives "show them again". Only the last 2 days are kept. */
  superLog: { userId: string; at: number }[];
  matches: Match[];
  tw: TwState;
  /** Skill-test attempts by real users. (Fictional candidates' results live in core/seed.) */
  testResults: TestResult[];
  /** When each test was STARTED, so quitting midway cannot be used to dodge the retake wait. */
  testStarts: { userId: string; category: CategoryId; at: number }[];

  unsaveExternal: (id: string) => void;
  reportJob: (id: string) => void;
  setExternal: (e: { jobs: Job[]; sources: ExternalSource[]; updatedAt: number | null; queryKey: string }) => void;
  startTest: (category: CategoryId) => void;
  recordTest: (r: TestResult) => void;
  /** Set or clear the signed-in candidate's intro video (a local file URI in this demo build). */
  setVideo: (uri: string | undefined) => void;
  /** Set or clear the signed-in candidate's CV (a local file URI in this demo build). */
  setResume: (uri: string | undefined, name?: string) => void;
  setLang: (l: Lang) => void;
  signUp: (a: { email: string; password: string; name: string; role: Role }) => Promise<AuthResult>;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signOut: () => void;
  /** On app start: pull the signed-in account from the server (or push offline edits). Signs out if the token expired. */
  refreshAccount: () => Promise<void>;
  saveCandidate: (p: CandidateProfile) => void;
  saveCompany: (p: CompanyProfile) => void;
  postJob: (j: Omit<Job, 'id' | 'companyId' | 'company'>) => Job | null;
  deleteJob: (id: string) => void;
  swipe: (target: Job | Candidate, dir: SwipeDir, jobId?: string, rng?: () => number, note?: string) => Match | null;
  resetSwipes: (jobId?: string) => void;
  setVerif: (userId: string, v: VerifyState) => void;
  /** `checked` were asked about; `verified` are the ones with a tick. */
  setVerified: (checked: string[], verified: string[]) => void;
  setTutorialSeen: (seen: boolean) => void;
  /** The job seeker's filters for the deck (kept between visits). */
  jobFilters: JobFilters;
  setJobFilters: (f: JobFilters) => void;
  setPushEnabled: (on: boolean) => void;
  setPushToken: (token: string | null) => void;
  queueApply: (a: ApplyPayload) => void;
  dropApply: (candidateId: string, jobId: string) => void;
  sendMessage: (matchId: string, text: string) => void;
  /** Deletes the server account (when signed in), then clears local state. Returns false if the server delete failed. */
  resetAll: () => Promise<boolean>;

  twMarkNudged: () => void;
  twApply: (profile: CandidateProfile, changes: Change[]) => void;
  twUndo: () => void;
  twReport: (text: string) => void;
}

/** A super apply makes a (demo) company this much more likely to swipe back. */
const SUPER_BOOST = 0.15;

const emptyTw: TwState = { lastNudgeAt: null, undo: null, reports: [] };

function toLocalUser(s: ServerUser, old?: User): User {
  const u: User = { id: s.id, email: s.email, salt: '', passHash: '', role: s.role, onboarded: s.onboarded };
  if (s.role === 'candidate') u.candidate = { ...(old?.candidate ?? {}), ...(s.candidate ?? {}) } as CandidateProfile;
  else u.company = { ...(old?.company ?? {}), ...(s.company ?? {}) } as CompanyProfile;
  return u;
}

const authError = (status: number, signup: boolean): AuthResult => ({
  ok: false,
  error: status === 409 ? 'errExists' : status === 401 || (status === 400 && !signup) ? 'errWrong' : 'errServer',
});

let syncTimer: ReturnType<typeof setTimeout> | undefined;

export const useStore = create<State>()(
  persist(
    (set, get) => {
      const me = () => get().users.find((u) => u.id === get().session) ?? null;
      const pushProfile = async () => {
        const { token, session } = get();
        const u = get().users.find((x) => x.id === session);
        if (!token || !u) return;
        const r = await authSaveProfile(token, { candidate: u.candidate as unknown as Record<string, unknown> | undefined, company: u.company as unknown as Record<string, unknown> | undefined, onboarded: u.onboarded });
        if (r.ok) set({ profileDirty: false });
        else if (r.status === 401) set({ token: null, session: null });
      };
      const patchUser = (id: string, patch: Partial<User>) => {
        set((s) => ({ users: s.users.map((u) => (u.id === id ? { ...u, ...patch } : u)) }));
        if (!LOCAL_ACCOUNTS && get().token && id === get().session && ('candidate' in patch || 'company' in patch || 'onboarded' in patch)) {
          set({ profileDirty: true });
          clearTimeout(syncTimer);
          syncTimer = setTimeout(() => void pushProfile(), 800);
        }
      };

      return {
        hydrated: false,
        lang: null,
        users: [],
        session: null,
        token: null,
        profileDirty: false,
        jobFilters: NO_FILTERS,
        setJobFilters: (jobFilters) => set({ jobFilters }),
        jobs: [],
        external: emptyExternal,
        saved: [],
        reportedJobs: [],
        swipes: [],
        outbox: [],
        verif: {},
        verified: {},
        tutorialSeen: false,
        pushEnabled: true,
        pushToken: null,
        superLog: [],
        matches: [],
        tw: emptyTw,
        testResults: [],
        testStarts: [],

        reportJob: (id) =>
          set((s) => ({
            reportedJobs: s.reportedJobs.some((r) => r.id === id) ? s.reportedJobs : [...s.reportedJobs, { id, at: Date.now() }],
            saved: s.saved.filter((j) => j.id !== id),
          })),
        unsaveExternal: (id) => set((s) => ({ saved: s.saved.filter((j) => j.id !== id) })),
        setExternal: (e) => set({ external: { jobs: pruneExternal(e.jobs), sources: e.sources, updatedAt: e.updatedAt, fetchedAt: Date.now(), queryKey: e.queryKey } }),
        startTest: (category) => {
          const u = me();
          if (u) set((s) => ({ testStarts: [...s.testStarts, { userId: u.id, category, at: Date.now() }] }));
        },
        recordTest: (r) => set((s) => ({ testResults: [...s.testResults, r] })),
        setResume: (uri, name) => {
          const u = me();
          if (u?.candidate) patchUser(u.id, { candidate: { ...u.candidate, resumeUri: uri, resumeName: uri ? name : undefined } });
        },
        setVideo: (uri) => {
          const u = me();
          if (u?.candidate) patchUser(u.id, { candidate: { ...u.candidate, videoUri: uri } });
        },
        setLang: (lang) => set({ lang }),

        signUp: async ({ email, password, name, role }) => {
          const e = email.trim().toLowerCase();
          if (!e || !password || !name.trim()) return { ok: false, error: 'errRequired' };
          if (!EMAIL_RE.test(e)) return { ok: false, error: 'errEmail' };
          if (password.length < 6) return { ok: false, error: 'errShort' };
          if (!LOCAL_ACCOUNTS) {
            const profile =
              role === 'candidate'
                ? { name: name.trim(), category: 'kitchen', country: 'GB', city: '', experience: 0, experienceMonths: 0, skills: [], salary: 0, period: 'year', bio: '', scope: 'country', alsoOpenTo: [], jobTypes: [], hoursPerWeek: 0 }
                : { name: name.trim(), industry: '', country: 'GB', city: '', about: '' };
            const r = await authSignup({ email: e, password, role, profile });
            if (!r.ok) return authError(r.status, true);
            set((s) => ({ users: [...s.users.filter((x) => x.id !== r.data.user.id), toLocalUser(r.data.user)], session: r.data.user.id, token: r.data.token, profileDirty: false, tw: emptyTw }));
            return { ok: true };
          }
          if (get().users.some((u) => u.email === e)) return { ok: false, error: 'errExists' };
          const salt = Crypto.randomUUID();
          const user: User = {
            id: Crypto.randomUUID(),
            email: e,
            salt,
            passHash: await hashPassword(salt, password),
            role,
            onboarded: false,
          };
          if (role === 'candidate') {
            user.candidate = {
              name: name.trim(),
              category: 'kitchen',
              country: 'GB',
              city: '',
              experience: 0,
              experienceMonths: 0,
              skills: [],
              salary: 0,
              period: 'year',
              bio: '',
              scope: 'country',
              alsoOpenTo: [],
              jobTypes: [],
              hoursPerWeek: 0,
            };
          } else {
            user.company = { name: name.trim(), industry: '', country: 'GB', city: '', about: '' };
          }
          set((s) => ({ users: [...s.users, user], session: user.id, tw: emptyTw }));
          return { ok: true };
        },

        signIn: async (email, password) => {
          const e = email.trim().toLowerCase();
          if (!e || !password) return { ok: false, error: 'errRequired' };
          if (!LOCAL_ACCOUNTS) {
            const r = await authLogin(e, password);
            if (!r.ok) return authError(r.status, false);
            const old = get().users.find((x) => x.id === r.data.user.id);
            set((s) => ({ users: [...s.users.filter((x) => x.id !== r.data.user.id), toLocalUser(r.data.user, old)], session: r.data.user.id, token: r.data.token, profileDirty: false }));
            return { ok: true };
          }
          const user = get().users.find((u) => u.email === e);
          if (!user) return { ok: false, error: 'errWrong' };
          const h = await hashPassword(user.salt, password);
          if (h !== user.passHash) return { ok: false, error: 'errWrong' };
          set({ session: user.id });
          return { ok: true };
        },

        signOut: () => {
          const { token, session } = get();
          if (LOCAL_ACCOUNTS || !token) return set({ session: null });
          void authLogout(token);
          // The account lives on the server: take its copy off this phone too.
          set((s) => ({ session: null, token: null, profileDirty: false, users: s.users.filter((u) => u.id !== session) }));
        },

        refreshAccount: async () => {
          const { token } = get();
          if (LOCAL_ACCOUNTS || !token) return;
          if (get().profileDirty) return void (await pushProfile());
          const r = await authMe(token);
          if (r.ok) {
            const old = get().users.find((x) => x.id === r.data.user.id);
            set((s) => ({ users: [...s.users.filter((x) => x.id !== r.data.user.id), toLocalUser(r.data.user, old)], session: r.data.user.id }));
          } else if (r.status === 401) set({ token: null, session: null });
        },

        saveCandidate: (p) => {
          const u = me();
          if (u) patchUser(u.id, { candidate: p, onboarded: true });
        },
        saveCompany: (p) => {
          const u = me();
          if (u) patchUser(u.id, { company: p, onboarded: true });
        },

        postJob: (input) => {
          const u = me();
          if (!u || u.role !== 'company' || !u.company) return null;
          const job: Job = { ...input, id: Crypto.randomUUID(), companyId: u.id, company: u.company.name };
          set((s) => ({ jobs: [...s.jobs, job] }));
          return job;
        },

        deleteJob: (id) =>
          set((s) => ({
            jobs: s.jobs.filter((j) => j.id !== id),
            swipes: s.swipes.filter((x) => x.jobId !== id),
            matches: s.matches.filter((m) => m.jobId !== id),
          })),

        swipe: (target, dir, jobIdArg, rng = Math.random, note) => {
          const u = me();
          if (!u) return null;
          const isCandidate = u.role === 'candidate';
          // Super apply is for job seekers and limited per day. The deck checks first; this is the safety net.
          if (dir === 'up' && (!isCandidate || superLeft(get().superLog ?? [], u.id) <= 0)) return null;
          const jobId = isCandidate ? (target as Job).id : (jobIdArg as string);
          const entry: Swipe = { userId: u.id, targetId: target.id, jobId, dir, at: Date.now(), ...(dir === 'up' && note?.trim() ? { note: note.trim().slice(0, 500) } : {}) };
          // Right and up both mean "yes" (up is a super apply).
          const applying = dir !== 'left';
          let match: Match | null = null;

          if (applying) {
            const { swipes, users, matches } = get();
            const exists = (candId: string) => matches.some((m) => m.candidateId === candId && m.jobId === jobId);
            if (isCandidate && u.candidate && (target as Job).external) {
              // A posting from a job site has no one here to swipe back: it is saved, and applying happens on their site.
            } else if (isCandidate && u.candidate) {
              const job = target as Job;
              const realCompany = users.find((x) => x.id === job.companyId);
              const liked = realCompany
                ? swipes.some((s) => s.userId === job.companyId && s.targetId === u.id && s.jobId === job.id && s.dir !== 'left')
                : rng() < Math.min(1, companyLikesBack(u.candidate, job, proofFor(get().testResults, u.id, !!u.candidate.videoUri, !!u.candidate.resumeUri)) + (dir === 'up' ? SUPER_BOOST : 0));
              if (liked && !exists(u.id)) {
                match = {
                  id: Crypto.randomUUID(),
                  candidateId: u.id,
                  companyId: job.companyId,
                  jobId: job.id,
                  createdAt: Date.now(),
                  messages: realCompany ? [] : [{ from: 'them', text: tr('chat.intro'), at: Date.now() }],
                };
              }
            } else if (!isCandidate) {
              const cand = target as Candidate;
              const job = get().jobs.find((j) => j.id === jobId);
              const realCand = users.find((x) => x.id === cand.id);
              const liked = realCand
                ? swipes.some((s) => s.userId === cand.id && s.jobId === jobId && s.dir !== 'left')
                : job
                  ? rng() < candidateLikesBack(cand, job)
                  : false;
              if (liked && !exists(cand.id)) {
                match = {
                  id: Crypto.randomUUID(),
                  candidateId: cand.id,
                  companyId: u.id,
                  jobId,
                  createdAt: Date.now(),
                  messages: realCand ? [] : [{ from: 'them', text: tr('chat.intro'), at: Date.now() }],
                };
              }
            }
          }
          const keep = applying && isCandidate && (target as Job).external && !get().saved.some((j) => j.id === target.id) ? [target as Job] : [];
          set((s) => ({ swipes: [...s.swipes, entry], superLog: dir === 'up' ? [...(s.superLog ?? []).filter((e) => Date.now() - e.at < 2 * 86_400_000), { userId: u.id, at: entry.at }] : s.superLog, matches: match ? [...s.matches, match] : s.matches, saved: keep.length ? [...keep, ...s.saved].slice(0, 100) : s.saved }));
          return match;
        },

        setVerif: (userId, v) => set((s) => ({ verif: { ...(s.verif ?? {}), [userId]: v } })),
        setVerified: (checked, verified) =>
          set((s) => {
            const next = { ...(s.verified ?? {}) };
            for (const id of checked) delete next[id];
            for (const id of verified) next[id] = true;
            return { verified: next };
          }),
        setTutorialSeen: (tutorialSeen) => set({ tutorialSeen }),
        setPushEnabled: (pushEnabled) => set({ pushEnabled }),
        setPushToken: (pushToken) => set({ pushToken }),
        // One entry per person and job: a super apply replaces the plain apply waiting for the same job.
        queueApply: (a) =>
          set((s) => ({ outbox: [...(s.outbox ?? []).filter((x) => !(x.candidateId === a.candidateId && x.jobId === a.jobId)), a].slice(-200) })),
        dropApply: (candidateId, jobId) =>
          set((s) => ({ outbox: (s.outbox ?? []).filter((x) => !(x.candidateId === candidateId && x.jobId === jobId)) })),

        resetSwipes: (jobId) => {
          const u = me();
          if (!u) return;
          set((s) => ({
            swipes: s.swipes.filter((x) => !(x.userId === u.id && (u.role === 'candidate' || x.jobId === jobId))),
          }));
        },

        sendMessage: (matchId, text) => {
          const msg: ChatMessage = { from: 'me', text, at: Date.now() };
          set((s) => ({ matches: s.matches.map((m) => (m.id === matchId ? { ...m, messages: [...m.messages, msg] } : m)) }));
          const u = me();
          const m = get().matches.find((x) => x.id === matchId);
          if (!u || !m) return;
          const otherId = u.role === 'candidate' ? m.companyId : m.candidateId;
          const otherIsReal = get().users.some((x) => x.id === otherId);
          if (!otherIsReal) {
            setTimeout(() => {
              const reply: ChatMessage = { from: 'them', text: tr(`chat.reply${1 + Math.floor(Math.random() * 3)}`), at: Date.now() };
              set((s) => ({ matches: s.matches.map((x) => (x.id === matchId ? { ...x, messages: [...x.messages, reply] } : x)) }));
            }, 1100);
          }
        },

        resetAll: async () => {
          const { token } = get();
          if (!LOCAL_ACCOUNTS && token) {
            const r = await authDeleteAccount(token);
            if (!r.ok) return false;
          }
          set({
            users: [],
            session: null,
            token: null,
            profileDirty: false,
            jobs: [],
            external: emptyExternal,
            saved: [],
            reportedJobs: [],
            swipes: [],
            outbox: [],
            verif: {},
            verified: {},
            superLog: [],
            matches: [],
            tw: emptyTw,
            testResults: [],
            testStarts: [],
          });
          return true;
        },

        twMarkNudged: () => {
          const u = me();
          if (!u) return;
          const count = get().swipes.filter((s) => s.userId === u.id).length;
          set((s) => ({ tw: { ...s.tw, lastNudgeAt: count } }));
        },
        twApply: (profile, changes) => {
          const u = me();
          if (!u || !u.candidate) return;
          const before = u.candidate;
          patchUser(u.id, { candidate: profile });
          set((s) => ({ tw: { ...s.tw, undo: { userId: u.id, profile: before, changes } } }));
        },
        twUndo: () => {
          const undo = get().tw.undo;
          if (!undo) return;
          patchUser(undo.userId, { candidate: undo.profile });
          set((s) => ({ tw: { ...s.tw, undo: null } }));
        },
        twReport: (text) => set((s) => ({ tw: { ...s.tw, reports: [...s.tw.reports, { at: Date.now(), text }] } })),
      };
    },
    {
      name: 'kaamly-state-v1',
      // v2 added job types, weekly hours, video and test results. Older saved profiles get safe defaults.
      version: 2,
      migrate: (persisted) => {
        const s = (persisted ?? {}) as Partial<State>;
        return {
          ...s,
          outbox: s.outbox ?? [],
          jobFilters: { ...NO_FILTERS, ...(s.jobFilters ?? {}) },
          token: s.token ?? null,
          profileDirty: s.profileDirty ?? false,
          verif: s.verif ?? {},
          verified: s.verified ?? {},
          superLog: s.superLog ?? [],
          testResults: s.testResults ?? [],
          testStarts: s.testStarts ?? [],
          users: (s.users ?? []).map((u) =>
            u.candidate ? { ...u, candidate: { ...u.candidate, jobTypes: u.candidate.jobTypes ?? [], hoursPerWeek: u.candidate.hoursPerWeek ?? 0, experienceMonths: u.candidate.experienceMonths ?? 0 } } : u,
          ),
        } as State;
      },
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        lang: s.lang,
        users: s.users,
        session: s.session,
        token: s.token,
        jobFilters: s.jobFilters,
        profileDirty: s.profileDirty,
        jobs: s.jobs,
        external: s.external,
        saved: s.saved,
        reportedJobs: s.reportedJobs,
        swipes: s.swipes,
        outbox: s.outbox,
        verif: s.verif,
        verified: s.verified,
        tutorialSeen: s.tutorialSeen,
        pushEnabled: s.pushEnabled,
        pushToken: s.pushToken,
        superLog: s.superLog,
        matches: s.matches,
        tw: s.tw,
        testResults: s.testResults,
        testStarts: s.testStarts,
      }),
      onRehydrateStorage: () => () => {
        useStore.setState({ hydrated: true });
      },
    },
  ),
);

/* ---------------- selectors / derived data ---------------- */

export const allJobs = (s: Pick<State, 'jobs'> & Partial<Pick<State, 'external'>>): Job[] => [...(DEMO_DATA ? SEED_JOBS : []), ...s.jobs, ...(EXTERNAL_JOBS ? (s.external?.jobs ?? []) : [])];

export function getMe(s: Pick<State, 'users' | 'session'>): User | null {
  return s.users.find((u) => u.id === s.session) ?? null;
}

export function getCandidate(s: Pick<State, 'users'>, id: string): Candidate | null {
  const seed = DEMO_DATA ? SEED_CANDIDATES.find((c) => c.id === id) : undefined;
  if (seed) return seed;
  const u = s.users.find((x) => x.id === id && x.role === 'candidate' && x.candidate);
  return u?.candidate ? { id: u.id, ...u.candidate } : null;
}

/** All skill-test attempts we know about: real users' plus the fictional candidates'. */
const everyResult = (s: Pick<State, 'testResults'>): TestResult[] => [...(DEMO_DATA ? SEED_TESTS : []), ...s.testResults];

/** What this candidate can show employers (passed tests, video). Works for real and fictional candidates. */
export function getProof(s: Pick<State, 'users' | 'testResults'>, id: string): Proof {
  const seed = DEMO_DATA && SEED_CANDIDATES.some((c) => c.id === id);
  const cand = s.users.find((u) => u.id === id)?.candidate;
  const hasVideo = seed ? SEED_VIDEO.has(id) : !!cand?.videoUri;
  const hasResume = seed ? SEED_RESUME.has(id) : !!cand?.resumeUri;
  return proofFor(everyResult(s), id, hasVideo, hasResume);
}

/** Best result per tested category for one candidate (what employers see as badges). */
export function getBadges(s: Pick<State, 'testResults'>, id: string): TestResult[] {
  return bestResults(everyResult(s), id).filter((r) => r.passed);
}

/** Best result in one category, including failed ones. Used on the Boost screen. */
export function getBest(s: Pick<State, 'testResults'>, id: string, category: TestResult['category']): TestResult | undefined {
  return bestResult(everyResult(s), id, category);
}

/** Milliseconds until a test can be taken again (0 = available). Counts from the last start or finish. */
export function getRetakeWait(
  s: Pick<State, 'testResults' | 'testStarts'>,
  userId: string,
  category: CategoryId,
  now = Date.now(),
): number {
  const times = [lastAttemptAt(s.testResults, userId, category), ...s.testStarts.filter((x) => x.userId === userId && x.category === category).map((x) => x.at)].filter(
    (t): t is number => typeof t === 'number',
  );
  return retakeWaitMs(times.length ? Math.max(...times) : undefined, now);
}

/** The ordered deck of things the current user can still swipe on. */
export function buildDeck(
  s: Pick<State, 'users' | 'session' | 'jobs' | 'swipes' | 'testResults'> & Partial<Pick<State, 'external' | 'reportedJobs'>>,
  jobId?: string,
  opts: { testedOnly?: boolean; realOnly?: boolean } = {},
): (Job | Candidate)[] {
  const u = getMe(s);
  if (!u) return [];
  if (u.role === 'candidate' && u.candidate) {
    const seen = new Set(s.swipes.filter((x) => x.userId === u.id).map((x) => x.targetId));
    const reported = new Set((s.reportedJobs ?? []).map((r) => r.id));
    // Every open job, best match first (see rankJobs). The deck screen narrows it with jobsForSearch.
    const open = allJobs(s).filter((j) => !seen.has(j.id) && !reported.has(j.id) && j.companyId !== u.id && !(opts.realOnly && isDemoJob(j)));
    // real jobs first; the fictional demo ones (if switched on) fill in after
    return [...rankJobs(u.candidate, open.filter((j) => !isDemoJob(j))), ...rankJobs(u.candidate, open.filter(isDemoJob))];
  }
  if (u.role === 'company' && jobId) {
    const seen = new Set(s.swipes.filter((x) => x.userId === u.id && x.jobId === jobId).map((x) => x.targetId));
    const job = allJobs(s).find((j) => j.id === jobId);
    if (!job) return [];
    const real: Candidate[] = s.users
      .filter((x) => x.role === 'candidate' && x.onboarded && x.candidate)
      .map((x) => ({ id: x.id, ...(x.candidate as CandidateProfile) }));
    const results = everyResult(s);
    // Score in the job's own category: passed tests only. Tested candidates come first, best score first.
    const score = (c: Candidate) => {
      const r = bestResult(results, c.id, job.category);
      return r?.passed ? r.pct : -1;
    };
    return [...(DEMO_DATA ? SEED_CANDIDATES : []), ...real]
      .filter((c) => !seen.has(c.id) && (c.category === job.category || c.alsoOpenTo.includes(job.category)))
      .filter((c) => !opts.testedOnly || score(c) >= 0)
      .sort((a, b) => score(b) - score(a) || Number(b.country === job.country) - Number(a.country === job.country));
  }
  return [];
}
