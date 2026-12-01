# Disco v1 — Status

_Last updated: Dec 1, 2026 · end of Phase 4_

## Done

### Phase 0
- `docs/PLAN.md` (what exists, backend mapping, phase checklist) and `docs/DECISIONS.md` (product decisions + implementation deviations).

### Phase 1: Expo port (`apps/mobile`)
- Expo SDK 58, React Native 0.88, TypeScript strict, Expo Router (`src/app`), dev-client build.
- **Theme:** `src/theme.ts` holds every color, radius, shadow and text style from `public/styles.css`. Hard offset shadows use RN's `boxShadow`.
- **Fonts:** the same three OFL families, converted from the web app's variable woff2 files by `scripts/make_mobile_fonts.py`: one static TTF per weight, and for Bricolage Grotesque, per optical size. `font(family, weight, size)` picks the right file. Without the optical-size instances, headings set tighter than on the web.
- **Screens ported (28):** login, welcome, quick rate, add friends, chat, chats, adventure thread, adventure draft + crew picker, feed (comments, likes, saves, filters, FAB), notifications, place, log it (slider, tags, photo upload), catalog, add item, profile (Been/Want, sort, category menu, avatar upload), settings (private context + proactive), friends, friend profile, invite preview, venue facts, adventures list + calendar (busy times), working it out, approve sheet, invite, plan changed, details (history, negotiation log, demo booking, `.ics` share), change something, rate the night.
- **Live updates:** the same SSE revision pings, read with `expo/fetch` streaming on native.
- **Verification:** at 390×844 in Expo's web preview, side by side with the existing web app (Playwright + Chrome). Welcome, quick rate, add friends, chat, feed, adventures and profile match. A scripted run covered recommendation → place → log review → plan → negotiation → approve → invites, plus settings, friends and feed, with no runtime errors.
- **Server:** opt-in `ALLOWED_ORIGINS` so the web preview can call the API in development; off by default, with tests (`tests/dev-origins.test.mjs`).
- **Checks:** server `npm test` 128/128; mobile `npm run check` (tsc + expo lint + jest) clean; CI runs both.

## iOS Simulator check
Dev build compiled and run on the iPhone 18 Pro simulator (Xcode 27.2, iOS 27.2), driven with `idb`. Checked: login, chat (send + recommendation cards), plan thread, approve sheet, send invites, plan details, feed, adventures list + calendar, profile, settings, notifications, place page, log it (rating slider). Fixes that only showed up on iOS:
- **Compact segmented control** (profile Recent/Rating) collapsed to its padding: on native, `flex: 1` overrides `flexGrow`/`flexBasis`, so compact buttons now use their own style.
- **Link arrows** (`↗`) rendered as emoji tiles; they now carry the text-presentation selector (U+FE0E).
- **Keyboard:** the tab bar rode up above the keyboard. It now hides while the keyboard is up, and bottom bars drop their home-indicator padding then. The composer on thread and draft screens (no tab bar) now clears the home indicator.
- **Rating slider:** drags measured from `pageX` (iOS reports `locationX` relative to whichever view is under the finger), and the iOS 26 full-screen back swipe is turned off on the two slider screens so rightward drags aren't stolen. Edge swipe-back still works there.

To run it yourself: `ALLOWED_ORIGINS=http://localhost:8081 npm start` (repo root), then `cd apps/mobile && npm run ios`.

