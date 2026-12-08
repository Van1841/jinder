import { companyKey, looksLikeEmail, type ApplicationStore } from './applications.js';

/**
 * The daily note to companies whose jobs candidates showed interest in. It only ever goes to an address the
 * admin saved for that company, and it contains a COUNT of candidates, never a name or contact detail.
 */

export interface OutgoingEmail {
  from: string;
  to: string;
  replyTo?: string;
  subject: string;
  text: string;
}
/** Resolves when the provider accepted the message, throws otherwise. */
export type SendEmail = (m: OutgoingEmail) => Promise<void>;

const DAY = 24 * 3_600_000;

/** One line of text: no line breaks (they would let a job title inject mail headers) or odd control characters. */
const oneLine = (s: string, max = 100) => s.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();

export function buildEmail(opts: { company: string; items: { jobTitle: string; count: number }[]; claimUrl: string; address?: string }): { subject: string; text: string } {
  const company = oneLine(opts.company, 80) || 'there';
  const items = [...opts.items].sort((a, b) => b.count - a.count).slice(0, 5);
  const top = oneLine(items[0].jobTitle);
  const who = (n: number) => `${n} candidate${n === 1 ? '' : 's'}`;
  const interest =
    items.length === 1
      ? `${who(items[0].count)} showed interest in your "${top}" listing today on Jinder Jobs, a platform where candidates and companies match like never before.`
      : `Candidates showed interest in your listings today on Jinder Jobs, a platform where candidates and companies match like never before:\n${items.map((i) => `  - "${oneLine(i.jobTitle)}": ${who(i.count)}`).join('\n')}`;
  const text = `Hi ${company},

${interest}

We noticed you're not yet listed directly on Jinder Jobs. By joining, you'll be able to:
• See full candidate profiles before they apply
• Match only with candidates who genuinely fit your role
• Respond to interested candidates in one place

View today's interest and claim your free company profile:
👉 ${opts.claimUrl}

Best,
The Jinder Jobs Team

--
This email contains no candidate details. We wrote because a public listing for your company was shown on Jinder Jobs. Do not want to hear from us? Reply "stop" and we will not write again.${opts.address ? `\n${oneLine(opts.address, 200)}` : ''}`;
  return { subject: `[Jinder Jobs] Candidates interested in your ${top} role`, text };
}

export interface OutreachResult {
  sent: number;
  skipped: { company: string; why: string }[];
  failed: number;
}

export async function runOutreach(opts: {
  store: ApplicationStore;
  send: SendEmail;
  from: string;
  replyTo?: string;
  claimUrl: string;
  address?: string;
  /** Resend's free plan allows 100 a day; stay under it. */
  maxPerDay?: number;
  now?: () => number;
  log?: (m: string) => void;
}): Promise<OutreachResult> {
  const now = (opts.now ?? Date.now)();
  const log = opts.log ?? ((m: string) => console.log(`[outreach] ${m}`));
  const maxPerDay = opts.maxPerDay ?? 90;
  const result: OutreachResult = { sent: 0, skipped: [], failed: 0 };
  const recent = opts.store.list().filter((a) => now - a.appliedAt <= DAY);
  const byCompany = new Map<string, typeof recent>();
  for (const a of recent) byCompany.set(companyKey(a.company), [...(byCompany.get(companyKey(a.company)) ?? []), a]);
  let sentToday = opts.store.companies().reduce((n, c) => n + c.emails.filter((e) => e.how === 'auto' && sameDay(e.at, now)).length, 0);

  for (const [key, apps] of byCompany) {
    const c = opts.store.company(key);
    const name = c?.name ?? apps[0].company;
    const skip = (why: string) => void result.skipped.push({ company: name, why });
    if (!c) continue;
    if (c.optedOut) { skip('opted out'); continue; }
    if (!c.email || !looksLikeEmail(c.email)) { skip('no company email'); continue; }
    if (c.emails.some((e) => sameDay(e.at, now))) { skip('already emailed today'); continue; }
    if (sentToday >= maxPerDay) { skip('daily limit reached'); continue; }
    const counts = new Map<string, number>();
    for (const a of apps) counts.set(a.jobTitle, (counts.get(a.jobTitle) ?? 0) + 1);
    const items = [...counts].map(([jobTitle, count]) => ({ jobTitle, count }));
    const mail = buildEmail({ company: name, items, claimUrl: opts.claimUrl, address: opts.address });
    try {
      await opts.send({ from: opts.from, to: c.email, replyTo: opts.replyTo, ...mail });
      opts.store.logEmail(key, { at: now, how: 'auto', jobTitles: items.map((i) => i.jobTitle), count: apps.length });
      result.sent++;
      sentToday++;
      log(`emailed ${name} (${apps.length} interested)`);
    } catch (e) {
      result.failed++;
      log(`could not email ${name}: ${e instanceof Error ? e.message : 'failed'}`);
    }
  }
  log(`done: ${result.sent} sent, ${result.skipped.length} skipped, ${result.failed} failed`);
  return result;
}

/** Calls `run` every day at `hour` o'clock (server's local time). Never throws; the timer does not keep the process alive. */
export function scheduleDaily(run: () => Promise<unknown>, hour = 9, now: () => number = Date.now): { stop: () => void; nextAt: number } {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;
  const nextRun = () => {
    const d = new Date(now());
    d.setHours(hour, 0, 0, 0);
    if (d.getTime() <= now()) d.setDate(d.getDate() + 1);
    return d.getTime();
  };
  const arm = () => {
    if (stopped) return;
    timer = setTimeout(() => {
      void run().catch(() => undefined).finally(arm);
    }, Math.max(1000, nextRun() - now()));
    timer.unref();
  };
  arm();
  return { stop: () => { stopped = true; if (timer) clearTimeout(timer); }, nextAt: nextRun() };
}
