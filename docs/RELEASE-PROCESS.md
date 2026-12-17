# Release process (Reel Bin Studio / reel-tools)

Rodney approves every step marked APPROVE. Nothing is pushed, tagged or released before that.

1. **Plan**: `docs/PLAN-sprint-02.md` lists items, priority and size. APPROVE the items to build.
2. **Build**: one commit per item. `node --test tests/*.test.js`, `tests/smoke_golden_path.py` and `tests/check_file_check.py` must pass.
3. **Release notes**: update `docs/RELEASE-NOTES.md` (Added / Changed / Known issues). Anything untested on real footage or in real Resolve goes under Known issues.
4. **Preview**: APPROVE pushing the branch. Vercel builds a preview link. Rodney tries it with the 5-minute real-footage test.
5. **Release**: APPROVE tag and GitHub release. The release body is the Unreleased section of `RELEASE-NOTES.md`; mark it Pre-release until a real Resolve import passes.
6. **After**: move the Unreleased section under the version heading, start a new Unreleased block, end the session with the decision list.

## Teams between preview links
Each Vercel preview URL is a separate browser store, so teams and rosters do not carry over. Before opening a new link: Data > Back up. On the new link: Data > Restore. For testing, keep using one link until release.

## 5-minute real-footage test
Two or three Canon `MVI_` clips and two or three Panasonic `A011` clips from a real game.
1. Drag them in, make 2 marks each, tag a player.
2. Project: name it, pick the footage folder. Check "found N of M".
3. Save clips: check the file check table (fps, audio, speed), set Canon to Normal (2x), save.
4. Open a saved Canon clip: does it play at normal speed? Does a Panasonic clip have sound?
5. Send to Resolve (test file): do the clips come in online?
Stop rule: if step 3 has not started by minute 45, stop and report.
