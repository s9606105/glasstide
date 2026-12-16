// Software-rendered previews of v6 scenes: surrender refusal + ending 5 (tea).
import * as THREE from '/tmp/soulsdeps/node_modules/three/build/three.module.js';
import { createGame } from '../src/game.js';
import { render } from './raster.mjs';
const dt = 1 / 60;
for (const [tag, roll, picks] of [['refuse', 0.9, [0, 1, 2]], ['tea', 0.1, [0, 1, 2, 3, 4, 5, 6, 7]]]) {
  const g = createGame(THREE, { headless: true, seed: 5 }); g.enemies.forEach(e => { e.dead = true; e.hp = 0; e.rig.root.visible = false; });
  g.debug.bossDie(g.vasku); for (let i = 0; i < 200; i++) g.update(dt, {}); while (g.cine) g.cineSkip();
  g.player.pos.set(9, 0, -248); g.story.seen.intro_hel = true; g.debug.startBoss(g.hel); for (let i = 0; i < 90; i++) { g.update(dt, {}); while (g.cine) g.cineSkip(); }
  g.W.surrRoll = roll; g.surrender(); let k = 0; const done = new Set();
  while (g.cine && k < 6000) { g.update(dt, {}); k++; if (!g.cine) break; const i = g.cine.i; if (g.cine.t > g.cine.shots[i].d * 0.8 && !done.has(i)) { done.add(i); if (picks.includes(i)) render(THREE, g, `/tmp/shots/v6_${tag}_${i}.png`, 400, 225, g.camera); } }
}
console.log('done');
