# Museum Heist — Database Schema

| Item | Value |
| --- | --- |
| Engine | PostgreSQL 16 |
| ORM | Prisma (schema-first, generated client) |
| Status | Design only — no migrations written |
| Companion docs | `BACKEND_ARCHITECTURE.md`, `API_SPECIFICATION.md`, `ECONOMY_SPECIFICATION.md` |

> Prisma expresses ~95 % of this schema. The ownership invariant, non-negative balances and the append-only
> ledger need raw SQL; those statements are listed in §2 and §8 and must live in a hand-written migration.
> Migrations follow expand/contract: add nullable columns and indexes first, backfill, then tighten with the
> constraints in §8. Every migration owns a matching down migration.

---

## 1. Conventions

| Topic | Rule |
| --- | --- |
| Primary keys | `String @id @default(uuid(7))` (time-ordered, index-friendly) |
| Timestamps | `DateTime` in UTC, `@db.Timestamptz(3)` |
| Money | `BigInt` **micro-coins**, `1 coin = 1_000 µc` (ASSUMPTION E-1). Never `Float` |
| Gems | `Int` (premium currency, no fractions) |
| Booleans | `Boolean @default(false)`, never nullable |
| Soft delete | `deletedAt DateTime?` on `User` only; everything else cascades |
| Naming | `snake_case` tables/columns via `@@map`/`@map`, `camelCase` fields |
| Enums | Postgres enums with `SCREAMING_SNAKE` values |
| JSON | `Json` only for opaque payloads (breakdowns, metadata), never queryable state |
| Indexing | Index every FK; every list endpoint has a covering composite index |

## 2. Ownership model (critical invariant)

A museum belongs to **exactly one** owner: one real `User` or one `NpcProfile`. Enforced three ways:

1. `ownerType` enum column (`USER` | `NPC`).
2. Nullable unique FKs `userId` and `npcId`.
3. A raw `CHECK` constraint plus two partial unique indexes.

```sql
ALTER TABLE "Museum" ADD CONSTRAINT museum_exactly_one_owner CHECK (
  ("ownerType" = 'USER' AND "userId" IS NOT NULL AND "npcId" IS NULL) OR
  ("ownerType" = 'NPC'  AND "npcId"  IS NOT NULL AND "userId" IS NULL)
);
CREATE UNIQUE INDEX museum_owner_user ON "Museum"("userId") WHERE "userId" IS NOT NULL;
CREATE UNIQUE INDEX museum_owner_npc  ON "Museum"("npcId")  WHERE "npcId"  IS NOT NULL;
```

Consequences:

- NPCs never occupy a `User` row and never appear in real-user counts.
- Heists reference museum ids plus both nullable identity columns; in the MVP the attacker is a user and the defender is a
  user or an NPC, and a later phase reuses the same rows for NPC attackers.
- Deleting a user cascades the museum and children; ledger rows are retained and anonymised (§8).

## 3. Relationship overview

```mermaid
erDiagram
    User ||--o| Museum : "owns (USER)"
    User ||--|| Wallet : "has"
    User ||--o{ Session : "opens"
    User ||--o{ WalletTransaction : "ledger"
    User ||--o{ UserQuest : "progress"
    User ||--o{ UserAchievement : "unlocks"
    User ||--o{ UserActivityDay : "active on"
    User ||--o{ Heist : "attacks"
    User ||--o{ Heist : "defends"

    NpcProfile ||--o| Museum : "owns (NPC)"
    NpcProfile ||--o{ NpcBehaviourLog : "acts"
    NpcProfile ||--o{ Heist : "defends (MVP)"

    Museum ||--o{ MuseumExhibit : "displays"
    Museum ||--o{ MuseumDefense : "installs"
    Museum ||--o{ Heist : "as attacker"
    Museum ||--o{ Heist : "as defender"
    Museum ||--o{ SeasonScore : "scored in"

    Exhibit ||--o{ MuseumExhibit : "instanced as"
    Defense ||--o{ MuseumDefense : "instanced as"
    Rarity ||--o{ Exhibit : "classifies"

    Heist ||--o| HeistResult : "resolves to"
    Season ||--o{ SeasonScore : "ranks"
    Season ||--o{ Heist : "scopes"

    Quest ||--o{ UserQuest : "tracked by"
    Achievement ||--o{ UserAchievement : "unlocked by"

    User ||--o{ IdempotencyKey : "dedupes"
    User ||--o{ Notification : "receives"
    User ||--o{ AuditLog : "audited"
```

## 4. Identity and access

