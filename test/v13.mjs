// v13: illusory walls leak quiet tells — breathing crack light on the main-path face, drifting air motes, a draft sound up close.
import * as THREE from '/tmp/soulsdeps/node_modules/three/build/three.module.js';
import { createGame } from '../src/game.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const mk = () => { const drafts = [], g = createGame(THREE, { headless: true, ui: { toast: () => {}, bark: () => {} }, sfx: { draft: v => drafts.push(v) } }); g.W.noSave = true; g.drafts = drafts; return g; };
const step = (g, n = 1, inp = {}) => { for (let i = 0; i < n; i++) g.update(1 / 60, inp); };
const skip = g => { let k = 0; while (g.cine && k++ < 50) { g.cineSkip(); step(g, 5); } };
const calm = g => { g.enemies.forEach(e => { e.dead = true; e.hp = 0; e.pos.set(400, 0, 400); }); };
const put = (g, x, z) => { g.player.pos.set(x, 0, z); g.player.vel.set(0, 0, 0); g.debug.setP('idle'); };
for (const [i, mainX, mainZ] of [[0, 3.5, -8.4], [1, -18.5, -124.1], [2, 5.5, -222.1]]) {
  const g = mk(); skip(g); calm(g); const w = g.walls[i];
  ok(w.crackM && Math.sign(w.crackAt.x - w.pos.x) === Math.sign(mainX - w.pos.x), 'wall ' + i + ' crack faces the main path');
  put(g, w.pos.x, w.pos.z + 40); step(g, 30); const far = w.crackM.emissiveIntensity;
  ok(far < 0.6, 'wall ' + i + ' crack is faint from afar (' + far.toFixed(2) + ')');
  ok(!g.drafts.length, 'wall ' + i + ' no draft sound from afar');
  put(g, mainX, mainZ); step(g, 30); const near = w.crackM.emissiveIntensity;
  ok(near > far + 0.5, 'wall ' + i + ' crack brightens up close (' + near.toFixed(2) + ')');
  ok(g.drafts.length >= 1, 'wall ' + i + ' draft heard within 5 m');
  w.active = false; step(g, 60); const n0 = g.drafts.length; step(g, 400);
  ok(!w.mesh.visible && g.drafts.length === n0, 'wall ' + i + ' tells stop once broken');
}
console.log(fails ? fails + ' FAIL' : 'ALL PASS'); process.exit(fails ? 1 : 0);
