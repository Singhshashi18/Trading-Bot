# Paginated monitoring pages — spec (Matt Pocock to-spec)
Status: completed (implemented locally and deployed; not committed/pushed)

## Problem Statement
The Alerts page exposes a simulator/tester intended for development. Monitoring pages fetch whole collections or show fabricated placeholder orders/positions, making larger datasets and empty accounts misleading.

## Solution
Remove simulator UI from Alerts only. Display real, bounded pages across Alerts, Orders, History and Positions with consistent navigation, filtering, loading/error/empty states and explicit refresh.

## User Stories
1. As a trader, I want Alerts without a testing panel so monitoring is focused.
2. As a trader, I want twenty records per request so my browser does not download every record.
3. As a trader, I want previous/next and record counts so I know where I am.
4. As a trader, I want filters applied before paging so matching records are not missed.
5. As a trader, I want changing filters to reset paging.
6. As a trader, I want historical pages stable when new alerts/trades arrive.
7. As a trader, I want loading and errors distinct from an empty account.
8. As a trader, I want no placeholder trades or positions when accounts are empty.
9. As a trader, I want position actions to target the real contract and only report success after API success.
10. As a trader, I want history CSV export clearly limited to the displayed page.
11. As an existing API consumer, I want legacy array endpoints to remain compatible.
12. As an operator, I want capture and execution behavior unchanged by UI pagination.

## Implementation Decisions
Add bounded page envelopes with items/total/limit/offset/snapshot, validated limits and server filtering. Trade queries count and slice in SQLite with stable ordering; alerts filter/slice retained in-memory records. Orders snapshot the broker adapter result for a short time and slice before responding. Positions are live and ordered by contract key. Use a shared frontend data hook/navigation; cancel stale requests and poll only visible page. History/alert timestamps bound historical views so insertions do not shift pages. New explicit refresh starts a new snapshot. Preserve existing array endpoints. Retention for alerts remains 100 and broker order retrieval still follows existing adapter interface; pagination does not create durable order/alert history.

## Testing Decisions
Test highest seams: authenticated FastAPI endpoints for disjoint/stable pages, filters, limits, errors, legacy compatibility and SQLite selection. React tests exercise actual page requests, navigation, stale responses, simulator absence, empty/error states. Existing capture/trading regressions remain required. No real broker orders for verification.

## Out of Scope
Trading strategy, Discord credentials, broker permissions, permanent alert retention, live-mode changes, whole-history CSV export, authentication redesign.

## Verification / review notes
152 backend tests, 10 React tests, TypeScript and direct Next build passed before final deployment checks. Pages use explicit 20-row API requests. Alerts and broker orders retain bounded snapshots for 120 seconds (32 snapshots per resource); history uses a timestamp anchor and database LIMIT/OFFSET. Orders still depend on the adapter-provided order collection and do not invent filled/cancelled history the adapter cannot supply. Alerts retain their existing 100-record maximum; this change does not extend retention.

The first production build revealed a pre-existing obfuscated remote-code startup hook. Build/dev/start no longer invoke it; source is preserved. See SECURITY_FINDING_INIT.md for exposure caveats.

## Deployment check
All four deployed page URLs and bounded APIs returned HTTP 200 after switching the private services to the staged build. History returned 12 real execution records; other collections were empty. Prior RUNNING paper/sandbox automation was restored; no diagnostic orders were submitted. Historical paging and navigation with larger data were verified through isolated API/React tests, not by inserting production records. Credentials/host safety are not certified; see the security finding.