```prisma
enum OwnerType {
  USER
  NPC
}

model User {
  id           String    @id @default(uuid(7)) @db.Uuid
  telegramId   BigInt    @unique @map("telegram_id")
  username     String?   @db.VarChar(64)
  firstName    String    @map("first_name") @db.VarChar(128)
  lastName     String?   @map("last_name") @db.VarChar(128)
  languageCode String?   @map("language_code") @db.VarChar(16)
  isPremium    Boolean   @default(false) @map("is_premium")
  photoUrl     String?   @map("photo_url") @db.VarChar(512)

  displayName String @map("display_name") @db.VarChar(32)
  title       String @default("Rookie Curator") @db.VarChar(48)
  monogram    String @db.VarChar(2)
  avatarHue   Int    @default(0) @map("avatar_hue") @db.SmallInt

  level          Int    @default(1) @db.SmallInt
  xp             BigInt @default(0)
  totalCollected BigInt @default(0) @map("total_collected")
  totalUpgrades  Int    @default(0) @map("total_upgrades")

  isBanned     Boolean   @default(false) @map("is_banned")
  banReason    String?   @map("ban_reason") @db.VarChar(256)
  lastSeenAt   DateTime? @map("last_seen_at") @db.Timestamptz(3)
  onboardingAt DateTime? @map("onboarding_at") @db.Timestamptz(3)
  createdAt    DateTime  @default(now()) @map("created_at") @db.Timestamptz(3)
  deletedAt    DateTime? @map("deleted_at") @db.Timestamptz(3)

  wallet       Wallet?
  museum       Museum?
  sessions     Session[]
  transactions WalletTransaction[]
  quests       UserQuest[]
  achievements UserAchievement[]
  activityDays UserActivityDay[]
  attacks      Heist[] @relation("AttackerUser")
  defenses     Heist[] @relation("DefenderUser")
  idempotency  IdempotencyKey[]
  notifications Notification[]
  auditLogs    AuditLog[]

  @@index([lastSeenAt])
  @@index([deletedAt])
  @@map("User")
}

model Session {
  id          String    @id @default(uuid(7)) @db.Uuid
  userId      String    @map("user_id") @db.Uuid
  tokenHash   String    @unique @map("token_hash") @db.Char(64)
  csrfHash    String    @map("csrf_hash") @db.Char(64)
  ipHash      String?   @map("ip_hash") @db.Char(64)
  userAgent   String?   @map("user_agent") @db.VarChar(256)
  initDataFingerprint String? @map("init_data_fingerprint") @db.Char(64)
  chatInstance String?  @map("chat_instance") @db.VarChar(64)
  createdAt   DateTime  @default(now()) @map("created_at") @db.Timestamptz(3)
  lastUsedAt  DateTime  @default(now()) @map("last_used_at") @db.Timestamptz(3)
  rotatedFrom String?   @map("rotated_from") @db.Uuid
  revokedAt   DateTime? @map("revoked_at") @db.Timestamptz(3)
  expiresAt   DateTime  @map("expires_at") @db.Timestamptz(3)

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, revokedAt])
  @@index([initDataFingerprint, revokedAt])
  @@index([expiresAt])
  @@map("Session")
}

`Session.initDataFingerprint` is `sha256(initData)`; a repeat exchange with the same fingerprint finds the live session
through `@@index([initDataFingerprint, revokedAt])` and returns it instead of inserting (API §2). `chatInstance` records a
group launch. At most `MAX_SESSIONS_PER_USER` unrevoked sessions are kept per user; issuing beyond the cap revokes the
oldest.

Model `IdempotencyKey`:
  id           String   @id @default(uuid(7)) @db.Uuid
  userId       String   @map("user_id") @db.Uuid
  key          String   @db.VarChar(64)
  route        String   @db.VarChar(96)
  requestHash  String   @map("request_hash") @db.Char(64)
  statusCode   Int      @map("status_code")
  responseJson Json     @map("response_json")
  createdAt    DateTime @default(now()) @map("created_at") @db.Timestamptz(3)
  expiresAt    DateTime @map("expires_at") @db.Timestamptz(3)

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([userId, route, key])
  @@index([expiresAt])
  @@map("IdempotencyKey")
}
```

## 5. Catalogue (seeded, read-only)

```prisma
enum RarityId {
  COMMON
  UNCOMMON
  RARE
  EPIC
  LEGENDARY
}

enum ExhibitShape {
  DIAMOND
  BUST
  VASE
  CROWN
  TOTEM
  ORB
  SCROLL
  METEOR
}

model Rarity {
  id         RarityId @id
  label      String   @db.VarChar(16)
  color      String   @db.Char(7)
  multiplier Decimal  @db.Decimal(6, 3)
  sortOrder  Int      @unique @map("sort_order")
  exhibits   Exhibit[]

  @@map("Rarity")
}

model Exhibit {
  id              String       @id @db.VarChar(48)
  name            String       @db.VarChar(48)
  rarityId        RarityId     @map("rarity_id")
  shape           ExhibitShape
  baseIncomeMicro BigInt       @map("base_income_micro")
  upgradeBaseCost BigInt       @map("upgrade_base_cost")
  maxLevel        Int          @map("max_level") @db.SmallInt
  slot            String       @db.VarChar(4)
  blurb           String       @db.VarChar(256)
  unlockLevel     Int          @default(1) @map("unlock_level") @db.SmallInt
  purchaseCost    BigInt       @default(0) @map("purchase_cost")
  isActive        Boolean      @default(true) @map("is_active")
  sortOrder       Int          @unique @map("sort_order")

  rarity    Rarity          @relation(fields: [rarityId], references: [id])
  instances MuseumExhibit[]

  @@index([rarityId])
  @@map("Exhibit")
}

model Defense {
  id             String @id @db.VarChar(32)
  name           String @db.VarChar(48)
  description    String @db.VarChar(256)
  baseCost       BigInt @map("base_cost")
  maxLevel       Int    @map("max_level") @db.SmallInt
  pointsPerLevel Int    @map("points_per_level") @db.SmallInt
  sortOrder      Int    @unique @map("sort_order")

  instances MuseumDefense[]

  @@map("Defense")
}
```

