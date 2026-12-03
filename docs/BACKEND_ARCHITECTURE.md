# Museum Heist — Backend Architecture

| Item | Value |
| --- | --- |
| Status | Design only — no backend code implemented |
| Frontend baseline | `feature/museum-screen-prototype` @ `6f4e39d7f0e867c15bf5459bfab0abcd24ac49dd` |
| Target stack | NestJS · TypeScript · PostgreSQL · Prisma · Redis · BullMQ · Socket.IO · Docker Compose · Zod |
| Topology | Modular monolith (`api`) + separate background worker (`worker`) |
| Audience | Backend engineers, technical reviewer, product owner |

> **Scope rule.** This document designs a backend that *fits* the shipped frontend. It does not replace the domain
> model, does not change the current commit and does not add code. Two seams are explicitly allowed to change on the
> client — `GameRepository` (async) and `GameProvider` (server-authoritative actions) — because otherwise no real backend
> could exist. Everywhere else the design relies on a value the frontend does not define, it is tagged **ASSUMPTION** or
> **DECISION**.

---

## 1. What the frontend actually contains

The prototype is a single-page React 18 + Vite + R3F application. Facts verified by reading the source:

| Area | Observed implementation | Consequence for the backend |
| --- | --- | --- |
| State | `GameState` in `src/types/game.ts`; `useReducer` in `src/state/gameReducer.ts`; exposed through `GameProvider` | Server returns this exact shape as an async snapshot; `hydrate` runs once after bootstrap |
| Mutations | Reducer actions `tick`, `collect`, `upgradeExhibit`, `upgradeDefense`, `selectExhibit`, `navigate`, `hydrate`, `reset` | `collect`/`upgrade*` become **async**, server-backed, optimistic-then-confirmed |
| Persistence | `GameRepository` interface (`load`/`save`/`clear`/`isPersistent`), `localStorage` key `museum-heist:save:v1`, `SAVE_VERSION = 1` | The interface becomes async (`loadCached` + `hydrate` + `push`); the local implementation stays as mock mode |
| Rules | `src/domain/economy.ts` (was `src/state/rules.ts` at the baseline commit): `income = baseIncome × rarity.multiplier × level`, `storageCap = max(75, income × storageSeconds)`, `upgradeCost = round(upgradeBaseCost × level^1.42)`, `defenseUpgradeCost = round(baseCost × level^1.5)`, `securityScore = Σ level × pointsPerLevel` | These formulas become the canonical server economy; parity is a hard requirement |
| Offline model | `tick` replays at most 3600 s per action, clamped to `storageCap`; provider ticks every 320 ms and on `visibilitychange` | Server owns accrual and an explicit offline window; the client timer becomes cosmetic |
| Catalogue | 8 exhibits, 5 rarities (multipliers 1.0–2.6), 4 defense modules, 8 slots `a1…b4`, `storageSeconds = 120`, museum `maxLevel = 25` | Catalogue is seeded from these records and extended with `unlockLevel`/`purchaseCost`; the stored `purchaseCost` is the only price source |
| Identity | `DEFAULT_PLAYER` stub (`local-curator`, 1280 coins, 12 gems, `museumLevel 4`, `prestige 2`) | Stub replaced by Telegram-derived identity; starting values need a product decision |
| Telegram | `src/services/telegram.ts` uses the SDK for shell/haptics only; `initDataUnsafe` is not consumed | Backend must verify `initData`, never trust `initDataUnsafe` |
| Heists | Static `HEIST_TARGETS` (`risk`, `lootPreview`, `durationMinutes`, `crewSize`); buttons disabled | No live heist contract exists; the design defines one while keeping the field names |
| Leaderboard | Static `LEADERBOARD_SEED`; score `round(totalCollected + museumLevel × 1500)` | Server score formula is provisional and documented |
| Navigation | Five screens on `ScreenId`; `screen`/`selectedExhibitId` are UI-only and persisted today | Keep UI fields client-side; the server does not need them |

