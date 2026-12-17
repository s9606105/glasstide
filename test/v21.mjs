// v21: death record. game.js reports who/where on each death (headless checks); the page keeps lifetime tallies
// in glasstide.stats, shows them on the death screen, a title link and a panel, and the backup code carries them.
import * as THREE from '/tmp/soulsdeps/node_modules/three/build/three.module.js';
import { JSDOM } from '/tmp/soulsdeps/node_modules/jsdom/lib/api.js';
import fs from 'fs';
import { createGame } from '../src/game.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const root = new URL('..', import.meta.url);
const html = fs.readFileSync(new URL('dist/index.html', root), 'utf8');
const HAN = /[\u3400-\u9fff\uff01-\uff5e\u3001-\u303f\u2027]/;
let n = 0;
function boot(store, opts = {}) {
  const dom = new JSDOM(html.replace(/<script type="module">[\s\S]*<\/script>/, ''), { pretendToBeVisual: true, url: `https://glasstide${++n}.test/` });
  const w = dom.window, errors = []; let rafs = []; w.requestAnimationFrame = f => rafs.push(f);
  w.HTMLCanvasElement.prototype.requestPointerLock = () => Promise.reject(new Error('sandbox'));
  w.navigator.getGamepads = () => [];
  const clip = { text: null }; if (opts.clipboard !== false) Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: async t => { clip.text = t; } } });
  class FakeRenderer { constructor() { this.shadowMap = {}; } setPixelRatio() {} setSize() {} render() {} }
  const code = html.match(/<script type="module">([\s\S]*?)<\/script>/)[1].replace(/^import .*$/m, '').replace('const game = createGame(THREE, { ui, sfx: AU.fx, coach: S.coach, assist: S.assist, I18, I18T, lang: LANG });', '$& window.__t = { game, ui };');
  for (const [k, v] of Object.entries(store)) w.localStorage.setItem(k, v);
  const loc = { reloads: 0, reload() { this.reloads++; } };
  const fn = new Function('THREE', 'window', 'document', 'addEventListener', 'innerWidth', 'innerHeight', 'navigator', 'devicePixelRatio', 'performance', 'requestAnimationFrame', 'getComputedStyle', 'localStorage', 'location', code);
  try { fn({ ...THREE, WebGLRenderer: FakeRenderer }, w, w.document, w.addEventListener.bind(w), 1280, 720, w.navigator, 1, { now: () => Date.now() }, w.requestAnimationFrame, w.getComputedStyle, w.localStorage, loc); } catch (e) { errors.push('init:' + e.stack); }
  let now = Date.now(); const tick = k => { for (let i = 0; i < k; i++) { const f = rafs; rafs = []; now += 16; f.forEach(cb => { try { cb(now); } catch (e) { errors.push(e.stack); } }); } };
  const $ = id => w.document.getElementById(id);
  const dump = () => { const o = {}; for (let i = 0; i < w.localStorage.length; i++) { const k = w.localStorage.key(i); o[k] = w.localStorage.getItem(k); } return o; };
  tick(5); return { w, $, tick, errors, loc, clip, dump };
}
const flush = () => new Promise(r => setTimeout(r, 30));


