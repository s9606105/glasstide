import fs from 'fs';
const game = fs.readFileSync(new URL('./src/game.js', import.meta.url), 'utf8').replace('export function createGame', 'function createGame');
const shell = fs.readFileSync(new URL('./src/shell.html', import.meta.url), 'utf8');
if (game.includes('</script')) throw new Error('script terminator in game code');
const out = shell.replace('/*GAME*/', () => game);
fs.mkdirSync(new URL('./dist/', import.meta.url), { recursive: true });
fs.writeFileSync(new URL('./dist/index.html', import.meta.url), out);
console.log('built', out.length, 'bytes');