## 2. Goals and non-goals

**Goals**

1. Server-authoritative economy with an append-only ledger, transactions, idempotency and non-negative balances.
2. Verified Telegram identity and server sessions; no bot token in the browser.
3. One persistent museum per real Telegram user; NPC museums are separate simulated entities.
4. Asynchronous PvP heists that resolve on the server exactly once, even while both parties are offline.
5. Realtime only where it carries meaning: own museum, incoming/resolved raids, throttled world statistics.
6. Frontend compatibility: one hydration endpoint shaped like `GameState`, mutation endpoints returning the
   post-state patch, and an async repository seam.
7. Operable on one Docker Compose host and scalable to isolated worker replicas without a rewrite.

**Non-goals**

- Implementing the raid algorithm, matchmaking service or an admin UI.
- Gems monetisation, payments, Telegram Stars, seasons UI, clans, friends, chat.
- Component rewrites. `GameProvider` and `GameRepository` **are** in scope; screens, cards and the 3D scene are not.

## 3. System topology

```mermaid
flowchart LR
    subgraph Client
        TG["Telegram Mini App<br/>React + R3F"]
    end
    subgraph Edge
        RP["Reverse proxy<br/>TLS, rate limit, body cap"]
    end
    subgraph App["Modular monolith"]
        API["api process<br/>NestJS HTTP + Socket.IO"]
        WK["worker process<br/>BullMQ consumers"]
        subgraph Modules
            AUTH[auth]
            PLAYER[players]
            MUSEUM[museums]
            ECON[economy]
            HEIST[heists]
            NPC[npcs]
            WORLD[world]
            LB[leaderboard]
            PROG["quests + achievements"]
            RT[realtime]
        end
    end
    subgraph Data
        PG[("PostgreSQL<br/>primary + replica")]
        RD[("Redis<br/>cache, locks, queues, presence")]
    end
    subgraph External
        BOT["Telegram Bot API<br/>webhook + bot token"]
    end
    TG -->|"HTTPS /v1"| RP --> API
    TG <-->|"WSS /rt"| RP
    API --> Modules
    Modules --> PG
    Modules --> RD
    WK --> PG
    WK --> RD
    WK -->|sendMessage| BOT
    BOT -->|"webhook + secret header"| RP
```

**Process rules**

- `api` and `worker` share one image, one Prisma client and one contracts package; they differ only in bootstrap.
- Only `api` opens ports. Only `worker` consumes BullMQ queues; the API may enqueue but never consume, which
  prevents duplicate consumers behind a load balancer.
- The web process never waits on Telegram on a request path; `sendMessage` is enqueued.
- PostgreSQL is the source of truth. Redis is disposable: losing it degrades latency, not correctness.

## 4. Module map and dependency rules

| Module | Owns | Public surface | May depend on |
| --- | --- | --- | --- |
| `auth` | sessions, initData verification, CSRF, guards | `AuthGuard`, `CurrentUser`, `SessionService` | `players` (provisioning) |
| `players` | users, profiles, wallets (read), activity metrics | `PlayerService` | `economy` (read), `telegram` |
| `museums` | museums, slots, exhibit instances, defense instances | `MuseumService` | `catalogue`, `economy` |
| `economy` | accrual, collect, ledger, idempotency, pricing | `EconomyService` | `catalogue`, `museums` |
| `heists` | targets, limits, execution, results, revenge | `HeistService` | `economy`, `museums`, `npcs`, `realtime` |
| `npcs` | NPC profiles, target upkeep, population | `NpcService` | `museums`, `world` (may call `heists` later) |
| `world` | presence, population and DAU/MAU metrics, world events | `WorldService` | `realtime` |
| `leaderboard` | seasonal scores, ranking cache | `LeaderboardService` | `museums`, `world` |
| `prog` | quests, achievements, claims | `ProgressionService` | `economy`, `players` |
| `realtime` | Socket.IO gateway, rooms, emission | `RealtimeService` | — |
| `catalogue` | seeded, read-only exhibit/defense/rarity data | `CatalogueService` | — |
| `telegram` | bot client, initData crypto, webhook | `TelegramService` | — |
| `admin` | internal endpoints, grants, bans | `AdminController` | all |

