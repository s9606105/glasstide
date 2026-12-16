// v12: three new enemy kinds with their own jobs — 潮爬子 pack (circle + pounce), 鐘僧 (toll wakes and rouses, can be interrupted),
// 潮盾兵 (front shield, slow turn, guard break → riposte).
import * as THREE from '/tmp/soulsdeps/node_modules/three/build/three.module.js';
import { createGame } from '../src/game.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const mk = () => { const log = []; const g = createGame(THREE, { headless: true, ui: { toast: t => log.push(t), bark: () => {} } }); g.W.noSave = true; g.log = log; return g; };
const step = (g, n = 1, inp = {}) => { for (let i = 0; i < n; i++) g.update(1 / 60, inp); };
const skip = g => { let k = 0; while (g.cine && k++ < 50) { g.cineSkip(); step(g, 5); } };
// keep only the listed enemies; everything else is parked dead far away
const only = (g, keep) => { g.enemies.forEach(e => { if (!keep.includes(e)) { e.dead = true; e.hp = 0; e.pos.set(400, 0, 400); e.home.set(400, 0, 400); } }); };
const put = (g, x, z, yaw) => { g.player.pos.set(x, 0, z); g.player.yaw = yaw; g.player.vel.set(0, 0, 0); g.debug.setP('idle'); step(g, 2); skip(g); g.player.pos.set(x, 0, z); g.player.yaw = yaw; g.debug.setP('idle'); };
const god = g => { g.player.maxHp = g.player.hp = 99999; };
const yawTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

