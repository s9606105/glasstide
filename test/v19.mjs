// v19: save backup code. Export packs every glasstide.* key; import validates first, never touches the save on a bad code,
// and asks for a second tap before replacing. Runs the built page in jsdom (two separate "browsers").
import * as THREE from '/tmp/soulsdeps/node_modules/three/build/three.module.js';
import { JSDOM } from '/tmp/soulsdeps/node_modules/jsdom/lib/api.js';
import fs from 'fs';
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

// browser A: play a little, then export from the pause menu (the running game is saved first)
const A = boot({ 'glasstide.settings': JSON.stringify({ lang: 'zh', sens: 1.4 }), 'glasstide.endings': JSON.stringify(['keep', 'soup']), 'glasstide.trials': JSON.stringify({ vasku: { n: 2, best: 95, lv: 30 } }), 'other.app': 'leave me' });
A.$('start').click(); A.tick(40);
const G = A.w.__t.game; G.cine && G.skipCine && G.skipCine(); G.bosses[0].defeated = true; G.player.shards = 4321; G.lanterns[1].lit = true;
A.w.dispatchEvent(new A.w.KeyboardEvent('keydown', { code: 'Escape' })); A.w.dispatchEvent(new A.w.KeyboardEvent('keyup', { code: 'Escape' })); A.tick(2);
A.w.document.querySelector('#pause .tabs button[data-tab=ps]').click();
ok(!!A.$('bakBtn2') && A.$('bakBtn2').closest('#ps'), 'settings tab has a backup row');
A.$('bakBtn2').click();
const codeA = A.$('bakOut').value;
ok(A.$('bakP').style.display === 'flex' && /^GLASSTIDE-1-[0-9a-f]{8}-[A-Za-z0-9_-]+$/.test(codeA), `export shows a versioned, checksummed code (${codeA.length} characters)`);
const savedA = JSON.parse(A.w.localStorage.getItem('glasstide.save.v1'));
ok(savedA && savedA.shards === 4321 && savedA.defeated.includes(G.bosses[0].id), 'export saved the running game first');
A.$('bakCopy').click(); await flush();
ok(A.clip.text === codeA && /已複製/.test(A.$('bakOutMsg').textContent), 'copy button puts the code on the clipboard');
ok(!/other\.app/.test(Buffer.from(codeA.split('-').slice(3).join('-').replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString()), 'only this game\'s data goes in the code');

// browser B: has its own older save. Bad codes must leave it untouched.
const oldB = { 'glasstide.save.v1': JSON.stringify({ v: 1, defeated: [], lit: ['shore'], shards: 7, pl: {} }), 'glasstide.endings': '[]', 'glasstide.settings': JSON.stringify({ lang: 'zh' }) };
const B = boot(oldB);
ok(!!B.$('bakBtn') && B.$('bakBtn').closest('#title'), 'title screen has a backup link');
B.$('bakBtn').click(); ok(B.$('bakP').style.display === 'flex' && B.$('bakOut').value.startsWith('GLASSTIDE-1-'), 'backup panel opens from the title');
const body = codeA.split('-').slice(3).join('-');
const bad = [
  ['empty', ''],
  ['random text', 'hello world'],
  ['cut off', codeA.slice(0, codeA.length - 40)],
  ['one letter changed', codeA.slice(0, -5) + (codeA.at(-5) === 'A' ? 'B' : 'A') + codeA.slice(-4)],
  ['newer version', codeA.replace('GLASSTIDE-1-', 'GLASSTIDE-9-')],
  ['wrong checksum', codeA.replace(/^GLASSTIDE-1-[0-9a-f]{8}/, 'GLASSTIDE-1-00000000')],
];
// a well-formed code whose content is not ours
const fnv = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return ('0000000' + h.toString(16)).slice(-8); };
const mk = o => { const b = Buffer.from(JSON.stringify(o)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); return `GLASSTIDE-1-${fnv(b)}-${b}`; };
bad.push(['foreign key', mk({ app: 'glasstide', v: 1, data: { 'evil.key': '1' } })]);
bad.push(['broken JSON inside', mk({ app: 'glasstide', v: 1, data: { 'glasstide.save.v1': '{oops' } })]);
bad.push(['old save format', mk({ app: 'glasstide', v: 1, data: { 'glasstide.save.v1': '{"v":0}' } })]);
bad.push(['another app', mk({ app: 'other', v: 1, data: {} })]);
for (const [name, c] of bad) {
  B.$('bakIn').value = c; B.$('bakIn').dispatchEvent(new B.w.Event('input'));
  B.$('bakLoad').click(); await flush(); B.$('bakLoad').click(); await flush();
  ok(/err/.test(B.$('bakMsg').className) && /目前的存檔沒有變動/.test(B.$('bakMsg').textContent) && JSON.stringify(B.dump()) === JSON.stringify(oldB) && B.loc.reloads === 0, `bad code (${name}) → "${B.$('bakMsg').textContent.slice(0, 28)}…", save untouched`);
}
// good code, pasted with line breaks as a phone might: first tap only describes, second replaces
B.$('bakIn').value = '  ' + codeA.match(/.{1,60}/g).join('\n') + '\n'; B.$('bakIn').dispatchEvent(new B.w.Event('input'));
B.$('bakLoad').click(); await flush();
ok(/打倒 1 隻 Boss/.test(B.$('bakMsg').textContent) && /結局 2 個/.test(B.$('bakMsg').textContent) && /確定還原/.test(B.$('bakMsg').textContent) && JSON.stringify(B.dump()) === JSON.stringify(oldB), 'first tap describes the backup and asks again: ' + B.$('bakMsg').textContent);
B.$('bakIn').dispatchEvent(new B.w.Event('input'));
ok(!/取代/.test(B.$('bakLoad').textContent), 'editing the code cancels the pending confirmation');
B.$('bakLoad').click(); await flush(); B.$('bakLoad').click();
const after = B.dump(); const wantA = A.dump(); delete wantA['other.app'];
ok(B.loc.reloads === 1 && JSON.stringify(Object.keys(after).sort()) === JSON.stringify(Object.keys(wantA).sort()) && Object.keys(wantA).every(k => after[k] === wantA[k]), 'second tap replaces this browser\'s save, endings, trials and settings, then reloads');