Rules, enforced by an ESLint boundary plugin and review:

1. Cross-module access goes through the owning service, never another module's repository.
2. `economy` is the only writer of `Wallet` and `WalletTransaction`.
3. `museums` is the only writer of `MuseumExhibit` / `MuseumDefense`; it delegates all pricing to `economy`.
4. `heists` never mutates wallets; it calls `economy.creditLoot` / `economy.debitLoot` inside one transaction.
5. `npcs` may call `heists` in the P10 phase with an NPC actor; the actor is a service parameter, not a stored enum
   (`Heist.attackerUserId` is set for a user and `attackerNpcId` for an NPC, never both).
6. `realtime` is a leaf: anyone may publish, it imports nothing.

## 5. Request lifecycle

```mermaid
sequenceDiagram
    autonumber
    participant C as Mini App
    participant P as Proxy
    participant G as Global pipeline
    participant H as Controller
    participant S as Service
    participant DB as PostgreSQL

    C->>P: HTTPS request + session cookie + CSRF header
    P->>P: TLS, IP rate limit, 256 KB body cap
    P->>G: forward
    G->>G: helmet, CORS allowlist, request id, structured log
    G->>G: AuthGuard -> SessionService.resolve (hash, expiry, revocation)
    G->>G: Zod contract validation from shared package
    G->>G: throttle guard (Redis token bucket per user)
    G->>H: authorised, validated DTO
    H->>S: service call with domain idempotency key
    S->>DB: BEGIN -> SELECT FOR UPDATE -> writes -> ledger -> COMMIT
    S-->>H: domain result + state patch
    H-->>C: 200 envelope data/meta
    S--)H: realtime publish after commit
```

- Controllers are thin: authorize, validate, call, map. No business branching.
- Every economic write runs in one transaction with row locks (`ECONOMY_SPECIFICATION.md` §7).
- Realtime emission happens **after** commit and is best effort; it never rolls back economy.
- The client awaits each call, so a slow request only delays the reconcile; the optimistic value stays on screen until the
  response or the timeout decides it. Nothing in the pipeline depends on the client being synchronous.

## 6. Authentication architecture

```mermaid
sequenceDiagram
    autonumber
    participant TG as Telegram client
    participant API as api
    participant DB as PostgreSQL
    participant RD as Redis

    TG->>API: POST /v1/auth/telegram with initData
    API->>API: data_check_string = sorted k=v excluding hash and signature
    API->>API: secret = HMAC_SHA256(key=WebAppData, msg=bot_token)
    API->>API: expected = HMAC_SHA256(secret, data_check_string)
    API->>API: timingSafeEqual(hash, expected)
    API->>API: auth_date within TELEGRAM_AUTH_MAX_AGE
    API->>DB: lookup session by initData fingerprint
    alt fingerprint already has a live session
        DB-->>API: existing session
        API-->>TG: 200 + Idempotent-Replay, no new session
    else first or expired exchange
        API->>DB: upsert User by telegramId
        API->>DB: insert Session (token hash, CSRF hash, expiry, fingerprint)
        API->>DB: ensure Museum exists
        API-->>TG: 200 + Set-Cookie mh_sid HttpOnly Secure SameSite=None + CSRF
    end
```

Controls:

- Secret derivation follows Telegram's documented WebAppData HMAC scheme; comparison is `crypto.timingSafeEqual`.
- Rejected: missing or duplicated `hash`, bad signature, missing `user`, bot accounts, `auth_date` older than
  `TELEGRAM_AUTH_MAX_AGE` (**ASSUMPTION A-6**, default 24 h) or more than 60 s in the future.
