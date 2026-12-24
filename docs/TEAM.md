# Team handoff

What we ship is **v1**: the iOS app in `apps/mobile` and its API in `server/`, with Supabase Postgres in `supabase/`. The original web prototype (`public/`, `server.mjs`, `lib/`) stays in the repo as the reference for look and behavior; its contracts are at the end of this file. How to run v1 is in the README, what's done is in `STATUS.md`, and why things are the way they are is in `DECISIONS.md`.

## Work areas

| Area | Files | Read first |
| --- | --- | --- |
| App screens | `apps/mobile/src/app`, `src/components`, `src/theme.ts` | `apps/mobile/AGENTS.md`, `docs/mocks` |
| Scene (map) | `apps/mobile/src/app/scene.tsx`, `src/components/GoogleMap.tsx`, `pins.tsx`, `src/lib/city.ts`, `mapStyle.ts`, `scene.ts` | DECISIONS 46–50 |
| Agents and recommendations | `server/src/engine` (`engine.ts`, `providers.ts`) | DECISIONS |
| Taste, calendars, notifications | `server/src/taste`, `server/src/calendar`, `server/src/notify` | STATUS phases 4, 5, 7 |
| Habits, coins, shop | `server/src/rewards`, `server/src/engine/catalog.ts` | STATUS phase 6 |
| Database and access rules | `supabase/migrations`, `supabase/tests` | The migrations' own comments |

These areas are a map of the code, not assignments. Say in the team chat what you're picking up, and avoid two people editing `engine.ts` or `blocks.tsx` at once.

## Rules that keep us out of trouble

- **Branches and PRs.** Work on a branch, open a PR to `main`, and let CI pass.
- **Never edit a migration that's on `main`.** Add a new one, then run `supabase migration up` (it keeps your local data; `supabase db reset` wipes it).
- **New shop items** go in a migration and in `server/src/engine/catalog.ts`; a test compares the two.
- **Writes go through the API.** The app can only read from Supabase, and Row Level Security decides what.
- **One API process.** It holds the app's state in memory, so a second copy would overwrite the first.
- **A new native package** (anything with iOS code, like the map) means everyone rebuilds with `npm run ios`; restarting Metro isn't enough.
- **Keys** live in the root `.env` and `apps/mobile/.env.local`, both untracked. Nothing secret goes in an `EXPO_PUBLIC_` variable.

## Checks

Server: `cd server && npm run check`. App: `cd apps/mobile && npm run check`. Database rules: `supabase test db`. The original web app: `npm test`.

## v1 API

The app calls the API with a Supabase session token (`Authorization: Bearer …`). Errors are `{error}` with a meaningful status. The routes are the `url.pathname` checks in `server/src/app.ts`; the shapes the app relies on are in `apps/mobile/src/api/types.ts`. `GET /api/events` only says "something changed", and the app then reloads `GET /api/state`.

`GET /api/scene` feeds the map. Without parameters it returns the places your circle rated plus the ones you saved. `south`, `west`, `north`, `east` return up to 80 other places in that area, `q` searches, and `id` returns one place. `kind` and `open=1` narrow the results.

---

# The original web prototype

Kept for reference. Everything below describes `public/`, `server.mjs` and `lib/`, not v1.

## Shared contracts

All API routes are same-origin. Authenticate with `Authorization: Bearer <session token>`. Tokens are returned by login and stored per browser session/phone. Error response: `{error: string}` with a meaningful HTTP status.

| Route | Request / response |
| --- | --- |
| `GET /api/accounts` | Public prepared usernames, names, and avatar colors |
| `POST /api/login` | `{username,password}` → `{token,user}` |
| `POST /api/logout` | Revoke current token |
| `GET /api/state` | Authorized user projection; private fields only under `me` and own chat |
| `GET /api/events` | SSE revision notifications; no application/private payload |
| `POST /api/chat` | `{text,planId?}` → intent handling and authorized mutations |
| `POST /api/settings` | Own `{budget,start,end,days,dietary,preferences,interests,energy}` |
| `POST /api/memory` | `{action:save|skip,pendingId}` or `{action:forget,memoryId}` |
| `GET /api/catalog?q=...` | Search public item catalog |
| `GET /api/place?id=...` | Place details with reviews visible through the user’s graph |
| `POST /api/reviews` | `{placeId,rating,quote,tags}`; replaces author’s prior review of that item |
| `POST /api/items` | `{name,category}`; add a reviewable non-venue item or unverified place |
| `POST /api/facts` | `{placeId,date,time}`; public grounded web lookup, cached 15 minutes |
| `POST /api/plans` | `{friends,title,date,time,allowance,placeId?,query?}` |
| `POST /api/plans/approve` | `{planId,revision}`; host-only, stale versions rejected |
| `POST /api/plans/rsvp` | `{planId,response:in|out}` |
| `POST /api/plans/revise` | `{planId,constraints?}` for own private changes; host can send `option` or `another:true` |
| `POST /api/plans/cancel` | `{planId}`; host-only |
| `POST /api/plans/book` | `{planId}`; host-only simulated confirmation after all accept |
| `GET /api/calendar?id=...` | Download `.ics` for a confirmed plan |

## State machine

`drafting → negotiating → awaiting_approval → invited → confirmed → booked`

- No convergence or a decline → `needs_decision`.
- A host tweak or an invitee’s new constraint → `negotiating`, then approval again.
- Previously accepted invitees receive `reconfirm` after an approved change.
- Only the host can cancel. Agents never edit the participant list.
- `booked` is explicitly a demo simulation, not a completed external transaction.

## Current boundaries

- Restaurants/cafés are the planning focus, with an optional second local activity. The route reserves one hour per stop; travel times require verification. Other categories can be entered/reviewed/recommended.
- Availability is recurring day-of-week plus one daily window; not a full imported calendar.
- Website lookup is Gemini search grounding, not unrestricted browser automation.
- Only the four prepared users have active login/negotiation sessions. The 32 additional people contribute seeded opinions; requests to them do not auto-accept.
- Ordinary profile updates affect future evaluations; active plans are revised by an explicit chat/change request.
- Monthly memory check-ins, external account imports, real reservations/payments, calendar sync, and broader production onboarding remain future work.

## Required checks before merging

Run `npm run check`, then inspect `/demo` on a laptop and `/` at phone width. Rehearse one full approval/reconfirmation cycle. If changing serialization, add a privacy regression test that puts a unique marker in another user’s context and verifies it cannot enter the caller’s state.
