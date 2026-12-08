<p align="center">
  <img src="docs/screenshots/banner.png" alt="Jinder Jobs: swipe-based job search, live on Google Play" width="100%">
</p>

<p align="center">
  <img alt="Live on Google Play" src="https://img.shields.io/badge/Google%20Play-Live-34A853?logo=googleplay&logoColor=white">
  <img alt="Expo" src="https://img.shields.io/badge/Expo-React%20Native-000020?logo=expo&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white">
  <img alt="Node.js" src="https://img.shields.io/badge/Node.js-Express-339933?logo=nodedotjs&logoColor=white">
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white">
</p>

**Jinder Jobs** is a swipe-based job app for every kind of work: chefs, drivers, electricians, carers,
cleaners, retail, offices, tech and more. One app, two sides: job seekers and companies.
**It is live on the Google Play Store.**

## Find work by swiping

| Welcome | Job feed | Filters |
|:---:|:---:|:---:|
| <img src="docs/screenshots/welcome.png" width="260" alt="Welcome screen"> | <img src="docs/screenshots/discover.png" width="260" alt="Job card in the feed"> | <img src="docs/screenshots/filters.png" width="260" alt="Filter sheet"> |

- Real job postings from Jooble, Remotive, Arbeitnow, Remote OK and Jobicy, each linking to the original
- 13 job categories, with filters for type, country and remote work
- Search your city, your country or anywhere

## A profile in four short steps

| Your work | Your place | Experience and pay |
|:---:|:---:|:---:|
| <img src="docs/screenshots/onboarding-work.png" width="260" alt="Choose a kind of work"> | <img src="docs/screenshots/onboarding-place.png" width="260" alt="Choose country and cities"> | <img src="docs/screenshots/onboarding-pay.png" width="260" alt="Experience and expected pay"> |

## Stand out

| Boost your profile | Skill tests | ThirdWheel |
|:---:|:---:|:---:|
| <img src="docs/screenshots/boost.png" width="260" alt="Profile strength, video intro and CV"> | <img src="docs/screenshots/skill-test.png" width="260" alt="Timed skill test question"> | <img src="docs/screenshots/thirdwheel.png" width="260" alt="ThirdWheel assistant"> |

- **Skill tests:** five timed questions per field, with a grade badge when you pass
- **Video intro and CV:** add proof to your profile
- **ThirdWheel:** an assistant that explains why you are not getting matches and suggests fixes

## For companies, and for everyone

| Post a job | Your profile | Skills and photo |
|:---:|:---:|:---:|
| <img src="docs/screenshots/post-job.png" width="260" alt="Job posting form"> | <img src="docs/screenshots/profile.png" width="260" alt="Profile screen"> | <img src="docs/screenshots/about-you.png" width="260" alt="Skills, photo and bio"> |

- Photos stay blurred until both sides match
- English, Spanish, Hindi, French, Portuguese, Bengali and Marathi built in; many more download on demand

<sub>Screenshots are from the web build of the app, using a made-up demo profile.</sub>

## How it is built

```
mobile/    Expo (React Native + TypeScript) app
server/    Node + Express API: job feeds, accounts, ThirdWheel (Gemini)
docs/      development notes, job sources, roadmap
```

## Run it locally

You need Node 20+.

```bash
# app
cd mobile
npm install
npx expo start        # "a" for Android, "w" for the browser

# server (optional)
cd server
npm install
cp .env.example .env  # add your own API keys here
npm run dev
```

Tests: `npm test && npm run typecheck` in both `mobile/` and `server/`.

More detail, including current limitations: [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).
