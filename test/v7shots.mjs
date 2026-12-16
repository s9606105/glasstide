// v7: each of the 4 weapons in the player's hand, side and 3/4 view, plus a mid-swing pose.
import * as THREE from '/tmp/soulsdeps/node_modules/three/build/three.module.js';
import { createGame } from '../src/game.js';
import { render } from './raster.mjs';
import fs from 'fs';
const g = createGame(THREE, { headless: true }); const dt = 1 / 60;
for (let i = 0; i < 30; i++) g.update(dt, {});
const out = '/tmp/v7shots'; fs.mkdirSync(out, { recursive: true });
const cam = new THREE.PerspectiveCamera(35, 1, 0.1, 300);
const P = g.player; for (const e of [...g.enemies, ...g.bosses]) e.rig.root.visible = false;
P.owned = ['blade', 'hook', 'maul', 'spear']; P.attrs.str = 20; P.attrs.dex = 20; g.recalc(true);
for (const w of ['blade', 'hook', 'maul', 'spear']) {
  g.equip(w); for (let i = 0; i < 5; i++) g.update(dt, {});
  for (const [n, yaw] of [['side', 1.57], ['34', 2.4]]) {
    const p = P.rig.root.position, a = P.yaw + yaw; cam.position.set(p.x + Math.sin(a) * 4.6, p.y + 1.4, p.z + Math.cos(a) * 4.6); cam.lookAt(p.x, p.y + 1.0, p.z);
    render(THREE, g, `${out}/${w}_${n}.png`, 300, 300, cam, 1.9);
  }
  g.update(dt, { events: ['light'] }); for (let i = 0; i < 14; i++) g.update(dt, {});
  const p = P.rig.root.position, a = P.yaw + 2.0; cam.position.set(p.x + Math.sin(a) * 5, p.y + 1.6, p.z + Math.cos(a) * 5); cam.lookAt(p.x, p.y + 1.0, p.z);
  render(THREE, g, `${out}/${w}_swing.png`, 300, 300, cam, 1.9);
  for (let i = 0; i < 90; i++) g.update(dt, {});
}
