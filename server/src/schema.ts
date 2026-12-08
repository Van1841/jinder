import { z } from 'zod';

/**
 * Strict request validation. Everything that reaches the model passes through here, so free text is
 * length-limited and stripped of control characters and line breaks (which blocks the easiest prompt
 * injection tricks) before it is ever placed in a prompt.
 */

/** Replace control characters and line/paragraph separators with spaces, then collapse whitespace. */
const flatten = (s: string) =>
  Array.from(s)
    .map((ch) => {
      const c = ch.codePointAt(0) ?? 0;
      return c < 32 || c === 127 || c === 0x2028 || c === 0x2029 ? " " : ch;
    })
    .join("")
    .replace(/\s+/g, ' ')
    .trim();

const clean = (max: number) => z.string().max(max).transform(flatten);

/** Any language code the app offers (en, es, hi, fr, pt, bn, zh-CN ...). The app decides which exist. */
export const langSchema = z.string().regex(/^[a-z]{2,3}(-[A-Za-z]{2,4})?$/);
export const moodSchema = z.enum(['frustrated', 'tired', 'hopeful', 'browsing']);

export const profileSchema = z.object({
  category: clean(30),
  role: clean(60).nullable().optional(),
  country: z.string().regex(/^[A-Z]{2}$/),
  city: clean(40),
  experienceYears: z.number().min(0).max(60),
  experienceMonths: z.number().int().min(0).max(11).optional(),
  skillCount: z.number().int().min(0).max(50),
  expectedPay: z.object({
    amount: z.number().min(0).max(10_000_000),
    period: z.enum(['hour', 'month', 'year']),
  }),
  bioLength: z.number().int().min(0).max(5000),
  searchScope: z.enum(['city', 'country', 'anywhere']),
  alsoOpenToCount: z.number().int().min(0).max(13),
  jobTypes: z.array(z.enum(['full_time', 'part_time', 'contract', 'internship'])).max(4).optional(),
  hoursPerWeek: z.number().min(0).max(80).optional(),
  passedTestCount: z.number().int().min(0).max(13).optional(),
  hasVideo: z.boolean().optional(),
  hasResume: z.boolean().optional(),
});

export const findingSchema = z.object({
  id: z.enum(['salary_high', 'types_narrow', 'hours_low', 'no_proof', 'location_narrow', 'category_narrow', 'thin_profile', 'overqualified', 'underexperienced', 'looks_fine']),
  severity: z.number().int().min(1).max(3),
  params: z.record(z.string().max(40), z.union([z.string().max(120).pipe(clean(120)), z.number()])).refine((o) => Object.keys(o).length <= 20),
});

export const analyzeSchema = z.object({
  lang: langSchema,
  mood: moodSchema,
  profile: profileSchema,
  findings: z.array(findingSchema).min(1).max(8),
  willFix: z.boolean(),
});

/** A JSON object kept as a snapshot (a profile or a job). Limited in size; we only store it, never act on it. */
const snapshot = z
  .record(z.string().max(60), z.unknown())
  .refine((o) => JSON.stringify(o).length <= 8000, { message: 'too large' });

/**
 * What a phone says when a job seeker applies (right swipe) or super applies (up swipe).
 * For outside jobs the job itself is looked up by id on our side. For jobs posted inside the app (which only the
 * phone knows) the phone sends a snapshot, and we store it as given.
 */
export const applicationSchema = z.object({
  candidateId: z.string().trim().min(1).max(80),
  candidateName: z.string().trim().min(1).max(80),
  candidateEmail: z.string().trim().max(120).regex(/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/),
  jobId: z.string().trim().min(1).max(120),
  kind: z.enum(['apply', 'super']).default('apply'),
  /** Why they are the best fit. Super applies only. */
  note: z.string().trim().max(500).optional(),
  profile: snapshot.optional(),
  job: snapshot.optional(),
  jobTitle: z.string().trim().min(1).max(200).optional(),
  company: z.string().trim().min(1).max(120).optional(),
  appliedAt: z.number().int().positive().optional(),
});

export const chatSchema = z.object({
  lang: langSchema,
  profile: profileSchema,
  messages: z
    .array(z.object({ role: z.enum(['user', 'assistant']), text: clean(500).pipe(z.string().min(1)) }))
    .min(1)
    .max(10)
    .refine((m) => m[m.length - 1].role === 'user', { message: 'last message must be from the user' }),
});

export type AnalyzeRequest = z.infer<typeof analyzeSchema>;
export type ChatRequest = z.infer<typeof chatSchema>;

/** What we accept back from the model for /analyze. */
export const analysisOutputSchema = z.object({
  opening: z.string().min(1).max(600),
  explanation: z.string().min(1).max(1200),
});

/** A phone registering for push notifications. */
export const pushRegisterSchema = z.object({
  token: z.string().trim().max(100),
  userId: z.string().trim().min(1).max(80),
  role: z.enum(['candidate', 'company']),
  platform: z.enum(['android', 'ios', 'web']).optional(),
});

/** The admin's notification. Plain text only. */
export const broadcastSchema = z.object({
  title: clean(60).pipe(z.string().min(1)),
  body: clean(240).pipe(z.string().min(1)),
  audience: z.enum(['all', 'candidates', 'companies', 'verified']),
});

/** A request for a blue tick. The LinkedIn address is checked and cleaned in the route (see linkedin.ts). */
export const verificationSchema = z.object({
  userId: z.string().trim().min(1).max(80),
  role: z.enum(['candidate', 'company']).default('candidate'),
  name: z.string().trim().min(1).max(80),
  email: z.string().trim().max(120).regex(/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/),
  linkedin: z.string().trim().min(3).max(200),
  extra: z.string().trim().max(500).optional(),
  profile: snapshot.optional(),
});

const profileBlob = z
  .record(z.string(), z.unknown())
  .refine((v) => JSON.stringify(v).length <= 8000, { message: 'too large' });

export const signupSchema = z.object({
  email: z.string().trim().toLowerCase().max(120).regex(/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/),
  password: z.string().min(6).max(200),
  role: z.enum(['candidate', 'company']),
  profile: profileBlob,
});
export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().max(120),
  password: z.string().min(1).max(200),
});
export const profileSaveSchema = z.object({
  candidate: profileBlob.optional(),
  company: profileBlob.optional(),
  onboarded: z.boolean().optional(),
});
