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
