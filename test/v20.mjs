// v20: key rebinding. Keyboard/mouse (two per action) and gamepad (one per action), conflicts move the input and say so,
// reserved keys refused, saved in settings, reset to defaults; help page, lessons and gameplay follow the bindings.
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
  w.__pads = []; w.navigator.getGamepads = () => w.__pads;
  const clip = { text: null }; if (opts.clipboard !== false) Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: async t => { clip.text = t; } } });
  class FakeRenderer { constructor() { this.shadowMap = {}; } setPixelRatio() {} setSize() {} render() {} }
  const code = html.match(/<script type="module">([\s\S]*?)<\/script>/)[1].replace(/^import .*$/m, '').replace('function setPause(on) {', 'window.__snap = snapshot; window.__dbg = () => ({ running, paused, kba: KBA.KeyC, keys: [...keys], events: [...events] }); $&').replace('const game = createGame(THREE, { ui, sfx: AU.fx, coach: S.coach, assist: S.assist, I18, I18T, lang: LANG });', '$& window.__t = { game, ui };');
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


const key = (T, code, type = 'keydown') => T.w.dispatchEvent(new T.w.KeyboardEvent(type, { code, bubbles: true, cancelable: true }));
const S0 = { 'glasstide.settings': JSON.stringify({ lang: 'zh' }) };
const A = boot(S0);
const helpTxt = T => T.$('help').querySelector('.ckb').textContent;
ok(/WASD/.test(helpTxt(A).replace(/\s/g, '')) && /Space/.test(helpTxt(A)) && /左鍵/.test(helpTxt(A)), 'help shows the default keys');
ok(!!A.$('help').querySelector('.ckb .rebind'), 'help has a rebind button');
A.$('help').querySelector('.ckb .rebind').click();
ok(A.$('keysP').style.display === 'flex', 'rebind panel opens');
const cell = (T, a, slot) => T.w.document.querySelector(`#keysBody .kb[data-a=${a}]` + (slot === 'pad' ? '[data-pad]' : `[data-slot="${slot}"]`));
ok(cell(A, 'roll', 0).textContent === 'Space' && cell(A, 'light', 0).textContent === '左鍵' && cell(A, 'light', 'pad').textContent === 'RB', 'panel lists keyboard, mouse and pad defaults');
// rebind roll to V
cell(A, 'roll', 0).click(); ok(/按下按鍵/.test(cell(A, 'roll', 0).textContent), 'clicked box waits for a key');
key(A, 'KeyV');
let st = JSON.parse(A.w.localStorage.getItem('glasstide.settings'));
ok(cell(A, 'roll', 0).textContent === 'V' && st.kb.roll[0] === 'KeyV', 'roll rebound to V and saved');
ok(/V/.test(A.w.document.querySelector('#pk .ckb').textContent) && /設成 V/.test(A.$('keysMsg').textContent), 'help and message show the new key');
// conflict: put F (guard) on heal
cell(A, 'heal', 0).click(); key(A, 'KeyF');
st = JSON.parse(A.w.localStorage.getItem('glasstide.settings'));
ok(st.kb.heal[0] === 'KeyF' && !st.kb.guard.includes('KeyF') && /原本用在「格擋／彈反」/.test(A.$('keysMsg').textContent), 'conflict moves F off guard and says so');
ok(st.kb.guard.includes('Mouse3'), 'guard keeps its other input');
// conflict that empties an action
cell(A, 'art', 0).click(); key(A, 'Space') ; // Space now free? roll moved to V, so Space is unbound: plain assign
cell(A, 'roll', 0).click(); key(A, 'KeyC'); // C was art's only key
st = JSON.parse(A.w.localStorage.getItem('glasstide.settings'));
ok(st.kb.art.length === 1 && st.kb.art[0] === 'Space' && st.kb.roll[0] === 'KeyC', 'second slot ok');
cell(A, 'cast', 0).click(); key(A, 'Space');
st = JSON.parse(A.w.localStorage.getItem('glasstide.settings'));
ok(!st.kb.art.length && /現在沒有按鍵/.test(A.$('keysMsg').textContent) && /還沒有按鍵：戰技/.test(A.$('keysWarn').textContent), 'taking an action\'s last key warns it has none');
// reserved keys, Esc cancels, Delete clears
cell(A, 'use', 0).click(); key(A, 'Escape');
ok(!/按下按鍵/.test(A.$('keysBody').textContent) && A.$('keysP').style.display === 'flex' && /取消/.test(A.$('keysMsg').textContent), 'Esc cancels capture without closing the panel');
cell(A, 'use', 0).click(); key(A, 'KeyP');
st = JSON.parse(A.w.localStorage.getItem('glasstide.settings'));
ok(st.kb.use[0] === 'KeyE' && /保留/.test(A.$('keysMsg').textContent), 'P (pause) is refused');
key(A, 'ArrowUp'); ok(/保留/.test(A.$('keysMsg').textContent), 'arrow keys refused');
key(A, 'Delete'); st = JSON.parse(A.w.localStorage.getItem('glasstide.settings'));
ok(!st.kb.use.length && /已清除/.test(A.$('keysMsg').textContent), 'Delete clears the box');
cell(A, 'use', 0).click(); key(A, 'KeyE');
// mouse binding: side button on lock slot 2
cell(A, 'lock', 1).click();
cell(A, 'lock', 1).dispatchEvent(new A.w.MouseEvent('mousedown', { button: 4, bubbles: true }));
st = JSON.parse(A.w.localStorage.getItem('glasstide.settings'));
ok(st.kb.lock[1] === 'Mouse3' && !st.kb.guard.includes('Mouse3') && cell(A, 'lock', 1).textContent === '側鍵', 'mouse side button binds and moves off guard');
// click outside while waiting cancels and binds nothing
cell(A, 'fwd', 1).click(); A.$('keysMsg').dispatchEvent(new A.w.MouseEvent('mousedown', { button: 0, bubbles: true }));
st = JSON.parse(A.w.localStorage.getItem('glasstide.settings'));
ok(st.kb.fwd.length === 1 && !/按下按鍵/.test(A.$('keysBody').textContent), 'clicking outside the grid cancels');
// pad: no pad → message; fake pad → bind
cell(A, 'heal', 'pad').click(); ok(/沒有偵測到手把/.test(A.$('keysMsg').textContent), 'pad column without a pad explains');
const btns = n => Array.from({ length: 17 }, (_, i) => ({ pressed: i === n, value: i === n ? 1 : 0 }));
A.w.__pads = [{ connected: true, buttons: btns(-1), axes: [0, 0, 0, 0] }];
cell(A, 'heal', 'pad').click(); ok(/按手把上的鍵/.test(cell(A, 'heal', 'pad').textContent), 'pad box waits for a button');
A.w.__pads = [{ connected: true, buttons: btns(9), axes: [0, 0, 0, 0] }]; A.tick(2);
ok(/Start 保留/.test(A.$('keysMsg').textContent), 'Start refused');
A.w.__pads = [{ connected: true, buttons: btns(-1), axes: [0, 0, 0, 0] }]; A.tick(1);
A.w.__pads = [{ connected: true, buttons: btns(0), axes: [0, 0, 0, 0] }]; A.tick(2);
st = JSON.parse(A.w.localStorage.getItem('glasstide.settings'));
ok(st.padb.heal[0] === 0 && !st.padb.use.length && cell(A, 'heal', 'pad').textContent === 'A', 'pad A moves to heal (off interact)');
A.w.__pads = [];
ok(A.errors.length === 0, 'no errors while rebinding ' + A.errors.slice(0, 2).join(' | '));

