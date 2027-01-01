# Realm of Lumina · 8.0.0

[Player route and companion controls](field-guide.md#bellspire-and-the-thirteenth-hour)

## Game audit and release plan

The 7.0 save already knew who rescued Iona. The hall, belfry, registry, engine and Lantern Crown supplied the journey. The missing payoff was a companion who remembered that journey, a last encounter and a visible consequence for Glass Lane. This review covered the two game engines, the shared character store, game interfaces and release builds. Physical device performance and long-running public servers need separate measurement.

| Area reviewed | Finding | Work in this release |
| --- | --- | --- |
| Entry, roster and return visits | The two shores use different character representations. A second unlock could overwrite progress or grant it to another slot. | Read the original rescue flag on the current traveler. Check old saves, reconnects, companion orders and a second slot. |
| World and story | Changing the beam left a choice with no shared resolution. | Open the Court after the registry, engine and relay. The first dial decides the epilogue. Iona takes the other so both groups survive. The beam, residents and journal remember the outcome. |
| Bosses, weapons and healing | A permanent automatic attacker could farm enemies without a player or interfere with duels. | Require player engagement, validate hits on the host and suppress assistance in competitive encounters. Add three marked attacks and a delayed second hit to the Collector. |
| Exploration, sailing and fishing | The offshore lens hunts and the castle ending were disconnected. | Link both to a cosmetic sail. Leave fishing rewards, hull stats, chart travel and refit costs intact. |
| Crafting, farming, housing, trade and equipment | Changing existing balances could invalidate paid-in resources. | Keep existing progression and gear intact. Issue the throne reward once per traveler, including when both players help defeat the same enemy. |
| Escort and visuals | Replacing the existing pet would remove an earned character. An immobile rescued NPC would duplicate Iona. | Render her beside the traveler and pet, aboard the skiff and during casts. Leave a note in the belfry. Add a crown effect after the throne. |
| Navigation, accessibility and recovery | A long return after falling in the castle interrupted the sequence. Distant enemies were hard to see at low quality. | Resume at a safe landing on the same floor. Keep elites visible. Add a six-step journal, next landmark, touch controls and explicit cooldowns. |
| Hosting and delivery | The online game serves compiled files. The offline build has its own browser save. | Build the host, client and single-file game together. Check both entry points and the portal handoff. |

## Order of work

1. Preserve existing rescue and character progress, then close the castle story and make both endings reachable.
2. Connect combat, personal rewards and orders across travel. Check that another player cannot trigger Iona or claim the same payout twice.
3. Add the court, models, sailing reward, touch controls and return paths. Run the gameplay suites and exercise the standalone release in a browser.

## Verification for future releases

From the game directory run `npm run test:lumina`. In `accord`, run `node tools/build.mjs`, `node tools/portal.mjs .`, `node --test --test-concurrency=1 tests/*.test.mjs` and `python tools/browser_smoke.py` with Chromium available. Run graphics and multiplayer load checks separately on small runners.

For the next balance pass, compare first-time arrival at the belfry to arrival at the throne, record where parties fall and check the second phase on real low-power phones. Test a party with different beam choices on a full server before adjusting enemy health or cast speed.
