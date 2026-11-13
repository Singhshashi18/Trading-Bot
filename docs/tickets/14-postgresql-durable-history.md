# PostgreSQL and durable history — implementation/migration plan
Status: ready-for-agent

## Goals and safeguards
Preserve every existing execution, position, processed-message and audit record; stop losing new alerts/order history on restart. Keep mapped UI URL and API pagination compatible. No live trading activation, deletion of source records, destructive schema reset, or historical-alert execution. Retain SQLite unchanged for rollback. Lost RAM-only history cannot be recreated with truthful execution statuses.

## Stage 1 — checkpoint current work
Commit all current pagination/UI/security-hook containment changes and this plan before changing persistence. Verify repository credential scan and retain test evidence (152 backend, 10 frontend, direct Next build). Do not run the preserved obfuscated frontend init script. Credential rotation/host investigation remain a separate security requirement.

## Stage 2 — isolated PostgreSQL on this server
Use the already installed PostgreSQL 16 binaries, not an unrelated server/container. Initialize a project-private cluster under ignored `.postgres/` with 0700 data/socket directories. Disable TCP listeners; use Unix sockets and peer authentication mapped to the current app OS account. Create a dedicated non-superuser application role/database; keep cluster administration separate. No plaintext database password or additional exposed port is needed. Use default durable PostgreSQL WAL/fsync settings. Include an owned-process launcher/restart command and graceful shutdown. Persistence is independent of the Python app; no promise of whole-server reboot autostart.

## Stage 3 — code changes
- Database: asyncpg driver, dialect-specific SQLite pragmas only, pool liveness checks and additive schema revision.
- Alerts: database-backed durable inbox, persistent content deduplication, received/parsed/rejected/filled state and source metadata. Commit before acknowledging API ingestion or advancing Discord watermarks. Keep interrupted processing for review, not automatic order replay. Queued fresh messages can resume; stale messages are rejected visibly.
- Discord: await durable submit and persist per-channel cursor after success; retain a baseline on the very first connection, recover downtime messages on later restarts. Never print private message contents.
- Orders: persist broker acknowledgments and observed fill/cancel/status updates; build available past order history from existing intent/ack/fill audit records without fabricating missing history.
- Reads: SQLite/PostgreSQL-compatible SQL pagination and filtering over durable alerts/orders/history. Preserve legacy array APIs. No new 100-alert retention truncation.
- Startup/control: maintain maintenance/manual pause and block risky replay of interrupted execution.
- Supervisor: read a non-secret local database URL configuration, keep Vault credentials in memory; PostgreSQL is an independently supervised owned service.

## Stage 4 — prove migration before cutover
Export existing app tables via SQLAlchemy and current RAM alerts via authenticated API to a protected, ignored backup directory. Create an isolated PostgreSQL test database. Transactional importer requires an empty destination, preserves IDs/timestamps/decimal values, adjusts sequences and verifies row counts and per-row values. Re-running against a populated target must refuse rather than duplicate or overwrite.

## Stage 5 — explicit maintenance/cutover
Pause paper automation, capture the final RAM alerts/current broker orders and table export, then stop only this project's backend/frontend supervisor. Keep gateway where possible. Import the final backup and captured history; verify all original tables. Start with PostgreSQL URL and startup pause. Confirm read-only API counts and UI. Record exactly what was preserved and what was unavailable. Keep automation PAUSED for review; live remains disabled.

## Stage 6 — persistence acceptance gates
Run the complete SQLite regression suite and dedicated PostgreSQL integration tests. Verify accepted alert survives app restart, alert-status updates survive restart, persisted fill/cancel history is still visible when broker has no open orders, channel cursor and dedup survive restart, outage fails closed, and migration preserves original rows. Restart this owned PostgreSQL cluster and app; verify the same records remain. Create pg_dump backup and prove restore into a separate disposable test database. No real broker orders for checks.

## Backup and rollback
Keep protected logical pre-migration export, retained SQLite, post-migration pg_dump, and count/hash reports. Rollback before accepting PostgreSQL-only new writes uses retained SQLite plus saved RAM-history export. After accepting new writes, first export PostgreSQL delta; do not blindly switch back and strand it. Restore backups only into an isolated/empty database and validate before changing the runtime URL. Off-server backup and reboot startup are not configured without an approved destination/platform mechanism.

## Completion evidence
Commit IDs, tests, PostgreSQL version/private endpoint, source/target count/hash comparison, backup/restore result, two restart checks, deployed API checks and any outstanding limitations. Files/builds alone do not establish working persistence.