const dt = 1 / 60;
// ---- headless: a real husk kill, a boss kill, a hazard kill
{
  const got = [];
  const g2 = createGame(THREE, { headless: true, seed: 3, ui: { died: d => got.push(d) } }); const P2 = g2.player;
  for (let i = 0; i < 5; i++) g2.update(dt, {});
  const h = g2.enemies.find(e => e.kind === 'husk'); g2.enemies.forEach(e => { if (e !== h) { e.dead = true; e.hp = 0; } });
  h.pos.set(P2.pos.x, 0, P2.pos.z - 2.0); h.yaw = 0; P2.yaw = Math.PI; P2.hp = 1;
  for (let i = 0; i < 900 && P2.state !== 'dead'; i++) g2.update(dt, {});
  ok(P2.state === 'dead' && got.length === 1, 'husk kills the player and the page is told once');
  const d = got[0] || {};
  ok(d.by === 'husk' && d.area === 0 && d.place === 'l.shore' && !d.trial, 'husk death: ' + JSON.stringify(d));
  ok(g2.deathLabel('husk') === '玻璃傀' && g2.placeLabel('l.shore') === '岸邊潮燈旁', 'labels: ' + g2.deathLabel('husk') + ' / ' + g2.placeLabel('l.shore'));
  ok(g2.placeLabel('l.shore@40') === '離岸邊潮燈約 40 公尺' && g2.placeLabel('b.vasku') === '鳴殼 ‧ 瓦斯庫的戰場' && g2.placeLabel('zzz') === '某處', 'far, arena and unknown places read well');
  ok(g2.deathLabel('vasku') === '鳴殼 ‧ 瓦斯庫' && g2.deathLabel('hazard') === '機關與地形' && g2.deathLabel('???') === '其他', 'boss, hazard, unknown causes');
  // the boss: stand in the arena, let it swing
  g2.debug.respawn(); for (let i = 0; i < 10; i++) g2.update(dt, {});
  const B = g2.vasku; g2.enemies.forEach(e => { e.dead = true; e.hp = 0; });
  P2.pos.set(B.home.x, 0, B.home.z + 5); g2.debug.startBoss && g2.debug.startBoss(B); P2.hp = 1;
  for (let i = 0; i < 2400 && P2.state !== 'dead'; i++) g2.update(dt, {});
  const d2 = got[1] || {};
  ok(d2.by === 'vasku' && d2.place === 'b.vasku', 'boss death counts the boss and its arena: ' + JSON.stringify(d2));
  // far from every lantern and arena: a husk brought out onto the shore cliffs
  g2.debug.respawn(); for (let i = 0; i < 10; i++) g2.update(dt, {}); g2.bosses.forEach(b => (b.active = false));
  const before = got.length; P2.pos.set(30, 0, -40); P2.hp = 1;
  const h2 = g2.enemies.find(e => e.kind === 'husk'); h2.dead = false; h2.hp = h2.maxHp; h2.state = 'idle'; h2.pos.set(P2.pos.x, 0, P2.pos.z - 2); h2.home.copy(h2.pos); h2.yaw = 0; P2.yaw = Math.PI;
  for (let i = 0; i < 1200 && got.length === before; i++) g2.update(dt, {});
  const d3 = got.at(-1) || {};
  ok(/@\d+0$/.test(d3.place) && /約 \d+0 公尺/.test(g2.placeLabel(d3.place)), 'far from any landmark: distance rounded to 10 m: ' + d3.place + ' → ' + g2.placeLabel(d3.place));
}

// ---- the page
const key = (T, code, type = 'keydown') => T.w.dispatchEvent(new T.w.KeyboardEvent(type, { code, bubbles: true, cancelable: true }));
const A = boot({ 'glasstide.settings': JSON.stringify({ lang: 'zh' }) });
ok(A.$('statBtn').hidden, 'no death link on a fresh title');
A.$('start').click(); A.tick(40); const G = A.w.__t.game; G.cine && G.cineSkip(); A.tick(2);
const U = A.w.__t.ui;
const die = d => { U.died(d); U.death(true); };
die({ area: 0, by: 'husk', place: 'l.shore', trial: false });
ok(A.$('dead').style.display === 'flex' && A.$('deadAt').textContent === '被玻璃傀打倒，在岸邊潮燈旁。', 'death screen line: ' + A.$('deadAt').textContent);
die({ area: 0, by: 'husk', place: 'l.shore', trial: false });
ok(/這附近第 2 次了/.test(A.$('deadAt').textContent), 'second death at the same spot counts it');
for (let i = 0; i < 3; i++) die({ area: 0, by: 'vasku', place: 'b.vasku', trial: false });
ok(A.$('deadAt').textContent === '第 3 次倒在鳴殼 ‧ 瓦斯庫面前。', 'boss line: ' + A.$('deadAt').textContent);
die({ area: 1, by: 'hazard', place: 'l.cloister@40', trial: false });
ok(A.$('deadAt').textContent === '倒在離迴廊潮燈約 40 公尺。', 'hazard line: ' + A.$('deadAt').textContent);
die({ area: 2, by: 'warden', place: 'l.stair', trial: false });
let st = JSON.parse(A.w.localStorage.getItem('glasstide.stats'));
ok(st.n === 7 && st.boss === 3 && st.area.join() === '5,1,1' && st.by.husk === 2 && st.by.vasku === 3 && st.at['b.vasku'] === 3, 'tallies saved: ' + JSON.stringify(st));
ok(!A.$('statBtn').hidden && /倒下 7 次/.test(A.$('statBtn').textContent), 'title link updates: ' + A.$('statBtn').textContent);
// pause → settings → death record
U.death(false); key(A, 'Escape'); key(A, 'Escape', 'keyup'); A.tick(2);
A.w.document.querySelector('#pause .tabs button[data-tab=ps]').click(); A.$('statBtn2').click();
const body = A.$('statBody').textContent;
ok(A.$('statP').style.display === 'flex' && /總共倒下 7 次，其中 Boss 戰 3 次/.test(body), 'panel opens from settings with the totals');
const rows = [...A.$('statBody').querySelectorAll('.srow')].map(r => r.textContent);
ok(rows.slice(0, 3).join('|') === '凍潮海岸5|沉鐘迴廊1|潮心階1', 'area rows: ' + rows.slice(0, 3).join('|'));
ok(rows[3] === '鳴殼 ‧ 瓦斯庫3' && rows[4] === '玻璃傀2', 'top killers, most first: ' + rows.slice(3, 8).join('|'));
ok(rows.some(r => r === '鳴殼 ‧ 瓦斯庫的戰場3') && /最近一次：被潮盾兵打倒，在潮心階潮燈旁。/.test(body), 'places and last death');
key(A, 'Escape'); ok(A.$('statP').style.display === 'none' && A.$('pause').style.display === 'flex', 'Esc closes the panel, still paused');
ok(A.errors.length === 0, 'no errors ' + A.errors.slice(0, 2).join(' | '));

