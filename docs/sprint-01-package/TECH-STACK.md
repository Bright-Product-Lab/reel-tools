# Recommended Tech Stack

## Principle
Use the stack already present in the Reel Bin codebase wherever possible. Do not migrate frameworks during this sprint.

## Front end
- TypeScript
- React / existing framework
- Existing CSS/design system
- Responsive browser UI
- Existing video APIs and rendering approach

## Hosting
- Vercel for the cloud application while validating the product.
- Do not use Vercel as the long-term video storage strategy.

Vercel's current platform supports serverless deployment and can later support AI Gateway and sandbox-based workloads, but paid/large-scale video processing should be evaluated only after validation.

## Control-plane database
Recommended future default: Supabase/Postgres.

Use it for:
- auth
- projects
- marks
- players
- teams
- FX presets
- token ledger
- content catalog
- entitlements

For the immediate sprint, a local/mock repository is acceptable if the current app has no backend.

## Video/media
Phase 1:
- browser/local media
- existing Resolve handoff
- no mandatory cloud upload

Phase 2:
- catalog metadata can be cloud-backed
- source media can remain external/local
- preview references only

Future:
- object storage + CDN
- signed URLs
- transcoding pipeline
- protected streaming

## AI
Use Claude as an orchestration/recommendation layer.

AI should:
- rank marks
- propose sequence
- propose FX
- explain choices
- generate structured edit intent

AI should not:
- directly mutate app state
- directly spend tokens
- bypass approval
- invent player data

## DaVinci Resolve
Treat Resolve as the professional editing/rendering adapter.

Existing handoff should remain functional.

## Payments
Deferred.

When introduced:
- subscription/payment provider
- server-side token ledger
- webhook reconciliation
- marketplace payouts

Do not implement payment infrastructure in Sprint 01.

## Observability
Track:
- edit creation
- smart edit proposal
- proposal accepted/rejected
- FX preview
- FX applied
- token spend
- export
- Resolve handoff
- errors

Use a provider that fits the existing stack. Do not introduce a complex observability platform during this sprint.

## Testing
Minimum:
- unit tests for mark/FX/token state
- deterministic Smart Edit fixture tests
- browser smoke test for golden path
- Resolve handoff regression test
- responsive viewport checks

## Security
- no public youth media by default
- validate all AI-returned IDs against project state
- server-authorize token spending once backend exists
- never trust client token balances
- future marketplace media must use signed access
