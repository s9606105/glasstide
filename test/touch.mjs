import { JSDOM } from '/tmp/soulsdeps/node_modules/jsdom/lib/api.js';
import * as THREE0 from '/tmp/soulsdeps/node_modules/three/build/three.module.js';
import fs from 'fs';
const html = fs.readFileSync('dist/index.html','utf8');
const dom = new JSDOM(html.replace(/<script type="module">[\s\S]*<\/script>/,''), { pretendToBeVisual: true, url: 'https://glasstide.test/' });
const w = dom.window; const errors=[];
let rafs=[]; w.requestAnimationFrame = f => rafs.push(f);
w.HTMLCanvasElement.prototype.requestPointerLock = ()=>Promise.reject(new Error('sandbox'));
w.navigator.getGamepads = () => [];
class FakeRenderer { constructor(){ this.shadowMap={}; } setPixelRatio(){} setSize(){} render(){} }
const THREE = { ...THREE0, WebGLRenderer: FakeRenderer };
// v10 phone checks. args: width height (default 740×360 landscape phone)
const W = +process.argv[2] || 740, H = +process.argv[3] || 360;
w.matchMedia = q => ({ matches: /coarse/.test(q), addEventListener() {} });
const code = html.match(/<script type="module">([\s\S]*?)<\/script>/)[1].replace(/^import .*$/m,'').replace('const game = createGame(THREE, { ui, sfx: AU.fx, coach: S.coach, assist: S.assist, I18, I18T, lang: LANG });', 'const game = createGame(THREE, { ui, sfx: AU.fx, coach: S.coach, assist: S.assist, I18, I18T, lang: LANG }); window.__t = { game, ui };');
if (!w.localStorage.getItem('glasstide.settings')) w.localStorage.setItem('glasstide.settings', JSON.stringify({ lang: process.env.GLANG || 'zh' }));
const fn = new Function('THREE','window','document','addEventListener','innerWidth','innerHeight','navigator','devicePixelRatio','performance','requestAnimationFrame','getComputedStyle','localStorage', code);
try { fn(THREE, w, w.document, w.addEventListener.bind(w), W, H, w.navigator, 3, { now: ()=>Date.now() }, w.requestAnimationFrame, w.getComputedStyle, w.localStorage); } catch(e){ errors.push('init:'+e.stack); }
let now=Date.now(); const tick=n=>{ for(let i=0;i<n;i++){ const f=rafs; rafs=[]; now+=16; f.forEach(cb=>{ try{cb(now)}catch(e){errors.push(e.stack)} }); } };
tick(10);
const $=id=>w.document.getElementById(id); const checks=[]; const ok=(c,m)=>checks.push((c?'PASS ':'FAIL ')+m);
const btns = [...w.document.querySelectorAll('#touch .btn')], game = w.__t.game;
ok(w.document.body.classList.contains('touch') && btns.length === 11, 'phone detected at load: touch layout with ' + btns.length + ' buttons');
ok(!w.document.body.classList.contains('playing'), 'buttons stay hidden on the title screen');
const k = Math.max(0.6, Math.min(1.15, Math.min(W, H) / 420, (W * 0.54 - 14) / 224)), num = s => parseFloat(String(s).replace(/calc\(|px.*/g, ''));
let inside = true, worst = '';
for (const b of btns.filter(b => b.dataset.act)) { const [size, right, bottom] = JSON.parse(b.dataset.geo); const top = H - (bottom * k + 12 + size * k), left = W - (right * k + 14 + size * k); if (top < 58 || left < W * 0.45) { inside = false; worst = b.textContent + ' top ' + top.toFixed(0) + ' left ' + left.toFixed(0); } }
ok(inside, 'all buttons fit on the right, below the menu button, at ' + W + '×' + H + ' (scale ' + k.toFixed(2) + ')' + (worst ? ': ' + worst : ''));
ok(Math.abs(num(btns[0].style.width) - 78 * k) < 0.5, 'attack button scaled to ' + btns[0].style.width);
ok(/手機觸控/.test(w.document.getElementById('ctlTpl').innerHTML), 'controls page has a touch section');
$('start').click(); tick(5); while (game.cine) { game.cineSkip(); tick(3); }
ok(w.document.body.classList.contains('playing'), 'buttons show once playing');
const portrait = H > W * 1.1;
ok($('rotate').style.display === (portrait ? 'flex' : 'none'), portrait ? 'portrait: asks to turn the phone' : 'landscape: no rotate card');
if (portrait) { $('rotateOk').click(); ok($('rotate').style.display === 'none', 'can keep playing in portrait'); }
const fire = (el, type) => { const e = new w.Event(type, { bubbles: true, cancelable: true }); e.changedTouches = []; el.dispatchEvent(e); };
const atk = btns.find(b => b.dataset.act === 'light'); game.debug.setP('idle'); fire(atk, 'touchstart'); fire(atk, 'touchend'); tick(4);
ok(/^atk|light|attack/.test(game.player.state) || game.player.atk != null, 'attack button swings (state ' + game.player.state + ')');
const sn = btns.find(b => b.dataset.act === 'spellNext'); ok(!!sn, 'spell-switch button present');
const menu = btns.find(b => !b.dataset.act); fire(menu, 'touchstart'); tick(2); ok($('pause').style.display === 'flex', 'menu button pauses');
console.log(checks.join('\n')); console.log('errors', errors.length ? errors.slice(0, 2).join('\n---\n') : 'none');
