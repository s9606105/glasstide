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
const code = html.match(/<script type="module">([\s\S]*?)<\/script>/)[1].replace(/^import .*$/m,'').replace('const game = createGame(THREE, { ui, sfx: AU.fx, coach: S.coach, assist: S.assist, I18, I18T, lang: LANG });', 'const game = createGame(THREE, { ui, sfx: AU.fx, coach: S.coach, assist: S.assist, I18, I18T, lang: LANG }); window.__t = { game, ui };');
const g = {}; for (const k of ['document','addEventListener','innerWidth','innerHeight','navigator','devicePixelRatio','performance','setTimeout','requestAnimationFrame']) g[k]= typeof w[k]==='function' && k!=='requestAnimationFrame' && k!=='setTimeout' ? w[k].bind(w) : w[k];
const preset = process.argv[2]; if (preset) w.localStorage.setItem('glasstide.save.v1', fs.readFileSync(preset,'utf8'));
if (process.env.ENDS) w.localStorage.setItem('glasstide.endings', process.env.ENDS);
if (!w.localStorage.getItem('glasstide.settings')) w.localStorage.setItem('glasstide.settings', JSON.stringify({ lang: process.env.GLANG || 'zh' }));
const fn = new Function('THREE','window','document','addEventListener','innerWidth','innerHeight','navigator','devicePixelRatio','performance','requestAnimationFrame','getComputedStyle','localStorage', code);
try { fn(THREE, w, w.document, w.addEventListener.bind(w), 1280, 720, w.navigator, 1, { now: ()=>Date.now() }, w.requestAnimationFrame, w.getComputedStyle, w.localStorage); } catch(e){ errors.push('init:'+e.stack); }
let now=Date.now(); const tick=n=>{ for(let i=0;i<n;i++){ const f=rafs; rafs=[]; now+=16; f.forEach(cb=>{ try{cb(now)}catch(e){errors.push(e.stack)} }); } };
tick(20);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const $=id=>w.document.getElementById(id); const checks=[]; const ok=(c,m)=>checks.push((c?'PASS ':'FAIL ')+m);
{ // title: ending count, gallery, controls panel
  const n = process.env.ENDS ? JSON.parse(process.env.ENDS).length : 0;
  ok(new RegExp('已解鎖結局 ' + n + ' / 5').test($('endcount').textContent), 'title shows ending count: ' + $('endcount').textContent);
  $('galBtn').click(); const ends = [...w.document.querySelectorAll('#ends .end')];
  ok($('gallery').style.display === 'flex' && ends.length === 5 && ends.filter(e => e.classList.contains('lock')).length === 5 - n && /投降|放下/.test(ends.at(-1).textContent) || ends.length === 5 && n === 5 && /線索/.test(ends.at(-1).textContent), 'gallery: 5 endings, ' + (5 - n) + ' locked with clues');
  if (n) ok(/長夜守燈/.test(ends[0].textContent) && /哀傷/.test(ends[0].textContent), 'unlocked ending shows name + mood');
  w.dispatchEvent(new w.KeyboardEvent('keydown',{code:'Escape'})); ok($('gallery').style.display === 'none', 'Esc closes gallery on title');
  $('helpBtn').click(); ok($('help').style.display === 'flex' && /RB/.test($('help').textContent) && /WASD|>W<|W/.test($('help').textContent) && /彈反/.test($('help').textContent), 'title controls page (keyboard + pad)'); $('help').querySelector('.close').click();
}
if (preset) { tick(5); $('charBtn').click(); ok($('charP').style.display === 'flex' && /等級/.test($('charBody').textContent) && /燈芯長劍/.test($('charBody').textContent), 'title 角色 panel: ' + $('charBody').textContent.slice(0, 80)); $('charP').querySelector('.close').click();
  ok($('cont').style.display!=='none' && /打倒/.test($('saveinfo').textContent), 'continue offered: '+$('saveinfo').textContent); $('cont').click(); tick(30); ok($('cine').style.display!=='block', 'continue skips the opening'); }
else { $('start').click(); tick(50); await sleep(250); ok($('cine').style.display==='block' && w.document.body.classList.contains('incine'), 'opening shows, HUD hidden'); ok(/玻璃潮/.test($('cine').querySelector('.ct').textContent), 'opening title card');
  const t0=$('cine').querySelector('.txt').textContent; w.dispatchEvent(new w.KeyboardEvent('keydown',{code:'KeyE'})); w.dispatchEvent(new w.KeyboardEvent('keyup',{code:'KeyE'})); tick(5); await sleep(250); ok($('cine').querySelector('.txt').textContent!==t0, 'E advances the line');
  w.dispatchEvent(new w.KeyboardEvent('keydown',{code:'Escape'})); w.dispatchEvent(new w.KeyboardEvent('keyup',{code:'Escape'})); tick(5); ok($('cine').style.display==='none' && $('pause').style.display!=='flex', 'Esc skips (does not pause)'); }
