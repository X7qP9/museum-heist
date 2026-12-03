# Museum Heist — API Specification

| Item | Value |
| --- | --- |
| Base URL | `https://api.<domain>/v1` in production; `http://localhost:3000/v1` in development |
| Transport | HTTPS in production, plain HTTP on localhost; `application/json; charset=utf-8` |
| Realtime | Socket.IO namespace `/rt` on the API origin |
| Status | Design only — no controllers written |
| Contract source | Zod schemas in `packages/contracts`, shared by API and later the frontend |

---

## 1. Conventions

| Topic | Rule |
| --- | --- |
| Casing | `camelCase` JSON, matching the frontend TypeScript |
| Money in JSON | `number` in **coins** (max 3 decimals); server converts to/from micro-coins |
| Time in JSON | epoch milliseconds, always the server clock |
| IDs | UUID v7 strings |
| Versioning | Prefix `/v1`; additive changes preferred, breaking ones need `/v2` |
| Envelope | Success `{ "data": …, "meta": … }`; error `{ "error": { "code", "message", "details"? } }` |
| Nullability | Omitted and `null` mean the same; never `undefined` on the wire |
| Pagination | Cursor only: `?cursor=&limit=1..50`, response `meta.nextCursor` |
| Client behaviour | Optimistic apply, then reconcile with the returned patch; a 4xx rolls the optimistic change back |
| Mutating responses | Always a state patch plus `stateVersion`; no endpoint returns a full state except bootstrap |

### 1.1 Authorization matrix

| Class | Meaning |
| --- | --- |
| `public` | No session (auth endpoints, world statistics) |
| `auth` | Valid session cookie plus CSRF header |
| `owner` | `auth` plus the addressed museum belongs to the caller |

### 1.2 Idempotency

Required header `Idempotency-Key: <uuid v4>` on `POST /heists`, `POST /museum/collect`, every purchase/upgrade and
every claim.

- Same key and same body hash → original status and body replayed with `Idempotent-Replay: true`.
- Same key with a different body hash → `409 IDEMPOTENCY_CONFLICT`.
- Keys are scoped per **user and route** (`unique(userId, route, key)`), retained 24 h, capped at 200 per user per day.
- The key row is written inside the same transaction as the effect; a crash leaves neither.

### 1.3 Rate limits

| Scope | Limit |
| --- | --- |
| `POST /auth/telegram` | 10 / min per IP, 30 / hour per Telegram id |
| `POST /auth/dev` | 30 / min per IP (development only) |
| `POST /museum/collect` | 30 / min per user |
| Exhibit and defense mutations | 60 / min per user |
| `GET /heists/targets` | 60 / min per user |
| `POST /heists` | 20 / min per user; the daily budget is domain logic (§8) |
| Leaderboard and world stats | 120 / min per user |
| Claims | 30 / min per user |

Exceeded → `429 RATE_LIMITED` with `Retry-After`.

`204` responses carry no body and are used for `read`/`refresh`/`logout` style calls; the client must not parse JSON for
them.

### 1.4 Error codes

| HTTP | Code | When |
| --- | --- | --- |
| 400 | `VALIDATION_FAILED` | Zod failure; `details` maps field → messages |
| 401 | `UNAUTHENTICATED` | Missing, expired or revoked session |
| 401 | `INITDATA_INVALID` | Bad signature or stale `auth_date` |
| 403 | `FORBIDDEN` | Not owner, banned, protected target |
| 403 | `CSRF_FAILED` | Cookie/header mismatch or bad `Origin` |
| 403 | `DEV_AUTH_DISABLED` | `/auth/dev` called with the flag off |
| 404 | `NOT_FOUND` | Unknown exhibit, museum or heist |
| 409 | `IDEMPOTENCY_CONFLICT` | Key reused with another payload |
| 409 | `INSUFFICIENT_FUNDS` | Balance below price |
| 409 | `ALREADY_OWNED` | Exhibit already in this museum |
| 409 | `COOLDOWN_ACTIVE` | Cooldown or one-active-heist rule |
| 409 | `ATTACK_LIMIT_REACHED` | Daily budget exhausted |
| 409 | `STATE_CONFLICT` | `If-Match` version mismatch |
| 409 | `ALREADY_CLAIMED` | Quest or achievement already claimed |
| 422 | `MAX_LEVEL_REACHED` | Upgrade beyond `maxLevel` |
| 422 | `SLOT_UNAVAILABLE` | Slot locked or beyond `slotCount` |
| 422 | `HEIST_IN_PROGRESS` | Target already under raid |
| 429 | `RATE_LIMITED` | Bucket empty |
| 503 | `SERVICE_UNAVAILABLE` | DB failover or worker backlog |

