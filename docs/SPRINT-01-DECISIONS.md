# Sprint 01 Decision Log

The package that defines the sprint is in `docs/sprint-01-package/`. This file lists what the code inspection found and the decisions made while building.

## What the inspection found (2026-12-01)

| Package assumption | What the repo actually has |
|---|---|
| TypeScript + React, `package.json`, tests, type checking, a build | A static PWA in plain JavaScript (IIFE modules on `window.RBS`). No build step, no `package.json`, no tests. Deployed to Vercel as static files. |
| A state-management layer | `js/store.js`: localStorage with a few keys plus a tiny event bus (`RBS.on` / `RBS.emit`). |
| Mark schema | `{id, start, end, team, category, players:[{name, number}], zoom, plays[], directions[], notes[]}`, stored per clip name in `rbs_marks_v1`. |
| Video rendering | `js/vertical.js`: `drawFrame()` paints both the live 9:16 preview canvas and the in-browser MediaRecorder render. It also builds an ffmpeg script. |
| Resolve hand-off | `js/handoff.js` writes a `.rbjob.lua` job. `resolve-bridge/Reel Bin Import.lua` builds the timelines inside Resolve. |

---

### 2026-12-01: Stay in plain JavaScript and check the types with JSDoc
Context: the package asks for TypeScript and typed domain models, and also says "do not migrate frameworks".
Options: (a) add TypeScript and a build step; (b) plain JS with JSDoc `@typedef` plus `// @ts-check`.
Decision: (b).
Why: adding a build step changes the deploy, which is a stop condition. JSDoc gives typed models without a compiler.
Impact: the domain models live in `js/tm/domain.js` as JSDoc typedefs. Unit tests run with `node --test tests/*.test.js`. There is still no `package.json`, so the Vercel deploy is unchanged.
Revisit when: the app moves to a framework.

### 2026-12-01: Make it Hype uses a local, deterministic proposer that follows the AI contract
Context: the package says Claude returns structured JSON edit intent. A static page can't call Claude without a server and a paid API key. Adding either is a paid infrastructure dependency, which is a stop condition.
Decision: `TM.smartEdit.propose()` builds the proposal with rules (rank by play type and length, choose FX by style). It outputs exactly the JSON shape from PRODUCT-ARCHITECTURE.md, and the app validates it with the same validator a Claude response would go through.
Why: the golden path runs today, the proposal can be tested with fixtures, and replacing the proposer with a Claude call later is a one-function change.
Impact: the rationale text is written by rules, not by AI. The UI labels it "Tape Man suggests", not "AI".
Revisit when: Rodney approves a Vercel serverless function and an Anthropic API key. **Open question 1.**

### 2026-12-01: Brand values come from the existing Tape Man page in this repo
Context: the package says to use the supplied brand assets and not invent colors or logos, but it includes no logo file and no hex values.
Decision: use the Tape Man palette already shipped in `tap-logger-v2.html` (near-black `#0e0e0f`, panel `#1a1a1c`, line `#2c2c30`, grey `#8a8a90`, text `#f2f2f3`, record red `#e3170a` / `#a51006`) and its text wordmark ("TAPE" + red "MAN"). These become the `--tm-*` tokens. The existing RDX colors stay on the base workspace.
Impact: the brand shows up in the header wordmark, the page title, and the new Tape Man panels (FX, Make it Hype, Wallet, Content). The base layout is unchanged.
Update 2026-12-04: Rodney supplied `Tape_Mark.png` (148×98, black on transparent). It sits on a light plate in the header, saved as `icons/tape-mark.png`. It is too small for the 192/512 app icons, so those stay as they were. Revisit when a vector or 1024 px file exists.

### 2026-12-01: FX is stored as optional fields on the mark
Decision: a mark may gain `fxPresetId`, `fxParams {intensity, duration, motion, focus}`, `fxTiming` and `rank`. These fields are only present when FX has been applied.
Why: FX belongs to the mark (SPRINT-01 §4). Optional fields keep every existing file valid.
Impact: the JSON export and backup include these fields. Import keeps them, and a file without FX fields does not erase existing FX. The CSV export is unchanged.

