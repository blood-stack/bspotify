# GitHub publication

Publish the design and audit history on main at `blood-stack/bspotify`. The owner authorized public visibility and the social image on 2026-12-30. This supersedes the local-only preparation decision for main. Playback stays isolated on its existing branch.

- [x] Confirm GitHub owner and administrator access. Check the three existing trees with `privacy-gate check --tree TREE`. All passed. Blink returned HTTP 404 before publication.
- [x] Create the public repository, verify origin in both directions, and set About and eight topics. Leave homepage and releases empty.
- [x] Explain the playback example and known blocker in README.md. Add a typographic social card with a reproducible generator.
- [x] Check image size, text, links, privacy and the pushed SHA. Rerun Blink.
- [ ] Upload the custom card in GitHub Settings and verify the served image.

Use the Bloodstack palette. The repository has no product screen. The cover is original artwork. Direct Chrome and Playwright rendering stalled on this host. The presentation script uses Node.js 22 and sharp 0.34.5 (Apache-2.0) to rasterize SVG without launching a browser. This is a documentation tool only. There is no Blood build or PNG compositor on main. Install Inter (OFL-1.1) and provide sharp next to the script or set `SHARP_FROM` to the absolute package.json of a project with sharp installed. Run `node scripts/social-preview.mjs`. It downloads no assets and uses no listening data. Keep the existing worktree and all personal data out of publication. Revert presentation files and restore metadata separately if needed. Removing public files cannot recall existing copies.

Local verification passed. The final PNG is 1280 × 640 and 231,748 bytes. A second render matched the first byte for byte. At 400 px the larger footer keeps the design stage legible. OCR recovered the project name, organization, pitch and design label. All README links and anchors resolve in the index. The exact staged privacy check passed. The signed-out Chrome session cannot change GitHub Settings. The custom image requires separate verification after upload.

## Published evidence

The full outgoing privacy check passed. GitHub and local main agreed on b1d1b4f. The remote cover blob matched the local file. Chrome opened the README, the 1280 × 640 cover and the default 1200 × 600 link card. The About line now puts “Count each Spotify play once.” first so the point survives truncation.

`~/coding/blood/blink/target/blink https://github.com/blood-stack/bspotify --all --audit` exited 0 after publication. All five previews saw the new copy. The generated title still exceeds their recommended lengths. GitHub reported `usesCustomOpenGraphImage: false`. In Settings → General → Social preview → Edit → Upload, select `assets/social-preview.png`. Check the saved image and rerun the audit before marking the custom preview live.
