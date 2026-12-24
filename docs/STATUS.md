# Disco v1 — Status

_Last updated: Dec 23, 2026 · after Phase 8: the Scene and v1 enhancements_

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

To run it yourself: start Supabase and the API (`cd server && npm run dev`), then `cd apps/mobile && npm run ios`. The README has the full steps. (`npm start` in the repo root runs the original web prototype, not v1.)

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

### Phase 5: calendar holds
- **Holds are your side of a plan.** When the negotiation finds a time, the host gets a PROPOSED card in chat (Chat mock) and a review screen (HoldDetail mock): remove people (red ✗), add suggested friends (green +, then their agent checks privately), add guests not on Disco, change the time, decline, or approve and send. Nothing is sent before approval. Each invitee then gets a tentative hold of their own.
- **Calendars:** Google (server OAuth, events + free/busy only; tentative "Proposed: …" events that confirm or disappear with the plan; push notifications renewed before they lapse) and Apple (on the phone: a "Disco" calendar for holds, busy times uploaded without titles). Busy times from either feed every private availability check; friends' companions get times only, through `public.free_busy`.
- **Suggested invitees:** friends who are free that day (by their own agent's private check, reported only as the day) and have a public reason (rated or saved the place, or like that kind of place). Fictional and blocked people are never suggested.
- **Guests not on Disco:** the host's own phone texts them a link (Disco never sees the number); they reply on a small web page that shows only the invite.
- **Expiry and conflicts:** unanswered proposals and invitations lapse after the person's chosen time (Settings, 12 hours to a week); the negotiation never proposes a time that clashes with someone's commitments; overlapping plans are flagged on the card and the review screen.
- **Calendar view:** week strip, day timeline, "N plans to review" banner (Calendar mock), with your events solid and holds dashed; Apple event titles come from the phone.
- **Verified on the iOS Simulator:** as Arnav, asked for "dinner saturday with ricky and aditya", got the PROPOSED card in the main chat, reviewed and approved on HoldDetail, turned on Apple Calendar (hold written to the simulator's Disco calendar, busy times uploaded), and viewed the week. Ricky's API view shows the incoming hold to review. Tests: 151 server, 55 RLS, 8 app.

### Phase 6: habits and rewards
- **Habits:** private by default, or shared with friends (who then see the habit and its streak, enforced in RLS). One tap on ✓ checks in, ✗ skips today. Completed plans check everyone in to a matching habit, with +10 coins per friend along. The calendar suggests free 90-minute slots for habits still short of their target (dashed cream HABIT blocks).
- **Streaks:** per habit only, counting check-ins across unbroken periods (Climbing 2x a week for three weeks = 6), with up to 2 freezes a month covering missed periods. A broken streak never touches the bars.
- **Bars:** weekly (7 segments) and monthly (30), sized to the person's own targets, filled by every check-in, never reset by missed days. A full bar becomes a pick-one-of-three reward (Reward mock) drawn from what the person's into, and a new bar starts.
- **Coins:** an append-only ledger (a database trigger forbids edits and deletes, except when a whole account is deleted). Every award has a unique reference, so it happens once; check-ins 10 (half past the target), friends +10 each, completed plan 40 (host +10), first time somewhere 25, takes 5 (at most 5 a day). Spending and the item it buys happen in one locked transaction (tested with simultaneous purchases).
- **Shop:** the fixed coin shop (Shop mock): a three-card carousel with snapping and page dots, seasonal first, "Earn it, can't buy it" achievement items, and an Achievements tab with progress. Shop+ explains that paid items aren't in v1.
- **Achievements:** 8 data-driven ones (Regular, Devoted, Well-Rounded, Wanderer, Duo, Crew, Plus One, On a Roll), several unlocking achievement-only items; Duo and Plus One reward both people.
- **Verified on the iOS Simulator:** added a shared habit through the form, checked in (CheckIn sheet), filled the weekly bar and claimed a reward (Reward screen), and bought an item in the shop with demo coins (ledger shows the spend, item owned). Each compared side by side with its mock. Tests: 164 server, 65 RLS, 8 app.

### Phase 7: notifications and safety
- **Push, decided on the server:** invitations, friend requests, cancellations and "can't make it" go out right away, held only by quiet hours (default 10pm–8am). Proposals waiting on you are batched into one daily digest at your chosen time ("2 plans to review"). Plans happening today get a reminder about three hours before. Habit reminders are opt-in. Your companion sends at most two a day, and a kind you ignore three times in a row backs off (2, 4, then 8 days). Rewards are never pushed. Every push is logged with a dedupe key and claimed before sending, so nothing goes out twice.
- **Settings:** a Notifications card (on/off, digest time, quiet hours, today and habit reminders), your display name, and Delete account. Permission is asked only when you tap Allow.
- **Safety:** display names go through the same filter as companion names, including names from Apple/Google sign-up. Daily limits: 40 friend requests and 60 plan invitations. Companion chat replies and model-written taste lines are checked (slurs, sexual terms, links, contact details, prompt leaks) and replaced or dropped if unsafe.
- **Account deletion:** type DELETE to confirm. It takes Disco's holds off Google Calendar, deletes taste data and photos, removes the person from everyone's state (plans they hosted end; others go on without them), then deletes the auth user, which cascades through every table. An old session can't bring the account back.
- **Verified on the iOS Simulator:** Settings saved notification preferences to Postgres. A simulated push (`simctl push`) showed as a banner, and tapping it opened You → Habits. The Delete account screen keeps its button disabled until DELETE is typed. Deletion was tested end to end against local Supabase with a throwaway account: auth user, profile and friend request removed; the old token gets 401. Real push delivery needs a signed build with an Apple team and an EAS project id. Tests: 173 server, 69 RLS, 8 app.

### Phase 8: polish and verification
- **Seed:** `npm run seed -- --reset` builds the whole demo (README, "Demo data"). Reset now also clears users the Postgres tests write straight into auth (the admin listing doesn't show them), and the seed loads the item catalog before replaying history (without it, full bars had nothing to offer). The 400 hand-inserted coins from Phase 6 are gone; coins now come only from the ledger: welcome coins plus what replayed check-ins earned.
- **Side by side on the iOS Simulator, against every mock:** Main (onboarding step 1) and TasteConnect as Daniel; You, CheckIn, Reward, Shop, Calendar and Taste as Ricky; HoldDetail and Chat as Aditya. Fixed: the Chat header and composer (decision 41), the missing Check-ins taste source (42), habit suggestions butting against plans (44), and demo companions wearing nothing. Remaining differences are data, not layout (different names, items owned, sections that are empty for that person and so hidden).
- **Core loop walkthrough:** Aditya's companion proposed Sunday lunch at Sweetwaters with Ricky; Aditya approved and sent it; Ricky's invite push was queued and held for quiet hours (4:50 am, delivered at 8:00); Ricky opened the invite and said he's in; the plan confirmed ("Everyone is in"). What happens after a plan ends (coins, automatic check-ins, rating the night) needs the plan's time to pass, so it was checked by the Postgres rewards tests rather than live.
- **OrbStack:** after the Mac slept, Docker stopped answering and the API lost its database. `orb stop && orb start`, then restarting the API, fixed it with no data lost. If the app shows errors after sleep, check `curl 127.0.0.1:54321/auth/v1/health` first.
- **Tests:** 174 server (with Postgres), 69 RLS, 8 app, 128 original web app.

### After Phase 8: v1 enhancements
- **Scene:** a fifth tab with a Google map of Columbus in Disco's colors. Friends' picks (their companion's face and score) and your Want to try list are always there; zoom in and the rest of the neighborhood appears. Close pins gather into a numbered bubble (yellow when it holds a place you or friends rated or saved). Filters, search, and a card with the friend's quote, Want to try, Plan it and Full details.
- **Tapping a place** in chat, the feed, search, a profile or your own lists flies to its pin. Things without a position (albums, films, books, products, the workbook's venues) still open their own page.
- **Needs a key:** `GOOGLE_MAPS_IOS_KEY` in `apps/mobile/.env.local`, then a rebuild. Without it, and on the web, the Scene is a list with the same filters and search.
- **Shop and achievements:** six more shop items and five more achievements (three with their own item), in new colors of the existing placeholder art.
- **Read notifications** are remembered on the phone, per account.
- **Busy time** in the calendar is striped, as in the web app.
- **Companion replies** use its name and tone and stay short; if the Gemini model is busy, a backup model answers.

## What still needs real accounts
Sign in with Apple and Google (Apple team, Google OAuth client), Pinterest (app approval), Google Calendar (OAuth client and a public webhook URL), push delivery to a device (Apple team, EAS project id, signed build), and the share extension on a real phone. Each is built and tested with fakes; none has been run against the real service.

## Known differences from the web app (Phase 1)
- **Place map:** the Google Maps embed (an iframe) is gone from the place page; the Scene is the map (DECISIONS 50). Card thumbnails show the OpenStreetMap snippet only when Google photos are off (DECISIONS 47). The "Open in Google Maps" link remains.
- **Dropdowns and time inputs:** `<select>` uses the iOS action sheet. Date and time fields use the native compact picker. Both look different from browser controls by necessity.
- **Invite links** use the API host until a public web domain exists.

## Not verified yet (Phase 2)
- **Sign in with Apple and Google** are written but haven't run end to end: they need an Apple Developer team (`APPLE_TEAM_ID`, Services ID, key) and a Google OAuth client. Until then the Apple button is hidden and the Apple entitlement is left out of simulator builds (see `apps/mobile/app.config.ts`). Development builds sign in the four demo accounts by email.
- **Account deletion** was built in Phase 7 (Settings → Delete account) and tested end to end against local Supabase.
- **Single API process:** the server owns writes (DECISIONS #5). Running two copies would make them overwrite each other.

## Not verified yet (Phase 4)
- **Pinterest** has only run against a fake Pinterest API in tests. It needs a Pinterest developer app (client id and secret, a registered https redirect URI pointing at the API) to connect for real; until then the Connect button explains that it isn't set up.
- **The share extension on a real phone** needs an Apple Developer team (App Group signing). On the simulator it works with ad-hoc signing (`SHARE_EXTENSION=1`).
- **Model-written taste** runs only with a model key; the tested path uses a fake model and the deterministic summary.

## Not verified yet (Phase 5)
- **Google Calendar** has only run against a fake Google API. It needs a Google OAuth client (Web) with the redirect URI registered, and for push notifications a public https webhook URL. Google also requires app verification for calendar scopes before the public can connect.
- **Guest texts** open Messages with the link; sending was not exercised on the simulator (it has no Messages account).

## Stubbed on purpose
All eight phases are done. Stubbed by design: Last.fm (behind `LASTFM_ENABLED`, off), Shop+ paid items (the tab says they aren't in v1), and real booking (bookings are simulated and labeled so).

## Manual setup needed (for later phases)
- Xcode (above), and an Apple Developer account for Sign in with Apple, push, and the share extension.
- A hosted Supabase project for anything beyond local development (local stack runs via OrbStack + Supabase CLI).
- Google Cloud OAuth client (Sign-In + Calendar; app verification for calendar scopes).
- Pinterest app with Standard access. Last.fm commercial approval (flagged off).
- Inngest account, LLM provider keys, a hosted privacy policy.