## 2. Authentication

### `POST /auth/telegram` — public

```ts
const TelegramAuthRequest = z.object({ initData: z.string().min(1).max(4096) });
```

`200`:

```jsonc
{
  "data": {
    "player": { "id": "0193…", "displayName": "Pixel Curator", "monogram": "PC", "avatarHue": 262, "title": "Rookie Curator" },
    "isNewPlayer": true,
    "serverTime": 1765000000000,
    "session": { "expiresAt": 1767592000000 }
  }
}
```

Sets `mh_sid` (HttpOnly) and `mh_csrf` cookies. Errors: `INITDATA_INVALID`, `RATE_LIMITED`, `FORBIDDEN` when banned.

`mh_csrf` is the **single CSRF source**: it is deliberately not `HttpOnly`, so the client reads it and echoes it in
`X-MH-CSRF` on every non-GET. No response body repeats the token (§16).

Repeated exchanges are idempotent: the same `initData` fingerprint inside `TELEGRAM_AUTH_MAX_AGE` returns the existing
session with `Idempotent-Replay: true` and refreshes its expiry. The `auth_date` freshness window and the HMAC are
still validated on every call, so a stale or tampered string never authenticates.

### `POST /auth/dev` — public, `DEV_AUTH_ENABLED` only

```ts
const DevAuthRequest = z.object({
  telegramId: z.string().regex(/^\d{5,15}$/).optional(),
  displayName: z.string().trim().min(3).max(24).optional(),
});
```

Provisions or reuses a fixture user and issues a session through the same session service, setting the same cookies.
Because `User.telegramId` is a `BigInt`, a dev user gets a numeric id from a reserved local range when `telegramId` is
omitted; its display name is prefixed `dev:` so it stays recognisable. `403 DEV_AUTH_DISABLED` when the flag is off,
which the server enforces at boot for `NODE_ENV=production`. Response shape is identical to `/auth/telegram`.

### `POST /auth/refresh` — auth

Rotates the session; `200` returns the new `expiresAt` and re-sets both cookies, so the client must re-read `mh_csrf`
before its next mutation. Reusing a rotated token → `401` and the chain is revoked.

### `POST /auth/logout` — auth

`204`, revokes the session.

### `GET /auth/me` — public

`200` `{ userId, telegramId, displayName, isNewPlayer, session: { expiresAt } }` when authenticated;
`204` when not. The client calls it at boot to choose mock or live mode before any bootstrap and to confirm the
session after a reload; the CSRF token itself is read from the `mh_csrf` cookie, which survives the reload.

## 3. Bootstrap

### `GET /me/bootstrap` — auth

Hydration call returning a complete `GameState` (plus heist and progression extras), so the async repository can
`hydrate` it without merging. Accrual runs up to the offline cap first (ECONOMY §4).

```jsonc
{
  "data": {
    "version": 1,
    "stateVersion": 7,
    "serverTime": 1765000000000,
    "player": { "id": "…", "displayName": "…", "title": "…", "monogram": "…", "avatarHue": 262, "coins": 1280, "gems": 12, "museumLevel": 4, "prestige": 2 },
    "museum": { "id": "…", "name": "Bubble Wing", "wing": "Hall of Curiosities", "level": 4, "maxLevel": 25, "prestige": 2, "slotCount": 8, "storageSeconds": 120 },
    "exhibits": { "prism-heart": { "exhibitId": "prism-heart", "level": 3, "upgradedAt": 1764990000000 } },
    "defenses": { "guards": { "moduleId": "guards", "level": 3 } },
    "selectedExhibitId": null,
    "screen": "museum",
    "pendingIncome": 96.4,
    "totalCollected": 1280,
    "totalUpgrades": 4,
    "lastTickAt": 1764999999000,
    "hasCollected": false,
    "storageLimit": 4212.5,
    "incomePerSecond": 35.1,
    "quests": [],
    "heists": { "activeOutgoing": null, "attacksLeftToday": 5, "unreadResults": 0 },
    "capabilities": { "canCollect": true, "canRaid": true }
  },
  "meta": { "serverTime": 1765000000000 }
}
```

