import * as THREE from '/tmp/soulsdeps/node_modules/three/build/three.module.js';
import { createGame } from '../src/game.js';
const log=[]; const g = createGame(THREE, { headless: true, ui: { toast: t=>log.push('toast:'+t), death: v=>log.push('death:'+v), victory: ()=>log.push('victory'), boss: b=>log.push('boss:'+(b&&b.name)) } });
const dt=1/60; let frames=0;
function step(inp={}, n=1){ for(let i=0;i<n;i++){ g.update(dt, inp); frames++; const p=g.player.pos; if(!isFinite(p.x+p.z)) throw new Error('NaN player'); } }
// idle
step({},60);
console.log('start pos', g.player.pos.toArray().map(v=>v.toFixed(2)), 'state', g.player.state);
// walk forward (camera yaw PI => forward -z)
step({my:1},120); console.log('after walk', g.player.pos.toArray().map(v=>v.toFixed(2)));
// roll
step({my:1,events:['roll']}); step({my:1},40); console.log('after roll', g.player.pos.z.toFixed(2), 'st', g.player.st.toFixed(1));
// attack chain
for(let i=0;i<3;i++){ step({events:['light']}); step({},25);} console.log('state after chain', g.player.state, g.player.chain);
step({events:['heavyDown']}); step({},50); step({events:['heavyUp']}); step({},60); console.log('after heavy', g.player.state);
step({events:['heal']}); step({},80); console.log('heals', g.player.heals);
console.log(log.join('\n'));
