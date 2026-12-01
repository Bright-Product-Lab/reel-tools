# Tape Man Studio — Sprint 01 Build Package

## Purpose
Direct Claude Desktop/Claude Code through the next build sprint for the existing Reel Bin Studio app.

## Product thesis
Tape Man turns youth-sports footage into player content.

## Sprint scope
Phase 1: Tape Man Studio foundation
- Preserve the existing Reel Bin interaction model.
- Add Tape Man branding.
- Add beginner-friendly mark-level FX controls.
- Add a "Make it Hype" smart-edit flow.
- Add preview-first editing.
- Add fixed-token accounting as a mocked product layer.
- Preserve DaVinci Resolve as the professional editing/rendering path.

Phase 2: Tape Man Content Library foundation
- Allow the user to choose from Tape Man-owned/catalogued content in addition to local uploads.
- Model sequences, game access, and event passes.
- Keep actual hosted video storage/payment/payout infrastructure mocked or deferred.

## Explicit non-goals
- No marketplace for third-party vendors yet.
- No production payment processor.
- No production video hosting requirement.
- No full multi-user collaboration.
- No redesign of the existing Reel Bin workspace.
- No replacement of DaVinci Resolve.
- No large FX library.
- No automatic public sharing of youth-player media.

## Core user
Initial user is Rodney/operator. The UX must be novice-friendly because the eventual customer is a parent/athlete, but Phase 1 is validated by the operator workflow.

## Golden path
1. Add 10 clips.
2. Filter/tag by play.
3. Choose team and player #12.
4. Apply marks.
5. Select "Make it Hype."
6. Review proposed clips/FX.
7. Preview.
8. Adjust beginner-friendly controls.
9. Spend tokens for AI help and export.
10. Hand off to Resolve or export a browser preview/render where currently supported.

See SPRINT-01.md for the exact implementation sequence.
