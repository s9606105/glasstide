// v22: moving a save between devices with no server. QR code (decoded here with jsQR, test-only), share link with
// the save in the # part, .glasstide file. Every way checks the data, shows it, and waits for a second press.
import * as THREE from '/tmp/soulsdeps/node_modules/three/build/three.module.js';
import { JSDOM } from '/tmp/soulsdeps/node_modules/jsdom/lib/api.js';
import fs from 'fs'; import { createRequire } from 'module';
const jsQR = createRequire('/tmp/soulsdeps/')('jsqr');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const root = new URL('..', import.meta.url);
const html = fs.readFileSync(new URL('dist/index.html', root), 'utf8');
const HAN = /[\u3400-\u9fff\uff01-\uff5e\u3001-\u303f\u2027]/;
const blobs = []; URL.createObjectURL = b => { blobs.push(b); return 'blob:x' + blobs.length; }; URL.revokeObjectURL = () => {};
let n = 0;
function boot(store, opts = {}) {
  const dom = new JSDOM(html.replace(/<script type="module">[\s\S]*<\/script>/, ''), { pretendToBeVisual: true, url: `https://glasstide${++n}.test/glasstide/${opts.hash || ''}` });
  const w = dom.window, errors = []; let rafs = []; w.requestAnimationFrame = f => rafs.push(f);
  w.HTMLCanvasElement.prototype.requestPointerLock = () => Promise.reject(new Error('sandbox'));
  w.navigator.getGamepads = () => [];
  const clip = { text: null }; if (opts.clipboard !== false) Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: async t => { clip.text = t; } } });
  const shared = []; if (opts.share) Object.defineProperty(w.navigator, 'share', { value: async d => { shared.push(d); if (opts.share === 'abort') { const e = new Error('x'); e.name = 'AbortError'; throw e; } } });
  class FakeRenderer { constructor() { this.shadowMap = {}; } setPixelRatio() {} setSize() {} render() {} }
  const code = html.match(/<script type="module">([\s\S]*?)<\/script>/)[1].replace(/^import .*$/m, '').replace('const game = createGame(THREE, { ui, sfx: AU.fx, coach: S.coach, assist: S.assist, I18, I18T, lang: LANG });', '$& window.__t = { game, ui };');
  if (!store['glasstide.settings']) store = { ...store, 'glasstide.settings': '{"lang":"zh"}' };
  for (const [k, v] of Object.entries(store)) w.localStorage.setItem(k, v);
  const loc = { reloads: 0, reload() { this.reloads++; }, get hash() { return w.location.hash; }, get pathname() { return w.location.pathname; }, get search() { return w.location.search; } };
  const fn = new Function('THREE', 'window', 'document', 'addEventListener', 'innerWidth', 'innerHeight', 'navigator', 'devicePixelRatio', 'performance', 'requestAnimationFrame', 'getComputedStyle', 'localStorage', 'location', 'history', code);
  try { fn({ ...THREE, WebGLRenderer: FakeRenderer }, w, w.document, w.addEventListener.bind(w), 1280, 720, w.navigator, 1, { now: () => Date.now() }, w.requestAnimationFrame, w.getComputedStyle, w.localStorage, loc, w.history); } catch (e) { errors.push('init:' + e.stack); }
  let now = Date.now(); const tick = k => { for (let i = 0; i < k; i++) { const f = rafs; rafs = []; now += 16; f.forEach(cb => { try { cb(now); } catch (e) { errors.push(e.stack); } }); } };
  const $ = id => w.document.getElementById(id);
  const dump = () => { const o = {}; for (let i = 0; i < w.localStorage.length; i++) { const k = w.localStorage.key(i); o[k] = w.localStorage.getItem(k); } return o; };
  w.addEventListener('error', e => errors.push('win:' + e.message));
  tick(5); return { w, $, tick, errors, loc, clip, shared, dump };
}
const flush = (ms = 60) => new Promise(r => setTimeout(r, ms));
function readQr(svg) { // rasterise the page's own SVG (unit squares) and decode it like a phone would
  const vb = +svg.match(/viewBox="0 0 (\d+) /)[1], s = 4, N = vb * s, img = new Uint8ClampedArray(N * N * 4).fill(255);
  for (const m of svg.matchAll(/M(\d+) (\d+)h1v1h-1z/g)) { const x = +m[1], y = +m[2]; for (let a = 0; a < s; a++) for (let b = 0; b < s; b++) { const i = ((y * s + a) * N + x * s + b) * 4; img[i] = img[i + 1] = img[i + 2] = 0; } }
  const r = jsQR(img, N, N); return { text: r && r.data, modules: vb - 8 };
}

// ---- a realistic late-game player on the PC
const save = { v: 1, at: 1797521067999, lit: ['shore', 'lighthouse', 'keep', 'cloister', 'sunkbell', 'stair'], rest: 'stair', defeated: ['vasku', 'ilei', 'odrin'], trials: {}, surrenders: 1, taken: ['oil', 'oil2', 'shards', 'vital', 'whet', 'w_hook', 'w_maul', 'sp_blaze'], gate: true, gate2: true, walls: ['w1', 'w2'], pl: { attrs: { vig: 40, end: 30, str: 35, dex: 22, lamp: 18 }, wpn: 'maul', spell: 1 }, shards: 12345, dropped: null, seen: ['a', 'b', 'c'], flags: {}, talk: { kora: 2 }, endings: [1], altar: false, stats: { deaths: 30, bossTries: 12, hitsLanded: 900, dmgTaken: 9000 } };
const at = {}; let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
for (let i = 0; i < 60; i++) at[['l.', 'b.'][i % 2] + Math.floor(rnd() * 1e9).toString(36) + '@' + Math.floor(rnd() * 900 + 10)] = Math.floor(rnd() * 40) + 1; // worst case: places that don't repeat
const bigStats = { v: 1, n: 87, boss: 40, area: [30, 40, 17], by: { husk: 20, vasku: 12, ilei: 8, odrin: 10, hel: 10, hazard: 5, crawl: 10, monk: 6, shield: 6 }, at, last: { area: 2, by: 'hel', place: 'b.hel', trial: false } };
const smallStats = { v: 1, n: 3, boss: 1, area: [2, 1, 0], by: { husk: 2, vasku: 1 }, at: { 'l.shore': 2, 'b.vasku': 1 }, last: { area: 0, by: 'husk', place: 'l.shore', trial: false } };
const pc = { 'glasstide.save.v1': JSON.stringify(save), 'glasstide.settings': JSON.stringify({ lang: 'zh', q: 'hi', sens: 1.4 }), 'glasstide.endings': '[1,3]', 'glasstide.trials': '{"vasku":{"best":123456}}', 'glasstide.stats': JSON.stringify(smallStats) };

// ---- 1. PC shows a QR; a phone camera reads it
const A = boot(pc);
A.$('bakBtn').click(); ok(A.$('bakP').style.display === 'flex' && A.$('xQrBox').hidden, 'title link opens the panel, QR hidden until asked');
ok(A.$('bakBtn').textContent === '換裝置／備份存檔', 'title link says what it is for');
A.$('xQr').click(); await flush();
const svg = A.$('xQrImg').innerHTML; ok(/^<svg/.test(svg) && !A.$('xQrBox').hidden && A.$('xQr').textContent === '收起 QR 碼', 'QR drawn in the page as SVG');
const q1 = readQr(svg);
ok(q1.text && q1.text.startsWith('https://s9606105.github.io/glasstide/#g=GT2-'), 'QR decodes to the game link with the save after #: ' + (q1.text || '').slice(0, 60) + '… (' + (q1.text || '').length + ' chars, ' + q1.modules + ' modules)');
ok(q1.modules <= 117, 'QR stays at version 25 or under, scannable off a screen: ' + q1.modules);
ok(!/死亡紀錄太長/.test(A.$('xQrNote').textContent) && /相機/.test(A.$('xQrNote').textContent), 'small death record rides in the QR; note says how to scan');
ok(!q1.text.includes('?'), 'save is never in the query part (it would reach the server)');
const before = JSON.stringify(A.dump()); A.$('xQr').click(); ok(A.$('xQrBox').hidden, 'second press hides the QR');
ok(JSON.stringify(A.dump()) === before, 'making a QR changes nothing stored');

// ---- 2. phone opens that link
const B = boot({ 'glasstide.settings': JSON.stringify({ lang: 'zh', q: 'lo' }) }, { hash: q1.text.slice(q1.text.indexOf('#')) });
await flush(120);
ok(B.$('bakP').style.display === 'flex', 'opening the link opens the panel by itself');
ok(B.w.location.hash === '' && !B.w.location.href.includes('GT2'), 'save wiped from the address bar: ' + B.w.location.href);
ok(/^從連結帶來的存檔：/.test(B.$('bakMsg').textContent) && /打倒 3 隻 Boss/.test(B.$('bakMsg').textContent) && /死亡紀錄 3 次/.test(B.$('bakMsg').textContent), 'shows what is inside: ' + B.$('bakMsg').textContent);
ok(B.$('bakLoad').textContent === '確定還原，取代目前存檔' && !B.w.localStorage.getItem('glasstide.save.v1'), 'nothing written before the confirm press');
B.$('bakLoad').click();
const got = B.dump();
ok(B.loc.reloads === 1 && got['glasstide.save.v1'] === pc['glasstide.save.v1'] && got['glasstide.endings'] === '[1,3]' && got['glasstide.trials'] === pc['glasstide.trials'] && got['glasstide.stats'] === pc['glasstide.stats'], 'confirm brings save, endings, trials and death record over');
const gs = JSON.parse(got['glasstide.settings']);
ok(gs.sens === 1.4 && gs.q === 'lo', 'settings come along, but the phone keeps its own graphics quality');

// ---- 3. big death record: QR leaves it out and says so; the link keeps it
const C = boot({ ...pc, 'glasstide.stats': JSON.stringify(bigStats) }, { share: true });
C.$('bakBtn').click(); C.$('xQr').click(); await flush();
const q2 = readQr(C.$('xQrImg').innerHTML);
ok(q2.text && /死亡紀錄太長/.test(C.$('xQrNote').textContent) && q2.text.length <= 1200, 'big death record: QR note says it was left out: ' + C.$('xQrNote').textContent + ' / ' + (q2.text || '').length);
const D = boot({}, { hash: q2.text.slice(q2.text.indexOf('#')) }); await flush(120);
ok(/打倒 3 隻 Boss/.test(D.$('bakMsg').textContent) && !/死亡紀錄/.test(D.$('bakMsg').textContent), 'that QR carries progress without the record');
C.$('xShare').click(); await flush();
ok(C.shared.length === 1 && C.shared[0].url.startsWith('https://s9606105.github.io/glasstide/#g=GT2-') && C.shared[0].title === '玻璃潮存檔', 'share sheet gets the link');
ok(/送出了/.test(C.$('xMsg').textContent), 'says it was sent');
const E = boot({}, { hash: C.shared[0].url.slice(C.shared[0].url.indexOf('#')) }); await flush(120);
ok(/死亡紀錄 87 次/.test(E.$('bakMsg').textContent), 'shared link keeps the whole death record: ' + E.$('bakMsg').textContent);
E.$('bakLoad').click(); ok(JSON.parse(E.dump()['glasstide.stats']).n === 87 && Object.keys(JSON.parse(E.dump()['glasstide.stats']).at).length === 60, 'record restored whole');

// ---- 4. share sheet cancelled, no share at all, no clipboard either
const F = boot(pc, { share: 'abort' }); F.$('bakBtn').click(); F.$('xShare').click(); await flush();
ok(F.shared.length === 1 && F.$('xMsg').textContent === '' && F.clip.text === null, 'cancelling the share sheet: quiet, nothing copied');
const G = boot(pc); G.$('bakBtn').click(); G.$('xShare').click(); await flush();
ok(G.clip.text && G.clip.text.startsWith('https://s9606105.github.io/glasstide/#g=') && /連結已複製/.test(G.$('xMsg').textContent), 'no share sheet (most PCs): link copied');
const H = boot(pc, { clipboard: false }); H.$('bakBtn').click(); H.$('xShare').click(); await flush();
ok(!H.$('xLink').hidden && H.$('xLink').value.startsWith('https://') && /長按/.test(H.$('xMsg').textContent), 'no clipboard: link shown selected to copy by hand');

// ---- 5. pasting the whole link (or the short code) into the import box works too
const I = boot({}); I.$('bakBtn').click(); I.$('bakIn').value = 'see this: ' + G.clip.text + '\n'; I.$('bakIn').dispatchEvent(new I.w.Event('input'));
I.$('bakLoad').click(); await flush();
ok(/打倒 3 隻 Boss/.test(I.$('bakMsg').textContent) && I.$('bakLoad').textContent === '確定還原，取代目前存檔', 'pasted link: shows contents, waits');
I.$('bakIn').value = G.clip.text.split('#g=')[1]; I.$('bakIn').dispatchEvent(new I.w.Event('input')); ok(I.$('bakLoad').textContent === '還原這個備份', 'editing the box cancels the pending restore');
I.$('bakLoad').click(); await flush(); I.$('bakLoad').click();
ok(I.loc.reloads === 1 && I.dump()['glasstide.save.v1'] === pc['glasstide.save.v1'], 'bare short code restores too');

// ---- 6. file: download on one device, load on the other
const J = boot(pc); J.$('bakBtn').click(); const nb = blobs.length; J.$('xSave').click();
ok(blobs.length === nb + 1 && /已下載「glasstide-\d{8}\.glasstide」/.test(J.$('xFileMsg').textContent), 'file saved with a dated name: ' + J.$('xFileMsg').textContent);
const ftext = await blobs.at(-1).text();
ok(/^GLASSTIDE-1-[0-9a-f]{8}-/.test(ftext), 'file holds the full backup code');
const K = boot({ 'glasstide.save.v1': JSON.stringify({ ...save, defeated: [] }) }); K.$('bakBtn').click();
const giveFile = (P, text, size) => { Object.defineProperty(P.$('xFile'), 'files', { configurable: true, value: [{ size: size ?? text.length, text: async () => text }] }); P.$('xFile').dispatchEvent(new P.w.Event('change')); };
let clicked = 0; K.$('xFile').click = () => clicked++; K.$('xOpen').click(); ok(clicked === 1 && !K.$('xFile').hasAttribute('accept'), 'Load file opens the picker with no type filter (iPhone greys out unknown types)');
giveFile(K, ftext); await flush();
ok(/^存檔檔案：/.test(K.$('bakMsg').textContent) && /打倒 3 隻 Boss/.test(K.$('bakMsg').textContent) && JSON.parse(K.dump()['glasstide.save.v1']).defeated.length === 0, 'file shows its contents, old save untouched until confirm');
K.$('bakLoad').click(); ok(K.loc.reloads === 1 && K.dump()['glasstide.stats'] === pc['glasstide.stats'], 'file restores everything, death record included');

// ---- 7. bad data never touches the save
const L = boot(pc); L.$('bakBtn').click(); const keep = JSON.stringify(L.dump());
giveFile(L, 'hello, this is a shopping list'); await flush();
ok(/不是玻璃潮/.test(L.$('bakMsg').textContent) && /bmsg err/.test(L.$('bakMsg').className), 'random file refused: ' + L.$('bakMsg').textContent);
giveFile(L, 'x', 5000000); await flush(); ok(/太大/.test(L.$('xFileMsg').textContent), 'huge file refused before reading');
const link = G.clip.text, tampered = link.slice(0, -6) + (link.at(-6) === 'A' ? 'B' : 'A') + link.slice(-5);
const M2 = boot(pc, { hash: tampered.slice(tampered.indexOf('#')) }); await flush(120);
ok(/檢查碼|讀不出來/.test(M2.$('bakMsg').textContent) && M2.$('bakLoad').textContent === '還原這個備份', 'changed link refused: ' + M2.$('bakMsg').textContent);
M2.$('bakLoad').click(); await flush(); ok(M2.loc.reloads === 0 && M2.dump()['glasstide.save.v1'] === pc['glasstide.save.v1'], 'pressing restore after a refusal still writes nothing');
const fake = 'GT2-' + '00000000' + '-jeyJhcHAiOiJ4In0';
const N2 = boot(pc, { hash: '#g=' + fake }); await flush(120); ok(/檢查碼/.test(N2.$('bakMsg').textContent), 'made-up code refused');
const P2 = boot(pc, { hash: '#other' }); await flush(60); ok(P2.$('bakP').style.display !== 'flex' && P2.w.location.hash === '#other', 'other # parts are left alone');
ok(JSON.stringify(L.dump()) === keep, 'refusals left the save as it was');
// a wrongly typed key map inside a valid link is cleaned on load like any setting
const O = boot({ 'glasstide.settings': JSON.stringify({ lang: 'zh', kb: { light: ['KeyL'] } }) }); O.$('bakBtn').click(); O.$('xShare').click(); await flush();
const R = boot({}, { hash: O.clip.text.slice(O.clip.text.indexOf('#')) }); await flush(120); R.$('bakLoad').click();
ok(JSON.parse(R.dump()['glasstide.settings']).kb.light[0] === 'KeyL', 'custom keys travel in the link');
ok(!('kb' in JSON.parse(B.dump()['glasstide.settings'])), 'default keys are left out to keep the QR small');

// ---- 8. link arrives while a game is open in that tab (same page, new #)
const S2 = boot({}); S2.w.location.hash = '#g=' + G.clip.text.split('#g=')[1]; S2.w.dispatchEvent(new S2.w.HashChangeEvent('hashchange')); await flush(120);
ok(S2.$('bakP').style.display === 'flex' && /打倒 3 隻 Boss/.test(S2.$('bakMsg').textContent) && S2.w.location.hash === '', 'a link opened in an open tab is picked up too');

// ---- 9. English
const T = boot({ 'glasstide.settings': JSON.stringify({ lang: 'en' }) }, { share: true }); T.$('bakBtn').click(); T.$('xQr').click(); await flush();
const vis = [...T.$('bakP').querySelectorAll('h2,h3,p,button,b')].filter(e => !e.hidden && !e.closest('[hidden]')).map(e => e.textContent).join(' | ');
ok(!HAN.test(vis), 'English panel has no Chinese: ' + vis.slice(0, 200));
ok(T.$('xQr').textContent === 'Hide QR' && /camera/.test(T.$('xQrNote').textContent), 'English QR button and note');
T.$('xShare').click(); await flush(); ok(T.shared[0].title === 'Glasstide save', 'English share title');
const U = boot({ 'glasstide.settings': JSON.stringify({ lang: 'en' }) }, { hash: q1.text.slice(q1.text.indexOf('#')) }); await flush(120);
ok(/^Save from link: /.test(U.$('bakMsg').textContent) && !HAN.test(U.$('bakMsg').textContent), 'English import message: ' + U.$('bakMsg').textContent);

// ---- 10. the old backup code still works the same way
const V = boot({}); V.$('bakBtn').click(); V.$('bakIn').value = ftext; V.$('bakIn').dispatchEvent(new V.w.Event('input')); V.$('bakLoad').click(); await flush();
ok(/打倒 3 隻 Boss/.test(V.$('bakMsg').textContent), 'backup code pasted: shows contents'); V.$('bakLoad').click(); ok(V.loc.reloads === 1, 'and restores on confirm');

const all = [A, B, C, D, E, F, G, H, I, J, K, L, M2, N2, P2, O, R, S2, T, U, V].flatMap(x => x.errors);
ok(all.length === 0, 'no page errors' + (all.length ? ': ' + all.slice(0, 3).join(' / ') : ''));
console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
