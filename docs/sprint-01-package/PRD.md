# PRD — Tape Man Studio Phase 1–2

## Problem
Youth-sports video editing exposes novices to professional editing concepts they do not understand. Parents and athletes want a good-looking player reel, not a lesson in timelines, nodes, masks, keyframes, or Fusion.

Tape Man should abstract editing complexity while preserving professional output and a path to DaVinci Resolve.

## Product promise
**Pick the plays. Pick the player. Make it Hype. Preview. Export.**

## Target audiences
### Primary now
Operator/editor using the tool on local footage.

### Future customer
Parents and athletes attending AAU/travel tournaments and high-level private youth events.

### Future supply side
Videographers and photographers selling event media through Tape Man.

## Phase 1 requirements

### P1 — Preserve current Reel Bin
Keep current base UI, layout, navigation, marking model, clip queue, vertical framing, preview, export and Resolve handoff.

### P1 — Tape Man brand layer
Apply supplied Tape Man logo, primary colors, typography and visual elements without replacing the base information architecture.

### P1 — Mark-level FX
FX must attach to a mark, not merely to a source clip.

A mark may contain:
- source clip
- in/out
- player(s)
- category
- play type
- direction
- note
- crop/zoom intent
- FX preset
- FX parameters
- FX timing
- rank/priority

### P1 — FX panel
Create an interactive beginner-friendly panel.

Primary controls:
- FX preset
- intensity
- duration
- timing
- motion
- focus

Do not expose technical Resolve/Fusion parameters by default.

### P1 — FX presets
Initial set:
1. Impact Zoom
2. Player Lock
3. Speed Ramp
4. Freeze Frame
5. Spotlight
6. Beat Flash
7. Camera Shake
8. Slow-Mo Impact
9. Player Intro
10. Clutch Finish

Every preset needs Preview and Apply.

### P1 — Smart Edit
Flow:
- choose player/team
- choose marked clips
- choose style: Hype / Clean / Recruiting / Social
- Claude proposes sequence and FX
- user previews
- user accepts or adjusts
- only then commit/apply

### P1 — Token mock
Tokens are a product mechanic, not a payment integration yet.

Initial token actions:
- AI help: fixed cost
- FX application: fixed cost where appropriate
- export: 10 tokens
- content purchase: deferred/mocked
- bundle: clip + 3 FX + AI help + export + 10 bonus tokens

Exact pricing constants belong in one config file.

### Phase 2 requirements
Build the data model and UI seams for a Tape Man Content Library without requiring video hosting.

Content types:
- individual clip
- sequence
- game access
- event pass
- photo pack (future)

Discovery:
- event-first underneath
- player-first search on top

Catalog fields:
- event
- date
- venue
- sport
- teams
- game
- player
- jersey number
- content type
- vendor/owner
- price in tokens
- rights status
- availability
- preview reference
- source reference

Phase 2 should initially use catalog/mock records and local/external media references rather than introducing a paid storage dependency.

## Success criteria
Ranked:
1. Technical: reliable state model and Resolve handoff.
2. Business: clear token/bundle value proposition.
3. Workflow: novice can complete golden path without knowing video-editing terminology.
4. Quality: resulting reel looks intentionally edited, not template-generated.
5. Speed: golden path is fast enough to feel useful.

## Guardrails
- Do not change the existing base UI architecture.
- Do not upload customer video by default.
- Do not expose youth-player media publicly.
- Do not invent player statistics.
- Do not make recruiting claims.
- Do not use effects that obscure the play.
- Do not make AI decisions irreversible.
