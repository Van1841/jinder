# Real job postings: where they come from, and what each source allows

The app shows two kinds of jobs: ones posted by companies **inside** Jinder Jobs (matching and chat work), and
real postings from **outside** job sites. Outside postings carry a "via <source>" line and a link. There is no
company here to match with, so a right swipe asks "Apply on <source>?" and opens their website. Nothing from the
candidate's profile is sent to them.

## How it works (so the sources are not hit again and again)

```
job sources  --(a few times a day, server only)-->  server cache  --(/api/jobs)-->  phones (saved copy too)
```

- `server/src/jobs/sync.ts` asks each source on a timer (every 2 h for Adzuna, 3 h for Arbeitnow and Jobicy, 6 h for
  Remotive, Remote OK and Jooble) and writes the result to `server/.cache/jobs.json`. A restart serves that file immediately.
- If a source fails or answers with nothing, the old copy is kept and it retries after 15 minutes.
- A phone only ever calls **our** `GET /api/jobs?country=&category=` (cached 5 minutes, rate limited). It saves
  the answer, so the deck still works offline, and refreshes at most every 30 minutes.
- Postings older than 45 days are dropped; the same job from two sources is shown once.
- Salary is shown only when the posting states one. Adzuna's own *predicted* salaries are ignored. Otherwise the
  card says "Pay not listed". ThirdWheel's pay advice ignores jobs without a salary.

## Sources

