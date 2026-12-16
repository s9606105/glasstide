// Story / progression test: cutscenes + skip, boss gating, optional bosses, endings, save/load round trip.
import * as THREE from '/tmp/soulsdeps/node_modules/three/build/three.module.js';
import { createGame } from '../src/game.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
function mk(seed = 7) {
  const L = { cine: [], saves: [], endings: [], choice: null, toasts: [], barks: [] };
  const g = createGame(THREE, { headless: true, seed, ui: { bark: b => L.barks.push(b), toast: t => L.toasts.push(t), cine: c => L.cine.push(c), save: d => L.saves.push(d), ending: e => L.endings.push(e), choice: c => (L.choice = c), boss: () => {}, death: () => {}, prompt: () => {}, areaTitle: () => {}, travel: () => {} } });
  return { g, L };
}
const dt = 1 / 60;
const step = (g, n = 1, inp = {}) => { for (let i = 0; i < n; i++) g.update(dt, inp); };
const goVeil = (g, b) => { const v = g.veils.find(v => v.boss === b); g.player.pos.set(v.pos.x - v.dir.x * 1.2, 0, v.pos.z - v.dir.z * 1.2); g.player.state = 'idle'; step(g, 2); if (g.cine) g.cineSkip(); step(g, 1, { events: ['use'] }); };
const winBoss = (g, b, L) => { g.debug.bossDie(b); step(g, 200); if (g.cine) g.cineSkip(); step(g, 5); };

