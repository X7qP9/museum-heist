---
name: museum-heist-bullmq
description: Museum Heist BullMQ queue rules. Use when adding a queue, a job, a worker processor, a scheduler, retry policy, dead-letter handling or duplicate-job handling in apps/worker or apps/api. Covers queue names, post-commit enqueue, idempotent processors, retry/backoff defaults, the DLQ and Redis-down behaviour.
---

# Museum Heist background jobs

Topology: `docs/BACKEND_ARCHITECTURE.md` §8, §11–§13. Economy rules: `museum-heist-economy`.

## Queues

| Queue | Producer | Purpose |
| --- | --- | --- |
| `heists.resolve` | api | delayed resolution of a created heist |
| `economy.accrue` | api / scheduler | pending income accrual |
| `npcs.tick` | scheduler | keep NPC vaults plausible |
| `world.stats` | scheduler | world statistics rollup |
| `leaderboard.recalc` | api / scheduler | season score refresh |
| `telegram.push` | api / worker | outbound notifications |

Real-user work and NPC work stay on separate queues with separate worker concurrency, so an NPC
tick storm cannot delay heists. `npcs.tick` pauses behind a circuit breaker when DB p95 exceeds the
threshold.

## Enqueue rules

- Enqueue **after** the transaction commits; a rollback must never leave an orphan job.
- Give each job a deterministic `jobId` derived from the business key (e.g. `heist:{heistId}`) so a
  retried producer cannot enqueue twice.
- The database is the source of truth, never the queue: a job's payload carries ids, the processor
  re-reads state under the standard locks.
- A processor is idempotent by construction — a duplicate delivery must be a no-op (conditional
  status `UPDATE … WHERE status='PENDING'`, unique `HeistResult`, unique loot rows).
- Never enqueue from inside a processor's transaction.

## Retries and failures

Defaults per job: 5 attempts, exponential backoff from 2 s, keep the last 1 000 completed, dead-letter
queue with an alert.

- Retry only what is retryable: deadlocks (`40P01`), serialization failures (`40001`), transient
  connection errors. A validation failure is a completed job with a recorded outcome.
- A `PENDING` heist older than the resolve lag (2 min alert) is picked up by the recovery job.
- A duplicate or late job reclaims nothing: the status guard wins.
- Log `requestId`/`jobId`, queue name, attempt and outcome; redact tokens and `initData`.

## Redis is a soft dependency

Redis down means queues pause and a backlog becomes visible; API reads and writes still succeed.
Never put a queue round-trip on a request path that has a database fallback, and keep readiness green
(`degraded`) while Redis is gone.

## Worker hygiene

- One processor per job name, wrapped in the shared domain service — no economy logic duplicated in
  the worker.
- `GracefulShutdown`: stop taking jobs, finish the active one, close the connection.
- Bound fan-out: a job handles one heist or one NPC, not a batch that can time out.
