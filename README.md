# Jinder Jobs

A swipe-based job app for **all kinds of work**: chefs and cooks, drivers, electricians, carers, cleaners,
retail, offices, tech and more. One app, two logins (candidate and company). Languages: English (UK),
Español, हिन्दी. Includes **ThirdWheel**, an AI sidekick that explains why a job seeker is not getting
matches and can fix their profile preferences for them.

```
kaamly/
  mobile/    Expo (React Native + TypeScript) app, the thing that goes on the Play Store
  server/    Small Node API that holds the Gemini key and powers ThirdWheel
  docs/      ROADMAP.md (path to Play Store), NAMES.md (name research)
```

## Run it

You need Node 20+.

**App**
```
cd mobile
npm install
npx expo start            # press "a" for an Android emulator/phone, or "w" for the browser
```
Easiest way to try it on your own Android phone: install **Expo Go** and scan the QR code.

**Install on your own phone without Expo Go (APK)**
```
cd mobile
npx eas-cli@latest login          # free Expo account; you type your own password
npx eas-cli@latest build -p android --profile preview
```
It builds in Expo's cloud (about 15 minutes) and gives a link to an installable `.apk`. The phone needs no Wi-Fi
tricks. An APK made like this has no server unless you deploy one and build with `EXPO_PUBLIC_API_URL=https://your-server`;
without a server the app still works (built-in ThirdWheel, demo jobs), but real jobs and downloadable languages need it.

**ThirdWheel server (optional, the app works without it)**
```
cd server
npm install
copy .env.example .env    # then put your key in GEMINI_API_KEY (get one from Google AI Studio)
npm run dev
```
No key yet? `npm run dev:fake` starts the same API with a canned "AI" so you can see the AI screens.

Tell the app where the server is with `EXPO_PUBLIC_API_URL` (for example `http://192.168.1.20:8787` for a
phone on your Wi-Fi). The Android emulator reaches your PC at `http://10.0.2.2:8787`, which is the default
in `mobile/app.json`. **If the server is unreachable or has no key, ThirdWheel still works** using built-in
text; only the AI-written sentences are missing.

## Tests

```
cd mobile && npm test && npm run typecheck     # 145 tests: pay maths, diagnosis, fixes, matching odds, skill tests, countries, translations
cd server && npm test && npm run typecheck     # 52 tests: validation, prompt-injection, rate limit, errors, on-demand translation, real-job sources and cache
```

## Real job postings from other sites

Real jobs carry a green **Real job** badge and are shown first; the fictional sample jobs are labelled **Demo** and
come after. A "Real jobs only" chip hides the demo ones, and a **Report** button on a real job hides it (reports
are saved on the phone for now; sending them to a server is still to do).


Besides jobs posted inside the app, the deck shows **real postings from outside job sites**, each marked "via
<source>" with a link to the original. The server fetches them on a timer and keeps a cache (a few requests a
day per source), and phones read only our cache, so nobody hammers the job sites and the list stays fresh.

- **Works now, no key:** Remotive, Arbeitnow, Remote OK, Jobicy (tested live; mostly remote and tech jobs, plus German jobs).
- **Needs your free key in `server/.env`:** Adzuna (covers India, UK, Spain, US...), Jooble. Written but **not run**:
  there were no keys here, so test them before relying on them.
- **Naukri, Indeed, Wellfound and LinkedIn are not used**: they have no public API and forbid scraping.
- A right swipe on one of these asks "Apply on <source>?" and opens their site. There is no match or chat,
  because no company here is behind it; your profile is not sent to them. Saved ones sit in the Matches tab.
- Pay is shown only when the posting states it; otherwise "Pay not listed".

Details, terms and a launch checklist (some sources require attribution or a licence): `docs/JOB_SOURCES.md`.

## Interest tracking, admin page and email outreach

When a candidate right-swipes a real job and taps **Open** in the dialog, the app tells our server
(`POST /api/applications`). The dialog says so first, and cancelling sends nothing. Notes:

- It records **interest**, not an application: the person still applies on the source's own website, and we cannot
  know whether they did. The emails say "showed interest" for that reason.
- The server takes the job's title, company and link from its own copy by id. A phone only supplies the
  candidate's id, name and email, so a forged request cannot invent a company.
- Records go to `server/data/applications.json` (git-ignored: it holds names and emails).
- **Admin page:** `http://localhost:8787/admin` (table of all interest, companies, "Mark as Emailed", opt-out).
  It answers only on this computer. To use it from elsewhere set `ADMIN_TOKEN` in `server/.env`. Never open it to
  the network without a token.
