# Spectra Pack on VPS PostgreSQL

The Next.js app, PostgreSQL 17, uploads and scheduled workers run on VPS
`89.116.21.78`. The full Supabase platform is not installed. A private PostgREST
service preserves the existing query/RPC interface over the local database.
The app uses `pg` and bcrypt for local password authentication with the existing
NextAuth sessions and CRM permission checks. VPS configuration selects
`DATABASE_PROVIDER=postgresql` and contains no Supabase URL or keys.

## Layout

- Release: `/opt/spectra-pack/releases/20261226-1637`
- Current symlink: `/opt/spectra-pack/current`
- Persistent uploads: `/opt/spectra-pack/storage` (app `/app/storage`)
- PostgreSQL volume: `spectra-pack_postgres_data`
- Backups: `/var/backups/spectra-pack` and the private local `.tmp/` migration folder
- `.env.database`: owner/database and separate API/auth role passwords
- `.env.postgrest`: private API configuration and JWT signing key
- `.env.production`: server-only DB/auth/API configuration and business integrations
- `.env.worker`: rotated worker secret and internal site URL

Keep private config mode 0600. The app uses the limited `spectra_auth` account
for login operations. PostgREST uses an authenticator and switches to `anon` or
`service_role`; RLS and SQL authorization checks remain enabled. PostgreSQL has
no published port. The API binds to host loopback 3001 for controlled builds and
the web app to loopback 3000. Caddy alone publishes 80/443 and serves site assets.
Both upload binds use the absolute persistent path, so invoking Compose through
the `current` symlink cannot select a different directory.

## Migration

`scripts/backup-vps-migration.cjs` exports public-table rows, Auth metadata and
Storage objects. It does not export password hashes or a full live schema.
The repository schema/migrations initialize PostgreSQL, excluding source-specific
cron/Vault scheduler files. The staged import preserves IDs and timestamps,
rewrites the Storage URL prefix, compares every row, checks foreign keys and
restores identity sequences. It is forbidden after `auth.migration_state` contains
`cutover_complete`; never rerun it after accepting real traffic.

The user explicitly authorized replacement passwords while retaining usernames,
emails, IDs, roles and access flags. Generate unique replacements, store only
bcrypt hashes in PostgreSQL, and deliver credentials privately to the owner.
Keep the old project and source backup until the final migration is accepted.

## Build and verify

`bootstrap.sh` installs Docker Engine, Compose and Buildx from the official
repository if absent. From the release root, with private config prepared:

```sh
docker compose -f deploy/vps/compose.yml up -d db rest
# Apply the verified initial import only before cutover.
docker compose -f deploy/vps/compose.yml build web
docker compose -f deploy/vps/compose.yml up -d web
curl --fail http://127.0.0.1:3000/api/health
curl --fail http://127.0.0.1:3000/api/products
docker compose -f deploy/vps/compose.yml ps
```

The build uses host networking to read the private API, and BuildKit mounts
configuration without copying its file into image layers. The allowlisted Docker
context includes one required report JSON and excludes private exports/config.

`scripts/verify-native-postgres.ts` checks native login/password changes,
inactive-account rejection, private-data permissions, temporary-account cleanup,
persistent-upload integrity and traversal rejection against a staged stack.
Run with Node's `react-server` condition and TSX. Its fixtures are removed.

## Domain and workers

Authoritative DNS is Wix. Preserve Google Workspace email and verification
records. Website records for this VPS are:

| Type | Host | Value |
| --- | --- | --- |
| A | @ | 89.116.21.78 |
| CNAME | www | spectrapackmachines.com |

Check old AAAA and CAA restrictions. Once DNS points at the VPS:

```sh
docker compose -f deploy/vps/compose.yml up -d caddy
docker compose -f deploy/vps/compose.yml --profile live up -d worker
```

Verify public HTTPS, authorized CRM login, uploads/images, data counts and
webhooks before recording successful cutover in `auth.migration_state`.
The `live` worker profile runs reminders every minute, lead recovery every five
minutes and ad sync daily. Its new cron secret blocks calls from old source
schedulers. The existing NextAuth secret is retained. API JWTs expire after
365 days and must be rotated before then.

## Backups and rollback

`backup.sh` creates a transaction-consistent custom-format PostgreSQL dump and
archives uploads/private config with checksums. It keeps all snapshots; monitor
disk space. The supplied systemd service/timer schedules daily backups. Verify
a restore into a separate database and keep a copy outside this VPS. Filesystem
copies during active writes may need extra controls for strict consistency
across database and file snapshots.

For rollback after real traffic, preserve new PostgreSQL records and uploads.
Use an earlier compatible app image against the same database, or reconcile new
data before moving hosting. Do not overwrite new leads with an old snapshot.
The old Render service was suspended; restoring its DNS alone is insufficient.

## Automatic production deployment

Pushing to `main` runs `.github/workflows/deploy-vps.yml`. It checks TypeScript,
request origins and release metadata before requesting deployment of that exact
commit. Other branches do not deploy production. Repository secrets contain a
dedicated restricted SSH key, host, user and verified host key; the key cannot
open a shell or access the database.

The root-owned deployment service verifies GitHub's current `main` commit,
backs up PostgreSQL, uploads, downloads and private configuration, then builds a
commit-tagged image. It keeps the database service and persistent data in place.
No initial import or schema migration runs during automatic deployment.
Application, authenticated CRM and HTTPS checks must pass before release
metadata is published. Failure restores the previous app and update metadata
against the existing database. Backups and old images are retained; monitor disk
space and archive reviewed snapshots outside the server.

Provision or update the service from a reviewed checkout using
`configure-ci.sh <dedicated-public-key-file>`. Application pushes do not replace
the installed root-owned gateway. Changes to that gateway require explicit
server maintenance. Use the same workflow's manual dispatch to retry the latest
`main` commit.

## Native app releases

Windows 1.4.2 uses the existing Spectra icon and downloads verified updates from
`/downloads/desktop/latest.yml`. An installed direct-update capable app closes,
installs and reopens after Update and restart. Portable and older apps may need
the Setup installer once. Windows code signing is not configured, so Windows
may show its normal publisher prompt.

Android 1.6.2 (version code 10) reuses the existing signing identity. Update now
downloads inside the app, checks the package, signature and checksum, then opens
Android's required install confirmation. Android may require permission to
install from this app once. It cannot silently install as an ordinary app.
Neither updater clears saved login or CRM records.

Native binaries live in `/opt/spectra-pack/downloads` outside application
releases. Upload and validate new immutable binaries before committing their
manifests. The deployment validates checksums and publishes manifests only after
the web release passes. Never replace bytes under an existing version filename.
