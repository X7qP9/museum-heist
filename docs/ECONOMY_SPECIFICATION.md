# Museum Heist — Economy Specification

| Item | Value |
| --- | --- |
| Authority | Server only; the client renders what it receives |
| Storage unit | integer micro-coins, `1 coin = 1_000 µc` (**ASSUMPTION E-1**) |
| Status | Design only — formulas not implemented |
| Basis | `src/domain/economy.ts` (was `src/state/rules.ts` at the baseline commit), `src/data/exhibits.ts`, `src/data/rarities.ts`, `src/data/defenses.ts` |

---

## 1. Invariants

1. `Wallet.coins ≥ 0` and `Wallet.gems ≥ 0` at every commit; enforced by `CHECK` constraints.
2. `Museum.pendingMicro ≥ 0`.
3. Every wallet mutation has exactly one `WalletTransaction` row with `balanceAfter`.
4. A ledger row is never updated or deleted.
5. `balanceAfter` of a row equals the previous `balanceAfter` plus `deltaCoins` for that wallet (chain integrity).
6. The client never supplies a price, rate, cap, reward or balance.
7. The same idempotency key produces one effect.
8. Offline accrual is clamped by wall-clock time *and* by storage cap.
9. Loot never pushes a defender below 0; a raid cannot debit more than the defender holds.
10. Leaderboard score is monotonic within a season (it never decreases from shop spending).
11. Every computed delta, loot and reward is floored at 0 before it is applied — no negative payout exists.
12. There is exactly one authoritative price source per action: `Exhibit.purchaseCost` for purchases, the canonical
    formulas for upgrades.
13. NPCs hold no wallet; only real users have `Wallet` rows.

Violations of 1–5 are release blockers; 11–13 are verified by the tests in §15.

## 2. Canonical formulas

These are transcriptions of the shipped frontend. Server and client must produce identical values; the parity test
in §15 is mandatory.

| Quantity | Formula | Source |
| --- | --- | --- |
| Exhibit income (µc/s) | `round(baseIncomeMicro × rarityMultiplier × level)` | `exhibitIncome()` |
| Museum income (µc/s) | `Σ` income of every owned exhibit | `incomePerSecond()` |
| Storage cap (µc) | `max(75_000, incomePerSecond × storageSeconds)` | `storageCap()` |
| Exhibit upgrade cost | `round(upgradeBaseCost × level^1.42)` | `upgradeCost()` |
| Defense upgrade cost | `round(baseCost × level^1.5)` | `defenseUpgradeCost()` |
| Security score | `Σ level × pointsPerLevel` | `securityScore()` |
| Max security score | `Σ maxLevel × pointsPerLevel` | `maxSecurityScore()` |
| Leaderboard score | `totalCollected + museumLevel × 1500` (provisional) | `LeaderboardScreen` |
| Vault floor for collection | `floor(pendingMicro)` in whole coins | `collect` action |

Rounding is half-up on integers, identical to JS `Math.round`. The client computes with `number` and the server with
`bigint`; the parity test asserts equality across ±0.05 % for 1 000 random catalogue states.

Purchase price is the exception: there is no runtime formula in `src/domain/economy.ts` (nor in its predecessor
`src/state/rules.ts`), so it is a stored `Exhibit.purchaseCost` (see §6) and the parity test only checks that both sides
read the same column.

`rarityMultiplier` values: common 1.0, uncommon 1.2, rare 1.5, epic 1.9, legendary 2.6.

## 3. Faucets and sinks

| Faucet | Rate |
| --- | --- |
| Passive income | per second, capped by vault |
| Heist loot | per successful raid, capped (§9) |
| Quest and achievement rewards | fixed per catalogue entry |
| Admin compensation | manual, ledger `COMPENSATION` |

| Sink | Rate |
| --- | --- |
| Exhibit purchase | one-off |
| Exhibit upgrade | geometric, `level^1.42` |
| Defense upgrade | geometric, `level^1.5` |
| Crew fee | per raid (**UNRESOLVED E-5**) |
| Loot loss to raiders | percentage of vault plus wallet (§9) |

