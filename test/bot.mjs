import * as THREE from '/tmp/soulsdeps/node_modules/three/build/three.module.js';
import { createGame } from '../src/game.js';
const seedArg = +process.argv[2]||1;
const log=[]; const g = createGame(THREE, { headless: true, seed: seedArg, ui: { toast: t=>log.push('toast:'+t), death: v=>v&&log.push('death'), victory: ()=>log.push('victory') } });
const bossId = process.argv[3]||'vasku';
const dt=1/60, P=g.player, B=g[bossId];
const V=g.veils.find(v=>v.boss===B); const enter=()=>{ g.enemies.forEach(e=>{e.dead=true;e.hp=0;}); P.pos.set(V.pos.x-V.dir.x*1.2,0,V.pos.z-V.dir.z*1.2); P.state='idle'; g.update(dt,{events:['use']}); };
const counts={}; const sfx=new Proxy({},{get:(_,k)=>()=>{counts[k]=(counts[k]||0)+1}});
// teleport to veil
for(const k of Object.keys(g.story)) void k; g.cam.yaw=Math.PI;
const hitBy={}; let lowHp=1; let t=0, events, wins=0, deaths=0, phase2=false, atkSeen={}, crits=0, broken=0;
// later bosses: give the upgrades a player would have picked up on the way (whetstones, vital shard)
if(bossId!=='vasku'){ P.dmgMul=bossId==='ilei'?1.15:1.3; if(bossId!=='ilei'){P.maxHp=140;P.hp=140;} }
// optional 4th arg: a level preset, as a player who spends what they find would have by then
const LV={ lo:{vig:14,end:12,str:10,dex:14,lamp:10}, mid:{vig:20,end:14,str:10,dex:20,lamp:10}, hi:{vig:25,end:16,str:12,dex:25,lamp:10} }[process.argv[4]];
if(LV){ Object.assign(P.attrs,LV); if(P.bonusHp==null) P.bonusHp=0; if(bossId!=='vasku'&&bossId!=='ilei') P.bonusHp=20; g.recalc&&g.recalc(true); }
enter();
for(let f=0; f<60*600 && !B.defeated; f++){ if(g.cine) g.cineSkip();
  events=[];
  const d=Math.hypot(P.pos.x-B.pos.x,P.pos.z-B.pos.z);
  if(B.active && !P.lock) events.push('lock');
  // camera yaw toward boss when locked; move input relative to cam: my=1 means toward boss
  let my=0,mx=0;
  if(B.state==='attack'){ atkSeen[B.atkKey]=(atkSeen[B.atkKey]||0)+1;
    // next swing still to come (a human rolls each swing of a string, not just the first)
    const hs=(B.atk.hits||[]), h=hs.find(x=>x.t0>B.t-0.05)||hs[0]; const ev=(B.atk.events||[{t:1}]), evn=ev.find(e=>e.t>B.t-0.05)||ev[ev.length-1], tHit = h? h.t0 : evn.t;
    const tt=B.t; const close = d < 8;
    // a human-like reader: during a delayed swing, wait for the release glint, then roll
    const holding = B.holdT!=null && B.holdT>0.24, justReleased = B.heldDone && B.atk.hold && tt < tHit-0.04 && tt >= B.atk.hold.t;
    if(close && !holding && ((tt > tHit-0.35 && tt < tHit-0.15) || (B.holdT!=null && B.holdT<=0.24 - 0.2) || justReleased) && P.state!=='roll') events.push('roll'), mx = 1; // roll sideways
    else if (d<4) my=-1;
  } else if (B.state==='broken') { my = d>3?1:0; events.push('light'); }
  else { if(d>2.8) my=1; else events.push(Math.random()<0.3?'heavyDown':'light'); }
  if(P.heavyHeld) events.push('heavyUp');
  if(P.hp<55 && P.heals>0 && d>7) events.push('heal');
  if(P.state==='dead'){ }
  const prevState=B.state, hp0=P.hp, ak=B.state==='attack'?B.atkKey:B.state;
  g.update(dt,{my,mx,events}); if(P.hp<hp0){ const k=ak+(B.state==='attack'&&B.atkKey!==ak?'>'+B.atkKey:''); hitBy[k]=(hitBy[k]||0)+(hp0-P.hp); }
  if(B.phase===2) phase2=true; if(B.active) lowHp=Math.min(lowHp,B.hp/B.maxHp);
  if(prevState!=='broken'&&B.state==='broken') broken++;
  if(prevState!=='critted'&&B.state==='critted') crits++;
  if(P.state==='dead' && P.t<=dt){ deaths++; }
  if(P.state==='idle' && deaths>0 && !B.active && Math.hypot(P.pos.x-B.home.x,P.pos.z-B.home.z)>30 && !B.defeated){ enter(); }
  t+=dt;
}
console.log(JSON.stringify({boss:bossId,seed:seedArg, time:t.toFixed(0), deaths, win:B.defeated, phase2, broken, crits, bossHp:B.hp, atkSeen:Object.keys(atkSeen), hitBy, low:Math.round(lowHp*100)+'%', stats:g.W.stats}));