- `version` is the **save-schema version** the reducer checks (`SAVE_VERSION`, currently `1`); `stateVersion` is the
  optimistic-concurrency token, also returned as `ETag`.
- `screen`, `selectedExhibitId` and `hasCollected` are UI fields sent so hydrate can replace the state wholesale; the
  server ignores them afterwards.
- Coins and `pendingIncome` are numbers with at most 3 decimals (micro-coin precision).

## 4. Player profile

### `GET /me/profile` — auth

`200` `{ id, displayName, title, monogram, avatarHue, createdAt, stats: { level, prestige, exhibitsOwned, raidsWon, raidsLost } }`.

### `PATCH /me/profile` — auth

```ts
const UpdateProfile = z.object({
  displayName: z.string().trim().min(3).max(24).regex(/^[\p{L}\p{N} _-]+$/u).optional(),
  title: z.string().trim().min(3).max(32).optional(),
}).refine((v) => Object.keys(v).length > 0);
```

`200` profile. Rename cooldown 24 h (**UNRESOLVED A-3**), `409 STATE_CONFLICT` on `If-Match` mismatch.

## 5. Museum state

### `GET /museums/me` — auth

```jsonc
{
  "data": {
    "stateVersion": 8,
    "museum": { "id": "…", "name": "Bubble Wing", "wing": "Hall of Curiosities", "level": 4, "maxLevel": 25, "prestige": 2, "storageSeconds": 120, "slotCount": 8 },
    "exhibits": [ { "exhibitId": "prism-heart", "slot": "a1", "level": 3, "incomePerSecond": 13.5, "upgradeCost": 1560, "maxed": false, "upgradedAt": 1764990000000 } ],
    "defenses": [ { "moduleId": "guards", "level": 3, "upgradeCost": 467, "maxed": false, "pointsPerLevel": 8 } ],
    "securityScore": 62,
    "maxSecurityScore": 1494,
    "pendingIncome": 96.4,
    "storageLimit": 4212.5,
    "incomePerSecond": 35.1,
    "secondsToFull": 117
  },
  "meta": { "serverTime": 1765000000000 }
}
```

`incomePerSecond` is always derived, never stored.

### `GET /museums/:museumId` — auth

Public museum view without wallet fields, used for target previews. `404` when deleted or retired.

### `GET /museums/:museumId/slots` — auth

`200` `{ data: { slotCount, slots: [ { slot: "a1", exhibitId: "prism-heart" } ] } }`. Slots beyond `slotCount` are locked.
`slotCount` is always `8` in the MVP and is not mutated by any endpoint; expanding it is outside MVP scope (SCHEMA S-2).

## 6. Catalogue

### `GET /catalogue/exhibits` — auth

`200`, frontend catalogue fields plus unlock data. The response uses a distinct `CatalogueEntry` shape (the local
`Exhibit` type has no ownership fields), so the client never confuses it with the bootstrap payload:

```jsonc
{ "data": [ { "id": "prism-heart", "name": "Prism Heart", "rarity": "rare", "shape": "diamond", "baseIncome": 9, "upgradeBaseCost": 340, "maxLevel": 40, "slot": "a1", "blurb": "…", "unlockLevel": 3, "purchaseCost": 540, "owned": true, "level": 3 } ], "meta": { "catalogueVersion": 1 } }
```

Caller-specific, so `private, max-age=60`.

### `GET /catalogue/defenses` — auth

The four modules with `baseCost`, `maxLevel`, `pointsPerLevel`, plus `level` and `upgradeCost`.

## 7. Economy actions

Each endpoint requires `Idempotency-Key` and returns a patch:

```jsonc
{
  "data": {
    "stateVersion": 9,
    "wallet": { "coins": 1130, "gems": 12 },
    "museum": { "pendingIncome": 0 },
    "incomePerSecond": 35.1,
    "ledger": { "id": "…", "kind": "COLLECT_INCOME", "deltaCoins": 96, "balanceAfter": 1376 }
  }
}
```

### `POST /museum/collect` — auth

Body `{}`. Accrues first, floors the vault to whole coins, credits the wallet.