Gems are currently a display-only premium currency; no faucet exists in the prototype (UNRESOLVED E-2).

## 4. Accrual

Accrual is lazy and idempotent per museum:

```
elapsed  = max(0, min(now - museum.lastAccruedAt, OFFLINE_CAP_SECONDS))
capacity = max(0, storageCap(museum))
gained   = max(0, min(incomePerSecond(museum) × elapsed, capacity - museum.pendingMicro))
museum.pendingMicro   = max(0, museum.pendingMicro + gained)
museum.lastAccruedAt   = now
```

Rules:

- `OFFLINE_CAP_SECONDS = 43_200` (12 h) — **UNRESOLVED E-7**. It is an absolute wall-clock clamp even when the vault has
  room.
- The frontend's 3 600 s tick clamp is *not* the backend limit; it only shapes local animation.
- Accrual runs: on bootstrap, on collect, on upgrade, before any valuation used by a raid, and by the
  `economy.accrue` sweep for museums touched in the last 24 h.
- A museum whose income is 0 accrues nothing and keeps its timestamp.
- Wall clock is the server clock; rows store `lastAccruedAt` in UTC.

## 5. Collection

- Amount = `floor(pendingMicro)`; fractions stay in the vault (`pendingMicro % 1000`).
- Amount 0 → `409 INSUFFICIENT_FUNDS` and no ledger row.
- One transaction: accrue → check → credit wallet → decrement vault → `COLLECT_INCOME` row.
- Rate limited to 30 / min per user to blunt botting; the vault cap makes higher rates pointless.

## 6. Purchase and upgrade pricing

**One price source: `Exhibit.purchaseCost`.** It is a catalogue column, not a runtime formula, so API, UI and ledger
agents always read the same number. The seed value was derived once as
`baseIncomeMicro × 60 × rarityMultiplier × (1 + 0.08 × (museum.level − 1))` (resolved E-4) — roughly one minute of that
exhibit's level-1 income — and is then frozen per exhibit. Changing it is a data migration, never a code path, and it
never scales silently with level.

- Upgrade prices keep their canonical formulas (§2) because they are level-dependent by design.
- Unlock: `museum.level ≥ Exhibit.unlockLevel`, the slot is free and within `slotCount`.
- Exhibit upgrade is capped at `Exhibit.maxLevel` (`422 MAX_LEVEL_REACHED`), defense upgrade at `Defense.maxLevel`.
- Every price is recomputed server-side inside the lock from catalogue rows; the client only displays it and cannot
  send one.
- Purchases check `wallet.coins >= price` under the wallet lock and debit exactly that price; a positive price can
  therefore never underflow the balance.

## 7. Transactions and lock ordering

**One global lock order, used by every path that touches more than one row.** Deadlock freedom rests on acquiring in
this order and never re-acquiring an earlier class later in the same transaction:

```
1. UserActivityDay            (the caller's row, then the defender's)
2. wallets                    (ascending userId)
3. museums                    (ascending museumId)
4. MuseumExhibit rows of each locked museum (ascending id)
5. MuseumDefense rows of each locked museum (ascending id)
6. heists                     (insert or the single row being resolved, last)
```

- Multi-user steps sort both sides deterministically: the lower `userId` first, then the higher.
- **Heist creation is one transaction in that order**: lock the actor's activity row → lock the attacker wallet → lock
  the attacker museum and the target museum in ascending id order → re-read budgets, cooldown, protection and the
  target's state → derive loot bounds → debit the crew fee → insert the `Heist` → insert the idempotency row → commit →
  enqueue. The job is only enqueued after commit, so a rollback never leaves an orphan.
- **Resolution** reuses the same order (activity rows, wallets, museums, heists-by-id) even though it needs no budget
  row, so create and resolve can never cross.
