# Playback mixed devices and lost play boundaries

At e429273 the coordinator's synthetic audit passed 11 checks and failed three. A missing position after stop started another play, a change during buffering reused the old play, and a second device inherited 2,000 ms. Integration is on hold pending one worker retry and a fresh audit.

The searches for `bspotify` and `playback buffering missing position transition device change` found no applicable fix. The failed assertions and the transition branches in core/playback.blood identify the affected cases.

During recovery the installed OpenCode CLI rejected a provider argument to `models`. Lookup for `opencode models Unexpected positional argument` returned unrelated transport and provider issues. The usage text lists flags only. Check the exact worker model separately before dispatch.

The coordinator reproduced 11 passing and three failing tests on Blood 0.0.25. The audio hardware remedy from the fix registry does not apply to synthetic state transitions. Listing all models and matching the exact ID succeeded. The retry started on the requested eco model.

## Retry audit

The first three regressions passed in the worker's focused run. A separate check repeated the restart test with a buffering callback between the confirmed stop and playback of the same URI. The play ID stayed at 1 instead of 2. The copied test file also captured an intentional mutation of the schema test during the worker's negative control. Discard that control result and recheck from the committed tree. The search for `Blood optional enum assertion schema buffering restart` returned no applicable remedy.

## Confirmed blocker at efecac5

The committed playback check, workspace check, lint and tests all exited 0 with 14 tests and no lint findings. A clean archive of efecac5 with only the extra case below yielded 14 passed and one failed, exit 1. The schema test passed. The restart assertion failed with `1 != 2`.

To reproduce, copy the existing near-zero restart test into a disposable checkout. Keep its device, session, boot, URI and 180,000 ms duration. Use the following samples, with equal capture and elapsed times.

| Sequence | Time in ms | State | Position in ms | Expected play ID |
|---|---|---|---|---|
| 1 | 0 | Playing | 0 | 1 |
| 2 | 2,000 | Stopped | 180,000 | 1 |
| 3 | 2,500 | Buffering | 0 | 1 |
| 4 | 3,000 | Playing | 0 | 2 |
| 5 | 5,000 | Playing | 2,000 | 2 |

Run `blood test core/playback_tests.blood` on 0.0.25. Check the ID at step 4 before counting the final segment. Buffering contributes zero time. Total listening should be 4,000 ms across two plays.

The restart check consults only the immediately prior state. The buffering callback replaces the stop, and the pending media change flag stays false for the same URI. Preserve confirmed ending evidence across buffering and consume it once on restart. Keep the missing-position, ordinary resume and seek controls. The one allowed retry is spent. Keep the branch isolated pending a new assignment.
