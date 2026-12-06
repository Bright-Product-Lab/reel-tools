# Sprint 01 Results (2026-12-01)

Branch `tapeman-sprint-01`, built on `V2-studio`. Checked with 32 unit tests and a 88-check browser run (Chrome, synthetic clips). The browser run covers the golden path plus desktop 1440, tablet 820 and phone 390 widths.

| Area | Status | Notes |
|---|---|---|
| A. Existing workflow regression | Pass | Add clips, queue, in/out, players/category/play/zoom, add mark, filter, JSON + CSV export (CSV header unchanged), import, reload persistence. The vertical render (1080×1920) and the hand-off view still work. |
| B. FX on marks | Pass | 10 presets. FX is stored on the mark. Preview is free, Apply needs confirmation (1 token), settings can be changed for free afterward, and Reset keeps the mark. |
| C. Make it Hype | Pass | Team → #12 → style → length → proposal. The proposal can be reordered, FX swapped, plays removed, or the whole thing rejected. Sequence preview is free. Approve costs 5 (+3 per Make it Better). Undo restores the marks and refunds the tokens. The Vertical Maker gets the approved order. |
| D. Tokens | Pass | The balance is the sum of the ledger. The cost is shown before every spend. Export costs 10 and is recorded only after the file saves. Cancel spends nothing. The bundle shows clip + 3 FX + AI help + export + 10 bonus. |
| E. Content library | Pass (sample data) | My Clips / Tape Man Content switch. After the UIL ruling the library sells **templates and effect packs, never footage**: three effect packs you can buy and apply, three templates marked Coming soon. A mock purchase creates an entitlement, and no payment happens. **Use in project** applies an owned pack to the marks on the open clip (preview free, apply included, Undo restores). Nothing is hosted or uploaded. |
| F. Responsive | Pass | No horizontal overflow at 1440 / 820 / 390. The FX, Make it Hype and wallet controls are visible at every width, and the dialogs go full screen on phones. |
| G. Privacy | Pass | The only requests are to this app and Google Fonts. Video never leaves the device. No public profiles, no publishing. |

## Not done in Sprint 01 (by design or deferred)
- The ffmpeg script and the Resolve job carry FX as data but don't render FX yet. Only the in-browser render does.
- The Vertical Maker live preview shows the visual FX, but not the speed changes. The Reel Marker preview and the render show both.
- Make it Hype calls Claude only once `ANTHROPIC_API_KEY` is set in Vercel. Until then, and whenever Claude is unreachable or returns an invalid plan, the built-in rules plan it. Not yet run against the live Claude API (no key in the build sandbox); tested with a mocked server.
- Templates (intro, title card, outro) are listed as Coming soon: they need a renderer in Vertical Maker.
- The logo is 148×98 px, so it is used in the header only. The app icons (192/512) are unchanged until a larger file exists.
- No real-footage check yet: FX strength needs a check on XA20 gym footage.
- Phone: only the Mark flow has had the progressive-disclosure redesign. Export, Hand-off and Content screens keep desktop density on phones.
- Palette and phone layout checked on a 390 px emulated screen, not on a real phone.
