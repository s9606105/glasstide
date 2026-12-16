// Software-rendered previews of v5 cutscenes: each ending's mood grade + the lantern mini-scenes.
import * as THREE from '/tmp/soulsdeps/node_modules/three/build/three.module.js';
import { createGame } from '../src/game.js';
import { render } from './raster.mjs';
const dt = 1 / 60;
function shotsOf(setup, tag, picks) {
  const g = createGame(THREE, { headless: true, seed: 5 }); g.enemies.forEach(e => { e.dead = true; e.hp = 0; e.rig.root.visible = false; });
  setup(g); let k = 0; const done = new Set();
  while (g.cine && k < 4000) { g.update(dt, {}); k++; if (!g.cine) break; const i = g.cine.i; if (g.cine.t > g.cine.shots[i].d * 0.8 && !done.has(i)) { done.add(i); if (picks.includes(i)) render(THREE, g, `/tmp/shots/v5_${tag}_${i}.png`, 400, 225, g.camera); } }
}
const prep = (g, f) => { for (const b of [g.vasku, g.ilei, g.odrin, g.hel]) { g.debug.bossDie(b); for (let i = 0; i < 200; i++) g.update(dt, {}); if (g.cine) g.cineSkip(); } Object.assign(g.story.flags, f); g.player.pos.set(8, 0, -262); for (let i = 0; i < 30; i++) g.update(dt, {}); if (g.cine) g.cineSkip(); };
// mark shots: patch nextShot via cine object identity
for (const [id, f, picks] of [['keep', {}, [0, 4, 5]], ['break', {}, [1, 4]], ['mirror', { mirror: 1, tongue: 1 }, [2, 5]], ['song', { song: 1 }, [2, 3, 5, 6]]])
  shotsOf(g => { prep(g, f); g.choose(id); const c = g.cine; const orig = c.shots; orig.forEach(s => s); }, id, picks);
shotsOf(g => { g.player.pos.copy(g.lanterns[1].pos).add(new THREE.Vector3(1, 0, 0)); g.update(dt, { events: ['use'] }); }, 'litc', [0]);
shotsOf(g => { g.player.pos.copy(g.lanterns[2].pos).add(new THREE.Vector3(1, 0, 0)); g.update(dt, { events: ['use'] }); }, 'lits', [0, 1]);
console.log('done');
