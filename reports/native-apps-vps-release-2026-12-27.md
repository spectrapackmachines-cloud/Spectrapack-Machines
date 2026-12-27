# Native app and VPS release

Windows 1.4.2 and Android 1.6.2 (code 10) are published at the canonical
`spectrapackmachines.com/downloads` URLs and mirrored in GitHub releases
`desktop-1.4.2` and `crm-1.6.2`.

Windows retains the Spectra icon in the executable, installer, window, tray and
shortcuts. Installed compatible clients download verified updates and restart
after Update and restart. Older or portable clients may need Setup once.
Windows code signing is not configured. Android keeps the existing signing
identity, validates downloaded updates and opens the required OS Install prompt.
The previous Android bridge's unsupported direct action falls back to its
working in-app updater. Saved profiles and CRM data are retained.

Repeat Android launches use normal web asset caching and clear stale web cache
once per app version, preserving cookies. Windows alerts use authenticated
revision checks and a reduced alert response instead of repeatedly fetching full
customer records. A missing revision route during rollback uses the authorized
legacy fetch; authentication failures do not.

## Production automation

The first push-driven deployment succeeded for commit
`213484327a64605b946ec7757439d3e566d0578f` in
[GitHub Actions](https://github.com/spectrapackmachines-cloud/Spectrapack-Machines/actions/runs/52046127452).
It made a predeployment backup, built the production image, passed authenticated
CRM and public HTTPS health checks, and published verified update feeds.

Future pushes to `main` use the same workflow and a restricted deployment SSH
identity. Other branches do not deploy production. PostgreSQL and uploads stay
on the VPS. Deployment does not reimport or restore the database. Failed app
activation restores the earlier app without overwriting new database records.
Backups, binaries and earlier images are retained; monitor disk space.

## Verification

- 28 desktop unit tests, real Electron smoke and packaged-updater loading.
- Packaged sources, icons, update feed, blockmap and installer checksums.
- Android release build, lint, alignment, signature and previous-signer match.
- Actual APK contains the fixed bridge and version-aware cache policy.
- TypeScript, origin checks and release URL/checksum/version contracts.
- Chrome fixtures cover Windows and Android updates, progress, cancellation,
  older-client fallback, reconnect, logout and narrow screen widths.
- Public downloads fully streamed over HTTPS and matched SHA-256; Windows also
  matched the feed's SHA-512. Byte-range downloads and blockmap returned success.
- 21 live website/CRM checks passed, including owner and staff login, access
  restrictions, product images and image optimization.
- Developer PIN unlock passed at the canonical HTTPS origin. Foreign-origin,
  cross-site and anonymous unlocks remained rejected. No PIN is stored here.

No physical Android device install or Windows Setup replacement was performed
as part of these checks. OS installation prompts remain in effect.

## Historical data preservation

All original primary keys across the 30 exported tables were checked against
VPS PostgreSQL. The existing 30-day work-event cleanup had expired 104 original
audit rows. They were preserved from the original export in the private
`crm_work_event_archive` table. Cleanup now archives expired audit rows in the
same transaction. The active report remains limited to 30 days, and expired
device coordinates are still cleared. Archive access is limited to database
administrators. This additive database maintenance was applied explicitly after
a full backup; automatic application deployment does not apply migrations.

## Legacy Windows launcher correction

An actual Desktop 1.0.0 Portable run reproduced the information-only update
dialog. Installed 1.4.2 was already present, but the old portable process held
the single-instance lock. After a profile backup, the old app was quit and its
launcher archived. The installed shortcut opened 1.4.2 with the existing signed-in
profile; its actual updater reported that 1.4.2 was up to date.

Clients with no native updater or manual-only update state now open Windows
Setup directly and explain the one-time switch to the installed shortcut.
They do not call the old information-only check action. Chrome regression
coverage reproduces the successful old bridge response that originally hid
this problem, alongside the direct-update and Android compatibility cases.