- **Repeated authentication is idempotent.** The exchange stores `sha256(initData)` on the session; a repeat with the
  same fingerprint inside the freshness window returns the existing session (refreshing expiry) instead of creating a
  second one. A different fingerprint from the same device is a normal login. This makes app resume and React
  StrictMode double-invocation safe.
- Sessions: opaque 256-bit token stored only as SHA-256; 30-day absolute lifetime; rotated every 24 h on refresh;
  reuse of a rotated token revokes the whole chain; at most `MAX_SESSIONS_PER_USER` live sessions, oldest evicted.
- Cookie `SameSite=None; Secure` because Telegram Desktop hosts Mini Apps in an iframe; `HttpOnly`; `__Host-`
  prefix where the domain permits. `mh_csrf` is deliberately **not** HttpOnly so the client can echo it in
  `X-MH-CSRF`, and it is compared to the session's stored hash.
- CSRF: `Origin` must match the allowlist on non-GET; a missing or mismatched token fails closed (`403 CSRF_FAILED`).
  `mh_csrf` is the **single** token source — no response body repeats it, and it is re-set on every issue or rotation
  of a session (API §16).
- Only `AuthGuard` grants access; no anonymous economy endpoint exists. `GET /auth/me` is public and answers `204`
  when unauthenticated so the client can choose mock or live mode before bootstrapping.
- Sockets re-validate the session every 60 s and emit `session:expired` when it lapses.
- The bot token lives in `TELEGRAM_BOT_TOKEN` (API and worker), never in the bundle, and is redacted in logs.
- Login throttling is per IP **and** per Telegram id; `initData` and cookies are never logged.
- `ipHash` is `sha256(ip + HASH_SALT)`; the salt is env-only.
- `telegramId` is serialised as a **string** on the wire (it is `BigInt` in storage).
- Group launches (`chat_type` other than `private`) are accepted and the `chat_instance` recorded; bot accounts are not.
- Logout revokes the session. Ban state is read from a 5-second Redis-cached user record on each request.

## 6A. Local development and configuration

**Requirement: the whole stack must run on a laptop with no public domain and no Telegram client.**

Local topology: `docker compose up` starts `postgres`, `redis`, `api`, `worker`, `migrate` and the Vite dev server;
only ports 5173 and 3000 are published, TLS terminates at the proxy only in staging. No tunnel, no webhook and no
public DNS are required for day-to-day work; a tunnel is optional for phone testing.

```mermaid
flowchart LR
    subgraph Laptop
        V["Vite dev server :5173"] -->|"http://localhost:3000"| A["api :3000"]
        A --> PG[("postgres :5432")]
        A --> RD[("redis :6379")]
        W["worker"] --> PG
        W --> RD
    end
    PH["Phone on LAN / optional tunnel"] -.-> V
```

### Configuration matrix

Every value comes from the environment; nothing secret is committed. `.env` and `.env.local` are already git-ignored,
so only a token-free `.env.example` is tracked.

| Variable | Dev default | Production |
| --- | --- | --- |
| `NODE_ENV` | `development` | `production` |
| `PORT` | `3000` | `3000` |
| `API_BASE_URL` | `http://localhost:3000/v1` | `https://api.<domain>/v1` |
| `WEB_ORIGIN` | `http://localhost:5173` | `https://<domain>` |
| `DATABASE_URL` | `postgres://mh:mh@localhost:5432/mh` | managed instance |
| `REDIS_URL` | `redis://localhost:6379` | managed instance, optional for correctness |
| `COOKIE_SECURE` | `false` | `true` |
| `COOKIE_SAMESITE` | `lax` | `none` |
| `TRUST_PROXY` | `false` | `true` |
| `TELEGRAM_BOT_TOKEN` | dev bot token, optional | required |
| `TELEGRAM_AUTH_MAX_AGE` | `86400` | `86400` |
| `TELEGRAM_WEBHOOK_ENABLED` | `false` | `true` |
| `TELEGRAM_WEBHOOK_SECRET` | empty | required, compared with `X-Telegram-Bot-Api-Secret-Token` |
| `DEV_AUTH_ENABLED` | `true` | `false` |
| `HASH_SALT` | any local value | long random secret |
| `MAX_SESSIONS_PER_USER` | `10` | `10` |

