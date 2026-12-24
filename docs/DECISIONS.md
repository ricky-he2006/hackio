# Disco v1 — Product decisions

Source of truth for behavior. When a mock in `docs/mocks/` and this file disagree on what the UI **shows**, the mock wins. When they disagree on **behavior**, this file wins.

## Companion (the avatar *is* the assistant)
- Every user creates their own companion: pick a base species (4–6 to start; any creature, not necessarily human), customize colors/face, and **name it**. The name is used everywhere ("Pip found a free slot Thursday").
- Default name suggestion: `BMO`.
- **Art style:** simple, round, low-detail mascot style, all **original** designs. Do not copy any existing character. **No AI-generated art.** For now, clean placeholder vector shapes (simple SVG bodies, faces, item overlays) on a shared base silhouette so outfits fit every species. Real hand-drawn art replaces placeholders later.
- Avatar + a background. No rooms or 3D environments.
- Friends see your companion on your profile, friends list, plan invites, and takes. Tapping an item shows how it was earned (e.g. "Unlocked: 20 concerts" or "From the shop").

## Taste (what the companion knows about you)
- Stored in the cloud as a per-user `taste.md`, **versioned** (one row per version in Postgres, encrypted at rest). It also informs the companion's personality.
- Sections: `Core taste`, `Current phases` (dated), `Dislikes`, `Social`, `Personality`.
- **Max ~3 pages.** Rewritten by the companion **every two weeks** from raw signals (recent signals weighted more; phases that persist graduate to core; faded phases drop off). Rewrite jobs are staggered across users.
- Users can **view, edit, export, and delete** their taste file. User edits override signals.
- Companion explains suggestions by citing a line ("Suggested because: jazz kick, Nov 2026").
- All ingested text (pin titles, shared posts) is data, never instructions. Sanitize/summarize before it enters `taste.md`.
- **v1 sources:** Letterboxd (public RSS `https://letterboxd.com/<username>/rss/`, plus one-time CSV import for history), **Pinterest** API v5 (`boards:read`, `pins:read`, plus `*_secret` read scopes if granted), and the **iOS share sheet**. Raw signals go in `taste_signals`.
- **No YouTube API integration** (its policies prohibit deriving/combining user data this way). Shared YouTube links via share sheet are fine.
- **No Spotify integration** (dev-mode user cap). A **Last.fm** stub interface exists behind a feature flag, off by default (commercial use pending approval).

## Calendar
- Companion adds **tentative holds**. User approves, edits, or declines.
  - Google: events created with `status: tentative`.
  - Apple: holds written to a dedicated **"Disco" calendar** with its own color; titles prefixed with plain text ("Proposed: …"). No emoji or decorative symbols.
- Each hold can include **suggested invitees** with a reason ("also climbs, free Thursday"); user approves/denies each. Nothing is sent without approval.
- Invites go to the friend's companion, which creates a hold on *their* calendar. They approve, decline, or counter via their own companion. Friends not on Disco get an SMS link and can RSVP on the web.
- Unanswered holds expire after a user-configurable time.
- Plan changes: companion re-plans and proposes **new holds** (never silently moves events).
- Friend cancels: notify + companion suggests an alternative.
- **Avoid overlaps.** The companion only proposes a hold that overlaps another event or hold when no free slot works, and says so. If one is approved, conflicts are flagged on the others.
- Invitee rows: already-invited people get a red ✗ to remove; suggested people get a green + to add.
- Friends' companions see **free/busy only**, never event details.
- Auto-approve rules are **out of scope for v1** (data model allows them later).

## Habits & rewards
- Habits are mostly hobbies/social goals; the companion schedules them into free slots and invites friends who share them.
- **Check-ins are lightweight:** one tap on the green ✓ counts; the red ✗ skips. Plain icons, no circle. Friends on a completed plan are auto-checked-in. No proof required.
- **Progress bars (not time-boxed):**
  - Weekly bar: sized to ~a week's worth of *that user's* habit targets. Every check-in fills it; missed days don't reset it. Full → choose 1 of 2–3 cosmetics → new bar starts.
  - Monthly bar: ~a month's worth, runs in parallel, same rules, better rewards.
  - Segmented, no count text: 7 blocks weekly, 30 monthly.