- Upgrade and purchase lock only classes 2–5 for a single museum, in the same relative order.
- Isolation: `READ COMMITTED` with explicit `SELECT ... FOR UPDATE`; `SERIALIZABLE` is not required because every read
  that feeds a write is locked. An `UPDATE` guarded by `status = 'PENDING'` is the single-winner claim.
- Statement timeout 3 s, transaction timeout 5 s, retry once on `40001`/`40P01` (the whole unit, including the fee).
- Redis `lock:wallet:{id}` is a fast-fail guard only; correctness rests on the row lock.
- Any exception rolls back the whole unit, including the fee, the ledger rows and the idempotency record.
- `wallet.version` / `Museum.version` increment inside the same statement as the balance or vault change, so realtime
  patches can never advertise a version that does not include the mutation.

## 8. Ledger and idempotency

`WalletTransaction` is the audit trail and the only sanctioned way to move value. Fields `refType`/`refId` link to the
cause; `metadata` carries the calculation inputs for support and auditing. The ledger's per-request dedupe column is
`idempotencyKey`, unique per user (DATABASE §7).

- Loot is guarded by a **partial** unique index `ON (refId, kind, userId) WHERE refType = 'HEIST'`, so it is paid at
  most once per heist and side while non-heist causes (collect, purchase, upgrade) can legitimately repeat. There is no
  blanket `(refId, kind, userId)` uniqueness.
- `IdempotencyKey` is unique on `(userId, route, key)` — the same key may be reused for a different endpoint — and
  stores the request hash, status and response for 24 h (API §1.2).
- The key row is written **in the same transaction** as the effect. A crash leaves neither.
- Replay returns the stored payload and does not re-run logic; a hash mismatch is `409 IDEMPOTENCY_CONFLICT`.
- `metadata` is JSONB with the inputs (prices, levels, ratio, seed ref) but never a client-supplied number.
- Every delta is floored at zero: `delta = max(0, rawDelta)`. A `HEIST_LOSS` also cannot exceed the wallet balance at
  debit time, and wallets carry `CHECK (coins >= 0 AND gems >= 0)` (**resolved E-12**).
- A repair path may only add a `COMPENSATION` row, never edit history.

## 9. Heist economy

### 9.1 Attack limits

| Rule | Value | Note |
| --- | --- | --- |
| Daily attacks per real player | 5, reset 00:00 UTC | **UNRESOLVED E-5**, stored as `UserActivityDay.attacksUsed` |
| Global per-attacker cooldown between attacks | 1 800 s | **UNRESOLVED E-5**, independent of `durationMinutes` |
| Active outgoing raid | 1 | partial unique index |
| Active incoming raid per defender | 1 | prevents stacked loot races |
| Revenge | 1 per heist, within 24 h | bypasses the cooldown, not the daily budget |
| Beginner protection | first 72 h **or** until `museum.level ≥ 5` | **UNRESOLVED E-8**, `protectedUntil` column |

NPC targets obey exactly these limits; because NPCs never attack, there is no NPC-side budget in the MVP.

The cooldown is **per attacker, not per target**: one `ATTACK_COOLDOWN_SECONDS` wait applies between any two attacks
whatever the target. A target's `durationMinutes` (how long the raid itself runs before resolution, API §8) is a
separate quantity and is not a cooldown; how it is derived is **UNRESOLVED E-15**.

`UserActivityDay.attacksUsed` is incremented inside the creation transaction, after all checks pass, so a rejected raid
never burns budget and a rolled-back transaction restores it. Revenge consumes the same counter.

### 9.2 Loot derivation

```
power      = Σ over crew exhibits: (level × rarityMultiplier × 10)
security   = securityScore(defender) + museumLevel(defender) × 25
ratio      = power / max(1, power + security)        // 0..1, never NaN
base       = max(0, vaultSnapshot) × LOOT_VAULT_SHARE        // LOOT_VAULT_SHARE = 0.12
walletPart = max(0, wallet.coins) × LOOT_WALLET_SHARE        // LOOT_WALLET_SHARE = 0.03
roll       = deterministic(seed, 0..1)
loot       = floor((base + walletPart) × (0.5 + 0.5 × ratio) × (0.9 + 0.2 × roll))
loot       = max(0, loot)
loot       = min(loot, wallet.coins + pendingCoins - RESERVE)   // RESERVE = 100 coins
loot       = max(0, loot)                            // defender may sit below RESERVE
cap        = expectedLootMaxMicro / 1000           // bounds fixed at creation
loot       = min(loot, cap)
```

