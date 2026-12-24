## Android 1.6.1 - direct in-app updates

Update now calls the foreground native installer flow directly. The APK downloads and is verified inside CRM, then Android presents its required installation confirmation. Android may require its one-time permission to install updates from CRM. Login, app identity, signing certificate and permissions are retained. Older installed apps use their existing update confirmation to install 1.6.1; the new direct command becomes available after that upgrade.

## Android 1.6.0 - current CRM screens

Loads the live Hot, Warm, Cold and Bogus lead workspace. The first launch after an APK update clears only cached web resources; login cookies and local storage stay intact. Reload CRM also refreshes cached web resources. Bogus lead access and recovery are enforced by the server for admins and the developer owner.

Uses the existing package ID and signing identity, with version code 8 replacing 1.5.1 (code 7). No additional Android permissions are requested.

## Version 1.5.1

Follow-up alarm, one automatic recheck after 15 minutes, Snooze 15 min and Dismiss. Rechecks validate the current assignee, status and scheduled date on the server. Android can defer alarms while sleeping; no exact-alarm permission is requested. Install the APK, sign in and enable phone notifications. Server-side Firebase credentials are required for background delivery; browser CRM alarms remain available while CRM is open and online.

Build prerequisites: use official Android SDK Manager to install `platforms;android-36` and `build-tools;36.0.0` into `.toolchains/android/sdk-managed`, after the owner accepts the SDK licences. `scripts/build-android.ps1 -SkipDownload` reuses that SDK, the pinned Gradle distribution and the original private signing identity. Signing files and SDK caches are ignored by git.

# Spectra CRM for Android

## Version 1.5

Adds a dedicated follow-up alarm channel with system alarm sound/vibration, a 60-second sound limit, Dismiss and Snooze 15 min. Snoozed alerts recheck the server before ringing and may be delayed by Android. Phone delivery requires the existing Firebase server credentials on the hosting service. Install 1.5.1 once, enable phone alerts, and use **Test follow-up alarm** in Profile to check this phone's sound settings. The native version label now comes from the installed package. Deploy the matching server release. No exact-alarm/full-screen permission or background service is used. See `reports/crm-advanced-release-2026-12-08.md`.

## Version 1.4

The signed update is `artifacts/android/Spectra-CRM-1.4.0.apk` (version code 5), with the original signing identity. The shared CRM adds an explicit Mark quotation sent action, a Quotations sent filter that preserves sent history after a deal closes, and the employee's last/yesterday conversations, subsequent assignments, daily completed contacts, untouched leads and won deals.

Apply `20261207_crm_followup_productivity.sql`, then `20261207_crm_followup_scheduler.sql`, and deploy the matching web release before advertising the update. The scheduler reuses the existing Vault cron secret and calls the notification worker every minute. Each due lead/assignee/time is enqueued once. Delivery and receipt recheck current assignment, lead stage and scheduled time, discarding rescheduled, cleared or closed follow-ups. Online phones with alerts enabled receive a notification with the scheduled IST date/time and a link to the lead; offline/OS-delayed delivery can be late. No exact-second guarantee is made. Real-phone foreground/background delivery testing is still required.

One signed APK serves employees, admins and the exact developer owner. It opens the live HTTPS CRM at `https://spectrapackmachines.com/admin/mobile`; the existing server login, role checks and developer PIN determine access. The app contains no account passwords, Supabase credentials, or advertising tokens.

Android 8.0 or newer and an internet connection are required. An updated Android System WebView or Chrome should be installed. This is an online companion to the existing CRM, not an offline copy of customer records. Server UI updates appear without rebuilding the APK.

## Included

- Existing admin and employee sign-in, with normal logout and session cookies.
- App-style mobile lead cards, search, follow-ups, work history and profile tabs; full-screen customer details, notes and assignments according to role. The full desktop workspace remains available.
- Phone dialler, WhatsApp and email links open the appropriate phone app.
- CSV/Excel import through Android's document picker. CSV/blob exports and authenticated downloads use Android's Save dialog.
- Back closes CRM dialogs/navigation before navigating away; reload, loading indicator and connection retry UI.
- HTTPS origin restrictions, cancelled SSL errors, no JavaScript interface, no third-party cookies, no Android backup, and no call-log/storage/camera permissions. Native messaging is scoped to the live CRM's main-frame origin and a per-page nonce.
- Optional coarse/fine location permission. Updates run only while the app is in the foreground and the employee has enabled sharing. Leaving the app removes location updates immediately; no service or background-location permission exists.
- Account activity and launch attempts are visible only to the exact developer owner after the existing PIN gate. Contact outcomes are clearly employee reported. No call recording, call-log reading, WhatsApp inbox reading or message-content monitoring is included.