### Phase 2: auth and backend
- **Database:** Supabase Postgres (local stack via OrbStack + Supabase CLI). One migration creates every core table with RLS. App users can only read, through policies matching the visibility table in DECISIONS.md; every write goes through the API. Private context, per-plan private data, server caches and media have no read policy at all. 42 pgTAP checks run as real users (`supabase test db`).
- **API (`server/`):** the engine and providers ported to strict TypeScript. `PgStore` loads the state at startup and writes only changed rows per save (round-trip tested against Postgres). Same routes as before, plus unfriend, block, unblock and report. Supabase sessions are verified against the project's signing keys (ES256 via JWKS). 118 tests: engine, HTTP, security, social, Postgres.
- **Social safety:** block (silent; ends friendship and requests both ways; hides both people from each other), remove friend, and report takes, photos, comments and names. You can only report what you can see, and reports are rate-limited. Suggestions are friends of friends only.
- **App:** signs in with Supabase. The session lives in the Keychain (chunked, since a session can exceed the Keychain's 2 KB limit), and the live stream reconnects on token refresh. New sign-in screen in the existing design. Friend profile "More" menu (report name, remove, block); long-press to report a take, photo or comment (also offered as a VoiceOver action); a Blocked list with Unblock in Settings.
- **Verified on the iOS Simulator** against the local stack: demo sign-in, a plan negotiated and sent (state, RSVPs and both invitees' messages persisted), RLS through the REST API (the invitee sees the plan, an uninvited friend doesn't, private tables are empty, direct inserts get 403, anonymous reads get 401), block, the Blocked list, and unblock.

### Phase 3: companion and avatar
- **Onboarding step 1** follows `Main.dc.html`: six species, six colors, a name (placeholder and fallback BMO), a live name-tag sticker, and four progress dashes. The welcome screen is now step 2. Checked side by side with the mock (rendered from the mock's own script) on the iOS Simulator.
- **Art:** `src/components/Companion.tsx` ports the placeholder companion shape for shape, plus five backgrounds in the same style (Disco night is the tile from the You mock). Hand-drawn art replaces it later.
- **Items:** a catalog of 9 items in the database (2 starter backgrounds, 3 shop items, 2 achievement items, and more), owned items with how each was earned, and starter items handed out on creation. The Items tab shows owned items and what's still to earn; the sheet previews the item on your companion, says how it was earned, and wears or uses it. Earning and buying arrive with Phase 6.
- **Who sees it:** the companion is the avatar friends see on your profile, the friends list, takes, and plan invites. Strangers (suggestions, requests, invite previews, a friend's friends) get name and photo only. Enforced in RLS (`companions`, `user_items`) and the API projections; 48 RLS checks, 126 server tests.
- **Safety:** companion names are length-limited, plain text only, and run through a small slur and sexual-term filter that sees through spacing and look-alike characters; friends and plan members can report a companion name.
- **You screen:** header and tabs follow the You mock (companion tile, "with BMO the bear", friends, settings). Tabs are Been / Want to try / Items for now; Habits (Phase 6) and Taste (Phase 4) join later, and coins appear with the shop.

### Phase 4: taste
- **taste.md:** five sections (Core taste, Current phases, Dislikes, Social, Personality), capped at about 3 pages. Each version is a row, encrypted with AES-256-GCM (`TASTE_KEY`) before it reaches Postgres; the tables have no read policy, so only the API (for the owner) reads them. View, edit (one line per item), export (`taste.md` through the share sheet), and delete (versions, signals, sources, corrections; nothing comes back until the person reconnects or onboards again).
- **Sources:** Letterboxd (public RSS, polled every 12 hours; one-time CSV import of the export), Pinterest (OAuth with read-only scopes and signed state, tokens encrypted, polled daily), the iOS share extension and an in-app "paste a link" fallback, and the person's own takes and stated interests. Ingested titles are flattened to plain text and capped; shared links are never fetched.
- **Rewrite:** every two weeks per person, staggered across the day; recent signals weigh more; a phase active for six weeks graduates to core; quiet phases fade. With a model configured it fills fixed fields (never free markdown) from the evidence as data; otherwise a deterministic summary. The person's edits always win: removed lines never return, added lines always stay.
- **Use:** recommendation cards cite a taste line ("Suggested because: jazz kick, Nov 2026"); the companion's chat tone comes from the person's own Personality section. A test checks that no one else's taste ever reaches a model call.
- **Screens:** onboarding step 2 (TasteConnect mock, real connections), You › Taste (Taste mock), Edit, and Sources. Checked side by side with both mocks on the iOS Simulator.
- **Verified on the iOS Simulator:** created a companion as Arnav, connected Letterboxd to a live public feed (50 films imported, first version stored encrypted), viewed and exported taste.md, and shared a link from Safari through the share extension into the companion (stored as host and URL only). Tests: 140 server, 52 RLS, 8 app.

## Known differences from the web app (Phase 1)
- **Place map:** the Google Maps embed (an iframe) is replaced by the OpenStreetMap snippet. The "Open in Google Maps" link remains.
- **Dropdowns and time inputs:** `<select>` uses the iOS action sheet. Date and time fields use the native compact picker. Both look different from browser controls by necessity.
- **Busy dots** in the calendar are solid translucent ink, not the striped pattern.
- **Read notifications** are kept in memory only (the web used localStorage), so they reset on relaunch.
- **Invite links** use the API host until a public web domain exists.

## Not verified yet (Phase 2)
- **Sign in with Apple and Google** are written but haven't run end to end: they need an Apple Developer team (`APPLE_TEAM_ID`, Services ID, key) and a Google OAuth client. Until then the Apple button is hidden and the Apple entitlement is left out of simulator builds (see `apps/mobile/app.config.ts`). Development builds sign in the four demo accounts by email.
- **Account deletion** (required by the App Store for apps with sign-in) isn't built yet. Deleting the auth user cascades in the database, but the running API keeps it in memory until restart. Planned for Phase 7.
- **Single API process:** the server owns writes (DECISIONS #5). Running two copies would make them overwrite each other.

## Not verified yet (Phase 4)
- **Pinterest** has only run against a fake Pinterest API in tests. It needs a Pinterest developer app (client id and secret, a registered https redirect URI pointing at the API) to connect for real; until then the Connect button explains that it isn't set up.
- **The share extension on a real phone** needs an Apple Developer team (App Group signing). On the simulator it works with ad-hoc signing (`SHARE_EXTENSION=1`).
- **Model-written taste** runs only with a model key; the tested path uses a fake model and the deterministic summary.

## Stubbed or not started
Phases 5–8 (calendar, habits/rewards, notifications/safety, polish) are not started.

## Manual setup needed (for later phases)
- Xcode (above), and an Apple Developer account for Sign in with Apple, push, and the share extension.
- A hosted Supabase project for anything beyond local development (local stack runs via OrbStack + Supabase CLI).
- Google Cloud OAuth client (Sign-In + Calendar; app verification for calendar scopes).
- Pinterest app with Standard access. Last.fm commercial approval (flagged off).
- Inngest account, LLM provider keys, a hosted privacy policy.
