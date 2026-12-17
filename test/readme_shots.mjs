// README pictures: scenes from the real game state, drawn with the software rasterizer (no GPU here), 2x supersampled.
// Usage: node test/readme_shots.mjs <outdir>
import * as THREE from '/tmp/soulsdeps/node_modules/three/build/three.module.js';
import { createGame } from '../src/game.js';
import { render } from './raster.mjs';
import { PNG } from '/tmp/soulsdeps/node_modules/pngjs/lib/png.js';
import fs from 'fs';
const out = process.argv[2] || '/tmp/rshots'; fs.mkdirSync(out, { recursive: true });
const dt = 1 / 60, W = 960, H = 540;
function shot(g, name, cam, gain = 1.6) {
  const tmp = out + '/_' + name + '.png'; render(THREE, g, tmp, W * 2, H * 2, cam, gain);
  const big = PNG.sync.read(fs.readFileSync(tmp)), small = new PNG({ width: W, height: H });
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 4; c++) {
    let s = 0; for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) s += big.data[((y * 2 + dy) * W * 2 + x * 2 + dx) * 4 + c];
    small.data[(y * W + x) * 4 + c] = s / 4;
  }
  fs.writeFileSync(`${out}/${name}.png`, PNG.sync.write(small)); fs.unlinkSync(tmp);
}
const cam = new THREE.PerspectiveCamera(50, W / H, 0.1, 400);
const look = (from, to) => { cam.position.set(...from); cam.lookAt(...to); cam.updateMatrixWorld(); return cam; };
{ // 1. the shore: player at the first lantern, glass husks ahead
  const g = createGame(THREE, { headless: true, seed: 3 }); for (let i = 0; i < 30; i++) g.update(dt, {});
  const p = g.player.pos; shot(g, 'shore', look([p.x + 3.5, 2.6, p.z + 6.5], [p.x - 1, 1.2, p.z - 8]));
}
// boss fights: start the fight, let the boss open up, frame both from the side
function bossShot(id, name, seed, back = 7, side = 9, h = 4.2) {
  const g = createGame(THREE, { headless: true, seed }); for (let i = 0; i < 10; i++) g.update(dt, {});
  g.enemies.forEach(e => { e.dead = true; e.hp = 0; e.rig.root.visible = false; });
  const B = g[id], P = g.player; P.maxHp = P.hp = 1e6; P.pos.set(B.home.x, 0, B.home.z + back); g.debug.startBoss(B);
  for (let i = 0; i < 150; i++) g.update(dt, { my: 0.4 });
  for (let i = 0; i < 60 && !B.atk; i++) g.update(dt, {}); for (let i = 0; i < 25; i++) g.update(dt, {});
  const a = B.pos, q = P.pos, mx = (a.x + q.x) / 2, mz = (a.z + q.z) / 2, dx = q.x - a.x, dz = q.z - a.z, L = Math.hypot(dx, dz) || 1;
  shot(g, name, look([mx + (-dz / L) * side + dx / L * 4, h, mz + (dx / L) * side + dz / L * 4], [mx, 1.8, mz]));
}
bossShot('vasku', 'boss', 5);
bossShot('odrin', 'odrin', 6, 6, 7, 3.4);
bossShot('hel', 'final', 7, 6, 8, 3.6);
console.log('done', fs.readdirSync(out).join(' '));
