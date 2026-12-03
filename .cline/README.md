# Project skills (`.cline/skills`)

Cline loads workspace skills from `.cline/skills/<name>/SKILL.md` on demand. Everything here is
project-scoped; nothing is installed globally.

## Instruction precedence

1. `docs/` — approved architecture, schema, API and economy decisions.
2. Existing code and conventions.
3. `museum-heist-*` skills (this repo).
4. Upstream technology skills.
5. General advice.

When an upstream skill disagrees with the project, adapt the recipe, do not change the architecture.

## Project skills

| Skill | Purpose |
| --- | --- |
| `museum-heist-architecture` | Stack, layering, doc map, MVP scope guard |
| `museum-heist-economy` | Invariants, lock order, idempotency, ledger |
| `museum-heist-multiplayer` | Heist lifecycle, Socket.IO contract, throttles |
| `museum-heist-bullmq` | Queues, post-commit enqueue, retries, DLQ |
| `museum-heist-security` | initData HMAC, sessions, DEV_AUTH, hardening |

## Upstream skills and provenance

Fetched 2026-03-12 from each repository's default branch, skill directories only.

| Skill | Source | Notes |
| --- | --- | --- |
| `telegram-mini-apps` | `BejeweledMe/codex-pro-agent-skills` → `skills/telegram-mini-apps` | Adopted: project uses the raw WebApp API, not `@tma.js` |
| `nestjs`, `nestjs-feature`, `nestjs-auth`, `nestjs-testing` | `nestjs/agent-skills` → `plugins/nestjs/skills/*` | Written for Nest 12 / Node 20; new backend only, no conflict with the current frontend |
| `prisma-orm-setup`, `prisma-postgres-setup`, `prisma-client-api` | `prisma/skills` → repository root skills | `prisma-orm-setup` owns the version choice; `prisma-postgres` was skipped (deprecated alias) |
| `supabase-postgres-best-practices` | `supabase/agent-skills` → `skills/supabase-postgres-best-practices` | Postgres 16 guidance; RLS advice applies only if RLS is adopted, auth is app-level |
| `redis-core`, `redis-connections`, `redis-security`, `redis-observability` | `redis/agent-skills` → `skills/redis-*` | Redis 7; Redis stays a soft dependency |
| `test-driven-development`, `writing-plans` | `obra/superpowers` → `skills/*` | Sibling `superpowers:*` skills are not installed and are referenced by name |
| `review-team` | `cline/skills` → `skills/review-team` | Launch reviewers as subagents; `reviewers/` must stay next to `SKILL.md` |

## Known adaptations

- **Prisma:** new setup may default to Prisma 8; the project pins Postgres 16 in Docker Compose, so
  use the compose database and `DATABASE_URL`, not a Prisma Postgres service, unless asked.
- **NestJS auth:** `nestjs-auth` centres on `@nestjs/authentication`. Telegram initData validation,
  opaque cookie sessions and CSRF are project-specific — see `museum-heist-security`.
- **Redis:** queue defaults, key prefixes and TTLs come from `docs/BACKEND_ARCHITECTURE.md` §11.
- **Postgres:** the global lock order (`museum-heist-economy`) overrides generic locking advice.
- **TDD:** the frontend currently has no test runner; add tests where a runner exists and keep the
  existing smoke suite green.

## Known gaps

- **NestJS cross-links:** upstream `nestjs` and `nestjs-auth` link `references/structure.md` and
  `references/http.md`, which live in `nestjs-feature`. Both are present as pointer files so the links
  resolve; edit the `nestjs-feature` copy, not the pointer.
- **Prisma upgrades:** `prisma-orm-setup` hands major upgrades to `prisma-postgres-upgrade` /
  `prisma-mongodb-upgrade`, which are not installed. There is no Prisma schema yet; add them only if a
  major Prisma upgrade is actually planned.
- **Superpowers siblings:** `test-driven-development` and `writing-plans` reference other
  `superpowers:*` skills (`subagent-driven-development`, `executing-plans`, `verification-before-completion`).
  Treat those as named checklists; they are not local files.
- **Review team:** it launches reviewer subagents. If subagents are unavailable, run the reviewer
  prompts inline one after another instead of in parallel.

## Activation

Open the Skills menu (scale icon, bottom of the Cline panel → **Skills** tab) and confirm the entries
are listed. Trigger a skill with `/` or let it auto-load from its description. Disable any skill that
turns out to be noisy instead of editing its instructions.