Startup validation fails fast when a required production variable is missing, and **refuses to boot with
`DEV_AUTH_ENABLED=true` when `NODE_ENV=production`** (resolved A-6a).

### DEV_AUTH

`POST /auth/dev` (`DEV_AUTH_ENABLED` only) accepts `{ telegramId?, displayName? }`, provisions or reuses a fixture user and
issues a normal session through the same session service as the Telegram path, so guards, CSRF and bootstrap behave
identically. Fixture users still need the non-null `User.telegramId`, so the server allocates a numeric id from a reserved
local range when none is supplied and prefixes the display name with `dev:`. It is a development convenience only: it
trusts the caller, so it must never be reachable in production.

Fixture identities are seeded by `pnpm seed:dev` for smoke tests and manual QA: one starter player, one mid-game
player and one NPC target, so the Playwright suite can drive heists without Telegram.

### Cookies and HTTPS locally

With `COOKIE_SECURE=false` and `COOKIE_SAMESITE=lax` the session works over plain `http://localhost`, which is what the
existing smoke suite needs. Staging and production run `Secure; SameSite=None`. The API sends CORS
`Access-Control-Allow-Origin: $WEB_ORIGIN` with credentials and echoes `X-MH-CSRF`.

### Secrets

Only `.env.example` is tracked. The bot token is read at startup, never embedded in the bundle, never logged, and
redacted by the logger filter. A missing token in development only disables `POST /auth/telegram`; DEV_AUTH keeps
working.

## 7. Economy ownership

The client keeps a local display copy, but every number that persists is produced by the server.

```mermaid
flowchart TB
    C["Client action"] -->|collect / upgrade / purchase| API
    API --> IDEM{"Idempotency-Key<br/>already stored?"}
    IDEM -->|yes, same body hash| REPLAY["Replay stored response"]
    IDEM -->|no| TX["Transaction"]
    TX --> LOCK["SELECT wallet FOR UPDATE<br/>SELECT museum FOR UPDATE<br/>(ECONOMY §7 order)"]
    LOCK --> ACCRUE["Accrue to now (capped)"]
    ACCRUE --> RULE["Recompute price / cap server-side"]
    RULE --> CHECK{"Balance and limit checks"}
    CHECK -->|fail| ERR["409 / 422, nothing written"]
    CHECK -->|pass| WRITE["Update wallet + museum<br/>INSERT ledger row"]
    WRITE --> COMMIT["COMMIT"]
    COMMIT --> PATCH["Return state patch + stateVersion"]
    COMMIT --> EVT["Publish realtime event"]
```

- The client never sends a price, reward, income rate or balance; it sends an intent plus an idempotency key.
- The client may show an **optimistic** result (coin burst, instant level bump) and reconciles with the returned
  patch; a rejected call rolls the optimistic change back and shows a toast.
- Money is integer micro-coins (`1 coin = 1 000 µc`, **ASSUMPTION E-1**) because `baseIncome` is fractional
  (`1.1`, `3.4`) and doubles must not drift.
- Every clamp is floored at zero: capacity growth, loot, and refunds can never produce a negative delta or an invalid
  reward (**resolved E-12**).
- `WalletTransaction` is append-only; a correction is a new compensating row, never an `UPDATE`.
- Balances are re-derived from the ledger by an integrity job and compared with `Wallet`; drift alerts.

## 8. Asynchronous PvP heists

A raid is created, then resolved later by the worker — the **defender** never has to be online. In the MVP the
attacker is always a real user (NPCs only defend; §9). The API returns `202 Accepted` with `resolveAt`; the client
subscribes to `heist:resolved`.