All quantities in this block are whole coins; the result is converted to micro-coins exactly once at write time.

Crew definition — only the pieces the documents already fix:

- `crewSize` (sent by the client, `1..6`, API §8) is the number of the attacker's own exhibits counted in `power`; it is
  persisted on the heist and recorded in the breakdown.
- The server chooses the exhibits; the client never names them.
- Still open (**UNRESOLVED E-16**): the selection rule, tie-breaking, whether `6` is a final cap, and how the target list
  derives its recommended `crewSize`. No threshold, fee or reward value is fixed by this section.

Outcome bands: `SUCCESS` when `ratio × (0.9 + 0.2 × roll) ≥ 0.55`, `PARTIAL` in `[0.35, 0.55)`, otherwise `FAILURE`.
Failure still pays `floor(0.2 × loot)`, floored at 0 (**UNRESOLVED E-9**).

- The seed is 32 random bytes persisted before resolution; resolution is a pure function of persisted values plus
  the seed, so replays and audits reproduce it.
- The defender's vault and wallet are locked and re-accrued before the debit; the snapshot recorded at creation is used
  for the base, but the debit is clamped to what actually exists, and the split between vault and wallet never overdraws
  either.
- `expectedLootMin/Max` are written at creation, so a client-visible range always brackets the eventual result and the
  target cannot inflate it afterwards.
- Crew fee is charged **inside the creation transaction** after every check passes, and is not refunded on failure.
- XP: `SUCCESS 25`, `PARTIAL 12`, `FAILURE 5`; the defender gains `10` for surviving a `SUCCESS`
  (**UNRESOLVED E-10**). XP is floored at 0 and never negative.
- Level and XP are cosmetic until the roadmap's progression phase; they never gate income.

### 9.3 Anti-double-pay

1. Status guard `PENDING → RESOLVING` (single winner).
2. `HeistResult` unique per heist.
3. Loot ledger rows uniquely indexed per `(refId, kind, userId)` with a partial `WHERE refType='HEIST'` predicate.
4. Wallet debit recomputed, never taken from the client or from a stale snapshot.

## 10. NPC economy

- **MVP: NPCs are targets only.** They never attack real players, so an NPC's economy is entirely inbound —
  `vaultSnapshot` for the attacker's formula plus the debit when they are raided. No NPC-side budget or ledger exists.
- Because NPCs never attack, the "NPC raid is fee-free" rule only matters in a later phase; it is a **proposal**, not an
  approved value, and it is kept here so the decision is not lost.
- Reserved for the P10 NPC-attacker phase and therefore unused in the MVP: `Heist.attackerNpcId` (always `NULL`, pinned
  by the `heist_attacker_is_user_mvp` CHECK), `NpcProfile.attacks`, `HeistOutcome` reuse for NPC side, and the NPC budget
  rule. None of them may be switched on before that phase.
- NPC museums accrue income with the same formula and are excluded from real money-supply reporting.
- NPCs have no wallet; loot taken from a player lands in the NPC museum's `pendingMicro`, so its visible vault stays
  plausible (resolved S-3). An NPC raided down to nothing simply stops being worth raiding.
- NPC difficulty bands scale exhibit levels and defenses deterministically, so a band always presents a similar power
  band to attackers.
- An NPC that is raided gains `lastRaidAt` and honours the same per-attacker cooldown as a player target.
- NPC creation never mints wallets; retirement keeps the museum for history and sets `isActive = false`, which removes
  it from target selection.
- **Future NPC-attacker phase** adds no column: insert `Heist` rows with `attackerNpcId` set, drop the
  `heist_attacker_is_user_mvp` CHECK, resolve through the same service and credit the NPC through `pendingMicro`. Only the
  budget/burn-rate tuning is new.

