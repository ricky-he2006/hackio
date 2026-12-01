# Disco v1 — Expansion plan

Goal: turn Disco from a planning-with-friends web app into a daily-life iOS app (Expo / React Native) built around a named companion, while keeping the current look. Product rules live in [DECISIONS.md](DECISIONS.md); approved screen designs live in [mocks/](mocks/SCREENS.md).

## 1. What exists today

| Area | Today | Files |
| --- | --- | --- |
| Frontend | Browser-native ES modules, no build step, hand-written view stack. ~30 screens: welcome, quick rate, chat, chats/thread, feed, place, log/rate, catalog, add item, profile, friend profile, friends, add friends, adventures (list + `calendarView`), adventure draft, working/approve/invite/changed/change/details, facts, notifications, settings, invite preview, login. | `public/app.js`, `public/styles.css`, `public/fonts/` |
| Styling | Plain CSS with design tokens on `:root` (no Tailwind). 2px ink borders, hard offset shadows, tilted stickers. Fonts self-hosted: Bricolage Grotesque, Hanken Grotesk, Caveat. | `public/styles.css` |
| Backend | Zero-dependency Node 22 HTTP server; bearer-token sessions (scrypt passwords, hashed tokens); SSE revision pings; strict origin/host checks. | `server.mjs` |
| Persistence | `node:sqlite`, but the whole app state is **one AES-256-GCM-sealed JSON blob**. No relational tables. | `lib/data.mjs` |
| Agent / LLM | `Engine` class: recommendations from friends' quotes, private per-agent constraint evaluation, bounded 3-round negotiation, typed coordination messages, memory with consent, proactive shared-venue suggestions, a private "Disco" busy calendar with double-booking protection. Providers: Gemini / NVIDIA / deterministic local fallback. | `lib/engine.mjs`, `lib/providers.mjs` |
| Data | Seed workbook → `data/seed.json` (4 main + 32 fictional users, 308 synthetic opinions, 4,251 OSM places). | `data/`, `scripts/import_seed.py` |
| Tests | `node --test`: auth, plan lifecycle, privacy projection, security, UI string checks. CI runs `npm run check` + gitleaks. | `tests/`, `.github/workflows/ci.yml` |