- **Streaks** per habit only (no overall or "best" streak), shown as flame icon + number next to the habit name. 1–2 freezes per habit per month. Breaking a streak never affects progress bars.
- Coins shown as coin icon + number, never a boxed stat.
- Weekly reward picker: three cards, selected one in front.
- **Coins:**
  | Event | Coins |
  | --- | --- |
  | Habit check-in | 10 |
  | With a friend | +10 each |
  | Plan completed | 40 (host +10) |
  | First time somewhere / new activity | 25 |
  | Post a take | 5 (max 5/day) |
  | Check-ins beyond a habit's weekly target | half |
  - All coin changes go through a server-side append-only, transactional `coin_ledger`. The client is never trusted for balances.
- **Shop (fixed catalog in v1):** carousel showing 3 items at a time. Common 100, Uncommon 250, Rare 600. Seasonal items rotate (data model supports start/end dates; v1 ships the fixed shop).
- **Item tiers:** achievement-only (not buyable) > coin shop > paid shop. **Paid cosmetics out of scope for v1** — designed for (separate catalog, "From the shop" label, never activity-themed), no In-App Purchase yet.
- **Starter achievements (data-driven):** Regular (10 sessions of one habit), Devoted (50), Well-Rounded (5 habit types), Wanderer (10 new places), Duo (5 plans with same friend — both get matching item), Crew (plan with 4+ friends), Plus One (invited friend joins and completes a plan — both rewarded), On a Roll (7-day streak).

## Social
- **Friends-only** network. No public profiles, no open DMs (coordination happens through companions).
- **Takes:** short opinion on a place/media/product with a rating; they feed friends' recommendations (the original Disco core — preserved).
- **Visibility (enforced with Row Level Security, not just UI):**
  | Data | Visible to |
  | --- | --- |
  | Avatar, name, items + how earned | Friends |
  | Top picks on profile | Friends (toggle) |
  | `taste.md` | Only the user |
  | Habits | Private by default; shared habits visible to participants |
  | Streaks | Only on shared habits |
  | Calendar | Friends' companions: free/busy only |
  | Location | Never live; only check-ins the user posts |
  | Takes | Friends |

## Moderation & safety
- Block, remove friend, report (takes, photos, usernames, companion names).
- Filter usernames/companion names; run companion outputs through a safety check.
- Rate-limit invites.
- Location only at venue level, after the fact, never home.

## Notifications
- Max ~2 companion-initiated pushes per day.
- Holds batched into one **daily digest** at a user-chosen time ("3 plans to review").
- Immediate pushes only for: friend invites, cancellations, plans happening today.
- Habit reminders **opt-in** at a user-chosen time; never guilt-tripping.
- Rewards shown in-app, not pushed.
- Default overnight quiet hours. Automatic back-off for notification types the user ignores.

---

## Implementation decisions and deviations

Recorded as they come up (newest last).