```mermaid
sequenceDiagram
    autonumber
    participant A as Attacker client
    participant API as api
    participant DB as PostgreSQL
    participant Q as BullMQ
    participant W as worker
    participant D as Defender

    A->>API: POST /v1/heists with targetMuseumId, crewSize, Idempotency-Key
    API->>DB: checks (limits, protection, cooldown, one active outgoing)
    API->>DB: INSERT Heist PENDING + seed + snapshots + resolveAt
    API->>Q: enqueue heists.resolve with delay
    API-->>A: 202 heistId, resolveAt, expectedLootRange
    API--)D: heist:incoming if defender online
    W->>DB: UPDATE Heist SET status=RESOLVING WHERE id=? AND status=PENDING
    W->>DB: BEGIN, lock both museums and wallets, recompute security
    W->>DB: INSERT HeistResult, transfer loot, ledger rows, quest progress
    W->>DB: COMMIT
    W--)A: heist:resolved
    W--)D: heist:resolved
```

- The conditional `UPDATE ... WHERE status = 'PENDING'` is the single-winner claim; a duplicate job is a no-op.
- `resolveAt` is `now + durationMinutes` of the target. `durationMinutes` is a per-target property, distinct from the
  attacker-global `ATTACK_COOLDOWN_SECONDS`; its derivation is **UNRESOLVED E-15** (API §8, ECONOMY §9.1).
- **Creation is one transaction**: re-check limits/protection/cooldown under the locks, debit the crew fee, insert the
  heist and the idempotency row, then commit and enqueue. A failed check means no fee and no job.
- Loot movements are ledger rows with `refType='HEIST'` and a unique index on `(refId, kind, userId)`, so even a
  buggy retry cannot pay twice.
- The seed is persisted before resolution and revealed in the result, making outcomes auditable.
- Limits, protection windows and cooldowns live in `ECONOMY_SPECIFICATION.md` §9; the lock order is fixed in §7 there
  and reused verbatim by create and resolve.
- Attacker identity is a `User`; defender may be a `User` or an `NpcProfile`. The schema keeps both nullable so P10 can
  seat an NPC attacker without adding a column — only the MVP CHECK is dropped then.

## 9. NPC subsystem

NPCs supply world population and always-available heist targets without faking real users.

- **MVP scope (resolved):** NPCs are raid **targets** only. They never independently attack real players, so every
  `Heist.attackerUserId` is a real user and `attackerNpcId` stays `NULL` (pinned by the `heist_attacker_is_user_mvp`
  CHECK).
- **Future path (no new columns):** `Heist` already carries nullable `attackerNpcId`/`defenderNpcId` and `NpcProfile` has
  no wallet, so a later phase can schedule NPC-initiated heists through the same `HeistService` with an NPC actor, resolve
  them in the worker, and credit loot to the NPC's `pendingMicro`. Turning it on means dropping the
  `heist_attacker_is_user_mvp` CHECK the MVP relies on, so NPC attacks cannot start by accident.
- Identity: `NpcProfile` rows with an owned museum (`Museum.npcId`), archetype, difficulty band and a persisted behaviour
  seed. Never a `User` row, never a session, never a socket.
- Museum ownership is polymorphic (`ownerType = NPC`), so one `Museum` table and one set of services serve both.
- NPC museums are seeded deterministically per difficulty band (levels, defenses, display name) and are invisible to
  `GET /auth/me`, `/me/profile` and session counts.
- Distinguishability is mandatory in three places: storage (`ownerType`, `NpcProfile`), analytics (separate real and
  NPC counters, §12) and UI (`ownerType` on every target/leaderboard/heist row so the client can badge it).
- Behaviour is deterministic and weighted: while NPCs defend only, a low-frequency job keeps their vault plausible
  (collect into pending) and refreshes `nextActionAt`; no action is emitted globally.
- Population follows a target ratio versus real users (**UNRESOLVED N-1**) with a floor (**N-2**), topped up or retired
  by a job. Retired NPCs stay in storage with `isActive = false` and their museum hidden from target selection.