### 2026-12-01: Preview and render share one FX function
Decision: `TM.fx.renderFrame()` and `TM.fx.timeAt()` are the only FX code. The Reel Marker preview canvas and Vertical Maker's `drawFrame()` (live preview and in-browser render) both call them.
Why: SPRINT-01 §7 says no separate fake preview.
Impact: the ffmpeg script and the Resolve job carry the FX settings as data, but they don't render FX yet (Resolve: Sprint 02). The in-browser render does render them.

### 2026-12-01: Player Lock means steady framing, not auto-tracking
Context: the README notes that auto-tracking drifted on real footage. Player Lock in FX-SYSTEM.md says "tracking/framing".
Decision: Player Lock holds a tighter, steadied frame toward the mark's Zoom tag side (Focus: player). It does no motion tracking.
Revisit when: tracking is reliable on real XA20 gym footage.

### 2026-12-01: When tokens are spent
| Action | Cost | When charged |
|---|---|---|
| FX Preview | 0 | never |
| FX Apply (putting a preset on a mark, or switching to a different preset) | 1 (`FX_APPLICATION`) | after confirmation |
| Changing the settings of the FX already on a mark ("Update") | 0 | FX parameters stay editable |
| Approve a Make it Hype proposal | 5 (`SMART_EDIT`); a "Make it Better" revision adds 3 (`AI_HELP`) | after confirmation, when applied |
| In-browser export (Render vertical video) | 10 (`EXPORT`) | confirmation before the render; the spend is recorded only after the file is saved |
| Resolve hand-off | 0 | the operator's pro path stays free in Phase 1 |
| Tape Man Content | the asset's `tokenPrice` | after confirmation |
Why: "failed operations should not consume tokens" is met by recording the spend only after success. Balance = sum of the ledger, and no mutable balance is stored. Starting mock grant: 50 tokens.
Revisit when: the token ledger moves to a server.

### 2026-12-01: Tape Man Content is a new step with sample data
Decision: a new rail step, Tape Man Content, plus a My Clips / Tape Man Content switch on the clip queue. The catalog is a fixed set of mock records in `js/tm/catalog.js`, clearly labeled "Sample". It has no real player names and no statistics. A mock purchase writes a ledger spend and an entitlement. No payment, no hosting, no upload.

---

### 2026-12-01: Tests without a build system
Decision: `tests/tm.test.js` (28 unit tests, `node --test tests/*.test.js`) and `tests/smoke_golden_path.py` (63 browser checks with Playwright + Chrome: `python3 -m http.server 8765` in the repo, then `CLIPS=<folder of mp4s> python3 tests/smoke_golden_path.py`).
Impact: the smoke test uses synthetic clips. It proves the wiring, not how the FX look on real gym footage.

### 2026-12-01: Demo delivery for Tape Man Content (no hosting)
Context: hosting is deferred to Phase 4. Without it, a purchase in the demo ended at "Owned", which left the business criterion "content library demonstrates future purchase behavior" half met.
Decision: Use in project on an owned item opens a file picker. The chosen local file joins My Clips and gets a TAPE MAN badge, and the link is saved in `tm_content_links_v1`. A file stands in for the hosted video: no upload, no storage, no payment.
Revisit when: Phase 4 hosting (signed URLs) replaces the file picker with a download. Superseded in part by the UIL entry below.

### 2026-12-02: UIL constraint on hosting full games
Context: Rodney tried hosting a full game so users could scrub footage and mark their own clips. He learned that hosting a full game violates UIL rules unless both schools give permission, plus other qualifiers. Not independently verified; recorded as stated by Rodney.
Decision: Full-game hosting is off the roadmap. Phase 4 is not "host games". Users bring their own footage and Tape Man stores none of it.
Impact: see the next entry. The earlier file-picker bridge (Use in project adding a file to My Clips, `tm_content_links_v1`) was removed.
Revisit when: UIL (or both schools in writing) clears a specific hosting case, or Rodney decides on short Tape Man-made clips only.

