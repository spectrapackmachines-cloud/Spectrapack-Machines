# Spectra CRM Desktop for Windows

## Version 1.4.1 - Update and restart

After saving work, Update and restart starts the verified native download and installs/reopens CRM when ready, without an extra native confirmation. Keep working cancels the pending restart; failed transfers, logout, navigation and Windows shutdown discard that direct-install request. Background downloads still do not restart CRM without a user's update click. The installer and login profile are retained.

This patch publishes the installed Windows Setup. Existing portable clients use Setup once to enable the native updater. Older installed clients use their existing confirmation/normal-quit flow to install 1.4.1; the direct command becomes available after that upgrade. Build Setup alone with `npx electron-builder --win nsis --x64 --publish never`, then validate with `npm run verify:release -- --installer-only` and `npm run smoke:packaged`. The regular two-format build and verification remain available.

## Version 1.4.0 - current CRM calling workspace

Opens the lead calling workspace with Hot, Warm, Cold and Bogus categories. The first launch after an application upgrade clears only the dedicated CRM HTTP cache; login cookies, local storage and notification settings are retained. Reload latest CRM (Ctrl+R) bypasses the HTTP cache. Administrators and the developer owner retain exclusive access to Bogus leads and can restore mistakes.

Install this Setup over the previous version. Existing installed 1.3.0 clients receive 1.4.0 through the dedicated update feed once published. Earlier or portable copies need the Setup once. This release does not remotely install an application on another person's laptop.


## Version 1.3 — automatic Windows updates

Installed Windows apps check for new releases on launch, on resume and every four hours. A validated update downloads in the background and installs when you choose **Quit Spectra CRM**, or **Help → App updates → Restart and install** after saving your work. Closing the window keeps CRM running in the tray, so it does not interrupt work to install an update. Offline transfers retry automatically. Windows shutdown/logoff defers installation until a normal quit to avoid an interrupted installer. The login profile is retained.

Every computer running 1.0–1.2.2 needs the 1.3 Setup **once** to enable this native updater. These older builds cannot install updates automatically. Portable apps continue to offer the official Setup download and cannot update themselves. Shared CRM screens continue to update from the website. The trusted CRM window allows opening follow-up alarm audio without requiring a prior click; normal Windows volume and mute settings still apply.

## Version 1.2.2 — bandwidth reduction

Uses a private change fingerprint for the 30-second alert check, then downloads only minimal lead metadata when it changes (or every five minutes). Customer names, phones, messages, notes and activity history are excluded from the native alert feed. Follow-up due-time checks still run every 30 seconds. App-release checks run every 15 minutes. Requires the matching CRM server revision/alerts routes; install after that server deployment is live. No new OS permissions.

## Version 1.2

Adds a dedicated follow-up alarm window and two-tone sound, Open lead, Dismiss and Snooze 15 min. Sound stops after one minute; snooze rechecks current lead access and schedule. Logout and pausing alerts stop all sounds/timers. App update checks use the official release manifest. Install 1.2.1 once and use **Test follow-up alarm** from the mobile workspace's Profile screen. Keep the app signed in, online and running in the tray. See `reports/crm-advanced-release-2026-12-08.md`.

## Version 1.1

Builds `artifacts/desktop/Spectra-CRM-Desktop-1.1.0-x64-Setup.exe` and a portable EXE. Adds reminders for the signed-in employee's own due follow-ups, including a 24-hour catch-up on launch, the scheduled IST date/time, and opening the lead from a single reminder. Closed, cleared and reassigned follow-ups are excluded. The app checks the same-origin desktop release manifest for newer installers and opens the organization's GitHub release download after the user chooses Download.

Deploy both `20261207_crm_followup_productivity.sql` and `20261207_crm_followup_scheduler.sql` and the matching web release for quotation tracking and employee work summaries. Windows must remain running in the tray, signed in and online. The installer remains unsigned. Version 1.0 users need the 1.1 installer once to receive these native changes; reinstalling preserves the login profile.

Windows 10/11 x64 desktop companion for the live Spectra CRM. Staff and admins use their existing login and server permissions. Requires internet; does not bundle a server or customer database.

## Install and use

