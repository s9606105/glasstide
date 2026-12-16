// v15: first-ten-minutes lessons — once-only tips that fire when each skill first matters, a gentler first husk, no new kinds early.
import * as THREE from '/tmp/soulsdeps/node_modules/three/build/three.module.js';
import { createGame } from '../src/game.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const mk = coach => { const tips = [], g = createGame(THREE, { headless: true, coach, ui: { toast() {}, bark() {}, tip: id => tips.push(id) } }); g.W.noSave = true; g.tips = tips; return g; };
const step = (g, n = 1, inp = {}) => { for (let i = 0; i < n; i++) g.update(1 / 60, inp); };
const skip = g => { let k = 0; while (g.cine && k++ < 50) { g.cineSkip(); step(g, 5); } };
const d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const firstHusk = g => g.enemies.find(e => e.novice);
const only = (g, keep) => g.enemies.forEach(e => { if (!keep.includes(e)) { e.dead = true; e.hp = 0; e.pos.set(400, 0, 400); } });
{
  const g = mk(true); skip(g); const h = firstHusk(g); only(g, [h]);
  ok(h && Math.abs(h.home.z + 13) < 0.1, 'the first husk on the path is the gentle one');
  g.player.pos.set(h.pos.x, 0, h.pos.z + 6); g.player.yaw = Math.PI; g.debug.setP('idle');
  let slowSeen = false, hits = 0;
  for (let i = 0; i < 60 * 20 && g.tips.length < 3; i++) { step(g); if (g.W.slow < 0.5) slowSeen = true; g.player.hp = Math.max(g.player.hp, 60); }
  ok(g.tips[0] === 'lock', 'first lesson when it comes at you: lock on (' + g.tips.join(',') + ')');
  ok(g.tips.includes('dodge') && slowSeen, 'its first swing slows time and teaches the roll');
  ok(g.tips.includes('guard'), 'after two clean hits taken: guard lesson');
  const n = g.tips.length; step(g, 600); ok(g.tips.filter(t => t === 'dodge').length === 1, 'each lesson shows once');
}
{ // novice husk: softer and slower than the same husk with lessons off
  const run = coach => { const g = mk(coach); skip(g); const h = firstHusk(g); only(g, [h]); g.player.pos.set(h.pos.x, 0, h.pos.z + 1.6); g.player.yaw = Math.PI; g.debug.setP('idle');
    let atk = 0, prev = h.state; const hp0 = g.player.hp; let taken = 0;
    for (let i = 0; i < 60 * 15; i++) { step(g); if (h.state === 'attack' && prev !== 'attack') atk++; prev = h.state; if (g.player.hp < 40) { taken += g.player.maxHp - g.player.hp; g.player.hp = g.player.maxHp; } }
    taken += g.player.maxHp - g.player.hp; return { atk, taken, tips: g.tips }; };
  const on = run(true), off = run(false);
  ok(on.atk < off.atk, 'gentle husk swings less often (' + on.atk + ' vs ' + off.atk + ' in 15 s)');
  ok(on.taken / Math.max(1, on.atk) < off.taken / Math.max(1, off.atk) * 0.75, 'and each swing hurts less');
  ok(!off.tips.length, 'with 新手提示 off no lessons fire');
}
{ // parry lesson after two blocks; heal and stamina lessons
  const g = mk(true); skip(g); const h = firstHusk(g); only(g, [h]);
  Object.assign(g.story ? g.story.seen : {}, {});
  g.player.pos.set(h.pos.x, 0, h.pos.z + 1.6); g.player.yaw = Math.PI; g.debug.setP('idle');
  for (let i = 0; i < 60 * 25 && !g.tips.includes('parry'); i++) { step(g, 1, { guard: true }); g.player.hp = g.player.maxHp; g.player.st = g.player.maxSt; }
  ok(g.tips.includes('parry'), 'after blocking twice: parry lesson (' + g.tips.join(',') + ')');
  g.player.hp = Math.round(g.player.maxHp * 0.3); step(g, 3); ok(g.tips.includes('heal'), 'low HP with lamp oil left: heal lesson');
  g.player.st = 0; step(g, 2); ok(g.tips.includes('stam'), 'empty stamina: stamina lesson');
}
{ // lessons are remembered by the save
  const g = mk(true); skip(g); const h = firstHusk(g); only(g, [h]); g.player.pos.set(h.pos.x, 0, h.pos.z + 6); g.debug.setP('idle');
  for (let i = 0; i < 600 && !g.tips.length; i++) step(g);
  const d = g.save(); const g2 = mk(true); g2.load(d); skip(g2); const h2 = firstHusk(g2); only(g2, [h2]);
  g2.player.pos.set(h2.pos.x, 0, h2.pos.z + 6); g2.debug.setP('idle'); step(g2, 300);
  ok(g.tips.includes('lock') && !g2.tips.includes('lock'), 'a lesson seen before a reload does not show again');
}
console.log(fails ? fails + ' FAIL' : 'ALL PASS'); process.exit(fails ? 1 : 0);