// browser C: the restored data really loads (continue shows the run), and the panel works in English
const C = boot(after);
ok(C.$('cont').style.display === '' && /打倒 1 隻 Boss/.test(C.$('saveinfo').textContent), 'restored save shows on the title: ' + C.$('saveinfo').textContent);
const E = boot({ 'glasstide.settings': JSON.stringify({ lang: 'en' }) }, { clipboard: false });
E.$('bakBtn').click();
const vis = el => { const c = el.cloneNode(true); c.querySelectorAll('textarea').forEach(x => x.remove()); return c.textContent; };
ok(!HAN.test(vis(E.$('bakP'))) && /Move \/ Back up/.test(E.$('bakP').textContent) && E.$('bakIn').placeholder === 'Paste a backup code or save link', 'backup panel in English: ' + vis(E.$('bakP')).replace(/\s+/g, ' ').slice(0, 90));
E.$('bakCopy').click(); await flush(); ok(/Couldn't copy/.test(E.$('bakOutMsg').textContent), 'no clipboard: tells the player to copy by hand');
E.$('bakIn').value = 'nope'; E.$('bakLoad').click(); await flush(); ok(/Not a Glasstide save code/.test(E.$('bakMsg').textContent) && !HAN.test(E.$('bakMsg').textContent), 'English error: ' + E.$('bakMsg').textContent);
E.$('bakIn').value = codeA; E.$('bakIn').dispatchEvent(new E.w.Event('input')); E.$('bakLoad').click(); await flush(); ok(/bosses down/.test(E.$('bakMsg').textContent) && /Yes, replace my save/.test(E.$('bakMsg').textContent) && !HAN.test(E.$('bakMsg').textContent), 'English summary: ' + E.$('bakMsg').textContent);
{ const en = JSON.parse(fs.readFileSync(new URL('src/en.json', root), 'utf8')); const at = Object.entries(en.html).filter(([k, v]) => k.startsWith('@') && v.startsWith('@')); ok(!at.length && E.w.document.querySelector('[title^="@"],[aria-label^="@"],[placeholder^="@"]') === null, 'translated tooltips and labels carry no stray "@"'); }
ok(![A, B, C, E].some(x => x.errors.length), 'no errors ' + [A, B, C, E].flatMap(x => x.errors).join('\n').slice(0, 300));
console.log(fails ? fails + ' FAIL' : 'ALL PASS'); process.exit(fails ? 1 : 0);
