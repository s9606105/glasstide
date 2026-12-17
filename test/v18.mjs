// v18: English compaction. No real browser here, so widths are estimated from per-letter widths × font size
// against each box's CSS width, at a portrait phone (390×844), a landscape phone (844×390) and a low laptop (1366×640).
import * as THREE from '/tmp/soulsdeps/node_modules/three/build/three.module.js';
import fs from 'fs';
import { localize, makeI18 } from '../i18n.mjs';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const root = new URL('..', import.meta.url);
const rd = p => fs.readFileSync(new URL(p, root), 'utf8');
const en = JSON.parse(rd('src/en.json'));
const gameSrc = rd('src/game.js'), shell = rd('src/shell.html');
const strip = s => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&');
// rough advance widths (em) for a proportional serif/sans at weight 600; a little generous on purpose
const W = c => c === ' ' ? 0.27 : /[iljtfr.,;:'!|I()\[\]·]/.test(c) ? 0.31 : /[mwMW]/.test(c) ? 0.86 : /[A-Z]/.test(c) ? 0.68 : /[0-9]/.test(c) ? 0.57 : /[\u3400-\u9fff]/.test(c) ? 1 : 0.53;
const width = (s, px) => [...strip(s)].reduce((a, c) => a + W(c), 0) * px;
const lines = (s, px, box) => { const words = strip(s).split(' '); let n = 1, cur = 0; for (const w of words) { const ww = width(w, px), sp = width(' ', px); if (cur && cur + sp + ww > box) { n++; cur = ww; } else cur += (cur ? sp : 0) + ww; } return n; };
const clamp = (a, v, b) => Math.max(a, Math.min(b, v));
const VP = [{ n: 'portrait phone 390×844', w: 390, h: 844, touch: true }, { n: 'landscape phone 844×390', w: 844, h: 390, touch: true }, { n: 'low laptop 1366×640', w: 1366, h: 640, touch: false }];
const short = v => v.h <= 460;

// 1. collect English text by on-screen role from an English run of the game
fs.writeFileSync('/tmp/glasstide_en18.mjs', localize(gameSrc).code.replace(/from '\.\//g, "from '" + new URL('src/', root).pathname));
const { createGame } = await import('/tmp/glasstide_en18.mjs');
const { I18, I18T } = makeI18(en.js);
const R = { toast: new Set(), bark: new Set(), cine: new Set(), title: new Set(), prompt: new Set(), lore: new Set() };
const ui = new Proxy({}, { get: (_, k) => (...a) => { if (k === 'toast' && typeof a[0] === 'string') R.toast.add(a[0]); if (k === 'bark' && a[0]) R.bark.add(a[0].text); if (k === 'prompt' && a[0]) R.prompt.add(a[0]); } });
const take = h => { let k = 0; while (h.cine && k++ < 80) { for (const s of h.cine.shots) { if (s.text) R.cine.add(s.text); if (s.title) R.title.add(s.title); } h.cineNext(); for (let i = 0; i < 3; i++) h.update(1 / 60, {}); } };
const g = createGame(THREE, { headless: true, ui, I18, I18T, lang: 'en' }); g.W.noSave = true;
const ids = [...gameSrc.slice(gameSrc.indexOf('const SCENES = {'), gameSrc.indexOf('const SCENES = {') + 30000).matchAll(/^    (\w+): \(\) =>/gm)].map(m => m[1]);
for (const id of ids) { try { g.playCine(id); take(g); } catch {} }
for (const b of g.bosses) { try { g.debug.bossIntro(b); take(g); } catch {} }
for (let i = 0; i < 4; i++) { g.debug.talkNpc(); take(g); }
for (const b of g.bosses) b.defeated = true;
for (let i = 0; i < 6; i++) { g.debug.talkNpc(); take(g); }
for (const id of ['keep', 'break', 'mirror', 'song']) { const h = createGame(THREE, { headless: true, ui, I18, I18T, lang: 'en' }); h.W.noSave = true; for (const b of h.bosses) b.defeated = true; Object.assign(h.story.flags, { mirror: true, tongue: true, song: true, clean: true }); try { h.choose(id); } catch {} take(h); }
for (const p of [0, 1]) { const h = createGame(THREE, { headless: true, ui, I18, I18T, lang: 'en', rand: () => p }); h.W.noSave = true; try { h.surrender(); } catch {} take(h); }
for (const s of g.loreSpots) R.lore.add(s.text);
// every message the game can toast or bark, read from the source so branches the run never reaches are checked too
const src = localize(gameSrc).code;
for (const m of src.matchAll(/call\('toast', ([^;]*?)\);/g)) for (const q of m[1].matchAll(/I18\('((?:[^'\\]|\\.)*)'\)/g)) { const v = en.js[q[1]]; if (v) R.toast.add(v + (/：$|: $/.test(v) ? 'Shore Lantern' : '')); }
for (const m of src.matchAll(/bark\('\w+', [^,]+, I18\('((?:[^'\\]|\\.)*)'\)/g)) R.bark.add(en.js[m[1]]);
// every prompt the game can show (see nearbyUse)
for (const L of g.lanterns) { R.prompt.add(I18('休息（') + L.name + I18('）')); R.prompt.add(I18('點亮潮燈')); }
R.prompt.add(I18('交談（') + g.npc.name + I18('）'));
for (const k of ['拾取', '查看遺骸', '閱讀刻字', '推開鐵柵', '從這一側打不開', '穿過鹽霧', '觸碰潮心鐘']) R.prompt.add(I18(k));
ok(R.cine.size > 60 && R.toast.size > 30 && R.prompt.size >= 9 && R.lore.size >= 12, `collected English text by role: ${Object.entries(R).map(([k, v]) => k + ' ' + v.size).join(', ')}`);

const check = (role, set, fn) => { const bad = []; for (const s of set) for (const v of VP) { const r = fn(s, v); if (r) bad.push(`[${v.n}] ${r}: "${strip(s).slice(0, 70)}"`); } ok(!bad.length, `${role}: ${set.size} texts fit` + (bad.length ? ` — ${bad.length} too big, e.g.\n   ` + bad.slice(0, 4).join('\n   ') : '')); };

// 2. per-role limits (box widths and font sizes mirror the html[lang=en] rules in shell.html)
check('prompts (one line, ≤28 letters)', R.prompt, (s, v) => s.length > 28 ? s.length + ' letters' : width(s, 14) > v.w * 0.9 - 32 ? 'wider than the screen' : null);
check('toasts (≤2 lines, ≤72 letters)', R.toast, (s, v) => { const px = v.touch ? 14 : clamp(14, v.w * 0.02, 19), box = Math.min(640, v.w * 0.86); const n = lines(s, px, box); return s.length > 72 ? s.length + ' letters' : n > 2 ? n + ' lines' : null; });
check('lines over gameplay (≤3 lines on a portrait phone, ≤2 elsewhere)', R.bark, (s, v) => { const px = short(v) ? 14 : clamp(14, v.w * 0.0175, 18), box = Math.min(760, v.w * 0.88); const n = lines(s, px, box); return n > (v.h > v.w ? 3 : 2) ? n + ' lines' : null; });
check('cutscene lines (≤3 lines on a portrait phone, ≤2 elsewhere)', R.cine, (s, v) => { const px = short(v) ? 14 : clamp(15, v.w * 0.02, 20), box = Math.min(820, v.w * 0.9); const n = lines(s, px, box); return s.length > 125 ? s.length + ' letters' : n > (v.h > v.w ? 3 : 2) ? n + ' lines' : null; });
check('cutscene titles (≤2 lines, heavy type)', R.title, (s, v) => { const px = clamp(22, v.w * 0.052, 48) * 1.12, n = lines(s, px, v.w * 0.92); return n > 2 ? n + ' lines' : null; });
check('lore and carvings (≤125 letters, ≤3 lines)', R.lore, (s, v) => { const px = short(v) ? 14 : clamp(14, v.w * 0.0175, 18); const n = lines(s, px, Math.min(760, v.w * 0.88)); return s.length > 125 ? s.length + ' letters' : n > 3 ? n + ' lines' : null; });

// 3. the lessons, with the longest key name each input mode can put in them
{ const T = ['<b>鎖定</b>：按 ${k(\'Q\'', 'dodge', 'guard', 'parry', 'heal', 'stam'];
  const tmpl = Object.entries(en.js).filter(([k]) => /^<b>(鎖定|翻滾|格擋|彈反|補血|耐力)<\/b>/.test(k)).map(([, v]) => v);
  const L = new Set(); for (const t of tmpl) for (const key of ['Left click', 'Space', 'Attack']) L.add(t.replace(/\{\d\}/g, `<kbd>${key}</kbd>`));
  ok(tmpl.length === 6, 'found the 6 lessons');
  check('lessons (≤110 letters, ≤3 lines)', L, (s, v) => { const px = v.touch ? 13 : 14, box = Math.min(480, v.w * 0.86) - 32; const n = lines(s, px, box); return strip(s).length > 110 ? strip(s).length + ' letters' : n > 3 ? n + ' lines' : null; });
}
// 4. buttons and menus
{ const TB = JSON.parse(shell.match(/const TB = (\[[^;]*\]);/)[1].replace(/'/g, '"'));
  const bad = [];
  for (const v of VP.filter(v => v.touch)) { const k = clamp(0.6, Math.min(v.w, v.h) / 420, 1.15);
    for (const [zh, , size] of TB) { const t = en.js[zh], px = Math.round((size < 48 ? 12 : 14) * Math.max(0.85, k) * 0.9);
      if (!t || t.length > 6) bad.push(`${zh}→${t} (${t && t.length} letters)`); else if (width(t, px) > size * k * 0.84) bad.push(`[${v.n}] ${t} wider than its ${Math.round(size * k)} px button`); } }
  ok(!bad.length, `touch buttons: ${TB.map(t => en.js[t[0]]).join(' ')} — all ≤6 letters and fit` + (bad.length ? ' — ' + bad.join('; ') : ''));
  const tabs = ['按鍵說明', '屬性', '裝備', '設定'].map(k => en.html[k]);
  const row = tabs.reduce((a, t) => a + width(t, 15) + 24 + 6, 0);
  ok(row <= 390 * 0.96 - 32, `pause tabs fit one row on a portrait phone (${Math.round(row)} px of ${Math.round(390 * 0.96 - 32)}): ${tabs.join(' · ')}`);
  const sub = ['角色', '結局收藏', '高等挑戰', '操作說明'].map(k => en.html[k]);
  ok(sub.every(t => width(t, 15) <= Math.min(340, 390 * 0.88) / 2 - 6 - 32) && sub.every(t => width(t, 15) <= Math.min(640, 844 * 0.94) / 4 - 8 - 20), `title buttons fit one line, portrait and landscape: ${sub.join(' · ')}`);
  const labels = [...shell.matchAll(/<label for="\w+">([^<]+)<\/label>/g)].map(m => en.html[m[1]] || '?');
  ok(labels.every(t => t !== '?' && lines(t, 15, 6.5 * 15) <= 2 && t.length <= 14), `settings labels short enough for the phone column: ${labels.join(' · ')}`);
  const ctl = [...shell.matchAll(/<p class="tip">([^<]+)<\/p>/g)].map(m => en.html[m[1]]);
  ok(ctl.length === 5 && ctl.every(t => t && t.length <= 115), 'controls-page tips ≤115 letters: ' + ctl.map(t => t && t.length).join(', '));
  const lede = en.html[[...Object.keys(en.html)].find(k => k.startsWith('你是最後一個提燈的燈芯人'))];
  ok(lede && lede.length <= 100, 'title intro ≤100 letters: ' + lede);
}
// 5. the English styles are in the page, and the Chinese page is untouched by them
{ const css = shell.slice(0, shell.indexOf('</style>'));
  for (const sel of ['#bark .txt', '#cine .txt', '#coach', '#toast', '#prompt']) ok(css.includes('html[lang=en] ' + sel + '{'), `English sizing rule for ${sel}`);
  ok(!/html\[lang=en\][^{]*\{[^}]*letter-spacing:\s*\.1/.test(css), 'no wide letter-spacing on English text');
  const zh = Object.keys(en.js).length; ok(zh > 390, `dictionary still complete (${zh} entries)`);
}
console.log(fails ? fails + ' FAIL' : 'ALL PASS'); process.exit(fails ? 1 : 0);