{ // opening plays, advances, and skip ends it
  const { g, L } = mk();
  g.playCine('opening'); ok(!!g.cine && L.cine.at(-1).title === '玻璃潮', 'opening starts with title');
  step(g, 50); step(g, 1, { events: ['use'] }); ok(g.cine.i === 1, 'E advances a line after 0.6 s');
  step(g, 1, { events: ['use'] }); ok(g.cine.i === 1, 'mashing does not skip lines');
  g.cineSkip(); ok(!g.cine && L.cine.at(-1) === null, 'skip ends cutscene');
  step(g, 120, { my: 1 }); ok(g.player.pos.z < -3, 'control returns after skip');
}
{ // whole run: Vasku → area 1 → Ilei (optional) → area 2 → Odrin (optional) → Hel → ending 3
  const { g, L } = mk();
  ok(g.rubble.active, 'rubble blocks north before Vasku');
  g.player.pos.set(-16, 0, -100); step(g, 30, { my: 1 }); ok(g.player.pos.z > -104.6 + 0.3 - 1.0 && g.player.pos.z > -104, 'rubble stops the player (z=' + g.player.pos.z.toFixed(2) + ')');
  g.player.pos.set(0, 0, 0);
  goVeil(g, g.vasku); step(g, 140); ok(!!g.cine && g.story.seen.intro_vasku, 'Vasku intro cutscene plays on first entry');
  g.cineSkip(); step(g, 10); ok(g.vasku.active, 'Vasku active after intro skip');
  winBoss(g, g.vasku, L); ok(!g.rubble.active && g.story.seen.after_vasku, 'skipping after_vasku still clears rubble');
  ok(L.saves.length > 0, 'progress saved after boss');
  g.player.pos.set(-16, 0, -100); step(g, 200, { my: 1 }); ok(g.story.area === 1 || g.cine, 'entered 沉鐘迴廊');
  if (g.cine) { ok(g.story.seen.area1, 'area-1 cutscene'); g.cineSkip(); }
  // light lantern 2
  g.player.pos.copy(g.lanterns[1].pos).add(new THREE.Vector3(1, 0, 0)); g.player.state = 'idle'; step(g, 1, { events: ['use'] }); step(g, 5);
  ok(g.lanterns[1].lit, 'cloister lantern lit');
  ok(!!g.cine && g.story.seen.lit_cloister && L.cine.at(-1).mood === 'eerie', 'lighting the cloister lantern plays a short eerie scene'); if (g.cine) g.cineSkip();
  goVeil(g, g.ilei); step(g, 140); if (g.cine) g.cineSkip(); step(g, 200);
  ok(g.ilei.active && g.boss === g.ilei, 'Ilei fight starts');
  winBoss(g, g.ilei, L); ok(g.story.flags.mirror && g.ilei.defeated, 'Ilei down → 鏡心');
  g.player.pos.set(-10, 0, -176); step(g, 80, { my: 1 }); if (g.cine) g.cineSkip();
  g.player.pos.copy(g.lanterns[2].pos).add(new THREE.Vector3(1, 0, 0)); g.player.state = 'idle'; step(g, 1, { events: ['use'] }); step(g, 5);
  ok(g.lanterns[2].lit, 'stair lantern lit');
  goVeil(g, g.odrin); step(g, 140); if (g.cine) g.cineSkip(); step(g, 10);
  ok(g.odrin.active, 'Odrin fight starts'); winBoss(g, g.odrin, L); ok(g.story.flags.tongue, 'Odrin down → 鐘舌');
  goVeil(g, g.hel); step(g, 140); if (g.cine) g.cineSkip(); step(g, 10);
  ok(g.hel.active, 'Hel fight starts'); winBoss(g, g.hel, L);
  ok(g.bellAltar.ready, 'altar ready after Hel (even when after-cutscene skipped)');
  const saved = g.save();
  g.player.pos.set(8, 0, -263); g.player.state = 'idle'; step(g, 2); if (g.cine) g.cineSkip(); step(g, 1, { events: ['use'] });
  ok(g.story.flags.clean, 'Hel beaten without lamp oil → clean flag');
  ok(L.choice && L.choice.options.filter(o => !o.locked && o.id !== 'echo').length === 3 && L.choice.options.find(o => o.id === 'song').locked && L.choice.options.some(o => o.id === 'echo'), 'three open endings + echo rematch with both optional bosses down (ending 4 still locked)');
  g.choose('mirror'); step(g, 60); ok(!!g.cine, 'ending cutscene plays'); ok(L.cine.find(c => c && c.title === '結局三 ‧ 映海' && c.mood === 'touch'), 'ending 3 shows its title, mood touch'); g.cineSkip(); step(g, 2);
  ok(L.endings.at(-1) && L.endings.at(-1).id === 'mirror', 'ending 3 映海');
  // save/load round trip into a fresh game
  const { g: h, L: L2 } = mk(9); h.load(JSON.parse(JSON.stringify(saved)));
  ok(h.vasku.defeated && h.ilei.defeated && h.odrin.defeated && h.hel.defeated, 'load: bosses defeated');
  ok(!h.rubble.active && h.lanterns[2].lit && h.story.flags.mirror && h.bellAltar.ready, 'load: rubble, lanterns, flags, altar');
  h.player.pos.set(8, 0, -263); h.player.state = 'idle'; step(h, 2); if (h.cine) h.cineSkip(); step(h, 1, { events: ['use'] });
  h.choose('break'); step(h, 30); h.cineSkip(); ok(L2.endings.at(-1).id === 'break' && L2.endings.at(-1).optional.odrin, 'ending 2 after load');
}
{ // skipped optional bosses: only two choices, ending 1 variant
  const { g, L } = mk(3);
  for (const b of [g.vasku, g.hel]) { g.debug.bossDie(b); step(g, 200); if (g.cine) g.cineSkip(); }
  g.player.pos.set(8, 0, -263); g.player.state = 'idle'; step(g, 2); if (g.cine) g.cineSkip(); step(g, 1, { events: ['use'] });
  const m = L.choice && L.choice.options.find(o => o.id === 'mirror');
  ok(L.choice && L.choice.options.filter(o => !o.locked && o.id !== 'echo').length === 2 && m && m.locked && /兩個空著的凹槽/.test(m.text), 'ending 3 shown locked with a clue when optional bosses skipped');
  g.choose('song'); ok(!g.cine, 'locked ending 4 refused');
  g.choose('mirror'); ok(!g.cine, 'locked ending refused');
  g.choose('keep'); step(g, 30); ok(L.cine.at(-1).mood === 'sad', 'ending 1 is sad'); g.cineSkip(); ok(L.endings.at(-1).id === 'keep' && !L.endings.at(-1).optional.ilei, 'ending 1 without Ilei');
  g.afterEnding(); step(g, 5);
  // ending 4: keep talking to 珂菈 until she mentions the singing bell
  let talks = 0; while (!g.story.flags.song && talks < 10) { g.player.pos.set(6.2, 0, 4.6); g.player.state = 'idle'; step(g, 2); if (g.cine) g.cineSkip(); step(g, 1, { events: ['use'] }); step(g, 2); g.cineSkip(); talks++; }
  ok(g.story.flags.song, '珂菈 gives the ending-4 clue after enough talks (' + talks + ')');
  g.player.pos.set(8, 0, -263); g.player.state = 'idle'; step(g, 2); if (g.cine) g.cineSkip(); step(g, 1, { events: ['use'] });
  const so = L.choice.options.find(o => o.id === 'song');
  ok(so.locked && /燈油/.test(so.text), 'talking alone no longer unlocks ending 4: ' + so.text);
  g.choose('song'); ok(!g.cine, 'ending 4 refused without the clean win');
  // rematch 赫爾's echo, drink once → still not clean
  const winEcho = drink => {
    g.choose('echo'); step(g, 3); if (g.cine) g.cineSkip(); step(g, 10);
    ok(g.hel.active && !g.hel.defeated && g.story.echo && !g.bellAltar.ready, 'echo fight starts (drink=' + drink + ')');
    if (drink) { g.player.hp = 50; g.player.heals = g.player.maxHeals - 1; step(g, 2); }
    winBoss(g, g.hel, L);
  };
  winEcho(true); ok(g.hel.defeated && g.bellAltar.ready && !g.story.echo && !g.story.flags.clean && /燈油/.test(L.toasts.at(-1)), 'echo won with lamp oil: altar back, still not clean (' + L.toasts.at(-1) + ')');
  // die in the echo → Hel counts as beaten again, altar back
  g.choose('echo'); step(g, 3); if (g.cine) g.cineSkip(); step(g, 10); ok(g.save().defeated.includes('hel'), 'save during echo keeps Hel beaten');
  g.debug.respawn(); step(g, 2); ok(g.hel.defeated && g.bellAltar.ready && !g.story.echo, 'dying/leaving the echo restores Hel beaten + altar');
  winEcho(false); ok(g.story.flags.clean && L.barks.some(b => /一口燈油都沒喝/.test(b.text)), 'echo won without lamp oil → clean + bell hums');
  g.player.pos.set(8, 0, -263); g.player.state = 'idle'; step(g, 2); if (g.cine) g.cineSkip(); step(g, 1, { events: ['use'] });
  ok(!L.choice.options.find(o => o.id === 'song').locked, 'ending 4 option unlocked');
  g.choose('song'); step(g, 30); ok(L.cine.at(-1).mood === 'joy' && L.cine.at(-1).title === '結局四 ‧ 走音的鐘', 'ending 4 plays, joy mood');
  let lines = 1; while (g.cine && lines < 20) { step(g, 50); step(g, 1, { events: ['use'] }); lines++; }
  ok(g.story.joy > 0 && L.endings.at(-1).id === 'song' && L.endings.at(-1).seen.length === 2 && L.endings.at(-1).all.length === 5, 'ending 4 recorded, warm world, 2 of 5 seen');
}
{ // surrender to Hel: fixed chance; a miss = refusal scene + wake at lantern; a hit = ending 5
  const { g, L } = mk(13);
  ok(g.SURRENDER_P === 0.25 && Object.keys(g.ENDINGS).length === 5, 'surrender chance fixed at 25%, 5 endings');
  ok(!g.canSurrender && !g.surrender(), 'cannot surrender outside the Hel fight');
  g.debug.bossDie(g.vasku); step(g, 200); if (g.cine) g.cineSkip();
  g.player.pos.set(8, 0, -246); g.story.seen.intro_hel = true; g.debug.startBoss(g.hel); step(g, 30); while (g.cine) { g.cineSkip(); step(g, 5); }
  ok(g.canSurrender, 'can surrender mid-fight');
  g.W.surrRoll = 0.9; const shards = g.player.shards; ok(g.surrender(), 'surrender accepted as an action');
  ok(!!g.cine && L.cine.some(c => c && /不收/.test(c.text)) === false && L.cine.at(-1).mood === 'sad', 'refusal scene starts (sad)');
  let k = 0; while (g.cine && k < 10) { step(g, 60); step(g, 1, { events: ['use'] }); k++; }
  ok(L.cine.some(c => c && /不收/.test(c.text)) && !g.hel.active && g.hel.state === 'dormant' && g.hel.pos.distanceTo(g.hel.home) < 0.01, 'Hel refuses, then resets home');
  ok(g.player.pos.distanceTo(g.player.rest.pos) < 3 && g.player.shards === shards && !L.endings.length && g.story.surrenders === 1, 'wake at lantern, no shards lost, no ending, counted');
  for (let i = 0; i < 30; i++) step(g, 1);
  g.player.pos.set(8, 0, -246); g.debug.startBoss(g.hel); step(g, 30); while (g.cine) { g.cineSkip(); step(g, 5); }
  g.W.surrRoll = 0.1; g.surrender(); step(g, 2);
  ok(L.cine.at(-1).title === '結局五 ‧ 鐘下的湯' && L.cine.at(-1).mood === 'warm', 'lucky surrender plays ending 5 (warm)');
  g.cineSkip(); step(g, 2);
  const e = L.endings.at(-1); ok(e && e.id === 'tea' && e.all.length === 5 && !g.hel.defeated && g.hel.pos.distanceTo(g.hel.home) < 0.01 && g.save().surrenders === 2, 'ending 5 recorded; Hel back home, not defeated; surrenders saved');
  g.afterEnding(); step(g, 3); ok(!g.W.over, 'world resumes after ending 5');
  g.choose('tea'); ok(!g.cine, 'ending 5 cannot be picked at the bell');
  // pure random: roughly 25% over many rolls
  let hits = 0; const N = 4000; for (let i = 0; i < N; i++) if (Math.random() < g.SURRENDER_P) hits++; ok(Math.abs(hits / N - 0.25) < 0.03, 'Math.random roll rate ~25%: ' + (hits / N).toFixed(3));
}
{ // keeper dialogue changes with progress
  const { g, L } = mk();
  g.player.pos.set(6.2, 0, 4.6); g.player.state = 'idle'; step(g, 2); if (g.cine) g.cineSkip(); step(g, 1, { events: ['use'] }); const a = L.cine.at(-1).text; g.cineSkip();
  g.debug.bossDie(g.vasku); step(g, 200); if (g.cine) g.cineSkip();
  g.player.pos.set(6.2, 0, 4.6); g.player.state = 'idle'; step(g, 2); if (g.cine) g.cineSkip(); step(g, 1, { events: ['use'] }); const b = L.cine.at(-1).text; g.cineSkip();
  ok(a !== b && /鳴殼倒了/.test(b), '珂菈 reacts to Vasku being down');
}
{ // each duelist fights for 40 s against a stationary player without errors, and lands hits
  for (const id of ['ilei', 'odrin', 'hel']) {
    const { g, L } = mk(11); const b = g[id]; g.player.maxHp = g.player.hp = 1e6;
    g.player.pos.copy(b.home).add(new THREE.Vector3(Math.sin(b.homeYaw) * 6, 0, Math.cos(b.homeYaw) * 6));
    g.debug.startBoss(b); g.story.seen['intro_' + id] = true; const used = new Set(); let hp0 = g.player.hp;
    for (let i = 0; i < 60 * 40; i++) { g.update(dt, {}); if (b.state === 'attack') used.add(b.atkKey); if (i === 60 * 20) { b.hp = b.maxHp * 0.4; b.pendingPhase = true; } if (g.player.state === 'dead') break; }
    ok(g.player.hp < hp0 && used.size >= 4, id + ': ' + used.size + ' moves used (' + [...used].join(',') + '), dmg ' + Math.round(hp0 - g.player.hp) + ', phase ' + b.phase);
    ok(isFinite(b.pos.x + b.pos.z) && g.walkSD(b.pos.x, b.pos.z) < 1.5, id + ' stays in arena');
    ok(L.barks.some(x => x.who && b.name.includes(x.who)), id + ' speaks a phase-2 line mid-fight: ' + (L.barks[0] && L.barks[0].text));
    b.hp = b.maxHp * 0.15; step(g, 2); ok(L.barks.length >= 2, id + ' low-HP line');
  }
}
{ // story while playing: pickup lore, death tip from 珂菈 after dying to a boss, once only
  const { g, L } = mk(5);
  const p = g.pickups ? g.pickups.find(p => p.id === 'oil') : null;
  g.player.pos.set(14, 0, -23.2); g.player.state = 'idle'; step(g, 2); if (g.cine) g.cineSkip(); step(g, 1, { events: ['use'] }); step(g, 2);
  ok(L.barks.some(b => /湯/.test(b.text)), 'pickup lore line plays: ' + (L.barks.at(-1) && L.barks.at(-1).text));
  g.story.seen.intro_vasku = true; g.debug.startBoss(g.vasku); step(g, 5); g.player.hp = 0; g.debug.respawn ? null : null;
  for (let i = 0; i < 1800 && !L.barks.some(b => /鐘殼/.test(b.text) && b.who); i++) { g.update(dt, {}); if (g.player.state === 'dead' && i % 60 === 59) g.update(dt, { events: ['use'] }); }
  ok(L.barks.some(b => b.who === '守燈人 珂菈' && /鐘殼/.test(b.text)), '珂菈 gives a tip after the first death to Vasku');
  const n = L.barks.length; g.save(); ok(g.save().seen.includes('b_tip_vasku'), 'tip remembered in save');
}
console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
