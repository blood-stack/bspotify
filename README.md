# bspotify

A design for keeping your own Spotify listening history across devices.

![bspotify — Private Spotify history. A Blood design study with a black vinyl record and a red label.](assets/social-preview.png)

If you skip a minute of a song, how much listening time should your history show? If your phone sends the same play twice after losing its connection, should it count twice? bspotify explores those questions for listeners who want to keep their own records and developers building offline playback trackers.

**Design stage.** This branch contains the [implementation plan](plans/bspotify.md) and [playback audit](docs/postmortem/2026-12-30-playback-boundaries.md). There’s no app to install yet. The first prototype missed a repeat when the same track stopped, buffered and restarted at zero.

## Seven seconds of listening in seventeen seconds

Follow the [playback example](plans/bspotify.md#playback-and-synchronization) with a stopwatch. The player position can jump, but the stopwatch only runs while the track plays.

| Time | What you do | Total heard |
| ---: | --- | ---: |
| 0 s | Press play | 0 s |
| 2 s | Seek ahead | 2 s |
| 4 s | Pause | 4 s |
| 14 s | Resume | 4 s |
| 17 s | Stop | **7 s** |

The two listening intervals add up to **4 + 3 seconds**. Sending the same five events again should leave that total unchanged. A genuine repeat should start a new play. The [failing case](docs/postmortem/2026-12-30-playback-boundaries.md#confirmed-blocker-at-efecac5) shows where the prototype loses that distinction.

## How the design fits together

| Planned component | Why it’s there |
| --- | --- |
| Android media sessions | Observe Spotify playback with the listener’s permission, without recording audio or reading notification text. |
| Blood 0.0.25 | Share one set of timing and replay rules across the phone, server and future desktop clients. |
| SQLite | Keep unsent events on the phone and let the server acknowledge each event only after a durable write. |
| Tailscale HTTPS | Let the phone reach a private server on mobile data without exposing a public endpoint. |

The [first end-to-end test](plans/bspotify.md#verification-and-release-gates) needs a real phone. Disconnect it during playback, restart the collector and reconnect. Even if the server’s reply goes missing, each play should appear once.

Later work covers [Spotify data exports and playlist snapshots](plans/bspotify.md#import-and-playlist-rules). The design needs no Spotify Web API credentials. Keep personal exports and listening records out of public issues.

## License

This repository does not currently specify a license.
