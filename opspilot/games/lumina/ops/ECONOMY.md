# Realm of Lumina • economy and recovery

Run `node --test tests/economy.mjs` from the project root with Node 24. The suite creates temporary realms. It checks upgrades, interrupted settlement, competing buyers, disconnects, stale offers, claim replay, caps and restoration.

## Before opening an older Lumina or Vesperwake world

1. Obtain approval before accessing existing data and leave the current world intact. Take a consistent snapshot with `node ops/backup.mjs backup ./vesper-data ./snapshot-001`.
2. Restore into an unused directory with `node ops/backup.mjs restore ./snapshot-001 ./rehearsal-001`. Both commands refuse an existing destination. Protect the entire snapshot folder. It contains password hashes. Keep an encrypted off-host copy.
3. Point `DATA_DIR` at the rehearsal copy before starting `node realm/server.mjs` on a private test port. Restore clears sessions on the copy. Sign in again and check character, pack, currency, quest and a sample trade.
4. Use a single realm writer. The backup tool accepts schemas 1–5. Realm startup applies the pending migrations in order inside one transaction. Schema 2 adds the economy and expanded world. Schema 3 isolates portal identities and records gateway receipts. Schema 4 copies the last `world_x`, `world_y` and `zone` into `active_x`, `active_y` and `active_zone`. The previous columns stay frozen. Schema 5 adds class, charge and cooldown fields alongside the existing hero appearance. Older binaries must stay paired with their matching database snapshots. A rollback to any older snapshot omits all subsequent changes, including trades. Reconcile the ledger, quantify any lost progress and obtain approval before switching data directories.

## What carries over

The database remains `vesper-data/vesper.sqlite`. The existing `gold` balance represents Lumen Shards one for one, including prices, escrow and receipts. Gold ore, Crown shards and nontradeable keystones are distinct. Keep existing experience, inventory, gathering skills, appearance palette, bell quest, portal link, contracts, world flags and trade history. Characters from schemas 1–3 receive the Sunwarden appearance, keep their cloak palette and start the Keystone quest at zero. An older save inside a restricted mine returns to town on joining. Characters from schema 4 retain their appearance, current health, existing Keystones, Prime Crystal completion, tasks, node timers and pending drops.

## Classes and recovery

- **Existing characters** start as Arcanists with zero charge and no class skill cooldowns. Existing Aether cooldowns, hit timestamps from attacks and healing tonic cooldowns carry over. No new items or quest credit are created during migration.
- **New characters** may choose any class independently of their hero design. The IDs in `vale/classes.js` are 0 Arcanist, 1 Bastion, 2 Nightblade and 3 Lifebinder. New Bastions begin with 140 HP and other classes begin with 100 HP.
- **Changing class** requires a town sanctuary and five seconds since the last attack, incoming hit or prior switch. Press L to change class or hero. Changing class resets combo points and charge, caps current health at the new maximum and preserves all skill deadlines. Switching to a higher maximum does not instantly heal the player.
- **Recovery drills** should compare `hero`, `job`, `charge`, `skill_a_at`, `skill_b_at`, `ultimate_at`, `hurt_at` and `attacked_at` in a recovered copy. Deadlines are Unix milliseconds. Elapsed time during downtime counts toward cooldowns. PvE charge persists. Arena charge, opt-in, temporary buffs and combo points are transient.

After migration the realm persists pending personal drops and collection state in the same SQLite store. Repeat uncollected currency from one spawn accumulates in one stack at the latest drop location. An eligible keystone stays in the world for that character until collected. Restart checks should cover both sides of a pickup, gate eligibility and the Prime Crystal receipt. Opt-in duels award no loot.

## Trading rules

| Counter | Server checks |
| --- | --- |
| Pip at (−3, 14) | Buy or sell at fixed prices. List, buy or cancel entire lots online. |
| Sella at (3, 6) | Spend ingredients and Lumen Shards to brew a tonic or advance one binding tier. |
| Reed at (3, 15) | Deliver one rotating contract per account per UTC day. |

Players must be within 2.6 metres of the correct counter in the field. The first three tonics and one scale before Orra's quest completion are reserved from sales. The scale is also reserved from crafting and contracts. Prices, recipes and the five-day rotation live in `vale/catalog.js`. The realm checks these rules in `realm/economy.mjs`.

A lot contains 1–99 units and costs 1–99,999 Lumen Shards for the whole lot. Each account may post five open lots. The realm accepts 60 in total. Trade intake stops above 1,000,000 units per item or 1,000,000,000 Lumen Shards. Existing holdings, ordinary loot and escrow returns are preserved. The realm waits 300 ms between successful mutations per account. Market refreshes are limited to one per 500 ms.

## Verify a disputed trade

On a restored copy, inspect the requested lot and receipts using read-only SQL. Bind the numeric lot ID to the parameter in each query.

```sql
SELECT id, seller_id, buyer_id, status, item, qty, price, created_at, closed_at
FROM listings WHERE id = ?;

SELECT player_id, action, item, qty, gold_delta, gold_after, recorded_at
FROM trade_log WHERE listing_id = ? ORDER BY recorded_at;
```

The seller's items leave the pack at listing time. A single SQLite transaction closes the open row, transfers all goods, debits the buyer, credits the seller even when disconnected, and writes the buyer's receipt. The settled listing records the seller's corresponding credit. Only the owner can cancel. Closed IDs stay retired. A retry with the same account and request ID cannot commit again. Refresh the market after reconnecting.

This release has no fees, expiry, partial fills, direct gifts or automated fraud detection. Review growth of `listings`, `trade_log` and the claim tables before longer trials. Deleting receipts can invalidate replay protection. Offline practice shares vendor, forge and contract rules, keeps a short local receipt history and has no access to the player market or online economy.
