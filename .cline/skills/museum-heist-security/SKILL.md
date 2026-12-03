---
name: museum-heist-security
description: Museum Heist authentication, session and hardening rules. Use when touching Telegram initData validation, sessions, cookies, CSRF, guards, DEV_AUTH, rate limits, secrets, logging redaction, Redis-down behaviour or transport settings. Covers HMAC verification, auth freshness, DEV_AUTH isolation and what must fail closed.
---

# Museum Heist security

Contract: `docs/BACKEND_ARCHITECTURE.md` §6, §6A, §12–§13; transport in `docs/API_SPECIFICATION.md` §16.
`nestjs-auth` supplies the mechanics; the decisions here win over its defaults.

## Telegram initData validation

Orders matter — implement exactly this in `POST /v1/auth/telegram`:

1. Parse `initData`; reject missing or duplicated `hash`, missing `user`, bot accounts, and
   `chat_type` values other than accepted group launches.
2. `data_check_string` = remaining key/value pairs, sorted by key, joined with `\n`.
3. `secret = HMAC_SHA256(key="WebAppData", msg=bot_token)`.
4. `expected = HMAC_SHA256(secret, data_check_string)`; compare with `crypto.timingSafeEqual`
   (equal lengths first).
5. Reject `auth_date` older than `TELEGRAM_AUTH_MAX_AGE` (default 86 400 s) or more than 60 s in the
   future.

The client's `initDataUnsafe` is convenience only; nothing sensitive may be authorised from it.

- Repeated exchange is idempotent: store `sha256(initData)` as the session fingerprint and return the
  live session (refreshing expiry) instead of minting a second one. This makes resume and StrictMode
  double-invocation safe.
- `telegramId` is serialised as a string on the wire and stored as `BigInt`.
- Never log `initData`, cookies or the bot token; the logger redacts them.

## Sessions and cookies

- Opaque 256-bit token, stored only as SHA-256; 30-day absolute lifetime, rotated every 24 h on
  refresh; reuse of a rotated token revokes the chain; `MAX_SESSIONS_PER_USER` caps live sessions.
- `mh_sid` is `HttpOnly`, `__Host-` prefixed where possible, `Secure; SameSite=None` in
  production, `Secure=false; SameSite=lax` locally so `http://localhost` works.
- `mh_csrf` is deliberately readable by the client and echoed in `X-MH-CSRF`; compare it to the
  stored hash. A missing or mismatched token fails closed with `403 CSRF_FAILED`.
- `Origin` must match `WEB_ORIGIN` on every non-GET.
- Only `AuthGuard` grants access; there is no anonymous economy endpoint. `GET /auth/me` is public
  and answers `204` when anonymous, so the client can pick mock or live mode.
- Ban state comes from a 5 s Redis-cached user record; Redis loss falls back to the database, not to
  "unbanned forever".

## DEV_AUTH isolation

- `POST /auth/dev` exists only while `DEV_AUTH_ENABLED=true` and issues a session through the same
  session service, so guards, CSRF and bootstrap behave identically.
- It trusts the caller: allocate a reserved local `telegramId` when none is given and prefix the
  display name with `dev:` so fixtures are recognisable.
- **Startup refuses to boot with `DEV_AUTH_ENABLED=true` when `NODE_ENV=production`.**
- Fixtures come from `pnpm seed:dev`: one starter, one mid-game player, one NPC target.

## Rate limits and transport

- Login throttling is per IP **and** per Telegram id; idempotent replay does not bypass limits.
- `ipHash = sha256(ip + HASH_SALT)`; the salt is environment-only.
- Redis token buckets with an in-memory per-instance fallback — a Redis outage must not open the
  floodgates or block requests.
- TLS terminates at the proxy; `TRUST_PROXY=true` in production so `ipHash` is not the proxy IP.

## Secrets and configuration

- Everything from the environment, validated at startup; only `.env.example` is tracked.
- The bot token lives in `TELEGRAM_BOT_TOKEN` (api and worker), never in the bundle.
- Webhooks compare `X-Telegram-Bot-Api-Secret-Token` to `TELEGRAM_WEBHOOK_SECRET`.

## Client-side rules

- No price, rate, cap, reward or balance from the client; the server recomputes every value.
- `src/services/telegram.ts` guards every WebApp call so a plain browser still boots; browser mocks
  must be impossible to enable in production by accident.
