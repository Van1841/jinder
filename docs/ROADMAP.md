# Roadmap: from this demo to the Play Store

Honest status: the app is a working, well-tested **front end with a local stand-in for a backend**.
The items below are what stands between it and a public launch, roughly in order.

## 1. Decide the name (1 day)
See `NAMES.md`. Then change it in `mobile/src/brand.ts`, `mobile/app.json` (`name`, `slug`, `scheme`,
`android.package`, `ios.bundleIdentifier`) and regenerate the icon. **The Android package id
(`com.jinderjobs.app`) can never change after the first Play Store upload**, so settle it first.

## 2. Real backend (the biggest piece)
Today accounts, profiles, jobs, swipes, matches and chat are saved only on the phone. Needed:
- **Authentication**: use a managed service (Firebase Auth, Supabase Auth, or similar) rather than writing
  your own. Email + password at minimum; consider phone-number login, which suits blue-collar users.
- **Social login (Google, Apple) is NOT built.** It needs: Google OAuth client IDs (Android + web), an Apple
  developer account (Sign in with Apple is *required* by Apple if you ship on iOS with any other social
  login), and the backend verifying the provider's token. It belongs with the auth service above, so do it
  there (Firebase/Supabase both support it) instead of wiring it into the on-device demo accounts.
- **Password rules + reset**: sign-up currently says "at least 6 characters" and nothing more. A real
  backend needs a policy, a "forgot password" email flow and rate limiting on login.
- When the backend exists, set `LOCAL_ACCOUNTS = false` in `mobile/src/config.ts` to remove the amber
  "Demo build: saved only on this phone" banner from sign-up.
- **Database + rules**: users, profiles, jobs, swipes, matches, messages. Matching must happen **on the
  server**, never in the app (a client can lie).
- **Real chat + push notifications** (match found, new message).
- **Remove or clearly label the fictional demo companies/candidates** before launch. Showing fake
  employers to real job seekers is misleading.
- **Employer verification and job moderation.** Job apps attract scams; plan for reporting, blocking,
  and removing fake listings.

### Skill tests: make the scores trustworthy
Today the question bank and answer key ship inside the app, so anyone determined can read them. To call a
score "verified":
- Serve questions from the server **without** the answers, and grade on the server. Keep timing server-side.
- Grow the bank well beyond 5 questions per field and rotate questions, so retakes are not identical.
  Get each field's questions reviewed by someone who works in it (the current ones are generic safety and
  customer-service basics, not trade qualifications).
- Be clear in the UI that these are in-app assessments, not licences. Never imply a food-hygiene, electrical
  or care certificate. Where law requires a certificate, check it separately.
- Consider fairness: timed multiple-choice favours fluent readers. Offer more time and accessibility options,
  and review pass rates by language for bias.

### Intro videos: storage, safety and privacy
Videos are personal data and often show a face. Needed before real users upload any:
- Upload to object storage (signed URLs, size and duration limits enforced **server-side**, transcoding to a
  small streaming format) and delete the file when a user removes it or deletes their account.
- **Moderation**: automated scanning plus user reporting and blocking. Apps that host user-generated content
  face stricter Play policy and legal duties (including for child-safety material). Verify the current Play
  "user-generated content" requirements.
- Consent that says exactly who can watch it (only companies the candidate matched with, not the public).
- Discrimination risk: a face and voice reveal traits employers must not use. Consider letting candidates
  share video only after a match, and never run automated face or voice analysis on it.
- Declare video and audio collection in the Play **Data safety** form; camera, microphone and gallery
  permission text is already set in `mobile/app.json`.

### Outside job postings
- Try Adzuna and Jooble with real keys (never run so far) and read each source's current terms; see
  `docs/JOB_SOURCES.md`. Some need a licence or written agreement for an app that has users, and Remotive
  forbids showing its jobs to collect sign-ups.
- Add Adzuna's logo next to its jobs, a "Report this job" action, and a way to remove scam listings.
- Host the server so the job cache refreshes all day. Consider a paid or partner feed for Naukri/Indeed-style
  coverage, or invite companies to post directly (the only jobs that can really match and chat).
