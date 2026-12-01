# Sprint 01 — Build Directive

## Sprint goal
Turn the existing Reel Bin Studio into the first Tape Man Studio experience without replacing the existing UI or Resolve workflow.

## Golden path acceptance test

A novice should be able to:

1. Open Tape Man Studio.
2. Add or select 10 local clips.
3. Choose a team.
4. Select player #12.
5. Apply/confirm marks.
6. Select "Make it Hype."
7. Receive a proposed sequence and FX.
8. Preview it.
9. Adjust FX with beginner controls.
10. See token costs.
11. Approve AI/FX operations.
12. Export for 10 tokens or hand off to Resolve.

## Implementation order

### 1. Establish current architecture
Before modifying code:
- inspect repository
- identify framework
- identify current state management
- identify video/rendering code
- identify existing mark schema
- identify Resolve handoff implementation
- identify all existing UI components

Do not rewrite.

### 2. Create a domain layer
Introduce typed models/interfaces for:
Project, Clip, Mark, Edit, FXPreset, TokenLedgerEntry, ContentAsset.

Map the existing Reel Bin data into these models without breaking existing import/export.

### 3. Add Tape Man brand tokens
Use the existing Tape Man logo/colors provided by the owner.

Do not invent a new brand system.

Create semantic tokens such as:
- tm-background
- tm-surface
- tm-accent
- tm-text
- tm-muted
- tm-success
- tm-warning

Apply them selectively around the existing UI.

### 4. Build mark-level FX model
FX belongs to Mark.

Do not attach FX only to Clip.

### 5. Build FX panel
Preserve the current workspace.

Add the FX controls as an extension of the current editor.

Primary controls:
Preset / Intensity / Duration / Timing / Motion / Focus.

### 6. Implement 10 presets
Start with deterministic, testable behavior.

Do not build a generalized effects engine unless the existing code already supports one.

### 7. Build Preview
Preview must use the same edit state that export/handoff uses.

No separate fake preview logic.

### 8. Build Make it Hype
Inputs:
- selected player
- candidate marks
- style
- desired duration

Output:
structured proposal containing:
- ordered marks
- selected FX
- FX params
- rationale

Require user approval before applying.

### 9. Build token mock
Create a token wallet and ledger UI.

Use fixed constants from TOKEN-ECONOMY.md.

Preview = free.
Apply/spend = explicit confirmation.

### 10. Phase 2 content-library seam
Add a source selector:

- My Clips
- Tape Man Content

Tape Man Content initially uses mocked catalog records and local/external references.

Build event-first browsing and player-first search.

Do not build uploads, storage, payouts, or marketplace infrastructure.

### 11. Regression
Verify:
- existing marking
- existing vertical framing
- existing keyframes
- existing logo
- existing export
- existing Resolve handoff
- marks import/export

## Definition of done

### Technical
- no existing core workflow regression
- typed domain model
- FX attached to marks
- deterministic FX presets
- structured AI proposal
- token ledger abstraction
- Phase 2 catalog abstraction

### Business
- visible token value
- visible bundle concept
- content library demonstrates future purchase behavior

### Workflow
- golden path works without requiring Resolve knowledge

### Quality
- effects improve the play rather than obscure it

### Speed
- no unnecessary modal steps
- preview is immediate where technically possible

## Explicitly do NOT build
- production auth
- production payments
- video hosting
- vendor onboarding
- marketplace payouts
- third-party uploads
- public player profiles
- social publishing APIs
- automatic recruiting claims
- large FX library
- full cloud rendering pipeline
- mobile native app
