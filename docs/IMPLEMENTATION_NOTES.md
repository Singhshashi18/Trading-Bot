# Implementation and verification boundaries

The starting local checkout contained the initial scaffold and completed Ticket
05 work. Referenced files in `docs/tickets/`, ARCHITECTURE.md, SECURITY.md and
DESIGN_SYSTEM.md were absent. Tickets 01–12 were implemented against the detailed
requirements pasted by the owner, using the stated palette and hard risk limits.
No missing master documents were fabricated as if they were upstream originals.

Each remaining ticket has a separate commit. Ticket 11 includes regression fixes
found during two read-only reviews: restart reservations, incremental partial-fill
accounting, ambiguous contract rejection, isolated stop monitoring, confirmed
emergency cancellation and holdings checks, durable circuit-breaker events,
Webull explicit leg decoding, and targeted/cached Webull monitoring quotes.

Automated verification uses a real local SQLite database and the local paper
broker. Broker HTTP tests substitute deterministic responses at the network seam.
They do not certify account approval, API entitlement, production host/signature
compatibility, OAuth application policy, live execution, fee reporting or market
liquidity. Schwab's developer portal renders its detailed specifications behind
its application flow; live application validation remains outstanding.

The ingestion FIFO and recent WebSocket history are volatile. Browser/desktop
capture is best effort and requires client-side validation. The execution layer
records order intent before submission and blocks uncertain outcomes rather than
blindly retrying an order. A database failure during a fill requires reconciliation.
Only one backend process/worker is supported. Server-side stops require the app,
network and quote feed to remain available. No live trading was enabled in tests.

Official references checked:

- [OpenAI structured outputs](https://developers.openai.com/api/docs/guides/structured-outputs?api-mode=chat)
- [Webull SHA-256 recipe](https://developer.webull.com/apis/recipes_us/)
- [Webull signature reference](https://developer.webull.com/apis/docs/authentication/signature/)
- [Webull option contracts](https://developer.webull.com/apis/docs/reference/option-contract-list/)
- [Webull option snapshots](https://developer.webull.com/apis/docs/reference/option-snapshot/)
- [Webull account positions](https://developer.webull.com/apis/docs/reference/account-position/)
- [Webull place orders](https://developer.webull.com/apis/docs/reference/common-order-place/)
- [Webull order detail](https://developer.webull.com/apis/docs/reference/order-detail/)
- [Schwab Trader API](https://developer.schwab.com/products/trader-api--individual)

GitHub fetch/push attempts failed because the active CLI runtime had no available
SSH private key. HTTPS required authentication too. Local implementation is not
proof that the remote branch is current, published or merged.

Final regression coverage also exercises fill-before-reconciliation ordering,
partial-entry cancellation before protective exits, case-insensitive follow-up
identity checks, per-order polling failures and Webull liquidate-only contracts.
The container smoke harness uses random loopback ports and removes its isolated
resources in a finally block. Run it with `.venv/bin/python scripts/smoke_containers.py`;
it requires Docker Compose supporting `!override`, Node 22+, and uses its own
`deshann-build-check` project name. Do not reuse that name for a real deployment.