- Priority: separate queues `heists.resolve` (real) and `npcs.tick` (NPC), separate worker concurrency, and a circuit
  breaker that pauses NPC jobs when DB p95 exceeds a threshold (**ASSUMPTION N-3**).

## 10. Realtime design

Socket.IO namespace `/rt`, authenticated by the same session cookie during handshake, heartbeat 25 s.

| Room | Joined by | Purpose |
| --- | --- | --- |
| `user:{userId}` | session owner only | private wallet, own museum, heist results |
| `world` | every authenticated socket | throttled statistics and world events |
| `season:{seasonId}#top` | sockets on the leaderboard screen | top-N changes, coalesced |

Emission policy: at most one `museum:update` per user per 5 s, one `world:stats` per 5 s globally, one
`leaderboard:update` per 30 s. NPC state changes are aggregated; in the MVP they only reach the attacker who raided
them. Event names and payloads are specified in `API_SPECIFICATION.md` §14.

## 11. Redis and job topology

| Use | Key / queue | TTL |
| --- | --- | --- |
| Session cache | `sess:{tokenHash}` | 60 s |
| Presence | `online:user` set, `beat:{userId}` | 60 s |
| Rate limits | `rl:{scope}:{id}` token buckets | window |
| Idempotency fast path | `idem:{userId}:{key}` | 24 h |
| Leaderboard | `lb:{seasonId}` sorted set | season |
| Locking guard | `lock:museum:{id}`, `lock:wallet:{id}` | 5 s |
| Queues | `heists.resolve`, `economy.accrue`, `npcs.tick`, `world.stats`, `leaderboard.recalc`, `telegram.push` | job-defined |

Queue defaults: 5 attempts, exponential backoff from 2 s, keep last 1 000 completed, dead-letter queue with alert.

**Redis is a soft dependency.** None of the entries above is required for correctness: sessions fall back to the database,
rate limits to per-instance memory, idempotency to the DB unique constraint, the leaderboard to a SQL query, and queues
pause with a visible backlog. Presence and cross-instance realtime fan-out are the only features that genuinely stop, and
they degrade to "silently wrong rather than broken".

## 12. Observability and operations

- Structured JSON logs with `requestId`, `userId`, `route`, `durationMs`, `outcome`; token, initData and cookies
  redacted.
- Metrics: request latency and errors per route, accrual lag, ledger drift, heist resolve lag, queue depth, NPC
  tick duration, socket count, DB pool saturation.
- Traces: OpenTelemetry spans across HTTP → service → SQL, plus heuristic queue spans in the worker.
- Alerts: ledger drift ≠ 0, DLQ depth > 0, resolve lag > 2 min, accrual lag > 5 min, error rate > 2 %, DB pool
  exhausted, Redis unavailable.
- Health: `/healthz` liveness without dependencies; `/readyz` gates only on the DB and the migration version. Redis is
  reported as `degraded` but **does not remove an instance from rotation** — losing Redis must not make a working API
  unavailable.
- Backup: nightly base backup, WAL archiving, monthly restore drill, RPO 15 min / RTO 1 h (**ASSUMPTION O-1**).

## 13. Failure behaviour

| Failure | Expected behaviour |
| --- | --- |
| Redis down | In-memory rate-limit fallback, presence pauses and sockets degrade; **all writes and reads keep working**, readiness stays green with `degraded` |
| Idempotency fast path unavailable | DB unique constraint remains the authority; requests still dedupe |
| Worker down | Raids stay `PENDING`; client shows "resolving"; a recovery job reconciles overdue heists |
| Duplicate job | Status guard makes the second run a no-op |
| Client retry after timeout | Idempotency key replays the original payload |
| Clock skew | Server time is authoritative; client applies the `serverTime` offset to countdowns |
| DB failover | `503` with retry-after; no partial writes because everything is transactional |
| Manager restart mid-request | Transaction rolls back; the idempotency row commits only with the work |

## 14. Non-functional targets