- `409 INSUFFICIENT_FUNDS` when the floored amount is `0`; the Collect button is already disabled in that case.
- Quest metric `income.collected` increases by the amount.

### `POST /museum/exhibits/:exhibitId/purchase` — auth

Body `{}`. Price is the stored `Exhibit.purchaseCost` — the **single authoritative source** (ECONOMY §6); the client
may display it but never supply or scale it.

- `403` below `unlockLevel`, `409 INSUFFICIENT_FUNDS`, `409 ALREADY_OWNED`, `422 SLOT_UNAVAILABLE` when the catalogue
  slot exceeds `slotCount`. Creates the instance at level 1 in that slot plus an `EXHIBIT_PURCHASE` ledger row.

### `POST /museum/exhibits/:exhibitId/upgrade` — auth

Body `{}`. Price `round(upgradeBaseCost × level^1.42)`, identical to `src/domain/economy.ts` (was `src/state/rules.ts`).

- `404` unknown or unowned, `409 INSUFFICIENT_FUNDS`, `422 MAX_LEVEL_REACHED`.
- Returns the patch plus `{ upgraded: { exhibitId, level, incomePerSecond, nextUpgradeCost } }`.

### `POST /museum/defenses/:moduleId/upgrade` — auth

Body `{}`. Price `round(baseCost × level^1.5)`, `422 MAX_LEVEL_REACHED` at cap, `409 INSUFFICIENT_FUNDS` otherwise.

### `POST /museum/defenses/:moduleId/unlock` — auth

Creates a module instance at **level 1**, so the first upgrade is never free. The prototype seeds all four; the endpoint
keeps a tutorial flow possible. `409 ALREADY_OWNED` when installed.

## 8. Heists

### `GET /heists/limits` — auth

```jsonc
{ "data": { "attacksLeftToday": 3, "dailyAttackLimit": 5, "cooldownSeconds": 1800, "nextAttackAt": 1765002400000, "activeOutgoing": null, "isProtected": false, "protectedUntil": null } }
```

`cooldownSeconds` is the caller-global wait between two attacks (**UNRESOLVED E-5**) and is independent of a target's
`durationMinutes`; `nextAttackAt` is derived from it.

### `GET /heists/targets` — auth

Query: `risk`, `minLevel`, `maxLevel`, `ownerType=user|npc|any` (default `any`), `cursor`, `limit` (default 10).
`minLevel`/`maxLevel` are optional and unbounded when omitted; both filter on museum level.

```jsonc
{
  "data": [
    { "museumId": "…", "ownerType": "USER", "ownerId": "…", "displayName": "VelvetRook", "museumName": "Hall of Hums", "wing": "Hall of Curiosities", "city": "Old Town", "level": 7, "prestige": 1, "monogram": "VR", "avatarHue": 288, "securityScore": 214, "securityBand": "medium", "vaultPreview": 18400, "lootPreview": 2200, "risk": "medium", "durationMinutes": 12, "crewSize": 3, "protectionLeftSeconds": 0, "lastRaidedAt": 1764998000000, "raidable": true }
  ],
  "meta": { "nextCursor": "…", "total": 84 }
}
```

Field rules:

- `ownerType` is `USER` or `NPC` and is mandatory on every row so the UI can badge NPC targets; NPCs are valid targets
  in the MVP and never attack back.
- `city` is decorative target flavour, derived server-side from the museum id so it is stable per target.
- `durationMinutes` is the **per-target projected resolution time** (how long the raid would take, i.e. the basis of
  `resolveAt` on create). It is a different concept from `cooldownSeconds` in `GET /heists/limits`, which is the
  caller-global wait between two attacks and never varies per target. The prototype durations (`8`–`90`) are preview
  copy on `HEIST_TARGETS`; how the server derives the value is **UNRESOLVED (E-15)** — it is never sent by the client.
- `crewSize` is the **recommended** crew for that target; the caller still sends its own `crewSize` on create
  (eligibility rules in §8).
- `risk` is derived from the power ratio band, not stored: `low` when the caller is clearly stronger, `high` when the
  target's security materially exceeds the caller's power, `medium` otherwise (exact thresholds **UNRESOLVED E-13**).
- Retired or inactive NPC museums and museums with an active incoming raid are excluded or returned `raidable: false`.

