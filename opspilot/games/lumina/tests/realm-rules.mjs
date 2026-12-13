// Fast deterministic checks for long timers. Use real rules and SQLite, with
// a simulated clock and test sockets only. No direct reward or teleport writes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { openStore } from '../realm/store.mjs';
import { createRealm } from '../realm/rules.mjs';

function simulation(t) {
  t.mock.timers.enable({ apis: ['Date'], now: 1_800_000_000_000 });
  const dir = mkdtempSync(join(tmpdir(), 'lumina-rules-'));
  const store = openStore(dir);
  const world = createRealm(store);
  t.after(() => {
    world.stop();
    store.close();
    rmSync(dir, { recursive: true, force: true });
  });
  function tick(frames) {
    for (let frame = 0; frame < frames; frame++) {
      t.mock.timers.tick(world.frame);
      world.tick();
    }
  }
  function player(name) {
    const id = store.create(name, randomBytes(64), randomBytes(24), 0, Date.now());
    const socket = {
      send(msg) { if (msg.type === 'snapshot') this.last = msg; },
      close() { world.leave(id, this); }
    };
    const join = () => world.join(id, socket, Date.now() + 3600000);
    join();
    return {
      join, leave: () => socket.close(),
      data: () => world.me(id),
      frame: () => socket.last,
      act: action => world.message(id, socket, { type: 'action', action }, Date.now()),
      steer: (dx, dy) => world.message(id, socket, { type: 'input', dx, dy }, Date.now())
    };
  }
  function walk(players, dx, dy, units) {
    for (let i = 0; i < units * 4; i++) {
      if (i % 2 === 0) for (const p of players) p.steer(dx, dy);
      tick(1);
    }
    for (const p of players) p.steer(0, 0);
  }
  return { tick, player, walk };
}

test('dodge, disconnected participant credit, actual respawn and no stale credit', t => {
  const { player, tick, walk } = simulation(t);
  const a = player('Moth'), b = player('Lily');
  walk([a, b], 0, -1, 5);
  for (const p of [a, b]) p.act('interact');
  walk([a, b], 0, -1, 14);
  assert.ok(a.frame().enemy.windupAt > Date.now());
  b.act('attack');
  b.leave();
  walk([a], 0, 1, 2);
  tick(25);
  assert.equal(a.data().hp, 100, 'leaving the ring evaded the hit');
  walk([a], 0, -1, 2);
  for (let i = 0; i < 6; i++) {
    a.act('attack');
    tick(10);
  }
  b.join();
  assert.equal(b.data().quest, 2);
  assert.equal(b.data().inventory.scale, 1);
  assert.equal(b.data().keys, 0, 'reconnecting does not skip a keystone pickup');
  const unclaimed = structuredClone(b.data().drops);
  assert.ok(unclaimed.some(d => d.tier===1), 'a disconnected ally keeps their pending relic');
  assert.equal(a.data().inventory.scale, 1);
  b.leave();
  tick(360);
  assert.equal(a.frame().enemy.alive, true);
  assert.equal(a.frame().enemy.hp, a.frame().enemy.maxHp);
  for (let i = 0; i < 7; i++) {
    a.act('attack');
    tick(10);
  }
  b.join();
  assert.equal(a.data().inventory.scale, 2);
  assert.equal(b.data().inventory.scale, 1, 'new cycle needs a new contribution');
  assert.deepEqual(b.data().drops, unclaimed, 'stale credit cannot duplicate or relocate a pending drop');
  assert.equal(a.data().drops.filter(d => d.tier===1).length, 1, 'only one pending relic for the same tier');
  tick(600);
  assert.equal(a.data().hp, a.data().maxHp);
  assert.equal(a.data().y, 14, 'defeat returns the player home');
  assert.equal(a.data().inventory.scale, 2);
});

test('collision, rate-limited gathering and the fifth success yield bonus', t => {
  const { player, tick, walk } = simulation(t);
  const p = player('Sable');
  walk([p], 1, 0, 6);
  walk([p], 0, -1, 6);
  assert.ok(p.data().y > 12, 'hut collision');
  walk([p], -1, 0, 6);
  walk([p], 0, -1, p.data().y - 2);
  walk([p], 1, 0, 10);
  for (let i = 1; i <= 5; i++) {
    p.act('interact');
    tick(159);
    p.act('interact');
    assert.equal(p.data().mining, i);
    tick(3);
  }
  assert.equal(p.data().inventory.ore, 6);
  assert.equal(p.data().gold, 20);
  p.leave();
  p.join();
  assert.equal(p.data().mining, 5);
  assert.equal(p.data().inventory.ore, 6);
});

test('a restored bell and two successes in each craft unlock a persistent companion', t => {
  const {player,tick,walk}=simulation(t)
  const p=player('Mulberry')
  walk([p],0,-1,5)
  p.act('interact')
  walk([p],0,-1,14)
  for(let n=0;n<7;n++){p.act('attack');tick(11)}
  walk([p],0,1,14)
  p.act('interact')
  assert.equal(p.data().quest,3)
  assert.equal(p.data().companion,0)
  walk([p],0,-1,7)
  walk([p],1,0,10)
  p.act('interact');tick(161);p.act('interact')
  walk([p],-1,0,20)
  p.act('interact')
  assert.equal(p.data().companion,0)
  tick(161);p.act('interact')
  const type=p.data().inventory.pearl?2:1
  assert.equal(p.data().companion,type)
  p.leave();p.join()
  assert.equal(p.frame().players[0].companion,type)
})