Deploy `supabase/migrations/20261125_crm_work_visibility.sql` and the matching web release before distributing version 1.1. The server keeps only the latest location fix, hides it after two minutes or a background/disabled update, clears expired fixes on its daily maintenance run, and retains device events for 30 days. Lead work records follow the existing CRM history. GPS and client events are device reports, not proof of attendance or a completed conversation.

## Build on Windows

Install a JDK (tested with Java 21), PowerShell 7 and Node.js. From the repository root run:

```powershell
pwsh -File scripts/build-android.ps1
```

The script downloads checksum-verified official Android SDK platform 36 and build tools 36.0.0 into `.toolchains/` if missing. It runs navigation/export checks, compiles Java/resources, creates DEX, aligns, signs and verifies the APK. Version 1.3 uses Gradle 8.13 / Android Gradle plugin 8.11.1 with the Firebase Messaging and AndroidX Core SDKs from official repositories. Google's SDK licenses are included in the downloaded archives.

Output: `artifacts/android/Spectra-CRM-1.3.0.apk`, its SHA-256 checksum, and `public/downloads/android-release.json`. The script reuses the existing signing identity.

Version 1.2 adds a role-aware mobile Workspace tab, app navigation across admin and
developer tools, and removes the duplicate native toolbar on CRM pages. Deploy the
matching web release for these layouts and developer live reports. Permanent lead
deletion additionally needs `supabase/migrations/20261127_developer_lead_deletion.sql`;
it is restricted to the exact developer owner after PIN unlock and name confirmation.
See `reports/mobile-growth-release-2026-11-27.md` for API configuration and limitations.

The private release identity is generated once in `.android-signing/` and is excluded from Git and the APK. Keep that directory private and backed up: updates to this installed app must reuse the same signing key and increase the manifest version code. Do not distribute its password file or keystore with the APK.

## Verification

Automated checks cover the allowed HTTPS origin, blocked lookalike/user-info/path-traversal URLs, external contact links, safe export names, CSV capture before immediate blob URL revocation, native channel isolation, foreground filtering and minimal Android permissions. `scripts/verify-work-visibility.ts` checks location validation; `scripts/verify-work-e2e.mjs` uses a privately supplied company test login to exercise authentication, scoped reporting, RLS, consent, pause races and duplicate requests. It deletes only its own synthetic device records. The build verifies APK signatures and Android package metadata. Device testing, when a device/emulator is available, should cover login, logout, employee lead scope, call/WhatsApp/email apps, permissions, foreground/background, import/export, keyboard/insets, back and reconnect. Synthetic tests do not replace testing on the user's phone.

## Version 1.3: lead workspace, updates and phone alerts

The shared web/mobile CRM shows capture source, received date in IST, requirement, assignment and customer-submitted interest. Today/week/source totals use all accessible leads. Date, source, interest and search filters load further lead pages as needed. Only server-authorized admins/owners (including the existing developer owner) can prepare a complete WhatsApp share preview; the user chooses a recipient and sends it in WhatsApp.

Apply `supabase/migrations/20261201_crm_mobile_push.sql` and configure the six `FIREBASE_*` variables documented in `.env.example` before enabling phone alerts. Firebase client configuration is loaded after CRM login; the sending service-account private key stays exclusively on the server. Grant its service account only Firebase Cloud Messaging API Admin in the dedicated Firebase project. CRM device registration is authenticated, expires after 30 days, and is renewed on app launch. Sign-out clears local alerts and revokes the registration.

Admins/developer receive new-lead alerts; employees receive only currently assigned leads. Transactional insert/assignment triggers enqueue events. Existing ingestion and frequent lead workers send high-priority, data-only FCM messages containing an opaque event reference. The phone rechecks device authorization and current role/assignment before displaying a generic notification. No lead phone/email is sent in FCM payloads. On Android 13+, notification permission must be granted from the app. Delivery still needs a real registered phone/Google Play services test.

The app checks the same-origin release manifest on launch and offers Download. It verifies the APK SHA-256, package ID, increasing version and installed signing certificate, then opens Android installation confirmation. Android may ask the user to allow updates from this app. Existing 1.2 installations need the 1.3 APK once; the shared mobile screen provides its download link. Later releases can use the native update prompt. No silent installation is attempted.

Run `npx tsx scripts/verify-crm-workspace.ts` for source/date/interest/share/notification-policy and SQL/RLS queue tests. Build with `pwsh -File scripts/build-android.ps1`. Keep `.android-signing/` private and backed up.
