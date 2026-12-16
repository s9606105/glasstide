// Software-rendered previews of the v4 content (no GPU here): bosses, keeper, areas, altar.
import * as THREE from '/tmp/soulsdeps/node_modules/three/build/three.module.js';
import { createGame } from '../src/game.js';
import { render } from './raster.mjs';
const g = createGame(THREE, { headless: true, seed: 5 }); const dt = 1 / 60;
g.enemies.forEach(e => { e.dead = true; e.hp = 0; e.rig.root.visible = false; });
const cam = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 300);
const at = (b, d, h, side, look) => { const f = new THREE.Vector3(Math.sin(b.yaw), 0, Math.cos(b.yaw)), r = new THREE.Vector3(f.z, 0, -f.x); cam.position.copy(b.pos).addScaledVector(f, d).addScaledVector(r, side).setY(h); cam.lookAt(b.pos.x, look, b.pos.z); };
const run = n => { for (let i = 0; i < n; i++) g.update(dt, {}); };
g.player.pos.set(30, 0, -60); run(5);
for (const b of [g.ilei, g.odrin, g.hel]) {
  g.player.pos.copy(b.home).add(new THREE.Vector3(Math.sin(b.homeYaw) * 7, 0, Math.cos(b.homeYaw) * 7)); g.player.inv = 1e9; g.player.maxHp = g.player.hp = 1e9;
  g.story.seen['intro_' + b.id] = true; g.debug.startBoss(b); run(200);
  const k = b.scale; at(b, 4.2 * k, 1.6 * k, 1.5 * k, 1.1 * k); render(THREE, g, '/tmp/shots/v4_' + b.id + '.png', 480, 300, cam);
  const key = { ilei: 'overhead', odrin: 'reap', hel: 'overhead' }[b.id]; b.atk = b.atks[key]; b.atkKey = key; b.state = 'attack'; b.t = 0; b.hitSet.clear();
  run(Math.round(b.atk.hits[0].t0 / dt) - 4); at(b, 4.5 * k, 1.5 * k, -2 * k, 1.1 * k); render(THREE, g, '/tmp/shots/v4_' + b.id + '_atk.png', 480, 300, cam);
  b.state = 'dormant'; b.active = false; b.pos.copy(b.home);
}
const npc = g.npc; cam.position.set(npc.pos.x - 1.2, 1.4, npc.pos.z + 2.6); cam.lookAt(npc.pos.x, 0.8, npc.pos.z); render(THREE, g, '/tmp/shots/v4_npc.png', 480, 300, cam);
g.bellAltar.ready = true; g.player.pos.set(8, 0, -248); run(30); cam.position.set(8, 3, -249); cam.lookAt(8, 3, -263); render(THREE, g, '/tmp/shots/v4_altar.png', 480, 300, cam);
g.player.pos.set(-16, 0, -112); run(240); if (g.cine) g.cineSkip(); run(120); render(THREE, g, '/tmp/shots/v4_cloister.png', 480, 300);
g.player.pos.set(-30, 0, -160); g.player.yaw = -Math.PI / 2; g.cam.yaw = -Math.PI / 2; run(120); render(THREE, g, '/tmp/shots/v4_mirrorpath.png', 480, 300);
g.player.pos.set(6, 0, -205); g.player.yaw = Math.PI; g.cam.yaw = Math.PI; run(240); if (g.cine) g.cineSkip(); run(120); render(THREE, g, '/tmp/shots/v4_stair.png', 480, 300);
const top = new THREE.PerspectiveCamera(60, 9 / 16, 0.1, 500); top.position.set(-10, 230, -130); top.lookAt(-10, 0, -131); render(THREE, g, '/tmp/shots/v4_map.png', 300, 520, top);
console.log('shots done');
