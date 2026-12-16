// v16: 輔助模式 — half damage taken, wider parry window; an echo won with it on (at any moment) is a clear, not a record.
import * as THREE from '/tmp/soulsdeps/node_modules/three/build/three.module.js';
import { createGame } from '../src/game.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const mk = (o = {}) => { const log = [], calls = []; const g = createGame(THREE, { headless: true, ...o, ui: { toast: t => log.push(t), trial: r => calls.push(r), bark() {}, choice() {} } }); g.W.noSave = true; g.log = log; g.calls = calls; return g; };
const step = (g, n = 1, inp = {}) => { for (let i = 0; i < n; i++) g.update(1 / 60, inp); };
const skip = g => { let k = 0; while (g.cine && k++ < 50) { g.cineSkip(); step(g, 5); } };
const calm = g => g.enemies.forEach(e => { e.dead = true; e.hp = 0; e.pos.set(400, 0, 400); });
{ // same husk, same seed: damage taken per hit with and without assist
  const hit = assist => { const g = mk({ assist }); skip(g); const h = g.enemies.find(e => e.kind === 'husk' && !e.novice); g.enemies.forEach(e => { if (e !== h) { e.dead = true; e.pos.set(400, 0, 400); } });
    g.player.pos.set(h.pos.x, 0, h.pos.z + 1.5); g.debug.setP('idle'); let first = 0, last = g.player.hp;
    for (let i = 0; i < 60 * 20 && !first; i++) { step(g); if (g.player.hp < last) first = last - g.player.hp; last = g.player.hp; } return first; };
  const off = hit(false), on = hit(true);
  ok(on > 0 && Math.abs(on - off * 0.5) <= 1, 'assist halves a husk hit (' + off + ' → ' + on + ')');
}
{ // parry window: the same guard press, 0.27 s before the blow, parries with assist and only blocks without
  const run = (assist, pressAt) => { const g = mk({ assist }); skip(g); const h = g.enemies.find(e => e.kind === 'husk' && !e.novice); g.enemies.forEach(e => { if (e !== h) { e.dead = true; e.pos.set(400, 0, 400); } });
    g.player.pos.set(h.pos.x, 0, h.pos.z + 1.5); g.player.yaw = Math.atan2(h.pos.x - g.player.pos.x, h.pos.z - g.player.pos.z); g.debug.setP('idle');
    let last = g.player.hp; for (let i = 0; i < 60 * 20; i++) { step(g, 1, i >= pressAt ? { guard: true } : {}); if (pressAt < 0 && g.player.hp < last) return { frame: i }; last = g.player.hp; if (pressAt >= 0 && i > pressAt + 40) break; }
    return { parries: g.W.stats.parries | 0, win: g.player.parryWin }; };
  const f = run(true, -1).frame, off = run(false, f - 16), on = run(true, f - 16);
  ok(f > 0 && on.parries === 1 && off.parries === 0, 'guard pressed 0.27 s early: parry with assist, plain block without (window ' + Math.round(off.win * 1000) + ' → ' + Math.round(off.win * 1600) + ' ms)');
}
{ // echo with assist: cleared, no record kept; switching assist on mid-fight also marks it
  for (const mode of ['start', 'mid']) {
    const g = mk({ assist: mode === 'start' }); skip(g); g.story.endings.push('night'); for (const b of g.bosses) { b.defeated = true; b.rig.root.visible = false; } calm(g);
    const b = g.bosses.find(x => x.id === 'vasku'); g.startTrial('vasku'); skip(g); step(g, 120);
    if (mode === 'mid') { g.W.assist = true; step(g, 2); g.W.assist = false; }
    g.debug.bossDie(b); step(g, 60 * 3); skip(g); step(g, 10);
    const rec = g.calls[0];
    ok(rec && rec.assist && !(g.story.trials || {}).vasku && g.log.some(t => t.includes('不計紀錄')), 'echo won with assist ' + (mode === 'start' ? 'on' : 'switched on mid-fight') + ': clear shown, no record');
  }
  const g = mk(); skip(g); g.story.endings.push('night'); for (const b of g.bosses) { b.defeated = true; b.rig.root.visible = false; } calm(g);
  const b = g.bosses.find(x => x.id === 'vasku'); g.startTrial('vasku'); skip(g); step(g, 120); g.debug.bossDie(b); step(g, 60 * 3); skip(g); step(g, 10);
  ok(g.calls[0] && !g.calls[0].assist && g.story.trials.vasku && g.story.trials.vasku.n === 1, 'without assist the record is kept as before');
}
console.log(fails ? fails + ' FAIL' : 'ALL PASS'); process.exit(fails ? 1 : 0);