Never includes self. Protected museums appear with `raidable: false` so the UI can explain why. Order is by
`|securityScore − attackerPower|` ascending, then `lastRaidedAt` ascending. `lootPreview` uses the resolution caps.

### `POST /heists` — auth

```ts
const CreateHeist = z.object({
  targetMuseumId: z.string().uuid(),
  crewSize: z.number().int().min(1).max(6),
  clientVersion: z.string().max(16).optional(),
});
```

`202` `{ data: { heistId, status: "PENDING", resolveAt, expectedLootMin, expectedLootMax, attacksLeftToday, heist } }`.

The caller is always the attacker and must be a real user; the target may belong to a user or an NPC. `resolveAt` is
`now + durationMinutes` of the target (derivation **UNRESOLVED E-15**); `expectedLootMin/Max` bracket the projected loot
from ECONOMY §9.2 so the UI can show a range without being able to influence it. Both bounds and the resolved `loot`
are expressed in whole coins, rounded once from the micro-coin computation.

Checks in order: session → not self → target active and unretired → not protected → no incoming on target
(`HEIST_IN_PROGRESS`) → no active outgoing (`COOLDOWN_ACTIVE`) → cooldown elapsed → daily budget
(`ATTACK_LIMIT_REACHED`) → crew within owned exhibits → crew fee affordable. Re-checks, the fee debit, the `Heist`
insert and the idempotency row all happen in **one transaction** (ECONOMY §7), so a rejected raid costs nothing.

Crew eligibility — what the documents already fix, and what they do not:

- Fixed: `crewSize` is an integer `1..6` sent on create; the crew is drawn from the caller's own exhibits and must
  exist before the raid; `crewSize` is persisted on the heist and echoed in the result breakdown.
- Fixed: power is derived from the crew exhibits (ECONOMY §9.2), so a larger crew is not free — the server, not the
  client, picks which exhibits are counted.
- Not fixed: which exhibits form the crew (highest power? any owned?), tie-breaking, whether the `6` cap is final,
  and how the target list derives its *recommended* `crewSize` (**UNRESOLVED E-16**). No threshold, fee or reward
  follows from this yet; the crew fee itself is **UNRESOLVED E-5**.

### `GET /heists/:heistId` — owner

`200` with result when resolved; `403` for anyone else.

### `GET /heists/history` — auth

Query `role`, `outcome`, `cursor`, `limit` (default 20). Items:
`{ heistId, role, opponent: { displayName, museumName, monogram, hue, ownerType }, risk, outcome, loot, xp, createdAt, isRevenge, canRevenge }`.

### `POST /heists/:heistId/revenge` — owner (defender)

`202` with `isRevenge: true`. Original defender only, within 24 h, once per heist, consumes the daily budget, +10 %
loot (**UNRESOLVED E-6**).

### `GET /heists/:heistId/result` — owner

`{ outcome, loot, xp, breakdown: { attackerPower, defenderSecurity, crewSize, roll, modifiers[] }, seed, resolvedAt }`.

## 9. Defense view

### `GET /defense` — auth

`{ securityScore, maxSecurityScore, modules: [ { moduleId, level, maxLevel, upgradeCost, pointsPerLevel, maxed } ] }`.
Names match `securityScore`/`maxSecurityScore` from `src/domain/economy.ts` (formerly `src/state/rules.ts`), so the
Defense screen needs no reshaping.

## 10. Leaderboard

### `GET /leaderboard` — auth

Query: `scope=global|nearby`, `cursor`, `limit` (default 20, max 50). `nearby` is documented as ±2 museum levels around
the caller, ordered by score — **proposal, UNRESOLVED E-14**: the ±2 window is not an approved requirement yet and no
replacement range is fixed (`global` is unaffected).

```jsonc
{
  "data": [ { "rank": 1, "museumId": "…", "ownerType": "USER", "name": "VelvetRook", "museumName": "Hall of Hums", "score": 482300, "monogram": "VR", "hue": 288, "isPlayer": false } ],
  "meta": { "season": { "code": "S0", "endsAt": 1767592000000 }, "playerRank": 128, "nextCursor": "…", "computedAt": 1765000000000 }
}
```

