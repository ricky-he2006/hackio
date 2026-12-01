# Disco v1 — Status

_Last updated: Nov 30, 2026 · end of Phase 1 (iOS verified)_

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

## Known differences from the web app (Phase 1)
- **Place map:** the Google Maps embed (an iframe) is replaced by the OpenStreetMap snippet. The "Open in Google Maps" link remains.
- **Dropdowns and time inputs:** `<select>` uses the iOS action sheet. Date and time fields use the native compact picker. Both look different from browser controls by necessity.
- **Busy dots** in the calendar are solid translucent ink, not the striped pattern.
- **Read notifications** are kept in memory only (the web used localStorage), so they reset on relaunch.
- **Invite links** use the API host until a public web domain exists.

## Stubbed or not started
Phases 2–8 (auth, Supabase schema/RLS, companion, taste, calendar, habits/rewards, notifications/safety, polish) are not started.

## Manual setup needed (for later phases)
- Xcode (above), and an Apple Developer account for Sign in with Apple, push, and the share extension.
- A Supabase project, or Docker for a local Supabase stack. Docker isn't installed here.
- Google Cloud OAuth client (Sign-In + Calendar; app verification for calendar scopes).
- Pinterest app with Standard access. Last.fm commercial approval (flagged off).
- Inngest account, LLM provider keys, a hosted privacy policy.