## 11. Leaderboard scoring

Provisional: `score = totalCollected + museumLevel × 1500` (**UNRESOLVED E-11**), matching the local prototype so the
existing UI is meaningful on day one.

- Updated on each collect and each level change; stored in `SeasonScore`, mirrored to a Redis sorted set.
- Monotonic within a season; shop spending does not reduce it.
- Season length 28 days, one active season at a time (**UNRESOLVED E-11**).
- NPCs are ranked in the same season with the same formula but keep `ownerType = NPC`, so real and NPC ranks are
  countable separately and the UI can badge them.

## 12. Balancing knobs

All in one config module, seeded into `GameConfig` rows so they can change without a deploy and are read once per
operation (not per row). `GameConfig` is **internal in the MVP** (`key`/`value` strings): no player endpoint reads or
writes it, values reach clients only through the payloads that already carry them, and administrative mutation is
out of scope (API §17, B-2).

| Knob | Default |
| --- | --- |
| `OFFLINE_CAP_SECONDS` | 43 200 |
| `DAILY_ATTACKS` | 5 |
| `ATTACK_COOLDOWN_SECONDS` | 1 800 |
| `LOOT_VAULT_SHARE` | 0.12 |
| `LOOT_WALLET_SHARE` | 0.03 |
| `LOOT_RESERVE_COINS` | 100 |
| `BEGINNER_PROTECTION_HOURS` | 72 |
| `REVENGE_WINDOW_HOURS` | 24 |
| `REVENGE_LOOT_BONUS` | 0.10 |
| `CREW_FEE_PER_MEMBER` | 25 |
| `SEASON_DAYS` | 28 |

## 13. Raid resolution contract (no algorithm implementation)

**Inputs** (all read inside the resolution transaction, all server-side):

| Input | Source |
| --- | --- |
| `heistId` | job payload |
| `seed` | `Heist.seed`, persisted at creation |
| `crewSize` | `Heist.crewSize` |
| `attackerPower` | `Heist.attackerPower`, computed from the crew's exhibit levels and rarities at creation |
| `defenderSecurity` | recomputed `securityScore` of the defender museum |
| `vaultSnapshotMicro` | `Heist.vaultSnapshotMicro` |
| `defenderBalance` | locked `Wallet.coins` plus current `pendingMicro` |
| `modifiers` | revenge flag, prestige difference, beginner-protection lapse |
| `config` | loot shares, reserve, outcome bands (§12) |

`modifiers` are read and recorded, but §9.2 currently has no term for them: the prestige-difference and
protection-lapse effects are **UNRESOLVED (E-17)** and must not be assumed by an implementer.

**Outputs** (all written atomically):

| Output | Destination |
| --- | --- |
| `outcome` | `HeistResult.outcome` |
| `lootMicro` | `HeistResult.lootMicro`, `HEIST_LOOT_GAIN` / `HEIST_LOOT_LOSS` ledger rows |
| `xpGained` | `HeistResult.xpGained`, both players' XP |
| `breakdown` | `HeistResult.breakdown` (inputs, roll, band, caps) |
| `resolvedAt` | `Heist.resolvedAt` |
| side effects | quest progress, achievement checks, `lastRaidAt`, realtime events, outbox rows |

**Security requirements**

1. Deterministic: `f(inputs)` with no `random()` at resolve time.
2. Executed once: status guard plus `HeistResult` uniqueness.
3. Never trusts the client: crew, power and loot are recomputed or read from persisted snapshots.
4. Loot bounded by `expectedLootMin/Max`, floored at 0 and by the defender's actual balance minus reserve.
5. The attacker wallet and, when the defender is a user, the defender wallet are locked in ascending `userId` order;
   NPC targets have no wallet row.
6. Outcome and loot recorded before realtime emission, so a dropped socket cannot hide a result.
7. Breakdown stored, so support can re-derive any dispute.
8. The formula may change between releases only for `PENDING` heists; resolved results are immutable.

