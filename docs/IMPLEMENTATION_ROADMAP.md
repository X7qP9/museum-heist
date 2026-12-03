# Museum Heist — Implementation Roadmap

| Item | Value |
| --- | --- |
| Status | Plan only — no code written |
| Baseline | `feature/museum-screen-prototype` @ `6f4e39d7f0e867c15bf5459bfab0abcd24ac49dd` |
| Ordering principle | Correctness before surface area; economy before PvP; NPCs before launch polish |
| Rule | Every phase ends at a gate that must pass before the next begins |

---

## 0. Delivery model

Ten phases, each shippable behind a feature flag and each with a definition of done, plus a post-launch phase (P10) that
is designed but not scheduled. Phases 1–3 can run on one developer; from phase 5 the work parallelises (economy/heists vs
frontend integration vs NPC/world).

```mermaid
flowchart LR
    P0["P0 Scaffold"] --> P1["P1 Auth"]
    P1 --> P2["P2 Catalogue + museum"]
    P2 --> P3["P3 Economy core"]
    P3 --> P4["P4 Frontend live mode"]
    P3 --> P5["P5 Heists"]
    P5 --> P6["P6 NPC targets + world"]
    P5 --> P7["P7 Realtime"]
    P4 --> P8["P8 Progression"]
    P6 --> P9["P9 Hardening + launch"]
    P7 --> P9
    P8 --> P9
    P9 -.-> P10["P10 later: NPC attackers"]
```

## 1. Phase plan

### P0 — Scaffold and contracts

Deliverables: monorepo `apps/api`, `apps/worker`, `packages/contracts` (Zod), `packages/domain` (pure formulas);
Docker Compose with Postgres 16, Redis 7 **and the Vite dev server**; NestJS bootstrap with config validation, logging,
exception filter, soft health probes; Prisma init plus the raw-invariant migration; CI (lint, typecheck, unit, compose
smoke); token-free `.env.example` mirroring the configuration matrix, with production-only variables refused when missing
and `DEV_AUTH_ENABLED` refused in production; `pnpm seed:dev` fixtures.

Gate: `docker compose up` serves the app on `http://localhost:5173` against `http://localhost:3000` with **no tunnel,
no domain and no Telegram client**; `/readyz` green with Postgres only and green-with-`degraded` when Redis is stopped;
empty test suite passes; no secret committed.

### P1 — Telegram auth, DEV_AUTH and provisioning

Deliverables: initData verification with `auth_date` window and a session fingerprint cache so repeats are idempotent;
`POST /auth/dev` behind `DEV_AUTH_ENABLED`; session issue/rotate/revoke; CSRF guard; `AuthGuard`; user upsert with
display-name derivation; museum + wallet provisioning in one transaction; ban middleware; `POST /auth/telegram`,
`POST /auth/dev`, `/refresh`, `/logout`, `GET /auth/me` (public, `204` when anonymous), `GET /me/bootstrap` (static).

Gate: fixture initData signed by a test bot passes and the same string twice returns the same session; tampered hash,
stale date and bot accounts fail; DEV_AUTH login works with the backend's token removed and is refused when
`NODE_ENV=production`; two devices get independent sessions; a provisioned user receives exactly one museum, one wallet
and eight slots.

### P2 — Catalogue, museum and read APIs

Deliverables: seeds for rarities, exhibits, defenses, starting loadout; `GET /catalogue/*`, `/museums/me`, `/museums/:id`,
`/defense`, `/me/profile`, `PATCH /me/profile`; `stateVersion`/`ETag` handling.

Gate: seeded values equal the frontend catalogue exactly (name, rarity, base income, max level, slot); every read route
returns 401 unauthenticated; ownership returns 403 for another museum.

### P3 — Economy core

Deliverables: micro-coin arithmetic; accrual with offline clamp; collect; purchase and both upgrade paths; ledger
writer; idempotency interceptor; negative-balance and level `CHECK`s; integrity job; parity test against
`src/domain/economy.ts`.

Gate: all ECONOMY §15 tests pass, including concurrency and idempotency; property test finds no negative balance;
parity drift < 0.05 %; ledger chain verifies.

### P4 — Frontend live mode

Deliverables: **breaking but approved** frontend work: `GameRepository` becomes async (`loadCached`/`hydrate`/`push`),
`collect`/`upgrade*` return promises, `GameProvider` awaits bootstrap, installs the server snapshot and rolls back
optimistic updates on 4xx. Plus `HttpGameRepository`, the `initData`/DEV_AUTH handshake, reducer patches from the
response, server-time offset, mock fallback flag and error toasts.

