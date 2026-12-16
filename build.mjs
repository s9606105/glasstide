import fs from 'fs';
import { localize } from './i18n.mjs';
const rd = p => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
// v17: both the game module and the shell script get their Chinese literals wrapped for the language switch
const game = localize(rd('./src/game.js').replace('export function createGame', 'function createGame')).code;
const shell = rd('./src/shell.html');
const en = JSON.parse(rd('./src/en.json'));
if (game.includes('</script')) throw new Error('script terminator in game code');
const a = shell.indexOf('<script type="module">') + '<script type="module">'.length, b = shell.indexOf('</script>', a);
const script = localize(shell.slice(a, b)).code;
// JSON inside a <script>: escape "<" so dictionary text can never close the tag
const enJs = JSON.stringify(en).replace(/</g, '\\u003c');
if (!script.includes('/*EN*/null') || !script.includes('/*GAME*/')) throw new Error('shell placeholders missing');
const out = shell.slice(0, a) + script.replace('/*EN*/null', () => enJs).replace('/*GAME*/', () => game) + shell.slice(b);
fs.mkdirSync(new URL('./dist/', import.meta.url), { recursive: true });
fs.writeFileSync(new URL('./dist/index.html', import.meta.url), out);
console.log('built', out.length, 'bytes');