const key=(type,code)=>w.dispatchEvent(new w.KeyboardEvent(type,{code}));
key('keydown','KeyW'); tick(200); key('keyup','KeyW');
key('keydown','KeyQ'); key('keyup','KeyQ'); tick(5);
for(let i=0;i<6;i++){ key('keydown','KeyJ'); key('keyup','KeyJ'); tick(25); }
key('keydown','Space'); key('keyup','Space'); tick(60);
key('keydown','KeyR'); key('keyup','KeyR'); tick(80);
key('keydown','Escape'); key('keyup','Escape'); tick(5);
ok($('surr').hidden, 'no surrender button outside the Hel fight');
ok($('pause').style.display === 'flex' && !$('pk').hidden && /鍵盤＋滑鼠/.test($('pk').textContent) && /手把/.test($('pk').textContent) && /格擋/.test($('pk').textContent), 'Esc in play opens pause with all controls');
w.document.querySelector('#pause .tabs button[data-tab=ps]').click(); ok(!$('ps').hidden && $('pk').hidden, 'settings tab');
const sl = $('sSens'); sl.value = '1.6'; sl.dispatchEvent(new w.Event('input')); const inv = $('sInv'); inv.checked = true; inv.dispatchEvent(new w.Event('change'));
const st = JSON.parse(w.localStorage.getItem('glasstide.settings') || '{}'); ok(st.sens === 1.6 && st.inv === true && $('oSens').textContent === '1.60×', 'settings saved: ' + JSON.stringify(st));
key('keydown','Escape'); key('keyup','Escape'); tick(5); ok($('pause').style.display === 'none', 'Esc again resumes');
key('keydown','KeyP'); key('keyup','KeyP'); tick(3); w.document.getElementById('resume').click(); tick(5); ok($('pause').style.display === 'none', 'resume button');
tick(60*22); const sv=w.localStorage.getItem('glasstide.save.v1'); ok(!!sv && JSON.parse(sv).v===1, 'autosaved to localStorage'); if (sv) fs.writeFileSync('/tmp/gt_save.json', sv);
{ const { ui, game } = w.__t;
  ui.bark({ who: '守燈人 珂菈', text: '燈芯人休息的時候會打呼。', d: 3 }); ok($('bark').style.opacity === '1' && /打呼/.test($('bark').textContent), 'bark subtitle shows during play');
  ui.choice({ title: 't', options: [{ id: 'keep', text: 'a' }, { id: 'mirror', locked: true, text: '？？？（鐘心上有兩個空著的凹槽）' }] }); const lb = w.document.querySelector('#choice .opts button.locked'); ok(lb && lb.disabled, 'locked ending option is visible but disabled'); $('choice').style.display = 'none';
  ui.ending({ id: 'song', mood: 'joy', title: '結局四 ‧ 走音的鐘', stats: { deaths: 1, bossTries: 2, hitsLanded: 3 }, seen: ['song'], optional: {} });
  ok($('win').style.display === 'flex' && /1 \/ 5|2 \/ 5/.test($('endseen').textContent) && /線索/.test($('endseen').textContent) && JSON.parse(w.localStorage.getItem('glasstide.endings')).includes('song'), 'ending screen: count, next clue, unlock saved: ' + $('endseen').textContent);
  $('win').style.display = 'none';
  // v7: FP bar + kit line, art key, attributes and gear tabs
  { tick(2); ok(!!$('fp') && /長劍/.test($('kit').textContent), 'HUD has FP bar and weapon line: ' + $('kit').textContent); }
  const P = game.player; game.debug.setP('idle'); P.fp = P.maxFp; const fp0 = P.fp; key('keydown','KeyC'); key('keyup','KeyC'); tick(40); ok(P.fp < fp0, 'C uses the weapon art (FP ' + fp0 + ' → ' + P.fp + ')'); tick(60);
  P.pos.set(-3, 0, -40); tick(2); key('keydown','Escape'); key('keyup','Escape'); tick(2);
  w.document.querySelector('#pause .tabs button[data-tab=pa]').click();
  const plus = [...w.document.querySelectorAll('#pa .attrs button')];
  ok(!$('pa').hidden && plus.length === 5 && plus.every(b => b.disabled) && /潮燈旁才能加點/.test($('pa').textContent), 'attributes tab: 5 rows, locked away from a lantern');
  key('keydown','Escape'); key('keyup','Escape'); tick(2);
  const L = game.lanterns.find(l => l.lit) || game.lanterns[0]; L.lit = true; P.pos.set(L.pos.x + 1.2, 0, L.pos.z + 1.2); P.shards = 5000; tick(2);
  key('keydown','Escape'); key('keyup','Escape'); tick(2); w.document.querySelector('#pause .tabs button[data-tab=pa]').click();
  const lv0 = game.gear().level, b1 = w.document.querySelectorAll('#pa .attrs button')[0]; ok(!b1.disabled, 'at a lit lantern the + buttons are live'); b1.click();
  ok(game.gear().level === lv0 + 1 && P.attrs.vig === 11 && P.shards === 5000 - 300 && /等級 2|等級<\/span>|2/.test($('pa').querySelector('.gearhead').textContent), 'clicking + levels 燈芯 and spends 300 潮晶 (hp ' + P.maxHp + ')');
  P.owned.push('hook'); w.document.querySelector('#pause .tabs button[data-tab=pe]').click();
  const cards = [...w.document.querySelectorAll('#pe .wcard')]; ok(cards.length === 6 && /潮鉤/.test($('pe').textContent) && /？？？/.test($('pe').textContent), 'gear tab lists 4 weapons + 2 spells, unfound ones hidden');
  const eq = [...w.document.querySelectorAll('#pe .wcard button')].find(b => b.textContent === '裝備'); eq.click(); ok(P.wpn === 'hook' && /潮鉤/.test(w.document.querySelector('#pe .wcard.on').textContent), 'equip button switches to 潮鉤');
  key('keydown','Escape'); key('keyup','Escape'); tick(5); ok(/潮鉤/.test($('kit').textContent), 'HUD shows the new weapon');
  const sv7 = JSON.parse(JSON.stringify(game.save())); ok(sv7.pl && sv7.pl.attrs.vig === 11 && sv7.pl.wpn === 'hook', 'save keeps attrs and weapon'); fs.writeFileSync('/tmp/gt_save7.json', JSON.stringify(sv7));
  // v8 強化殘影: records kept like endings; trial list in the altar menu and lantern travel
  ui.trial({ id: 'odrin', name: '葬潮騎士 ‧ 歐德林', time: 95.4, level: 88, first: true });
  ui.trial({ id: 'odrin', name: '葬潮騎士 ‧ 歐德林', time: 80.2, level: 91, first: false });
  const tr = JSON.parse(w.localStorage.getItem('glasstide.trials') || '{}'); ok(tr.odrin && tr.odrin.n === 2 && Math.round(tr.odrin.best) === 80 && tr.odrin.lv === 88, 'trial record saved: best time and lowest level');
  ok($('trialBtn').style.display !== 'none' && /1:20/.test($('trials').textContent) && /88/.test($('trials').textContent) && $('trials').children.length === 4, 'title 高等挑戰 panel lists 4 bosses: ' + $('trials').textContent.slice(0, 60));
  ui.travel([{ id: 'l1', name: '凍潮海岸' }, { id: 'trial:odrin', name: '強化殘影 ‧ 葬潮騎士 ‧ 歐德林', trial: true }]); ok(/挑戰 強化殘影/.test($('travel').textContent), 'lantern menu offers the echo'); $('travel').style.display = 'none';
  // surrender button only during the Hel fight; pressing it resumes and kneels
  game.debug.bossDie(game.vasku); tick(200); while (game.cine) { game.cineSkip(); tick(3); }
  game.player.pos.set(8, 0, -246); game.story.seen.intro_hel = true; game.debug.startBoss(game.hel); tick(30); while (game.cine) { game.cineSkip(); tick(3); }
  key('keydown','Escape'); key('keyup','Escape'); tick(2);
  ok($('pause').style.display === 'flex' && !$('surr').hidden && /投降/.test($('surr').textContent), 'surrender button shows in pause during the Hel fight');
  game.W.surrRoll = 0.9; $('surr').click(); tick(3);
  ok($('pause').style.display === 'none' && !!game.cine && game.story.surrenders === 1, 'surrender resumes and plays the scene');
  while (game.cine) { game.cineSkip(); tick(3); } tick(10);
}
key('keydown','Escape'); key('keyup','Escape'); tick(2); w.localStorage.removeItem('glasstide.save.v1'); try { $('toTitle').click(); } catch(e) {} ok(!!w.localStorage.getItem('glasstide.save.v1'), 'return to title saves first');
{ const { ui } = w.__t; ui.tip('parry'); const c = $('coach');
  ok(c.style.opacity == 1 && /彈反/.test(c.textContent) && c.querySelector('kbd').textContent === 'F', 'lesson card worded for keyboard: ' + c.textContent.slice(0, 30));
  ok($('sCoach') && $('sCoach').checked && $('sQ') && $('sQ').value === 'auto' && $('sAssist') && !$('sAssist').checked, 'settings: 新手提示 on, 輔助模式 off, 畫質 自動 by default'); }
console.log(checks.join('\n'));
console.log('errors', errors.length? errors.slice(0,3).join('\n---\n') : 'none');
console.log('hp text', w.document.getElementById('oil').textContent, '|', w.document.getElementById('shards').textContent, '| toast:', w.document.getElementById('toast').textContent);