Gate: existing smoke suite passes against the live backend using DEV_AUTH and seeded fixtures; manual mobile run
collects, upgrades and persists across reloads; clock-skew device behaves; mock mode still works with the backend
stopped and a rejected mutation visibly reverts. **No screen, card or scene component may be rewritten** — only
`gameRepository`, `GameProvider`, a new API client and the action wiring.

### P5 — Heists

Deliverables: limits, protection, cooldowns, target query with `ownerType`/`risk`/`durationMinutes`, single-transaction
creation with the fee and idempotency row, worker resolution, results, history, revenge, loot settlement, anti-double-pay
indexes, fixed lock order shared with create.

Gate: ECONOMY §13 security requirements covered by tests; 200 concurrent creations leave no duplicate active raid and no
fee charged for a rejected one; replayed jobs never pay twice; a protected target is rejected; history is paginated and
role-filtered. NPC targets are only exercised once P6 seeds them, but they must already resolve through the same code
path with no branch on the defender's owner type.

### P6 — NPC targets, world and metrics

Deliverables: NPC profiles and museums, player-facing NPC targeting (`ownerType` badges), NPC vault maintenance job,
population controller with ratio and floor, activity-day tracking, world stats and snapshots, separation of real vs NPC
metrics. **NPCs do not attack in the MVP.**

Gate: NPCs never appear in `User` or session tables; they are targetable and never initiate a `Heist`; an NPC target raids
and resolves through the same path as a player target with identical ledger and history records; `/world/stats` returns
the four distinct counters and `activeNpcs` excludes retired NPCs; pausing `npcs.tick` keeps player raids unaffected;
population converges to target without overshoot.

### P7 — Realtime

Deliverables: authenticated Socket.IO gateway, rooms, throttles, resume by `stateVersion`, presence heartbeat,
outbox publisher, Redis adapter.

Gate: two clients receive `heist:incoming`/`:resolved` correctly; `world:stats` never exceeds one per 5 s; an
unauthenticated handshake is rejected; socket storm test at 1 000 connections holds p95 < 250 ms.

### P8 — Progression

Deliverables: quest and achievement catalogues, event-driven progress, claims, notifications, season scoring and
leaderboard cache.

Gate: claim is idempotent and one-shot; score is monotonic; leaderboard paginates and never exposes wallets.

### P9 — Hardening and launch

Deliverables: load test, backup/restore drill, alert pack, runbooks, retention jobs, privacy/delete flow with the fixed
deletion order, admin endpoints, Telegram webhook, **Redis-down gaming** (limits degrade, readiness stays green),
production config assertions and a DEV_AUTH-off check, staged rollout.

Gate: restore drill within RTO, 24 h soak without drift or DLQ growth, Redis stopped for 30 min with reads/writes still
succeeding, alert rules fire in a game-day exercise, launch checklist signed off.

### P10 (later, post-launch) — NPC attackers and adjacent scope

Deliverables: NPC-initiated heists through `HeistService` with an NPC actor, the NPC budget and burn-rate rules, dropping
the `heist_attacker_is_user_mvp` CHECK (no new column), plus gems/IAP and season UI.

Gate: an NPC raid on a real player produces the same ledger, history and realtime records as a player raid, with **no
schema migration beyond dropping the MVP check** and no column added.

## 2. Frontend touch points per phase

| Phase | Frontend change | Files (existing) |
| --- | --- | --- |
| P4 | `GameRepository` becomes async, `HttpGameRepository` implementation, selection by build flag | `src/services/gameRepository.ts` |
| P4 | API client, auth handshake (`initData` or DEV_AUTH), server-time offset | new `src/services/apiClient.ts` |
| P4 | Await bootstrap, install snapshot, async actions with optimistic rollback | `src/state/GameProvider.tsx` |
| P4 | Error toasts for 409/422 | reuse `ToastProvider` through the existing `Notifier` seam (`src/state/notifier.ts`) — the provider must not import `useToast` |
| P4 | Composition wiring for the notifier and the API client | `src/main.tsx` |
| P5 | Enable heist buttons, target list, result sheet, NPC badge | `src/components/screens/HeistsScreen.tsx` |
| P7 | Socket client and subscriptions | new `src/services/realtime.ts` |
| P8 | Quest/achievement surfaces | new screen and nav entry |

`MuseumScreen`, `CollectDock`, `ExhibitCard`, `ExhibitDetailSheet` and `DefenseScreen` already call provider functions, so
they keep working once those functions become async — only their loading/disabled states are worth a review. If any of
them breaks, it is fixed in place rather than rewritten.