### 2026-12-04: Content library reframed as templates and effect packs
Decision: `js/tm/catalog.js` now has collections (Hype Packs, Intros/Outros/Titles) and two asset types. `fx_pack`: a named list of FX slots (Game Day Hype, Clutch Moments, Spotlight Reel). Slot 0 goes to the first play, the rest cycle through the other slots in play order. `template`: intro, title card and outro, listed as Coming soon and not purchasable until Vertical Maker can render them. No clip, sequence, game or event-pass types remain, and a unit test fails if one comes back.
Use in project on a pack: preview (free), apply to the open clip's marks (included, no extra tokens), Undo restores the exact earlier FX. Impact: the buy-to-use loop is still demonstrated end to end, with no footage involved.
Revisit when: templates get a renderer, or packs need per-sport variants.

### 2026-12-04: Make it Hype calls Claude when a key exists
Decision: new `api/hype.js` (Vercel function). The browser sends play metadata only: opaque ids, play type, length, category, and whether a label exists. Names, jersey numbers and video never leave the device (a unit test and a browser test check this). Claude's JSON goes through `smartEdit.fromRemote()` and then the same `validate()` as the rules. If the endpoint is missing, has no key, times out or returns anything invalid, the built-in rules plan it. The proposal shows "planned by Claude" or "built-in rules". Approval cost is unchanged (5 tokens).
Setup: add `ANTHROPIC_API_KEY` in Vercel project settings (optional `HYPE_MODEL`, default `claude-sonnet-5-5`). Without it nothing changes for users.
Risk: a paid dependency. Each proposal and each Make it Better is one API call, so token prices should be checked against real API cost before launch.

### 2026-12-05: Two-hue palette, banner logo, phone layer
Decision (palette): the RDX teal/lime/orange/fuchsia are replaced by two hues only: Tape Man red (`#E3170A` family, tints to `#FDE1DE`) and charcoal mocha (`#120E0D` to `#EFE6E1`). Layers and hierarchy come from lightness steps, not extra colors. The old green "success" and gold "warning" tokens are now pale red and light mocha, so success/warning are told apart by wording and position, not color. This differs from the green-means-good rule in the style notes, on Rodney's instruction.
Decision (banner): `icons/tape-mark.png` in the header at 50% opacity on a light plate; on phones it is 40% of the desktop size (34 px to 13.6 px).
Decision (phone, 700 px and under): `css/tm-mobile.css` + `js/tm/mobile.js`, presentation only, desktop unchanged. Step order: **Mark → Clips → Style → Export**, with **More** for team, all marks, Tape Man Content, Hand-off (free), tokens, back up and restore. A bottom tab bar replaces the rail. Clips, Style, Team and More open as bottom sheets. The Mark screen shows only video, transport, who, play type and one big Add mark; Category, Zoom, Direction, Note and the frame/speed controls sit behind "More tags". Small captions and hints are hidden on phones. Controls are raised, pressable buttons (bevel, edge, pressed-in state). The Mark screen went from about 4,000 px of scroll to about 930 px.
Not done: Export (Vertical Maker), Hand-off and Tape Man Content screens still use the desktop density on phones. They sit behind the same tab bar but have not had the density pass.
Resolve hand-off: stays free (Rodney, 2026-12-05). Token prices: fine for now.