| Concern | Target |
| --- | --- |
| p95 read latency | < 120 ms |
| p95 economic write | < 250 ms |
| Availability | 99.5 % monthly (**ASSUMPTION O-2**) |
| Socket fan-out | 10 000 concurrent per node, sticky by cookie |
| Data retention | ledger 24 months, sessions 90 days after expiry, presence ephemeral |
| Compliance | Telegram user id, name, username, language only; deletion on request, ledger anonymised within 30 days |
| Client compatibility | every screen renders unchanged; only `gameRepository`/`GameProvider` differ |
| Local development | full stack on one machine with Postgres + Redis, DEV_AUTH and no Telegram dependency |

## 15. Deployment

Docker Compose services: `proxy`, `api` (two replicas behind the proxy), `worker`, `postgres`, `redis`, `migrate`
(one-shot), optional `prometheus`/`grafana` profile. Secrets come from an env file outside the repo. Images are
built once and promoted; the worker runs the same digest with a different entrypoint.

```mermaid
flowchart LR
    subgraph Host
        PX["proxy:443"] --> A1["api:3000"]
        PX --> A2["api:3000"]
        A1 --> PG[("postgres:5432")]
        A2 --> PG
        A1 --> RD[("redis:6379")]
        A2 --> RD
        W["worker"] --> PG
        W --> RD
    end
```

## 16. Scaling path

1. Read replica for leaderboard and world statistics, routed through a Prisma read client.
2. Split `heists` and `npcs` into separate deployables if the module boundaries hold.
3. Managed Redis with the Socket.IO Redis adapter and sticky sessions.
4. Partition `WalletTransaction` by month beyond roughly 50 M rows and archive cold data.
5. Consider domain services only when a module needs an independent release cadence.

## 17. Assumptions and open decisions

| Id | Type | Statement |
| --- | --- | --- |
| E-1 | ASSUMPTION | Integer micro-coins (1 coin = 1 000 µc) as the storage unit |
| A-6 | ASSUMPTION | `TELEGRAM_AUTH_MAX_AGE` default 24 h; still fully validated |
| A-6a | DECISION | `DEV_AUTH_ENABLED=true` is rejected when `NODE_ENV=production` |
| E-12 | RESOLVED | Every clamp is `max(0, …)`; no negative balance or reward is representable |
| N-1 | UNRESOLVED | Target live NPC-to-real ratio (proposal only, no invented numbers) |
| N-2 | UNRESOLVED | NPC population floor and retirement rule |
| N-3 | ASSUMPTION | NPC work pauses above DB p95 of 150 ms |
| O-1 | ASSUMPTION | RPO 15 min / RTO 1 h backup targets |
| O-2 | ASSUMPTION | 99.5 % availability for the first public release |
| D-1 | UNRESOLVED | Hosting provider, region and domain |
| D-2 | UNRESOLVED | Bot username and Mini App URL registered with BotFather |

Resolved review decisions, recorded here for traceability: async repository seam and provider edits allowed (§1),
DEV_AUTH with a production guard (§6A), idempotent repeated authentication (§6), NPCs as targets only with a
column-stable future path that drops one CHECK (§9), Redis as a soft dependency (§11/§13), fixed lock order and
transactional heist creation (§8 + ECONOMY §7), exactly eight MVP slots (DATABASE §6), single price source (ECONOMY §6),
CSRF from a single cookie source (§6).

Economy- and contract-level open decisions (`E-14` … `E-17`, `S-1`, `S-2`, `A-2` … `A-4`, `E-5` … `E-11`, `E-13`,
`N-1`/`N-2`, `D-1`/`D-2`) are numbered and owned by `ECONOMY_SPECIFICATION.md` §16, `DATABASE_SCHEMA.md` §11 and
`API_SPECIFICATION.md` §17; this table only keeps the ones that shape the architecture itself.

Related: `DATABASE_SCHEMA.md`, `API_SPECIFICATION.md`, `ECONOMY_SPECIFICATION.md`, `IMPLEMENTATION_ROADMAP.md`.
