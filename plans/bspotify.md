# bspotify implementation plan

Build a private listening history from Spotify playback and user-supplied exports. Prove one phone can log a play over mobile data, survive a disconnect and replay it exactly once before expanding into historical analysis.

## Delivery and decisions

The approved preparation milestone initializes Git, saves this contract and the [one-card prompt](../prompts/bspotify-card.md), and migrates the shared skill to `$blood-app` in linux-config. No workers launch during preparation. The future product milestones below are independently checkable. A card is not proof of a shipped capability.

- [x] Start from an empty folder on local `main`. No pre-existing files, Git history or configured remote. The later [publication approval](github-publish.md) covers main only.
- [x] Verify pins and original CSV shape. Record ownership, dependency order, acceptance gates and rollback.
- [x] Supply the linked worker prompt for `opendesign/deepseek-v4.1-flash-eco`.
- [x] Rename the skill, retain the rewrite workflow and bootstrap, apply the new source and archive the old copy after comparison.
- [ ] M1. Pin the workspace and prove shared playback contracts.
- [ ] M2. Store events, pair devices and serve the live view.
- [ ] M3. Capture Android playback and prove phone delivery. This is the first user-facing milestone.
- [ ] M4. Backfill historical sources and reconcile overlaps.
- [ ] M5. Preserve and compare playlist snapshots.
- [ ] M6. Compute analytics and expose the CLI.
- [ ] M7. Render shared native and browser dashboards.
- [ ] M8. Collect desktop playback on three operating systems.
- [ ] M9. Package, document and verify each target.

The user chose a single-owner server, Blood-first implementation, SQLite, PoraUI, Android first and Tailscale HTTPS. Proposed defaults below for timing, limits and tie-breaking are testable project decisions. No Last.fm, scraping, Spotify Web API ingestion, analytics service, hosted database or public listener. Read only deliberately selected files. Never persist unrelated account data, payment details, IP addresses, addresses or raw technical logs.

## Evidence and prior art

