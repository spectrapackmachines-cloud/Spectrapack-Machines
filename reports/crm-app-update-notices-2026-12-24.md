# Windows and Android update announcements

Existing Windows apps already poll `/api/crm/release` every 15 minutes while signed in with lead notifications enabled, but that route was missing from production. This change restores the private announcement API and serves the existing Windows 1.4.0 and Android 1.6.0 release manifests as the authoritative targets. No new binary is required to enable the announcement in installed clients that already have the updater.

A shared notification panel now appears across authenticated CRM screens in outdated native apps, including the mobile workspace. It checks on load, reconnect, focus and once a minute while visible. Windows users can check/download and restart through the existing native updater; earlier or portable Windows clients can open the official Setup. Android users can open the existing native download and Android installation confirmation. Direct official download links remain available. The panel displays native Windows progress, supports a four-hour reminder per account/release, and disappears after an app update or logout. It does not interrupt a call with a forced restart.

Ordinary browsers and current/newer native versions are excluded. Download targets are limited to the matching official same-origin APK and the organization's versioned GitHub Setup asset. Login profiles, native installer confirmation, Android signer/hash checks and the Windows update checksum checks remain in place.

## Android background announcement

The existing Android app already accepts authenticated generic `release` events and opens its updater when the notification is tapped. The server now resolves a stable event ID for the current APK using the existing enabled, unexpired device binding and fresh active-account/access-role checks. The admin-only, trusted-origin, rate-limited POST `/api/admin/app-updates/notify` can send that one current release to registered Android devices, in resumable batches. No arbitrary message or installer URL is accepted.

FCM receives only an event identifier. Notification text is fetched privately by the installed app; it contains no customer data. Stable event IDs, FCM collapse keys and the installed client's seen-event tracking avoid repeated notifications. Provider acceptance counts are distinct from confirmation that a person saw a notification. Background delivery requires valid Firebase service credentials, an active phone registration, enabled OS notifications and a device that can reconnect. Fully quit Windows apps check when reopened; running older Windows apps receive the restored announcement on their existing polling schedule.

## Validation

`npm run verify:app-updates` passed version ordering, platform detection, official-download validation, private API responses, staff/unauthenticated/origin rejection for broadcasts, authenticated release-event resolution, revoked-device/account rejection, generic FCM payloads and accurate failure/continuation counts.

`npm run verify:app-update-browser` passed in real isolated Chrome using the actual component: Windows update/progress/restart, legacy Setup fallback, Android update prompt, current/newer suppression, ordinary-browser suppression, invalid-URL rejection, reconnect retry, blocked storage, keyboard controls, per-account snooze and logout. Layouts passed at 320, 768, 1024 and 1440 pixels without overflow or browser runtime errors. Screenshots and results are stored in `.tmp/app-update-browser/` in the release worktree. These tests use synthetic local fixtures and never send production messages.

The full production build passed compilation, lint, TypeScript and all 835 generated pages, including both new server routes.

Deploy the server routes and notification panel before invoking the authenticated Android broadcast. Record the returned provider counts and any delivery limitation separately; publishing the code does not prove delivery to every device.