### 2026-12-05 (later): Netflix-style phone flow, white nameplate in the banner
Decision (banner): Rodney's white filmstrip nameplate (`icons/tape-nameplate.png`) replaces the mark in the header, white on the dark header at 50% opacity. Desktop 40 px tall, phone 30 px (75%, not 40%): the TAPE letters stop reading below about 24 px. Revisit if he wants it smaller.
Decision (phone IA, direction: model the Netflix mobile experience): browse first, open to act, everything else in a sheet.
- **Clips = home.** Filter chips (All / To mark / Marked), a billboard for the next clip with one red "Mark this clip" button, and horizontal rows (To mark, Marked) of poster cards. Posters are one frame per clip, drawn on the phone from the local file and never uploaded. Empty state is one "Add clips" button.
- **Tap a clip = detail screen.** Back to Clips, title and meta, video with a fullscreen corner button, scrubber, three transport buttons, then a row of five icon actions (Set in, Set out, Tags, Marks, Style), the In/Out readout, Who and Play rails. Add mark is a sticky bar above the tab bar, always one tap away.
- **Sheets:** Tags (category, zoom, direction, note, plus frame-step, speed, 0:00 and end), Style, Team, More. "More tags" in-page toggle removed.
- **Tab bar order is now Clips, Mark, Style, Export, More** (was Mark first), matching the work order: pick a clip, mark it, style it, export.
Implementation: `js/tm/mobile.js` moves the secondary rows and controls into the Tags sheet on phones only and puts them back when the screen widens; a browser test checks that. Desktop is unchanged.
Not done: Export (Vertical Maker), Hand-off and Tape Man Content still use desktop density. Thumbnails need a browser that can decode the clip; if not, the card shows a film icon.

### 2026-12-05 (later still): Dock auto-hide and hub overlay, phone only
Decision: the bottom tab dock exists at 700 px and under only. Tablet and desktop keep the vertical icon rail and its hub overlay (checked at 701, 820, 1024, 1440). On phones the dock hides after 10 seconds without a touch, scroll, key or input, leaving a thin reveal handle. Tap or drag the handle up: the five steps open as large tiles in a hub card, and the screen behind it blurs progressively (0 to 18 px, following the finger while dragging). Pick a tile, tap the blur, press Esc or drag the card down to close. The hub never auto-hides while open, and the dock stays hidden after a pick until the handle is used again. The sticky Add mark bar drops down to the handle when the dock is hidden. `prefers-reduced-motion` skips the animation.
Fix in the same change: Style and Team sheets did not open from the Clips home (their panels sit in the hidden player column). They do now, with a browser test.

## Open questions for Rodney
1. Add `ANTHROPIC_API_KEY` in Vercel to turn Claude on for Make it Hype? (Answered: build it. The key is the only step left, and it is yours to add.)
2. Logo: nameplate is in the header. For app icons (home-screen icon) a square version of the mark is still needed.
3. Answered: Resolve hand-off stays free.
4. Answered: reframed as templates and effect packs (done).

## Resolve hand-off rebuilt as a guided checklist (after the first real-world attempt failed)
- Why: the helper-app route gave no expectations, hit a Gatekeeper wall, and a free-Resolve Scripts menu may not exist (21.1+). Nothing was verifiable by the user.
- Primary route is now a timeline file (FCPXML 1.9, `js/fcpxml.js`) opened with Resolve's File > Import > Timeline. No helper, Terminal or Accessibility.
- Each step shows: what you'll see, done when, and a collapsed "if something is blocking you". A one-clip test file comes first. "It didn't work" branches to four diagnoses.
- Helper app kept under Advanced with a pre-check (Workspace menu must show Scripts) and a Gatekeeper pre-warning.
- Not carried by the file: look, vertical framing, name bug, render queue. Honest limit stated in the UI.
- Untested: real Resolve import. Structure is validated (XML parses, whole-frame times, escaped names) only.

## UI cleanup pass: Mark + Hand-off (user feedback: unclear golden path, too many captions, poor status colors and errors)
- Task bar on Mark, Frame, Send: task title, one status line, 3-step stepper (Mark > Frame optional > Send), one green primary button, "How this works".
- Captions removed from markup; their text now lives in one "How this works" sheet per screen (`js/ui.js`).
- Progressive disclosure: Zoom/Direction/Note under "More tags"; Team setup folded on first visit; Back up/Restore under "Data"; CSV/Import/Export/Frame vertical under "More" in Marks; planned targets removed from the Hand-off list.
- Status palette is three colors: green = done or next action, gold = needs attention, red = failed. Primary buttons are green.
- Toasts replaced by a notice: green auto-clears; gold and red stay until closed (X or Esc), can carry a fix button and short numbered fix steps. Hand-off failures use it.
- Phone: stepper/task bar not shown (phone keeps its tab bar). Open decision.