## 14. Exploit catalogue

| Attack | Mitigation |
| --- | --- |
| Repeated collect on a stale client | server accrual from `lastAccruedAt`; vault cannot double count |
| Upgrade spam with a forged price | price recomputed in the lock |
| Negative balance via two tabs | `FOR UPDATE` plus `CHECK` constraint |
| Double loot from a replayed job | status guard, unique result, unique loot index |
| Target switching after resolution | snapshots persisted at creation |
| Clock manipulation | server clock only; `OFFLINE_CAP_SECONDS` clamp |
| Idempotency-key collision farming | per-user-and-route scope plus body hash comparison |
| Quest claim twice | `claimedAt` guard, unique `(userId, questId, cycleKey)` |
| NPC inflation of leaderboard | NPC scores use the same formula, but real and NPC rows are tagged |
| Two pricing sources drifting | single `Exhibit.purchaseCost` column, no runtime scaling |
| Reward underflow on an empty vault | every delta floored at 0 and `CHECK (coins >= 0)` |
| Alt-account raid trading | per-attacker cooldown and daily budget; revengeless self-raids blocked |
| Deadlock storm | fixed global lock order, retry once |

## 15. Telemetry and tests

- Metrics: faucet/sink totals per hour, median wallet, Gini of real wallets, loot per raid, failure rate, `pendingMicro`
  saturation (share of museums at cap), NPC/real balance skew.
- Alerts: negative balance, ledger chain gap, faucet outflow > 2× the 7-day mean, loot > cap.
- Required tests
  1. Formula parity with `src/domain/economy.ts` (the former `src/state/rules.ts`) over 1 000 random states.
  2. Idempotency: identical key replays; different body conflicts.
  3. Concurrency: 20 parallel collects and a simultaneous raid preserve the ledger chain.
  4. Offline clamp: a 30-day gap credits exactly 12 h.
  5. Cap: income stops at `storageCap`.
  6. Loot: never exceeds balance minus reserve; failure pays `floor(0.2 × loot)`; empty defenders pay 0.
  7. NPC target raid cannot debit a real player twice and never creates a wallet row.
  8. Price authority: changing the formula constant does not move a stored `purchaseCost`.
- Property test: for any sequence of valid operations, `coins ≥ 0`, `pendingMicro ≥ 0` and `Σ deltas = final balance`.

## 16. Decisions and assumptions

| Id | Type | Statement |
| --- | --- | --- |
| E-1 | ASSUMPTION | Micro-coin storage |
| E-2 | UNRESOLVED | Gem faucets and sinks (none in the prototype beyond the starting balance) |
| E-4 | RESOLVED | `Exhibit.purchaseCost` is the single authoritative price; the old formula only seeded it |
| E-5 | UNRESOLVED | Daily attack budget 5, 1 800 s cooldown, crew fee 25 coins per member |
| E-6 | UNRESOLVED | Revenge +10 % loot, 24 h window |
| E-7 | UNRESOLVED | Offline cap 12 h |
| E-8 | UNRESOLVED | Beginner protection 72 h or museum level 5 |
| E-9 | UNRESOLVED | Partial and failure payouts (20 % on failure) |
| E-10 | UNRESOLVED | XP amounts and whether XP gates anything |
| E-11 | UNRESOLVED | Leaderboard score formula and 28-day seasons |
| E-12 | RESOLVED | All currency deltas, loot and rewards are floored at 0 and constrained at the DB |
| E-13 | UNRESOLVED | `risk` band thresholds for the target list |
| E-14 | UNRESOLVED | Leaderboard `nearby` window (text says ±2 museum levels; unapproved) |
| E-15 | UNRESOLVED | Derivation of a target's `durationMinutes` (distinct from the attack cooldown) |
| E-16 | UNRESOLVED | Crew selection, tie-breaking, the `6` cap and the recommended `crewSize` |
| E-17 | UNRESOLVED | How the §13 `modifiers` (prestige difference, protection lapse) enter the loot formula |