Seeds mirror the frontend exactly: 8 exhibits, 5 rarities, 4 defense modules, slots `a1…b4`. `baseIncome` `1.1`
becomes `1100` µc; `3.4` becomes `3400` µc. `unlockLevel`/`purchaseCost` are new columns whose values are still
**UNRESOLVED (S-1, §11)**, but once seeded `purchaseCost` is the only price source (ECONOMY §6).

## 6. Player economy and museum state

```prisma
model Wallet {
  id        String   @id @default(uuid(7)) @db.Uuid
  userId    String   @unique @map("user_id") @db.Uuid
  coins     BigInt   @default(0)
  gems      Int      @default(0)
  version   Int      @default(0)
  updatedAt DateTime @updatedAt @map("updated_at") @db.Timestamptz(3)

  user         User                @relation(fields: [userId], references: [id], onDelete: Cascade)
  transactions WalletTransaction[]

  @@map("Wallet")
}

model Museum {
  id             String    @id @default(uuid(7)) @db.Uuid
  ownerType      OwnerType @map("owner_type")
  userId         String?   @unique @map("user_id") @db.Uuid
  npcId          String?   @unique @map("npc_id") @db.Uuid

  name           String    @db.VarChar(40)
  wing           String    @db.VarChar(48)
  level          Int       @default(1) @db.SmallInt
  maxLevel       Int       @default(25) @map("max_level") @db.SmallInt
  prestige       Int       @default(0) @db.SmallInt
  slotCount      Int       @default(8) @map("slot_count") @db.SmallInt
  storageSeconds Int       @default(120) @map("storage_seconds")

  pendingMicro   BigInt    @default(0) @map("pending_micro")
  lastAccruedAt  DateTime  @default(now()) @map("last_accrued_at") @db.Timestamptz(3)
  lastRaidAt     DateTime? @map("last_raid_at") @db.Timestamptz(3)
  protectedUntil DateTime? @map("protected_until") @db.Timestamptz(3)

  version   Int      @default(0)
  createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(3)

  user       User?           @relation(fields: [userId], references: [id], onDelete: Cascade)
  npc        NpcProfile?     @relation(fields: [npcId], references: [id])
  exhibits   MuseumExhibit[]
  defenses   MuseumDefense[]
  attacks    Heist[] @relation("AttackerMuseum")
  defensesReceived Heist[] @relation("DefenderMuseum")
  scores     SeasonScore[]

  @@index([ownerType, level])
  @@index([lastAccruedAt])
  @@map("Museum")
}

model MuseumExhibit {
  id         String    @id @default(uuid(7)) @db.Uuid
  museumId   String    @map("museum_id") @db.Uuid
  exhibitId  String    @map("exhibit_id") @db.VarChar(48)
  slot       String    @db.VarChar(4)
  level      Int       @default(1) @db.SmallInt
  unlockedAt DateTime  @default(now()) @map("unlocked_at") @db.Timestamptz(3)
  upgradedAt DateTime? @map("upgraded_at") @db.Timestamptz(3)

  museum  Museum  @relation(fields: [museumId], references: [id], onDelete: Cascade)
  exhibit Exhibit @relation(fields: [exhibitId], references: [id])

  @@unique([museumId, exhibitId])
  @@unique([museumId, slot])
  @@index([museumId])
  @@map("MuseumExhibit")
}

model MuseumDefense {
  id        String   @id @default(uuid(7)) @db.Uuid
  museumId  String   @map("museum_id") @db.Uuid
  moduleId  String   @map("module_id") @db.VarChar(32)
  level     Int      @default(1) @db.SmallInt
  createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(3)

  museum Museum  @relation(fields: [museumId], references: [id], onDelete: Cascade)
  module Defense @relation(fields: [moduleId], references: [id])

  @@unique([museumId, moduleId])
  @@index([museumId])
  @@map("MuseumDefense")
}
```

Notes:

- `slotCount` is **8 in the MVP** and is not mutated by any endpoint: the eight anchors in
  `src/components/museum/scene/layout.ts` are the room, so slot expansion is outside MVP scope. The column exists for
  forward compatibility, `S-4` fixes the value and the `CHECK` caps it at 8; anything beyond 8 is a post-MVP decision
  (**S-2**), not an MVP feature.
- `MuseumExhibit.slot` duplicates the catalogue slot at placement time and is unique per museum, so two pieces cannot
  share a case; `slot` must be within `slotCount`.