- Improve the category and country guesses (they come from titles and location text).

## 3. Lock down the ThirdWheel server
- Endpoints currently have **no authentication**, so anyone who finds the URL can spend your Gemini quota.
  Require a signed-in user token (from step 2) on every request, and add per-user limits plus a daily
  spend cap in Google Cloud.
- Deploy it (Cloud Run, Fly.io, Render...) over HTTPS and set `EXPO_PUBLIC_API_URL`.
- Pick the model name from Google AI Studio's current list (they change often). `GEMINI_MODEL` is an
  environment variable for this reason.
- Test with a real key. **The Gemini call itself has never been run in this project** (no key was
  available); only the surrounding code is tested, using a fake model.

## 4. Privacy, safety and policy (do not skip; Play can reject or remove apps over these)
- Privacy policy at a public URL, and an accurate **Data safety** form in Play Console.
- **Account deletion**: Play requires an in-app way to delete the account and data, plus a web link.
- Legal basis for processing: UK GDPR / EU GDPR (UK and Spain users) and India's DPDP Act. Consent
  screen before the AI features send anything to Gemini. Check what Google's API terms say about your
  users' data and about minors; restrict the app to adults (18+).
- **Generative-AI rules**: Google Play has policy for apps that include generative AI (typically: in-app
  way for users to report offensive AI output, and safeguards). ThirdWheel already has a "Report this reply"
  button, but **read the current Play AI-generated-content policy** and confirm what is required. This
  has not been verified here.
- Safety review of ThirdWheel's behaviour with distressed users: the system prompt tells it to point to
  human help, but test this with real conversations.
- Content rating questionnaire; a support email address.

## 5. Quality
- Test on **real Android phones** (low-end ones too). So far it was tested in a desktop browser plus a
  successful Android bundle build, never on a device or emulator.
- Have **native speakers review every language** you launch with. All are machine-written. Deploy the
  server (with a Gemini key) so on-demand language downloads work for everyone, and decide which languages to
  pre-bundle for offline use (`npm run translate`). Right-to-left languages work for text but the mirrored
  layout needs polish and device testing.
- **Photos:** serve a blurred copy from the server until a match (the blur is currently only on the phone),
  add upload to private storage and image moderation (nudity, minors, faces of others), and let users report photos.
- Store **CVs and videos** in private cloud storage (expiring links, virus scan, size limits). Today they
  exist only on the device that added them.
- Test currency symbols, country names and the CV picker on **real Android phones** (they rely on the
  phone's own `Intl` data and file picker).
- Have a designer redo the logo, mascot and icon (`mobile/src/brand/svg.js`, `mobile/assets`). Mine are
  generated SVG artwork, good for a demo, not a finished brand.
- Accessibility pass (screen reader labels exist on buttons; verify on TalkBack), font scaling, dark mode only.
- Swipe is also available as buttons (✕ / ✓) for people who cannot drag.

## 6. Play Console and release
1. Create a Google Play developer account (one-time registration fee).
2. **New personal accounts created after 13 Nov 2023 must run a closed test with at least 12 testers,
   opted in for 14 continuous days, before applying for production access** (per Google's Play Console
   help page). Organization accounts are generally exempt but need verification such as a D-U-N-S number.
   Plan for roughly two extra weeks.
3. Build: `cd mobile && npx eas-cli@latest build -p android --profile production` (produces an `.aab`).
   First run asks you to log in to an Expo account and create signing credentials. Use the `preview`
   profile for an installable `.apk` to test with friends.
4. Submit with `eas submit` or upload the `.aab` in Play Console. Fill in the store listing: title,
   short and full description in each language, screenshots, feature graphic.
5. Staged rollout (e.g. 10% first) and watch crash reports.

## 7. Later ideas
- Anti-ghosting: employers must reply within N days or their response score drops (the strongest
  differentiator from earlier "Tinder for jobs" apps, which mostly failed on matching quality).
- ThirdWheel for employers (explain why a job posting gets no interest).
- Salary-range "handshake" matching, daily swipe limits, verified-live listings.
- More countries, currencies and languages.
