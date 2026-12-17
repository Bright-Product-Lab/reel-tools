# Plan: footage-to-delivery fixes (branch tapeman-sprint-01)
Status: items 1-9 approved 2026-12-06. Built locally and committed (NOT pushed): 1, 2, 3, 4 (path warning; real Resolve test is spike B), 5 (manual-open step already in guide; spike C remains), 6, 7 (process doc: Back up / Restore), 9. Item 8 (screen cleanup) not started. Date: 2026-12-06.
Goal (done means): from a game's footage, marks become named clip files per player, in a folder you know, and those clips open in Resolve (or go to the cropper) without hunting for files.

## Release workflow (from now on)
1. Plan and priority list (this file) -> Rodney confirms what to build.
2. Build only the confirmed items. One commit per item. Tests run.
3. Preview on a Vercel preview URL. Release notes drafted in `docs/RELEASE-NOTES.md`.
4. Rodney approves. Only then: push, tag, GitHub release with the notes.
No push, tag or release happens without step 4.

## Where things stand
- Pushed to the branch (previews exist): guided Resolve checklist + timeline file, UI cleanup (task bar, 3-color status, notices, help sheet), Companion column removed, active-team memory.
- NOT committed, NOT pushed: "Save clips from marks" (js/clips.js) and its buttons. The cutting step works in a probe (MP4 with audio) but the in-app flow failed its test. Parked until item 1 is decided.

## Priority list
| # | Item | Why | Type | Size |
|---|---|---|---|---|
| 1 | Project: name it, pick one project folder, confirm the "Source" folder name, create an empty "Clips" folder up front | Removes the typed-path step and gives clips a home before Hand-off or Cropper | Build (needs spike A) | M |
| 2 | Save clips from Marks (one file per mark, a copy per tagged player) into the project's Clips folder | Critical: nothing can be posted or sent without clips | Build (code exists, uncommitted) | S after 1 |
| 3 | Mark ends with two choices: "Save clips from marks" or "Send marks to cropper" | Closes the workflow gap | Build (exists) | XS |
| 4 | Resolve cannot find files | Likely cause: footage in subfolders (A011 files are in fishbowl/), guessed file names and type | Spike B, then fix | M |
| 5 | Resolve project does not open by itself | Free Resolve 21 may block outside scripting | Spike C, then decide | S |
| 6 | Release notes + release process | Needed for GitHub versions | Docs | XS |
| 7 | Teams and rosters not carried between links | Each preview link is a separate browser store | Decide D, then fix | S |
| 8 | Cleanup carry-over: Marks list, Team panel, Frame screen, Export, Content, phone task bar | Same clarity rules on every screen | Build | M each |

## Spikes (each is a 5-minute test with real XA20 footage, not synthetic)
- A. Absolute path from the browser. Browsers can pick a folder and write into it but cannot tell us its full /Volumes/... path. Test: after picking the project folder, can a timeline file with a relative or name-only path import into Resolve with media online? If not, the typed path stays, but it is asked once per project, pre-filled, and checked.
- B. Subfolders. Pick the footage folder in the browser, scan it, record each clip's real relative path. Pass if all 19 marks' clips come in online on first import.
- C. Resolve scripting on free 21.2.1: does Workspace > Scripts exist? If no, auto-open is not possible without Studio; the route becomes "double-click the project file" (a .drp or a folder of clips) and we say so up front.
- Stop rule for every spike: if there is no pass or clear fail by minute 45, stop and report.

## Decisions needed (one line each)
1. Approve items 1, 2, 3 as the first build? (yes / change)
2. Project folder layout: `<Project name>/Source` and `<Project name>/Clips`. OK, or other names?
3. Should Source be moved/copied into the project, or just linked in place (footage is large)?
4. Item 5: if Scripts is missing in free Resolve, accept manual open of the project?
5. Item 7: use one fixed link for testing, or build a team export you carry over?

## Item 9 (proposed, not approved): Canon slow-mo speed per file
- Rodney's answer: Canon `MVI_` files report 59.94 fps and play at half speed. Earlier note (29.97 fps) is superseded; file check rule for `MVI_` changes to 59.94, no audio.
- File check flags each `MVI_` file as "slow-mo" and shows a speed picker per file: Slow-mo (1x), Normal (2x), Custom.
- Clip cutting plays the source at the chosen rate while recording; file name carries the speed tag.
- Test: ffmpeg-made 59.94 fps file stamped to play at half speed; check output duration is half and audio absent.
- Risk: browser may not hold 59.94 fps at 2x on real Canon files; needs real-file test.
