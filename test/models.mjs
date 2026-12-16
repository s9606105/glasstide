// Model sheet: front and 3/4 views of each rig, brightened so silhouettes and parts are readable.
import * as THREE from '/tmp/soulsdeps/node_modules/three/build/three.module.js';
import { createGame } from '../src/game.js';
import { render } from './raster.mjs';
import fs from 'fs';
const g = createGame(THREE, { headless: true }); const dt = 1 / 60;
for (let i = 0; i < 30; i++) g.update(dt, {});
const out = '/tmp/models'; fs.mkdirSync(out, { recursive: true });
const cam = new THREE.PerspectiveCamera(35, 1, 0.1, 300);
const view = (name, obj, yaw, h, dist, lookY) => {
  const p = obj.rig.root.position, a = (obj.yaw || 0) + yaw;
  cam.position.set(p.x + Math.sin(a) * dist, p.y + h, p.z + Math.cos(a) * dist); cam.lookAt(p.x, p.y + lookY, p.z);
  render(THREE, g, `${out}/${name}.png`, 360, 420, cam, 1.9);
};
const hideOthers = keep => { for (const e of [g.player, ...g.enemies, g.boss]) e.rig.root.visible = (e === keep); };
const P = g.player; hideOthers(P); view("p_front", P, 0, 1.2, 6.5, 0.95); view("p_34", P, 2.4, 1.3, 6.5, 0.95); view("p_back", P, Math.PI, 1.3, 6.5, 0.95);
for (const kind of ['husk', 'sentry']) { const e = g.enemies.find(x => x.kind === kind); if (!e) continue; hideOthers(e); view(kind + "_front", e, 0, 1.2, 6.5, 0.95); view(kind + "_34", e, 0.8, 1.3, 6.5, 0.95); }
const B = g.boss; hideOthers(B); B.rig.root.visible = true; view("boss_front", B, 0, 2.6, 10, 2.2); view("boss_34", B, 0.9, 3, 11, 2.2); view("boss_side", B, 1.57, 2.6, 12, 2.2);
