# Claude Build Instructions — Tape Man Studio

You are implementing Sprint 01 of Tape Man Studio.

## Non-negotiable constraints

1. Start by inspecting the existing Reel Bin Studio codebase.
2. Do not rebuild the application.
3. Do not replace the current base UI.
4. Preserve current interaction patterns.
5. Extend existing components when possible.
6. Do not migrate frameworks.
7. Do not introduce a new state-management library unless the current architecture cannot support the requirement.
8. Do not introduce cloud video storage.
9. Do not implement payments.
10. Do not implement the vendor marketplace.
11. Do not remove DaVinci Resolve handoff.
12. Do not make AI changes irreversible.
13. Do not spend tokens without explicit confirmation.
14. Do not expose technical FX terminology in the primary user experience.
15. FX is attached to MARKS.
16. Preview must be free.
17. Use the Tape Man brand assets supplied by the owner.
18. Do not invent new colors or logos.
19. Do not invent player statistics or recruiting claims.
20. Keep youth media private by default.

## Working method

Before coding:
- inspect package.json
- inspect source tree
- inspect current data structures
- inspect mark persistence/import/export
- inspect video rendering
- inspect Resolve handoff
- identify reusable components
- write a short implementation plan

Then implement in small vertical slices.

After each slice:
- run existing tests
- run type checking
- run build
- manually test the golden path

## Product behavior

The golden path is:

10 clips
→ choose team
→ choose #12
→ marks
→ Make it Hype
→ AI proposal
→ preview
→ adjust
→ approve
→ token spend
→ export or Resolve

## AI contract

Claude returns structured JSON edit intent.

Validate:
- mark IDs exist
- player IDs exist
- FX preset exists
- numeric parameters are within bounds
- output duration is valid

AI cannot directly mutate state.

## UX language

Prefer:
- Make it Hype
- Make it Clean
- Make it Recruiting
- Player Lock
- Impact Zoom
- Preview
- Apply
- Make it Better

Avoid:
- Fusion node
- keyframe curve
- easing function
- compositing graph
- technical codec language in the main workflow

## Design principle

The user should choose what they want the video to accomplish.

Tape Man chooses how to technically accomplish it.

## When uncertain

Do not guess silently.

Document the uncertainty in:
`docs/SPRINT-01-DECISIONS.md`

and continue only when the choice does not affect architecture or data integrity.

## Stop conditions

Stop and ask before:
- changing the base UI structure
- changing the existing mark data contract incompatibly
- replacing the Resolve handoff
- adding a paid infrastructure dependency
- introducing a new framework
- storing user video in the cloud
- changing token economics
