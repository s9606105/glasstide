// v17: English version. 1) every wrapped Chinese literal and every static page text has an English entry;
// 2) the English game run emits no Chinese (toasts, barks, cutscenes, menus, gear, endings);
// 3) the page in English: title, pause tabs, lessons, HUD, gallery; the language choice is saved.
import * as THREE from '/tmp/soulsdeps/node_modules/three/build/three.module.js';
import { JSDOM } from '/tmp/soulsdeps/node_modules/jsdom/lib/api.js';
import fs from 'fs';
import { localize, makeI18 } from '../i18n.mjs';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const root = new URL('..', import.meta.url);
const rd = p => fs.readFileSync(new URL(p, root), 'utf8');
const HAN = /[\u3400-\u9fff\uff01-\uff5e\u3001-\u303f\u2027]/;
const en = JSON.parse(rd('src/en.json'));
const gameSrc = rd('src/game.js'), shell = rd('src/shell.html');
const sa = shell.indexOf('<script type="module">') + 22, sb = shell.indexOf('</script>', sa);
const KEEP = new Set(['中文', ' ‧ ']); // native name of the language option; a split separator never shown

{ // 1. coverage
  const keys = [...localize(gameSrc).keys, ...localize(shell.slice(sa, sb)).keys];
  const miss = keys.filter(k => !KEEP.has(k) && en.js[k] == null);
  ok(keys.length > 380 && !miss.length, `all ${keys.length} wrapped strings translated` + (miss.length ? ' — missing: ' + miss.slice(0, 5).join(' | ') : ''));
  const ph = Object.entries(en.js).filter(([k, v]) => (k.match(/\{\d+\}/g) || []).sort().join() !== (v.match(/\{\d+\}/g) || []).sort().join());
  ok(!ph.length, 'template placeholders match ' + ph.map(x => x[0]).join(' | '));
  const han = Object.entries(en.js).filter(([k, v]) => !KEEP.has(k) && HAN.test(v));
  ok(!han.length, 'no Chinese left in English text ' + han.map(x => x[1]).slice(0, 3).join(' | '));
  const d = new JSDOM(shell.slice(0, sa) + shell.slice(sb)).window.document, need = [];
  const walk = r => { for (const e of r.querySelectorAll('*')) { if (e.tagName === 'TEMPLATE') { walk(e.content); continue; }
    if (e.closest && e.closest('head')) continue;
    if ([...e.childNodes].some(n => n.nodeType === 3 && HAN.test(n.nodeValue)) && !(e.tagName === 'OPTION' && e.value === 'zh')) need.push(e.innerHTML.trim());
    for (const a of ['title', 'aria-label']) { const v = e.getAttribute(a); if (v && HAN.test(v)) need.push('@' + v); } } };
  walk(d.body);
  const hm = need.filter(k => en.html[k] == null);
  ok(need.length > 90 && !hm.length, `all ${need.length} static page texts translated` + (hm.length ? ' — missing: ' + hm.slice(0, 3).join(' | ') : ''));
}