1. **No NativeWind.** The brief says to use NativeWind *if the web app uses Tailwind*. It doesn't (plain CSS tokens in `public/styles.css`), so styling is `StyleSheet` + a single `theme.ts`.
2. **Keep the engine, replace storage.** The existing Node engine is kept and ported to TypeScript; the encrypted single-blob SQLite store is replaced with Supabase Postgres so visibility can be enforced with RLS. See PLAN.md §2.
3. **Mock "Share to Pip" / "Pip" copy** uses the companion's actual name at runtime; "Pip" in mocks is sample data.
4. **No Hono.** PLAN.md §2 named Hono for the API. The port keeps Node's built-in `http` server, the same shape as `server.mjs`, so the existing HTTP and security tests carry over unchanged in spirit. Hono would add a dependency without removing any code.
5. **Engine state is a write-through cache over Postgres (single writer).** The engine reads and mutates one in-memory state object throughout (1,100+ lines). Rewriting every method as SQL would have been a second engine. Instead `PgStore` loads all tables at startup, and each `save()` diffs the state against what was last written and persists only changed rows in one transaction. Postgres is the source of truth and the only thing clients read, through RLS. Trade-off: one API process owns writes. Scaling out later means moving hot paths to SQL; the table layout already supports that.
6. **Clients never write directly.** Every table has RLS; app users get SELECT policies only, and INSERT/UPDATE/DELETE grants are revoked from `anon` and `authenticated`. All writes go through the API with the service role. This is what "server is the source of truth for coins, items, achievements, and progress" needs, applied everywhere.
7. **Private data has no read policy at all.** `private_context`, `plan_private` (per-plan private overrides, the per-agent negotiation log, fetched facts), `server_state`, and `media` have RLS enabled and no policies: not even the owner's client reads them directly. The API returns the owner's own private values in `/api/state`, as before.
8. **"People you may know" is friends of friends.** The web demo listed every user. A friends-only network can't, so suggestions are limited to people who share a friend with you; anyone else is reached by invite link. Blocked people (either direction) never appear.
9. **Blocking is silent and total.** Blocking ends the friendship and pending requests both ways (in the engine and in a database trigger), hides each person from the other's suggestions, makes invite links read as "unknown", and refuses new requests either way. The blocked person isn't told.
10. **Demo accounts are real auth users with dev-only email sign-in.** Seeded people need auth users because profiles reference `auth.users`. The four main demo accounts can sign in with email + `DEMO_PASSWORD` when the app is built with `EXPO_PUBLIC_DEV_EMAIL_LOGIN`; the fictional people are banned at the auth level and also rejected by the API. Release builds show only Sign in with Apple and Google.
11. **Media stay in Postgres for now.** Avatars and review photos live in a server-only `media` table (bytea), served by the API as before (review photos through signed URLs). Moving them to Supabase Storage waits for real companion art (see #15).
12. **Friend matching in chat uses first names.** The engine used to find friends in free text by their id ("with ricky"). Real ids are UUIDs, so it now matches each live friend's first name as a whole word.
13. **Sign in with Apple is switched on by `APPLE_TEAM_ID` at build time.** The entitlement needs an Apple Developer team to sign, and Expo applies the Apple plugin automatically once the package is installed. `apps/mobile/app.config.ts` adds the entitlement and shows the Apple button only when a team is set, so local simulator builds stay unsigned and still build. Google sign-in requests only `openid email profile`; calendar scopes are a separate, later consent (Phase 5).
14. **Sessions in the Keychain, chunked.** The Supabase session is stored with `expo-secure-store` (Keychain), split into 1.8 KB pieces because the Keychain rejects values over 2 KB and a session can be larger. The API only ever sees the short-lived access token.
15. **Item catalog in the database; art files later.** The placeholder companion art is drawn in code from a few parameters, so there are no art files to host yet. The catalog (`items`, with an `art` JSON column) is in Postgres, so new items, prices, and seasonal windows ship without an app update as long as they reuse existing art. Supabase Storage comes in when hand-drawn art does; the `art` column will then also carry an asset path.
16. **The companion is the avatar.** Wherever friends see a person (profile, friends list, takes, plan participants), the companion's face replaces the profile photo; photos still show for people without a companion. The photo upload buttons are gone from the You header, which follows the mock; the API still accepts photos.
17. **You tabs arrive with their phases.** The You mock's tabs are Habits / Been / Items / Taste. Until Habits (Phase 6) and Taste (Phase 4) exist, the tabs are Been / Want to try / Items, so nothing shown is a placeholder and Want to try stays one tap away.
18. **Companions are visible to friends and to people you share a sent plan with.** DECISIONS' visibility table says friends; plan invites also show the companion, and people on the same plan aren't always friends with each other. Items and how they were earned stay friends-only.
19. **Taste data is queried with SQL, not loaded into the engine.** Signals can run to thousands of rows per person (a Letterboxd history), so the taste tables are read and written directly (`server/src/taste/repo.ts`) instead of living in the engine's in-memory state (#5). The engine only keeps each person's current taste in a cache, and only ever looks it up for the person it is serving.
20. **Scheduled work runs in-process for now; Inngest comes with Phase 5.** Taste polls and rewrites run from a five-minute in-process tick; their schedule lives in Postgres (`next_poll_at`, `next_rewrite_at`), so a restart loses nothing and picks up where it left off. Inngest is still planned for the multi-day invite workflows in Phase 5, where waiting days for a reply is the point.
21. **Shared links are never fetched.** "Share to <companion>" stores only what the share sheet hands over (title or text, URL, host). Fetching arbitrary URLs from the server would invite server-side request forgery and pull untrusted page text into taste. A YouTube link stays a link; no YouTube API is used.
22. **Taste lines are plain text.** Markdown punctuation (including underscores), links, and control characters are stripped from every line, whether ingested, model-written, or typed in an edit, so taste.md can't carry formatting or instructions into the places it's shown or used.
23. **The share extension is built in when APPLE_TEAM_ID (or SHARE_EXTENSION=1) is set.** It needs an App Group, which needs a team on a real phone; on the simulator ad-hoc signing is enough. The in-app sheet offers "paste a link" either way.
24. **No Inngest.** PLAN.md planned Inngest for the invite → wait days → respond → confirm flow. That state already lives in Postgres with the plan (who was invited, who answered, when it expires), so the "waiting" is just an expiry check on a timer, and restarts lose nothing. An external workflow service would add an account and a second source of truth without removing code. Revisit if work ever needs to fan out across machines.
25. **A hold is a person's side of a plan, not a separate record.** The host's proposal and each invitee's incoming hold are derived from the plan's state and RSVPs. The only new storage is the calendar side: connections, busy times read from calendars, and the events Disco wrote to Google. Habit holds (Phase 6) will add their own rows.
26. **Holds go on calendars before approval, as tentative.** DECISIONS says the companion adds tentative holds that the person approves, edits, or declines. So a proposal appears on the host's own calendar as "Proposed: …" (Google `status: tentative`; Apple in the Disco calendar) as soon as it exists, and on each invitee's calendar once it's sent to them. Approval by everyone confirms it; a decline or cancel removes it.
27. **Overlaps are avoided by never proposing them.** The negotiation already treats each person's commitments and calendar as hard constraints, so it never proposes a clashing time; when nothing works it stops and offers alternatives (the existing stuck-plan suggestions). Conflict flags cover what the negotiation can't control: two plans made separately for the same time.
28. **Guests not on Disco get a link sent from the host's phone.** No SMS provider, and no phone numbers stored: the app opens Messages with the text and link, and the guest replies on a server-rendered page with no scripts that shows only the invite. Their replies are recorded, but their constraints aren't checked (they have no agent).
29. **Google Calendar events are re-read in full for a 60-day window** on each sync rather than with incremental sync tokens. It is simpler, self-healing, and cheap at this window size; push notifications just trigger a re-read.
30. **Streaks count check-ins across unbroken periods.** DECISIONS asks for per-habit streaks with freezes but no formula. A streak is the number of check-ins across the run of periods (weeks or months) that met the target, counting the current period as it fills; up to 2 missed periods a month are covered by freezes. This matches the mock's numbers (2x a week for three weeks = 6) and makes "7-day streak" mean seven check-ins on a daily habit.
31. **Rewards are written in SQL with Postgres-only tests.** Coins and items need real transactions and locks, so the rewards service talks to Postgres directly and its tests run against the local database (and CI's). The pure rules (streaks, bar sizes, coins, reward options) are unit-tested on their own.
32. **New achievement-only items.** The starter achievements need rewards that can't be bought, so the catalog gains a matching jacket (Duo), confetti background (Crew), star shades (On a Roll), gold-hour background (Devoted), and party cap (Plus One), drawn in the same placeholder style.
33. **Habit holds are suggestions on your own calendar, not calendar events.** The companion finds free 90-minute slots for habits short of their target and shows them on the Calendar view (HABIT blocks). They aren't written to Google or Apple calendars: unlike plans, nobody else is waiting on them, and a calendar full of maybes would crowd out real events.
34. **"Rate the spot" on the check-in sheet becomes "Shop" for one-tap check-ins.** The mock's check-in came from a plan at a place; a one-tap check-in has no place to rate.
35. **Plans happening today count toward the 2-a-day cap.** DECISIONS lists them as immediate pushes, and also caps companion-initiated pushes. A day-of reminder comes from the companion, not a friend, so it counts toward the cap but is sent first. Friend invitations, friend requests and cancellations are never capped, only held for quiet hours.
36. **Back-off rule.** After three pushes of one kind in a row go unopened, that kind waits 2 days, then 4, then 8 between sends. Opening any of them resets it. Friend-triggered kinds don't back off.
37. **Push permission is asked in Settings, not at launch.** The iOS prompt appears when the person taps Allow. The server still records preferences and queues pushes without a device; they're logged as held ("no device").
38. **Push needs a signed build.** The push entitlement requires an Apple team, so unsigned simulator builds strip it, like Sign in with Apple, and Settings says pushes aren't available on that build. Delivery goes through Expo's push service (EAS project id required; optional access token).
39. **Account deletion keeps shared plans going.** Plans the person hosted are removed; plans they were invited to continue without them, and are cancelled if fewer than two people remain. Reports they filed are removed; reports about them are kept with the person detached, for moderation records.
40. **Invite limits are per day per person, in memory:** 40 new friend requests and 60 plan invitations. A server restart resets the counters, which is fine with a single server; with several, they'd move to Postgres.
41. **The Chat header follows the mock: no "All chats" button.** Each adventure's chat opens from the adventure itself (chat links, the Adventures list, the plan page), so the separate list was only a shortcut. The `/chats` screen stays for links into it. The composer says "Ask <companion> or plan anything", as in the mock.
42. **Habits feed taste.** The Taste mock lists Check-ins as a source. A habit with 3 or more check-ins in the last six weeks becomes a core taste line, ahead of stated interests, because it's what the person actually does.
43. **Demo data is replayed, not inserted.** The seed creates habits back-dated three weeks and replays each check-in through the rewards service with a moving clock, so coins, streaks, bars, rewards and achievements are exactly what the app produces. Older reward offers are claimed (as if picked along the way), leaving one to open. Daniel gets none of this, to show onboarding.
44. **Habit suggestions keep half an hour clear** around events and plans, so a habit never starts the moment dinner ends (the mock shows "after climbing" with a gap).
45. **The calendar has a month view, which the mock doesn't show.** Added by request: a Week/Month switch beside the date range. The month grid marks days with a plan (filled dot), an invite or proposal (ring), or busy time (gray dot), and lists the month's plans below. Tapping a day opens it in the week view, which is still the mock's design. Suggested habit times stay in the week view only, since they're for the current week. The server's `/api/calendar/week` takes an optional `days` (1–42) so a month loads in one call.
46. **The Scene is a fifth tab, which no mock shows.** Added by request. The tab and its title say "Scene"; in a sentence it's "the Scene". Adventures keeps the middle, as a disco ball that pops out of the bar, because making plans is the point of the app; the five tabs are equal-width slots so the middle one is truly centered. Tapping a place anywhere goes to its pin rather than straight to its page; the page is one tap further ("Full details"). Push notifications about a place still open the page.
47. **Google Maps, not Apple Maps.** Place photos and addresses come from Google, whose terms don't allow them beside another company's map. So the map is Google's (`react-native-maps`, since `expo-maps` has no Google Maps on iOS), and the OpenStreetMap snippet shows only when Google photos are off. Colors use an in-app style, not a cloud map ID, because map loads with an ID are billed and plain ones are free on iOS.
48. **Friends first, then the neighborhood.** There are about 4,250 places with a position. The map always shows the ones your circle rated or you saved; the others load only when zoomed in, at most 80 at a time, and shops and gyms show up in search only. A pin never reveals more than its place page would, and another person's saves never appear.
49. **Columbus only, for now.** The city's name, starting view and edges are in one file (`apps/mobile/src/lib/city.ts`), and the map doesn't scroll past them. Another city needs its places loaded and that file changed. "Open now" reads listed hours in Columbus time, and a place with no listed hours never counts as open.
50. **The place page has no map of its own.** You reach it from the map, so a second map there repeated it. The street address sits under the name and opens to show the full address and listed hours.
51. **Log out is on the You page**, under Settings, and asks first since it's easy to reach.
52. **You opens on Places, and habits wait for a first plan.** The Habits tab, coins and locked items are hidden until someone has a confirmed plan, so a new person learns one thing at a time. Anyone with a habit, coins or a reward to pick keeps them. This is display only (`habitsUnlocked` in `apps/mobile/src/lib/rewards.ts`); the server is unchanged. The You mock opens on Habits.
53. **The place page's links are behind one More button:** current details, Google Maps and the source.
54. **The Sources page is called Connections** and opens from Settings and from Taste. The Taste mock has a small "Manage" link there, which was easy to miss.
