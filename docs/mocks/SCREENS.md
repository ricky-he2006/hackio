# Disco v1 screen mocks

These files are the approved design for v1. Build the iOS screens to look like them: same layout, spacing, sizes, colors, type, copy and component shapes. Treat them as a spec, not inspiration.

**The one exception is cosmetics.** The companion characters and their items (species bodies, beanie, cap, headphones, shades, backgrounds) are placeholder vector art drawn for the mocks. Keep their size, position and framing, but use the real art system when it exists. Until then, port `Companion.dc.html` as a temporary component.

## How to read these files

Each `*.dc.html` file is one 390×844 iPhone screen. They are a small templating format:

- Every visual value is an **inline `style`**. Read sizes, paddings, gaps, radii, borders, shadows and colors straight from them.
- `{{name}}` is filled from `renderVals()` in the `<script type="text/x-dc">` block at the bottom of each file. Look there for list data and computed values, such as segment colors or the selected card.
- `<sc-for list="{{x}}" as="item">` repeats its children for each item, and `<sc-if>` is a conditional.
- `<dc-import name="Companion" species=… color=… accessory=… size=…>` renders `Companion.dc.html`, the placeholder companion.
- `<a href="Other.dc.html">` shows navigation between screens.
- `/_blob/…` images are the existing `public/disco-ball.png`.
- `canvas.json` is only the layout of the design canvas, so ignore it.

Ignore `support.js`, `<helmet>`, `<x-dc>` and `data-props`. They are part of the mock tool, not the design.

## Shared rules visible across the mocks

- Same tokens as `public/styles.css`. Ink `#1D1A2F`, paper `#FFFDF7`, purple `#B79CFF`, lavender tints `#F1EBFF` / `#E3D7FF`, yellow `#FFD666`, coral `#FF6F59`, green `#79D18A`, muted text `#5E5873`.
- Fonts: Bricolage Grotesque (display), Hanken Grotesk (body), Caveat (handwritten quotes and stickers).
- 2px ink borders, hard offset shadows (3–5px, no blur), tilted sticker badges.
- `box-sizing: border-box` everywhere. **Buttons next to each other are always the same height.**
- Proposed or tentative items use a **dashed** 2px border. Confirmed items use a solid border.
- Coins and streaks are **icons with a number**, not boxed stats. The coin is a yellow circle with an inner ring, and the streak is a coral flame. Streaks are **per habit only**, with no overall or "best" streak.
- Accept and remove actions are **plain icons with no circle**: a green check `#1F7A50` and a red ✗ `#D93B25`. Adding a person is a green **+** and removing one is a red **✗**.
- Progress bars are **segmented with no count text**. The weekly bar has 7 blocks and the monthly bar has 30, and filled blocks are colored.
- Don't add decorative symbols or emoji to labels (no ✦, ✨ or similar). Labels are plain text like "PROPOSED" or "HABIT".
- Tab bar: Chat / Feed / Adventures / You, unchanged from the current app.

## Screens

| File | Screen | Notes |
|---|---|---|
| `Main.dc.html` | Onboarding step 1: create your companion | Pick from 6 species, 6 colors and a name. The name tag sticker updates live. There are 4 progress dashes. |
| `TasteConnect.dc.html` | Onboarding step 2: show us your taste | Replaces the current music/maps/streaming rows with Letterboxd, Pinterest and "Share to Pip". "Rate 10 Columbus spots" stays as the fallback. |
| `Chat.dc.html` | Chat with the companion proposing a plan | The companion is avatar + name in place of the generic agent. The dashed **PROPOSED** card has a rating badge, a one-line reason, invitee chips including a dashed "+ Ricky? also climbs" suggestion, and Approve / Edit / Not now at the same height. |
| `Calendar.dc.html` | Adventures › Calendar | There's a "2 plans to review" banner, a week strip and a day timeline. Your calendar's events are solid gray, companion holds are dashed lavender, and habit holds are dashed cream. **Holds never overlap unless no free slot works.** |
| `HoldDetail.dc.html` | Proposed plan detail | Shows the place, a one-line reason plus expiry, and invitee rows with a companion avatar and a reason. Invited people get a red ✗ and suggested people get a green +. Approve is the primary button, with Change time / Decline beneath it. |
| `You.dc.html` | Profile, Habits tab | The purple header has the companion on its background tile, plus coins (icon) and friends. The tabs are Habits / Been / Items / Taste. The rewards card has the segmented weekly and monthly bars. Habit rows show the name with a flame streak next to it and a red ✗ / green ✓ on the right. |
| `CheckIn.dc.html` | After checking in | A bottom sheet over a lavender backdrop with the companion peeking out. Coins and streak are shown as icons, along with the segmented weekly bar, an achievement callout, and Rate the spot / Done. |
| `Reward.dc.html` | Weekly reward: pick 1 of 3 | Three cards with the selected one in front: it's large and straight, and the other two are smaller, tilted and behind. Tapping a side card brings it forward, and the Claim button names the selection. |
| `Shop.dc.html` | Coin shop | Coins (icon) in the header, then Coins / Achievements / Shop+ tabs. A **carousel showing 3 item cards at a time** with scroll-snap and page dots; the seasonal item is first. Below that is the "Earn it, can't buy it" achievement row. |
| `Taste.dc.html` | You › Taste (`taste.md`) | Shows the companion's note and the update and next-refresh dates, then the sections: Core taste chips, Current phases (dated), Not into, and How Pip talks to you. Then the learning sources, and Export / Delete taste data. |
| `Companion.dc.html` | Placeholder companion component | Has species, color, accessory, accent and size props. Temporary until the real art is ready. |

Feed and every screen not listed here keep their current design.
