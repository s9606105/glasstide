// v8 bot: fights a 強化殘影 with a high-level build. args: seed boss preset(l60|l90|l99) [tries]
import * as THREE from '/tmp/soulsdeps/node_modules/three/build/three.module.js';
import { createGame } from '../src/game.js';
const seed = +process.argv[2] || 1, bossId = process.argv[3] || 'vasku', pre = process.argv[4] || 'l90', tries = +process.argv[5] || 3;
const g = createGame(THREE, { headless: true, seed, ui: {} }); g.W.noSave = true;
if (process.argv[6]) Object.assign(g.TRIAL_BOSS[bossId] || g.TRIAL, JSON.parse(process.argv[6])); // per-boss override wins when present
const dt = 1 / 60, P = g.player, B = g[bossId];
const LV = { l60: { vig: 35, end: 20, str: 10, dex: 34, lamp: 10 }, l90: { vig: 45, end: 24, str: 10, dex: 50, lamp: 10 }, l99: { vig: 50, end: 25, str: 10, dex: 53, lamp: 10 } }[pre];
while (g.cine) { g.cineSkip(); g.update(dt, {}); }
Object.assign(P.attrs, LV); P.dmgMul = 1.6; P.bonusHp = 60; P.maxHeals = 6; g.recalc(true); // whetstones / vital shards / extra oil a late player has
g.story.endings.push('night'); for (const b of g.bosses) { b.defeated = true; b.rig.root.visible = false; }
g.enemies.forEach(e => { e.dead = true; e.hp = 0; e.pos.set(400, 0, 400); });
let left = [], wins = 0, losses = 0, att = 0, fightT = 0, times = [];
const begin = () => { att++; g.startTrial(bossId); while (g.cine) { g.cineSkip(); g.update(dt, {}); } fightT = 0; };
begin();
for (let f = 0; f < 60 * 60 * 20 && att <= tries; f++) {
  if (g.cine) g.cineSkip();
  const events = []; let my = 0, mx = 0; const d = Math.hypot(P.pos.x - B.pos.x, P.pos.z - B.pos.z);
  if (B.active && !P.lock) events.push('lock');
  if (B.state === 'attack') {
    const hs = B.atk.hits || [], h = hs.find(x => x.t0 > B.t - 0.05) || hs[0], ev = (B.atk.events || [{ t: 1 }]), evn = ev.find(e => e.t > B.t - 0.05) || ev[ev.length - 1], tHit = h ? h.t0 : evn.t, tt = B.t, close = d < 9;
    const holding = B.holdT != null && B.holdT > 0.24, justReleased = B.heldDone && B.atk.hold && tt < tHit - 0.04 && tt >= B.atk.hold.t;
    if (close && !holding && ((tt > tHit - 0.35 && tt < tHit - 0.15) || justReleased) && P.state !== 'roll') events.push('roll'), mx = 1;
    else if (d < 4) my = -1;
  } else if (B.state === 'broken') { my = d > 3 ? 1 : 0; events.push('light'); }
  else { if (d > 2.8) my = 1; else events.push(Math.random() < 0.3 ? 'heavyDown' : 'light'); }
  if (P.heavyHeld) events.push('heavyUp');
  if (P.hp < P.maxHp * 0.4 && P.heals > 0 && d > 6) events.push('heal');
  g.update(dt, { my, mx, events }); fightT += dt;
  if (P.state === 'dead' && P.t <= dt) { losses++; left.push(Math.round(100 * B.hp / B.maxHp) + '%@' + fightT.toFixed(0) + 's'); for (let i = 0; i < 300; i++) g.update(dt, {}); g.debug.respawn(); for (let i = 0; i < 10; i++) g.update(dt, {}); if (att < tries) begin(); else break; }
  else if (!g.story.trial && B.defeated && fightT > 1) { wins++; times.push(fightT.toFixed(0)); for (let i = 0; i < 200; i++) g.update(dt, {}); if (att < tries) begin(); else break; }
}
console.log(JSON.stringify({ boss: bossId, seed, pre, level: g.gear().level, hp: P.maxHp, wins, losses, times, left }));
