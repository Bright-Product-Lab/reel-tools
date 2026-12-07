# Release notes (draft, not released)

## Unreleased: tapeman-sprint-01 (pre-release candidate)
Pre-release. Tested with synthetic clips in a browser; not yet through real Resolve.

### Added
- **File check before cutting clips.** The Save clips dialog now plays each source file briefly and shows measured frame rate and audio next to what the camera should give (Canon `MVI_` = 29.97 fps, no audio; Panasonic `A011` = 59.94 fps, with audio). Mismatches show a gold warning and the button reads "Save clips anyway". After each clip is cut it is checked again; the summary lists any clip that lost audio or dropped frame rate.
- **Canon slow-mo speed per file.** Canon `MVI_` files (59.94 fps, no audio, stamped to play at half speed) are flagged in the file check. Each file has a speed picker: As shot, Normal (2x, the default for Canon), or Fast (4x). Clips are cut at that speed and the file name carries it (e.g. `_2x`). Tested on synthetic files only.
- **Offline-clip warning in Send to Resolve.** If some marked clips were not found in your footage folder, a gold notice lists them and says how to fix it before the timeline file is saved.
- Project dialog never dead-ends: it says why Save is locked, reports a cancelled or blocked folder pick in plain words, and offers "Skip for now: save clips to Downloads".
- Project folder pickers now say which folders Chrome refuses (a whole drive, Desktop, Documents, Downloads, home) and what to pick instead.
- Project: name it, create the project folder with an empty Clips folder up front, pick the footage folder (stays where it is; clips are found in subfolders). Full path is asked once, only for Resolve.
- Save clips from marks: each mark becomes its own MP4, one copy in each tagged player's folder under Clips, cut in this browser from the files on your Mac (real time). Mark now ends with "Save clips from marks" or "Send marks to cropper".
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
- Save clips needs Chrome (folder access) and re-encodes in real time; audio capture and Resolve opening these MP4s are untested on real XA20 footage. Clips cannot be cut from files that are not loaded (drag them in again).
- Resolve timeline file now uses the real subfolder paths found by the scan; still untested in real Resolve.
- Resolve project does not open by itself on free Resolve: manual open, one clear step (planned).
- Teams and rosters are stored per browser address; use Data > Back up / Restore to move them.
- Phone does not show the task bar.

- Known issue: frame rate is measured from about 1.5 s of playback, so it is reliable for standard rates only; unknown camera prefixes are reported but not judged. Audio detection depends on the browser; "audio unknown" is possible. Not yet tried on real XA20, Canon or Panasonic files.
