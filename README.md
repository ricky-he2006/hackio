# Disco

**Stress less, party more.** A mobile-first friend recommendation and private group-planning app, with a four-phone presentation view.

## Run it

Requires **Node.js 22.13+** (Node 24 recommended). There are no third-party runtime packages to install.

```sh
npm start
```

On this Windows machine, where Node is not on PATH:
```powershell
.\start.ps1
```

- Mobile app: <http://127.0.0.1:3000>
- Four-user demo: <http://127.0.0.1:3000/demo>
- Usernames: `ricky`, `aditya`, `arnav`, `daniel`
- Initial demo password for all four: `disco2026`

In the demo toolbar, enter the password once and choose **Log in all four**. Each phone authenticates separately. The toolbar receives neither private context nor session tokens. Click a phone’s header to highlight it. The story buttons change presentation captions; they do not fabricate activity.

Data persists in `data/disco.sqlite` between restarts. The database and `.env` are ignored by Git. Share source and `data/seed.json`; each teammate gets an independent database on first run. To start a separate rehearsal without changing your main database, set `DB_PATH=data/rehearsal.sqlite` before launching.

## iOS app and v1 API

The v1 app lives in `apps/mobile` (Expo / React Native, iOS first) and talks to the API in `server/` (TypeScript on Node). Everything is stored in Supabase Postgres, with Row Level Security on every table. The plan and current state are in [docs/PLAN.md](docs/PLAN.md) and [docs/STATUS.md](docs/STATUS.md); product rules and the decisions made along the way are in [docs/DECISIONS.md](docs/DECISIONS.md).

### Setup (local)

