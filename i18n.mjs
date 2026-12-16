// MODULE: i18n
// Purpose: build-time localization. Wraps every Chinese string literal as I18('…') and tags every Chinese
//          template as I18T`…`, so the runtime can swap text from a dictionary keyed by the original Chinese.
// Use case: build.mjs (shipping page) and tests (load game.js in English under Node).
// Why build-time: ~400 strings are spread through game code as plain literals; wrapping them by hand would
// rot the moment someone adds a line. The source stays readable Chinese; the key is the exact source text.

export const CJK = /[\u3400-\u9fff\uff01-\uff5e\u3001-\u303f\u2027\u300c-\u300f]/;

/**
 * Tokenize JS just enough to find string literals and template quasis (skips comments and regex literals).
 * @param {string} src
 * @return {Array<[kind:'s'|'t', start:number, end:number, text:string]>} 's' range includes quotes; 't' is the quasi text range
 * Time: O(n)  Space: O(k) literals
 */
export function scan(src) {
  const out = [], stack = [], n = src.length;
  let i = 0, depth = 0, prev = '';
  // Edge case: '/' is a regex after an operator or `return`, division after a value
  const regexOk = p => p === '' || '(,=:[!&|?{};+-*%<>~^'.includes(p) || p === 'return';
  while (i < n) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '/') { const j = src.indexOf('\n', i); i = j < 0 ? n : j; continue; }
    if (c === '/' && src[i + 1] === '*') { const j = src.indexOf('*/', i + 2); i = j < 0 ? n : j + 2; continue; }
    if (c === "'" || c === '"') {
      let j = i + 1;
      while (src[j] !== c) { if (src[j] === '\\') j++; j++; }
      out.push(['s', i, j + 1, src.slice(i + 1, j)]); i = j + 1; prev = 'x'; continue;
    }
    if (c === '`' || (c === '}' && stack.length && depth === stack[stack.length - 1])) {
      if (c === '}') stack.pop();
      let j = i + 1; const st = j;
      for (;;) {
        if (src[j] === '\\') { j += 2; continue; }
        if (src[j] === '`') { out.push(['t', st, j, src.slice(st, j)]); i = j + 1; break; }
        if (src[j] === '$' && src[j + 1] === '{') { out.push(['t', st, j, src.slice(st, j)]); stack.push(depth); i = j + 2; break; }
        j++;
      }
      prev = 'x'; continue;
    }
    if (c === '/' && regexOk(prev)) {
      let j = i + 1, cls = false;
      for (;;) {
        if (src[j] === '\\') { j += 2; continue; }
        if (src[j] === '[') cls = true; else if (src[j] === ']') cls = false;
        else if ((src[j] === '/' && !cls) || src[j] === '\n') break;
        j++;
      }
      i = j + 1; prev = 'x'; continue;
    }
    if (c === '{') depth++; else if (c === '}') depth--;
    if (!/\s/.test(c)) {
      if (/[\w$]/.test(c)) { const m = /^[\w$]+/.exec(src.slice(i, i + 64)); prev = m[0] === 'return' ? 'return' : 'x'; i += m[0].length; continue; }
      prev = c;
    }
    i++;
  }
  return out;
}

/**
 * Wrap Chinese literals for runtime lookup.
 * @param {string} src JS source
 * @return {{code:string, keys:string[]}} transformed source + every key it can ask the dictionary for
 * Time: O(n)  Space: O(n)
 */
export function localize(src) {
  const toks = scan(src), ins = [], keys = [];
  let cur = null;
  for (const [k, s, e, t] of toks) {
    if (k === 's') { if (CJK.test(t)) { ins.push([s, 'I18(']); ins.push([e, ')']); keys.push(t); } continue; }
    if (src[s - 1] === '`') cur = { start: s - 1, q: [] };
    cur.q.push(t);
    if (src[e] === '`') {
      // key = raw quasis joined by {0},{1}… (I18T reads strings.raw, so escapes match the source exactly)
      const key = cur.q.map((q, i) => q + (i < cur.q.length - 1 ? '{' + i + '}' : '')).join('');
      if (CJK.test(key)) { ins.push([cur.start, 'I18T']); keys.push(key); }
      cur = null;
    }
  }
  // insertions only, applied back to front: nested literals inside ${} never overlap an outer insertion
  ins.sort((a, b) => b[0] - a[0]);
  let code = src;
  for (const [at, txt] of ins) code = code.slice(0, at) + txt + code.slice(at);
  return { code, keys: [...new Set(keys)] };
}

/**
 * Runtime lookup pair for one dictionary (zh key → target text). Missing keys fall back to the source text.
 * @param {Record<string,string>|null} dict null = Chinese
 * @return {{I18:(s:string)=>string, I18T:(strings:TemplateStringsArray, ...v:any[])=>string}}
 * Time: O(1) per lookup  Space: O(1)
 */
export function makeI18(dict) {
  const I18 = s => (dict && dict[s] != null ? dict[s] : s);
  const I18T = (strs, ...v) => {
    const key = strs.raw.map((q, i) => q + (i < v.length ? '{' + i + '}' : '')).join('');
    if (dict && dict[key] != null) return dict[key].replace(/\{(\d+)\}/g, (_, n) => v[+n]);
    return strs.reduce((a, q, i) => a + q + (i < v.length ? v[i] : ''), '');
  };
  return { I18, I18T };
}
