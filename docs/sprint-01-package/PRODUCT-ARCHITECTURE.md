# Product Architecture

## Core model

Tape Man is an abstraction layer over professional video tooling.

```text
Tape Man UI
   |
   +-- Project / marks / player context
   |
   +-- Beginner FX controls
   |
   +-- Smart Edit orchestration
   |
   +-- Token ledger
   |
   +-- Content catalog
   |
   v
Media adapter
   |
   +-- Local browser media
   +-- DaVinci Resolve handoff
   +-- Future cloud media
```

## Important architectural decision
Separate the **control plane** from the **media plane**.

### Control plane
Can be cloud-backed cheaply:
- project metadata
- marks
- players
- teams
- FX presets
- FX parameters
- token balance/ledger
- content catalog
- entitlements
- audit/history

### Media plane
For now:
- local uploads
- local file references
- browser previews
- existing Resolve handoff

Future:
- object storage/CDN
- vendor uploads
- transcoding
- protected streaming

This avoids paying for video storage before the business is validated.

## State layers

### Project
Contains team, opponent, date, sport, source references and selected player.

### Clip
Represents a source media item.

### Mark
Represents a meaningful player/play segment and is the primary FX attachment point.

### Edit
Represents an ordered set of marks plus style and output settings.

### FX
Represents a named preset and parameter payload.

### Entitlement
Represents what a token balance or content purchase unlocks.

### Token ledger
Immutable transaction records:
- grant
- spend
- refund
- purchase
- bonus

Never mutate a token balance without recording a ledger event.

## Adapter boundary
Create a renderer/editor interface so the product does not hard-code itself to Resolve.

Conceptually:

```ts
interface EditAdapter {
  preview(edit: Edit): Promise<PreviewResult>
  apply(edit: Edit): Promise<ApplyResult>
  export(edit: Edit, output: OutputSpec): Promise<ExportResult>
  handoff(edit: Edit, target: "resolve"): Promise<HandoffResult>
}
```

Phase 1 may implement Resolve + existing browser capabilities. Other adapters remain future work.

## AI boundary
Claude should return structured edit intent, not arbitrary UI instructions.

Example:

```json
{
  "style": "hype",
  "marks": ["mark_01", "mark_07", "mark_12"],
  "fx": [
    {"markId": "mark_07", "preset": "impact_zoom", "intensity": 0.7}
  ],
  "sequenceReason": "Strong hook followed by escalating scoring plays",
  "requiresApproval": true
}
```

The application validates this object before applying it.

AI never writes directly to the renderer.

## Future marketplace
Keep vendor ownership separate from media ownership and customer entitlement.

Do not bake marketplace assumptions into the current UI.