## 3. Risks

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Client/server formula drift | players see different numbers | shared pure module in `packages/domain`, parity test in CI |
| Client-authority leftovers after P4 | duping | server recomputes everything; client values are display-only |
| Async repository refactor destabilises the UI | broken screens | provider-only change, mock mode kept, optimistic rollback tested |
| Locally saved prototype state vs server | confusing first login | one-time import decision, still open (R-1) |
| Raid races | double loot, negative balance | single-transaction create, global lock order, unique indexes, status guard |
| NPC behaviour looks fake | retention loss | NPCs are targets only with a visible badge, deterministic seeds, no fake online users |
| Realtime fan-out cost | latency | throttles, rooms, aggregation, Redis adapter only when needed |
| Telegram auth edge cases (desktop iframe, old clients) | login failures | allowlist origins, `SameSite=None`, explicit error surfacing |
| Redis treated as mandatory by accident | API drops out of rotation | readiness gates on DB only; degraded status; in-memory limit fallback |
| Economy inflation from NPC loot | faucet bloat | NPC vaults are capped by the same storage rule; sinks monitored |
| Scope creep into gems/IAP | schedule slip | gems stay display-only until P10 |

## 4. Test strategy

| Layer | Content |
| --- | --- |
| Unit | formulas, accrual clamp, loot bounds, guard ordering, lock-order table |
| Integration (Testcontainers) | every economic endpoint, idempotency, repeated auth, concurrency, ownership |
| Contract | Zod schemas vs recorded fixtures; bootstrap-shaped payload validated by the frontend schema copy |
| Property | balance invariants, monotonic score, loot never negative |
| E2E | Playwright smoke suite against the live stack via DEV_AUTH, then heists happy path |
| Load | 1 000 sockets, 200 concurrent raids, 50 collects/s |
| Chaos | Redis stop (API stays up), worker kill, DB restart mid-transaction |

## 5. Indicative effort

| Phase | Person-days |
| --- | --- |
| P0 | 4 |
| P1 | 5 |
| P2 | 4 |
| P3 | 7 |
| P4 | 7 |
| P5 | 8 |
| P6 | 5 |
| P7 | 4 |
| P8 | 5 |
| P9 | 6 |
| **Total** | **55** (one developer, ±30 %) |

P10 is not in the total; it is post-launch.

## 6. Rollout

1. Production-like internal bot + staging domain with `DEV_AUTH_ENABLED=false`, seeded NPC population, no public link.
   (Local work needs neither domain nor tunnel — see BACKEND §6A.)
2. Closed alpha (25 testers) with mock mode still available.
3. Flag-gated 5 % rollout; watch error rate, ledger drift, loot distribution.
4. 25 % → 100 % with daily reviews for the first week.
5. Rollback: disable the live flag (client falls back to mock), keep the API running read-only.

## 7. Decisions needed before each phase

| Decision | Status | Needed by |
| --- | --- | --- |
| R-1 import of the local prototype save | **open** | P4 |
| S-1 starting loadout, `unlockLevel`, `purchaseCost` per exhibit | **open** | P2 |
| S-2 slot expansion beyond the fixed 8 | **open** (post-MVP, non-blocking) | after MVP |
| E-4 single price source | **resolved** — `Exhibit.purchaseCost` | — |
| E-5 limits, cooldown, crew fee | **open** | P3 / P5 |
| E-6 revenge bonus and window | **open** | P5 |
| E-7 offline cap, E-8 protection | **open** | P3 / P5 |
| E-9 failure payout, E-10 XP | **open** | P5 |
| E-11 leaderboard formula, season length | **open** | P8 |
| E-13 `risk` thresholds | **open** | P5 |
| E-14 leaderboard `nearby` window (±2 proposed) | **open** | P8 |
| E-15 target `durationMinutes` derivation | **open** | P5 |
| E-16 crew selection, `6` cap, recommended crew | **open** | P5 |
| E-17 loot penalty terms (prestige, protection lapse) | **open** | P5 |
| N-1/N-2 NPC ratio and floor | **open** | P6 |
| A-6 freshness window, A-6a DEV_AUTH | **resolved** | — |
| D-1/D-2 hosting, bot, domain | **open** | P0 for local, P9 for production |

## 8. Definition of done (overall)

- Frontend runs against the real backend with no screen/card/scene rewrites (provider and repository changes are
  expected) and the smoke suite green.
- The full stack runs locally with DEV_AUTH and no Telegram, and DEV_AUTH is provably off in production.
- All ECONOMY §15 tests plus the property suite pass in CI.
- No negative balance, no duplicate loot and no deadlock in a 24 h soak.
- Redis can be stopped for 30 min without dropping instances from rotation.
- Real and NPC metrics are separately visible and correct; NPCs never initiate a raid in the MVP.
- Rollback flag, runbooks and restore drill proven.
- Security review signed: auth, CSRF, idempotency, lock order, rate limits, secret handling.
