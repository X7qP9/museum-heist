---
name: museum-heist-economy
description: Museum Heist economy rules for any code that moves coins, gems, income or loot. Use when implementing or reviewing collect, purchase, upgrade, unlock, accrual, heist loot, ledger rows, idempotency or transaction boundaries. Covers the invariants, the global lock order, non-negative balances, floors and anti-double-pay.
---

# Museum Heist economy

Contract: `docs/ECONOMY_SPECIFICATION.md`; tables and constraints: `docs/DATABASE_SCHEMA.md` §6–§8.
Formulas already exist client-side in `src/domain/economy.ts`; mirror them in `packages/domain` —
do not re-derive them.

## Invariants (never violate)

1. `Wallet.coins >= 0` and `Wallet.gems >= 0` at every commit, backed by `CHECK` constraints.
2. `Museum.pendingMicro >= 0`.
3. Every wallet mutation produces exactly one `WalletTransaction` row with `balanceAfter`.
4. Ledger rows are append-only; corrections are `COMPENSATION` rows.
5. `balanceAfter` chains: previous `balanceAfter` + `deltaCoins`.
6. The client sends intent and an idempotency key, never a price, rate, cap, reward or balance.
7. One idempotency key produces one effect.
8. Accrual is clamped by wall-clock time *and* by storage cap.
9. Loot never pushes a defender below zero and never exceeds their balance.
10. Leaderboard score is monotonic within a season.
11. Every delta is floored: `delta = max(0, rawDelta)`.
12. Exactly one authoritative price source per action: `Exhibit.purchaseCost` for purchases, the
    canonical formulas for upgrades.

Violating 1–5 is a release blocker.

## Every mutation is one transaction

Order of operations: idempotency lookup → lock → accrue to now (capped) → recompute price/cap server
side → check balance and limits → write wallet + museum + ledger → commit → emit.

- Write the `IdempotencyKey` row inside the same transaction as the effect; a crash leaves neither.
- Replay returns the stored status and body with `Idempotent-Replay: true`; a body-hash mismatch is
  `409 IDEMPOTENCY_CONFLICT`. Keys are unique per `(userId, route, key)`, kept 24 h.
- Rejected checks write nothing: `409` for a state conflict, `422` for an invalid amount.
- `wallet.version` and `Museum.version` increment in the same statement as the balance change.
- Statement timeout 3 s, transaction timeout 5 s, one retry on `40001`/`40P01` including the fee.

## Global lock order (one order, every path)

```
1. UserActivityDay  (caller's row, then defender's)
2. wallets          (ascending userId)
3. museums          (ascending museumId)
4. MuseumExhibit    (ascending id, per locked museum)
5. MuseumDefense    (ascending id, per locked museum)
6. heists           (insert, or the single row being resolved — last)
```

Never re-acquire an earlier class later in the same transaction. Multi-user steps sort both sides
by `userId`/`museumId` ascending. Heist creation locks activity → attacker wallet → museums (ascending)
and re-reads budget, cooldown and protection under the locks. Resolution reuses the same order.

- `READ COMMITTED` with explicit `SELECT … FOR UPDATE`; no `SERIALIZABLE`.
- `UPDATE … WHERE status = 'PENDING'` is the single-winner claim.
- Redis `lock:wallet:{id}` is a fast-fail guard only; the row lock is the guarantee.

## Ledger

- `WalletTransaction` carries `refType`/`refId` and a `metadata` JSONB of calculation inputs.
- Loot is unique per `(refId, kind, userId)` via a partial unique index `WHERE refType = 'HEIST'`;
  collect/purchase/upgrade may legitimately repeat.
- `HEIST_LOSS` cannot exceed the balance at debit time.
- An integrity job re-derives balances from the ledger; drift raises an alert.

## NPC and heist economy

- NPCs have no wallet and, in the MVP, only defend. Loot taken from a player lands in the NPC
  museum's `pendingMicro`.
- Crew fee is debited in the create transaction; a failed check costs nothing.
- `HeistResult` is unique per heist.

## Tests to keep green

Cover floors, cap clamping, idempotent replay, conflict on hash mismatch, concurrent double-collect,
double-resolve and NPC raid down to zero (`docs/ECONOMY_SPECIFICATION.md` §15). Write the failing test
first (`test-driven-development`).