- `pendingMicro` is the uncollected vault; it belongs to the museum because a raid steals from it.
- NPCs have no `Wallet` row (resolved S-3): they only ever defend, loot lands in their `pendingMicro`, and no ledger
  row references an NPC in the MVP. `Wallet.userId` therefore stays required.
- `Museum.version` is the optimistic-concurrency token echoed in realtime payloads; there is one token per museum.
- The default `storageSeconds = 120` matches `DEFAULT_MUSEUM`; per-museum overrides arrive with prestige.
- Unlocking a defense module creates it at level 1 (the model default), so the first upgrade is never free.

## 7. Ledger, seasons, heists

```prisma
enum WalletTxKind {
  COLLECT_INCOME
  EXHIBIT_PURCHASE
  EXHIBIT_UPGRADE
  DEFENSE_UPGRADE
  HEIST_LOOT_GAIN
  HEIST_LOOT_LOSS
  QUEST_REWARD
  ACHIEVEMENT_REWARD
  ADMIN_GRANT
  ADMIN_SEIZURE
  COMPENSATION
}

model WalletTransaction {
  id            String       @id @default(uuid(7)) @db.Uuid
  userId        String       @map("user_id") @db.Uuid
  walletId      String       @map("wallet_id") @db.Uuid
  kind          WalletTxKind
  deltaCoins    BigInt       @default(0) @map("delta_coins")
  deltaGems     Int          @default(0) @map("delta_gems")
  balanceAfter  BigInt       @map("balance_after")
  refType       String?      @map("ref_type") @db.VarChar(24)
  refId         String?      @map("ref_id") @db.Uuid
  idempotencyKey String?     @map("idempotency_key") @db.VarChar(72)
  metadata      Json?
  createdAt     DateTime     @default(now()) @map("created_at") @db.Timestamptz(3)

  user   User   @relation(fields: [userId], references: [id], onDelete: Restrict)
  wallet Wallet @relation(fields: [walletId], references: [id], onDelete: Cascade)

  @@unique([userId, idempotencyKey])
  @@index([userId, createdAt(sort: Desc)])
  @@index([walletId, createdAt(sort: Desc)])
  @@map("WalletTransaction")
}

enum SeasonStatus {
  UPCOMING
  ACTIVE
  SETTLED
}

model Season {
  id        String       @id @default(uuid(7)) @db.Uuid
  code      String       @unique @db.VarChar(24)
  startsAt  DateTime     @map("starts_at") @db.Timestamptz(3)
  endsAt    DateTime     @map("ends_at") @db.Timestamptz(3)
  status    SeasonStatus @default(UPCOMING)
  createdAt DateTime     @default(now()) @map("created_at") @db.Timestamptz(3)

  scores SeasonScore[]
  heists Heist[]

  @@index([status, endsAt])
  @@map("Season")
}

model SeasonScore {
  id        String   @id @default(uuid(7)) @db.Uuid
  seasonId  String   @map("season_id") @db.Uuid
  museumId  String   @map("museum_id") @db.Uuid
  score     BigInt   @default(0)
  updatedAt DateTime @updatedAt @map("updated_at") @db.Timestamptz(3)

  season Season @relation(fields: [seasonId], references: [id], onDelete: Cascade)
  museum Museum @relation(fields: [museumId], references: [id], onDelete: Cascade)

  @@unique([seasonId, museumId])
  @@index([seasonId, score(sort: Desc)])
  @@map("SeasonScore")
}
```

### 7.1 Heists