- **Company emails come only from you.** Job sources do not publish them, so type each company's address into
  the admin page (find it on the company's own site). Addresses sent by phones are ignored on purpose; otherwise
  anyone could make the server email any address.
- **Outreach** (`RESEND_API_KEY` in `server/.env`, free 100 a day, capped at 90): at 9 AM server time one email per
  company that has recent interest and a saved address, never twice in a day, never to opted-out companies. It
  contains counts only, no candidate details. Without a key the server logs "Email outreach disabled".
- **Before the first real send:** verify your sending domain in Resend and set `RESEND_FROM`; set
  `COMPANY_CLAIM_URL` to a page that exists; set `OUTREACH_ADDRESS` (commercial email law asks for a postal address
  and an opt-out); and read the privacy rules for the country each company is in. Sending needs a privacy policy
  that mentions this, and the Play Store data-safety form must list name and email as collected.
- Tested with a fake mail sender and against the live server; **never sent through Resend**.

## Typeface

Plus Jakarta Sans (bundled, no download) for Latin text. All text goes through `mobile/src/components/typography.tsx`,
which picks the right font file for each weight. Other scripts (Hindi, Bengali, Arabic, Chinese...) are not in that
font, so they keep the phone's own font and weight, which is what looks right for those scripts.

## Boost: proof, availability and job type

- **Work preferences.** A candidate says which kinds of work they accept (full-time, part-time, contract,
  internship) and, for part-time and contract, how many **hours per week** they can give. Pay can be entered
  hourly, monthly or yearly, and the app shows the other two as a full-time equivalent. Job posts for
  part-time and contract work carry a weekly-hours range, and matching compares the two.
- **Skill tests** (Boost tab). Five questions per field (13 fields), 30 seconds each, 60% to pass, grades
  A/B/C. Questions and answer order are shuffled every attempt, and a test is locked for an hour after you
  start it (so quitting midway does not dodge the wait). Companies see passed results as badges on the
  candidate card ("Kitchen & food · 80% · B"), can filter to **Tested only**, and tested candidates are ranked
  first. Failed attempts are never shown to employers.
- **Video intro.** A 30-second video, recorded or chosen from the gallery (max 30 MB), shown to companies
  via a "Watch video" button. **In this demo it is stored only on the device.**
- **CV / resume.** A PDF or Word file (max 5 MB) added on the Boost tab. Companies see a **View CV** button.
  **In this demo it is stored only on the device** and never uploaded, so a company on another phone cannot
  open it yet; a real launch needs private file storage with expiring links. Demo candidates show a
  clearly-labelled "Demo CV" notice instead of a file.
- **Profile strength** is a simple explainable score: basics 30, passed test 20, video 15, CV 15, bio 10,
  three skills 10. ThirdWheel also lists exactly which proof is missing (test, video, CV).
- **Experience** is entered as years **and** months; matching uses the total.

## Countries, languages, photos and demo data

- **Photos.** Anyone (job seeker or company) can add an optional photo or logo. Everyone else sees it only
  **blurred, with a lock**, until the two sides match; after a match it is sharp in the match list, the chat
  and the match screen. You always see your own photo sharp. **The blur is applied on the phone.** A real launch
  must have the server send a blurred copy until a match (otherwise someone inspecting network traffic could
  fetch the sharp original), plus photo moderation. In this demo photos never leave the device.
- **Countries:** every country in the world (about 195) in a searchable picker, each with its local currency.
  City quick-pick chips exist for about 25 countries; elsewhere people type their city. Currency symbols
  and country names come from the phone's own `Intl` data, not yet verified on a real Android device.
- **Languages: about 130** (roughly everything Google Translate supports, including Swahili, Zulu, Quechua,
  Maori, Arabic, Urdu, Hebrew...). There are about 7,000 languages in the world; no translation service covers
  them all, so thousands of small languages are not possible yet.
  - Built in and offline: English, Spanish, Hindi, French, Portuguese, Bengali, Marathi.
  - **Every other language downloads the first time someone picks it** (marked "↓" in the list): the app asks
    our server, the server translates the app's own text with Gemini once and remembers it
    (`server/.cache/translations.json`), and the phone keeps it, so it is instant and works offline afterwards.
    The server only translates its fixed list of app strings (`server/src/source-strings.ts`), never text a
    user typed. Answers that lose a `{{placeholder}}` are thrown away, and a half-finished language is refused.
  - **This needs the server running with a Gemini key** (free at https://aistudio.google.com/apikey; put it in
    `server/.env`, never in chat or the app) and `EXPO_PUBLIC_API_URL` pointing at the server. Without it the
    app says it could not download and stays in the current language. The free quota is limited (roughly
    8 requests per language per first download), so on the free tier expect on the order of tens of new
    languages per day; once translated, every user gets them for free from the server's cache.
  - After you change English text run `cd mobile && npm run export-source` (a test fails if you forget).
  - You can also pre-translate languages into the app itself with `npm run translate -- ta te gu`
    (needs `$env:GEMINI_API_KEY`). **Machine translation needs a native speaker's review.**
  - Right-to-left languages (Arabic, Urdu, Hebrew, Persian...) switch the text direction; on a phone the
    mirrored layout appears **after the app is restarted**, and layouts have not been polished or tested on a device.
- **Demo data:** about 84 fictional jobs and 20 fictional candidates, so the decks are never empty. To remove
  them all, set `DEMO_DATA = false` in `mobile/src/config.ts`.
- **Brand:** logo and the ThirdWheel mascot are SVG in `mobile/src/brand/svg.js`; the icon PNGs in
  `mobile/assets` are rendered from them. A professional designer should redo them before launch.

## How ThirdWheel works (important design choices)

- **The diagnosis is plain code, not AI.** `mobile/src/core/logic.ts` compares the user's profile with the
  jobs on offer and produces findings (pay too high, search area too small, bio too thin, overqualified...).
  The AI only *phrases* things; it never decides what is wrong and never changes data.
- **"Fix it for me" only edits preferences and wording**: expected pay, search area, extra job categories,
  and a bio assembled from facts the user already entered. It **never changes experience or skills**, so it
  cannot invent qualifications. Every fix is shown with before and after and can be undone.
- **Privacy:** the AI receives a numeric summary of the profile (no name, no email, no bio text).
  Free text the user types into the chat is sent as written.
- **No API key needed.** The diagnosis, the fixes, the undo and the pay advice are plain code. Without a key (or
  without the server, or offline) ThirdWheel's chat switches to a simple mode that says so once and answers from
  the real diagnosis: pay, search area, proof, "why no matches", and kind words first when someone is struggling.
  It spots topics by keyword (English plus each language's own word list), so it is less chatty than the AI and
  can miss an unusual question; it then gives the biggest real problems instead of guessing. A key only adds
  more natural wording.
- **The Gemini key lives only on the server.** Never put it in the app: anything inside an app can be
  extracted.

## What is real and what is a demo

| Area | Status |
|---|---|
| Screens, swiping (drag and buttons), match animation, chat UI, ThirdWheel flow | Working, tested in a real browser |
| Accounts, profiles, jobs, matches, messages | **Stored only on the device** (a stand-in for a backend). Sign-up shows an amber banner saying so; switch it off with `LOCAL_ACCOUNTS` in `src/config.ts` once a backend exists |
| Candidate onboarding | Four short steps with a progress bar (role, place, experience and pay, about you). Only role and city are required (a candidate can pick up to 6 cities, the first is the main one; companies and job posts take one); photos save as soon as they are picked, with no crop screen; "Skip for now" appears from step 3 and goes straight to the feed. Checked in a desktop browser, not on a phone. Company onboarding is still one form |
| Sign-in options | Email + password only. **No Google/Apple login yet** (needs OAuth setup and a backend, see roadmap) |
| The companies and candidates in the decks | **Fictional**; they "like back" at random so matches can be demoed |
| Skill tests | Work and are scored, but run **on the device with the answers inside the app**, so scores are a guide, **not tamper-proof or "verified"**. Real verification needs server-side grading |
| Intro videos | Picked and played locally. **Not uploaded anywhere**, so companies on other phones cannot see them yet. The demo candidates' videos are placeholders |
| Translations | Every language is machine-written (by me or by Gemini) and needs native review. Downloaded languages were only tested with a fake translator, never with a real Gemini key |
| Profile photos | Blurred on the phone only, stored on the device only (see above) |
| Outside job postings | Remotive, Arbeitnow, Remote OK and Jobicy tested live; Adzuna and Jooble coded but **never run** (no keys). Category and country of each posting are guessed from its title and location, so some will be wrong. Terms need checking before launch (`docs/JOB_SOURCES.md`) |
| CVs | Chosen and stored on the device only (see above); opening the file was not tested on a real phone |
| Passwords | Hashed with a salt on the device. Fine for a demo, **not** acceptable for a real launch |
| Server endpoints | **No authentication yet**; only an IP rate limit. Must be fixed before going public (see roadmap) |

See `docs/ROADMAP.md` for everything between this and the Play Store.