{ // layout
  const g = mk();
  const nk = k => g.enemies.filter(e => e.kind === k);
  ok(nk('crawler').length === 7 && nk('ringer').length === 3 && nk('warden').length === 3, 'new kinds placed: 7 潮爬子, 3 鐘僧, 3 潮盾兵');
  const bad = g.enemies.filter(e => ['crawler', 'ringer', 'warden'].includes(e.kind) && g.walkSD(e.home.x, e.home.z) > -0.4).map(e => e.name + '@' + e.home.x + ',' + e.home.z);
  ok(!bad.length, 'every new enemy stands on walkable ground ' + bad.join(' '));
  const area = z => (z > -80 ? 0 : z > -172 ? 1 : 2);
  const per = [0, 1, 2].map(a => new Set(g.enemies.filter(e => area(e.home.z) === a).map(e => e.kind)));
  ok(per[0].size === 2 && per[1].size >= 4 && per[2].size >= 4, 'first area teaches on husk/sentry only; areas 2 and 3 mix 4+ kinds: ' + per.map(s => [...s].join('/')).join(' | '));
}
{ // 潮爬子: the pack wakes together, circles at pounce range, pounces, then backs off; never all at once
  const g = mk(); skip(g); god(g);
  const pack = g.enemies.filter(e => e.kind === 'crawler' && e.home.x < -30); only(g, pack);
  put(g, -25, -160, -Math.PI / 2); step(g, 30);
  ok(pack.every(e => e.state !== 'idle'), 'one crawler sees you and the whole pack wakes (' + pack.map(e => e.state).join(',') + ')');
  let pounces = 0, maxSim = 0, minD = 99, circleT = 0, backSeen = false; const hp0 = g.player.hp;
  for (let i = 0; i < 60 * 12; i++) {
    step(g, 1);
    const atk = pack.filter(e => e.state === 'attack');
    for (const e of atk) if (e.t < 1 / 59) pounces++;
    maxSim = Math.max(maxSim, atk.filter(e => e.t > 0.45 && e.t < 0.8).length);
    for (const e of pack) { if (e.state === 'chase' && e.backT <= 0) { const d = d2(e.pos, g.player.pos); if (d > 3 && d < 6.5) circleT += 1 / 60; minD = Math.min(minD, d); } if (e.backT > 0) backSeen = true; }
  }
  ok(pounces >= 6, 'crawlers pounce repeatedly (' + pounces + ' in 12 s)');
  ok(g.player.hp < hp0, 'pounces land on a player standing still (' + (hp0 - g.player.hp) + ' dmg)');
  ok(maxSim <= 2, 'at most two leap at the same moment (' + maxSim + ')');
  ok(circleT > 6, 'crawlers spend their time circling at 3–6.5 m (' + circleT.toFixed(1) + ' crawler-seconds)');
  ok(backSeen, 'after a pounce they skitter back out of reach');
}
{ // 潮爬子 pounce can be parried and riposted
  const g = mk(); skip(g); god(g);
  const c = g.enemies.find(e => e.kind === 'crawler'); only(g, [c]);
  put(g, c.pos.x, c.pos.z + 4.5, Math.PI); step(g, 2);
  let parried = false;
  for (let i = 0; i < 60 * 10 && !parried; i++) {
    g.player.yaw = yawTo(g.player.pos, c.pos);
    const press = c.state === 'attack' && c.atk === g.EA.pounce && c.t > 0.5 && c.t < 0.54;
    step(g, 1, press ? { events: [], guard: true } : {});
    if (press) { g.player.guardPressT = g.W.time; }
    if (c.state === 'parried') parried = true;
  }
  ok(parried, 'a well-timed guard parries the pounce');
}
{ // 鐘僧: tolls, wakes and rouses everything within 15 m
  const g = mk(); skip(g); god(g);
  const r = g.enemies.find(e => e.kind === 'ringer' && e.home.z < -150 && e.home.z > -180);
  const near = g.enemies.filter(e => e !== r && d2(e.home, r.home) < 15); only(g, [r, ...near]);
  put(g, r.pos.x, r.pos.z + 9, Math.PI);
  const before = near.filter(e => e.state === 'idle').length; let tolled = false;
  for (let i = 0; i < 60 * 6 && !tolled; i++) { step(g, 1); if ((g.W.stats.tolls | 0) > 0) tolled = true; }
  ok(tolled, 'the bell monk tolls within 6 s of seeing you');
  ok(near.length >= 2 && near.every(e => e.rouse > 0), near.length + ' enemies within 15 m are roused');
  ok(before > 0 && near.every(e => e.dead || e.state !== 'idle'), 'idle ones nearby wake up (' + before + ' were idle)');
  ok(g.log.some(t => t.includes('鐘僧搖響了鈴')), 'first toll explains itself');
  const e = near.find(e => e.kind === 'husk');
  if (e) { const cd0 = e.cd; ok(e.rouse > 7, 'rouse lasts ~8 s'); }
  const gl = r.rig.bellGlow; ok(!!gl, 'handbell has a glowing tongue material');
}
{ // 鐘僧: hitting it while the bell is raised stops the toll
  const g = mk(); skip(g); god(g);
  const r = g.enemies.find(e => e.kind === 'ringer'); only(g, [r]);
  put(g, r.pos.x, r.pos.z + 8, Math.PI);
  let raised = false;
  for (let i = 0; i < 60 * 6 && !raised; i++) { step(g, 1); if (r.state === 'attack' && r.atk === g.EA.toll) raised = true; }
  ok(raised, 'the bell monk starts raising its bell');
  // glow rises during the raise
  step(g, 30); ok(r.rig.bellGlow.emissiveIntensity > 1, 'bell glows as it is raised (' + r.rig.bellGlow.emissiveIntensity.toFixed(2) + ')');
  g.player.pos.set(r.pos.x, 0, r.pos.z + 1.6); g.player.yaw = yawTo(g.player.pos, r.pos); g.debug.setP('idle');
  step(g, 1, { events: ['light'] }); step(g, 40);
  ok((g.W.stats.tolls | 0) === 0 && r.state !== 'attack', 'a hit during the raise interrupts the toll (state ' + r.state + ')');
  ok(g.log.some(t => t.includes('打斷了鐘聲')), 'interrupt is called out');
}
{ // 潮盾兵: front hits bounce off the shield, guard breaks after a few, then a riposte is available
  const g = mk(); skip(g); god(g);
  const w = g.enemies.find(e => e.kind === 'warden'); only(g, [w]);
  put(g, w.pos.x, w.pos.z + 2.2, Math.PI); w.yaw = yawTo(w.pos, g.player.pos); w.state = 'chase'; w.cd = 99;
  const hp0 = w.hp; g.player.yaw = yawTo(g.player.pos, w.pos);
  step(g, 1, { events: ['light'] }); step(g, 50);
  const lost = hp0 - w.hp;
  ok(lost > 0 && lost <= 4, 'a light hit on the shield does a tenth of the damage (' + lost + ')');
  ok(g.log.some(t => t.includes('潮盾兵的盾擋住了')), 'first block explains the counterplay');
  let broke = false;
  for (let i = 0; i < 8 && !broke; i++) { w.cd = 99; g.player.pos.set(w.pos.x + Math.sin(w.yaw) * 2.2, 0, w.pos.z + Math.cos(w.yaw) * 2.2); g.player.yaw = yawTo(g.player.pos, w.pos); g.debug.setP('idle'); step(g, 1, { events: ['light'] }); step(g, 45); if (w.state === 'broken') broke = true; }
  ok(broke, 'repeated hits break the guard');
  g.player.pos.set(w.pos.x + Math.sin(w.yaw) * 1.6, 0, w.pos.z + Math.cos(w.yaw) * 1.6); g.player.yaw = yawTo(g.player.pos, w.pos); g.debug.setP('idle');
  ok(g.debug.findCritTarget() === w, 'a broken guard can be riposted');
  const hpB = w.hp; step(g, 1, { events: ['light'] }); step(g, 120);
  ok(hpB - w.hp > 100 || w.dead, 'the riposte lands for big damage (' + (hpB - w.hp) + ')');
}
{ // 潮盾兵: heavy hits chip the guard faster; hits from behind skip the shield
  const g = mk(); skip(g); god(g);
  const w = g.enemies.find(e => e.kind === 'warden'); only(g, [w]);
  put(g, w.pos.x, w.pos.z + 2.4, Math.PI); w.yaw = yawTo(w.pos, g.player.pos); w.state = 'chase'; w.cd = 99;
  g.player.yaw = yawTo(g.player.pos, w.pos); step(g, 1, { events: ['heavyDown'] }); step(g, 1, { events: ['heavyUp'] }); step(g, 70);
  ok(w.gp <= 2.6, 'one heavy hit takes half the guard (gp ' + w.gp.toFixed(1) + ')');
  const g2 = mk(); skip(g2); god(g2);
  const w2 = g2.enemies.find(e => e.kind === 'warden'); only(g2, [w2]);
  put(g2, w2.pos.x, w2.pos.z + 2.0, 0); w2.state = 'chase'; w2.cd = 99; w2.yaw = yawTo(w2.pos, g2.player.pos) + Math.PI; // facing away
  g2.player.yaw = yawTo(g2.player.pos, w2.pos); const hp0 = w2.hp; step(g2, 1, { events: ['light'] }); step(g2, 40);
  ok(hp0 - w2.hp > 15 || g2.player.state === 'crit', 'from behind there is no shield (' + (hp0 - w2.hp) + ' dmg / ' + g2.player.state + ')');
}
{ // 潮盾兵 turns slowly: sprinting round it gets you behind it
  const g = mk(); skip(g); god(g);
  const w = g.enemies.find(e => e.kind === 'warden'); only(g, [w]);
  put(g, w.pos.x, w.pos.z + 2.6, Math.PI); w.yaw = yawTo(w.pos, g.player.pos); w.state = 'chase'; w.cd = 99;
  let behind = false; const c = w.pos.clone();
  for (let i = 0; i < 90 && !behind; i++) { const a = Math.atan2(g.player.pos.x - c.x, g.player.pos.z - c.z) + 2.4 / 60; g.player.pos.set(c.x + Math.sin(a) * 2.6, 0, c.z + Math.cos(a) * 2.6); w.pos.copy(c); w.cd = 99; step(g, 1); const off = Math.abs(((yawTo(w.pos, g.player.pos) - w.yaw + 3 * Math.PI) % (2 * Math.PI)) - Math.PI); if (off > 1.6) behind = true; }
  ok(behind, 'circling fast gets you past its shield side');
}
{ // roused enemies act faster
  const g = mk(); skip(g); god(g);
  const h = g.enemies.find(e => e.kind === 'husk'); only(g, [h]);
  put(g, h.pos.x, h.pos.z + 8, Math.PI); step(g, 30);
  const p0 = h.pos.clone(); step(g, 30); const v1 = d2(p0, h.pos);
  const g2 = mk(); skip(g2); god(g2);
  const h2 = g2.enemies.find(e => e.kind === 'husk'); only(g2, [h2]);
  put(g2, h2.pos.x, h2.pos.z + 8, Math.PI); h2.rouse = 8; step(g2, 30);
  const q0 = h2.pos.clone(); step(g2, 30); const v2 = d2(q0, h2.pos);
  ok(v2 > v1 * 1.15, 'a roused husk closes in faster (' + v1.toFixed(2) + ' → ' + v2.toFixed(2) + ' m in 0.5 s)');
}
console.log(fails ? fails + ' FAIL' : 'ALL PASS');
