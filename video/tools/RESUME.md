# Walkthrough videos — how to finish / resume

Goal: two 60 s single-take walkthroughs of the whole site (hook → full scroll → loop back
to the loading dot), with the beat-matched music in `music_edit.wav`.

| Output | Status check |
|---|---|
| `video/halcyon-walkthrough.mp4` (16:9) | done when the file exists |
| `video/halcyon-walkthrough-vertical.mp4` (9:16) | done when the file exists |

## Resume (one command)

From the project root in **Git Bash**:

```bash
bash video/tools/run.sh
```

It skips finished videos, starts the local server if needed, and continues a half-done
recording from its last saved frame (`video/tools/work/<h|v>/walk_frames/`). Each video is
3600 frames (~8 min to record from scratch). Re-running never starts over.

## Files

- `record.mjs` — frame-exact recorder (headless Chrome + virtual clock). Segment `walk` = the single take.
- `export.sh` — adds music, writes the final MP4.
- `music_edit.wav` — 60 s music edit cut on the 120 BPM bar grid (drop at 0:02, loops).
- `work/` — saved frames (temporary, safe to delete once both videos exist).
- The site needs `?capture&hold` support in `js/main.js` (already in place).
