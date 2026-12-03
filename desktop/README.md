# Spectra CRM Desktop for Windows

Windows 10/11 x64 desktop companion for the live Spectra CRM. Staff and admins use their existing login and server permissions. Requires internet; does not bundle a server or customer database.

## Install and use

Run `artifacts/desktop/Spectra-CRM-Desktop-1.0.0-x64-Setup.exe`. The installer creates Desktop and Start Menu shortcuts for the current Windows user, without administrator rights. A portable EXE is also built for computers where installation is inconvenient. Keep the portable EXE in a stable folder.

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

Shared web UI updates appear automatically. Runtime updates use a newer installer supplied by the administrator; no silent update/download is performed. For a desktop release, increment `desktop/package.json` and its lockfile version and rebuild. Reinstalling preserves the login profile. The Android APK and desktop installer are separate packages.

Security follows [Electron's security guidance](https://www.electronjs.org/docs/latest/tutorial/security/): sandbox and context isolation enabled, no renderer Node access, narrowly validated IPC, exact-origin navigation, and explicit permission handlers. Packaging uses [electron-builder NSIS](https://www.electron.build/docs/nsis/).