```prisma
enum HeistStatus {
  PENDING
  RESOLVING
  RESOLVED
  CANCELLED
  FAILED
}

enum HeistOutcome {
  SUCCESS
  PARTIAL
  FAILURE
}

model Heist {
  id                 String       @id @default(uuid(7)) @db.Uuid
  seasonId           String?      @map("season_id") @db.Uuid

  attackerUserId     String?      @map("attacker_user_id") @db.Uuid
  attackerNpcId      String?      @map("attacker_npc_id") @db.Uuid
  attackerMuseumId   String       @map("attacker_museum_id") @db.Uuid

  defenderUserId     String?      @map("defender_user_id") @db.Uuid
  defenderNpcId      String?      @map("defender_npc_id") @db.Uuid
  defenderMuseumId   String       @map("defender_museum_id") @db.Uuid

  status             HeistStatus  @default(PENDING)
  crewSize           Int          @map("crew_size") @db.SmallInt
  attackerPower      Int          @map("attacker_power")
  defenderSecurity   Int          @map("defender_security")
  vaultSnapshotMicro BigInt       @map("vault_snapshot_micro")
  seed               String       @db.Char(64)
  expectedLootMin    BigInt       @map("expected_loot_min")
  expectedLootMax    BigInt       @map("expected_loot_max")
  isRevenge          Boolean      @default(false) @map("is_revenge")
  parentHeistId      String?      @map("parent_heist_id") @db.Uuid

  resolveAt          DateTime     @map("resolve_at") @db.Timestamptz(3)
  resolvedAt         DateTime?    @map("resolved_at") @db.Timestamptz(3)
  attempts           Int          @default(0) @db.SmallInt
  lockedAt           DateTime?    @map("locked_at") @db.Timestamptz(3)
  failureReason      String?      @map("failure_reason") @db.VarChar(120)
  createdAt          DateTime     @default(now()) @map("created_at") @db.Timestamptz(3)

  season        Season?      @relation(fields: [seasonId], references: [id])
  attackerUser  User?        @relation("AttackerUser", fields: [attackerUserId], references: [id], onDelete: SetNull)
  defenderUser  User?        @relation("DefenderUser", fields: [defenderUserId], references: [id], onDelete: SetNull)
  attackerNpc   NpcProfile?  @relation("AttackerNpc", fields: [attackerNpcId], references: [id])
  defenderNpc   NpcProfile?  @relation("DefenderNpc", fields: [defenderNpcId], references: [id])
  attackerMuseum Museum      @relation("AttackerMuseum", fields: [attackerMuseumId], references: [id])
  defenderMuseum Museum      @relation("DefenderMuseum", fields: [defenderMuseumId], references: [id])
  parent        Heist?       @relation("Revenge", fields: [parentHeistId], references: [id])
  revenges      Heist[]      @relation("Revenge")
  result        HeistResult?

  @@index([attackerUserId, createdAt(sort: Desc)])
  @@index([defenderUserId, createdAt(sort: Desc)])
  @@index([defenderMuseumId, createdAt(sort: Desc)])
  @@index([attackerMuseumId, status])
  @@index([defenderMuseumId, status])
  @@index([status, resolveAt])
  @@index([lockedAt])
  @@map("Heist")
}

model HeistResult {
  id          String       @id @default(uuid(7)) @db.Uuid
  heistId     String       @unique @map("heist_id") @db.Uuid
  outcome     HeistOutcome
  lootMicro   BigInt       @default(0) @map("loot_micro")
  xpGained    Int          @default(0) @map("xp_gained")
  breakdown   Json
  createdAt   DateTime     @default(now()) @map("created_at") @db.Timestamptz(3)

  heist Heist @relation(fields: [heistId], references: [id], onDelete: Cascade)

  @@map("HeistResult")
}
```

Invariants:

- Exactly one defender identity, and exactly one attacker identity that is a **real user** in the MVP. `attackerNpcId`
  is always `NULL` in the MVP — the `heist_attacker_is_user_mvp` CHECK enforces it — and is reserved for P10. Fields
  reserved and unused in the MVP: `attackerNpcId`, the `NpcProfile.attacks` relation, and any NPC-side budget; P10 turns
  them on by dropping that one CHECK, with no new column.
- `attackerMuseumId <> defenderMuseumId`, and the attacker/defender identities must match the owner of the referenced
  museum.
- One active outgoing heist per attacker and one active incoming per defender is enforced by partial unique
  indexes in the migration:

```sql
ALTER TABLE "Heist" ADD CONSTRAINT heist_attacker_is_user_mvp CHECK ("attackerUserId" IS NOT NULL AND "attackerNpcId" IS NULL);
ALTER TABLE "Heist" ADD CONSTRAINT heist_exactly_one_defender CHECK (
  ("defenderUserId" IS NOT NULL AND "defenderNpcId" IS NULL) OR
  ("defenderNpcId"  IS NOT NULL AND "defenderUserId" IS NULL)
);
ALTER TABLE "Heist" ADD CONSTRAINT heist_distinct_museums CHECK ("attackerMuseumId" <> "defenderMuseumId");
ALTER TABLE "Heist" ADD CONSTRAINT heist_loot_bounds CHECK ("expectedLootMin" >= 0 AND "expectedLootMin" <= "expectedLootMax");
```

```sql
CREATE UNIQUE INDEX heist_one_active_outgoing
  ON "Heist"("attackerMuseumId") WHERE "status" IN ('PENDING','RESOLVING');
CREATE UNIQUE INDEX heist_one_active_incoming
  ON "Heist"("defenderMuseumId") WHERE "status" IN ('PENDING','RESOLVING');
```

- Lifecycle: `PENDING → RESOLVING → RESOLVED`, with `FAILED` from any non-terminal state and `CANCELLED` only while
  `PENDING`. `attempts`, `lockedAt` and `failureReason` exist so the reaper can reclaim a job whose worker died.
- `seed` is 32 random bytes hex, written before resolution and revealed afterwards for auditability.
- Resolution time is not stored as a duration: `resolveAt` (`now + durationMinutes`) is the persisted value. The
  derivation of `durationMinutes` is **UNRESOLVED E-15**; the column set does not change when it is decided.
- Loot is capped by `expectedLootMax` and by the defender's actual balance at resolution time.

### 7.2 NPC identities