### Reusable as-is or nearly so
- **Engine logic** (recommendation ranking, private evaluation, negotiation state machine `drafting → negotiating → awaiting_approval → invited → confirmed`, allowance rounding, diet evidence rules, coarse free-time phrasing). This is the "original Disco core" and is ported, not rewritten.
- **Privacy rules** already match v1 intent: other users' context never serializes; companion-to-companion messages are already fixed typed codes, not prose.
- **Provider abstraction** in `lib/providers.mjs` → becomes the `strong`/`fast` LLM wrapper.
- **Design tokens** in `styles.css` → become `app/theme.ts`.
- **Fonts** (`.woff2` here; we'll ship the `.ttf` equivalents of the same OFL families for `expo-font`).
- **Seed data** → feeds the Phase 8 seed script.

### What does not carry over
- The single encrypted JSON blob cannot support Row Level Security, Realtime, or per-table migrations.
- Password accounts → replaced by Sign in with Apple / Google.
- DOM view stack → replaced by Expo Router screens.

## 2. Backend mapping (decision)

**Keep the engine, replace the storage.** The existing server is working and well-tested, but its storage model is incompatible with the required RLS-enforced visibility rules. So:

| Concern | v1 home | Why |
| --- | --- | --- |
| Auth | Supabase Auth (Apple + Google providers) | Required providers; issues JWTs that RLS understands. |
| Data | Supabase Postgres, SQL migrations in `supabase/migrations/`, RLS on every table | Visibility table in DECISIONS.md must be enforced in the database. |
| Files | Supabase Storage (review photos, avatar backgrounds, item art catalog) | Remote catalog so new items ship without an app update. |
| Live updates | Supabase Realtime (replaces SSE) | Same "revision ping" model, now per-row. |
| API + agent | `server/` — the existing Node engine ported to TypeScript, running as a small Node service (Hono) that verifies the Supabase JWT and uses a service-role client only inside narrowly scoped functions (coins, achievements, holds) | The engine is too large and stateful for a clean Edge Function split; one Node service is simpler to test and keeps the current test suite meaningful. Thin Edge Functions only where Supabase requires them (e.g. webhooks if hosted there). |
| Durable workflows | Inngest functions in `server/inngest/` | Invite → wait days → respond → confirm flows, biweekly taste rewrite, polling, digests. |
| LLM | `server/llm/` with `strong` / `fast` tiers; model names + keys from env; Gemini / NVIDIA / Anthropic / local adapters | Provider-agnostic, as required. |

The web app (`public/`, `server.mjs`, `lib/`) stays in the repo and keeps passing its tests until Phase 2 cuts the mobile app over to the new backend; it is removed (or archived to `legacy/`) in Phase 8.

### Target layout
```
apps/mobile/            Expo Router app (TypeScript, dev build)
  app/                  routes: (onboarding)/, (tabs)/chat|feed|adventures|you, hold/[id], shop, reward, check-in
  src/theme.ts          all colors, spacing, radii, shadows, type sizes
  src/components/       Button, Sticker, Card, Pill, TabBar, Companion, CoinIcon, FlameIcon, SegmentedBar, ...
  ios/ShareExtension/   share-sheet target (Phase 4)
server/                 Node + TypeScript API, engine port, llm/, inngest/, integrations/
supabase/migrations/    SQL schema + RLS
packages/shared/        types shared by app and server (API contracts, companion-message schema)
```

## 3. Styling approach
The web app uses plain CSS, not Tailwind, so per the brief we **do not** use NativeWind. Styles are `StyleSheet` objects built from `src/theme.ts`. Mock values (inline `style` attributes) are copied literally into component styles. CSS `box-shadow: Npx Npx 0` (no blur) is reproduced with an offset sibling view, because iOS `shadowRadius: 0` shadows are fine but don't follow border radii reliably on Android; on iOS we use native shadow with `shadowRadius: 0, shadowOpacity: 1`.

## 4. Phase checklist

### Phase 0 — Orientation
- [x] Read `docs/mocks/SCREENS.md` and all `.dc.html` mocks
- [x] Explore repo
- [x] Write `docs/PLAN.md` and `docs/DECISIONS.md`

### Phase 1 — Port to Expo / React Native
- [x] Node 22 installed (Homebrew)
- [x] Xcode 27.2 + iOS 27.2 Simulator
- [x] Scaffold `apps/mobile` (Expo SDK 58, TypeScript, Expo Router in `src/app`, dev client)
- [x] `src/theme.ts` from `public/styles.css` tokens; fonts via `expo-font` (static per-weight / per-optical-size TTFs); icons via `react-native-svg`
- [x] Shared components (`components/ui.tsx`, `chrome.tsx`, `blocks.tsx`, `icons.tsx`)
- [x] Port every existing screen against the current Node API (temporary, until Phase 2)
- [x] Planning, recommendations, takes verified end to end in Expo's web preview at 390×844, side by side with the web app
- [x] Same verification on the iOS Simulator (iPhone 18 Pro dev build), with iOS-only fixes
- [x] Typecheck, lint, tests pass (server 128/128, mobile 4/4); CI job added

### Phase 2 — Auth + backend foundation
- [x] Local Supabase stack (OrbStack + CLI); core migration (`supabase/migrations/20261130000001_core.sql`)
- [x] Sign in with Apple + Google: implemented (native Apple with nonce; Google via system browser, PKCE, sign-in scopes only). **Not tested end to end: needs an Apple Developer team and a Google OAuth client.** Dev builds sign in the demo accounts by email.
- [x] RLS on every table, read-only policies, writes server-only; 42 pgTAP checks (`supabase/tests/database/rls.test.sql`)
- [x] Friendships, blocks (silent, both ways), reports (only what you can see), friends-of-friends suggestions; app UI for each
- [x] Engine ported to `server/` (strict TypeScript) on Postgres (`PgStore`); app cut over to Supabase sessions and the new API
- [x] Verified on the iOS Simulator: sign-in, plan negotiation and invites persisted to Postgres, RLS checked through the REST API as invited and uninvited users, block and unblock

### Phase 3 — Companion + avatar
- [x] Onboarding step 1 (`Main` mock): species, color, name (placeholder and fallback `BMO`); checked side by side with the mock on the iOS Simulator
- [x] Placeholder SVG art (port of `Companion.dc.html`), accessories + backgrounds; item catalog in the database (`items`), owned items (`user_items`), starter items on creation
- [x] Companion is the avatar friends see (profile, friends list, takes, plan invites); You header per the `You` mock; Items tab; item "how earned" sheet; equip
- [x] Companions and items are friends-only (plus people sharing a sent plan), enforced in RLS and in the API projections; companion names filtered and reportable

### Phase 4 — Taste
- [x] `taste_versions` (encrypted), `taste_signals`, `taste_sources`, `taste_state`, all server-only; view / edit / export / delete; onboarding step 2 and You › Taste built to the `TasteConnect` and `Taste` mocks and compared side by side
- [x] Letterboxd RSS (polled every 12 h) + CSV import, tested against a live public feed; Pinterest OAuth (read-only scopes, signed state, encrypted tokens) + daily polling, tested against a fake Pinterest API (**needs a Pinterest app to test for real**); iOS share extension (`expo-share-intent`), tested from Safari on the simulator
- [x] Biweekly rewrite, staggered per person, in-process scheduler with schedule in Postgres; edits always win (pinned/suppressed lines); suggestions cite a taste line ("Suggested because: …")
- [x] Last.fm stub behind `LASTFM_ENABLED` (off)

### Phase 5 — Calendar
- [x] Google Calendar OAuth (exactly calendar.events + calendar.freebusy; partial grants refused), `events.watch` with renewal a day before expiry and token-checked webhook. Tested against a fake Google API; **needs a Google OAuth client to test for real**
- [x] Apple Calendar via EventKit on the phone: dedicated "Disco" calendar, "Proposed: " prefix until confirmed; busy times uploaded without titles. Verified on the simulator (hold written to the Disco calendar, busy times uploaded)
- [x] Free/busy from connected calendars feeds every private check and `public.free_busy` (times only, friends only); tentative holds on Google follow plan state; PROPOSED card, HoldDetail, and Calendar built to the `Chat`, `HoldDetail`, and `Calendar` mocks and compared side by side
- [x] Suggested invitees (free that day by their own agent's check, plus a public reason); invites go companion to companion (each invitee gets a tentative hold); guests not on Disco get a link texted from the host's own phone and reply on a web page. Inngest not needed (DECISIONS #24)
- [x] Proposal and invitation expiry (person's setting), overlap avoidance (negotiation never proposes a clash) + conflict flags, cancellation/decline → host decides with the existing alternative suggestions

### Phase 6 — Habits + rewards
- [x] Habits (private, or shared with friends), one-tap check-ins and skips, auto check-ins from completed plans with friends; suggested habit time on the calendar (HABIT blocks); `You` and `CheckIn` mocks compared side by side
- [x] Weekly / monthly segmented bars sized to the person's targets; per-habit streaks with 2 freezes a month
- [x] `coin_ledger`: append-only (trigger), server-only writes, per-person locked transactions, idempotent award refs; fixed shop carousel (`Shop` mock); purchase and grant in one transaction (double-tap tested)
- [x] Reward picker (`Reward` mock); 8 data-driven starter achievements, Duo and Plus One paired

### Phase 7 — Notifications + safety
- [x] Expo push (server decides; app registers after an explicit Allow); daily digest at a chosen time; quiet hours (default 22:00–08:00); plan-today and opt-in habit reminders; back-off after 3 ignored; companion pushes capped at 2/day; friend invites, requests and cancellations immediate
- [x] Name filter for display names (typed and from Apple/Google sign-up); daily invite limits (friend requests, plan invitations); safety check on companion chat replies and model-written taste lines
- [x] Account deletion (typed confirmation; removes Google holds, taste data, photos, the person from everyone's state, then the auth user, cascading through every table)

### Phase 8 — Polish + verification
- [x] Side-by-side check of every mocked screen (Main, TasteConnect, Chat, Calendar, HoldDetail, You, CheckIn, Reward, Shop, Taste; Companion is the art component they all use)
- [x] Seed script (demo users, friends, companions, habits with replayed check-ins, coins through the ledger, rewards, taste files, plans)
- [x] End-to-end core loop walkthrough (proposal → approve → invite → accept → confirmed; completion covered by Postgres tests)
- [x] README with setup + env vars; `docs/STATUS.md`
