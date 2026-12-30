# Read-only investigations wrote scratch files

On 2026-12-30 two bspotify readers redirected Git output to temporary files. The dispatch forbids reader writes. Both investigations were repeated without scratch copies.

## Evidence

- At 13:13 Toronto time the replay-oracles log recorded a copy of the plan at `/tmp/opencode/bspotify-head.md`. Its blob ID matched the plan at `416f1df`.
- The android-bridge log recorded `/tmp/opencode/jni025/jni.blood`. Its blob ID matched Blood v0.0.25. Both files were created after the 13:13:10 dispatch.
- The initial main status showed only the coordinator's new worktree. Neither reader staged a change. No listening data was involved.
- Searches for `read-only opencode worker scratch` and `handoff-sa` returned no applicable remedy. The stored fixes also did not cover this behavior. The worker logs and matching source blobs establish what was written.

## Status

Resolved for this dispatch. The coordinator verified both copies by blob ID before removing them. Both paths are absent. The 13:15 replay and 13:16 Android retry logs show no file writes. The coordinator reran both source reads successfully against 416f1df and Blood v0.0.25. No worker changed tracked files on main.

Use pipes and numbered slices of Git output for read-only jobs. Check the executed commands as well as Git status, which cannot show files outside the checkout.