```prisma
enum NpcArchetype {
  COLLECTOR
  RIVAL
  SHOWCASE
  SLEEPER
}

model NpcProfile {
  id             String       @id @default(uuid(7)) @db.Uuid
  displayName    String       @map("display_name") @db.VarChar(32)
  monogram       String       @db.VarChar(2)
  avatarHue      Int          @map("avatar_hue") @db.SmallInt
  archetype      NpcArchetype
  difficultyBand Int          @map("difficulty_band") @db.SmallInt
  behaviourSeed  BigInt       @map("behaviour_seed")
  nextActionAt   DateTime     @default(now()) @map("next_action_at") @db.Timestamptz(3)
  lastActedAt    DateTime?    @map("last_acted_at") @db.Timestamptz(3)
  isActive       Boolean      @default(true) @map("is_active")
  retiredAt      DateTime?    @map("retired_at") @db.Timestamptz(3)
  createdAt      DateTime     @default(now()) @map("created_at") @db.Timestamptz(3)

  museum        Museum?
  attacks       Heist[] @relation("AttackerNpc")
  defenses      Heist[] @relation("DefenderNpc")
  behaviourLogs NpcBehaviourLog[]

  @@index([isActive, nextActionAt])
  @@index([difficultyBand])
  @@map("NpcProfile")
}

model NpcBehaviourLog {
  id        String   @id @default(uuid(7)) @db.Uuid
  npcId     String   @map("npc_id") @db.Uuid
  action    String   @db.VarChar(24)
  tickIndex Int      @map("tick_index")
  payload   Json?
  createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(3)

  npc NpcProfile @relation(fields: [npcId], references: [id], onDelete: Cascade)

  @@index([npcId, createdAt(sort: Desc)])
  @@map("NpcBehaviourLog")
}
```

`NpcProfile` is deliberately **not** a `User`: no `telegramId`, no sessions, and no wallet row. In the MVP NPCs only
defend; the `heist_attacker_is_user_mvp` CHECK keeps them out of the attacker seat. P10 needs one constraint change
(drop that CHECK) plus the budget rule — `attackerNpcId` is already present and loot lands in `pendingMicro`
(resolved S-3, S-6) — so no column is added then either.

`difficultyBand` is constrained to `1..10` in §8. Seeded NPC display names are generated from a name pool and checked
against existing NPC names only; a collision with a real user's `@username` is allowed and disambiguated in the UI by
the `ownerType` badge.

### 7.3 Quests and achievements

```prisma
enum QuestStatus {
  ACTIVE
  COMPLETED
  CLAIMED
  EXPIRED
}

model Quest {
  id             String    @id @db.VarChar(48)
  code           String    @unique @db.VarChar(48)
  title          String    @db.VarChar(64)
  description    String    @db.VarChar(256)
  metric         String    @db.VarChar(32)
  targetValue    BigInt    @map("target_value")
  rewardCoins    BigInt    @default(0) @map("reward_coins")
  rewardGems     Int       @default(0) @map("reward_gems")
  rewardXp       Int       @default(0) @map("reward_xp")
  isRepeatable   Boolean   @default(false) @map("is_repeatable")
  maxCompletions Int       @default(1) @map("max_completions") @db.SmallInt
  activeFrom     DateTime  @map("active_from") @db.Timestamptz(3)
  activeTo       DateTime? @map("active_to") @db.Timestamptz(3)

  progress UserQuest[]

  @@index([activeFrom, activeTo])
  @@map("Quest")
}

model UserQuest {
  id          String      @id @default(uuid(7)) @db.Uuid
  userId      String      @map("user_id") @db.Uuid
  questId     String      @map("quest_id") @db.VarChar(48)
  cycleKey    String      @default("once") @map("cycle_key") @db.VarChar(24)
  progress    BigInt      @default(0)
  status      QuestStatus @default(ACTIVE)
  completedAt DateTime?   @map("completed_at") @db.Timestamptz(3)
  claimedAt   DateTime?   @map("claimed_at") @db.Timestamptz(3)
  createdAt   DateTime    @default(now()) @map("created_at") @db.Timestamptz(3)

  user  User  @relation(fields: [userId], references: [id], onDelete: Cascade)
  quest Quest @relation(fields: [questId], references: [id])

  @@unique([userId, questId, cycleKey])
  @@index([userId, status])
  @@map("UserQuest")
}

model Achievement {
  id          String  @id @db.VarChar(48)
  code        String  @unique @db.VarChar(48)
  title       String  @db.VarChar(64)
  description String  @db.VarChar(256)
  metric      String  @db.VarChar(32)
  targetValue BigInt  @map("target_value")
  rewardCoins BigInt  @default(0) @map("reward_coins")
  rewardGems  Int     @default(0) @map("reward_gems")
  isSecret    Boolean @default(false) @map("is_secret")

  unlocks UserAchievement[]

  @@map("Achievement")
}

model UserAchievement {
  id            String    @id @default(uuid(7)) @db.Uuid
  userId        String    @map("user_id") @db.Uuid
  achievementId String    @map("achievement_id") @db.VarChar(48)
  progress      BigInt    @default(0)
  unlockedAt    DateTime? @map("unlocked_at") @db.Timestamptz(3)
  claimedAt     DateTime? @map("claimed_at") @db.Timestamptz(3)

  user        User        @relation(fields: [userId], references: [id], onDelete: Cascade)
  achievement Achievement @relation(fields: [achievementId], references: [id])

  @@unique([userId, achievementId])
  @@map("UserAchievement")
}
```

