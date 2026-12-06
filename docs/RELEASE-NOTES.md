# Release notes (draft, not released)

## Unreleased: tapeman-sprint-01 (pre-release candidate)
Pre-release. Tested with synthetic clips in a browser; not yet through real Resolve.

### Added
- Guided "Send to DaVinci Resolve" checklist: test with one clip first, then the full timeline file (FCPXML 1.9, File > Import > Timeline). Each step says what you will see; "It didn't work" gives numbered fixes.
- Task bar on Mark, Frame and Send: task title, status line, 3-step tracker, one primary button, "How this works" sheet.
- Notices replace toasts. Green clears itself; gold and red stay until closed and can carry a fix button and steps.
- Active team is remembered across reloads.
- Netflix-style phone flow, phone dock auto-hide with hub overlay, Tape Man nameplate, Tape Man Content library (sample), FX panel, Make it Hype, wallet.

### Changed
- Status colors reduced to green (done or next), gold (needs attention), red (failed). Primary buttons are green.
- Captions moved out of screens into one help sheet per screen.
- Zoom/Direction/Note under "More tags"; Team setup folded on first visit; Data and More menus.
- Companion column removed from Send; the helper app is under Advanced.

### Known issues
- Resolve import is untested in real Resolve. The helper app route may not work on free Resolve 21.
- Clips are not yet created from marks (planned, see docs/PLAN-sprint-02.md).
- Source folder is a typed path; footage in subfolders may show as Media Offline in Resolve.
- Teams and rosters are stored per browser address; use Data > Back up / Restore to move them.
- Phone does not show the task bar.