| Source | Key needed | Status | Terms to respect |
|---|---|---|---|
| **Remotive** | no | Tested live on 3 Dec 2026 (it returned 15 jobs that day) | Link back to Remotive and name it as the source. Ask at most about 4 times a day. Jobs are 24 h delayed. **Do not use their jobs to collect sign-ups**, which is a risk because Jinder Jobs needs an account to swipe (see below). Do not pass their jobs to other job sites. |
| **Arbeitnow** | no | Tested live (hundreds of mostly German jobs) | "Please link back." Commercial use: contact them and agree a fee. Treated as Germany; a few postings may really be Austria or Switzerland. |
| **Remote OK** | no | Tested live (about 100 jobs) | Must link to the Remote OK posting and name them as the source. The app links to the listing page. |
| **Jobicy** | no | Tested live on 4 Dec 2026 (100 remote jobs; the feed holds only the last 7 days) | Their fair-use text allows caching, storing and showing listings in an aggregator. Credit Jobicy as the source and keep the apply link on the Jobicy listing (the free feed already does). Do not present the listings as your own postings. |
| **We Work Remotely** | no | Tested live on 4 Dec 2026 (their public RSS, about 100 remote jobs, mostly tech and office) | Link back to the listing (the feed's own link) and name them. **Their terms were not read in full: read https://weworkremotely.com/terms before launch.** |
| **Working Nomads** | no | Tested live on 4 Dec 2026 (their open JSON feed, about 39 remote jobs) | Keep the link to their listing and name them as the source. **Terms not read in full: check https://www.workingnomads.com before launch.** |
| **Adzuna** | yes: free `app_id` + `app_key` at developer.adzuna.com | **Written from their documentation, never run** (no key here) | Label each advert "Adzuna" with a link (their logo is at least 116 x 23 px; the app currently shows plain text, so **add their logo before launch**). Free use is for evaluation: "any use in a product that generates revenue or leads requires a licence". Their pages did not state numeric rate limits or caching rules. The list of supported countries (is India `in` there?) could not be read; unsupported codes are skipped. Category tags other than `it-jobs`, `sales-jobs`, `accounting-finance-jobs` are from memory. |
| **Jooble** | yes: request a key at jooble.org/api/about | **Request and response shape are from memory and unverified**; terms not read | Read https://jooble.org/info/terms before enabling. |

## Checked and left out: Himalayas

Himalayas has a free, keyless API (https://himalayas.app/docs/remote-jobs-api) and it works. Its terms let you
show the jobs in your own app, but say **do not pass them on to other job boards or aggregators**. Our
`/api/jobs` is readable by anyone who finds it, which could count as passing them on. Add it only after the
endpoint is locked behind real accounts (see "Making our own list hard to copy" below) and you have re-read
https://himalayas.app/terms.

## Making our own list hard to copy

`/api/jobs` is built so that nobody can lift the whole list cheaply: at most 200 jobs per response, no paging,
20 requests a minute and 120 an hour per client, `X-Robots-Tag: noindex`, our API keys only on the server (never in
the app, never in a response, never in an error or log), and an optional shared key (`APP_CLIENT_KEY` on the
server, `EXPO_PUBLIC_APP_KEY` in the app). **This slows scrapers down; it cannot stop one.** Anything the app can
read, a script pretending to be the app can read, and a key inside an app can be extracted. Real protection comes
with the backend: sign-in required for the job list, per-account limits, and Play Integrity checks so only the
real app is served. Most of these jobs are also public on their sources, so there is little to protect except
our own postings and candidate data, which need that backend anyway.

## Not used, on purpose

**Naukri, Indeed, Wellfound (AngelList), LinkedIn, Glassdoor** have no public job-search API and their terms
forbid scraping. Scraping them would risk blocks and legal trouble and would break without warning, so this
project does not do it. Ways to get their listings legitimately: the aggregators above (Adzuna and Jooble
include listings that also appear on big boards), an official partner or publisher programme (Indeed and
LinkedIn have them, with approval), or companies posting directly in the app.

## Turning it on

1. `cd server && copy .env.example .env`
2. Remotive, Arbeitnow and Remote OK work with no keys. For Adzuna put `ADZUNA_APP_ID` and `ADZUNA_APP_KEY`
   in `server/.env` (never in chat, never in the app). Jooble: `JOOBLE_KEY`.
3. `ADZUNA_COUNTRIES=in,gb,es,us` chooses countries; each country costs `ADZUNA_PAGES` requests per refresh.
4. `npm run dev` (or deploy the server) and set `EXPO_PUBLIC_API_URL` in the app. The server log lists the
   sources that are on and how many jobs each returned.
5. `JOBS_SYNC=0` turns all outside jobs off on the server; `EXTERNAL_JOBS = false` in `mobile/src/config.ts`
   hides them in the app.

## Before a public launch

- Read each source's current terms again and get written agreement where it says "licence" or "contact us"
  (Adzuna, Arbeitnow, Remotive for commercial use).
- **Remotive's sign-up rule:** their terms forbid showing their jobs "to collect signups". The deck shows jobs
  only after sign-up, so either exclude Remotive (`JOBS_PROVIDERS=arbeitnow,remoteok,adzuna`), show outside jobs
  before login, or ask them in writing.
- Add the required attribution assets (Adzuna logo).
- The server must run all the time (or call a scheduled job) so the cache stays fresh. A sleeping free-tier host
  will only refresh while it is awake.
- Outside postings are third-party content: add a "Report this job" action and remove listings that turn out to
  be scams.

## Why so few jobs, and why none for chefs, drivers, cleaners

Checked on 4 Dec 2026: the app held about 850 real jobs, **all in office, tech, retail, healthcare or security**, and mostly remote or
in Germany. There were **zero** in kitchen, driving, trades, cleaning, warehouse, hospitality, education or beauty, and **none in India**.
The free keyless sources only list remote office/tech work (Remotive, Remote OK, Jobicy, We Work Remotely, Working Nomads) or
German jobs (Arbeitnow). The one free official source for trades work (Germany's Arbeitsagentur) now answers 403, so it is not used.

The fix is the key-based sources, which cover local and blue-collar jobs in India and elsewhere: **Adzuna** (free key at
developer.adzuna.com, set `ADZUNA_APP_ID` and `ADZUNA_APP_KEY`) and **Jooble** (key at jooble.org/api/about). Neither is switched
on until its key is in `server/.env`. Scraping Naukri, Indeed, LinkedIn and similar is not done: their terms forbid it.
