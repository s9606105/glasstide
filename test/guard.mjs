// Guard / parry checks against a husk and the boss. Exits non-zero on failure.
import * as THREE from '/tmp/soulsdeps/node_modules/three/build/three.module.js';
import { createGame } from '../src/game.js';
const dt = 1 / 60; let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
function setup() {
  const g = createGame(THREE, { headless: true, seed: 3 }); const P = g.player;
  for (let i = 0; i < 5; i++) g.update(dt, {});
  const h = g.enemies.find(e => e.kind === 'husk'); g.enemies.forEach(e => { if (e !== h) { e.dead = true; e.hp = 0; } });
  h.pos.set(P.pos.x, 0, P.pos.z - 2.0); h.yaw = 0; P.yaw = Math.PI; // face each other
  h.state = 'attack'; h.t = 0; h.atk = g.EA ? g.EA.hook : null; h.hitSet.clear();
  return { g, P, h };
}
// frames until the first hit window of hook (t0 0.78)
const run = (g, n, inp = {}) => { for (let i = 0; i < n; i++) g.update(dt, inp); };
{ // parry: press guard ~0.1s before the hit
  const { g, P, h } = setup(); if (!h.atk) { console.log('EA not exported'); process.exit(1); }
  const hp0 = P.hp; run(g, Math.round(0.70 / dt)); run(g, 30, { guard: true });
  ok(P.hp === hp0, 'parry takes no damage (hp ' + P.hp + ')'); ok(h.state === 'parried' || h.state === 'critted', 'husk is parried: ' + h.state);
  run(g, 2, { events: ['light'] }); run(g, 3);
  ok(P.state === 'crit', 'riposte after parry: ' + P.state);
}
{ // block: guard held well before the hit → chip damage, stamina loss
  const { g, P, h } = setup(); const hp0 = P.hp;
  run(g, 10); run(g, Math.round(0.9 / dt), { guard: true });
  ok(P.hp < hp0 && hp0 - P.hp <= 4, 'block = chip damage only (' + (hp0 - P.hp) + ')'); ok(P.st < P.maxSt, 'block costs stamina'); ok(h.state === 'attack' || h.state === 'chase', 'husk not parried by a held guard: ' + h.state);
}
{ // guard break: empty stamina
  const { g, P, h } = setup(); P.st = 3; P.stDelay = 9;
  run(g, 10); run(g, Math.round(0.9 / dt), { guard: true });
  ok(P.state === 'guardBreak', 'guard breaks at empty stamina: ' + P.state);
}
{ // no guard → full hit
  const { g, P, h } = setup(); const hp0 = P.hp; run(g, Math.round(1.0 / dt));
  ok(hp0 - P.hp >= 15, 'unguarded hook hurts (' + (hp0 - P.hp) + ')');
}
{ // attack from behind is not blocked
  const { g, P, h } = setup(); P.yaw = 0; const hp0 = P.hp; run(g, 10); run(g, Math.round(0.9 / dt), { guard: true });
  ok(hp0 - P.hp >= 15, 'guard does not cover the back (' + (hp0 - P.hp) + ')');
}
{ // boss parry removes poise
  const g = createGame(THREE, { headless: true, seed: 2 }), P = g.player, B = g.boss;
  g.enemies.forEach(e => { e.dead = true; e.hp = 0; }); g.story.seen.intro_vasku = true; P.pos.set(-16, 0, -66.4); g.update(dt, { events: ['use'] }); run(g, 200);
  P.pos.set(B.pos.x, 0, B.pos.z + 3); P.yaw = Math.PI; B.yaw = 0;
  B.atk = g.BA.sweep; B.atkKey = 'sweep'; B.state = 'attack'; B.t = 0; B.hitSet.clear();
  const h0 = g.BA.sweep.hits[0].t0, p0 = B.poise, hp0 = P.hp;
  let f = 0; while (B.t < h0 - 0.1 && f++ < 400) g.update(dt, {});
  run(g, 20, { guard: true });
  ok(P.hp === hp0, 'boss swing parried, no damage'); ok(B.poise < p0 - 30 || B.state === 'broken', 'boss poise drops ' + p0 + ' → ' + B.poise);
}
process.exit(fail ? 1 : 0);