Progress increments come from a domain event bus (`heist.resolved`, `income.collected`, `exhibit.upgraded`), never
from the client. `cycleKey` supports daily and weekly quests (`2026-12-03`, `2026-W49`).

## 8. Support models and constraints

```prisma
model UserActivityDay {
  userId      String   @map("user_id") @db.Uuid
  day         DateTime @db.Date
  attacksUsed Int      @default(0) @map("attacks_used") @db.SmallInt

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@id([userId, day])
  @@index([day])
  @@map("UserActivityDay")
}

model GameConfig {
  key       String   @id @db.VarChar(48)
  value     String   @db.VarChar(64)
  updatedAt DateTime @updatedAt @map("updated_at") @db.Timestamptz(3)

  @@map("GameConfig")
}

model Notification {
  id        String    @id @default(uuid(7)) @db.Uuid
  userId    String    @map("user_id") @db.Uuid
  kind      String    @db.VarChar(24)
  title     String    @db.VarChar(64)
  body      String    @db.VarChar(256)
  payload   Json?
  readAt    DateTime? @map("read_at") @db.Timestamptz(3)
  createdAt DateTime  @default(now()) @map("created_at") @db.Timestamptz(3)

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, readAt])
  @@map("Notification")
}

model WorldStatSnapshot {
  id         String   @id @default(uuid(7)) @db.Uuid
  onlineReal Int      @map("online_real")
  activeNpcs Int      @map("active_npcs")
  population Int
  dauReal    Int      @map("dau_real")
  mauReal    Int      @map("mau_real")
  recordedAt DateTime @default(now()) @map("recorded_at") @db.Timestamptz(3)

  @@index([recordedAt(sort: Desc)])
  @@map("WorldStatSnapshot")
}

model OutboxEvent {
  id          String    @id @default(uuid(7)) @db.Uuid
  userId      String?   @map("user_id") @db.Uuid
  topic       String    @db.VarChar(48)
  payload     Json
  publishedAt DateTime? @map("published_at") @db.Timestamptz(3)
  attempts    Int       @default(0)
  createdAt   DateTime  @default(now()) @map("created_at") @db.Timestamptz(3)

  @@index([publishedAt, createdAt])
  @@map("OutboxEvent")
}

model AuditLog {
  id         String   @id @default(uuid(7)) @db.Uuid
  actorType  String   @map("actor_type") @db.VarChar(16)
  actorId    String?  @map("actor_id") @db.Uuid
  action     String   @db.VarChar(48)
  targetType String?  @map("target_type") @db.VarChar(24)
  targetId   String?  @map("target_id") @db.Uuid
  diff       Json?
  createdAt  DateTime @default(now()) @map("created_at") @db.Timestamptz(3)

  @@index([targetType, targetId, createdAt(sort: Desc)])
  @@map("AuditLog")
}
```

`GameConfig` is internal in the MVP: seeded from the economy config module, read once per operation, and changed only by a
deploy/migration or an admin tool — no player-facing endpoint reads or writes it (ECONOMY §12, API §17 B-2). Values stay
strings (`"1800"`, `"0.12"`) and are parsed per key by the reader.

Raw SQL invariants, all in one hand-written migration (guarded with `IF NOT EXISTS` where Postgres allows, otherwise
wrapped in a `DO` block):

```sql
-- 1. Ownership (see §2)
-- 2. Non-negative balances and vault
ALTER TABLE "Wallet" ADD CONSTRAINT wallet_coins_non_negative CHECK ("coins" >= 0);
ALTER TABLE "Wallet" ADD CONSTRAINT wallet_gems_non_negative  CHECK ("gems"  >= 0);
ALTER TABLE "Museum" ADD CONSTRAINT museum_pending_non_negative CHECK ("pending_micro" >= 0);
-- 3. Level bounds
ALTER TABLE "MuseumExhibit" ADD CONSTRAINT exhibit_level_bounds CHECK ("level" BETWEEN 1 AND 60);
ALTER TABLE "MuseumDefense" ADD CONSTRAINT defense_level_bounds CHECK ("level" BETWEEN 1 AND 20);
-- 4. Ledger append-only
CREATE RULE wallet_tx_no_update AS ON UPDATE TO "WalletTransaction" DO INSTEAD NOTHING;
CREATE RULE wallet_tx_no_delete AS ON DELETE TO "WalletTransaction" DO INSTEAD NOTHING;
-- 5. Loot paid at most once per heist and side
CREATE UNIQUE INDEX wallet_tx_once_per_heist
  ON "WalletTransaction"("ref_id", "kind", "user_id")
  WHERE "ref_type" = 'HEIST';
-- 6. Counters, versions, slots, season
ALTER TABLE "User" ADD CONSTRAINT user_counters_non_negative
  CHECK ("level" >= 1 AND "xp" >= 0 AND "total_collected" >= 0 AND "total_upgrades" >= 0);
ALTER TABLE "UserActivityDay" ADD CONSTRAINT attacks_used_bounds CHECK ("attacks_used" >= 0);
ALTER TABLE "Wallet" ADD CONSTRAINT wallet_version_non_negative CHECK ("version" >= 0);
ALTER TABLE "Museum" ADD CONSTRAINT museum_version_non_negative CHECK ("version" >= 0);
ALTER TABLE "Museum" ADD CONSTRAINT museum_slot_count_bounds CHECK ("slot_count" BETWEEN 1 AND 8);
ALTER TABLE "NpcProfile" ADD CONSTRAINT npc_band_bounds CHECK ("difficulty_band" BETWEEN 1 AND 10);
ALTER TABLE "SeasonScore" ADD CONSTRAINT season_score_non_negative CHECK ("score" >= 0);
CREATE UNIQUE INDEX season_one_active ON "Season"("status") WHERE "status" = 'ACTIVE';
```

