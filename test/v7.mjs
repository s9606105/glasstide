// v7: progression (attributes, weapons, arts, lamp arts), boss holds/branches, save migration.
import * as THREE from '/tmp/soulsdeps/node_modules/three/build/three.module.js';
import { createGame } from '../src/game.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const mk = (o = {}) => { const log = []; const g = createGame(THREE, { headless: true, ui: { toast: t => log.push(t) }, ...o }); g.W.noSave = true; g.log = log; return g; };
const step = (g, n = 1, inp = {}) => { for (let i = 0; i < n; i++) g.update(1 / 60, inp); };
const press = (g, e, n = 1) => { g.update(1 / 60, { events: [e] }); step(g, n); };
const skip = g => { let k = 0; while (g.cine && k++ < 50) { g.cineSkip(); step(g, 5); } };
const grab = (g, id) => { const q = g.pickups.find(x => x.id === id); g.player.pos.copy(q.pos); step(g, 3); skip(g); step(g, 2); press(g, 'use', 5); skip(g); step(g, 30); return q.taken; };
const clear = g => g.enemies.forEach(e => { e.dead = true; e.hp = 0; e.pos.set(400, 0, 400); });

// --- attributes and leveling
{
  const g = mk(); skip(g); const p = g.player;
  ok(g.gear().level === 1 && p.maxHp === 120 && p.maxSt === 100 && p.maxFp === 40, 'start: level 1, 120/100/40');
  p.shards = 0; ok(!g.levelUp('vig'), 'cannot level without shards');
  p.shards = 99999; p.pos.set(30, 0, -60); ok(!g.levelUp('vig'), 'cannot level away from a lantern');
  g.debug.respawn(); step(g, 2); ok(g.canLevel, 'can level beside the lantern');
  const c1 = g.levelCost(1); const s0 = p.shards; ok(g.levelUp('vig') && p.attrs.vig === 11 && p.shards === s0 - c1 && p.maxHp === 126 && p.hp === 126, 'level vig: cost ' + c1 + ', hp 126');
  p.shards = 1e9; const hpAt = []; for (let v = 12; v <= 99; v++) { g.levelUp('vig'); if ([40, 60, 80, 99].includes(v)) hpAt.push(p.maxHp); }
  console.log('  hp at vig 40/60/80/99', hpAt.join(' / '));
  ok(p.attrs.vig === 99 && hpAt[0] === 300 && hpAt[1] === 360 && hpAt[2] === 390 && hpAt[3] >= 395 && hpAt[3] <= 400, 'hp soft caps at 40 / 60 / 80, max attribute 99');
  ok(!g.levelUp('vig') && p.attrs.vig === 99, 'cannot go past 99');
  const costs = [1, 10, 20, 30].map(L => g.levelCost(L)); console.log('  level costs', costs.join(' / '));
  ok(costs[0] < costs[1] && costs[1] < costs[2], 'costs rise');
  // scaling with soft caps
  const ar = d => { p.attrs.dex = d; return g.attackPower('blade'); };
  const a10 = ar(10), a40 = ar(40), a60 = ar(60), a80 = ar(80), a99 = ar(99);
  console.log('  blade power dex10/40/60/80/99', [a10, a40, a60, a80, a99].map(x => x.toFixed(2)).join(' '));
  ok((a40 - a10) / 30 > (a60 - a40) / 20 && (a60 - a40) / 20 > (a80 - a60) / 20 && (a80 - a60) / 20 > (a99 - a80) / 19, 'damage scaling has three soft caps');
  ok(g.levelCost(100) > g.levelCost(50) && g.levelCost(300) > g.levelCost(100), 'level cost keeps rising (L100 ' + g.levelCost(100) + ', L300 ' + g.levelCost(300) + ')');
}
// --- weapons: pickup, equip, movesets, requirements
{
  const g = mk(); skip(g); const p = g.player;
  ok(!g.equip('hook'), 'cannot equip a weapon not found yet');
  ok(grab(g, 'w_hook') && p.owned.includes('hook'), 'picked up 潮鉤 on the map'); clear(g);
  ok(g.equip('hook') && p.wpn === 'hook' && p.rig.wg.hook.visible && !p.rig.wg.blade.visible, 'equip hook swaps the model');
  // a 4-hit chain
  p.pos.set(0, 0, -10); p.st = 999; p.maxSt = 999; const keys = [];
  for (let i = 0; i < 4; i++) { press(g, 'light', 1); keys.push(g.WEAPONS.hook.light.indexOf(p.atk)); step(g, 18); }
  ok(keys.join() === '0,1,2,3', 'hook light chain has 4 different attacks (' + keys + ')');
  step(g, 40);
  g.update(1 / 60, { events: ['heavyDown'] }); step(g, 10); g.update(1 / 60, { events: ['heavyUp'] }); step(g, 2);
  ok(p.atk === g.WEAPONS.hook.heavy, 'hook heavy is the spin');
  const y0 = p.yaw; step(g, 30); ok(Math.abs(Math.atan2(Math.sin(p.yaw - y0), Math.cos(p.yaw - y0))) < 0.05, 'spin turns a full circle');
  step(g, 30);
  // spear needs dex 12
  ok(grab(g, 'w_spear') && grab(g, 'w_maul'), 'picked up 鏡槍 and 沉鐘槌');
  g.log.length = 0; g.equip('maul'); ok(g.log.some(t => t.includes('屬性不足')), 'maul below 鐵骨 14 warns');
  const weak = g.attackPower('maul'); p.attrs.str = 14; ok(g.attackPower('maul') > weak * 1.5, 'meeting the requirement removes the ×0.6');
  g.equip('spear'); ok(g.WEAPONS.spear.light[0].hits[0].range > g.WEAPONS.blade.light[0].hits[0].range + 0.8, 'spear reaches further');
  const ws = g.WEAPONS; const sig = w => [w.light.length, w.light[0].dur, w.heavy.hits[0].arc, w.art.name].join();
  ok(new Set(Object.values(ws).map(sig)).size === 4, '4 weapons with different chains, heavies and arts');
}
// --- weapon arts hit things, cost FP; lamp arts
{
  const g = mk(); skip(g); const p = g.player; const e = g.enemies[0]; e.pos.set(0, 0, -15); e.state = 'idle';
  p.pos.set(0, 0, -11.5); p.yaw = Math.PI; step(g, 1);
  const hp0 = e.hp, fp0 = p.fp; press(g, 'art', 70);
  ok(p.fp === fp0 - 14, 'blade art costs 14 燈光'); ok(e.hp < hp0, 'blade art 燈焰斬 hits (' + hp0 + '→' + e.hp + ')');
  p.fp = 3; g.log.length = 0; press(g, 'art', 3); ok(g.log.some(t => t.includes('燈光不足')) && p.state !== 'attack', 'art refused when 燈光 is too low');
  p.fp = p.maxFp; g.log.length = 0; press(g, 'cast', 3); ok(g.log.some(t => t.includes('還沒有學會')), 'no lamp art before finding one');
  grab(g, 'sp_bolt'); grab(g, 'sp_blaze');
  ok(p.spells.join() === 'bolt,blaze', 'picked up both lamp arts');
  clear(g); e.dead = false; e.hp = e.maxHp; e.pos.set(0, 0, -22); e.state = 'idle'; p.pos.set(0, 0, -12); p.yaw = Math.PI; step(g, 1);
  const h1 = e.hp; press(g, 'cast', 60); ok(e.hp < h1, '燈火彈 flies and hits at 10 m (' + h1 + '→' + e.hp + ')');
  g.update(1 / 60, { events: ['spellNext'] }); step(g, 2); ok(p.spell === 1, 'switch lamp art');
  const base = g.attackPower(); p.fp = p.maxFp; press(g, 'cast', 70); ok(p.buffT > 25 && Math.abs(g.attackPower() / base - 1.2) < 0.01, '燈刃 buff +20%');
  p.buffT = 0.01; step(g, 3); ok(p.buffT === 0, 'buff runs out');
  // hook art: i-frames during the dash
  g.equip('blade'); p.owned.push('hook'); g.equip('hook'); p.fp = p.maxFp; p.pos.set(0, 0, -12); step(g, 1);
  g.update(1 / 60, { events: ['art'] }); step(g, 6); ok(p.inv > 0, 'hook art dash is invulnerable early'); step(g, 60);
  // maul art damages all around
  p.owned.push('maul'); p.attrs.str = 14; g.equip('maul'); p.fp = p.maxFp; p.st = p.maxSt;
  const ring = [[2, 0], [-2, 0], [0, 2]].map(([x, z], i) => { const en = g.enemies[i]; en.dead = false; en.hp = en.maxHp; en.pos.set(x, 0, -12 + z); en.state = 'idle'; return en; });
  p.pos.set(0, 0, -12); step(g, 1); skip(g); press(g, 'art', 90);
  ok(ring.every(en => en.hp < en.maxHp || en.dead), 'maul art 鳴鐘 hits enemies on every side');
}
// --- saves: new fields round-trip; a v6 save (no pl) loads at level 1
{
  const g = mk(); skip(g); const p = g.player; p.shards = 99999; g.debug.respawn(); step(g, 2);
  g.levelUp('str'); g.levelUp('str'); g.levelUp('lamp'); p.owned.push('spear'); g.pickups.find(x => x.id === 'w_spear').taken = true;
  g.pickups.find(x => x.id === 'sp_bolt').taken = true; p.spells.push('bolt');
  g.equip('spear'); const d = JSON.parse(JSON.stringify(g.save()));
  const g2 = mk(); ok(g2.load(d), 'v7 save loads'); const q = g2.player;
  ok(q.attrs.str === 12 && q.attrs.lamp === 11 && q.wpn === 'spear' && q.rig.wg.spear.visible && q.spells.includes('bolt'), 'attributes, weapon and lamp arts restored');
  ok(q.maxFp === 44 && q.hp === q.maxHp, 'derived stats recomputed');
  const old = JSON.parse(JSON.stringify(d)); delete old.pl; old.taken = ['oil', 'vital', 'whet'];
  const g3 = mk(); ok(g3.load(old), 'old (v6) save without attributes loads');
  const r = g3.player; ok(r.attrs.vig === 10 && r.wpn === 'blade' && r.maxHp === 140 && r.maxHeals === 5 && Math.abs(r.dmgMul - 1.15) < 1e-6, 'old save: level 1, long sword, old items still count (hp 140)');
  const bad = JSON.parse(JSON.stringify(d)); bad.pl = { attrs: { vig: 'x', str: 9999 }, wpn: 'nope', spell: 7 };
  const g4 = mk(); ok(g4.load(bad) && g4.player.attrs.vig === 10 && g4.player.attrs.str === 99 && g4.player.wpn === 'blade', 'garbage in a save is clamped');
}
if (process.argv[2] !== 'noboss') {
  // every boss: holds (with two glints), branches, feints and the new phase-2 moves all happen, and nothing gets stuck
  for (const id of ['vasku', 'ilei', 'odrin', 'hel']) {
    const glints = [0, 0]; const g = mk({ sfx: { glint: k => glints[k ? 1 : 0]++ } }); skip(g);
    const b = g[id], p = g.player; for (const x of g.bosses) if (x !== b) x.defeated = true;
    g.debug.startBoss(b); skip(g); p.pos.copy(b.pos).add(new g.THREE.Vector3(0, 0, 3.5)); g.enemies.forEach(e => { e.dead = true; e.hp = 0; });
    const keys = new Set(), seenHold = []; let frozen = 0, maxStill = 0, lastT = -1, still = 0, sawP2 = new Set();
    for (let f = 0; f < 60 * 150; f++) {
      p.hp = p.maxHp; if (p.state === 'dead') g.debug.setP('idle');
      if (f === 60 * 75) { b.hp = Math.floor(b.maxHp * 0.45); b.pendingPhase = true; }
      // keep the player at a mix of ranges so near and far picks all happen
      if (f % 240 === 0) { const r = [2.5, 6, 11][(f / 240) % 3]; const a = (f / 240) * 1.3; p.pos.set(b.pos.x + Math.sin(a) * r, 0, b.pos.z + Math.cos(a) * r); }
      step(g, 1);
      if (b.state === 'attack') { keys.add(b.atkKey); if (b.phase === 2) sawP2.add(b.atkKey); if (b.holdT > 0) { if (b.t === lastT) still++; else still = 0; maxStill = Math.max(maxStill, still); frozen++; } lastT = b.t; }
      if (b.hp <= 0 || b.defeated) { b.hp = b.maxHp; }
    }
    const S = g.W.stats; console.log('  ' + id, 'holds', S.bossHolds | 0, 'links', S.bossLinks | 0, 'glints', glints.join('/'), 'moves', [...keys].join(','));
    ok((S.bossHolds | 0) >= 3 && glints[0] >= 3 && glints[1] >= 3, id + ': delayed swings happen, each with a start and a release glint');
    ok((S.bossLinks | 0) >= 2, id + ': branching follow-ups happen');
    ok(maxStill > 10, id + ': the clock really stops during a hold');
    const newP2 = { ilei: 'mirrorRain', odrin: 'reap3', hel: 'lampRain' }[id];
    if (newP2) ok(sawP2.has(newP2), id + ': new phase-2 move ' + newP2 + ' is used');
    ok(['idle', 'attack', 'evade', 'broken', 'phase', 'critted'].includes(b.state), id + ': ends in a normal state (' + b.state + ')');
  }
  // a hold never makes a swing land with no warning: every hold has glint 0 then glint 1 before the hit window opens
  {
    const order = []; const g = mk({ sfx: { glint: k => order.push('g' + (k ? 1 : 0)), bigSwing: () => order.push('swing') } }); skip(g);
    const b = g.hel; for (const x of g.bosses) if (x !== b) x.defeated = true; g.debug.startBoss(b); skip(g);
    const p = g.player; g.enemies.forEach(e => { e.dead = true; e.hp = 0; });
    for (let f = 0; f < 60 * 120; f++) { p.hp = p.maxHp; if (p.state === 'dead') g.debug.setP('idle'); p.pos.copy(b.pos).add(new g.THREE.Vector3(0, 0, 3)); step(g, 1); }
    const s = order.join(' '); const bad = s.match(/g0 swing/g);
    ok(!bad && (s.match(/g0 g1/g) || []).length >= 3, 'hold order is always glint → release cue → swing (' + (s.match(/g0 g1/g) || []).length + ' holds)');
  }
}
console.log(fails ? fails + ' FAIL' : 'ALL PASS'); process.exitCode = fails ? 1 : 0;