Needs Node 22.18+, Docker (or OrbStack), the [Supabase CLI](https://supabase.com/docs/guides/local-development), and Xcode for the iOS build.

```sh
supabase start                       # local Postgres, Auth, Studio; applies supabase/migrations
supabase status -o env               # API_URL, DB_URL, SECRET_KEY, PUBLISHABLE_KEY for the next step
cp .env.example .env                 # fill in the "Required locally" variables below

cd server && npm install
npm run seed                         # demo data (local only); `npm run seed -- --reset` starts over
npm run dev                          # API on PORT (3001), restarts on changes

cd ../apps/mobile && npm install     # then create apps/mobile/.env.local (below)
npm run ios                          # builds the dev client and opens the iOS Simulator
```

`apps/mobile/.env.local` (gitignored):

```sh
EXPO_PUBLIC_API_URL=http://127.0.0.1:3001
EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<PUBLISHABLE_KEY from supabase status>
EXPO_PUBLIC_DEV_EMAIL_LOGIN=1        # development only: demo email sign-in
```

**Demo data.** The seed creates 36 people (4 you can sign in as, the rest fictional and unable to sign in), places, and takes. On top of that:
- Ricky, Aditya and Arnav get companions wearing items, three weeks of habit check-ins (replayed through the real rewards code, so their coins, streaks, bars, rewards and achievements are genuine), welcome coins, a reward waiting, and a first taste file.
- Ricky hosts a confirmed dinner this Saturday, and Aditya has a proposal waiting for approval.
- Daniel starts fresh, to show onboarding.

Sign in on the login screen's demo section with `DEMO_PASSWORD`. Running the API while re-seeding isn't safe: stop it first, since it writes its in-memory state back.

**Checks.** `supabase test db` (Row Level Security), `cd server && npm run check` (set `TEST_DATABASE_URL` for the Postgres tests: rewards, notifications, account deletion), `cd apps/mobile && npm run check`.

### Environment variables

All live in the root `.env` (described line by line in `.env.example`), except the `EXPO_PUBLIC_` ones, which go in `apps/mobile/.env.local`. Never put a secret in an `EXPO_PUBLIC_` variable: those are bundled into the app.

| Variable | Needed for | Notes |
|---|---|---|
| `PORT`, `HOST` | API | 3001 for the v1 API locally |
| `SUPABASE_URL` | API, seed | Required. Local: `http://127.0.0.1:54321` |
| `DATABASE_URL` | API, seed | Required. Server-only (bypasses RLS) |
| `SUPABASE_SECRET_KEY` | Seed, account deletion | Required. Server-only |
| `SUPABASE_JWT_SECRET` | Legacy projects only | Leave empty; sessions are checked against the project's JWKS |
| `TEST_DATABASE_URL` | Tests | The local `DATABASE_URL`, to run the Postgres tests |
| `DEMO_PASSWORD` | Seed | Password for the four demo accounts |
| `TASTE_KEY` | Taste, calendars | Required. 32 random bytes, base64; encrypts taste files and OAuth tokens |
| `AGENT_PROVIDER`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `NVIDIA_API_KEY`, `NVIDIA_MODEL`, `ENABLE_WEB_SEARCH` | Companion and agents | Optional. `local` runs deterministic agents with no model |
| `GOOGLE_MAPS_EMBED_KEY`, `GOOGLE_PLACES_KEY` | Place pages | Optional |
| `ALLOWED_HOSTS`, `ALLOWED_ORIGINS`, `PUBLIC_URL` | Deployment | Hostnames served, dev web origins, public base URL for guest RSVP links |
| `SUPABASE_AUTH_EXTERNAL_APPLE_CLIENT_ID`, `_SECRET` | Sign in with Apple | Also needs `APPLE_TEAM_ID` at build time |
| `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID`, `_SECRET` | Sign in with Google | Scopes: openid, email, profile |
| `PINTEREST_CLIENT_ID`, `_SECRET`, `_REDIRECT_URI`, `PINTEREST_READ_SECRET` | Taste from Pinterest | Read-only scopes |
| `LASTFM_ENABLED` | Last.fm stub | Leave off |
| `GOOGLE_CALENDAR_CLIENT_ID`, `_SECRET`, `_REDIRECT_URI`, `GOOGLE_CALENDAR_WEBHOOK_URL` | Google Calendar | Scopes: calendar.events and calendar.freebusy only |
| `EXPO_ACCESS_TOKEN` | Push | Optional; only with Expo's enhanced push security |
| `APPLE_TEAM_ID` | App build | Signing: Apple sign-in, push, share extension |
| `EAS_PROJECT_ID` | App build | Expo push tokens are issued for it |
| `SHARE_EXTENSION` | App build | `1` includes the share extension in unsigned simulator builds; set for `expo prebuild` and `expo start` |
| `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | App | Public values only |
| `EXPO_PUBLIC_DEV_EMAIL_LOGIN` | App, development | Demo email sign-in; never in a release build |
| `DATA_KEY` | Original web app only | |

### What needs real accounts

Without credentials, everything runs locally with the demo sign-in. These need accounts and a signed build to test for real: Sign in with Apple and Google, Pinterest, Google Calendar (OAuth and change notifications), push delivery to a device, and the share extension on a phone. See [docs/STATUS.md](docs/STATUS.md).

The original web app below still runs from the repo root (`npm start`) until the v1 cut-over is finished.

## Connect real models and web lookup

Copy `.env.example` to `.env` and set the provider and keys locally. Never commit keys.

### Google AI Studio / Gemini

```dotenv
AGENT_PROVIDER=gemini
GEMINI_API_KEY=your-key
GEMINI_MODEL=gemini-3.8-flash
ENABLE_WEB_SEARCH=true
```

The model name is configurable; use one available to your account. Gemini interprets chat and evaluates each person’s proposal using only their own context. Google Search grounding retrieves public restaurant facts when requested and when plans are made. No private context is included in the search query. Results are cached for 15 minutes per venue/date/time, with source links and unknown values kept explicit.

### NVIDIA

```dotenv
AGENT_PROVIDER=nvidia
NVIDIA_API_KEY=your-key
NVIDIA_MODEL=nvidia/nemotron-3.5-lightning-30b-a3b
```

NVIDIA supplies the personal-agent model through its chat-completions API. Web search is a separate capability: the current search adapter uses Gemini grounding and therefore also needs a Gemini key plus `ENABLE_WEB_SEARCH=true`. NVIDIA inference alone does not supply a browser.

Restart after editing `.env`. Model and search quotas/pricing depend on your account; no claim of unlimited or universally free service is made. No external provider requests were tested without your keys.

Official integration references: [Gemini generateContent](https://ai.google.dev/api/generate-content), [Google Search grounding](https://ai.google.dev/gemini-api/docs/generate-content/google-search), [NVIDIA LLM API](https://docs.api.nvidia.com/nim/reference/llm-apis).

### Local mode

With no provider key, the app runs **clearly labeled local demo agents**. These use deterministic constraint checks and a limited chat parser. This supports testing the complete app without API costs, but is not an LLM. Real model failures fall back to local checks and are labeled in the plan. Web details remain unverified when search is unavailable.

## What works

- Four password-protected prepared accounts with hashed passwords and expiring server-side sessions.
- Separate private budgets, dietary requirements, interests, recurring availability, energy, and preferences.
- Chat-based temporary constraints and explicit consent before long-term memory; view/forget memory through chat.
- Recommendations grounded in friends’ stored quotes; only the current person’s graph is queried.
- Ratings and reviews from chat or a form; rankings recompute live for connected friends.
- Restaurant catalog, item details, source links, saved “Want to try” items, activity feed, likes, friends and friend requests.
- Additional music, movie/TV, book, and product items can be entered and reviewed. The supplied dataset is primarily venues.
- Host-chosen groups, candidate restaurants, an optional second activity, bounded three-round negotiation, live status, host approval, invitations, RSVP, renegotiation, change summaries, and reconfirmations.
- Declines, no-solution cases, stale approval, changed constraints, expired invites, and interrupted negotiation are handled explicitly.
- Simulated booking confirmation and downloadable `.ics` event after everyone accepts. No actual restaurant booking, payment, or calendar sync occurs.
- All 18 screens from `App Mockups.html`: chat recommendations, chat-started plans with a live “rounding up your party” card, working it out, approval sheet, invite, plan changed (including “keep the original time without them”), feed with comments and want-to-try activity, place pages with friend tag counts, log it, profile lists by category, adventures with status stickers, adventure details, friends (accept/decline), add friends with an invite link and QR code, welcome, quick rate (answers become rough ratings), want-to-try match cards with a shared free-time conclusion, and rate the night.
- Onboarding imports (music, maps, streaming) are demo toggles only; nothing is imported. Contacts are not read.
- Four independent mobile sessions displayed together, with live updates through authenticated server-sent events.
- Opt-in proactive shared-venue suggestions: connected friends can independently save the same venue, receive privacy-safe interest prompts, consent independently, and hand the resulting opportunity to the existing bounded negotiation and approval flow.

### Proactive planning

Proactive planning is off by default. In **Settings**, a user must enable suggestions and explicitly allow saved-place interest to be shared. The initial prompt never names the other people or reveals their saved places. Quiet hours and the default one-suggestion-per-day limit are enforced by the server.

The core endpoints are authenticated:

- `POST /api/proactive/settings` — update opt-in and sharing controls.
- `POST /api/proactive/respond` — accept, defer, or decline one interest check.
- `POST /api/proactive/start` — start the existing planning negotiation after every eligible participant consents; only the first consenting organizer may start it.

Opportunity records, participant consent, typed coordination messages, and notification metadata are persisted inside the encrypted state store. Other triggers (similar interests, events, and group bucket lists) remain intentionally deferred.

## Privacy boundary

See [docs/SECURITY.md](docs/SECURITY.md) for protections and known limits.

`Engine.state()` and `planView()` enumerate public fields. Another user’s context, personal chat, memories, password hash, and plan overrides never serialize into your response. The shared negotiation log accepts fixed message types and phrases, not model-generated prose. The host sees an alternative time or “a cheaper option is needed,” never another person’s exact spending limit or private reason.

- **Model inputs are allow-listed.** A person’s model gets only the fields it reasons over from their own context (budget, hours, days, diet, preferences, interests, energy). Saved-memory history, raw web text, rendered search HTML, and URLs are not sent.
- **Nothing publishes from chat without consent.** When you mention a place you liked, your agent suggests a review; you write the note and post it. Your chat message is never used as the quote.
- **Strict diets need evidence.** A strict diet (e.g. “halal”, not “halal preferred”) passes when a well-rated review the person can see is tagged with it, or when a web source claims it. A web-only pass gets a private “check with the restaurant” note from that person’s own agent; the group is never told anyone’s diet.
- **Untrusted text is kept out of instructions.** User-added items’ names never reach web search or the chat model, and listed venues enter the search prompt as a labelled data block.
- **Shared free time is coarse.** “It’s a match” cards say “Both free Saturday evening”, never the exact overlap, which would reveal a friend’s private hours.
- **Inference protections:** other agents’ individual verdicts stay private, proposed allowances round down in $5 steps, and negotiations are capped per friend per day. Group outcomes still reveal some information; see the security document for limits.

The application server stores the contexts and is trusted infrastructure; this is logical per-agent access separation, not end-to-end encryption or isolated model processes. The local demo is bound to loopback by default. Production rollout would need HTTPS, deployment configuration, account management, stronger operational controls, and a proper database migration strategy.

## Data provenance

`scripts/import_seed.py` reads the supplied workbook without changing it. `data/seed.json` contains its 20 sheets, including four main people, 32 fictional secondary people, 308 synthetic opinions, 112 network edges, and 4,251 OSM places plus 90 starter venue rows. Duplicate venue listings from different sources retain their original identifiers.

Synthetic reviews are labeled throughout the UI. The original sentiment-only rows receive explicitly described derived taste scores. With `GOOGLE_PLACES_KEY`, chat, place, and match cards show the venue’s Google Places photo (credited to its photographer); without it they show an OpenStreetMap map snippet. Feed review cards keep a placeholder until reviewers can upload their own photos. Hours and prices are not fabricated. A plan’s **proposed meal allowance is not a restaurant price**.

OpenStreetMap data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under ODbL; source links are retained with each listing, and the app credits OSM on the profile screen. Venue photos, street addresses for OSM venues without one, and the place-page map come from Google Maps Platform and are shown with Google’s attribution.

## Tests

```sh
npm test
npm run check
```

Tests cover authentication, the full plan lifecycle, authorization, privacy projection, approval gating, reconfirmation, hard dietary checks, memory consent, ranking updates, expired invitations, static-file isolation, and origin checks. HTTP tests open an ephemeral loopback server.

## Structure

| File | Responsibility |
| --- | --- |
| `server.mjs` | HTTP routes, authentication, SSE, static files, calendar export |
| `lib/data.mjs` | Workbook normalization, SQLite persistence, sessions |
| `lib/engine.mjs` | Recommendations, private agent evaluation, plans, memory, chat |
| `lib/providers.mjs` | Gemini/NVIDIA model adapters and grounded web lookup |
| `public/app.js` | Mobile screens, view stack, and interactions |
| `public/styles.css` | Disco’s party-flyer design system (tokens taken from `App Mockups.html`) |
| `public/qr.js` | Small QR encoder for invite links |
| `public/fonts/` | Self-hosted Bricolage Grotesque, Hanken Grotesk, and Caveat (SIL OFL; see `OFL.txt`) |
| `public/demo.*` | Four-phone demonstration layout |
| `tests/flow.test.mjs` | Core behavioral and privacy checks |

See `docs/DEMO.md` for the short presentation path and `docs/TEAM.md` for work ownership and API contracts.