// reload: bindings persist; gameplay follows them
const B = boot(A.dump());
ok(/C/.test(B.$('help').querySelector('.ckb').textContent) && B.w.document.querySelector('#pk .ckb dd:nth-of-type(5)').textContent.includes('C'), 'bindings survive a reload (help shows C for roll)');
B.$('start').click(); B.tick(40); const G = B.w.__t.game; G.cine && G.cineSkip(); B.tick(2);
let snap = B.w.__snap(0.016);
key(B, 'KeyC'); snap = B.w.__snap(0.016);
ok(snap.events.includes('roll'), 'pressing C rolls');
key(B, 'KeyC', 'keyup'); key(B, 'Space'); snap = B.w.__snap(0.016);
ok(snap.events.includes('cast') && !snap.events.includes('roll'), 'Space now casts, no longer rolls');
key(B, 'Space', 'keyup'); key(B, 'KeyF'); snap = B.w.__snap(0.016);
ok(snap.events.includes('heal') && !snap.guard, 'F heals and no longer guards');
key(B, 'KeyF', 'keyup');
B.$('c').dispatchEvent(new B.w.MouseEvent('mousedown', { button: 4, bubbles: true })); snap = B.w.__snap(0.016);
ok(snap.events.includes('lock') && !snap.guard, 'mouse side button locks on');
B.w.dispatchEvent(new B.w.MouseEvent('mouseup', { button: 4 }));
key(B, 'KeyW'); snap = B.w.__snap(0.016); ok(snap.my === 1, 'W still moves forward'); key(B, 'KeyW', 'keyup');
B.w.__pads = [{ connected: true, buttons: btns(0), axes: [0, 0, 0, 0] }]; snap = B.w.__snap(0.016);
ok(snap.events.includes('heal') && !snap.events.includes('use'), 'pad A drinks oil after rebinding'); B.w.__pads = [];
key(B, 'KeyW'); key(B, 'KeyW', 'keyup'); B.w.__t.ui.tip('dodge'); ok(/<kbd>C<\/kbd>/.test(B.$('coach').innerHTML), 'dodge lesson names the new key');
B.w.__t.ui.tip('heal'); ok(/<kbd>F<\/kbd>/.test(B.$('coach').innerHTML), 'heal lesson names the new key');
ok(B.errors.length === 0, 'no errors in play ' + B.errors.slice(0, 2).join(' | '));

