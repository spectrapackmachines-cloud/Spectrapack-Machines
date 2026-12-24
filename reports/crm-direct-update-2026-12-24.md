# Direct Windows and Android updates

Windows 1.4.1 and Android 1.6.1 (code 9) add a native direct-update command to the existing trusted CRM bridge. Update now uses that command when the installed app advertises support; earlier clients retain their working update prompt and official download fallback. The direct command is available after installing these builds. A website deployment cannot add a new native command to an older installed executable.

On installed Windows, Update and restart records an explicit install request, starts or joins the native download and installs/reopens CRM once the updater reports a verified download. A ready download installs immediately. Save-work text appears before the action. Keep working cancels the requested restart. Errors, logout, full navigation, account changes and Windows shutdown clear the request. Duplicate download events cannot trigger repeated installation. Background transfers without that explicit request retain the prior normal-quit behavior.

Android starts the download inside CRM without its extra Download update confirmation when the direct command is used. Existing origin, package, version, checksum and signing-certificate checks remain. Android's installation confirmation and any one-time install-source permission remain mandatory. Both app identities and login profiles are retained.

The patch publishes the Windows Setup, with the dedicated website update feed and version-pinned GitHub asset. Existing portable users need Setup once for automatic native installation. No new portable executable is published for this patch.

## Validation

- All 30 Windows unit tests passed, including direct download/install, immediate ready install, cancellation, duplicate-event suppression and failure/shutdown behavior.
- Real Electron/preload/IPC tests passed: direct-update capability, rejecting hidden-window install calls, beginning a download, cancelling and installing a ready update without an additional dialog. The provider is synthetic; tests do not install software.
- Existing Electron runtime smoke passed sandbox, notifications, logout, tray, offline recovery and bridge isolation.
- Actual packaged Electron imported electron-updater 6.8.11 and all dependencies. Release verification passed installer SHA-512 metadata, blockmap presence, packaged source bytes, version and official update-feed checks.
- Android assembly, lint, navigation/bridge/permission checks, APK signature and original signer continuity passed. APK SHA-256: `3a5b331c06ab406a4f3662444115e477d5799df4e13812aaf7682269b19fc1a9`.
- Windows Setup SHA-256: `40a44135d92ab4de85bc4983d1dcbb546b86e3976dc6bc86ff41afca773fef1c`.
- Chrome tests passed direct Windows/Android actions without browser navigation, cancel/retry, older-client fallback, version/platform targeting, snooze/logout, blocked storage and responsive layouts. Private announcement/role/provider contract tests passed.
- The production web build passed compilation, lint, TypeScript and all 835 generated pages. Final generated release metadata is separately verified against the actual package bytes before publication.

Upload complete GitHub release assets before deploying the website manifests and Windows feed. Check the served release API, app bundles, metadata and actual APK bytes after deployment. Provider acceptance of a notification is separate from device display or installation.