Scores come from `SeasonScore` with a Redis sorted-set cache. NPC rows are included with `ownerType: "NPC"` so the client
can badge them (**resolved W-2**). `isPlayer` is true for the caller's own row. Live mode is authoritative: the
`LEADERBOARD_SEED` fallback is only used until a season has enough real scores. The provisional score formula mirrors the
local one (`totalCollected + museumLevel × 1500`) and is defined in ECONOMY §11.

### `GET /leaderboard/me` — auth

`{ rank, score, percentile, season }`, or `204` when unranked.

## 11. World statistics

### `GET /world/stats` — public

```jsonc
{
  "data": { "onlineReal": 412, "activeNpcs": 1180, "population": 21544, "dauReal": 3100, "mauReal": 18400, "events": [ { "id": "…", "kind": "HEIST_MILESTONE", "text": "1M coins raided today", "createdAt": 1764999900000 } ] },
  "meta": { "serverTime": 1765000000000, "stale": false, "cachedSeconds": 5 }
}
```

`population` = registered real users + active NPCs; `activeNpcs` counts NPCs with `isActive = true` and a museum that
is currently targetable (not merely seeded). `dauReal`/`mauReal` come from `UserActivityDay`, never from sockets, and
never include NPCs. A 5-second cache is used; when Redis is unavailable the endpoint still answers from the DB and sets
`meta.stale` true. Public so the world view works pre-login.

### `GET /world/events` — auth

Cursor page of recent events (max 20, kept 24 h in Redis).

## 12. Quests and achievements

### `GET /quests` — auth

`200` `{ data: [ { id, code, title, description, metric, progress, targetValue, status, rewardCoins, rewardGems, rewardXp, endsAt } ] }`
for active quests only; progress is server-derived.

### `POST /quests/:questId/claim` — auth

`Idempotency-Key` required. `200` patch plus the reward ledger row. Errors `404`, `409` not completed,
`409 ALREADY_CLAIMED`.

### `GET /achievements` — auth

`200` list with `progress`, `targetValue`, `unlockedAt`, `claimedAt`; secret achievements hide `title` until unlocked.

### `POST /achievements/:achievementId/claim` — auth

Same contract as quest claims.

## 13. Notifications

### `GET /notifications` — auth

Cursor page of `{ id, kind, title, body, readAt, createdAt }`.

### `POST /notifications/read` — auth

Body `{ ids: string[] }` (max 50), `204`.

## 14. Realtime events

Namespace `/rt`, authenticated in the handshake from `mh_sid`. The client emits only `subscribe` with a screen hint.

| Event | Room | Throttle | Payload |
| --- | --- | --- | --- |
| `world:stats` | `world` | 5 s | same shape as `GET /world/stats` `data` |
| `world:event` | `world` | 1 / min | `{ id, kind, text, createdAt }` |
| `museum:update` | `user:{id}` | 5 s | `{ stateVersion, pendingIncome, storageLimit, incomePerSecond, wallet }` |
| `heist:incoming` | `user:{defenderId}` | per event | `{ heistId, attacker, expectedLootMax, resolveAt }` — `attacker` carries `ownerType`, so P10 needs no new event |
| `heist:resolved` | attacker and defender | per event | `{ heistId, role, outcome, loot, xp, resolveAt }` |
| `heist:progress` | `user:{attackerId}` | 10 s | `{ heistId, secondsLeft }` |
| `leaderboard:update` | `season:{id}#top` | 30 s | `{ top: LeaderboardRow[] }` |
| `quest:progress` | `user:{id}` | 5 s | `{ questId, progress, status }` |
| `achievement:unlocked` | `user:{id}` | per event | `{ achievementId, title, isSecret }` |
| `wallet:update` | `user:{id}` | 5 s | `{ coins, gems, reason }` |
| `session:expired` | `user:{id}` | per event | `{ reason }` |

Rules: never leak another player's wallet; NPC ticks only emit when they touch the recipient; every patch carries
`stateVersion` so the client can drop stale frames.

## 15. Frontend compatibility mapping

The client becomes **async**: `GameRepository` gains `loadCached()`, `hydrate()` and `push()`, `collect`/`upgrade*`
return promises, and `GameProvider` installs the server snapshot after an awaited bootstrap. Screens keep their props.

