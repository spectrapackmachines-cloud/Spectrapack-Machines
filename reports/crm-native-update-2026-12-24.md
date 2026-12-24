# Android 1.6.0 and Windows 1.4.0

The production CRM already serves the lead categories from merge `873f5bbb8806becc8ae46bc175fdf281e13c3a02`. Authenticated, read-only production checks on 24 December returned HTTP 200 for `/api/crm`, `/admin/leads` and `/admin/mobile`; the API includes the category field and both screen bundles include category controls. The database migration is applied. The earlier release candidate report records preparation-time blockers which have since been resolved.

These native releases refresh cached CRM resources on the first launch after an app upgrade. Android also clears cached resources on Reload; Windows offers Reload latest CRM (Ctrl+R) and opens the lead calling workspace directly. Login cookies, local storage, notification preferences and the existing device identity are retained. Shared server permissions continue to restrict Bogus lead access and recovery to administrators and the developer owner.

Android uses version 1.6.0, code 8, and the same application ID and signing identity as 1.5.1. The same-origin release manifest points to `Spectra-CRM-1.6.0.apk`. Windows uses version 1.4.0 with both Setup and portable packages. Existing installed Windows 1.3.0 clients use the dedicated update feed; they install a downloaded update on normal Quit or Restart and install. Earlier and portable copies need Setup once. No physical phone or employee laptop installation is claimed by this release.

## Validation

- Android navigation, bridge, notification-channel, foreground and minimal-permission checks passed. Gradle release assembly and lint passed. APK signature, signer continuity with 1.5.1 and zip alignment passed.
- Android APK SHA-256: `a1b663bf8a0a5e9c19e929c1f583ff62bf66def17d06a6928da5d12c6081ab26`.
- Windows unit tests passed (27 tests), including once-per-upgrade cache refresh, failure retry and preserving account preferences.
- Windows runtime smoke passed: isolated renderer, narrow IPC, native state, notification deduplication, logout, tray and offline recovery. The audio smoke reuses the existing alarm file.
- Windows Setup SHA-256: `d94fc57e16e9f72358a9a67a4aa0f0bb434b05839e8f41c5faba798f15802bec`.
- Windows portable SHA-256: `077bef88cd807b66c2b3425b7a9fedf8a996a89dca0f53879f9131d23e802303`.
- Both Windows packages completed. Release verification passed for SHA-512 update metadata, SHA-256 files, the installer blockmap, packaged source bytes, application version and dedicated update feed. The packaged Electron smoke imported the actual updater and dependencies successfully.

## Publication order

Publish matching GitHub release assets before deploying the website manifests or the dedicated Windows feed. Validate installer checksums and packaged sources with `npm run verify:release` and updater integration with `npm run smoke:packaged`. The website Android download must remain on the official same-origin URL. No signing keys, credentials or generated Windows binaries belong in the source commit.

## Published verification

Both GitHub releases (`crm-1.6.0` and `desktop-1.4.0`) were published on 24 December before the production branch update. The public website subsequently served Android 1.6.0/code 8, Windows 1.4.0 and the matching Windows update feed. The actual same-origin APK download matched its SHA-256; Windows Setup/blockmap downloads returned HTTP 200; feed SHA-512 and file size matched the verified build; all release metadata used no-store; server health returned OK. Employee device installation was not performed remotely.