// a broken setting can't break input: bad codes dropped, reserved dropped, duplicates resolved
const C = boot({ 'glasstide.settings': JSON.stringify({ lang: 'zh', kb: { roll: ['Escape', 'KeyJ'], light: 'oops', heal: ['KeyR', 'KeyR', 'KeyT', 'KeyY'] }, padb: { heal: [9, 'x'] } }) });
C.$('helpBtn').click(); C.$('help').querySelector('.ckb .rebind').click();
ok(cell(C, 'roll', 0).textContent === '—' && cell(C, 'light', 0).textContent === '左鍵' && cell(C, 'light', 1).textContent === 'J' && cell(C, 'heal', 1).textContent === 'T', 'bad saved bindings are cleaned up: ' + ['roll', 'light', 'heal'].map(a => cell(C, a, 0).textContent + '/' + cell(C, a, 1).textContent).join(' '));
ok(C.w.document.querySelectorAll('#keysBody .kb.pad')[0] && cell(C, 'heal', 'pad').textContent === '—', 'reserved pad button dropped');
// reset
C.$('keysReset').click(); st = JSON.parse(C.w.localStorage.getItem('glasstide.settings'));
ok(st.kb.roll[0] === 'Space' && st.kb.light.join() === 'Mouse0,KeyJ' && st.padb.heal[0] === 2 && /恢復成預設/.test(C.$('keysMsg').textContent), 'reset restores every default');
key(C, 'Escape'); ok(C.$('keysP').style.display === 'none', 'Esc closes the panel');
ok(C.errors.length === 0, 'no errors ' + C.errors.slice(0, 2).join(' | '));
// pause menu: rebind reachable while playing, closes back to the pause menu
const D = boot(S0); D.$('start').click(); D.tick(40); const GD = D.w.__t.game; GD.cine && GD.cineSkip(); D.tick(2);
key(D, 'Escape'); key(D, 'Escape', 'keyup'); D.tick(2);
ok(D.$('pause').style.display === 'flex' && !!D.w.document.querySelector('#pk .ckb .rebind'), 'pause controls tab has the rebind button');
D.w.document.querySelector('#pk .ckb .rebind').click(); key(D, 'Escape');
ok(D.$('keysP').style.display === 'none' && D.$('pause').style.display === 'flex', 'Esc closes the panel and stays paused');

// English
const E = boot({ 'glasstide.settings': JSON.stringify({ lang: 'en', kb: { roll: ['KeyC'] } }) });
E.$('helpBtn').click(); E.$('help').querySelector('.ckb .rebind').click();
cell(E, 'heal', 0).click(); key(E, 'KeyC');
const txt = [E.$('help').textContent, E.$('keysP').textContent].join(' ');
ok(!HAN.test(txt.replace('中文', '')), 'English help and rebind panel have no Chinese ' + (txt.match(new RegExp(HAN.source + '+', 'g')) || []).slice(0, 4).join(' '));
ok(/Rebind/.test(txt) && /was on "Roll"/.test(E.$('keysMsg').textContent) && /Roll/.test(E.$('keysWarn').textContent), 'English messages: ' + E.$('keysMsg').textContent);
ok(E.errors.length === 0, 'no errors in English ' + E.errors.slice(0, 2).join(' | '));
console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