// new browser: the record survives a reload and a new game, and opens from the title
const dumpA = A.dump(); delete dumpA['glasstide.save.v1'];
const B2 = boot(dumpA);
ok(!B2.$('statBtn').hidden && /7/.test(B2.$('statBtn').textContent), 'record is kept without a run save');
B2.$('statBtn').click(); ok(B2.$('statP').style.display === 'flex' && /7/.test(B2.$('statBody').textContent), 'title link opens the panel');
// backup code carries it
B2.$('statP').querySelector('.close').click(); B2.$('bakBtn').click(); const code = B2.$('bakOut').value;
const C = boot({ 'glasstide.settings': JSON.stringify({ lang: 'zh' }) });
C.$('bakBtn').click(); C.$('bakIn').value = code; C.$('bakIn').dispatchEvent(new C.w.Event('input')); C.$('bakLoad').click(); await flush();
ok(/死亡紀錄 7 次/.test(C.$('bakMsg').textContent), 'backup preview mentions the record: ' + C.$('bakMsg').textContent);
C.$('bakLoad').click(); ok(JSON.parse(C.w.localStorage.getItem('glasstide.stats')).n === 7 && C.loc.reloads === 1, 'restore brings the record over');
// clear needs two taps
B2.$('bakP').querySelector('.close').click(); B2.$('statBtn').click(); B2.$('statClr').click();
ok(JSON.parse(B2.w.localStorage.getItem('glasstide.stats')).n === 7 && /再按一次/.test(B2.$('statClr').textContent), 'first tap on clear only asks');
B2.$('statClr').click();
ok(JSON.parse(B2.w.localStorage.getItem('glasstide.stats')).n === 0 && B2.$('statBtn').hidden && /還沒有倒下過/.test(B2.$('statBody').textContent), 'second tap clears and hides the link');
// broken stored value doesn't break the page
const D = boot({ 'glasstide.stats': '{"v":1,"n":"x"}', 'glasstide.settings': JSON.stringify({ lang: 'zh' }) });
ok(D.$('statBtn').hidden && D.errors.length === 0, 'bad stored record is ignored');
ok(B2.errors.length === 0 && C.errors.length === 0, 'no errors ' + [...B2.errors, ...C.errors].slice(0, 2).join(' | '));

// English
const E = boot({ ...A.dump(), 'glasstide.settings': JSON.stringify({ lang: 'en' }) });
E.$('statBtn').click();
const etxt = E.$('statBtn').textContent + ' ' + E.$('statP').textContent;
ok(!HAN.test(etxt), 'English record has no Chinese ' + (etxt.match(new RegExp(HAN.source + '+', 'g')) || []).slice(0, 4).join(' '));
ok(/Deaths: 7/.test(etxt) && /Vasku, the Tolling Shell3/.test(etxt) && /at Vasku, the Tolling Shell's arena3/.test(etxt), 'English rows: ' + [...E.$('statBody').querySelectorAll('.srow')].map(r => r.textContent).join('|'));
E.$('start').click(); E.tick(40); const GE = E.w.__t.game; GE.cine && GE.cineSkip();
E.w.__t.ui.died({ area: 0, by: 'crawler', place: 'l.shore@30', trial: false });
ok(E.$('deadAt').textContent === 'Tidecrawler got you, ~30 m from Shore Lantern.', 'English death line: ' + E.$('deadAt').textContent);
E.w.__t.ui.died({ area: 0, by: 'vasku', place: 'b.vasku', trial: false });
ok(E.$('deadAt').textContent === 'Vasku, the Tolling Shell got you again (#4).', 'English boss line: ' + E.$('deadAt').textContent);
ok(E.errors.length === 0, 'no errors in English ' + E.errors.slice(0, 2).join(' | '));
console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