| Frontend need | Endpoint |
| --- | --- |
| `gameRepository.load()` boot | `GET /auth/me` → `POST /auth/telegram` (or `/auth/dev`) → `GET /me/bootstrap` |
| `loadCached()` fast paint | bootstrap payload cached in `localStorage`, replaced by the network result |
| `hydrate` action | bootstrap `data` verbatim, including `version`, `screen`, `selectedExhibitId`, `hasCollected` |
| `collect` (now async) | `POST /museum/collect`, resolves with the patch |
| `upgradeExhibit` (now async) | `POST /museum/exhibits/:id/upgrade` |
| `upgradeDefense` (now async) | `POST /museum/defenses/:id/upgrade` |
| `ExhibitCard` price/income | bootstrap `exhibits` |
| `CollectionScreen` catalogue list | `GET /catalogue/exhibits` |
| `LeaderboardScreen` rows | `GET /leaderboard` (`rank`, `name`, `museumName`, `score`, `monogram`, `hue`, `isPlayer`) |
| `HeistsScreen` cards | `GET /heists/targets` (`risk`, `lootPreview`, `durationMinutes` as the resolution ETA, `crewSize` as the recommended crew, `ownerType`); the global `cooldownSeconds` for a countdown comes from `GET /heists/limits`, not from the card |
| `world` stats widget (future) | `GET /world/stats`, `world:stats` |
| `resetGame` | dev-only `POST /me/reset` (UNRESOLVED A-4) |

`gems` is displayed but never earned in the MVP. If live mode is unreachable the client keeps mock mode; a failed
mutation rolls its optimistic update back.

## 16. Security and transport

- TLS terminates at the proxy; the API trusts `X-Forwarded-*` only when `TRUST_PROXY=true`.
- Cookies: `Secure` per `COOKIE_SECURE`, `SameSite` per `COOKIE_SAMESITE` (`none` in production, `lax` locally),
  `HttpOnly` on `mh_sid` only, `Path=/`, 30-day `Max-Age`.
- CSRF: `mh_csrf` cookie is the only token source (readable by design) and must equal `X-MH-CSRF` on non-GET; `Origin`
  is allowlisted from `WEB_ORIGIN`. `mh_csrf` is re-set whenever the session is issued or rotated, and any response
  body that carries session data carries `expiresAt` only.
- Responses carry `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store` on
  authenticated reads, `X-Frame-Options` unset (the Mini App is framed).
- CORS allows exactly `WEB_ORIGIN` with credentials and the `X-MH-CSRF`/`Idempotency-Key`/`If-Match` headers.
- Socket handshake accepts `mh_sid`; a socket session is re-validated every 60 s.
- Nothing sensitive in errors: no SQL, no token, no `initData`; `requestId` is returned for correlation.
- Rate limits come from `RATE_LIMIT_*`; Redis holds counters, with an in-memory fallback per instance. Losing Redis
  weakens limiting but never blocks a request.

## 17. Open API decisions

| Id | Type | Statement |
| --- | --- | --- |
| A-1 | ASSUMPTION | Public `/world/stats` is acceptable for the first release |
| A-2 | UNRESOLVED | Whether museum visits look up players by id or by `@username` |
| A-3 | UNRESOLVED | Display-name rename cooldown length |
| A-4 | UNRESOLVED | Keep a development reset endpoint or drop it |
| A-6 | RESOLVED | `auth_date` freshness window is `TELEGRAM_AUTH_MAX_AGE`, default 24 h |
| A-6a | RESOLVED | `POST /auth/dev` exists and is refused in production |
| B-1 | RESOLVED | `mh_csrf` cookie is the single CSRF token source; no body repeats it |
| B-2 | RESOLVED | `GameConfig` is internal in the MVP: no player-facing endpoint, values reach clients only through payloads |
| E-13 | UNRESOLVED | Exact `risk` thresholds for the power ratio band |
| E-14 | UNRESOLVED | Leaderboard `nearby` window (current text says ±2 museum levels; unapproved) |
| E-15 | UNRESOLVED | How the server derives a target's `durationMinutes` |
| E-16 | UNRESOLVED | Crew selection rule, tie-breaking, the `6` cap and the recommended `crewSize` |
| E-17 | UNRESOLVED | Loot-formula terms for the §13 `modifiers` (prestige difference, protection lapse) |
| W-1 | RESOLVED | Live leaderboard is authoritative; the seed is a fallback only |
| W-2 | RESOLVED | NPC rows use `ownerType: "NPC"` and are never masked as users |