Run `artifacts/desktop/Spectra-CRM-Desktop-1.4.1-x64-Setup.exe`. The installer creates Desktop and Start Menu shortcuts for the current Windows user, without administrator rights. A portable EXE is also built by the regular build for computers where installation is inconvenient. Keep the portable EXE in a stable folder.

The shared CRM includes role-scoped leads, source/date/interest filters, notes, assignment, follow-ups, work history, sharing, import/export, team and website management, integrations, and the existing PIN-protected developer tools. Phone, WhatsApp, meeting and email links open the appropriate installed app/browser. Telephone calls need a supported Windows phone handler or the existing configured CRM calling provider.

## Notifications

- Native Windows banners for new accessible leads, leads assigned to the current user, and follow-ups due within the last day. No customer names, phone numbers or messages appear in banners.
- Checks every 30 seconds using the same authenticated, server-scoped CRM API, fetching every lead page. Requires an active login and internet. Staff access is never widened. The first successful scan after launch/login establishes a baseline; it does not announce old leads. Changes while fully quit are not replayed on launch.
- Closing the window hides it to the system tray and keeps notifications active. Tray → Quit or Ctrl+Q stops the app. Optional **Start with Windows** is available for the installed app. It is disabled for portable/development runs.
- Use **Notifications → Test Windows notification** and allow Spectra CRM under Windows Settings → System → Notifications. Windows Do Not Disturb can silence banners. The tray shows connection/sign-in status; network errors retry automatically.
- Logout, account switches and access failures discard in-flight results and close outstanding CRM alerts. Only in-memory lead IDs, assignment IDs and reminder timestamps are compared. No offline lead cache is written.

## Location and work activity

CRM work actions use the existing server reporting. Optional foreground location uses Windows Location Services through a bundled, read-only helper and a Windows app consent dialog. It stops on blur, minimize, hide, navigation and logout. No Google geolocation key is needed. Accuracy/availability depends on Windows Location Services; unavailable, denied, stale or imprecise fixes are rejected. Location failures do not block CRM work. Deploy the matching shared web changes for Windows-specific settings in the mobile workspace; desktop menu/tray notification controls work with the existing production web release.

## Build

Node.js and npm are required on the build computer only:

```powershell
cd desktop
npm ci
npm test
npm run build
```

Or run `pwsh -File scripts/build-desktop.ps1` from the repository root. Outputs go to `artifacts/desktop/`, including checksums. Dependencies are locked in this separate package and do not change the web app dependencies. No `.env`, server secrets, test accounts or signing keys are included in the app. The installer is currently unsigned; Windows may show an unknown publisher prompt. Distribution with a verified publisher requires an organization code-signing certificate.

For each Windows release, increment `desktop/package.json` and its lockfile version and rebuild. `npm run build` packages locally with `--publish never`; it does not upload anything. Run `npm run verify:release` to validate the generated metadata, packaged source and checksums, write SHA-256 files, and prepare `public/downloads/desktop/latest.yml` with a version-pinned GitHub installer URL. Publish the matching Setup EXE and `.exe.blockmap` at the public GitHub release `spectrapackmachines-cloud/Spectrapack-Machines` tagged `desktop-<version>` before deploying that website YAML. Publish the generated raw `latest.yml` alongside the artifacts for reference. Never mix metadata and installers from separate builds. The installed app uses the dedicated HTTPS website feed, so independent Android releases or GitHub's Latest selection cannot change the Windows update source. electron-updater verifies the generated installer checksum before installation. Keep the website's `/downloads/desktop-release.json` current too, for older/portable clients that offer a one-time Setup download. The Android APK and desktop installer are separate packages.

The current Windows binaries remain unsigned, consistent with previous releases. No signature verification is disabled or replaced by application code. Signing future installers with an organization code-signing certificate also enables publisher verification through the standard updater configuration. See [electron-updater setup](https://www.electron.build/v26/docs/features/auto-update/) and [publish configuration](https://www.electron.build/v26/docs/publish/).

Security follows [Electron's security guidance](https://www.electronjs.org/docs/latest/tutorial/security/): sandbox and context isolation enabled, no renderer Node access, narrowly validated IPC, exact-origin navigation, and explicit permission handlers. Packaging uses [electron-builder NSIS](https://www.electron.build/docs/nsis/).