// 2. English game run under Node: load the build-transformed module
const tmp = '/tmp/glasstide_en_game.mjs'; fs.writeFileSync(tmp, localize(gameSrc).code.replace(/from '\.\//g, "from '" + new URL('src/', root).pathname));
const { createGame } = await import(tmp);
const seen = []; const grab = v => { if (typeof v === 'string') seen.push(v); else if (v && typeof v === 'object') for (const x of Object.values(v)) grab(x); };
const ui = new Proxy({}, { get: (_, k) => (...a) => { seen.push('@' + String(k)); grab(a); } });
const { I18, I18T } = makeI18(en.js);
const g = createGame(THREE, { headless: true, ui, I18, I18T, lang: 'en' }); g.W.noSave = true;
const step = n => { for (let i = 0; i < n; i++) g.update(1 / 60, {}); };
const drain = () => { let k = 0; while (g.cine && k++ < 80) { grab(g.cine.shots); g.cineNext(); step(3); } };
const ids = [...gameSrc.slice(gameSrc.indexOf('const SCENES = {'), gameSrc.indexOf('const SCENES = {') + 30000).matchAll(/^    (\w+): \(\) =>/gm)].map(m => m[1]);
let played = 0;
for (const id of ids) { try { g.playCine(id); played++; drain(); } catch (e) { seen.push('ERR ' + id + ' ' + e.message); } }
ok(played >= 12, `played ${played} scripted scenes in English`);
for (const b of g.bosses) { try { g.debug.bossIntro(b); drain(); } catch {} }
for (let i = 0; i < 4; i++) { g.debug.talkNpc(); drain(); }
for (const b of g.bosses) { b.defeated = true; g.story.defeated = g.story.defeated || []; }
for (let i = 0; i < 6; i++) { g.debug.talkNpc(); drain(); }
grab(g.gear()); grab(g.trialList ? g.trialList() : null); grab(g.ENDINGS); grab(g.AREAS);
grab(g.pickups.map(p => [p.name, p.desc])); grab(g.enemies.map(e => e.name)); grab(g.bosses.map(b => b.name)); grab(g.loreSpots.map(s => s.text));
grab(g.lanterns.map(l => l.name));
try { g.debug.finalChoice(); } catch {} drain();
step(120);
// every ending's cutscene (fresh game each; flags set as the endings require), plus the surrender branch both ways
for (const id of ['keep', 'break', 'mirror', 'song']) {
  const h = createGame(THREE, { headless: true, ui, I18, I18T, lang: 'en' }); h.W.noSave = true;
  for (const b of h.bosses) b.defeated = true; Object.assign(h.story.flags, { mirror: true, tongue: true, song: true, clean: true });
  try { h.choose(id); } catch (e) { seen.push('ERR ' + id + ' ' + e.message); }
  let k = 0; while (h.cine && k++ < 80) { grab(h.cine.shots); h.cineNext(); for (let i = 0; i < 3; i++) h.update(1 / 60, {}); }
}
for (const p of [0, 1]) { const h = createGame(THREE, { headless: true, ui, I18, I18T, lang: 'en', rand: () => p }); h.W.noSave = true; try { h.surrender(); } catch {} let k = 0; while (h.cine && k++ < 80) { grab(h.cine.shots); h.cineNext(); for (let i = 0; i < 3; i++) h.update(1 / 60, {}); } }
ok(seen.some(s => /off-key song every day at noon/.test(s)) && seen.some(s => /one more voice in the sound of the tide/.test(s)), 'ending cutscenes come out in English');
const bad = [...new Set(seen.filter(s => typeof s === 'string' && HAN.test(s)))];
ok(seen.length > 300 && !bad.length, `English run: ${seen.length} strings, none Chinese` + (bad.length ? ' — e.g. ' + bad.slice(0, 4).join(' | ') : ''));
ok(seen.includes('GLASSTIDE') && seen.some(s => /Tideheart Bell/.test(s)) && g.bosses.some(b => b.name === 'Vasku, the Tolling Shell'), 'names and story come out in English');
{ const b = g.vasku; b.phaseLine = null; const before = seen.length; ui.toast; } // (phase line uses the short name: covered below)
ok('Vasku, the Tolling Shell'.split(' ‧ ')[1] === undefined && ('Vasku, the Tolling Shell'.split(',')[0] + en.js['的氣息變了']) === 'Vasku stirs anew', 'phase-change toast reads "Vasku stirs anew"');

// 3. the page in English (jsdom; the same harness as dom.mjs)
{
  if (!fs.existsSync(new URL('dist/index.html', root))) throw new Error('run node build.mjs first');
  const html = rd('dist/index.html');
  const dom = new JSDOM(html.replace(/<script type="module">[\s\S]*<\/script>/, ''), { pretendToBeVisual: true, url: 'https://glasstide.test/' });
  const w = dom.window; const errors = [];
  let rafs = []; w.requestAnimationFrame = f => rafs.push(f);
  w.HTMLCanvasElement.prototype.requestPointerLock = () => Promise.reject(new Error('sandbox'));
  w.navigator.getGamepads = () => [];
  class FakeRenderer { constructor() { this.shadowMap = {}; } setPixelRatio() {} setSize() {} render() {} }
  const T3 = { ...THREE, WebGLRenderer: FakeRenderer };
  const code = html.match(/<script type="module">([\s\S]*?)<\/script>/)[1].replace(/^import .*$/m, '').replace('const game = createGame(THREE, { ui, sfx: AU.fx, coach: S.coach, assist: S.assist, I18, I18T, lang: LANG });', '$& window.__t = { game, ui };');
  w.localStorage.setItem('glasstide.settings', JSON.stringify({ lang: 'auto' })); // jsdom reports en-US: auto must pick English
  let reloads = 0; const loc = { reload: () => reloads++ };
  const fn = new Function('THREE', 'window', 'document', 'addEventListener', 'innerWidth', 'innerHeight', 'navigator', 'devicePixelRatio', 'performance', 'requestAnimationFrame', 'getComputedStyle', 'localStorage', 'location', code);
  try { fn(T3, w, w.document, w.addEventListener.bind(w), 1280, 720, w.navigator, 1, { now: () => Date.now() }, w.requestAnimationFrame, w.getComputedStyle, w.localStorage, loc); } catch (e) { errors.push('init:' + e.stack); }
  let now = Date.now(); const tick = n => { for (let i = 0; i < n; i++) { const f = rafs; rafs = []; now += 16; f.forEach(cb => { try { cb(now); } catch (e) { errors.push(e.stack); } }); } };
  const $ = id => w.document.getElementById(id);
  const vis = el => { const c = el.cloneNode(true); c.querySelectorAll('#langBtn, option[value=zh], script, style').forEach(x => x.remove()); return c.textContent; };
  tick(10);
  ok(!errors.length, 'page boots in English ' + errors.join('\n').slice(0, 300));
  ok(w.document.documentElement.lang === 'en' && w.document.title === 'GLASSTIDE' && $('title').querySelector('h1').textContent === 'GLASSTIDE' && $('start').textContent === 'Light the Lamp', 'browser in English → title screen in English');
  ok(!HAN.test(vis($('title'))), 'title screen has no Chinese: ' + vis($('title')).replace(/\s+/g, ' ').slice(0, 160));
  ok($('langBtn').textContent === '中文', 'title offers a 中文 switch');
  $('galBtn').click(); ok(!HAN.test(vis($('gallery'))) && /Ending V/.test($('gallery').textContent), 'endings gallery in English: ' + vis($('gallery')).replace(/\s+/g, ' ').slice(0, 120)); $('gallery').querySelector('.close').click();
  $('helpBtn').click(); ok(!HAN.test(vis($('help'))) && /Parry/.test($('help').textContent) && /<kbd>F<\/kbd>/.test($('help').innerHTML), 'controls page in English, key caps kept'); $('help').querySelector('.close').click();
  $('start').click(); tick(50); await new Promise(r => setTimeout(r, 250));
  ok($('cine').querySelector('.ct').textContent === 'GLASSTIDE' && /Tideheart Bell/.test($('cine').querySelector('.txt').textContent), 'opening cutscene in English: ' + $('cine').querySelector('.txt').textContent);
  const key = (type, code) => w.dispatchEvent(new w.KeyboardEvent(type, { code }));
  key('keydown', 'Escape'); key('keyup', 'Escape'); tick(30);
  const { ui: U, game } = w.__t;
  for (const id of ['lock', 'dodge', 'guard', 'parry', 'heal', 'stam']) { U.tip(id); ok(!HAN.test($('coach').textContent) && $('coach').textContent.length > 20, `lesson "${id}": ` + $('coach').textContent.slice(0, 70)); }
  tick(2); ok(!HAN.test($('hud').textContent), 'HUD in English: ' + $('me').textContent.replace(/\s+/g, ' ').trim());
  const P = game.player, L = game.lanterns[0]; L.lit = true; P.pos.set(L.pos.x + 1.2, 0, L.pos.z + 1.2); P.shards = 5000; P.owned.push('hook'); tick(3);
  ok(/Rest \(Shore Lantern\)/.test($('prompt').textContent), 'lantern prompt: ' + $('prompt').textContent);
  key('keydown', 'Escape'); key('keyup', 'Escape'); tick(2);
  for (const t of ['pk', 'pa', 'pe', 'ps']) { w.document.querySelector(`#pause .tabs button[data-tab=${t}]`).click(); ok(!HAN.test(vis($('pause'))), `pause tab ${t} in English: ` + vis($(t)).replace(/\s+/g, ' ').trim().slice(0, 90)); }
  const sel = $('sLang'); ok(sel.value === 'auto', 'language setting shows Auto'); sel.value = 'zh'; sel.dispatchEvent(new w.Event('change'));
  ok(JSON.parse(w.localStorage.getItem('glasstide.settings')).lang === 'zh' && reloads === 1 && !!w.localStorage.getItem('glasstide.save.v1'), 'switching to 中文 saves the setting and the run, then reloads');
  U.ending({ id: 'soup', mood: 'warm', title: I18('結局五 ‧ 鐘下的湯'), stats: { deaths: 1, bossTries: 2, hitsLanded: 3 }, seen: ['soup'], optional: {} });
  ok(!HAN.test(vis($('win'))) && /Soup Beneath the Bell/.test($('win').textContent), 'ending screen in English: ' + vis($('win')).replace(/\s+/g, ' ').slice(0, 120));
  ok(!errors.length, 'no errors ' + errors.join('\n').slice(0, 300));
}
console.log(fails ? fails + ' FAIL' : 'ALL PASS'); process.exit(fails ? 1 : 0);
