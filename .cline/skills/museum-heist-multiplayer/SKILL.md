---
name: museum-heist-multiplayer
description: Museum Heist heist lifecycle and realtime contract. Use when implementing or reviewing heist creation, async resolution, Socket.IO gateway, rooms, throttles, presence, payload shapes or reconnect/resume behaviour. Covers the 202 + resolveAt contract, the single-winner status guard and the rules that keep realtime frames consistent.
---

# Museum Heist multiplayer and realtime

Contract: `docs/BACKEND_ARCHITECTURE.md` §8–§10, events in `docs/API_SPECIFICATION.md` §14,
loot and limits in `docs/ECONOMY_SPECIFICATION.md` §9.

## Heists are asynchronous

The defender never has to be online. The attacker is always a real user in the MVP; NPCs only defend.

```
POST /v1/heists {targetMuseumId, crewSize} + Idempotency-Key
  → one transaction: re-check limits/protection/cooldown under locks,
    debit crew fee, INSERT Heist PENDING + seed + snapshots + resolveAt,
    INSERT idempotency row, COMMIT
  → enqueue heists.resolve with delay   (only after commit)
  → 202 {heistId, resolveAt, expectedLootRange}
```

- The seed is persisted before resolution and revealed in the result, so outcomes are auditable.
- A failed check means no fee and no job.
- The worker claims with `UPDATE heist SET status='RESOLVING' WHERE id=? AND status='PENDING'`;
  a duplicate job is a no-op.
- Resolution reuses the economy lock order and writes `HeistResult`, loot rows and quest progress in
  one transaction.
- One active outgoing heist per attacker; `GET /heists/limits` exposes the budget.
- A stuck `PENDING` heist is reconciled by a recovery job; the client shows "resolving".

## Socket.IO contract

Namespace `/rt`, authenticated from the session cookie during the handshake, heartbeat 25 s.
The client emits only `subscribe` with a screen hint.

| Room | Members | Events |
| --- | --- | --- |
| `user:{userId}` | session owner | `museum:update`, `wallet:update`, `heist:incoming`, `heist:resolved`, `heist:progress`, `quest:progress`, `achievement:unlocked`, `session:expired` |
| `world` | every authenticated socket | `world:stats`, `world:event` |
| `season:{seasonId}#top` | leaderboard screens | `leaderboard:update` |

Throttles: `museum:update` and `wallet:update` 5 s per user, `world:stats` 5 s globally,
`heist:progress` 10 s, `leaderboard:update` 30 s; the rest per event.

Rules:

- Every patch carries `stateVersion` so the client can drop stale frames.
- Never leak another player's wallet in a payload.
- NPC ticks only emit when they touch the recipient.
- Re-validate the session every 60 s and emit `session:expired` when it lapses; close the socket.
- A revoked session or deleted user ends the stream — authenticated sockets do not re-check by
  themselves (`nestjs-auth`).
- Publish through an outbox after commit; never emit before the transaction commits.
- Reconnect resumes by `stateVersion`, not by replaying the whole screen.

## Presence

`online:user` set plus `beat:{userId}` with a 60 s TTL. Presence is the only realtime feature that
genuinely stops when Redis is down; degrade silently rather than breaking reads and writes.