> Because of rule (4) the integrity job compares an aggregate snapshot rather than repairing rows in place. Users are
> soft-deleted and wallets are never hard-deleted, so the intercepted `DELETE` cannot leave orphan rows. The only
> hard-delete path is the privacy job, which runs in this order: anonymise ledger → delete sessions and notifications →
> delete museum and wallet → delete user.

**Concurrency.** Row locks are always acquired in the order `UserActivityDay → wallets → museums → museum children →
heists` (ECONOMY §7). Heist creation runs as one transaction that re-checks budget, cooldown and protection under those
locks, debits the fee, inserts the heist and the idempotency row, then commits before enqueueing. The partial unique
indexes above are the database-level backstop for the one-active-outgoing/one-active-incoming rule.

## 9. Index and query review

| Query | Index used |
| --- | --- |
| Session lookup | `Session.tokenHash` unique, then `User.id` |
| Idempotent re-authentication | `Session(initDataFingerprint, revokedAt)` |
| Museum of a user | `Museum.userId` unique |
| Heist targets | `Museum(ownerType, level)` filtered by protection and active incoming raid |
| Active outgoing / incoming heist | `Heist(attackerMuseumId, status)` / `(defenderMuseumId, status)` |
| Raid history | `Heist(attackerUserId, createdAt)` / `(defenderUserId, createdAt)` |
| Leaderboard page | `SeasonScore(seasonId, score DESC)` |
| Accrual sweep | `Museum(lastAccruedAt)` |
| Cooldown / budget check | `UserActivityDay(userId, day)` and `Heist(attackerMuseumId, status)` |
| Overdue heists and reaper | `Heist(status, resolveAt)`, `Heist(lockedAt)` |

## 10. Mapping to the frontend and retention

| Frontend field | Source |
| --- | --- |
| `player.id` | `User.id` |
| `player.coins` / `gems` | `Wallet.coins / 1000`, `Wallet.gems` |
| `museum.pendingIncome` | `Museum.pendingMicro / 1000` |
| `player.museumLevel`, `museum.level`, `prestige` | museum row |
| `player.level` / XP | `User.level` / `User.xp` |
| `exhibits[id].level` | `MuseumExhibit.level`, placed at `MuseumExhibit.slot` |
| `defenses[id].level` | `MuseumDefense.level` |
| `lastTickAt` | `Museum.lastAccruedAt` in ms |
| heist target `lastRaidedAt` | `Museum.lastRaidAt` in ms |
| heist target `ownerType` / `ownerId` | `Museum.ownerType` plus `Museum.userId` or `Museum.npcId` |
| `telegramId` on the wire | `User.telegramId` serialised as a string (stored `BigInt`) |
| `screen`, `selectedExhibitId`, `hasCollected` | not persisted server-side; bootstrap echoes defaults so hydrate can replace state |

Retention: sessions purged 90 days after expiry (their `initDataFingerprint` goes with them); `IdempotencyKey` 24 h;
`NpcBehaviourLog` 14 days; `WorldStatSnapshot` 90 days then rolled up; `OutboxEvent` 7 days after publish; `Notification`
60 days; ledger retained 24 months then detached by partition.

## 11. Decisions and assumptions

| Id | Type | Statement |
| --- | --- | --- |
| E-1 | ASSUMPTION | Micro-coin integer storage |
| S-1 | UNRESOLVED | Starting levels, starting coins/gems, `unlockLevel` and `purchaseCost` per exhibit |
| S-2 | UNRESOLVED (post-MVP) | Whether `slotCount` ever exceeds 8 — the MVP is exactly 8 slots and nothing mutates the column |
| S-3 | RESOLVED | NPCs have no wallet; they only defend and stolen loot lands in their pending vault |
| S-4 | RESOLVED | `slotCount` is 8 for every MVP museum, matching the 3D room anchors |
| S-5 | ASSUMPTION | Soft-deleted users keep an anonymised ledger for audit |
| S-6 | RESOLVED | NPC attackers are deferred to P10; the columns and CHECK already exist, so P10 drops one CHECK and adds no column |
| S-7 | RESOLVED | One exhibit per museum per slot via `@@unique([museumId, slot])` |
| S-8 | RESOLVED | Defense unlock creates level 1, so the first upgrade is never free |