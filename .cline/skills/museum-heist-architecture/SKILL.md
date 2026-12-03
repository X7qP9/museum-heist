---
name: museum-heist-architecture
description: Museum Heist project architecture and layering rules. Use when adding a backend module, a frontend feature, a package, or any cross-cutting change; when deciding where code belongs; when checking MVP scope; or when a GitHub skill's advice conflicts with this project. Covers the fixed stack, the dependency direction, server-authoritative state, and which docs to read before coding.
---

# Museum Heist architecture

Museum Heist is a Telegram Mini App idle game: React 18 + Vite frontend today, server-authoritative
backend next (NestJS, PostgreSQL 16, Prisma, Redis 7, BullMQ, Socket.IO, Zod). A local display copy
exists only to render; every persisted number is produced by the server.

## Instruction precedence

1. Approved architectural decisions recorded in `docs/` (this file summarises them).
2. Existing code and its conventions.
3. This skill and the other `museum-heist-*` skills.
4. Technology skills (`nestjs*`, `prisma*`, `redis-*`, `supabase-postgres-best-practices`, `telegram-mini-apps`).
5. General advice inside those skills.

Technology skills describe current APIs; when a recipe conflicts with a decision here, follow here and say so.
Never upgrade a dependency, swap a library, or add a technology to satisfy a skill.

## Read before you code

| Topic | Source |
| --- | --- |
| Topology, module map, request lifecycle, realtime | `docs/BACKEND_ARCHITECTURE.md` §3–§13 |
| Tables, invariants, indexes | `docs/DATABASE_SCHEMA.md` |
| Routes, status codes, events | `docs/API_SPECIFICATION.md` |
| Money, prices, locks, idempotency | `docs/ECONOMY_SPECIFICATION.md` (see `museum-heist-economy`) |
| Phase order and gates | `docs/IMPLEMENTATION_ROADMAP.md` |

The docs are the contract. If code and docs disagree, raise it instead of silently picking one.

## Frontend layering (current tree)

`components → state → domain/services → data/types`. Dependencies point one way only.

- `src/components/**` rendering only; no rules, no storage access.
- `src/state/**` reducer, provider, selectors, notifier contract. `GameProvider` receives a
  `Notifier` (`src/state/notifier.ts`) — it must not import `useToast`; `src/main.tsx` adapts UI.
- `src/domain/**` pure formulas; imports `@/data/*` and `@/types/game` only, never React or state.
- `src/services/**` storage/Telegram bridges; may import `@/types` only.
- No cycles between `components`, `state` and `services`. Keep files small and single-purpose.
- `src/services/telegram.ts` wraps `window.Telegram.WebApp` by hand. Do not introduce `@tma.js/*`
  without agreement; every call stays optional-guarded so plain browsers work.

## Backend shape (target)

- Monorepo: `apps/api`, `apps/worker` (same image and Prisma client, different bootstrap),
  `packages/contracts` (Zod), `packages/domain` (pure formulas).
- One module per feature; controllers do HTTP, services hold rules, repositories hold queries.
- `api` and `worker` share the domain package; neither imports the other.
- Everything validated at the edge with Zod schemas from `packages/contracts`.
- Config from the environment only, validated at startup; production refuses to boot without
  required variables or with `DEV_AUTH_ENABLED=true`.

## MVP scope guard

In scope: Telegram auth + DEV_AUTH, catalogue, museum reads, economy actions, heists against players
and NPC targets, realtime, progression, leaderboard.

Out of scope until P10: **NPCs attacking real players**, NPC budgets, gems/IAP, season UI. The schema
keeps `attackerNpcId` nullable so P10 needs no migration.

## Non-negotiables

- Money is integer micro-coins in `BigInt` (`1 coin = 1 000 µc`); never `Float`, never client numbers.
- State mutations are transactional and idempotent (see `museum-heist-economy`).
- Redis is a soft dependency: lose it and reads/writes still succeed.
- Prisma is the ORM; raw SQL is only for constraints, partial indexes and row locking that Prisma
  cannot express.

## Local development

`docker compose up` gives Postgres 16, Redis 7 and the Vite server with no tunnel, domain or Telegram
client. `pnpm seed:dev` supplies fixtures. A missing bot token only disables `POST /auth/telegram`.

## Related skills

`museum-heist-economy`, `museum-heist-multiplayer`, `museum-heist-bullmq`, `museum-heist-security`,
`nestjs`, `nestjs-feature`, `prisma-orm-setup`, `prisma-client-api`, `telegram-mini-apps`,
`supabase-postgres-best-practices`, `writing-plans`, `test-driven-development`.
