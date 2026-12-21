# Realm of Lumina • BVTech portal identity contract

The optional realm verifier and local tests are implemented. The real OpsPilot login, signing gateway and Linode service have **not** been inspected or connected. Keep the game private pending gateway review, staging tests and deployment approval.

The existing Vesperwake protocol identifiers are intentionally retained. Keep the existing `/arcade/lumina/` path for this upgrade. Require a fresh login if the cookie path or hostname changes or if data is restored. Route the game through one trusted origin and keep it separate from any older active world. Verify the requested identity flow with staging access before choosing the production hostname.

## Configuration

Local development uses `AUTH_MODE=local` by default. For portal-only operation, explicitly set all five server variables. Invalid portal configuration stops startup before opening storage.

| Variable | Meaning |
| --- | --- |
| `AUTH_MODE` | `portal` disables the realm password and local account creation routes |
| `PUBLIC_ORIGIN` | Exact HTTPS browser origin, without a path or trailing slash |
| `PORTAL_ISSUER` | Stable identifier for the trusted portal |
| `PORTAL_AUDIENCE` | Dedicated realm identifier, distinct between staging and production |
| `PORTAL_PUBLIC_KEY` | Ed25519 public key as multiline SPKI PEM |

Use a separate signing key per environment. Only the authenticated gateway holds its private key. Isolate the realm on a private network. Authenticate and encrypt the gateway hop across machines. Never forward portal cookies, credentials or bearer tokens to the game. Filter client-supplied identity headers, including duplicate or case-varied headers, before adding the gateway proof. Redact headers, request bodies and subject identifiers in all logs.

## What the gateway signs

For each authenticated `POST api/portal`, `GET api/me` and `GET ws` upgrade, validate the live portal session and authorization first. Check the exact browser Origin on POST and upgrade. Forward the full game prefix and issue a **fresh** server-to-server `X-Vesper-Assertion` compact JWS. No query string. Never expose the proof to browser JavaScript.

- Protected header must contain exactly `{"alg":"EdDSA","typ":"vw-portal+jwt"}`.
- Claims `iss` and `aud` must exactly match configuration. `sub` must be an immutable opaque account ID. Use 1–255 visible ASCII characters without spaces for each. Avoid names or email addresses.
- `method` is uppercase HTTP method. `path` is the precise forwarded pathname, e.g. `/arcade/lumina/ws`.
- `iat` and `exp` are integer Unix seconds. Maximum lifetime is 30 seconds. Synchronize clocks. `jti` is a fresh random ID, 22–128 unpadded base64url characters. Use at least 128 bits of randomness. SQLite consumes each signed nonce once, including across restarts.

## Session flow

1. In portal mode, `GET api/me` reports `portal:true` and returns a player only when proof and game cookie match. Missing gateway proof yields a null player.
2. After the player confirms they are 18 or older, send `POST api/portal` with `{age18:true}`. A session from an earlier version reports `needsAge:true` on `api/me`. Confirm it with `{confirmSession:true,age18:true}` on `api/portal`, then reload `api/me`. This preserves character selection and session expiry. New subjects get `needsCharacter:true`. Send a fresh signed request with `username`, `age18:true` and `palette` from 0–4. The creator also sends `hero`, `skin` and `job` from 0–3 and `hair` from 0–4. All five choices must be integers when supplied. Older clients that omit `job` receive the Arcanist class. A name conflict never links an existing account. Returning subjects resume their mapped character. Missing proof returns 401.
3. Relay only the scoped Secure HttpOnly `vw_portal` cookie in this mode. It expires after eight hours. A new sign-in replaces the previous controller (4001). Each upgrade requires both a matching assertion and that cookie. Every 15 minutes code 4010 forces reconnection with fresh proof.
4. Same-origin `POST api/logout` revokes the game cookie and closes its socket (4003). Have portal logout also revoke the game session before clearing access. Without this integration a previously authorized socket can remain active until the next lease check, for up to 15 minutes.

## Returning character preview

A successful `POST api/portal` issues the game cookie and returns `ok:true` with a `player` object. Local `POST api/register` and `POST api/login` use the same response shape in their separate mode. The preview includes only `id`, `name`, `hero`, `hair`, `skin`, `palette`, `job`, `level`, `zone`, `region`, `hp`, `maxHp`, `keys` and `prime`. Authenticated `GET api/me` returns the fuller private character record. Bypass edge and browser caches for both flows.

The saved character belongs to the authenticated subject. Signing in again with different character choices cannot alter the saved appearance or class. The gateway must never authorize a character by a client-submitted ID. The class choices in schema 5 are 0 Arcanist, 1 Bastion, 2 Nightblade and 3 Lifebinder. Existing players receive Arcanist on migration. Once playing, use L in a town sanctuary to change class or hero. The realm validates the switch and saves the result for the next login.

Run `node --test tests/portal.mjs tests/realm.mjs` locally. The tests use ephemeral keys, temporary databases and loopback only. Before release, verify two real portal accounts, identity switching, logout, expiry, denied upgrades and a gateway outage on isolated staging. Confirm no client can reach the unsigned backend or inject its own proof.
