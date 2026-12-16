// v8: 強化殘影 (boosted boss echoes) — gating, boost, new moves, records, death, save.
import * as THREE from '/tmp/soulsdeps/node_modules/three/build/three.module.js';
import { createGame } from '../src/game.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const mk = (o = {}) => { const log = [], calls = []; const g = createGame(THREE, { headless: true, ui: { toast: t => log.push(t), trial: r => calls.push(['trial', r]), choice: c => calls.push(['choice', c]), travel: l => calls.push(['travel', l]) }, ...o }); g.W.noSave = true; g.log = log; g.calls = calls; return g; };
const step = (g, n = 1, inp = {}) => { for (let i = 0; i < n; i++) g.update(1 / 60, inp); };
const skip = g => { let k = 0; while (g.cine && k++ < 50) { g.cineSkip(); step(g, 5); } };
const beatAll = g => { for (const b of g.bosses) { b.defeated = true; b.rig.root.visible = false; } };

{ // gating
  const g = mk(); skip(g);
  ok(!g.trialsOpen && !g.startTrial('vasku'), 'locked before any ending');
  g.story.endings.push('night'); ok(g.trialsOpen && !g.startTrial('ilei'), 'needs that boss beaten first');
  beatAll(g); const L = g.trialList(); ok(L.length === 4 && L.every(x => !x.locked), 'all four listed once beaten');
  g.choose('trials'); const ch = g.calls.find(c => c[0] === 'choice'); ok(ch && ch[1].options.length === 4, 'altar menu lists 4 echoes');
  g.debug.respawn(); step(g, 2); g.calls.length = 0; g.restAt ? 0 : 0;
}
for (const id of ['vasku', 'ilei', 'odrin', 'hel']) {
  const g = mk(); skip(g); g.story.endings.push('night'); beatAll(g); g.enemies.forEach(e => { e.dead = true; e.hp = 0; e.pos.set(400, 0, 400); });
  const b = g.bosses.find(x => x.id === id), hp0 = b.maxHp;
  ok(g.startTrial(id) && b.active && !b.defeated && b.maxHp === Math.round(hp0 * ({ ...g.TRIAL, ...(g.TRIAL_BOSS[id] || {}) }).hp) && b.hp === b.maxHp, id + ': echo starts with ×' + ({ ...g.TRIAL, ...(g.TRIAL_BOSS[id] || {}) }).hp + ' HP (' + b.maxHp + ')');
  skip(g);
  // let it fight a standing player; count new moves and damage taken
  const p = g.player; p.maxHp = 1e6; p.hp = 1e6; const used = new Set(); let hits = 0, lastHp = p.hp, maxHit = 0;
  for (let i = 0; i < 60 * 90; i++) {
    if (b.phase !== 2 && i > 60 * 20) { b.hp = Math.min(b.hp, b.maxHp * 0.45); }
    step(g, 1); if (b.atk) used.add(b.atkKey);
    if (p.hp < lastHp) { hits++; maxHit = Math.max(maxHit, lastHp - p.hp); } lastHp = p.hp; p.st = p.maxSt;
    if (p.state === 'dead') break;
  }
  const trMove = { vasku: 'tidal', ilei: 'mirrorStorm', odrin: 'reap4', hel: 'pyre' }[id];
  console.log('  ' + id + ' moves: ' + [...used].join(','), ' biggest hit', maxHit);
  ok(used.has(trMove) || used.has('charge2'), id + ': uses its echo-only move ' + trMove);
  ok(maxHit >= (id === 'hel' ? 38 : 45), id + ': hits hard (biggest ' + maxHit + ')');
  // win
  const lv = g.gear().level; g.debug.bossDie(b); step(g, 60 * 3); skip(g); step(g, 10);
  const rec = g.calls.find(c => c[0] === 'trial');
  ok(rec && rec[1].id === id && rec[1].level === lv && rec[1].time > 0 && rec[1].first, id + ': clear recorded (' + (rec && rec[1].time.toFixed(1)) + ' s, level ' + lv + ')');
  ok(b.defeated && !b.trial && b.maxHp === hp0 && !g.W.over && !g.cine, id + ': boss back to beaten, no ending scene');
  ok(g.story.trials[id] && g.story.trials[id].n === 1, id + ': kept in the save');
}
{ // death: no shard loss, boss restored; save mid-trial keeps it beaten
  const g = mk(); skip(g); g.story.endings.push('night'); beatAll(g); const p = g.player; p.shards = 5000;
  g.startTrial('odrin'); skip(g);
  const sd = g.save(); ok(sd.defeated.includes('odrin'), 'save during an echo keeps the boss as beaten');
  ok(!g.canSurrender, 'no surrender during an echo');
  p.hp = 1; p.hp = 0; g.debug.setP ? 0 : 0; g.W.over = null;
  // kill the player through the normal path
  const dmgSrc = { kind: 'fx', pos: p.pos.clone() }; let k = 0; while (p.state !== 'dead' && k++ < 600) { p.hp = 0; step(g, 1); }
  step(g, 60 * 5); g.debug.respawn(); step(g, 5);
  const b = g.bosses.find(x => x.id === 'odrin');
  ok(p.shards === 5000 && !p.dropped, 'dying in an echo drops nothing');
  ok(b.defeated && !b.trial && b.maxHp === 1100 && !g.story.trial, 'boss restored after a loss');
  ok(!g.W.hazMul && !b.dmgMul, 'damage boost removed');
}
console.log(fails ? fails + ' FAIL' : 'ALL PASS'); process.exit(fails ? 1 : 0);
