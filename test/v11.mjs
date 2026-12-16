// v11: exploration — illusory walls + hidden rooms, second one-way shortcut, landmarks, lore placed in the world, save.
import * as THREE from '/tmp/soulsdeps/node_modules/three/build/three.module.js';
import { createGame } from '../src/game.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const mk = () => { const log = [], barks = []; const g = createGame(THREE, { headless: true, ui: { toast: t => log.push(t), bark: b => barks.push(b) } }); g.W.noSave = true; g.log = log; g.barks = barks; return g; };
const step = (g, n = 1, inp = {}) => { for (let i = 0; i < n; i++) g.update(1 / 60, inp); };
const skip = g => { let k = 0; while (g.cine && k++ < 50) { g.cineSkip(); step(g, 5); } };
const calm = g => { g.enemies.forEach(e => { e.dead = true; e.hp = 0; e.pos.set(400, 0, 400); }); };
const put = (g, x, z, yaw) => { g.player.pos.set(x, 0, z); g.player.yaw = yaw; g.player.vel.set(0, 0, 0); g.debug.setP('idle'); step(g, 2); skip(g); g.player.pos.set(x, 0, z); g.player.yaw = yaw; g.debug.setP('idle'); };
const walk = (g, camYaw, n) => { for (let i = 0; i < n; i++) { if (g.cine) skip(g); g.cam.yaw = camYaw; g.update(1 / 60, { my: 1 }); } };

{ // layout sanity: every lore spot, hidden pickup and room is walkable; walls sit outside the main path
  const g = mk();
  const bad = g.loreSpots.filter(s => g.walkSD(s.pos.x, s.pos.z) > -0.5).map(s => s.id);
  ok(!bad.length, '13 lore spots all on walkable ground ' + bad.join(','));
  ok(g.loreSpots.length === 13, 'lore spot count ' + g.loreSpots.length);
  const hp = g.pickups.filter(p => ['oil3', 'vital2', 'shards3'].includes(p.id));
  ok(hp.length === 3 && hp.every(p => g.walkSD(p.pos.x, p.pos.z) < -0.5), 'three hidden pickups placed in walkable rooms');
  ok(g.landmarks.length === 2, 'two landmarks (lighthouse, sunken bell)');
}
for (const [i, mainX, mainZ, dir] of [[0, 3.5, -8.4, 1], [1, -18.5, -124.1, -1], [2, 5.5, -222.1, -1]]) { // each wall seals its room, breaks on a hit
  const g = mk(); skip(g); calm(g);
  const w = g.walls[i], camYaw = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
  put(g, mainX, mainZ, camYaw); walk(g, camYaw, 180);
  const past = dir > 0 ? g.player.pos.x > w.pos.x : g.player.pos.x < w.pos.x;
  ok(!past && w.active, 'wall ' + i + ' blocks walking into the hidden room (x ' + g.player.pos.x.toFixed(2) + ')');
  // walking into it never breaks it; a sword swing does
  g.player.yaw = Math.atan2(w.pos.x - g.player.pos.x, 0); step(g, 1, { events: ['light'] }); step(g, 50);
  ok(!w.active && g.log.some(t => t.includes('牆是假的')), 'wall ' + i + ' breaks when struck');
  step(g, 60); ok(!w.mesh.visible, 'wall ' + i + ' mesh gone');
  const room = g.HROOM[i]; walk(g, camYaw, 300);
  const d = Math.hypot(g.player.pos.x - room[0], g.player.pos.z - room[1]);
  ok(d < 4, 'wall ' + i + ' room reachable after break (dist ' + d.toFixed(1) + ')');
}
{ // lore reading: bark, count toast, rune dims, saved
  const g = mk(); skip(g); calm(g);
  const s = g.loreSpots.find(s => s.id === 'tide'); put(g, s.pos.x + 0.6, s.pos.z, 0);
  step(g, 1, { events: ['use'] }); step(g, 2);
  ok(g.barks.some(b => b.text === s.text && b.who === '冰上的刻字'), 'reading a mark shows its text');
  ok(g.log.some(t => t.includes('拾得的記憶 1／13')), 'first read counts 1/13');
  ok(g.loreCount() === 1 && s.glow.material !== g.loreSpots[1].glow.material, 'read rune dims');
  step(g, 30, {}); const n = g.log.length; step(g, 1, { events: ['use'] }); step(g, 2);
  ok(g.barks.filter(b => b.text === s.text).length === 2 && !g.log.slice(n).some(t => t.includes('拾得')), 'reading again shows text, no new count');
  const sv = JSON.parse(JSON.stringify(g.save())); const g2 = mk(); g2.load(sv);
  ok(g2.loreCount() === 1 && g2.loreSpots[0].glow.material !== g2.loreSpots[1].glow.material, 'lore read survives save/load');
}
{ // second shortcut: one-way gate, opens only from the stair side, saved
  const g = mk(); skip(g); calm(g);
  const G2 = g.gate2; put(g, 3, -174.9, Math.PI); step(g, 1, { events: ['use'] }); step(g, 2);
  ok(!G2.open && g.log.some(t => t === '從這一側打不開'), 'gate2 locked from the cloister side');
  walk(g, Math.PI, 120); ok(g.player.pos.z > G2.pos.z, 'gate2 blocks passage from the north');
  put(g, 3, -177.3, 0); step(g, 1, { events: ['use'] }); step(g, 60);
  ok(G2.open && g.log.some(t => t.includes('通往沉鐘迴廊')), 'gate2 opens from the stair side');
  walk(g, 0, 300); ok(g.player.pos.z > -160, 'walk north through the shortcut (z ' + g.player.pos.z.toFixed(1) + ')');
  // from the shortcut top you can reach the oil-bottle room near the cloister
  for (let i = 0; i < 24; i++) walk(g, Math.atan2(-1 - g.player.pos.x, -132 - g.player.pos.z), 20); ok(Math.hypot(g.player.pos.x + 1, g.player.pos.z + 132) < 6, 'shortcut ends in the oil-bottle room (' + g.player.pos.x.toFixed(1) + ',' + g.player.pos.z.toFixed(1) + ')');
  g.walls[1].active && g.breakWall(g.walls[1]);
  const sv = JSON.parse(JSON.stringify(g.save())); const g2 = mk(); g2.load(sv);
  ok(g2.gate2.open && !g2.walls[1].active && g2.walls[0].active && !g2.walls[1].mesh.visible, 'gate2 and broken wall saved; unbroken wall stays');
  const old = { ...sv }; delete old.gate2; delete old.walls; const g3 = mk(); g3.load(old);
  ok(!g3.gate2.open && g3.walls.every(w => w.active), 'old saves load with walls intact and gate2 shut');
}
{ // hidden pickups give their rewards
  const g = mk(); skip(g); calm(g);
  const h0 = g.player.maxHeals, hp0 = g.player.maxHp, s0 = g.player.shards;
  for (const id of ['oil3', 'vital2', 'shards3']) { const p = g.pickups.find(p => p.id === id); put(g, p.pos.x + 0.5, p.pos.z, 0); step(g, 1, { events: ['use'] }); step(g, 3); }
  ok(g.player.maxHeals === h0 + 1 && g.player.maxHp === hp0 + 20 && g.player.shards === s0 + 1500, 'oil +1, hp +20, shards +1500');
}
console.log(fails ? 'FAILED ' + fails : 'ALL PASS');