| Reference | Decision and boundary |
|---|---|
| [Blood v0.0.25](https://github.com/anomalyco/blood/tree/v0.0.25) | MIT. Local tag resolves to `427981f4d5a53da52eaa1f70b75170bd23c2de46`. Check `pkg/sql/sqlite`, `pkg/bsqlite`, `pkg/http`, `pkg/jni`, `pkg/ui/app`, `pkg/ui/web`, `pkg/csv` and `pkg/zip` at this revision. Do not copy from an unpinned checkout. |
| [PoraUI v0.3.0](https://github.com/Porabuild/PoraUI/tree/v0.3.0) | Apache-2.0. Peeled tag `585f262e2267fce59dcc5f6d661e68d38718d57c`. Its [workspace](https://github.com/Porabuild/PoraUI/blob/v0.3.0/workspace.blood) pins 0.0.25. Reuse the Blood component, theme and chart packages for both surfaces. Verify each renderer separately. |
| [Switchblade](https://github.com/anomalyco/switchblade/tree/63addd12b6861b5e75c6711b297fe5cae9e29952) | Study platform boundaries and shared rendering. Reference only. Do not vendor its source or assets. |
| [Original dashboard](https://github.com/Kevin-Mok/spotify-library-intelligence-dashboard/blob/4484940/api/views.py#L219-L265) | GPLv3. Local revision `4484940` uses timestamp then track ID. Keep that interchange shape, artist distribution, genres and feature plots. Implement independently without its OAuth or enrichment. |
| [Media sessions](https://developer.android.com/reference/android/media/session/MediaSessionManager) and [notification listener](https://developer.android.com/reference/android/service/notification/NotificationListenerService) | Use user-granted listener access and active controllers. No notification text, audio recording or accessibility scraping. |
| [Spotify export contents](https://support.spotify.com/us/article/understanding-your-data/) and [developer policy](https://developer.spotify.com/policy) | Treat exports as changing input schemas. Skip unsupported records with a reason. Keep the analytics path independent of API access. |

Local checks on 2026-12-30 found Blood 0.0.25 installed alongside default 0.0.26. `BLOOD_TOOLCHAIN=0.0.25 blood version` returned 0.0.25. Keep the global default. Android SDK and NDK 27.1.12297006 are present. `adb devices` listed zero authorized devices. No device or cross-platform result follows from those checks.

## Architecture and trust boundaries

1. Android callbacks and desktop adapters normalize observations into the same Blood contract. Blood owns transitions, the durable outbox, retry policy and reconciliation. Android framework code only handles access, callbacks, lifecycle, secure credential storage, platform HTTPS and scheduling wakeups. JNI exposes a narrow ARM64 ABI. No tokens in native crash reports.
2. A single Blood service owns the private database using `sql.sqlite` over `bsqlite`. Serialize writes through one queue. Readers use bounded queries. CLI clients use the local service while it runs. Never open a second writer. Server time is supplied explicitly. Enable foreign keys, transactional migrations and durable commits. Test reopen and crash recovery before relying on WAL.
3. CLI, desktop `ui.app` and browser `ui.web` consume identical typed projections. Share filters, sorting, units, empty states, chart bins and accessible labels in Blood. WebAssembly owns rendering logic. Browser glue handles module startup, input, same-origin fetch and browser events only. No browser DB copy.
4. Bind production service to loopback behind [Tailscale Serve](https://tailscale.com/kb/1312/serve). Restrict tailnet access to the owner. No Funnel. Require authenticated requests even on the tailnet. Use platform TLS verification. An isolated fixture-only development preview can use `serve-web --init` and `serve-web --tailscale`. Probe its printed phone URL. Never expose live data on the dev server.
5. Use std and first-party packages before adding dependencies. Pin and verify revisions during explicit setup. No network during builds. Keep generated packages in ignored `pkg/`, local changes in reviewed `patches/`. Each external dependency and each non-Blood file needs a plan entry naming the capability gap, alternatives, licence and test. Shell scripts orchestrate compiler or host tools. Android manifests, Gradle and OS bindings exist only where the platform requires them. Markdown documents contracts outside the runtime.

## Shared contracts

### Playback and synchronization

All times use integer milliseconds. Store UTC wall time separately from monotonic elapsed time. An observation has schema version, device ID, session ID, boot ID, increasing sequence, capture time, elapsed time, media kind, optional URI and display metadata, state, optional position and duration, speed, and optional remote-route evidence. Absence stays null. Reject malformed types, negative durations, impossible ranges and oversized strings. Keep original timestamp text only for validated timestamps. Never persist arbitrary callback extras.

- `advance(previous, observation)` returns updated state and zero or more listening intervals. Count elapsed time only while playing on the same boot, never a seek distance. Sample every two seconds while active. Bound an unobserved interval to five seconds, flag the gap, and never bridge a reboot. Count the previous playing segment up to pause, stop or track change. Buffering and paused time add zero. Reject stale sequence IDs. A restart near zero after a confirmed ending starts a new play. A backward seek alone does not.
- Persist event ID `(device_id, session_id, sequence)`, immutable payload, next sequence and updated checkpoint in one local transaction before upload. Use random session IDs across resets. Send oldest first in batches up to 100 events and 256 KiB. Remove only explicit committed acknowledgements. Retry transport errors and 5xx with jittered exponential delay capped at five minutes. Wake immediately on connectivity. Respect retry-after. Suspend on revocation. Quarantine invalid rows visibly without dropping valid neighbors. No silent eviction on disk pressure.
- On the server, identical ID and payload means acknowledge again. A conflicting payload returns a conflict without mutation. Serialize insert, interval projection and revision increment in one transaction. Late uploads may correct historical segments but must not replace a newer live state. Persist original observations for deterministic rebuilds.
- Connect candidates must share a strong media ID, compatible positions within two seconds and overlapping wall intervals with route or continuity evidence. Union verified overlaps once. Keep both provenances. Distinct sequential plays survive. Missing IDs, uncertain offsets or divergent positions stay separate and flagged, never merged by title alone. Recompute affected windows independent of arrival order.
- Oracle in milliseconds: play at 0, seek forward at 2,000, pause at 4,000, resume at 14,000 and stop at 17,000 yields 7,000. Replaying all callbacks yields 7,000 again. Mirrored intervals [0,4000) and [1000,5000) yield 5,000. A new play at 5,000 stays distinct.

### Transport and storage

Use versioned JSON and UTF-8. Responses include revision and server time. Errors carry a stable code, field and retryability without raw records. Limit sizes before decoding. Unknown schema versions fail closed. Never log authorization, tokens, playlist text, searches or raw bodies.

| Interface | Contract |
|---|---|
| `pair` and `POST /v1/pair` | Local owner creates a high-entropy, single-use invitation lasting five minutes. Limit attempts. Redeem atomically over HTTPS. Return a scoped device secret once. Store only its verifier server-side. Revoke per device. Separate owner read access from ingest credentials. |
| `POST /v1/events` | Bind authenticated device to the batch. Return committed IDs and rejected IDs with reasons. Reject mismatched identity, oversize, conflict and unsupported version. A lost response must be safe to retry. |
| `GET /v1/live?since=REV` | Snapshot of latest state per source and server revision. Poll every two seconds, support unchanged responses. Refresh after sleep, reconnect or revision gap. Label stale after missed heartbeats. Measure receipt to visible paint, maximum five seconds under the release test. |
| `GET /v1/history`, `/v1/stats`, `/v1/playlists`, `/v1/compare`, `/v1/health` | Owner-only reads. Stable cursor on timestamp and ID, bounded page size, half-open UTC bounds and explicit display timezone. Return counts of missing values and coverage. Reject invalid ranges. No public export endpoint. |

Use owner-only files. Version tables with ordered migrations. Back up a closed or consistently checkpointed DB before upgrades. Restore the last verified backup on failure. Reject unknown newer versions without rewriting.

| Tables | Keys and invariants |
|---|---|
| devices, invites, observations, checkpoints, outbox | Unique invite verifier, scoped credentials and composite observation ID. Outbox and collector checkpoint live on the device. Server ACK follows durable commit. |
| media, plays, intervals, play_sources | Stable media key with optional URI. Half-open intervals, integer listened_ms and explicit uncertainty. Many sources may support one play. Index end time, media and artist. |
| imports, records, issues, library, searches, summaries | Source digest, logical member, schema version, row ordinal and timestamp precision. Store sanitized normalized fields and reason codes. No archive contents. Searches require opt-in. |
| playlists, snapshots, entries | Stable playlist identity or source-scoped identity. Immutable snapshot ID, observation time, optional supplied revision and ordered entries keyed by snapshot and position. Duplicate media IDs are valid. |

### Import and playlist rules

The importer streams ZIP members or directory files. Reject traversal, symlinks, nested archives, excessive compression, oversized members and invalid encodings. Bound expansion and report the rejected member by safe logical name. Watch only a selected folder. Wait for stable size and modification time on two scans, then verify unchanged at EOF. Stage rows, commit per coherent source and resume by digest after failure. A moved duplicate file is a no-op. Keep import provenance without retaining private filenames.

| Source | Accepted information and fallback |
|---|---|
| Extended streaming history | Track and episode IDs, timestamp, listened milliseconds, end reasons, skip, shuffle, offline, device class, country. Preserve absent booleans as unknown. |
| Account history | Recent music, podcasts and video. Keep minute precision and the declared timezone. Require an explicit zone if absent. Flag ambiguous daylight-saving times. |
| Library and Wrapped | Store saved tracks, albums, artists and shows with available dates. Keep supplied annual summaries separate from plays. Never expand aggregates into events. |
| Technical logs and search | Accept only versioned, documented event mappings. Unknown semantics produce a counted issue. Search is off by default. Opt-in permits query and discovery analysis without treating searches as plays. |
| Legacy CSV | Require the header `timestamp,track_id`, quoted-field handling and validated timestamp. No network lookup. A missing duration contributes a play with unknown time. |
| Playlist exports and backups | Import every contained playlist from JSON, CSV or M3U/M3U8. Preserve supplied order, repeats, descriptions, available dates and unresolved entries. Ignore comments except recognized metadata. Never fetch playlist links or read referenced media. |

Deduplicate by source digest, member and row ordinal first. For overlapping exports, match one-to-one within the original precision interval, using media kind, strong ID, duration and end time. Prefer exact timestamps and measured durations to coarse records. Preserve every provenance link. Match repeated identical rows by occurrence, never by a global unique track-time constraint. If candidates tie or disagree, flag the conflict instead of collapsing listens. Reconcile live and imported records on overlapping evidence with the same rules. A single minute record overlapping two plausible plays requires review. Keep unresolved counts visible and exclude unresolved potential copies from definitive totals.

Compare adjacent observed snapshots in chronological order. Match occurrences by stable ID and ordinal among equal IDs. Count unmatched occurrences as additions and removals. Use a longest common subsequence of matched occurrences for relative reorderings so a leading insert does not move everything. Report duplicate counts and distinct-ID Jaccard overlap, unknown for two empty sets. Never infer the edit time, deletion of an absent playlist or intervening revisions. Keep unchanged observations at different known capture times.

### Product and query contract

Each screen shares date range, timezone, media-kind and source filters with the CLI. Use searchable, paginated detail behind chart selections. Empty, loading, partial, stale, offline, revoked and retry states must preserve context. Provide keyboard access, focus indicators, non-color cues, readable units and a tabular equivalent. Do not synthesize measurements.

| Screen | Acceptance |
|---|---|
| Overview | Hours from summed known milliseconds divided once by 3,600,000. Count distinct canonical plays and artists, consecutive active local days and current playback. |
| History | Search by title, artist or ID. Show timeline, calendar heatmap and local-hour pattern. Split intervals at local day boundaries. Count plays by end instant. |
| Artists | Rank known time and plays with stable ID tie-breaks. Show first observed play, monthly eras and next-period retention among prior active artists. |
| Tracks | Rank plays, consecutive repeats, known skip ratio and rediscovery after 90 days. Show coverage gaps alongside claimed absences. |
| Albums | Rank, show repeat plays and distinct played tracks divided by known track count. No denominator means unknown completion. |
| Playlists | Growth, changes, overlap, duplicates and members with no observed play in the chosen range. Distinguish unavailable revisions from unchanged snapshots. |
| Habits | Start a new session after a gap of at least 30 minutes. Show session lengths, shuffle, offline and device distribution using known denominators. |
| Comparisons | Compare two explicit half-open ranges. Show monthly trends and annual Wrapped-style reports separately from imported summaries. Zero baseline gives no percentage change. |
| Data health | Show observed coverage, unobserved periods, rejected rows, ambiguous matches, missing durations, last synchronization, outbox depth and last error. |
| Optional metadata | Genre counts and audio-feature distributions only where imported values exist. Display sample sizes, omit absent series. |

CLI grammar uses `bspotify COMMAND`. Owner mutations remain local. `import PATH [--search]`, `watch DIR`, `track [--source SOURCE]`, `serve`, `desktop`, `pair [--revoke ID]`, `stats`, `history [--query TEXT]`, `playlists [--id ID]`, `compare --from A --to B --against-from C --against-to D`, `export PATH` and `doctor` share validated configuration. Query bounds use ISO 8601 offsets. Data commands support `--format plain|json|csv` with stable columns, UTF-8 and null handling. Human progress goes to stderr. Keep JSON and CSV clean. Exit 0 on success, 2 on usage errors and 3 on runtime errors. Refuse overwrites unless explicitly authorized. Export can round-trip the legacy CSV. Never export credentials.

## Worker cards

Use one row per invocation. Dependencies are hard gates. Files below are relative to the repository root. Every named Blood source includes its sibling `_tests.blood`. Each card also owns its evidence row here. Keep foreign files outside the diff. An owner who needs another file must report the contract gap first. A file reused by later cards is edited serially. No worker owns another card's gate.

M1a supplies `scripts/check FILE MIN`. It selects the pinned compiler, checks packages, lints the source, runs the sibling tests and requires the real passed count to meet MIN. Print `PASS FILE N tests` only on success. Later card authors supply the named platform scripts in their ownership column. They must fail closed on missing tools, fixtures or devices. A shell check is never a substitute for the asserted software behavior.

| ID | Requires | Owned paths | RED test then GREEN result | Exact completion command | Commit subject |
|---|---|---|---|---|---|
| M1a | none | `workspace.blood`, `core/package.blood`, `core/playback.blood`, `scripts/check`, `.gitignore` | Missing transition function fails. Prove pause, seek, change, buffering, stale, restart, gap and 7,000 ms oracle. | `scripts/check core/playback.blood 8` | `feat(core): account for observed playback time` |
| M1b | M1a | `core/events.blood`, `core/mirrors.blood` | Reject malformed and conflicting events. Replaying duplicate IDs and mirrored overlaps must count once. Separate repeats and uncertain matches survive. | `scripts/check core/events.blood 5 && scripts/check core/mirrors.blood 5` | `feat(core): validate events and reconcile mirrored sessions` |
| M2a | M1b | `store/package.blood`, `store/database.blood`, `store/outbox.blood`, `workspace.blood`, `scripts/vendor` | A killed writer or lost ACK must not lose committed events. Test migrations, reopen, duplicate IDs, retry, full disk and rollback on the pinned SQLite adapter. | `scripts/check store/database.blood 6 && scripts/check store/outbox.blood 5` | `feat(store): persist observations and pending deliveries` |
| M2b | M2a | `server/package.blood`, `server/service.blood`, `server/pair.blood`, `app/package.blood`, `app/main.blood`, `workspace.blood` | Fail unauthorized reads and expired, reused or revoked invites. Run actual loopback pair, ingest, retry and live poll with revision ordering. Wire serve and pair. | `scripts/check server/pair.blood 5 && scripts/check server/service.blood 7 && blood build bspotify.main -o target/bspotify` | `feat(server): pair devices and serve live revisions` |
| M3a | M2b | `mobile/package.blood`, `mobile/collector.blood`, `android/`, `scripts/android-build`, `workspace.blood` | Denied permission, non-Spotify callbacks, listener reconnect, process kill, offline retry and revoked credential fail first. Verify JNI signatures and ARM64 library inside debug APK. | `scripts/check mobile/collector.blood 6 && scripts/android-build --check` | `feat(android): collect Spotify media sessions through Blood` |
| M3b | M3a | `scripts/phone-smoke`, `docs/smoke-tests.md`, `server/live.blood` | Fail when no real phone is connected. Exercise the phone protocol below against the live HTTP projection. Assert wall-clock latency, persisted queue and totals after a lost ACK. | `scripts/check server/live.blood 4 && scripts/phone-smoke --mobile-data` | `test(android): verify mobile playback and offline delivery` |
| M4a | M3b | `ingest/package.blood`, `ingest/read.blood`, `ingest/sources.blood`, `workspace.blood` | Unknown schemas and unsafe archives fail safely. Parse each source family, redact non-allowlisted fields, reject partial watches and prove search opt-in. | `scripts/check ingest/read.blood 6 && scripts/check ingest/sources.blood 9` | `feat(import): parse private Spotify export formats` |
| M4b | M4a | `ingest/reconcile.blood`, `store/imports.blood` | Start with doubled totals. Prove idempotent reimport, order independence, minute ties, two equal repeats, legacy CSV, live overlap and interrupted retry. | `scripts/check ingest/reconcile.blood 7 && scripts/check store/imports.blood 4` | `feat(import): reconcile sources without losing repeats` |
| M5a | M4b | `ingest/playlists.blood`, `store/snapshots.blood` | A multi-playlist export must not lose the second playlist or duplicate members. Test JSON, CSV, M3U, missing dates and immutable replay. | `scripts/check ingest/playlists.blood 5 && scripts/check store/snapshots.blood 4` | `feat(playlists): archive ordered playlist revisions` |
| M5b | M5a | `core/changes.blood` | Leading insert falsely reports moves. Verify insertion, removal, reorder, duplicates, empty overlap and unknown revisions. | `scripts/check core/changes.blood 6` | `feat(playlists): compare observed membership and order` |
| M6a | M5b | `core/metrics.blood`, `store/queries.blood`, `server/reports.blood`, `server/service.blood` | Test each screen against exact totals. Include DST boundaries, absent features, unknown denominators, cursor ties, zero baseline and source filters. | `scripts/check core/metrics.blood 14 && scripts/check store/queries.blood 5 && scripts/check server/reports.blood 5` | `feat(analytics): project listening metrics and coverage` |
| M6b | M6a | `app/main.blood`, `app/cli.blood`, `app/output.blood`, `app/package.blood` | Missing dispatch and inconsistent formats fail. Verify argument rules for all 12 commands, CSV quoting, JSON nulls, legacy round trip and stdout isolation. Desktop and track handlers join in M7 and M8. | `scripts/check app/cli.blood 12 && scripts/check app/output.blood 5` | `feat(cli): expose analytics and data management commands` |
| M7a | M6b | `dashboard/package.blood`, `dashboard/views.blood`, `dashboard/state.blood`, `app/desktop.blood`, `app/main.blood`, `app/package.blood`, `workspace.blood`, `scripts/vendor` | Missing series must not become zeros. Exercise each view, keyboard filters, stale and partial states, then open a native window on fixtures. | `scripts/check dashboard/views.blood 10 && scripts/check dashboard/state.blood 5 && blood build bspotify.main -o target/bspotify` | `feat(desktop): render shared PoraUI listening views` |
| M7b | M7a | `web/`, `server/assets.blood`, `server/service.blood`, `workspace.blood`, `scripts/serve.mjs`, `package.json`, `scripts/dashboard-smoke` | Browser initially lacks the shared view. Check parity, reconnect and five-second phone-to-paint gate on both renderers, responsive widths and focus. | `scripts/check server/assets.blood 4 && scripts/dashboard-smoke --native --wasm --phone` | `feat(web): deliver the shared dashboard through WebAssembly` |
| M8a | M7b | `collect/package.blood`, `collect/desktop.blood`, `collect/linux.blood`, `app/main.blood`, `app/package.blood`, `workspace.blood` | MPRIS disappears mid-play. Verify reconnect, pause, seeking, ownership change, filtering and mirrored Android reports. Wire track. | `scripts/check collect/desktop.blood 5 && scripts/check collect/linux.blood 5` | `feat(track): observe Linux Spotify through MPRIS` |
| M8b | M8a | `collect/windows.blood`, `collect/macos.blood`, `collect/desktop.blood`, `collect/package.blood`, `native/`, `scripts/collector-smoke` | Denial must not emit fabricated plays. Verify Windows media sessions and macOS automation, disconnect, retry and Connect overlap on all hosts. | `scripts/collector-smoke --all-hosts` | `feat(track): integrate Windows and macOS sessions` |
| M9a | M8b | `scripts/build`, `scripts/release-check`, `packaging/`, `README.md`, `docs/smoke-tests.md`, `docs/recovery.md` | Reject a missing target or stale receipt. Rebuild and launch every artifact from clean inputs and restore a fixture backup. | `scripts/build --check && scripts/release-check --all-targets` | `build: package and verify bspotify across targets` |

## Verification and release gates

Run the row command from the repository root, then `blood check && blood lint && blood test` on the pinned workspace. Build each affected entry. Record the exact failing assertion before implementation, fresh passing count, command statuses and remaining manual proof here. No zero-test pass. For each platform script, require the tested Git revision, platform, artifact fingerprint and redacted result. Missing, stale or simulated hardware evidence blocks release.

| Action | Expected evidence |
|---|---|
| Pair a real Android phone. Deny listener access first, grant it, turn Wi-Fi off, leave mobile data and Tailscale on. Reach the actual tailnet HTTPS endpoint. Play, pause, seek, resume, change and repeat a track in Spotify. | Denial surfaces guidance and captures nothing. Granted listener observes only Spotify. Record service receipt and each new revision visible in the live view within five seconds. M3 checks the live projection. Repeat on native and web screens at M7. |
| Disable server connectivity during playback. Restart the collector with pending events, restore connectivity, then lose an ACK after server commit. Reconnect twice. | Queue survives restart and drains automatically after the exact committed IDs return. Server retains one copy per event. Totals equal the uninterrupted control for observed intervals. Unobserved downtime remains a gap. Revocation stops sync. |
| Run a synthetic 7,000 ms trace, Connect overlap and same-track repeat. Import the equivalent history twice via ZIP, directory and watcher. Shuffle arrival order and interrupt a transaction. | Stable canonical counts, intervals and durations across retries and orderings. No raw private fields in DB, output, errors or logs. A coarse collision remains reviewable. |
| Import snapshots [A,A,B] and [B,A,C] with one unavailable revision. | One A removed, one C added, a relative move, one former duplicate and overlap 1/3. No invented intervening snapshot. |
| Compare the same period across terminal JSON, CSV, native and browser views. Switch timezone across DST. Inspect no-data, offline and partial metadata states. Exercise search and filters at 390, 768, 1280 and 1440 px and with a keyboard. | Matching totals and selected records, no clipped controls or horizontal page overflow, usable focus and accessible chart equivalents. Confirm real tailnet reachability, no public access. |
| Build and launch on Linux, Windows and macOS. Play locally, transfer through Connect and disconnect each collector. Build WebAssembly and install the ARM64 test APK on the assigned device. | Every target runs its own smoke check. Simultaneous mirrored sessions count once. A cross-compile alone cannot satisfy a native launch. |
| Stop the writer, perform a consistent backup, migrate a disposable copy and restore it. Test corrupted input, unknown schema and insufficient space. | Original remains readable. Recovered totals and revisions match. Failed imports never appear complete. |

## Risks, recovery and review

Android may restrict background callbacks. Expose last observed time and permission state. Never infer continuous listening from a last known title. Desktop APIs and metadata vary by OS. Degrade to explicit unsupported states. Keep uncertain identities separate and rebuild derived tables from provenance after a matching-rule change. Quarantine corrupt sources and back up before migration. On deployment failure stop new writes, restore the compatible server and matching consistent DB, then retry pending events. Disable individual collectors without deleting their queues. Revoke lost devices immediately.

The release owner must withhold release until real mobile capture, restart-safe offline replay, replay-safe imports, correct totals, responsive dashboards and all three desktop builds pass. No secrets, personal exports, screenshots with listening data, private hostnames or signing material in Git. Store only redacted test evidence.

## Prompt evaluation and progress

Use the [worker prompt](../prompts/bspotify-card.md) with one ID substituted for `{{CARD}}`. The coordinator supplies the assigned checkout and handles integration. The prompt binds the worker to the card's files, test-first evidence and exact command. An unknown ID must cause no writes. M3b without a phone must return BLOCKED. A duplicate ACK cannot justify two plays. A passing unit suite cannot satisfy M9a with one platform absent. These are evaluation cases for future execution, not claims of a worker run.

| Milestone | Verification and status |
|---|---|
| Skill migration | linux-config `237e8178` pushed to origin/main. Seven admissions and three bootstrap tests passed. All 84 routing outcomes unchanged, 76 correct. Existing budget failures unchanged. Inventory issues dropped from 27 to 25. Both live paths match. |
| Preparation | `git init -b main` succeeded. No upstream configured. The preparation commit is `docs: define bspotify contracts and worker cards`. No workers dispatched. |
| Preparation verification | Parsed both files. All 17 cards have unique IDs and subjects, prerequisites in sequence across nine milestones, owned test targets and fish-parseable completion commands. All 12 CLI verbs, relative links and 17 prompt substitutions passed. Platform scripts are deliverables of their named cards. Syntax validation does not establish runtime success. |

## First swarm dispatch

The user has now authorized implementation. Start up to five concurrent eco workers under a fresh Astra xhigh orchestrator. Only playback changes source in this wave. Four independent investigations inform the next contracts while preserving every implementation prerequisite. A reader's report goes to its worker log only. A reader neither owns a product card nor completes one.

Use `handoff-sa plans/bspotify.md JOB --dir DIR` with the exact job name below. All jobs use `opendesign/deepseek-v4.1-flash-eco`. Before work, confirm `pwd`, `git status --short` and the assigned branch. Respect the other workers. No worker may create a worktree, spawn agents, install anything, push, change branches, stash, stage unrelated work, use `git add -A` or use `git commit -a`. Never access personal data or use the network for these investigations. No ports, shared databases or shared installs. Report job, status, branch, files, commands, exit codes, risks and unverified points.

| Job and role | Goal | Owned paths and location | Forbidden | Done-check and output |
|---|---|---|---|---|
| playback · writer | Execute M1a only. Use prompts/bspotify-card.md with M1a substituted. Verify pinned 0.0.25, RED first, then GREEN. | Branch `bspotify-playback` in `.worktrees/bspotify-playback`. Own only `workspace.blood`, `core/package.blood`, `core/playback.blood`, `core/playback_tests.blood`, `scripts/check`, `.gitignore` and M1a evidence in this plan. | All other paths and jobs. No later cards. | `scripts/check core/playback.blood 8 && blood check && blood lint && blood test`. Commit only owned paths with the M1a subject. Report SHA and PASS line. |
| replay-oracles · reader | Give the event worker independent expected results for lost ACK, payload conflict, reboot, overlapping Connect intervals, a real repeat and missing media ID. | No files. Read the playback and synchronization rules on main. | All writes, including plan edits, staging and commits. | `git show HEAD:plans/bspotify.md`. Return six concrete synthetic traces with expected counts, durations where known, and ambiguity flags. Include a reversed arrival order. |
| sqlite-durability · reader | Check the pinned SQLite adapter and storage engine for safe ACK, reopen, checkpoint and lock behavior. | No files. Read pinned package sources from main as below. | All writes, including plan edits, staging and commits. | `git -C ~/coding/blood/official/blood-code show v0.0.25:pkg/sql/sqlite/README.md v0.0.25:pkg/bsqlite/README.md`. Cite exact APIs, file lines and one crash-recovery test. Flag unsupported guarantees. |
| http-pairing · reader | Identify the minimal pinned Blood HTTP server path for a bounded loopback request and device-scoped pairing. | No files. Read pinned HTTP sources from main as below. | All writes, including plan edits, staging and commits. | `git -C ~/coding/blood/official/blood-code show v0.0.25:pkg/http/README.md`. Cite handler and size-limit APIs, source lines and a negative authentication test. No live requests. |
| android-bridge · reader | Check the pinned JNI interface and installed Android build prerequisites for ARM64. Identify which lifecycle and transport calls require framework bindings. | No files. Read pinned JNI sources and SDK tool inventory from main. | All writes, including plan edits, staging and commits. No device interaction. | `git -C ~/coding/blood/official/blood-code show v0.0.25:pkg/jni/README.md`. Cite ABI entry points and lines, tool availability and unresolved packaging risks. No phone claims. |

The coordinator verifies each result, retries a failed job once and integrates one writer at a time. Verify the worktree diff and exact checks before fast-forwarding, then rerun the full gates on main. Record the worker SHA, tests and risks here. Remove only finished, clean worker worktrees. Continue ready cards in order with a fresh worker and an explicit ownership brief for each. The phone gate is real. Stop dependent implementation if no authorized device is available. At first dispatch the local repository had no configured upstream. Main now tracks the public blood-stack/bspotify repository.

## First dispatch verification, 2026-12-30

**M1a blocked.** The playback worker committed e429273 and one retry, efecac5, on `bspotify-playback`. The coordinator reproduced the first three failures, inspected the scoped diff and reran the row and workspace checks on Blood 0.0.25. All exited 0 with 14 passed and zero lint findings. A [separate same-track restart test](../docs/postmortem/2026-12-30-playback-boundaries.md) failed after an intervening buffering callback. The audit exited 1 with 14 passed and one failed. Leave main unchanged apart from this evidence. Keep the clean worktree for recovery. M1b and its dependents remain blocked until a new assignment fixes the missing repeat and all checks pass.

The four reader commands above exited 0 on the coordinator rerun. Replay traces cover lost ACK, conflict, reboot, mirrored overlap in both orders, repeat and missing identity. Count the 5,000 ms overlap once and preserve both sources. The [reader scratch incident](../docs/postmortem/2026-12-30-reader-scratch-files.md) is closed. No research job completed a product card.

- SQLite at v0.0.25 sets synchronous mode to NORMAL even on writer replacement. Verify FULL before durable acknowledgements and exercise recovery after replacement. See `pkg/sql/sqlite/pool.blood` lines 175 and 847 and `pkg/bsqlite/stable_frames_tests.blood` line 21.
- HTTP route size checks precede the head gate. Test oversize rejection and denial before body handling separately. See `pkg/http/server/app_service.blood` lines 402–426 and 681–686.
- JNI byte-array access is available at `pkg/jni/jni.blood` lines 578–595. The API 28 ARM64 compiler is installed. Framework callbacks, credentials, HTTPS, APK assembly and phone delivery remain unverified.
