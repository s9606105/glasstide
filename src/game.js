// MODULE: glasstide-core
// Purpose: simulation + procedural low-poly scene for the original action game 《玻璃潮 GLASSTIDE》.
// Use case: imported by the page shell (renders + feeds input) and by the Node test harness (headless).
// No DOM access here: the shell owns rendering, HUD and audio; this file owns state.

export function createGame(THREE, env = {}) {
  // v17 i18n: the build wraps Chinese literals as I18('…') / I18T`…`; plain Node runs keep the source text
  const I18 = env.I18 || (s => s), I18T = env.I18T || ((q, ...v) => q.reduce((a, x, i) => a + x + (i < v.length ? v[i] : ''), ''));
  const TXS = env.lang === 'en' ? 0.32 : 1; // English reads ~3x more characters per second than Chinese: scale text-length timers
  const V3 = THREE.Vector3, TAU = Math.PI * 2;
  const ui = env.ui || {};
  const call = (k, ...a) => { if (ui[k]) ui[k](...a); };
  const sfx = new Proxy({}, { get: (_, k) => (...a) => { if (env.sfx && env.sfx[k]) env.sfx[k](...a); } });
  let seed = env.seed ?? 20261216;
  const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const wrap = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
  const ss = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
  const fwd = (yaw, out = new V3()) => out.set(Math.sin(yaw), 0, Math.cos(yaw));
  const yawTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
  const dist2D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

  // ------------------------------------------------------------ pose helpers
  function mix(a, b, u) {
    const o = {};
    for (const k in a) o[k] = lerp(a[k], k in b ? b[k] : 0, u);
    for (const k in b) if (!(k in a)) o[k] = lerp(0, b[k], u);
    return o;
  }
  /** Keyframe sampler. @param {number} t @param {Array<[number,object]>} F @return {object} pose. Time: O(F) */
  function kf(t, F) {
    if (t <= F[0][0]) return F[0][1];
    for (let i = 1; i < F.length; i++) if (t <= F[i][0]) { const a = F[i - 1], b = F[i]; return mix(a[1], b[1], ss((t - a[0]) / (b[0] - a[0]))); }
    return F[F.length - 1][1];
  }
  const add = (a, b) => { const o = { ...a }; for (const k in b) o[k] = (o[k] || 0) + b[k]; return o; };

  // ------------------------------------------------------------ scene, materials
  const scene = new THREE.Scene();
  const FOG = new THREE.Color(0x2a3035);
  scene.fog = new THREE.Fog(FOG, 16, 105);
  scene.background = FOG.clone();
  const mats = {};
  const M = (hex, o = {}) => {
    const key = hex + JSON.stringify(o);
    if (!mats[key]) mats[key] = new THREE.MeshStandardMaterial({ color: hex, flatShading: !o.smooth, roughness: o.rough ?? 0.85, metalness: o.metal ?? 0, emissive: o.em ?? 0, emissiveIntensity: o.ei ?? 1, transparent: !!o.op, opacity: o.op ?? 1, side: o.side ?? THREE.FrontSide });
    return o.clone ? mats[key].clone() : mats[key];
  };
  const G = {
    box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(1, 1, 1, 8), cyl6: new THREE.CylinderGeometry(1, 1, 1, 6),
    cone: new THREE.ConeGeometry(1, 1, 7), cone4: new THREE.ConeGeometry(1, 1, 4), sph: new THREE.SphereGeometry(1, 10, 7),
    ico: new THREE.IcosahedronGeometry(1, 0), oct: new THREE.OctahedronGeometry(1, 0), dode: new THREE.DodecahedronGeometry(1, 0),
  };
  function J(parent, x = 0, y = 0, z = 0) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }
  function P(parent, geo, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(rx, ry, rz);
    m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  }

  // Sky: gradient dome + hanging cracked bell moon (world landmark of 《玻璃潮》)
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(0x06080b) }, mid: { value: new THREE.Color(0x2a3035) }, low: { value: new THREE.Color(0x6a4a34) } },
    vertexShader: 'varying vec3 vp; void main(){ vp = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top,mid,low; varying vec3 vp; void main(){ float h=vp.y; vec3 c = h>0.08? mix(mid,top,smoothstep(0.08,0.7,h)) : mix(low,mid,smoothstep(-0.1,0.08,h)); gl_FragColor=vec4(c,1.0);}',
  }));
  sky.userData.noRaster = true;
  scene.add(sky);
  const hemi = new THREE.HemisphereLight(0x9aa8b2, 0x1c181a, 0.9); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffc28e, 1.45); sun.position.set(-34, 30, 24); sun.castShadow = true;
  // cold back rim light: separates silhouettes from the fog (the main readability tool in a dark palette)
  const rim = new THREE.DirectionalLight(0x86aecb, 0.75); rim.position.set(26, 16, -34); scene.add(rim); scene.add(rim.target);
  sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 140 }); sun.shadow.bias = -0.0008;
  scene.add(sun); scene.add(sun.target);

  // ------------------------------------------------------------ level SDF (walkable = negative)
  // Layout (top view, -z is "forward"): shore → 2 branches → ridge → mist gate → ring arena; a one-way gate
  // shortcut loops from the ridge back to the shore lantern.
  // Area 1 凍潮海岸 (shore → 鳴殼 arena) · Area 2 沉鐘迴廊 (behind the arena; west branch → 鏡庭)
  // Area 3 潮心階 (up to the Tide-Heart bell; east branch → 潮葬墓)
  const SEGS = [[0, 7, 0, -30, 6], [0, -18, 12, -21, 3], [0, -30, -16, -48, 5], [-16, -48, -16, -66, 5],
    [-16, -100, -16, -150, 4.2], [-16, -132, -3, -132, 2.4], [-27, -160, -44, -160, 3],
    [-16, -168, -2, -190, 4], [-2, -190, 8, -200, 4.5], [8, -200, 8, -232, 5], [12, -215, 31, -215, 3]];
  const CIRC = [[12, -21, 7.5], [-16, -86, 18], [0, 4, 7], [-1, -132, 5], [-16, -160, 11], [-58, -160, 13], [44, -215, 12], [8, -252, 17]];
  /** Which area a point belongs to (for titles, atmosphere and spawns). @return {number} 0|1|2 */
  const areaOf = (x, z) => (z > -103 ? 0 : z > -172 ? 1 : 2);
  const SHORT = [[-16, -44, -16, -6, 2.6], [-16, -6, -3, -1, 2.6]];
  // v11: three small rooms hidden behind illusory walls (one per area), and a second one-way shortcut
  // from the lower stair back up to the oil-bottle room beside the cloister.
  const HIDDEN = [[5, -8, 16, -9, 1.8], [-20, -124, -32, -126, 1.8], [3, -222, -9, -224, 1.8]];
  const HROOM = [[19, -9, 3.5], [-35, -127, 3.5], [-12, -225, 3.5]];
  const SHORT2 = [[-1, -136, 3, -150, 2.4], [3, -150, 3, -189, 2.4]];
  function sdSeg(px, pz, ax, az, bx, bz, r) {
    const dx = bx - ax, dz = bz - az, t = clamp(((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz), 0, 1);
    return Math.hypot(px - ax - dx * t, pz - az - dz * t) - r;
  }
  /** Signed distance to walkable region. @param {number} x @param {number} z @return {number} (<0 inside). Time: O(segments) */
  function walkSD(x, z) {
    let d = 1e9;
    for (const s of SEGS) d = Math.min(d, sdSeg(x, z, ...s));
    for (const s of SHORT) d = Math.min(d, sdSeg(x, z, ...s));
    for (const s of SHORT2) d = Math.min(d, sdSeg(x, z, ...s));
    for (const s of HIDDEN) d = Math.min(d, sdSeg(x, z, ...s));
    for (const c of HROOM) d = Math.min(d, Math.hypot(x - c[0], z - c[1]) - c[2]);
    for (const c of CIRC) d = Math.min(d, Math.hypot(x - c[0], z - c[1]) - c[2]);
    return d;
  }
  const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
  function vnoise(x, z) {
    const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi, u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
    return lerp(lerp(hash(xi, zi), hash(xi + 1, zi), u), lerp(hash(xi, zi + 1), hash(xi + 1, zi + 1), u), v);
  }
  function groundH(x, z) {
    const d = walkSD(x, z);
    if (d < 0) return -0.03 + vnoise(x * 0.7, z * 0.7) * 0.05;
    const n = vnoise(x * 0.18, z * 0.18) * 0.6 + vnoise(x * 0.5, z * 0.5) * 0.4;
    return (1 - Math.exp(-d / 2.2)) * (5.5 + n * 5) + d * 0.08 * n;
  }
  // Terrain mesh with vertex colors: path = dark wet sand, cliffs = salt-glass white/teal
  {
    const g = new THREE.PlaneGeometry(210, 360, 130, 225); g.rotateX(-Math.PI / 2); g.translate(-8, 0, -105);
    const pos = g.attributes.position, col = [];
    const cPath = new THREE.Color(0x3a3631), cPath2 = new THREE.Color(0x4b463e), cSalt = new THREE.Color(0x6c716f), cTeal = new THREE.Color(0x35504c), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), h = groundH(x, z), d = walkSD(x, z);
      pos.setY(i, h);
      if (d < 0.3) c.copy(cPath).lerp(cPath2, vnoise(x * 0.3, z * 0.3));
      else c.copy(cSalt).lerp(cTeal, clamp(vnoise(x * 0.12 + 9, z * 0.12) * 1.3 - 0.25, 0, 1)).lerp(cPath, clamp(1 - d / 1.5, 0, 1));
      col.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    const t = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 }));
    t.receiveShadow = true; t.userData.terrain = true; scene.add(t);
  }
  // Decoration
  const decor = new THREE.Group(); scene.add(decor);
  const _tcd = {}; const TCd = (rt, rb) => _tcd[rt + '_' + rb] ||= new THREE.CylinderGeometry(rt, rb, 1, 6);
  /**
   * Merge static decor into one mesh per material per 40 m cell: ~1000 draw calls → ~150, and each cell can be frustum- and
   * distance-culled (one world-sized mesh never can, so the shadow pass used to redraw the whole coast every frame).
   * @param {THREE.Group} group decor root @return {void} Time: O(vertices) once at load.
   */
  const chunks = []; const CELL = 40;
  function mergeStatic(group) {
    group.updateMatrixWorld(true);
    const by = new Map(), _p = new V3();
    for (const top of group.children) { // cell by the prop's own origin so a tree or tower never splits across cells
      top.getWorldPosition(_p); const cx = Math.floor(_p.x / CELL), cz = Math.floor(_p.z / CELL);
      top.traverse(o => { if (o.isMesh) { const k = cx + ',' + cz + '|' + o.material.uuid + (o.castShadow ? 's' : ''); if (!by.has(k)) by.set(k, { mat: o.material, cast: o.castShadow, list: [] }); by.get(k).list.push(o); } });
    }
    for (const b of by.values()) {
      const merged = mergeGeos(b.list.map(o => { const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); return g.applyMatrix4(o.matrixWorld); }));
      merged.computeBoundingSphere();
      const m = new THREE.Mesh(merged, b.mat); m.castShadow = b.cast; m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m);
      chunks.push({ m, c: merged.boundingSphere.center.clone(), r: merged.boundingSphere.radius });
    }
    scene.remove(group);
  }
  // quality tiers (0 low, 1 mid, 2 high): the shell picks one from the device and frame time; headless stays on high
  const Q = { lvl: 2, fogMul: 1, part: 1, enemyFar: 70 };
  /** @param {number} l 0..2 @return {number} the level applied */
  function setQuality(l) {
    l = clamp(l | 0, 0, 2); Q.lvl = l; Q.fogMul = [0.62, 0.82, 1][l]; Q.part = [0.45, 0.75, 1][l]; Q.enemyFar = [42, 56, 70][l];
    sun.castShadow = l > 0; return l;
  }
  let chunkT = 0;
  function cullChunks(dt) { // fog hides everything past fog.far anyway, so skip drawing it (and casting its shadow)
    if ((chunkT -= dt) > 0) return; chunkT = 0.2;
    const cp = cam.obj.position, far = scene.fog.far + 6;
    for (const k of chunks) k.m.visible = Math.hypot(k.c.x - cp.x, k.c.z - cp.z) - k.r < far;
  }
  const glassMat = M(0x4f8f8a, { rough: 0.2, metal: 0.1, em: 0x0e2a28, op: 0.82 });
  const saltMat = M(0x8f9592), rustMat = M(0x6a3a24, { rough: 0.75, metal: 0.35 }), bronze = M(0x3c5f52, { rough: 0.5, metal: 0.55 }), stone = M(0x55565b), darkStone = M(0x2e2d31);
  const deadWood = M(0x2b2520), rag = M(0x3b2622);
  function crystal(x, z, s, tilt = 0.3) {
    const y = groundH(x, z);
    const g = J(decor, x, y, z); g.rotation.set((rnd() - 0.5) * tilt, rnd() * TAU, (rnd() - 0.5) * tilt);
    const n = 2 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) P(g, G.cone4, glassMat, (rnd() - 0.5) * s * 0.8, s * (0.6 + rnd() * 0.5), (rnd() - 0.5) * s * 0.8, s * 0.25, s * (1.2 + rnd()), s * 0.25, (rnd() - 0.5) * 0.7, 0, (rnd() - 0.5) * 0.7);
  }
  function bellTower(x, z, h, lean) {
    const y = groundH(x, z) - 1.5, g = J(decor, x, y, z); g.rotation.set(lean, rnd() * TAU, lean * 0.5);
    P(g, G.cyl6, stone, 0, h / 2, 0, 1.6, h, 1.6);
    P(g, G.cyl6, darkStone, 0, h + 0.4, 0, 1.9, 0.6, 1.9);
    for (let i = 0; i < 4; i++) P(g, G.box, stone, Math.cos(i * TAU / 4) * 1.5, h + 1.8, Math.sin(i * TAU / 4) * 1.5, 0.35, 2.4, 0.35);
    P(g, G.cone, darkStone, 0, h + 4.2, 0, 2.2, 2.6, 2.2);
    const b = J(g, 0, h + 2.6, 0); bell(b, 0.9, bronze);
  }
  function bell(parent, s, mat) {
    const pts = [[0, 1.2], [0.35, 1.15], [0.5, 0.9], [0.55, 0.4], [0.75, 0.1], [0.9, -0.1], [0.85, -0.15], [0.6, 0.0]].map(p => new THREE.Vector2(p[0] * s, (p[1] - 0.5) * s));
    const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 10), mat); m.castShadow = true; parent.add(m); return m;
  }
  function arch(x, z, rot) {
    const g = J(decor, x, groundH(x, z) - 0.2, z); g.rotation.y = rot;
    P(g, G.box, stone, -2.2, 2.2, 0, 0.9, 4.4, 0.9); P(g, G.box, stone, 2.2, 1.4, 0, 0.9, 2.8, 0.9, 0, 0, 0.12);
    P(g, G.box, stone, -0.6, 4.6, 0, 3.6, 0.7, 0.9, 0, 0, -0.18);
  }
  function wave(x, z, s, rot) { // frozen glass wave sculpture
    const g = J(decor, x, groundH(x, z) - 0.5, z); g.rotation.y = rot;
    P(g, G.sph, glassMat, 0, s * 0.6, 0, s * 1.6, s * 0.9, s * 0.6, 0.3);
    P(g, G.cone, glassMat, 0, s * 1.4, s * 0.5, s * 0.5, s * 1.4, s * 0.4, 1.9);
  }
  for (let i = 0; i < 520; i++) {
    const x = -95 + rnd() * 175, z = -280 + rnd() * 300, d = walkSD(x, z);
    if (d > 1.2 && d < 7) crystal(x, z, 0.8 + rnd() * 1.6);
    else if (d >= 7 && d < 40 && rnd() < 0.35) crystal(x, z, 2 + rnd() * 3);
  }
  for (const [x, z, h, l] of [[-30, -20, 18, 0.12], [25, -55, 24, -0.2], [-45, -100, 30, 0.08], [22, 10, 14, 0.3], [10, -110, 26, -0.1], [-55, -40, 20, 0.25], [-40, -130, 22, -0.15], [14, -160, 28, 0.2], [-35, -205, 24, 0.1], [35, -245, 30, -0.12], [-25, -262, 20, 0.3]]) bellTower(x, z, h, l);
  for (const [x, z, r] of [[0, -24, 0], [-8, -40, -0.8], [-16, -58, 0], [-16, -112, 0], [-16, -124, 0], [-16, -141, 0], [-34, -160, Math.PI / 2], [3, -207, 0], [8, -222, 0]]) arch(x, z, r);
  for (const [x, z, s, r] of [[9, 4, 2.4, 0.6], [-9, -12, 2, -0.4], [19, -16, 2.6, 1.2], [-25, -60, 3, 0.4], [6, -40, 2.2, 2]]) wave(x, z, s, r);
  decor.traverse(m => { if (m.isMesh && m.material === glassMat) m.castShadow = false; }); // cheaper shadow pass: only solid props cast
  // arena: ring of broken bell pillars (also registered as camera blockers)
  const camBlockers = [];
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * TAU, x = -16 + Math.cos(a) * 19.5, z = -86 + Math.sin(a) * 19.5;
    if (Math.abs(wrap(a - Math.PI / 2 * 3)) < 0.35) continue; // keep entrance clear
    const h = 3 + rnd() * 6, g = J(decor, x, -0.2, z); camBlockers.push([x, z, 0.75, h]);
    P(g, G.cyl6, stone, 0, h / 2, 0, 1.1, h, 1.1, (rnd() - 0.5) * 0.15, 0, (rnd() - 0.5) * 0.15);
    if (rnd() < 0.5) crystal(x + 1.2, z, 1.2);
  }
  // dark-fantasy dressing: dead trees, grave-swords of fallen pilgrims, tattered banners (all merged below)
  function deadTree(x, z, h) {
    const g = J(decor, x, groundH(x, z) - 0.2, z); g.rotation.set((rnd() - 0.5) * 0.25, rnd() * TAU, (rnd() - 0.5) * 0.25);
    P(g, TCd(0.1, 0.3), deadWood, 0, h / 2, 0, 1, h, 1);
    for (let i = 0; i < 4; i++) { const y = h * (0.45 + rnd() * 0.5), a = rnd() * TAU, l = 0.8 + rnd() * 1.6; P(g, TCd(0.02, 0.09), deadWood, Math.cos(a) * l * 0.4, y + l * 0.35, Math.sin(a) * l * 0.4, 1, l, 1, Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9); }
  }
  function graveSword(x, z) {
    const g = J(decor, x, groundH(x, z), z); g.rotation.set((rnd() - 0.5) * 0.5, rnd() * TAU, (rnd() - 0.5) * 0.5);
    P(g, G.box, rustMat, 0, 0.45, 0, 0.07, 0.9, 0.02); P(g, G.box, darkStone, 0, 0.92, 0, 0.32, 0.05, 0.05); P(g, G.box, deadWood, 0, 1.05, 0, 0.04, 0.22, 0.04);
  }
  function banner(x, z) {
    const g = J(decor, x, groundH(x, z), z); g.rotation.y = rnd() * TAU;
    P(g, TCd(0.04, 0.05), deadWood, 0, 1.8, 0, 1, 3.6, 1); P(g, G.box, deadWood, 0, 3.4, 0, 0.9, 0.05, 0.05);
    P(g, G.box, rag, 0, 2.6, 0.03, 0.8, 1.5, 0.02, 0.05, 0, 0.04); for (let i = 0; i < 4; i++) P(g, G.box, rag, -0.3 + i * 0.2, 1.75 - (i % 2) * 0.12, 0.03, 0.14, 0.3, 0.02);
  }
  for (let i = 0; i < 240 && decor.children.length < 2600; i++) {
    const x = -80 + rnd() * 150, z = -275 + rnd() * 295, d = walkSD(x, z);
    if (d > 2.5 && d < 16 && rnd() < 0.5) deadTree(x, z, 3 + rnd() * 4);
  }
  for (let i = 0; i < 420; i++) { const x = -75 + rnd() * 135, z = -270 + rnd() * 285, d = walkSD(x, z); if (d > 0.3 && d < 2.2) graveSword(x, z); }
  // 潮葬墓: a field of grave-swords for the drowned knight's dead
  for (let i = 0; i < 70; i++) { const a = rnd() * TAU, r = 6 + rnd() * 5.5; graveSword(44 + Math.cos(a) * r, -215 + Math.sin(a) * r); }
  // 沉鐘迴廊: fallen bells half-sunk along the cloister
  for (const [x, z, s, r] of [[-20.5, -118, 1.5, 0.9], [-11, -137, 1.3, -1.2], [-24, -152, 1.8, 0.4], [-8, -166, 1.6, 2.2], [-62, -170, 2.2, 0.7], [0, -128, 1.4, 1.9]]) { const g = J(decor, x, -0.35 * s, z); g.rotation.set(r * 0.7, r, 1.1); bell(g, s, bronze); }
  for (const [x, z] of [[4.5, -6], [-5, -19], [6, -31], [-10.5, -47], [-21, -64], [-11, -64], [3, -9 + 18], [-19.5, -128], [-12.5, -146], [-25, -166], [-50, -150], [4.5, -213], [12, -228], [3, -230], [36, -207]]) banner(x, z);
  mergeStatic(decor);
  // the sky bell (landmark)
  // 潮心鐘 hangs over the last area; fog-free so it reads as a silhouette in the sky from the whole coast
  const skyBell = J(scene, 8, 62, -300); skyBell.rotation.set(0.22, 0, 0.3);
  { const m = bell(skyBell, 30, new THREE.MeshStandardMaterial({ color: 0x3d4d4b, emissive: 0x1a2423, roughness: 0.6, flatShading: true, fog: false })); m.castShadow = false; skyBell.userData.noRaster = true; }
  // v11 landmarks: fog-free silhouettes so each area has something to steer by
  const landmarks = [];
  {
    const sil = new THREE.MeshStandardMaterial({ color: 0x2b3335, emissive: 0x111818, roughness: 0.8, flatShading: true, fog: false });
    // 舊燈塔: a dead lighthouse on the east cliffs of the shore, one window still faintly lit
    const lh = J(scene, 52, 0, -78); lh.userData.noRaster = true;
    P(lh, new THREE.CylinderGeometry(2.2, 3.4, 30, 8), sil, 0, 15, 0); P(lh, G.cyl, sil, 0, 30.4, 0, 3.4, 0.8, 3.4);
    P(lh, new THREE.CylinderGeometry(1.6, 2, 4, 8, 1, true), sil, 0, 32.8, 0, 1, 1, 1, 0.18, 0, 0.1);
    P(lh, G.cone, sil, 0.6, 36, 0.3, 2.2, 3, 2.2, 0.45, 0, 0.3);
    const win = new THREE.MeshBasicMaterial({ color: 0xffa24a, fog: false, transparent: true, opacity: 0.8 });
    P(lh, G.box, win, 0, 33, 1.75, 0.9, 1.4, 0.1); P(lh, G.box, win, -1.1, 21, 2.5, 0.4, 0.9, 0.1);
    lh.traverse(m => { m.castShadow = false; m.receiveShadow = false; });
    landmarks.push({ id: 'lighthouse', name: '舊燈塔', group: lh, win });
    // 沉鐘: a bell the size of a house, half sunk in the cliffs west of the cloister
    const sb = J(scene, -84, -7, -128); sb.rotation.set(0.55, 0.4, -0.35); sb.userData.noRaster = true;
    const m = bell(sb, 24, sil); m.castShadow = false;
    landmarks.push({ id: 'sunkbell', name: '沉鐘', group: sb });
  }

  // ------------------------------------------------------------ interactables
  const lanterns = [
    { id: 'shore', name: '岸邊潮燈', pos: new V3(2.4, 0, 1.6), lit: true, area: 0 },
    { id: 'cloister', name: '迴廊潮燈', pos: new V3(-12.6, 0, -116), lit: false, area: 1 },
    { id: 'stair', name: '潮心階潮燈', pos: new V3(11.8, 0, -204), lit: false, area: 2 },
  ];
  const emberMat = M(0xffb347, { em: 0xff8a1f, ei: 2.2, clone: true }), coldMat = M(0x3a3f44, { em: 0x0a0c0e, ei: 1, clone: true });
  for (const L of lanterns) {
    const g = J(scene, L.pos.x, 0, L.pos.z);
    P(g, G.cyl6, darkStone, 0, 0.35, 0, 0.6, 0.7, 0.6); P(g, G.box, rustMat, 0, 1.6, 0, 0.1, 2.2, 0.1);
    P(g, G.box, rustMat, 0.3, 2.65, 0, 0.6, 0.08, 0.08);
    const cage = J(g, 0.55, 2.2, 0); L.flame = P(cage, G.oct, emberMat, 0, 0, 0, 0.22, 0.32, 0.22);
    const light = new THREE.PointLight(0xffa24a, 18, 14, 1.6); light.position.set(0.55, 2.2, 0); g.add(light);
    L.light = light; L.mesh = g;
  }
  function setLit(L, on) { L.lit = on; L.flame.material = on ? emberMat : coldMat; L.light.visible = on; }
  lanterns.forEach(L => setLit(L, L.lit));
  const gate = { pos: new V3(-16, 0, -41), hx: 3, hz: 0.45, open: false, k: 0 };
  {
    const g = J(scene, gate.pos.x, 0, gate.pos.z);
    P(g, G.box, darkStone, -3, 2.2, 0, 0.8, 4.4, 1); P(g, G.box, darkStone, 3, 2.2, 0, 0.8, 4.4, 1);
    const door = J(g, 0, 0, 0);
    for (let i = -2; i <= 2; i++) P(door, G.box, rustMat, i * 1.05, 1.8, 0, 0.18, 3.6, 0.18);
    P(door, G.box, rustMat, 0, 3.4, 0, 5.2, 0.2, 0.2); P(door, G.box, rustMat, 0, 0.8, 0, 5.2, 0.2, 0.2);
    gate.door = door;
  }
  // shell-rubble wall behind the 鳴殼 arena: falls when the boss dies and opens the way to area 2
  const rubble = { pos: new V3(-16, 0, -104.6), hx: 4.6, hz: 0.7, active: true };
  {
    const g = J(scene, rubble.pos.x, 0, rubble.pos.z); rubble.mesh = g;
    for (let i = 0; i < 9; i++) P(g, G.dode, i % 3 ? stone : darkStone, -4 + i, 0.6 + (i % 2) * 0.9, (rnd() - 0.5) * 0.8, 1.1 + rnd() * 0.5, 1.2 + rnd() * 1.4, 1, rnd(), rnd(), rnd());
    const sh = J(g, 0, 2.2, 0.4); sh.rotation.set(1.4, 0, 0.2); bell(sh, 3.2, bronze);
  }
  // v11 illusory walls (幻壁): look like the cliff face, shatter when struck, hide a small room each
  const wallMat = M(0x676c6a), wallMat2 = M(0x3f5551);
  // side = which x-side faces the main path (+1: you stand at larger x). Each wall leaks three quiet tells on that side:
  // a hairline crack that breathes with light, sea air drifting out of it, and a faint draft sound up close. No markers, no text.
  const walls = [[6.7, -8.2, -1], [-20.9, -124.2, 1], [2.2, -222.2, 1]].map(([x, z, side], i) => {
    const w = { id: 'w' + i, pos: new V3(x, 0, z), hx: 0.5, hz: 2.5, active: true, k: 0, side, draftT: 0 };
    const g = J(scene, x, 0, z); w.mesh = g;
    // hash, not rnd(): keeps the seeded random stream (boss choices, decor) identical to earlier versions
    const q = k => hash(i * 7.31 + k, z + k * 3.7);
    for (let j = 0; j < 7; j++) P(g, G.dode, j % 3 ? wallMat : wallMat2, (q(j) - 0.5) * 0.5, 0.8 + (j % 3) * 1.6, -2.2 + (j % 4) * 1.45, 1 + q(j + 9) * 0.4, 1.2 + q(j + 17) * 0.8, 1.1 + q(j + 23) * 0.4, q(j + 31) * 3, q(j + 37) * 3, q(j + 41) * 3);
    w.crackM = M(0xbff8f2, { em: 0x5fe6d6, ei: 0.4, clone: true });
    const cx = side * 0.95, cz0 = (q(51) - 0.5) * 1.2; let cy = 0.25, cz = cz0;
    for (let j = 0; j < 7; j++) { // zigzag hairline up the face, one short branch
      const ny = cy + 0.32 + q(60 + j) * 0.12, nz = cz + (j % 2 ? 1 : -1) * (0.08 + q(70 + j) * 0.14), len = Math.hypot(ny - cy, nz - cz);
      const m = P(g, G.box, w.crackM, cx, (cy + ny) / 2, (cz + nz) / 2, 0.03, len, 0.025, Math.atan2(nz - cz, ny - cy), 0, 0); m.castShadow = false;
      if (j === 3) { const b = P(g, G.box, w.crackM, cx, ny + 0.12, nz + 0.15, 0.025, 0.36, 0.02, 0.9, 0, 0); b.castShadow = false; }
      cy = ny; cz = nz;
    }
    w.crackAt = new V3(x + cx, 0, z + cz0);
    return w;
  });
  /** Break a 幻壁: fx, sound, save. @param {object} w */
  function breakWall(w) {
    if (!w.active) return;
    w.active = false; w.k = 0;
    const c = w.pos.clone().setY(1.6);
    burst(c, 40, 0x9fd8d0, { speed: 7, size: 0.1, life: 0.7 }); impact(c, 0xcff6ef, 1.6); shake(0.35); sfx.illusion();
    call('toast', '牆是假的。後面藏著一條路'); save();
  }
  /** Player swings that reach a 幻壁 break it. Time: O(walls × hits) */
  function hitWalls(p, def, t0, t1) {
    if (!def.hits) return;
    for (const w of walls) {
      if (!w.active) continue;
      for (const h of def.hits) {
        if (t1 < h.t0 || t0 > h.t1) continue;
        const dx = Math.max(Math.abs(p.pos.x - w.pos.x) - w.hx, 0), dz = Math.max(Math.abs(p.pos.z - w.pos.z) - w.hz, 0);
        if (Math.hypot(dx, dz) > h.range * (p.reach || 1) + 0.3) continue;
        const cx = clamp(p.pos.x, w.pos.x - w.hx, w.pos.x + w.hx), cz = clamp(p.pos.z, w.pos.z - w.hz, w.pos.z + w.hz);
        if (h.arc < 360 && Math.hypot(cx - p.pos.x, cz - p.pos.z) > 0.3 && Math.abs(wrap(Math.atan2(cx - p.pos.x, cz - p.pos.z) - p.yaw)) > h.arc * Math.PI / 360 + 0.35) continue;
        breakWall(w); break;
      }
    }
  }
  // v11 second shortcut: iron gate on the hidden passage, opens only from the stair side (south)
  const gate2 = { pos: new V3(3, 0, -176), hx: 2.7, hz: 0.45, open: false, k: 0 };
  {
    const g = J(scene, gate2.pos.x, 0, gate2.pos.z);
    P(g, G.box, darkStone, -2.8, 2.2, 0, 0.7, 4.4, 1); P(g, G.box, darkStone, 2.8, 2.2, 0, 0.7, 4.4, 1);
    const door = J(g, 0, 0, 0);
    for (let i = -2; i <= 2; i++) P(door, G.box, rustMat, i * 1.0, 1.8, 0, 0.18, 3.6, 0.18);
    P(door, G.box, rustMat, 0, 3.4, 0, 5, 0.2, 0.2); P(door, G.box, rustMat, 0, 0.8, 0, 5, 0.2, 0.2);
    gate2.door = door;
  }
  // v11 lore placed in the world: messages scratched into the ice and the remains of lamplighters who came before
  const LORE = [
    ['tide', 'mark', 2, -15, '海不是死了，是睡著了。所以這裡的浪，都停在半空中。', 'eerie'],
    ['echoA', 'mark', 3.8, -11.5, '這面崖壁的回聲不對……砍一刀試試？', 'eerie'],
    ['remA', 'rem', 17.8, -9, '抱著空燈的遺骸。旁邊刻著：「最後一瓶油，留給走得比我遠的人。別學我，太早停下來。」', 'sad'],
    ['shell', 'mark', -13.5, -61, '鳴殼原本是一口鐘。被敲壞以後，它就一直痛著響。', 'sad'],
    ['cloister', 'mark', -18.5, -110, '迴廊的鐘以前一天響三次：漲潮、退潮，還有有人回家的時候。', 'touch'],
    ['echoB', 'mark', -18, -129, '潮做的牆，一碰就碎。迴廊裡不只一面。', 'eerie'],
    ['remB', 'rem', -36.2, -127, '鐘匠的遺骸。工具袋裡夾著字條：「鐘不是用來叫醒誰的，是讓人知道時間還在走。」', 'touch'],
    ['mirror', 'mark', -29, -158.5, '鏡庭裡的那位，只是怕被忘記。她照出來的，都是你自己。', 'eerie'],
    ['tomb', 'mark', 16, -213, '歐德林替每個淹死的人插一把劍。劍不夠了，他就把自己的也插了下去。', 'sad'],
    ['echoC', 'mark', 5, -218.5, '最後一段路旁，有個點燈人不想被找到。', 'eerie'],
    ['remC', 'rem', -13.2, -225, '面朝潮心鐘的遺骸。刻字只寫了一半：「赫爾，我們不怪你，我們只是」', 'sad'],
    ['door', 'mark', 3, -181, '這扇門只從潮心階這一側開。走過的人，替後來的人開。', 'touch'],
    ['bell', 'mark', 6, -236, '第一個燈芯人敲響了鐘，海就睡了。從那天起，他再也沒睡過。', 'sad'],
  ];
  const runeMat = M(0xffd9a0, { em: 0xff9a3a, ei: 1.6, clone: true }), runeRead = M(0x8a7a66, { em: 0x3a2a1a, ei: 0.6 }), bone = M(0xb7ad98);
  const loreSpots = LORE.map(([id, kind, x, z, text, mood]) => {
    const s = { id, kind, pos: new V3(x, 0, z), text, mood, who: kind === 'rem' ? '點燈人的遺骸' : '冰上的刻字' };
    const g = J(scene, x, 0.02, z); s.mesh = g;
    if (kind === 'rem') {
      P(g, G.sph, rag, 0, 0.18, 0, 0.55, 0.28, 0.45); P(g, G.sph, bone, 0.32, 0.35, 0.1, 0.16, 0.15, 0.17);
      P(g, G.box, rustMat, -0.45, 0.22, 0.2, 0.16, 0.34, 0.16, 0, 0, 0.9); P(g, G.box, deadWood, 0.1, 0.1, -0.35, 0.05, 0.05, 0.7, 0, 0.6, 0);
      s.glow = P(g, G.oct, runeMat, -0.45, 0.42, 0.2, 0.07, 0.1, 0.07);
    } else {
      s.glow = P(g, G.cyl6, runeMat, 0, 0, 0, 0.55, 0.02, 0.55);
      for (let j = 0; j < 3; j++) P(g, G.box, darkStone, -0.25 + j * 0.25, 0.02, (j - 1) * 0.08, 0.06, 0.02, 0.42, 0, j * 0.7, 0);
    }
    g.traverse(m => { m.castShadow = false; });
    return s;
  });
  const loreCount = () => loreSpots.filter(s => story.seen['r_' + s.id]).length;
  /** Mist walls. dir = the way the player walks through; each one belongs to a boss. */
  const veils = [];
  function addVeil(x, z, dir, w) {
    const v = { pos: new V3(x, 0, z), dir: dir.clone().normalize(), w, active: true, boss: null };
    const along = Math.abs(v.dir.z) > 0.5; v.hx = along ? w / 2 : 0.4; v.hz = along ? 0.4 : w / 2;
    const vm = new THREE.MeshBasicMaterial({ color: 0xbfe9ff, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.5, 7, 1, 1), vm); m.position.set(x, 3.3, z); m.rotation.y = along ? 0 : Math.PI / 2; m.userData.noRaster = true;
    scene.add(m); v.mesh = m; veils.push(v); return v;
  }
  const veil = addVeil(-16, -67.5, new V3(0, 0, -1), 11);
  const pickups = [
    { id: 'oil', name: '燈油瓶', desc: '補血次數上限 +1', pos: new V3(14, 0, -24) },
    { id: 'whet', name: '潮痕砥石', desc: '武器攻擊力 +15%', pos: new V3(-16, 0, -28) },
    { id: 'shards', name: '一袋潮晶', desc: '潮晶 +400', pos: new V3(-21, 0, -51) },
    { id: 'oil2', name: '燈油瓶', desc: '補血次數上限 +1', pos: new V3(1, 0, -133) },
    { id: 'whet2', name: '深潮砥石', desc: '武器攻擊力再 +15%', pos: new V3(-25, 0, -167) },
    { id: 'shards2', name: '一袋潮晶', desc: '潮晶 +800', pos: new V3(4.5, 0, -228) },
    { id: 'vital', name: '褪色的燈芯', desc: '生命上限 +20', pos: new V3(-5, 0, -186) },
    { id: 'w_hook', name: '潮鉤', desc: '新武器（Esc → 裝備）', pos: new V3(-1, 0, -34), gear: true },
    { id: 'sp_bolt', name: '燈術「燈火彈」', desc: '按 G 施放（Esc → 裝備）', pos: new V3(-16, 0, -103), gear: true },
    { id: 'sp_blaze', name: '燈術「燈刃」', desc: '武器帶火 30 秒（Esc → 裝備）', pos: new V3(-16, 0, -136), gear: true },
    { id: 'w_spear', name: '鏡槍', desc: '新武器，需要靈巧 12（Esc → 裝備）', pos: new V3(-13, 0, -157), gear: true },
    { id: 'w_maul', name: '沉鐘槌', desc: '新武器，需要鐵骨 14（Esc → 裝備）', pos: new V3(-13, 0, -172), gear: true },
    { id: 'oil3', name: '燈油瓶', desc: '補血次數上限 +1', pos: new V3(20.6, 0, -9.6) },
    { id: 'vital2', name: '鐘匠的燈芯', desc: '生命上限 +20', pos: new V3(-33.6, 0, -127.6) },
    { id: 'shards3', name: '一大袋潮晶', desc: '潮晶 +1500', pos: new V3(-10.6, 0, -225.6) },
  ];
  for (const p of pickups) {
    const g = J(scene, p.pos.x, 0.5, p.pos.z);
    // gear glows sea-green so weapons and lamp arts read apart from the gold consumables
    P(g, G.oct, p.gear ? M(0xc8fff6, { em: 0x3fe0d0, ei: 1.8 }) : M(0xfff0c2, { em: 0xffd27a, ei: 1.6 }), 0, 0, 0, p.gear ? 0.2 : 0.18, p.gear ? 0.34 : 0.28, p.gear ? 0.2 : 0.18);
    p.mesh = g; p.taken = false;
  }
  const dropMarker = J(scene, 0, 0, 0); P(dropMarker, G.ico, M(0x9ffff0, { em: 0x3fe0d0, ei: 2 }), 0, 0.5, 0, 0.25, 0.25, 0.25); dropMarker.visible = false;

  // ------------------------------------------------------------ character kit (smooth-shaded, segmented low-poly)
  // Why smooth shading + tapered parts: flat-shaded boxes read as toys; tapered, layered plates read as armor and cloth.
  const geoCache = {};
  const TC = (rt, rb, s = 10, open = false) => geoCache['tc' + rt + '_' + rb + '_' + s + open] ||= new THREE.CylinderGeometry(rt, rb, 1, s, 1, open);
  const SPH = geoCache.sph ||= new THREE.SphereGeometry(1, 14, 10);
  const MS = (hex, o = {}) => M(hex, { ...o, smooth: true });
  /** Tapered segment hanging down from a joint. @return {THREE.Mesh} */
  function limb(j, len, rt, rb, mat, s = 10, x = 0, z = 0, y0 = 0) { return P(j, TC(rt, rb, s), mat, x, y0 - len / 2, z, 1, len, 1); }
  /** Open-faced hood shell (gap faces +z). */
  function hoodShell(j, r, mat, y, z, gap = 1.9, theta = 0.64, sy = 1.25) {
    const g = geoCache['hood' + gap + theta] ||= new THREE.SphereGeometry(1, 16, 10, Math.PI / 2 + gap / 2, TAU - gap, 0, Math.PI * theta);
    return P(j, g, mat, 0, y, z, r, r * sy, r * 1.1);
  }
  /** Curved hook blade (torus arc). */
  const hookGeo = geoCache.hook ||= new THREE.TorusGeometry(0.24, 0.028, 5, 12, Math.PI * 1.15);

  /**
   * Build a character rig. Joint layout is shared by all humanoids so attack poses work on every kind.
   * @param {object} o { kind: 'player'|'husk'|'sentry' } @return {object} rig with joints, trail markers and secondary-motion parts.
   * Model faces +z; character's right side is -x.
   */
  function humanoid(o) {
    const kind = o.kind;
    const root = new THREE.Group(), tumble = J(root, 0, 0.55, 0), body = J(tumble, 0, -0.55, 0);
    const hips = J(body, 0, 0.98, 0), spine = J(hips, 0, 0.08, 0), neck = J(spine, 0, 0.64, 0), head = J(neck, 0, 0.02, 0);
    const rig = { root, tumble, body, hips, spine, neck, head, kind, capes: [], flapF: null, flapB: null, halo: null, lantern: null };
    const R = { sh: J(spine, -0.265, 0.5, 0) }, L = { sh: J(spine, 0.265, 0.5, 0) };
    R.fo = J(R.sh, 0, -0.31, 0); R.ha = J(R.fo, 0, -0.28, 0); L.fo = J(L.sh, 0, -0.31, 0); L.ha = J(L.fo, 0, -0.28, 0);
    const RL = { th: J(hips, -0.105, -0.04, 0) }, LL = { th: J(hips, 0.105, -0.04, 0) };
    RL.kn = J(RL.th, 0, -0.45, 0); LL.kn = J(LL.th, 0, -0.45, 0);
    const weapon = J(R.ha, 0, -0.06, 0);
    const tipA = J(weapon, 0, 0, 0.25), tipB = J(weapon, 0, 0, 1.1);
    Object.assign(rig, { R, L, RL, LL, weapon, tipA, tipB });

    if (kind === 'player') {
      // 燈芯人: a wandering lamp-bearer in a scorched iron half-plate, charcoal coat, oxblood tabard, hooded helm.
      const coat = MS(0x25252a, { rough: 0.95 }), tabard = MS(0x4a201c, { rough: 0.9 }), iron = MS(0x4b4f55, { metal: 0.6, rough: 0.42 }),
        ironD = MS(0x34373c, { metal: 0.55, rough: 0.5 }), leather = MS(0x2b211b, { rough: 0.8 }), brass = MS(0x8a6a3a, { metal: 0.7, rough: 0.4 }),
        hoodM = MS(0x1d1d21, { rough: 1, side: THREE.DoubleSide }), glow = M(0xffb35a, { em: 0xff8a2a, ei: 2.6 });
      // pelvis, belt, hip lantern
      P(hips, TC(0.17, 0.19, 12), coat, 0, -0.03, 0, 1, 0.2, 0.78);
      P(hips, TC(0.195, 0.195, 12), leather, 0, 0.07, 0, 1, 0.07, 0.8); P(hips, G.box, brass, 0, 0.07, 0.16, 0.07, 0.06, 0.02);
      rig.flapF = J(hips, 0, 0.04, 0.12); P(rig.flapF, G.box, tabard, 0, -0.3, 0, 0.26, 0.6, 0.025); P(rig.flapF, G.box, brass, 0, -0.59, 0.002, 0.26, 0.03, 0.028);
      rig.flapB = J(hips, 0, 0.04, -0.13); P(rig.flapB, G.box, coat, 0, -0.33, 0, 0.36, 0.66, 0.025);
      for (const s of [-1, 1]) { const f = J(hips, 0.17 * s, 0.04, 0); f.rotation.z = 0.12 * s; P(f, G.box, coat, 0.01 * s, -0.27, 0, 0.03, 0.56, 0.24); rig['flapS' + (s > 0 ? 'L' : 'R')] = f; }
      const lan = J(hips, 0.2, 0.05, 0.06); rig.lantern = lan;
      P(lan, G.box, leather, 0, -0.05, 0, 0.015, 0.1, 0.015); const cage = J(lan, 0, -0.17, 0);
      P(cage, TC(0.035, 0.055, 6), ironD, 0, 0.07, 0, 1, 0.04, 1); P(cage, TC(0.05, 0.05, 6, true), ironD, 0, 0, 0, 1, 0.12, 1); P(cage, G.oct, glow, 0, 0, 0, 0.035, 0.05, 0.035);
      // torso: tapered waist, cuirass, gorget, capelet, tabard front/back
      P(spine, TC(0.2, 0.175, 12), coat, 0, 0.13, 0, 1, 0.26, 0.74);
      P(spine, TC(0.25, 0.2, 12), iron, 0, 0.41, 0, 1, 0.34, 0.68);
      P(spine, G.box, ironD, 0, 0.43, 0.15, 0.04, 0.3, 0.04); // keel ridge
      for (let i = 0; i < 3; i++) P(spine, TC(0.205 - i * 0.008, 0.2 - i * 0.008, 12, true), ironD, 0, 0.25 - i * 0.07, 0, 1, 0.065, 0.73);
      P(spine, G.box, tabard, 0, 0.3, 0.165, 0.2, 0.36, 0.02);
      P(spine, TC(0.115, 0.165, 12), ironD, 0, 0.6, 0, 1, 0.11, 0.85);
      P(spine, TC(0.13, 0.37, 14, true), hoodM, 0, 0.56, -0.01, 1, 0.26, 0.82);
      // cape: two segments + tattered hem, springs back with speed
      const c1 = J(spine, 0, 0.6, -0.15); P(c1, G.box, coat, 0, -0.3, 0, 0.5, 0.6, 0.02);
      const c2 = J(c1, 0, -0.6, 0); P(c2, G.box, coat, 0, -0.22, 0, 0.52, 0.44, 0.02);
      for (let i = 0; i < 5; i++) P(c2, G.box, coat, -0.2 + i * 0.1, -0.48 - (i % 2) * 0.05, 0, 0.08, 0.14 + (i % 3) * 0.05, 0.018);
      rig.capes.push(c1, c2);
      // head: great helm with ember slit under an open hood
      P(neck, TC(0.06, 0.07, 8), leather, 0, 0.03, 0, 1, 0.08, 1);
      P(head, SPH, iron, 0, 0.14, 0.005, 0.125, 0.15, 0.14);
      P(head, G.box, ironD, 0, 0.12, 0.115, 0.2, 0.13, 0.06);
      P(head, G.box, glow, 0, 0.155, 0.146, 0.13, 0.012, 0.01);
      P(head, G.box, ironD, 0, 0.27, 0.06, 0.03, 0.06, 0.16);
      hoodShell(head, 0.185, hoodM, 0.15, -0.02);
      P(head, G.cone, hoodM, 0, 0.02, -0.17, 0.12, 0.34, 0.06, 2.6);
      // arms: layered pauldrons, sleeve, vambrace, gauntlet
      for (const [A, s] of [[R, -1], [L, 1]]) {
        P(A.sh, SPH, iron, 0.03 * s, 0.03, 0, 0.14, 0.11, 0.135); P(A.sh, SPH, ironD, 0.06 * s, -0.04, 0, 0.12, 0.08, 0.12);
        limb(A.sh, 0.3, 0.068, 0.058, coat);
        P(A.fo, SPH, ironD, 0, 0, -0.01, 0.06, 0.06, 0.06);
        limb(A.fo, 0.26, 0.064, 0.05, iron, 10, 0, 0, -0.02); P(A.fo, TC(0.068, 0.068, 10), brass, 0, -0.06, 0, 1, 0.02, 1);
        P(A.ha, G.box, leather, 0, -0.05, 0.005, 0.085, 0.11, 0.1); P(A.ha, G.box, ironD, 0.0, -0.02, 0.03, 0.09, 0.06, 0.06);
      }
      // legs: trousers, tassets, knee cops, greaves, sabatons
      for (const [Lg, s] of [[RL, -1], [LL, 1]]) {
        limb(Lg.th, 0.45, 0.092, 0.068, coat, 10);
        P(Lg.th, G.box, iron, 0.03 * s, -0.1, 0.01, 0.16, 0.2, 0.17, 0, 0, 0.12 * s);
        P(Lg.kn, SPH, iron, 0, 0.0, 0.05, 0.065, 0.07, 0.05);
        limb(Lg.kn, 0.4, 0.068, 0.054, iron, 10, 0, 0, -0.01);
        P(Lg.kn, G.box, leather, 0, -0.44, 0.045, 0.1, 0.075, 0.25);
        P(Lg.kn, G.box, ironD, 0, -0.42, 0.11, 0.09, 0.05, 0.1);
      }
      // longsword: blackened steel, ember edge (also the trail origin)
      const steel = MS(0x8f979c, { metal: 0.8, rough: 0.32 }), edge = M(0xffb070, { em: 0xff7a2a, ei: 0.7 });
      const wb = J(weapon);
      P(wb, TC(0.022, 0.022, 8), leather, 0, 0, 0.03, 1, 0.2, 1, Math.PI / 2);
      P(wb, SPH, brass, 0, 0, -0.09, 0.035, 0.035, 0.035);
      P(wb, G.box, ironD, 0, 0, 0.15, 0.24, 0.035, 0.045); P(wb, SPH, brass, 0, 0, 0.15, 0.035, 0.035, 0.035);
      P(wb, G.box, steel, 0, 0, 0.64, 0.055, 0.014, 0.95);
      P(wb, G.box, edge, 0, 0, 0.64, 0.059, 0.006, 0.92);
      P(wb, G.cone4, steel, 0, 0, 1.18, 0.04, 0.14, 0.01, Math.PI / 2, Math.PI / 4);
      // 潮鉤 tide hook: short haft, a sickle of dark steel with a glass inner edge
      const hk = J(weapon), glassE = M(0xc8fff6, { em: 0x3fe0d0, ei: 0.9, smooth: true }), wood = MS(0x3a2a1e, { rough: 0.8 });
      P(hk, TC(0.021, 0.024, 8), leather, 0, 0, 0.04, 1, 0.3, 1, Math.PI / 2); P(hk, SPH, ironD, 0, 0, -0.13, 0.034, 0.034, 0.034);
      P(hk, G.box, ironD, 0, 0, 0.22, 0.08, 0.04, 0.05); P(hk, TC(0.016, 0.019, 8), ironD, 0, 0, 0.48, 1, 0.5, 1, Math.PI / 2);
      for (let i = 0; i < 7; i++) {
        // the sickle curls upward in the blade's own plane, so it reads from the side
        const a = -0.35 + i * 0.5, cy = 0.25 - Math.cos(a) * 0.26, cz = 0.84 + Math.sin(a) * 0.26;
        P(hk, G.box, steel, 0, cy, cz, 0.022, 0.075, 0.15, -a, 0, 0); P(hk, G.box, glassE, 0, cy + Math.cos(a) * 0.045, cz - Math.sin(a) * 0.045, 0.026, 0.016, 0.14, -a, 0, 0);
      }
      P(hk, G.cone4, glassE, 0, 0.53, 0.86, 0.014, 0.16, 0.034, -Math.PI / 2, 0, 0);
      // 沉鐘槌 sunken-bell maul: long haft, a small cast bell for a head, a glass spike on top
      const ml = J(weapon), bronze = MS(0x6e5a3a, { metal: 0.75, rough: 0.38 });
      P(ml, TC(0.024, 0.028, 8), wood, 0, 0, 0.36, 1, 1.05, 1, Math.PI / 2); P(ml, TC(0.032, 0.032, 8), brass, 0, 0, -0.18, 1, 0.07, 1, Math.PI / 2);
      P(ml, TC(0.034, 0.034, 8), leather, 0, 0, 0.02, 1, 0.22, 1, Math.PI / 2); P(ml, TC(0.04, 0.04, 8), brass, 0, 0, 0.82, 1, 0.05, 1, Math.PI / 2);
      P(ml, TC(0.12, 0.2, 12), bronze, 0, 0, 1.02, 1, 0.42, 1, 0, 0, Math.PI / 2); P(ml, TC(0.21, 0.21, 12, true), brass, -0.2, 0, 1.02, 1, 0.04, 1, 0, 0, Math.PI / 2);
      P(ml, TC(0.125, 0.125, 12, true), brass, 0.2, 0, 1.02, 1, 0.04, 1, 0, 0, Math.PI / 2); P(ml, G.cone4, glassE, 0, 0, 1.3, 0.05, 0.2, 0.05, Math.PI / 2);
      // 鏡槍 mirror spear: long ash shaft, a leaf blade of polished mirror-glass
      const spr = J(weapon), mirror = MS(0xe6f4f6, { metal: 0.95, rough: 0.08 }), mEdge = M(0xd9fffb, { em: 0x6ff5ff, ei: 0.8 });
      P(spr, TC(0.018, 0.021, 8), wood, 0, 0, 0.42, 1, 1.95, 1, Math.PI / 2); P(spr, TC(0.026, 0.026, 8), brass, 0, 0, 1.38, 1, 0.06, 1, Math.PI / 2);
      P(spr, G.box, brass, 0, 0, 1.42, 0.16, 0.022, 0.022); P(spr, G.oct, mirror, 0, 0, 1.64, 0.065, 0.02, 0.26); P(spr, G.cone4, mEdge, 0, 0, 1.86, 0.026, 0.1, 0.01, Math.PI / 2, 0, Math.PI / 4);
      P(spr, TC(0.022, 0.022, 8), brass, 0, 0, -0.55, 1, 0.05, 1, Math.PI / 2);
      rig.wg = { blade: wb, hook: hk, maul: ml, spear: spr };
      for (const k in rig.wg) rig.wg[k].visible = k === 'blade';
    } else if (kind === 'husk') {
      // 玻璃傀: a drowned pilgrim, emaciated, salt-glass growing through the skull and spine, dragging a rusted hook-pole.
      const skin = MS(0x5b5e56, { rough: 0.9 }), bone = MS(0x9a9282, { rough: 0.85 }), ragM = MS(0x34302b, { rough: 1, side: THREE.DoubleSide }),
        rag2 = MS(0x4a3d34, { rough: 1 }), eye = M(0x9ffff2, { em: 0x52f0dc, ei: 2.4 }), wood = MS(0x3a2e24), rust = MS(0x5e3422, { metal: 0.35, rough: 0.7 });
      P(hips, TC(0.13, 0.15, 10), skin, 0, -0.02, 0, 1, 0.16, 0.8);
      rig.flapF = J(hips, 0, 0.03, 0.09); P(rig.flapF, G.box, rag2, 0, -0.22, 0, 0.2, 0.44, 0.02);
      rig.flapB = J(hips, 0, 0.03, -0.1); P(rig.flapB, G.box, ragM, 0, -0.24, 0, 0.26, 0.48, 0.02);
      P(spine, TC(0.15, 0.12, 10), skin, 0, 0.16, 0, 1, 0.3, 0.75);
      P(spine, TC(0.19, 0.15, 10), skin, 0, 0.43, 0, 1, 0.26, 0.7);
      for (let i = 0; i < 4; i++) P(spine, G.box, bone, 0, 0.32 + i * 0.065, 0.13, 0.24 - i * 0.01, 0.018, 0.03); // ribs show through
      P(spine, TC(0.1, 0.36, 12, true), ragM, 0, 0.5, -0.02, 1, 0.3, 0.85); // shawl
      for (let i = 0; i < 7; i++) { const a = -2.4 + i * 0.8; P(spine, G.box, ragM, Math.sin(a) * 0.3, 0.28 - (i % 3) * 0.05, Math.cos(a) * 0.25, 0.07, 0.24 + (i % 3) * 0.08, 0.015, 0, a, 0); }
      P(spine, G.cone4, glassMat, -0.12, 0.58, -0.14, 0.07, 0.36, 0.07, -0.7, 0, 0.4);
      P(spine, G.cone4, glassMat, 0.1, 0.5, -0.18, 0.09, 0.48, 0.09, -0.9, 0, -0.3);
      P(spine, G.cone4, glassMat, 0.0, 0.3, -0.16, 0.06, 0.3, 0.06, -1.1, 0, 0);
      P(neck, TC(0.045, 0.055, 6), skin, 0, 0.03, 0, 1, 0.1, 1);
      P(head, SPH, bone, 0, 0.13, 0.01, 0.11, 0.13, 0.12);
      P(head, G.box, bone, 0, 0.03, 0.06, 0.11, 0.05, 0.09);
      P(head, SPH, M(0x0c0c0e), 0, 0.12, 0.09, 0.075, 0.05, 0.04);
      P(head, SPH, eye, -0.04, 0.125, 0.115, 0.017, 0.017, 0.012); P(head, SPH, eye, 0.04, 0.125, 0.115, 0.017, 0.017, 0.012);
      for (let i = 0; i < 4; i++) P(head, G.cone4, glassMat, (i - 1.5) * 0.06, 0.25, -0.02, 0.035, 0.2 + (i % 2) * 0.08, 0.035, -0.3, 0, (i - 1.5) * 0.35);
      hoodShell(head, 0.16, ragM, 0.13, -0.03, 2.3, 0.55);
      for (const [A, s] of [[R, -1], [L, 1]]) {
        P(A.sh, SPH, bone, 0.02 * s, 0.01, 0, 0.07, 0.06, 0.07);
        limb(A.sh, 0.32, 0.045, 0.035, skin, 8);
        limb(A.fo, 0.3, 0.038, 0.03, skin, 8); P(A.fo, TC(0.045, 0.045, 8), rag2, 0, -0.12, 0, 1, 0.1, 1);
        P(A.ha, G.box, skin, 0, -0.06, 0.01, 0.07, 0.12, 0.06);
      }
      for (const [Lg] of [[RL], [LL]]) {
        limb(Lg.th, 0.45, 0.065, 0.045, skin, 8);
        limb(Lg.kn, 0.42, 0.045, 0.035, skin, 8); P(Lg.kn, TC(0.05, 0.055, 8), rag2, 0, -0.26, 0, 1, 0.18, 1);
        P(Lg.kn, G.box, skin, 0, -0.45, 0.04, 0.07, 0.05, 0.18);
      }
      P(weapon, TC(0.028, 0.028, 6), wood, 0, 0, 0.55, 1, 1.7, 1, Math.PI / 2);
      const hk = new THREE.Mesh(hookGeo, rust); hk.position.set(0, -0.2, 1.38); hk.rotation.set(0, Math.PI / 2, 0); hk.castShadow = true; weapon.add(hk);
      P(weapon, G.box, rust, 0, -0.02, 1.36, 0.06, 0.1, 0.12);
      tipA.position.set(0, -0.1, 0.9); tipB.position.set(0, -0.44, 1.32);
    } else if (kind === 'crawler') {
      // 潮爬子: something small that drowned and kept growing. Runs on all fours, glass claws, a ridge of shards down the back.
      const skin = MS(0x66756d, { rough: 0.85 }), belly = MS(0x8c958a, { rough: 0.9 }), weed = MS(0x2c3a2e, { rough: 1, side: THREE.DoubleSide }),
        eye = M(0xffd27a, { em: 0xffa23a, ei: 2.6 }), claw = M(0xc8fff6, { em: 0x3fe0d0, ei: 0.8, smooth: true });
      P(hips, TC(0.11, 0.13, 8), skin, 0, -0.01, 0, 1, 0.16, 0.8);
      P(spine, TC(0.13, 0.1, 8), belly, 0, 0.15, 0, 1, 0.3, 0.7);
      P(spine, TC(0.15, 0.13, 8), skin, 0, 0.4, 0, 1, 0.26, 0.75);
      for (let i = 0; i < 6; i++) P(spine, G.cone4, glassMat, 0, 0.12 + i * 0.08, -0.12, 0.04 + (i % 2) * 0.015, 0.16 + (i % 3) * 0.07, 0.04, -1.15, 0, 0);
      for (let i = 0; i < 5; i++) { const a = -1.8 + i * 0.9; P(spine, G.box, weed, Math.sin(a) * 0.15, 0.18 - (i % 2) * 0.05, Math.cos(a) * 0.12, 0.04, 0.3 + (i % 3) * 0.08, 0.012, 0, a, 0); }
      P(neck, TC(0.04, 0.05, 6), skin, 0, 0.03, 0, 1, 0.1, 1);
      P(head, SPH, skin, 0, 0.1, 0.03, 0.1, 0.09, 0.13);
      P(head, G.box, belly, 0, 0.04, 0.12, 0.09, 0.03, 0.08); // a lipless jaw
      for (const [x, y, s] of [[-0.035, 0.12, 0.018], [0.035, 0.12, 0.018], [0, 0.155, 0.013]]) P(head, SPH, eye, x, y, 0.155, s, s, s * 0.7);
      P(head, G.cone4, glassMat, 0, 0.18, -0.02, 0.03, 0.18, 0.03, -0.9, 0, 0);
      for (const [A] of [[R], [L]]) {
        P(A.sh, SPH, skin, 0, 0, 0, 0.055, 0.05, 0.055);
        limb(A.sh, 0.36, 0.04, 0.03, skin, 8);
        limb(A.fo, 0.34, 0.032, 0.026, skin, 8);
        P(A.ha, G.box, skin, 0, -0.04, 0.01, 0.06, 0.07, 0.05);
        for (let i = 0; i < 3; i++) P(A.ha, G.cone4, claw, (i - 1) * 0.022, -0.12, 0.03, 0.012, 0.13, 0.012, 0.35, 0, 0);
      }
      for (const [Lg] of [[RL], [LL]]) {
        limb(Lg.th, 0.4, 0.055, 0.04, skin, 8);
        limb(Lg.kn, 0.38, 0.04, 0.03, skin, 8);
        P(Lg.kn, G.box, skin, 0, -0.4, 0.04, 0.06, 0.04, 0.16);
      }
      tipA.position.set(0, -0.02, 0); tipB.position.set(0, -0.3, 0.1);
    } else if (kind === 'ringer') {
      // 鐘僧: a rust-robed bell monk whose face is hidden under a hat cast like a bell. Rings a handbell to wake the tide.
      const robe = MS(0x3a2a22, { rough: 1, side: THREE.DoubleSide }), robe2 = MS(0x4c3a2c, { rough: 0.95 }), rope = MS(0x7a6a4c, { rough: 0.9 }),
        bronze = MS(0x6e5a3a, { metal: 0.75, rough: 0.38 }), skin = MS(0x7a6e62, { rough: 0.9 }), dark = M(0x0c0b0a), bead = MS(0x2a2420);
      const bellG = M(0xffc070, { em: 0xff8a2a, ei: 0.2, clone: true }); bellG.userData.tag = 'bell';
      P(hips, TC(0.19, 0.46, 12, true), robe, 0, -0.45, 0, 1, 0.94, 0.9);
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.2; P(hips, G.box, robe, Math.sin(a) * 0.44, -0.93, Math.cos(a) * 0.4, 0.13, 0.1 + (i % 3) * 0.05, 0.015, 0, a, 0); }
      P(hips, TC(0.2, 0.2, 12), rope, 0, 0.04, 0, 1, 0.05, 0.85);
      P(hips, G.box, rope, 0.08, -0.2, 0.17, 0.025, 0.4, 0.02); P(hips, SPH, bronze, 0.08, -0.42, 0.17, 0.035, 0.045, 0.035);
      P(spine, TC(0.2, 0.17, 12), robe2, 0, 0.3, 0, 1, 0.5, 0.75);
      P(spine, TC(0.13, 0.33, 12, true), robe, 0, 0.55, 0, 1, 0.28, 0.85);
      for (let i = 0; i < 9; i++) { const a = -0.9 + i * 0.22; P(spine, SPH, bead, Math.sin(a) * 0.19, 0.5 - Math.cos(a) * 0.17, Math.cos(a) * 0.15 + 0.02, 0.025, 0.025, 0.025); } // prayer beads
      P(neck, TC(0.05, 0.06, 8), skin, 0, 0.03, 0, 1, 0.08, 1);
      P(head, SPH, skin, 0, 0.1, 0.01, 0.1, 0.11, 0.11);
      P(head, TC(0.07, 0.28, 14), bronze, 0, 0.12, 0, 1, 0.34, 1); // bell-cast hat hides the whole face
      P(head, TC(0.29, 0.29, 14, true), bronze, 0, -0.04, 0, 1, 0.03, 1);
      P(head, SPH, bronze, 0, 0.31, 0, 0.05, 0.05, 0.05);
      P(head, G.box, dark, 0, 0.06, 0.25, 0.16, 0.012, 0.01); // a single dark slot where a face would be
      for (const [A, s] of [[R, -1], [L, 1]]) {
        P(A.sh, SPH, robe2, 0.02 * s, 0.02, 0, 0.085, 0.07, 0.085);
        limb(A.sh, 0.32, 0.06, 0.075, robe2, 10);
        limb(A.fo, 0.28, 0.075, 0.12, robe, 12, 0, 0, 0.02);
        P(A.ha, G.box, skin, 0, -0.04, 0, 0.055, 0.12, 0.05);
      }
      // handbell: wooden grip, bronze bell, glowing tongue that heats up before each toll
      P(weapon, TC(0.022, 0.026, 8), MS(0x3a2a1e), 0, 0, 0.1, 1, 0.26, 1, Math.PI / 2);
      P(weapon, TC(0.07, 0.15, 12), bronze, 0, 0, 0.36, 1, 0.24, 1, -Math.PI / 2);
      P(weapon, TC(0.155, 0.155, 12, true), bronze, 0, 0, 0.48, 1, 0.03, 1, -Math.PI / 2);
      P(weapon, SPH, bellG, 0, 0, 0.47, 0.045, 0.045, 0.045);
      tipA.position.set(0, 0, 0.25); tipB.position.set(0, 0, 0.5);
    } else if (kind === 'warden') {
      // 潮盾兵: a drowned shore-guard in barnacled iron behind a tower shield of dark sea-glass, a short boarding spear in hand.
      const iron = MS(0x3d4246, { metal: 0.6, rough: 0.5 }), ironD = MS(0x2a2e31, { metal: 0.5, rough: 0.6 }), barn = MS(0x7a776a, { rough: 0.95 }),
        cloth = MS(0x253033, { rough: 1, side: THREE.DoubleSide }), seaG = MS(0x2f5a55, { metal: 0.5, rough: 0.2, em: 0x0d3a34, ei: 0.8 }),
        rim = M(0xb9fff6, { em: 0x4fe6d6, ei: 1.2 }), eye = M(0x9ffff2, { em: 0x52f0dc, ei: 2.4 }), wood = MS(0x3a2e24);
      P(hips, TC(0.2, 0.22, 12), ironD, 0, -0.03, 0, 1, 0.22, 0.85);
      rig.flapF = J(hips, 0, 0.03, 0.14); P(rig.flapF, G.box, cloth, 0, -0.28, 0, 0.3, 0.56, 0.02);
      rig.flapB = J(hips, 0, 0.03, -0.15); P(rig.flapB, G.box, cloth, 0, -0.3, 0, 0.36, 0.6, 0.02);
      P(spine, TC(0.23, 0.2, 12), ironD, 0, 0.14, 0, 1, 0.28, 0.78);
      P(spine, TC(0.29, 0.22, 12), iron, 0, 0.42, 0, 1, 0.36, 0.72);
      for (let i = 0; i < 7; i++) P(spine, SPH, barn, (hash(i, 3) - 0.5) * 0.4, 0.3 + hash(i, 5) * 0.3, 0.17 - hash(i, 7) * 0.05, 0.04, 0.03, 0.03);
      P(spine, TC(0.14, 0.2, 12), ironD, 0, 0.61, 0, 1, 0.12, 0.9);
      P(neck, TC(0.07, 0.08, 8), ironD, 0, 0.03, 0, 1, 0.08, 1);
      P(head, TC(0.13, 0.14, 12), iron, 0, 0.14, 0.01, 1, 0.26, 1.05); // barrel helm
      P(head, SPH, iron, 0, 0.27, 0.01, 0.13, 0.06, 0.14);
      P(head, G.box, M(0x0b0c0d), 0, 0.15, 0.135, 0.17, 0.03, 0.02); P(head, G.box, eye, 0, 0.15, 0.142, 0.06, 0.012, 0.01);
      for (let i = 0; i < 3; i++) P(head, G.cone4, glassMat, 0, 0.32, 0.06 - i * 0.08, 0.03, 0.16 + (i === 1 ? 0.08 : 0), 0.03, -0.4 + i * 0.1, 0, 0);
      for (const [A, s] of [[R, -1], [L, 1]]) {
        P(A.sh, SPH, iron, 0.04 * s, 0.03, 0, 0.15, 0.12, 0.14); P(A.sh, SPH, barn, 0.1 * s, 0.08, -0.02, 0.05, 0.035, 0.04);
        limb(A.sh, 0.3, 0.075, 0.065, ironD);
        P(A.fo, SPH, ironD, 0, 0, -0.01, 0.065, 0.065, 0.065);
        limb(A.fo, 0.26, 0.072, 0.058, iron, 10);
        P(A.ha, G.box, ironD, 0, -0.05, 0.005, 0.09, 0.11, 0.1);
      }
      for (const [Lg] of [[RL], [LL]]) {
        limb(Lg.th, 0.45, 0.1, 0.075, ironD, 10);
        limb(Lg.kn, 0.4, 0.075, 0.06, iron, 10);
        P(Lg.kn, G.box, ironD, 0, -0.44, 0.045, 0.11, 0.08, 0.26);
      }
      // tower shield on the left forearm: covers chest to knee from the front
      const sh = J(L.fo, -0.17, -0.12, 0.2); sh.rotation.x = 0.4; rig.shield = sh; // upright when the arm is in its guard stance
      P(sh, G.box, seaG, 0, 0, 0, 0.62, 1.05, 0.05);
      P(sh, G.box, rim, 0, 0.53, 0.0, 0.64, 0.03, 0.06); P(sh, G.box, rim, 0, -0.53, 0, 0.64, 0.03, 0.06);
      P(sh, G.box, iron, 0, 0, 0.03, 0.06, 1.0, 0.03); P(sh, G.box, iron, 0, 0.15, 0.03, 0.56, 0.05, 0.03);
      for (let i = 0; i < 5; i++) P(sh, SPH, barn, (hash(i, 11) - 0.5) * 0.5, (hash(i, 13) - 0.5) * 0.9, 0.035, 0.035, 0.03, 0.02);
      // boarding spear
      P(weapon, TC(0.02, 0.023, 8), wood, 0, 0, 0.4, 1, 1.7, 1, Math.PI / 2);
      P(weapon, G.cone4, iron, 0, 0, 1.38, 0.05, 0.36, 0.018, Math.PI / 2, 0, Math.PI / 4);
      P(weapon, G.box, ironD, 0, 0, 1.18, 0.1, 0.03, 0.03);
      tipA.position.set(0, 0, 0.9); tipB.position.set(0, 0, 1.5);
    } else {
      // 碎鏡哨兵: a robed watcher whose face is a cracked mirror, crowned by a slow halo of shards.
      const robe = MS(0x1e2125, { rough: 1, side: THREE.DoubleSide }), robe2 = MS(0x2f3238, { rough: 0.95 }), metal = MS(0x5d6668, { metal: 0.6, rough: 0.45 }),
        mirror = MS(0x9cc3c0, { metal: 0.9, rough: 0.12, em: 0x18403c, ei: 1 }), skin = MS(0x6d7672), shard = M(0xb9fff6, { em: 0x4fe6d6, ei: 1.8, rough: 0.1 });
      P(hips, TC(0.2, 0.5, 14, true), robe, 0, -0.46, 0, 1, 0.98, 0.9);
      for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; P(hips, G.box, robe, Math.sin(a) * 0.47, -0.98, Math.cos(a) * 0.42, 0.12, 0.12 + (i % 3) * 0.06, 0.015, 0, a, 0); }
      P(hips, TC(0.17, 0.2, 12), robe2, 0, 0.02, 0, 1, 0.14, 0.85);
      P(spine, TC(0.21, 0.17, 12), robe2, 0, 0.3, 0, 1, 0.5, 0.75);
      P(spine, G.box, metal, 0, 0.36, 0.15, 0.05, 0.42, 0.02);
      P(spine, TC(0.12, 0.38, 14, true), robe, 0, 0.55, 0, 1, 0.3, 0.85);
      hoodShell(head, 0.2, robe, 0.14, -0.03, 1.7, 0.6, 1.4);
      P(head, TC(0.11, 0.11, 16), mirror, 0, 0.14, 0.07, 1, 0.025, 1.25, Math.PI / 2);
      P(head, G.box, M(0x101214), 0, 0.15, 0.085, 0.006, 0.2, 0.004, 0, 0, 0.5); P(head, G.box, M(0x101214), 0.03, 0.1, 0.085, 0.005, 0.12, 0.004, 0, 0, -0.9);
      rig.halo = J(head, 0, 0.18, -0.16);
      for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; P(rig.halo, G.cone4, shard, Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0, 0.03, 0.14, 0.012, 0, 0, a - Math.PI / 2); }
      for (const [A, s] of [[R, -1], [L, 1]]) {
        P(A.sh, SPH, metal, 0.02 * s, 0.02, 0, 0.09, 0.07, 0.09);
        limb(A.sh, 0.32, 0.06, 0.07, robe2, 10);
        limb(A.fo, 0.28, 0.07, 0.12, robe, 12, 0, 0, 0.02);
        P(A.ha, G.box, skin, 0, -0.04, 0, 0.06, 0.13, 0.05);
      }
    }
    bakeJoints(root);
    rig.mats = collectMats(root);
    rig.bellGlow = rig.mats.find(m => m.userData.tag === 'bell') || null; // the handbell tongue heats up before a toll
    return rig;
  }
  /**
   * Merge same-material meshes that hang off the same joint into one mesh: keeps every joint animatable while cutting draw calls ~4×.
   * @param {THREE.Object3D} root @return {void} Time: O(vertices)
   */
  function bakeJoints(root) {
    const joints = []; root.traverse(o => { if (!o.isMesh) joints.push(o); });
    for (const j of joints) {
      const by = new Map();
      for (const m of j.children) if (m.isMesh && !m.userData.keep) { if (!by.has(m.material)) by.set(m.material, []); by.get(m.material).push(m); }
      for (const [mat, list] of by) {
        if (list.length < 2) continue;
        const merged = mergeGeos(list.map(m => { m.updateMatrix(); const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); return g.applyMatrix4(m.matrix); }));
        const mesh = new THREE.Mesh(merged, mat); mesh.castShadow = true; mesh.receiveShadow = true;
        for (const m of list) j.remove(m);
        j.add(mesh);
      }
    }
  }
  /** Concatenate non-indexed geometries (position + normal only). @param {THREE.BufferGeometry[]} geos @return {THREE.BufferGeometry} */
  function mergeGeos(geos) {
    let n = 0; for (const g of geos) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let off = 0;
    for (const g of geos) {
      pos.set(g.attributes.position.array, off * 3);
      if (g.attributes.normal) nor.set(g.attributes.normal.array, off * 3);
      off += g.attributes.position.count; g.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.computeBoundingSphere(); return out;
  }
  function collectMats(root) { // per-entity material clones so hit-flash doesn't leak between entities
    const list = [];
    root.traverse(m => { if (m.isMesh && m.material !== glassMat) { m.material = m.material.clone(); list.push(m.material); } });
    return list;
  }
  const BASE = { hy: 0, hx: 0, sx: 0, sy: 0, sz: 0, nx: 0, rax: 0, ray: 0, raz: 0, rfx: 0, lax: 0, lay: 0, laz: 0, lfx: 0, llx: 0, lkx: 0, rlx: 0, rkx: 0, wx: 0, wy: 0, wz: 0, tx: 0, ty: 0 };
  function applyHuman(r, p) {
    r.body.position.y = p.hy; r.hips.rotation.x = p.hx; r.spine.rotation.set(p.sx, p.sy, p.sz); r.neck.rotation.x = p.nx;
    r.R.sh.rotation.set(p.rax, p.ray, p.raz); r.R.fo.rotation.x = p.rfx; r.L.sh.rotation.set(p.lax, p.lay, p.laz); r.L.fo.rotation.x = p.lfx;
    r.LL.th.rotation.x = p.llx; r.LL.kn.rotation.x = p.lkx; r.RL.th.rotation.x = p.rlx; r.RL.kn.rotation.x = p.rkx;
    r.weapon.rotation.set(p.wx, p.wy || 0, p.wz); r.tumble.rotation.x = p.tx; r.tumble.position.y = 0.55 + p.ty;
    // skirt flaps follow whichever thigh pushes them, so cloth never clips through legs
    if (r.flapF) r.flapF.rotation.x = Math.min(0, Math.min(p.llx, p.rlx)) * 0.85 - p.hx * 0.5;
    if (r.flapB) r.flapB.rotation.x = Math.max(0, Math.max(p.llx, p.rlx)) * 0.7 + 0.04;
    if (r.flapSL) r.flapSL.rotation.x = p.llx * 0.6; if (r.flapSR) r.flapSR.rotation.x = p.rlx * 0.6;
  }
  /**
   * Secondary motion: cape spring, lantern swing, halo spin. Damped springs integrate per frame.
   * @param {object} r rig @param {number} dt @param {number} spd planar speed (m/s) @param {number} acc forward accel (m/s²)
   */
  function secondary(r, dt, spd, acc, t) {
    if (!dt) return;
    r.sec ||= { a: 0.1, v: 0, b: 0.05, bv: 0, l: 0, lv: 0 };
    const S = r.sec, want = 0.06 + clamp(spd * 0.09 + acc * 0.02, -0.1, 0.75) + Math.sin(t * 9 + spd) * 0.025 * Math.min(1, spd / 3);
    S.v += ((want - S.a) * 70 - S.v * 11) * dt; S.a += S.v * dt;
    S.bv += ((S.a * 0.55 - S.b) * 55 - S.bv * 9) * dt; S.b += S.bv * dt;
    if (r.capes[0]) { r.capes[0].rotation.x = clamp(S.a, -0.2, 1.1); r.capes[1].rotation.x = clamp(S.b, -0.3, 0.9); }
    S.lv += ((-acc * 0.03 - S.l) * 40 - S.lv * 5) * dt; S.l += S.lv * dt;
    if (r.lantern) { r.lantern.rotation.x = clamp(S.l + Math.sin(t * 7.5) * 0.08 * Math.min(1, spd / 3), -0.8, 0.8); }
    if (r.halo) r.halo.rotation.z += dt * 0.9;
  }

  // ------------------------------------------------------------ boss rig: 「鳴殼 瓦斯庫」 a bell-shelled tide colossus
  function bossRig() {
    const root = new THREE.Group(), body = J(root, 0, 2.3, 0);
    const shellM = MS(0x3b2f27, { rough: 0.8 }), plate = MS(0x4d4036, { rough: 0.7, metal: 0.2 }), barn = MS(0x6b665a, { rough: 0.95 }),
      bellM = MS(0x3d6457, { metal: 0.65, rough: 0.42 }), flesh = MS(0x4a2f2a, { rough: 0.9 }), chain = MS(0x3a3632, { metal: 0.6, rough: 0.55 }),
      rust = MS(0x5a3020, { rough: 0.7, metal: 0.4 });
    // carapace: overlapping shell plates over a dark fleshy core
    P(body, SPH, flesh, 0, 0.3, 0.1, 1.25, 0.95, 1.15);
    for (let i = 0; i < 5; i++) P(body, SPH, i % 2 ? plate : shellM, 0, 0.55 + i * 0.12, -0.15 - i * 0.12, 1.32 - i * 0.12, 0.42, 1.0 - i * 0.08, -0.35 - i * 0.12);
    for (let i = 0; i < 14; i++) { const a = rnd() * TAU, h = rnd(); P(body, G.dode, barn, Math.cos(a) * 1.15, 0.2 + h * 0.9, Math.sin(a) * 1.05, 0.13 + rnd() * 0.16, 0.12 + rnd() * 0.12, 0.13 + rnd() * 0.14); }
    for (let i = 0; i < 4; i++) { const ch = J(body, -1 + i * 0.65, -0.35, 0.8 - (i % 2) * 0.4); for (let k = 0; k < 4; k++) P(ch, new THREE.TorusGeometry(0.09, 0.025, 4, 8), chain, 0, -k * 0.14, 0, 1, 1, 1, 0, (k % 2) * Math.PI / 2, 0); }
    const bellJ = J(body, 0, 1.6, -1.2); bellJ.rotation.x = -1.3; bellJ.scale.setScalar(0.6); // shell-bell sits on the back; at full size it hooded the whole body
    const bellMesh = bell(bellJ, 2.5, bellM); bellMesh.userData.keep = true;
    P(bellJ, TC(0.32, 0.4, 12), rust, 0, 1.25, 0, 1, 0.3, 1);
    const clap = J(bellJ, 0, -0.2, 0); P(clap, SPH, darkStone, 0, -0.9, 0, 0.28, 0.28, 0.28); P(clap, G.box, darkStone, 0, -0.45, 0, 0.08, 0.9, 0.08);
    const cracks = [];
    for (let i = 0; i < 5; i++) { const c = P(bellJ, G.box, M(0xff7a2a, { em: 0xff5a10, ei: 0, clone: true }), Math.cos(i * 1.3) * 0.95, -0.5 + i * 0.22, Math.sin(i * 1.3) * 0.95, 0.07, 0.8, 0.07, 0.3 * i, i, 0.5); c.userData.keep = true; cracks.push(c); }
    for (let i = 0; i < 6; i++) P(bellJ, G.cone4, glassMat, Math.cos(i) * 0.6, 1.15 + rnd() * 0.3, Math.sin(i) * 0.6, 0.18, 0.9, 0.18, 0.3 * Math.sin(i), 0, 0.3 * Math.cos(i));
    // head: a hooded skull-mask with a hanging jaw of barnacles
    const head = J(body, 0, 0.75, 1.15);
    P(head, SPH, MS(0xb9b19c, { rough: 0.7 }), 0, 0, 0.15, 0.52, 0.44, 0.42);
    P(head, G.box, MS(0x9d9581), 0, -0.3, 0.3, 0.5, 0.18, 0.3);
    P(head, SPH, M(0x0b0a0b), -0.2, 0.06, 0.48, 0.13, 0.09, 0.06); P(head, SPH, M(0x0b0a0b), 0.2, 0.06, 0.48, 0.13, 0.09, 0.06);
    const eyeM = M(0xfff3c4, { em: 0xffb34b, ei: 2.5, clone: true });
    const e1 = P(head, SPH, eyeM, -0.2, 0.07, 0.52, 0.06, 0.045, 0.03), e2 = P(head, SPH, eyeM, 0.2, 0.07, 0.52, 0.06, 0.045, 0.03); e1.userData.keep = e2.userData.keep = true;
    hoodShell(head, 0.66, MS(0x2a2422, { rough: 1, side: THREE.DoubleSide }), 0.05, -0.05, 2.1, 0.58, 1.05);
    for (let i = 0; i < 4; i++) P(head, G.cone4, glassMat, (i - 1.5) * 0.25, 0.55, -0.15, 0.07, 0.5, 0.07, -0.4, 0, (i - 1.5) * 0.3);
    const arm = (side, big) => {
      const sh = J(body, 1.25 * side, 0.95, 0.35);
      P(sh, SPH, plate, 0.1 * side, 0.05, 0, 0.62, 0.5, 0.6); P(sh, G.dode, barn, 0.35 * side, 0.3, 0.1, 0.25, 0.2, 0.25);
      P(sh, TC(0.34, 0.27, 9), shellM, 0, -0.7, 0, 1, 1.4, 1);
      const el = J(sh, 0, -1.4, 0); P(el, SPH, plate, 0, 0, 0, 0.36, 0.36, 0.36);
      P(el, TC(big ? 0.44 : 0.33, big ? 0.36 : 0.27, 9), shellM, 0, -0.65, 0, 1, 1.3, 1);
      for (let k = 0; k < 3; k++) P(el, TC(big ? 0.47 : 0.36, big ? 0.45 : 0.34, 9, true), plate, 0, -0.25 - k * 0.32, 0, 1, 0.12, 1);
      const ha = J(el, 0, -1.3, 0);
      return { sh, el, ha };
    };
    const R = arm(-1, false), L = arm(1, true);
    const anchor = J(R.ha, 0, 0, 0);
    P(anchor, G.box, rust, 0, -0.1, 0, 0.36, 0.36, 0.36);
    P(anchor, TC(0.15, 0.15, 8), rust, 0, -1.6, 0, 1, 3.1, 1);
    P(anchor, G.box, rust, 0, -0.6, 0, 1.05, 0.16, 0.16);
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.14, 6, 14, Math.PI), rust); crown.position.y = -2.95; crown.rotation.z = Math.PI; crown.castShadow = true; anchor.add(crown);
    P(anchor, G.cone4, rust, 0.95, -2.75, 0, 0.24, 0.62, 0.1, 0, 0, -0.4); P(anchor, G.cone4, rust, -0.95, -2.75, 0, 0.24, 0.62, 0.1, 0, 0, 0.4);
    for (let i = 0; i < 4; i++) P(anchor, G.dode, barn, (rnd() - 0.5) * 0.3, -1 - i * 0.5, (rnd() - 0.5) * 0.3, 0.12, 0.1, 0.12);
    const tipA = J(anchor, 0, -1.2, 0), tipB = J(anchor, 0, -3.05, 0);
    const pinA = J(L.ha, 0.15, 0, 0), pinB = J(L.ha, -0.15, 0, 0);
    P(pinA, G.cone, plate, 0, -0.55, 0, 0.32, 1.2, 0.25, Math.PI); P(pinB, G.cone, plate, 0, -0.45, 0, 0.26, 0.95, 0.22, Math.PI);
    P(pinA, G.cone4, barn, 0.08, -0.3, 0.1, 0.07, 0.3, 0.07, 0.4);
    const ctipA = J(pinA, 0, -0.3, 0), ctipB = J(pinA, 0, -1.15, 0);
    const legs = [];
    for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const l = J(body, 0.9 * sx, -0.3, 0.6 * sz); l.rotation.z = -0.55 * sx; l.rotation.x = 0.25 * sz;
      P(l, SPH, plate, 0, 0, 0, 0.36, 0.32, 0.36);
      P(l, TC(0.3, 0.24, 8), shellM, 0, -0.6, 0, 1, 1.2, 1);
      const k = J(l, 0, -1.2, 0); k.rotation.z = 0.55 * sx; P(k, SPH, plate, 0, 0, 0, 0.26, 0.24, 0.26);
      P(k, TC(0.24, 0.12, 8), shellM, 0, -0.45, 0, 1, 0.9, 1); P(k, G.cone4, barn, 0, -0.95, 0, 0.18, 0.3, 0.18, Math.PI);
      legs.push(l);
    }
    bakeJoints(root);
    const mats = collectMats(root); e2.material = e1.material; // both eyes share one material so phase-2 glow reaches both
    return { root, body, bellJ, bellMesh, clap, cracks, head, R, L, anchor, pinA, pinB, legs, eyeM: e1.material, tipA, tipB, ctipA, ctipB, mats };
  }
  const BB = { by: 0, bx: 0.2, bz: 0, byaw: 0, hx: 0, rax: -0.5, ray: 0, raz: 0, rfx: -0.6, awx: 0.3, lax: -0.3, laz: 0, lfx: -0.7, claw: 0.2, bell: 0, lx: 0 };
  function applyBoss(r, p) {
    r.body.position.y = 2.3 + p.by; r.body.rotation.set(p.bx, p.byaw, p.bz); r.head.rotation.x = p.hx;
    r.R.sh.rotation.set(p.rax, p.ray, p.raz); r.R.el.rotation.x = p.rfx; r.anchor.rotation.x = p.awx;
    r.L.sh.rotation.set(p.lax, 0, p.laz); r.L.el.rotation.x = p.lfx; r.pinA.rotation.z = p.claw; r.pinB.rotation.z = -p.claw;
    r.bellJ.rotation.z = p.bell; r.clap.rotation.z = -p.bell * 2.5;
    r.legs.forEach((l, i) => { l.rotation.x = (i < 2 ? 0.25 : -0.25) + p.lx * (i % 2 ? 1 : -1); });
  }

  // ------------------------------------------------------------ entities
  const player = {
    kind: 'player', pos: new V3(0, 0, 0), yaw: Math.PI, r: 0.4, rig: humanoid({ kind: 'player' }),
    maxHp: 120, hp: 120, maxSt: 100, st: 100, stDelay: 0, heals: 4, maxHeals: 4, dmgMul: 1, shards: 0,
    attrs: { vig: 10, end: 10, str: 10, dex: 10, lamp: 10 }, bonusHp: 0, fp: 40, maxFp: 40, wpn: 'blade', owned: ['blade'], spells: [], spell: 0, buffT: 0,
    state: 'idle', t: 0, atk: null, hitSet: new Set(), chain: 0, charge: 0, inv: 0, pose: { ...BASE }, walkPh: 0, moveSpd: 0,
    lock: null, rest: lanterns[0], dropped: null, crit: null, impulse: new V3(), vel: new V3(), acc: 0, sinceRoll: 9, sprintT: 0, stepIdx: 0, guardHeld: false, guardPrev: false, guardPressT: -9, parryWin: 0.2, guarding: false,
  };
  scene.add(player.rig.root);
  const pLight = new THREE.PointLight(0xffa04a, 7, 10, 1.7); pLight.position.set(0, -0.17, 0); player.rig.lantern.add(pLight);

  const enemies = [];
  /**
   * Small-enemy kinds. Each has its own job in a fight:
   * husk = plain melee, sentry = keeps away and throws, crawler = pack that circles and pounces,
   * ringer = wakes and rouses everything near it unless you interrupt the toll, warden = shield blocks the front, turns slowly.
   */
  const EDEF = {
    husk: { sc: 1.08, hp: 82, poise: 24, drop: 60, name: '玻璃傀', mass: 1, sight: 11 },
    sentry: { sc: 1.22, hp: 52, poise: 14, drop: 80, name: '碎鏡哨兵', mass: 0.8, sight: 17 },
    crawler: { sc: 1.0, hp: 40, poise: 9, drop: 45, name: '潮爬子', mass: 0.55, sight: 14, r: 0.42, hitY: 0.7, lockY: 0.8, critY: 0.6 },
    ringer: { sc: 1.12, hp: 66, poise: 10, drop: 130, name: '鐘僧', mass: 0.8, sight: 16 },
    warden: { sc: 1.2, hp: 150, poise: 44, drop: 170, name: '潮盾兵', mass: 1.6, sight: 10, r: 0.55 },
  };
  /** @param {'husk'|'sentry'|'crawler'|'ringer'|'warden'} kind @param {object} [o] scale/hp/poise/drop/dmgMul/reach/name overrides for elites */
  function addEnemy(kind, x, z, yaw, o = {}) {
    const D = EDEF[kind];
    const rig = humanoid({ kind });
    rig.root.scale.setScalar(D.sc * (o.scale || 1));
    scene.add(rig.root);
    const e = { kind, rig, home: new V3(x, 0, z), homeYaw: yaw, pos: new V3(), yaw: 0, r: D.r || 0.45, maxHp: D.hp, maxPoise: D.poise, shardsDrop: D.drop, sight: D.sight,
      pose: { ...BASE }, hitSet: new Set(), impulse: new V3(), name: D.name, mass: D.mass, react: 0, jit: 0, spd: 0, walk: 0, orbit: hash(x, z) < 0.5 ? 1 : -1 };
    if (D.hitY) Object.assign(e, { hitY: D.hitY, lockY: D.lockY, critY: D.critY });
    if (o.scale) { e.r *= o.scale; e.hitY = 1.2 * o.scale; e.lockY = 1.35 * o.scale; e.critY = 1.1 * o.scale; e.mass *= o.scale * o.scale; }
    if (o.hp) e.maxHp = o.hp; if (o.poise) e.maxPoise = o.poise; if (o.drop) e.shardsDrop = o.drop; if (o.name) e.name = o.name; if (o.novice) e.novice = true;
    e.dmgMul = o.dmgMul || 1; e.reach = o.reach || 1; e.area = areaOf(x, z);
    resetEnemy(e); enemies.push(e); return e;
  }
  function resetEnemy(e) {
    e.pos.copy(e.home); e.yaw = e.homeYaw; e.hp = e.maxHp; e.poise = e.maxPoise; e.state = 'idle'; e.t = 0; e.atk = null; e.cd = 0.5 + rnd(); e.dead = false; e.flash = 0; e.hpShow = 0; e.gp = 5; e.gpT = 0; e.rouse = 0; e.backT = 0; e.tollCd = 1.2 + rnd();
    e.rig.root.visible = true; e.impulse.set(0, 0, 0); e.rig.tumble.rotation.set(0, 0, 0); e.react = 0; e.spd = 0;
  }
  addEnemy('husk', 0.5, -13, 0, { novice: true }); addEnemy('husk', -2.5, -27, 0.4); addEnemy('sentry', 15, -24, -1.2); addEnemy('husk', 11, -17, 2.5);
  addEnemy('husk', -9, -40, 0.8); addEnemy('sentry', -19, -57, 0.5); addEnemy('husk', -13, -59, -0.4); addEnemy('husk', -16, -30, Math.PI);
  // 沉鐘迴廊
  addEnemy('husk', -14, -110, 0.2); addEnemy('husk', -18, -124, -0.3); addEnemy('sentry', -13, -140, 0.4); addEnemy('husk', -3, -134, -1.4);
  addEnemy('husk', -21, -154, 0.6); addEnemy('husk', -10, -163, -0.6); addEnemy('sentry', -22, -168, 0.9);
  addEnemy('husk', -16, -158, Math.PI, { scale: 1.45, hp: 240, poise: 60, drop: 400, dmgMul: 1.5, reach: 1.3, name: '鐘衛傀' });
  // 潮心階
  addEnemy('husk', -8, -181, -0.5); addEnemy('sentry', -3, -192, -0.6); addEnemy('husk', 8, -211, 0, { scale: 1.45, hp: 260, poise: 60, drop: 450, dmgMul: 1.5, reach: 1.3, name: '鐘衛傀' });
  addEnemy('husk', 4, -221, 0.3); addEnemy('husk', 11, -226, -0.3); addEnemy('sentry', 20, -215, -1.5); addEnemy('sentry', 3, -229, 0.5);
  // v12: three new kinds, each asking for a different answer (spread out, interrupt, get round the shield)
  // v15: the first area teaches dodge/guard/parry on plain husks and sentries only; the pack and the bell-monk start after 瓦斯庫
  addEnemy('crawler', -32, -160, 0.4); addEnemy('crawler', -36, -160.6, 0.2); addEnemy('crawler', -39, -159.4, 0.6); addEnemy('ringer', -16, -132, -1.2);
  addEnemy('crawler', -16, -116, 0); addEnemy('crawler', -15, -120, 0.3); addEnemy('warden', -15, -151, 0); addEnemy('ringer', -14, -175, 0);
  addEnemy('warden', 6, -196, 0.7); addEnemy('warden', 12, -216, -0.8); addEnemy('ringer', 24, -216, -1.4); addEnemy('crawler', 5, -232, 0.3); addEnemy('crawler', 6, -234, 0);

  // ------------------------------------------------------------ bosses (one is "focused" at a time: `boss`)
  const bosses = [];
  const vasku = { kind: 'boss', type: 'shell', id: 'vasku', name: '鳴殼 ‧ 瓦斯庫', rig: bossRig(), home: new V3(-16, 0, -92), homeYaw: Math.PI, pos: new V3(), yaw: 0, r: 1.9, maxHp: 950, maxPoise: 115,
    hitY: 2.4, lockY: 2.6, critY: 2.2, pose: { ...BB }, hitSet: new Set(), impulse: new V3(), defeated: false, react: 0, jit: 0, flash: 0 };
  scene.add(vasku.rig.root); bosses.push(vasku); vasku.upd = updateVasku;
  let boss = vasku; veil.boss = vasku;
  /** Put a boss back to sleep at home with full health. @param {object} b @return {void} */
  function resetBoss(b = boss) {
    Object.assign(b, { hp: b.maxHp, poise: b.maxPoise, poiseT: 0, state: 'dormant', t: 0, atk: null, phase: 1, spd: 1, think: 1, last: '', pendingPhase: false, flash: 0, strafe: 1, active: false, dead: false, evadeCd: 0 });
    b.pos.copy(b.home); b.yaw = b.homeYaw; b.rig.root.visible = !b.defeated; b.rig.root.position.copy(b.pos); b.impulse.set(0, 0, 0);
    if (b === vasku) { b.rig.cracks.forEach(c => (c.material.emissiveIntensity = 0)); b.rig.eyeM.emissiveIntensity = 2.5; b.rig.bellMesh.visible = true; }
    if (b.onReset) b.onReset(b);
  }
  resetBoss(vasku);

  // ------------------------------------------------------------ effects
  const FX = { parts: [], rings: [], spikes: [], shots: [], pshots: [], nums: [] };
  const NP = 420;
  const partMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), NP);
  partMesh.frustumCulled = false; partMesh.userData.noRaster = true; scene.add(partMesh);
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new V3(), _c = new THREE.Color();
  for (let i = 0; i < NP; i++) { FX.parts.push({ life: 0 }); partMesh.setMatrixAt(i, _m.makeScale(0, 0, 0)); partMesh.setColorAt(i, _c.set(0xffffff)); }
  let partIdx = 0;
  /** @param {THREE.Vector3} p @param {number} n count @param {number} col hex @param {object} o speed/up/size/life/g */
  function burst(p, n, col, o = {}) {
    if (Q.part < 1 && n > 2) n = Math.max(2, Math.round(n * Q.part));
    for (let i = 0; i < n; i++) {
      const q = FX.parts[partIdx]; const idx = partIdx; partIdx = (partIdx + 1) % NP;
      const sp = (o.speed ?? 5) * (0.4 + rnd() * 0.8), a = rnd() * TAU, b = (rnd() - 0.3) * (o.flat ? 0.3 : 1.4);
      q.pos = p.clone(); q.vel = new V3(Math.cos(a) * Math.cos(b) * sp, Math.sin(b) * sp + (o.up ?? 2), Math.sin(a) * Math.cos(b) * sp);
      if (o.dir) { q.vel.multiplyScalar(o.spread ?? 0.5).addScaledVector(o.dir, sp); }
      q.life = q.max = (o.life ?? 0.45) * (0.6 + rnd() * 0.6); q.size = (o.size ?? 0.07) * (0.6 + rnd() * 0.8); q.g = o.g ?? 14;
      partMesh.setColorAt(idx, _c.set(col));
    }
    partMesh.instanceColor.needsUpdate = true;
  }
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x9ffcff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  const ringGeo = new THREE.CylinderGeometry(1, 1, 1.4, 40, 1, true);
  function addRing(center, o) {
    const m = new THREE.Mesh(ringGeo, ringMat.clone()); m.position.set(center.x, 0.7, center.z); m.userData.noRaster = true; scene.add(m);
    if (o.col) m.material.color.set(o.col);
    FX.rings.push({ c: center.clone(), r: o.r0 ?? 0.5, speed: o.speed ?? 10, max: o.max ?? 16, dmg: o.dmg ?? 0, push: o.push ?? 0, hit: false, mesh: m });
  }
  const decalGeo = new THREE.CircleGeometry(1, 20); decalGeo.rotateX(-Math.PI / 2);
  function addSpike(p, delay, dmg) {
    const dec = new THREE.Mesh(decalGeo, new THREE.MeshBasicMaterial({ color: 0xff9a3c, transparent: true, opacity: 0, depthWrite: false })); dec.position.set(p.x, 0.04, p.z); dec.scale.setScalar(1.1); dec.userData.noRaster = true; scene.add(dec);
    const sp = J(scene, p.x, -2.4, p.z); P(sp, G.cone4, glassMat, 0, 1.2, 0, 0.55, 2.6, 0.55, 0, rnd() * 3, 0); P(sp, G.cone4, glassMat, 0.4, 0.8, 0.2, 0.3, 1.6, 0.3, 0.3, 0, -0.3);
    FX.spikes.push({ p: p.clone(), t: -delay, dmg, hit: false, dec, sp });
  }
  function addShot(from, dir) {
    const m = J(scene, from.x, from.y, from.z); P(m, G.oct, M(0xb8fff7, { em: 0x5ff5e5, ei: 2 }), 0, 0, 0, 0.12, 0.12, 0.38);
    m.lookAt(from.clone().add(dir));
    FX.shots.push({ p: from.clone(), v: dir.clone().multiplyScalar(15), life: 2.5, m });
  }
  // Impact flash: camera-facing additive glow that pops on contact (pool, no allocation per hit).
  const glowTex = (() => {
    const n = 64, d = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const dx = (x + 0.5) / n * 2 - 1, dy = (y + 0.5) / n * 2 - 1, r = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
      const star = Math.pow(Math.abs(Math.cos(ang * 2)), 18) * Math.max(0, 1 - r) * 0.8; // 4-point glint
      const v = clamp(Math.pow(Math.max(0, 1 - r), 2.2) + star, 0, 1) * 255, i = (y * n + x) * 4;
      d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = v;
    }
    const t = new THREE.DataTexture(d, n, n); t.needsUpdate = true; return t;
  })();
  const flashes = [];
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    m.visible = false; m.userData.noRaster = true; m.renderOrder = 10; scene.add(m); flashes.push({ m, t: 1, s: 1 });
  }
  let flashIdx = 0;
  function impact(p, col, s = 1) { const F = flashes[flashIdx++ % flashes.length]; F.t = 0; F.s = s; F.m.position.copy(p); F.m.material.color.set(col); F.m.visible = true; F.m.rotation.z = rnd() * TAU; }
  // Weapon trails: ribbon between two markers on the weapon, sampled each simulated frame, fading from the tip.
  const TRAIL_N = 18;
  function makeTrail(col, strength = 1) {
    const geo = new THREE.BufferGeometry(), pos = new Float32Array(TRAIL_N * 6), cl = new Float32Array(TRAIL_N * 8), idx = [];
    for (let i = 0; i < TRAIL_N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(cl, 4)); geo.setIndex(idx);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }));
    m.frustumCulled = false; m.userData.noRaster = true; m.renderOrder = 9; scene.add(m);
    return { m, pts: [], c: new THREE.Color(col), k: strength, last: null };
  }
  const _ta = new V3(), _tb = new V3();
  /** @param {object} tr trail @param {THREE.Object3D} A base marker @param {THREE.Object3D} B tip marker @param {boolean} on @param {number} dt */
  function trailStep(tr, A, B, on, dt) {
    if (on) {
      A.getWorldPosition(_ta); B.getWorldPosition(_tb);
      // fill big gaps between frames so a fast swing at low fps still draws an arc, not a jagged fan
      if (tr.last && tr.pts.length) { const n = Math.min(3, Math.floor(_tb.distanceTo(tr.last.b) / 0.35)); for (let i = 1; i <= n; i++) { const u = i / (n + 1); tr.pts.unshift({ a: tr.last.a.clone().lerp(_ta, u), b: tr.last.b.clone().lerp(_tb, u), life: 1 }); } }
      tr.pts.unshift({ a: _ta.clone(), b: _tb.clone(), life: 1 }); tr.last = tr.pts[0];
    } else tr.last = null;
    while (tr.pts.length > TRAIL_N) tr.pts.pop();
    for (const q of tr.pts) q.life -= dt * (on ? 3.2 : 7);
    while (tr.pts.length && tr.pts[tr.pts.length - 1].life <= 0) tr.pts.pop();
    const P_ = tr.m.geometry.attributes.position, C = tr.m.geometry.attributes.color, n = tr.pts.length;
    for (let i = 0; i < TRAIL_N; i++) {
      const q = tr.pts[Math.min(i, Math.max(0, n - 1))], live = i < n && q;
      if (!live) { P_.setXYZ(i * 2, 0, -50, 0); P_.setXYZ(i * 2 + 1, 0, -50, 0); C.setXYZW(i * 2, 0, 0, 0, 0); C.setXYZW(i * 2 + 1, 0, 0, 0, 0); continue; }
      const f = (1 - i / TRAIL_N) * clamp(q.life, 0, 1) * tr.k;
      P_.setXYZ(i * 2, q.a.x, q.a.y, q.a.z); P_.setXYZ(i * 2 + 1, q.b.x, q.b.y, q.b.z);
      C.setXYZW(i * 2, tr.c.r, tr.c.g, tr.c.b, f * 0.12); C.setXYZW(i * 2 + 1, tr.c.r, tr.c.g, tr.c.b, f * 0.85);
    }
    P_.needsUpdate = true; C.needsUpdate = true; tr.m.visible = n > 1;
  }
  const hitWin = (def, t) => { if (!def) return false; if (def.trail) return t >= def.trail[0] && t <= def.trail[1]; for (const h of def.hits || []) if (t >= h.t0 - 0.08 && t <= h.t1 + 0.06) return true; return false; };
  function clearFX() {
    for (const r of FX.rings) scene.remove(r.mesh); for (const s of FX.spikes) { scene.remove(s.dec); scene.remove(s.sp); } for (const s of FX.shots) scene.remove(s.m);
    for (const s of FX.pshots) scene.remove(s.m);
    FX.rings.length = FX.spikes.length = FX.shots.length = FX.pshots.length = 0;
  }

  // ------------------------------------------------------------ global feel state
  const W = { time: 0, freeze: 0, slow: 1, slowT: 0, shake: 0, flash: 0, over: null, coach: !!env.coach, assist: !!env.assist, coachHits: 0, stats: { deaths: 0, bossTries: 0, hitsLanded: 0, dmgTaken: 0 } };
  function hitstop(s) { W.freeze = Math.max(W.freeze, s); }
  function shake(a) { W.shake = Math.min(1, W.shake + a); }

  // ------------------------------------------------------------ attack definitions
  // Player. Each swing = sharp anticipation → fast strike (≤0.1s) → overshoot → recovery hold. `lunge` is eased root motion
  // [t0, t1, metres]; it is shortened near a target so the swing plants instead of sliding through the enemy.
  // blade raised across the chest, off hand braced on the flat; knees loaded to soak the blow
  const BLOCK = { rax: -1.1, rfx: -0.9, ray: 0.4, wx: -0.35, wy: 1.5, lax: -1.15, lfx: -1.25, laz: -0.35, llx: -0.3, lkx: 0.5, rlx: 0.2, rkx: 0.35, hy: -0.1, sx: 0.16, nx: -0.08 };
  const GUARD = { rax: -0.35, rfx: -0.6, wx: 0.75, lax: -0.12, lfx: -0.3, laz: 0.08, llx: -0.14, lkx: 0.24, rlx: 0.06, rkx: 0.16, hy: -0.04, sx: 0.06 };
  const PA = {
    l1: { dur: 0.62, cost: 13, cancel: 0.34, rollCancel: 0.3, whoosh: 0.13, lunge: [0.08, 0.24, 0.6], trail: [0.11, 0.3], hits: [{ t0: 0.14, t1: 0.24, range: 2.35, arc: 150, dmg: 16, poise: 9, w: 1 }],
      pose: t => kf(t, [[0, GUARD], [0.11, { sy: -1.05, sx: -0.05, raz: -1.25, rax: -1.15, rfx: -0.7, wx: -0.35, lax: -0.45, lfx: -0.7, laz: 0.2, llx: -0.35, lkx: 0.35, rlx: 0.25, rkx: 0.2, hy: -0.07 }],
        [0.2, { sy: 0.85, sx: 0.22, raz: -0.25, rax: -1.45, rfx: -0.05, wx: 0.25, lax: -0.2, lfx: -0.4, llx: -0.65, lkx: 0.6, rlx: 0.45, rkx: 0.25, hy: -0.16, nx: -0.1 }],
        [0.3, { sy: 1.15, sx: 0.28, raz: 0.1, rax: -1.05, rfx: -0.2, wx: 0.7, lax: 0.1, lfx: -0.4, llx: -0.6, lkx: 0.6, rlx: 0.45, rkx: 0.2, hy: -0.17 }],
        [0.62, { ...GUARD, sy: 0.25, sx: 0.12, hy: -0.06 }]]) },
    l2: { dur: 0.62, cost: 13, cancel: 0.34, rollCancel: 0.3, whoosh: 0.13, lunge: [0.08, 0.24, 0.6], trail: [0.11, 0.3], hits: [{ t0: 0.14, t1: 0.24, range: 2.35, arc: 150, dmg: 16, poise: 9, w: 1 }],
      pose: t => kf(t, [[0, { sy: 0.9, raz: 0.1, rax: -1.1, rfx: -0.3, wx: 0.6, hy: -0.12 }], [0.11, { sy: 0.95, sx: -0.05, raz: 0.35, rax: -1.45, rfx: -1.35, wx: 0.0, lax: -0.3, lfx: -0.6, rlx: -0.35, rkx: 0.35, llx: 0.25, hy: -0.07 }],
        [0.2, { sy: -0.95, sx: 0.22, raz: -1.35, rax: -1.15, rfx: -0.05, wx: 0.2, rlx: -0.6, rkx: 0.55, llx: 0.45, lkx: 0.2, hy: -0.16, lax: -0.1 }],
        [0.3, { sy: -1.2, sx: 0.25, raz: -1.55, rax: -0.8, rfx: -0.15, wx: 0.55, rlx: -0.55, rkx: 0.55, llx: 0.45, hy: -0.16 }],
        [0.62, { ...GUARD, sy: -0.25, sx: 0.12, hy: -0.06 }]]) },
    l3: { dur: 0.82, cost: 16, cancel: 0.52, rollCancel: 0.46, whoosh: 0.27, lunge: [0.2, 0.34, 0.95], trail: [0.25, 0.4], hits: [{ t0: 0.27, t1: 0.36, range: 2.6, arc: 70, dmg: 22, poise: 15, w: 1.4 }],
      pose: t => kf(t, [[0, { sy: -0.3, rax: -0.9, wx: 0.4, hy: -0.1 }], [0.2, { rax: -3.05, rfx: -0.5, wx: -0.4, sx: -0.35, lax: -2.5, lfx: -0.6, llx: -0.45, lkx: 0.25, rlx: 0.3, nx: 0.15 }],
        [0.26, { rax: -3.15, rfx: -0.6, wx: -0.55, sx: -0.42, hy: 0.03, lax: -2.7, lfx: -0.6, llx: -0.5, rlx: 0.35, nx: 0.15 }],
        [0.34, { rax: -0.85, rfx: 0, wx: 1.05, sx: 0.6, hx: 0.25, hy: -0.3, llx: -1.0, lkx: 1.0, rlx: 0.65, rkx: 0.3, lax: -0.6, lfx: -0.2, nx: -0.2 }],
        [0.56, { rax: -0.8, rfx: -0.05, wx: 1.1, sx: 0.56, hx: 0.22, hy: -0.28, llx: -0.95, lkx: 0.95, rlx: 0.6, rkx: 0.3, lax: -0.5, nx: -0.15 }],
        [0.82, { ...GUARD, sx: 0.15, hy: -0.08 }]]) },
    heavy: { dur: 0.86, cost: 0, cancel: 0.6, rollCancel: 0.52, whoosh: 0.03, lunge: [0, 0.14, 1.2], trail: [0.0, 0.22], hits: [{ t0: 0.06, t1: 0.18, range: 2.8, arc: 80, dmg: 30, poise: 28, w: 2 }],
      pose: t => kf(t, [[0, { rax: -3.05, rfx: -0.5, wx: -0.45, sx: -0.5, hy: -0.06, lax: -2.6, lfx: -0.5, llx: -0.6, lkx: 0.4, rlx: 0.5 }],
        [0.1, { rax: -0.7, rfx: 0, wx: 1.25, sx: 0.75, hx: 0.38, hy: -0.38, llx: -1.15, lkx: 1.15, rlx: 0.75, rkx: 0.3, lax: -0.5, nx: -0.25 }],
        [0.5, { rax: -0.68, rfx: -0.05, wx: 1.3, sx: 0.72, hx: 0.36, hy: -0.37, llx: -1.1, lkx: 1.1, rlx: 0.72, rkx: 0.3, lax: -0.45, nx: -0.2 }],
        [0.86, { ...GUARD, sx: 0.15, hy: -0.08 }]]) },
    run: { dur: 0.72, cost: 16, cancel: 0.5, rollCancel: 0.4, whoosh: 0.08, lunge: [0, 0.26, 2.6], trail: [0.06, 0.28], hits: [{ t0: 0.1, t1: 0.24, range: 2.7, arc: 50, dmg: 21, poise: 14, w: 1.4 }],
      pose: t => kf(t, [[0, { sx: 0.3, rax: -1.0, rfx: -1.4, wx: -0.2, raz: -0.2, llx: -0.6, rlx: 0.5, hy: -0.1, lax: -0.6 }],
        [0.12, { sx: 0.45, sy: 0.3, rax: -1.6, rfx: 0, wx: 0.05, raz: 0, llx: -0.9, lkx: 0.8, rlx: 0.7, rkx: 0.2, hy: -0.22, lax: 0.4 }],
        [0.38, { sx: 0.42, sy: 0.28, rax: -1.55, rfx: -0.05, wx: 0.1, llx: -0.85, lkx: 0.8, rlx: 0.65, rkx: 0.2, hy: -0.2, lax: 0.35 }],
        [0.72, { ...GUARD, sx: 0.12 }]]) },
    rollAtk: { dur: 0.56, cost: 13, cancel: 0.36, rollCancel: 0.3, whoosh: 0.09, lunge: [0, 0.18, 1.0], trail: [0.06, 0.24], hits: [{ t0: 0.1, t1: 0.2, range: 2.4, arc: 160, dmg: 15, poise: 8, w: 1 }],
      pose: t => kf(t, [[0, { sy: -1.1, raz: -1.3, rax: -0.9, wx: -0.2, hy: -0.22, sx: 0.4, llx: -0.6, lkx: 0.9, rlx: 0.3, rkx: 0.6 }],
        [0.16, { sy: 0.95, raz: -0.1, rax: -1.4, wx: 0.3, hy: -0.2, sx: 0.35, llx: -0.6, lkx: 0.8, rlx: 0.4, rkx: 0.4 }],
        [0.56, { ...GUARD, sy: 0.2, hy: -0.06 }]]) },
    crit: { dur: 1.5, cost: 0, cancel: 1.4, rollCancel: 1.25, whoosh: 0.5, trail: [0.48, 0.66], hits: [],
      pose: t => kf(t, [[0, { rax: -1.4, rfx: -1.6, wx: 0.4, sy: 0.6, hy: -0.1 }], [0.45, { rax: -2.4, rfx: -0.6, wx: -0.2, sy: 0.3, sx: -0.3 }], [0.6, { rax: -1.5, rfx: 0, wx: 0.0, sy: -0.2, sx: 0.4, hy: -0.3, llx: -1, lkx: 1, rlx: 0.6 }], [1.0, { rax: -1.5, rfx: 0, wx: 0.0, sy: -0.2, sx: 0.4, hy: -0.3, llx: -1, lkx: 1, rlx: 0.6 }], [1.3, { rax: -0.8, rfx: -0.4, wx: 0.6, sy: -0.6, hy: -0.1 }], [1.5, { ...GUARD }]]) },
  };
  const retime = (src, map) => t => { let i = 1; while (i < map.length - 1 && t > map[i][0]) i++; const [a0, s0] = map[i - 1], [a1, s1] = map[i]; return src(lerp(s0, s1, clamp((t - a0) / (a1 - a0), 0, 1))); };
  const seq = (...parts) => t => { for (let i = parts.length - 1; i >= 0; i--) if (t >= parts[i][0]) return parts[i][1](t); return parts[0][1](t); };
  // ------------------------------------------------------------ progression: attributes, weapons, lamp arts (all original)
  /** Five attributes. Why piecewise gains: early points matter a lot, points past the soft caps (40, 60, 80) buy less and less,
   *  so levels make a fight more forgiving without letting numbers replace dodging and timing. */
  const ATTRS = [
    { id: 'vig', name: '燈芯', desc: '生命上限' }, { id: 'end', name: '潮息', desc: '耐力上限' }, { id: 'str', name: '鐵骨', desc: '力量補正（沉鐘槌、燈芯長劍）' },
    { id: 'dex', name: '靈巧', desc: '技巧補正（潮鉤、鏡槍、燈芯長劍）' }, { id: 'lamp', name: '燈力', desc: '燈光上限、燈術威力、鏡槍補正' }];
  // three soft caps (40 / 60 / 80): each band gives about half of the one before, past 80 almost nothing
  const SOFT = { vig: [[40, 6], [60, 3], [80, 1.5], [99, 0.4]], end: [[40, 2], [60, 1], [80, 0.5], [99, 0.2]], lamp: [[40, 4], [60, 2], [80, 1], [99, 0.3]] };
  const soft = (v, steps) => { let s = 0, lo = 10; for (const [cap, per] of steps) { if (v <= lo) break; s += (Math.min(v, cap) - lo) * per; lo = cap; } return s; };
  const statHp = v => Math.round(120 + soft(v, SOFT.vig)), statSt = v => Math.round(100 + soft(v, SOFT.end)), statFp = v => Math.round(40 + soft(v, SOFT.lamp));
  /** Attribute → share of extra damage, same three soft caps as the stats. @param {number} v @return {number} */
  const gScale = v => v <= 40 ? (v - 10) * 0.025 : v <= 60 ? 0.75 + (v - 40) * 0.012 : v <= 80 ? 0.99 + (v - 60) * 0.005 : 1.09 + (v - 80) * 0.0015;
  const GRADE = { S: 1.2, A: 1.0, B: 0.75, C: 0.5, D: 0.25, E: 0.1 };
  const levelOf = a => a.vig + a.end + a.str + a.dex + a.lamp - 49;
  /** 潮晶 needed to go from level L to L+1. Time: O(1) */
  const levelCost = L => Math.round(300 + 60 * Math.pow(Math.max(0, L - 1), 1.3));
  const MAX_ATTR = 99;
  const atk = (o) => ({ cost: 12, cancel: 0.4, rollCancel: 0.34, ...o, hits: (o.hits || []).map(h => ({ poise: 8, w: 1, arc: 120, ...h })) });
  const CAST = { lax: -1.55, lfx: -0.25, laz: 0.15, sx: 0.12, nx: -0.05, rax: -0.3, rfx: -0.5, wx: 0.8, llx: -0.35, lkx: 0.4, rlx: 0.25, rkx: 0.2, hy: -0.08 };
  const castPose = (rel, end) => t => kf(t, [[0, GUARD], [rel - 0.18, { ...CAST, lax: -0.6, lfx: -1.4, sx: -0.15, nx: 0.1 }], [rel, CAST], [rel + 0.2, { ...CAST, lax: -1.35 }], [end, GUARD]]);
  /** Weapons: each has its own light chain, heavy, running/rolling attacks and one weapon art (戰技). Damage in hits is the
   *  base at all-10 attributes; attackPower() adds the attribute bonus. Poses reuse the tuned sword curves at new timings. */
  const WEAPONS = {
    blade: {
      name: '燈芯長劍', desc: '均衡的直劍。三段連斬，蓄力重擊。', scale: { str: 'C', dex: 'B' }, req: {}, tips: [0.25, 1.1], trail: 0xffb070,
      light: [PA.l1, PA.l2, PA.l3], heavy: PA.heavy, run: PA.run, roll: PA.rollAtk,
      art: { name: '燈焰斬', desc: '向上斜斬，劈出一道往前竄的燈焰。', fp: 14, st: 16, ...atk({ dur: 0.95, cancel: 0.7, rollCancel: 0.62, whoosh: 0.24, lunge: [0.1, 0.28, 0.8], trail: [0.2, 0.4],
        hits: [{ t0: 0.27, t1: 0.38, range: 2.6, arc: 150, dmg: 22, poise: 14, w: 1.6 }], events: [{ t: 0.33, fn: 'flameWave' }],
        pose: retime(PA.l2.pose, [[0, 0], [0.24, 0.11], [0.33, 0.2], [0.45, 0.3], [0.95, 0.62]]) }) },
    },
    hook: {
      name: '潮鉤', desc: '又短又快的鉤刃。四段快攻，重擊是原地迴旋。', scale: { dex: 'A', str: 'E' }, req: {}, tips: [0.5, 0.95], trail: 0x7ff5e6,
      light: [
        atk({ key: 'l1', dur: 0.46, cost: 9, cancel: 0.26, rollCancel: 0.22, whoosh: 0.08, lunge: [0.04, 0.17, 0.5], trail: [0.06, 0.22], hits: [{ t0: 0.09, t1: 0.17, range: 2.1, arc: 150, dmg: 10, poise: 5 }], pose: retime(PA.l1.pose, [[0, 0], [0.08, 0.11], [0.15, 0.2], [0.22, 0.3], [0.46, 0.62]]) }),
        atk({ key: 'l2', dur: 0.46, cost: 9, cancel: 0.26, rollCancel: 0.22, whoosh: 0.08, lunge: [0.04, 0.17, 0.5], trail: [0.06, 0.22], hits: [{ t0: 0.09, t1: 0.17, range: 2.1, arc: 150, dmg: 10, poise: 5 }], pose: retime(PA.l2.pose, [[0, 0], [0.08, 0.11], [0.15, 0.2], [0.22, 0.3], [0.46, 0.62]]) }),
        atk({ key: 'l1', dur: 0.44, cost: 9, cancel: 0.25, rollCancel: 0.21, whoosh: 0.07, lunge: [0.04, 0.16, 0.5], trail: [0.05, 0.21], hits: [{ t0: 0.08, t1: 0.16, range: 2.1, arc: 150, dmg: 10, poise: 5 }], pose: retime(PA.l1.pose, [[0, 0], [0.07, 0.11], [0.14, 0.2], [0.21, 0.3], [0.44, 0.62]]) }),
        atk({ key: 'rollAtk', dur: 0.7, cost: 12, cancel: 0.46, rollCancel: 0.4, whoosh: 0.12, lunge: [0.05, 0.3, 0.9], trail: [0.1, 0.36], spin: [0.1, 0.36],
          hits: [{ t0: 0.12, t1: 0.22, range: 2.3, arc: 360, dmg: 9, poise: 6 }, { t0: 0.26, t1: 0.36, range: 2.3, arc: 360, dmg: 11, poise: 8, w: 1.4 }], pose: retime(PA.rollAtk.pose, [[0, 0], [0.12, 0.08], [0.36, 0.2], [0.7, 0.56]]) }),
      ],
      heavy: atk({ key: 'rollAtk', dur: 0.78, cost: 0, cancel: 0.55, rollCancel: 0.48, whoosh: 0.06, lunge: [0, 0.2, 0.8], trail: [0.02, 0.34], spin: [0.02, 0.34], sw: 1.6,
        hits: [{ t0: 0.06, t1: 0.32, range: 2.5, arc: 360, dmg: 20, poise: 16, w: 2 }], pose: retime(PA.rollAtk.pose, [[0, 0], [0.06, 0.1], [0.34, 0.2], [0.78, 0.56]]) }),
      run: atk({ key: 'run', dur: 0.6, cost: 12, cancel: 0.4, rollCancel: 0.34, whoosh: 0.07, lunge: [0, 0.22, 2.4], trail: [0.05, 0.24], hits: [{ t0: 0.08, t1: 0.2, range: 2.3, arc: 60, dmg: 15, poise: 9 }], pose: retime(PA.run.pose, [[0, 0], [0.1, 0.12], [0.32, 0.38], [0.6, 0.72]]) }),
      roll: atk({ key: 'rollAtk', dur: 0.48, cost: 9, cancel: 0.3, rollCancel: 0.25, whoosh: 0.08, lunge: [0, 0.16, 1.0], trail: [0.05, 0.2], hits: [{ t0: 0.08, t1: 0.17, range: 2.2, arc: 160, dmg: 11, poise: 6 }], pose: retime(PA.rollAtk.pose, [[0, 0], [0.14, 0.16], [0.48, 0.56]]) }),
      art: { name: '鉤潮', desc: '貼地衝刺（衝刺中無敵），穿過去時順勢勾一刀。', fp: 10, st: 14, ...atk({ key: 'l2', dur: 0.78, cancel: 0.58, rollCancel: 0.5, whoosh: 0.26, lunge: [0, 0.3, 6.2], iframes: [0.02, 0.3], trail: [0.22, 0.4], sw: 1.4,
        hits: [{ t0: 0.24, t1: 0.36, range: 2.4, arc: 170, dmg: 24, poise: 16, w: 1.6 }],
        pose: seq([0, t => kf(t, [[0, GUARD], [0.08, { ...GUARD, hy: -0.2, sx: 0.6, hx: 0.3, llx: -0.9, lkx: 1.2, rlx: 0.5, rkx: 0.7, rax: -0.6, wx: 1.2, lax: 0.3 }], [0.22, { ...GUARD, hy: -0.22, sx: 0.62, hx: 0.3, llx: -0.9, lkx: 1.2, rlx: 0.5, rkx: 0.7, rax: -0.7, wx: 1.2, lax: 0.4 }]])],
          [0.22, retime(PA.l2.pose, [[0.22, 0.11], [0.3, 0.2], [0.4, 0.3], [0.78, 0.62]])]) }) },
    },
    maul: {
      name: '沉鐘槌', desc: '很重的鐘槌。出手慢，一下就能打歪敵人。', scale: { str: 'A', dex: 'E' }, req: { str: 14 }, tips: [0.85, 1.26], trail: 0xffc46a,
      light: [
        atk({ key: 'l3', dur: 1.1, cost: 22, cancel: 0.74, rollCancel: 0.64, whoosh: 0.36, lunge: [0.3, 0.46, 0.9], trail: [0.33, 0.5], sw: 2, hits: [{ t0: 0.38, t1: 0.48, range: 2.7, arc: 60, dmg: 32, poise: 30, w: 2.2 }], events: [{ t: 0.46, fn: 'thud' }], armor: 0.46,
          pose: retime(PA.l3.pose, [[0, 0], [0.36, 0.26], [0.46, 0.34], [0.75, 0.56], [1.1, 0.82]]) }),
        atk({ key: 'l1', dur: 1.05, cost: 22, cancel: 0.7, rollCancel: 0.6, whoosh: 0.3, lunge: [0.26, 0.42, 0.8], trail: [0.28, 0.48], sw: 2, hits: [{ t0: 0.33, t1: 0.44, range: 2.7, arc: 170, dmg: 28, poise: 26, w: 2 }], armor: 0.42,
          pose: retime(PA.l2.pose, [[0, 0], [0.3, 0.11], [0.4, 0.2], [0.52, 0.3], [1.05, 0.62]]) }),
      ],
      heavy: atk({ key: 'heavy', dur: 1.15, cost: 0, cancel: 0.82, rollCancel: 0.72, whoosh: 0.03, lunge: [0, 0.14, 1.0], trail: [0, 0.24], sw: 2.4, hits: [{ t0: 0.06, t1: 0.18, range: 2.9, arc: 80, dmg: 42, poise: 40, w: 3 }], events: [{ t: 0.12, fn: 'shock' }], armor: 0.18,
        pose: retime(PA.heavy.pose, [[0, 0], [0.1, 0.1], [0.7, 0.5], [1.15, 0.86]]) }),
      run: atk({ key: 'run', dur: 0.95, cost: 22, cancel: 0.66, rollCancel: 0.56, whoosh: 0.14, lunge: [0, 0.3, 2.4], trail: [0.12, 0.34], sw: 2, hits: [{ t0: 0.16, t1: 0.3, range: 2.8, arc: 60, dmg: 32, poise: 28, w: 2 }], pose: retime(PA.l3.pose, [[0, 0.2], [0.16, 0.3], [0.3, 0.38], [0.95, 0.82]]) }),
      roll: atk({ key: 'rollAtk', dur: 0.8, cost: 20, cancel: 0.56, rollCancel: 0.48, whoosh: 0.16, lunge: [0, 0.22, 1.0], trail: [0.14, 0.3], sw: 2, hits: [{ t0: 0.16, t1: 0.28, range: 2.6, arc: 160, dmg: 24, poise: 22, w: 2 }], pose: retime(PA.rollAtk.pose, [[0, 0], [0.24, 0.16], [0.8, 0.56]]) }),
      art: { name: '鳴鐘', desc: '把槌往地上一敲，鐘聲震開四周所有敵人。', fp: 18, st: 20, ...atk({ key: 'heavy', dur: 1.35, cancel: 1.0, rollCancel: 0.9, whoosh: 0.52, lunge: [0.5, 0.6, 0.3], trail: [0.5, 0.64], sw: 2.4,
        events: [{ t: 0.62, fn: 'bellToll' }], armor: 0.7, pose: retime(PA.l3.pose, [[0, 0], [0.5, 0.26], [0.62, 0.34], [1.0, 0.56], [1.35, 0.82]]) }) },
    },
    spear: {
      name: '鏡槍', desc: '很長的槍。直刺打得遠，重擊是大橫掃。', scale: { dex: 'B', lamp: 'C' }, req: { dex: 12 }, tips: [1.0, 1.9], trail: 0xd9fffb,
      light: [
        atk({ key: 'run', dur: 0.58, cost: 12, cancel: 0.34, rollCancel: 0.3, whoosh: 0.09, lunge: [0.06, 0.18, 0.5], trail: [0.08, 0.24], hits: [{ t0: 0.12, t1: 0.2, range: 3.4, arc: 36, dmg: 14, poise: 8 }], pose: retime(PA.run.pose, [[0, 0], [0.12, 0.12], [0.3, 0.38], [0.58, 0.72]]) }),
        atk({ key: 'run', dur: 0.58, cost: 12, cancel: 0.34, rollCancel: 0.3, whoosh: 0.09, lunge: [0.06, 0.18, 0.5], trail: [0.08, 0.24], hits: [{ t0: 0.12, t1: 0.2, range: 3.4, arc: 36, dmg: 14, poise: 8 }], pose: retime(PA.run.pose, [[0, 0.02], [0.12, 0.13], [0.3, 0.4], [0.58, 0.72]]) }),
        atk({ key: 'run', dur: 0.78, cost: 15, cancel: 0.5, rollCancel: 0.42, whoosh: 0.2, lunge: [0.16, 0.32, 1.4], trail: [0.18, 0.36], hits: [{ t0: 0.22, t1: 0.32, range: 3.6, arc: 36, dmg: 20, poise: 14, w: 1.4 }], pose: retime(PA.run.pose, [[0, 0], [0.18, 0.0], [0.26, 0.12], [0.45, 0.38], [0.78, 0.72]]) }),
      ],
      heavy: atk({ key: 'l2', dur: 0.95, cost: 0, cancel: 0.66, rollCancel: 0.58, whoosh: 0.04, lunge: [0, 0.14, 0.6], trail: [0.02, 0.22], sw: 1.8, hits: [{ t0: 0.05, t1: 0.17, range: 3.3, arc: 210, dmg: 26, poise: 22, w: 2 }],
        pose: retime(PA.l2.pose, [[0, 0.11], [0.06, 0.2], [0.16, 0.3], [0.95, 0.62]]) }),
      run: atk({ key: 'run', dur: 0.76, cost: 16, cancel: 0.52, rollCancel: 0.42, whoosh: 0.08, lunge: [0, 0.28, 3.2], trail: [0.06, 0.3], hits: [{ t0: 0.1, t1: 0.26, range: 3.6, arc: 40, dmg: 22, poise: 14, w: 1.4 }], pose: PA.run.pose }),
      roll: atk({ key: 'run', dur: 0.56, cost: 12, cancel: 0.36, rollCancel: 0.3, whoosh: 0.08, lunge: [0, 0.18, 1.2], trail: [0.06, 0.24], hits: [{ t0: 0.1, t1: 0.2, range: 3.3, arc: 40, dmg: 14, poise: 8 }], pose: retime(PA.run.pose, [[0, 0], [0.1, 0.12], [0.28, 0.38], [0.56, 0.72]]) }),
      art: { name: '映刺', desc: '先往後跳開（無敵），再化成一道光往前長刺。', fp: 12, st: 16, ...atk({ key: 'run', dur: 1.1, cancel: 0.84, rollCancel: 0.76, whoosh: 0.44, lunges: [[0, 0.2, -2.2], [0.42, 0.62, 5.6]], iframes: [0, 0.22], trail: [0.42, 0.66], sw: 1.6,
        hits: [{ t0: 0.46, t1: 0.66, range: 3.6, arc: 40, dmg: 32, poise: 24, w: 2 }],
        pose: seq([0, t => kf(t, [[0, GUARD], [0.12, { ...BASE, hy: -0.12, sx: -0.3, rax: -0.6, lax: -0.6, llx: -0.7, lkx: 0.7, rlx: 0.3, rkx: 0.4, wx: 0.6 }], [0.36, { ...BASE, hy: -0.2, sx: 0.3, rax: -1.0, rfx: -1.4, wx: -0.2, llx: -0.7, lkx: 1.0, rlx: 0.4, rkx: 0.6 }]])],
          [0.36, retime(PA.run.pose, [[0.36, 0], [0.48, 0.12], [0.7, 0.38], [1.1, 0.72]])]) }) },
    },
  };
  for (const w of Object.values(WEAPONS)) w.art.key = w.art.key || 'art';
  /** Lamp arts (燈術): cast from the lantern, paid with 燈光 (FP). */
  const SPELLS = {
    bolt: { name: '燈火彈', desc: '從提燈射出一團燈火。威力看燈力。', ...atk({ key: 'cast', dur: 0.78, cancel: 0.52, rollCancel: 0.44, fp: 12, st: 10, events: [{ t: 0.32, fn: 'bolt' }], pose: castPose(0.32, 0.78) }) },
    blaze: { name: '燈刃', desc: '把燈火抹上武器，30 秒內攻擊力提高 20%。', ...atk({ key: 'cast', dur: 1.0, cancel: 0.8, rollCancel: 0.7, fp: 20, st: 8, events: [{ t: 0.5, fn: 'enchant' }], pose: castPose(0.5, 1.0) }) },
  };
  // Small-enemy stances: attack keyframes below are deltas on top of these, so a crouched crawler stays crouched mid-swing.
  const ST = {
    crawler: { hy: -0.42, hx: 1.0, sx: 0.3, nx: -1.1, llx: -1.6, lkx: 2.2, rlx: -1.6, rkx: 2.2, rax: -1.3, lax: -1.3, rfx: 0.2, lfx: 0.2 },
    ringer: { sx: 0.12, nx: 0.08, rax: -0.55, rfx: -1.1, wx: -0.5, lax: -0.35, laz: 0.25, lfx: -1.4 },
    warden: { hy: -0.05, sy: 0.2, lax: -0.55, laz: -0.1, lfx: -0.9, rax: -0.3, rfx: -0.6, wx: 0.5, llx: -0.3, lkx: 0.4, rlx: 0.25, rkx: 0.3 },
  };
  const rel = (S, F) => F.map(([t, p]) => [t, add(S, p)]);
  // Small enemies
  const EA = {
    hook: { dur: 1.55, track: [0, 0.6], whoosh: 0.72, moves: [[0.7, 0.9, 2.5]], hits: [{ t0: 0.78, t1: 0.92, range: 2.5, arc: 80, dmg: 17, poise: 1, w: 1 }],
      pose: t => kf(t, [[0, { rax: -0.4, wx: 0.6, hx: 0.3 }], [0.65, { rax: -3.0, rfx: -0.5, wx: -0.5, sx: -0.4, hx: 0.1, lax: -2.4 }], [0.82, { rax: -0.7, rfx: 0, wx: 1.2, sx: 0.7, hx: 0.4, hy: -0.2, llx: -0.8, lkx: 0.8, rlx: 0.5, lax: -0.6 }], [1.55, { rax: -0.4, wx: 0.6, hx: 0.3 }]]) },
    hook2: { dur: 2.35, track: [0, 0.6, 1.0, 1.35], whoosh: 0.72, whoosh2: 1.5, moves: [[0.7, 0.9, 2.5], [1.45, 1.65, 3]], hits: [{ t0: 0.78, t1: 0.92, range: 2.5, arc: 80, dmg: 15, poise: 1, w: 1 }, { t0: 1.55, t1: 1.7, range: 2.6, arc: 160, dmg: 15, poise: 1, w: 1 }],
      pose: t => kf(t, [[0, { rax: -0.4, wx: 0.6, hx: 0.3 }], [0.65, { rax: -3.0, rfx: -0.5, wx: -0.5, sx: -0.4, lax: -2.4 }], [0.82, { rax: -0.7, wx: 1.2, sx: 0.7, hx: 0.4, hy: -0.2, llx: -0.8, lkx: 0.8 }], [1.35, { sy: -1.1, raz: -1.4, rax: -1.0, wx: 0.2, hy: -0.1 }], [1.62, { sy: 1.0, raz: -0.2, rax: -1.4, wx: 0.2, hy: -0.15 }], [2.35, { rax: -0.4, wx: 0.6, hx: 0.3 }]]) },
    throw: { dur: 1.45, track: [0, 0.8], events: [{ t: 0.85, fn: 'shoot' }],
      pose: t => kf(t, [[0, { rax: -0.2, lax: -0.2 }], [0.75, { rax: -2.6, rfx: -1.0, sy: -0.5, sx: -0.2, lax: -0.8 }], [0.9, { rax: -1.2, rfx: 0, sy: 0.4, sx: 0.3, hy: -0.1 }], [1.45, { rax: -0.2, lax: -0.2 }]]) },
    swipe: { dur: 1.2, track: [0, 0.45], whoosh: 0.5, hits: [{ t0: 0.52, t1: 0.64, range: 2.2, arc: 140, dmg: 12, poise: 1, w: 1 }], moves: [[0.5, 0.6, 2]],
      pose: t => kf(t, [[0, { rax: -0.2 }], [0.45, { sy: -1, raz: -1.4, rax: -0.8 }], [0.62, { sy: 1, raz: -0.2, rax: -1.3 }], [1.2, { rax: -0.2 }]]) },
    // 潮爬子: coil, spring, rake with both claws
    pounce: { dur: 1.3, track: [0, 0.46], whoosh: 0.55, moves: [[0.5, 0.76, 10]], hits: [{ t0: 0.55, t1: 0.8, range: 1.5, arc: 110, dmg: 12, poise: 1, w: 1 }],
      pose: t => kf(t, rel(ST.crawler, [[0, {}], [0.46, { hy: -0.12, hx: 0.2, nx: 0.3, llx: -0.2, rlx: -0.2, lkx: 0.3, rkx: 0.3, rax: 0.5, lax: 0.5 }], [0.62, { hy: 0.32, hx: -0.5, sx: -0.25, llx: 1.2, lkx: -1.6, rlx: 1.2, rkx: -1.6, rax: -1.3, lax: -1.3, rfx: -0.4, lfx: -0.4 }],
        [0.82, { hy: 0.0, hx: -0.1, rax: 0.4, lax: 0.4 }], [1.3, {}]])) },
    // 鐘僧: lift the handbell high, hold it shaking, one toll that wakes the whole area
    toll: { dur: 2.1, track: [0, 1.3], events: [{ t: 1.25, fn: 'toll' }],
      pose: t => kf(t, rel(ST.ringer, [[0, {}], [0.5, { rax: -1.9, rfx: 0.6, wx: 0.4, sx: -0.1, nx: -0.2 }], [0.9, { rax: -2.3, rfx: 0.5, wx: 0.8, raz: -0.25, sx: -0.18, nx: -0.3 }], [1.05, { rax: -2.35, rfx: 0.4, wx: 0.5, raz: 0.15, sx: -0.18, nx: -0.3 }],
        [1.18, { rax: -2.4, rfx: 0.4, wx: 0.8, raz: -0.2, sx: -0.2, nx: -0.3, hy: 0.03 }], [1.32, { rax: -1.3, rfx: 0.2, wx: -0.5, raz: 0.3, sx: 0.22, hy: -0.06 }], [1.6, { rax: -1.6, rfx: 0.4, wx: 0.3, raz: -0.2 }], [2.1, {}]])) },
    bell: { dur: 1.3, track: [0, 0.5], whoosh: 0.55, moves: [[0.55, 0.65, 1.5]], hits: [{ t0: 0.58, t1: 0.7, range: 2.0, arc: 120, dmg: 10, poise: 1, w: 1 }],
      pose: t => kf(t, rel(ST.ringer, [[0, {}], [0.48, { sy: -0.9, raz: -1.0, rax: -0.6, rfx: 0.8 }], [0.66, { sy: 0.8, raz: 0.1, rax: -1.0, rfx: 0.6 }], [1.3, {}]])) },
    // 潮盾兵: poke from behind the shield (the shield drops while the spear is out), shove with the shield, a slow spin if you get behind it
    thrust: { dur: 1.55, track: [0, 0.6], whoosh: 0.72, moves: [[0.7, 0.85, 3]], open: 0.72, hits: [{ t0: 0.74, t1: 0.88, range: 3.3, arc: 36, dmg: 20, poise: 1, w: 1 }],
      pose: t => kf(t, rel(ST.warden, [[0, {}], [0.6, { rax: 0.5, rfx: -0.9, wx: 0.5, sy: 0.25, hy: -0.06, rlx: 0.2 }], [0.78, { rax: -1.1, rfx: 0.6, wx: 0.7, sy: -0.45, sx: 0.25, llx: -0.6, lkx: 0.5, hy: -0.12, lax: 0.35, laz: 0.35 }],
        [1.15, { rax: -1.0, rfx: 0.5, wx: 0.6, sy: -0.4, sx: 0.2, llx: -0.5, hy: -0.1, lax: 0.3, laz: 0.3 }], [1.55, {}]])) },
    bash: { dur: 1.45, track: [0, 0.55], whoosh: 0.62, moves: [[0.6, 0.76, 3.2]], open: 9, hits: [{ t0: 0.64, t1: 0.76, range: 2.1, arc: 90, dmg: 15, poise: 1, knock: true, w: 2 }],
      pose: t => kf(t, rel(ST.warden, [[0, {}], [0.55, { sy: 0.45, lax: 0.35, lfx: 0.2, hy: -0.08, rlx: 0.3 }], [0.7, { sy: -0.35, lax: -0.55, lfx: 0.5, sx: 0.2, llx: -0.6, lkx: 0.3, hy: -0.12 }], [1.0, { sy: -0.3, lax: -0.5, lfx: 0.45, sx: 0.15, llx: -0.5 }], [1.45, {}]])) },
    spin: { dur: 2.0, track: [0, 0.2], whoosh: 1.0, spin: [0.85, 1.25], open: 0, hits: [{ t0: 0.95, t1: 1.25, range: 2.8, arc: 360, dmg: 17, poise: 1, w: 2 }],
      pose: t => kf(t, rel(ST.warden, [[0, {}], [0.8, { sy: 0.9, rax: -1.2, raz: -0.9, wx: 1.0, hy: -0.15, llx: -0.4, rlx: 0.4 }], [1.2, { sy: -0.9, rax: -1.4, raz: 0.3, wx: 1.1, hy: -0.15 }], [2.0, {}]])) },
  };
  // Boss. Times are in "boss seconds"; phase 2 runs them faster.
  const BA = {
    sweep: { dur: 2.2, track: [0, 0.78], whoosh: 0.95, moves: [[0.92, 1.18, 3.2]], hits: [{ t0: 1.0, t1: 1.22, range: 5.4, arc: 210, dmg: 26, poise: 1, w: 2 }],
      pose: t => kf(t, [[0, {}], [0.85, { byaw: -1.0, raz: -1.3, rax: -1.2, rfx: -0.2, awx: 1.4, by: -0.2 }], [1.1, { byaw: 1.1, raz: -0.1, rax: -1.5, rfx: -0.1, awx: 1.5, by: -0.35, bx: 0.35 }], [1.4, { byaw: 1.3, raz: 0.2, rax: -1.2, awx: 1.3, by: -0.3 }], [2.2, {}]]) },
    slam: { dur: 2.55, track: [0, 1.1], whoosh: 1.24, moves: [[1.2, 1.36, 3]], hits: [{ t0: 1.32, t1: 1.44, range: 5.9, arc: 46, dmg: 36, poise: 1, knock: true, w: 3 }], events: [{ t: 1.38, fn: 'slamImpact' }],
      pose: t => kf(t, [[0, {}], [0.7, { rax: -2.9, rfx: -0.7, awx: 0.2, bx: -0.25, by: 0.2, hx: -0.3 }], [1.22, { rax: -3.15, rfx: -0.8, awx: 0.0, bx: -0.35, by: 0.3, hx: -0.4 }], [1.38, { rax: -1.0, rfx: 0, awx: 1.4, bx: 0.6, by: -0.5, hx: 0.3 }], [1.9, { rax: -1.0, rfx: 0, awx: 1.4, bx: 0.55, by: -0.45 }], [2.55, {}]]) },
    leap: { dur: 2.7, track: [0, 0.62], events: [{ t: 0.66, fn: 'leapStart' }, { t: 1.36, fn: 'leapLand' }], hits: [],
      pose: t => kf(t, [[0, {}], [0.62, { by: -0.8, bx: 0.4, rax: -0.3, lax: -0.3, lx: 0.4 }], [0.9, { by: 0.4, bx: -0.2, rax: -2.6, lax: -2.6, lfx: -0.4, rfx: -0.4, lx: -0.3 }], [1.36, { by: -0.9, bx: 0.75, rax: -1.2, lax: -1.2, rfx: 0, lfx: 0, awx: 1.3 }], [2.0, { by: -0.8, bx: 0.7, rax: -1.2, lax: -1.2, awx: 1.3 }], [2.7, {}]]) },
    lash: { dur: 2.0, track: [0, 0.55], whoosh: 0.58, moves: [[0.55, 0.95, 11]], hits: [{ t0: 0.6, t1: 0.95, range: 4.2, arc: 120, dmg: 22, poise: 1, w: 2 }],
      pose: t => kf(t, [[0, {}], [0.5, { rax: 0.4, rfx: -1.2, byaw: -0.6, by: -0.3, bx: 0.3 }], [0.75, { rax: -1.6, rfx: 0, awx: 1.6, byaw: 0.3, bx: 0.5, by: -0.4 }], [1.2, { rax: -1.5, awx: 1.5, byaw: 0.3, bx: 0.45 }], [2.0, {}]]) },
    combo: { dur: 3.0, track: [0, 0.7, 1.25, 1.55], whoosh: 0.92, whoosh2: 1.68, moves: [[0.9, 1.15, 2.5], [1.65, 1.9, 2.5]], hits: [{ t0: 0.98, t1: 1.18, range: 5.2, arc: 200, dmg: 22, poise: 1, w: 2 }, { t0: 1.75, t1: 1.95, range: 5.2, arc: 200, dmg: 24, poise: 1, w: 2 }],
      pose: t => kf(t, [[0, {}], [0.8, { byaw: -1.0, raz: -1.3, rax: -1.2, awx: 1.4, by: -0.2 }], [1.08, { byaw: 1.1, raz: -0.1, rax: -1.5, awx: 1.5, by: -0.35, bx: 0.3 }], [1.55, { byaw: 1.25, raz: 0.3, rax: -1.4, awx: 1.4, by: -0.2 }], [1.85, { byaw: -1.1, raz: -1.4, rax: -1.3, awx: 1.5, by: -0.35, bx: 0.3 }], [3.0, {}]]) },
    claw: { dur: 1.5, track: [0, 0.38], whoosh: 0.42, moves: [[0.4, 0.56, 6]], hits: [{ t0: 0.46, t1: 0.6, range: 4.3, arc: 60, dmg: 17, poise: 1, w: 1.5 }],
      pose: t => kf(t, [[0, {}], [0.36, { lax: 0.3, lfx: -1.4, claw: 0.7, byaw: 0.5, by: -0.2 }], [0.55, { lax: -1.65, lfx: 0, claw: 0.05, byaw: -0.3, bx: 0.45, by: -0.35 }], [1.5, {}]]) },
    toll: { dur: 3.1, track: [0, 0.4], events: [{ t: 0.95, fn: 'toll' }, { t: 1.75, fn: 'toll' }], hits: [{ t0: 0.95, t1: 1.05, range: 3.4, arc: 360, dmg: 18, poise: 1, w: 2 }],
      pose: t => kf(t, [[0, {}], [0.8, { by: 0.4, bx: -0.45, raz: -1.2, rax: -0.6, laz: 1.2, lax: -0.6, hx: -0.5 }], [0.95, { by: -0.2, bx: 0.15, raz: -0.9, laz: 0.9, bell: 0.3 }], [1.2, { by: 0.2, bx: -0.3, raz: -1.1, laz: 1.1, bell: -0.25 }], [1.75, { by: -0.25, bx: 0.15, bell: 0.3, raz: -0.9, laz: 0.9 }], [2.1, { bell: -0.15 }], [3.1, {}]]) },
    rupture: { dur: 2.5, track: [0, 0.8], events: [{ t: 0.92, fn: 'rupture' }],
      pose: t => kf(t, [[0, {}], [0.8, { lax: -2.8, lfx: -0.4, claw: 0.6, bx: -0.2, by: 0.2 }], [0.95, { lax: -0.9, lfx: 0, claw: 0.1, bx: 0.85, by: -0.6 }], [1.8, { lax: -0.9, bx: 0.8, by: -0.55 }], [2.5, {}]]) },
  };
  BA.slam2 = { ...BA.slam, dur: 3.5, track: [0, 1.1, 1.75, 2.05], whoosh2: 2.15, moves: [[1.2, 1.36, 3], [2.1, 2.35, 3]],
    hits: [BA.slam.hits[0], { t0: 2.2, t1: 2.42, range: 5.4, arc: 210, dmg: 24, poise: 1, w: 2 }],
    pose: t => (t < 1.9 ? BA.slam.pose(t) : kf(t, [[1.9, { rax: -1.0, rfx: 0, awx: 1.4, bx: 0.55, by: -0.45 }], [2.1, { byaw: -1.1, raz: -1.3, rax: -1.2, awx: 1.4, by: -0.3 }], [2.35, { byaw: 1.2, raz: -0.1, rax: -1.5, awx: 1.5, by: -0.35, bx: 0.3 }], [3.5, {}]])) };


  // ------------------------------------------------------------ humanoid bosses (鏡裔 伊蕾 · 葬潮騎士 歐德林 · 初燈 赫爾)
  /** Re-time a source pose curve: boss time → source time, piecewise-linear. Why: reuse polished swings with longer, readable wind-ups. */
  const H = (o) => ({ poise: 1, w: 1, arc: 120, ...o });
  /** Recolor a rig's per-entity materials by original hex. map: { hex: [color, emissive?, props?] } */
  function tint(rig, map) {
    for (const m of rig.mats) { const n = map[m.color.getHex()]; if (!n) continue; m.color.setHex(n[0]); if (n[1] !== undefined && m.emissive) m.emissive.setHex(n[1]); if (n[2]) Object.assign(m, n[2]); m.userData.e0 = undefined; }
  }
  function makeDuelist(o) {
    const rig = humanoid({ kind: o.rigKind });
    tint(rig, o.tint); if (o.extra) o.extra(rig);
    rig.mats = []; rig.root.traverse(m => { if (m.isMesh && m.material !== glassMat) { if (!rig.mats.includes(m.material)) rig.mats.push(m.material); } });
    rig.root.scale.setScalar(o.scale); scene.add(rig.root);
    const s = o.scale;
    const b = { kind: 'boss', type: 'duel', rig, pos: new V3(), yaw: 0, r: 0.42 * s, hitY: 1.25 * s, lockY: 1.35 * s, critY: 1.1 * s, pose: { ...BASE }, hitSet: new Set(), impulse: new V3(),
      defeated: false, react: 0, jit: 0, flash: 0, walkPh: 0, mv: 0, upd: updateDuel, trail: makeTrail(o.trailCol, 1), ...o };
    b.homeYaw = o.homeYaw; b.thinkR = o.think; bosses.push(b); resetBoss(b); return b;
  }
  const ILEI_STANCE = { rax: -0.5, rfx: -0.9, wx: 0.2, wy: 0.3, lax: 0.25, laz: 0.35, lfx: -0.4, llx: -0.25, lkx: 0.35, rlx: 0.2, rkx: 0.2, hy: -0.06, sy: 0.25, nx: -0.05 };
  const ilei = makeDuelist({
    id: 'ilei', name: '鏡裔 ‧ 伊蕾', rigKind: 'player', scale: 1.28, home: new V3(-63, 0, -160), homeYaw: Math.PI / 2, maxHp: 760, maxPoise: 70, shards: 2500,
    trailCol: 0xb9fff6, stance: ILEI_STANCE, run: 5.2, walk: 1.6, close: 3.4, think: [0.35, 0.8], p2think: [0.15, 0.5], p2speed: 1.12, evade: 0.45, ringCol: 0x9ffcff,
    tint: { 0x25252a: [0xb8c4c3], 0x4a201c: [0x245a5e], 0x4b4f55: [0xdfeaea, undefined, { metalness: 0.95, roughness: 0.1 }], 0x34373c: [0x91a6a8], 0x2b211b: [0x55666a], 0x8a6a3a: [0xc9ece6, 0x1f4d48],
      0x1d1d21: [0xd9e4e2], 0xffb35a: [0xb9fff6, 0x4fe6d6], 0x8f979c: [0xeefcff, 0x234a48, { metalness: 0.95, roughness: 0.08 }], 0xffb070: [0xcffffa, 0x6ff5ff] },
    extra(r) { r.halo = J(r.head, 0, 0.2, -0.14); const sh = M(0xd9fffb, { em: 0x4fe6d6, ei: 1.6, rough: 0.1, clone: true }); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; P(r.halo, G.cone4, sh, Math.cos(a) * 0.32, Math.sin(a) * 0.32, 0, 0.03, 0.18, 0.012, 0, 0, a - Math.PI / 2); } },
    atks: {
      slash: { dur: 1.15, track: [0, 0.45], whoosh: 0.5, moves: [[0.48, 0.62, 2.6]], hits: [H({ t0: 0.53, t1: 0.62, range: 3.0, arc: 150, dmg: 18 })], pose: retime(PA.l1.pose, [[0, 0], [0.5, 0.11], [0.6, 0.2], [0.7, 0.3], [1.15, 0.62]]) },
      twin: { dur: 1.85, track: [0, 0.42, 0.62, 0.8], whoosh: 0.46, whoosh2: 0.86, moves: [[0.45, 0.58, 2], [0.85, 0.98, 2.4]], hits: [H({ t0: 0.48, t1: 0.57, range: 3.0, arc: 150, dmg: 16 }), H({ t0: 0.88, t1: 0.97, range: 3.0, arc: 150, dmg: 16 })],
        pose: seq([0, retime(PA.l1.pose, [[0, 0], [0.45, 0.11], [0.55, 0.2], [0.65, 0.3]])], [0.65, retime(PA.l2.pose, [[0.65, 0], [0.85, 0.11], [0.95, 0.2], [1.05, 0.3], [1.85, 0.62]])]) },
      thrust: { dur: 1.45, track: [0, 0.55], whoosh: 0.64, moves: [[0.62, 0.82, 9]], hits: [H({ t0: 0.66, t1: 0.84, range: 2.6, arc: 50, dmg: 24, w: 1.5 })], pose: retime(PA.run.pose, [[0, 0], [0.62, 0.0], [0.74, 0.12], [0.95, 0.38], [1.45, 0.72]]) },
      overhead: { dur: 1.55, track: [0, 0.62], whoosh: 0.72, moves: [[0.7, 0.82, 2]], events: [{ t: 0.8, fn: 'shardLine' }], hits: [H({ t0: 0.76, t1: 0.86, range: 3.2, arc: 70, dmg: 26, w: 2 })], pose: retime(PA.l3.pose, [[0, 0], [0.7, 0.26], [0.8, 0.34], [1.0, 0.56], [1.55, 0.82]]) },
      fan: { dur: 1.45, track: [0, 0.8], events: [{ t: 0.85, fn: 'fan' }], pose: EA.throw.pose },
      blink: { dur: 1.55, p2: true, track: [0.42, 0.7], whoosh: 0.86, moves: [[0.86, 0.96, 2]], events: [{ t: 0.4, fn: 'blink' }], hits: [H({ t0: 0.88, t1: 0.97, range: 3.0, arc: 160, dmg: 20 })],
        pose: seq([0, t => kf(t, [[0, ILEI_STANCE], [0.38, { ...ILEI_STANCE, hy: -0.35, llx: -1, lkx: 1.6, rlx: 0.6, rkx: 1, sx: 0.5 }]])], [0.4, retime(PA.l1.pose, [[0.4, 0], [0.84, 0.11], [0.92, 0.2], [1.0, 0.3], [1.55, 0.62]])]) },
      spin: { dur: 1.3, p2: true, track: [0, 0.4], whoosh: 0.56, hits: [H({ t0: 0.56, t1: 0.68, range: 3.3, arc: 360, dmg: 20, w: 1.5 })], pose: retime(PA.rollAtk.pose, [[0, 0], [0.5, 0], [0.64, 0.16], [1.3, 0.56]]) },
    },
    pick(d, b) { const p2 = b.phase === 2; return d < 4 ? (p2 ? ['twin', 'spin', 'blink', 'slash', 'overhead'] : ['slash', 'twin', 'overhead', 'slash']) : d < 9 ? (p2 ? ['thrust', 'blink', 'fan', 'overhead'] : ['thrust', 'fan', 'thrust']) : (p2 ? ['blink', 'fan', 'thrust'] : ['fan', 'thrust']); },
  });
  const ODRIN_STANCE = { hx: 0.3, sx: 0.25, rax: -0.35, wx: 0.6, lax: -0.15, laz: 0.2, llx: -0.2, lkx: 0.35, rlx: 0.15, rkx: 0.25, hy: -0.05 };
  const odrin = makeDuelist({
    id: 'odrin', name: '葬潮騎士 ‧ 歐德林', rigKind: 'husk', scale: 1.9, home: new V3(48.5, 0, -215), homeYaw: -Math.PI / 2, maxHp: 1100, maxPoise: 120, shards: 3200,
    trailCol: 0x8fe8dc, stance: ODRIN_STANCE, run: 3.0, walk: 1.2, close: 4.6, think: [0.6, 1.2], p2think: [0.3, 0.8], p2speed: 1.1, evade: 0, ringCol: 0x8fe8dc,
    tint: { 0x5b5e56: [0x34403b, undefined, { metalness: 0.45, roughness: 0.55 }], 0x9a9282: [0x6f7c70], 0x34302b: [0x1b2224], 0x4a3d34: [0x27312d], 0x9ffff2: [0x9fe9ff, 0x4fc8ff], 0x3a2e24: [0x241e1a], 0x5e3422: [0x4b5b53, undefined, { metalness: 0.5 }] },
    extra(r) {
      const helm = J(r.head, 0, 0.2, 0.0); helm.rotation.x = Math.PI; bell(helm, 0.36, M(0x3c5f52, { rough: 0.45, metal: 0.6, smooth: true, clone: true }));
      const plate = M(0x3b4744, { rough: 0.45, metal: 0.6, smooth: true, clone: true });
      for (const [A, sgn] of [[r.R, -1], [r.L, 1]]) { P(A.sh, SPH, plate, 0.04 * sgn, 0.05, 0, 0.13, 0.08, 0.13); P(A.sh, G.box, plate, 0.08 * sgn, 0.0, 0, 0.04, 0.16, 0.2, 0, 0, 0.5 * sgn); }
      P(r.spine, TC(0.2, 0.17, 10), plate, 0, 0.42, 0.02, 1, 0.26, 0.75);
    },
    atks: {
      reap: { dur: 1.9, track: [0, 0.78], whoosh: 0.92, moves: [[0.9, 1.05, 3]], hits: [H({ t0: 0.94, t1: 1.08, range: 4.6, arc: 110, dmg: 30, w: 2 })], pose: retime(EA.hook.pose, [[0, 0], [0.85, 0.65], [1.02, 0.82], [1.9, 1.55]]) },
      reap2: { dur: 2.7, track: [0, 0.78, 1.2, 1.45], whoosh: 0.92, whoosh2: 1.62, moves: [[0.9, 1.05, 3], [1.6, 1.78, 3.4]], hits: [H({ t0: 0.94, t1: 1.08, range: 4.6, arc: 110, dmg: 26, w: 2 }), H({ t0: 1.66, t1: 1.8, range: 4.7, arc: 180, dmg: 26, w: 2 })],
        pose: retime(EA.hook2.pose, [[0, 0], [0.85, 0.65], [1.02, 0.82], [1.45, 1.35], [1.72, 1.62], [2.7, 2.35]]) },
      slam: { dur: 2.3, track: [0, 0.9], whoosh: 1.04, moves: [[1.0, 1.12, 2.4]], events: [{ t: 1.12, fn: 'quake' }], hits: [H({ t0: 1.08, t1: 1.2, range: 4.4, arc: 60, dmg: 38, knock: true, w: 3 })], pose: retime(PA.l3.pose, [[0, 0], [1.0, 0.26], [1.12, 0.34], [1.6, 0.56], [2.3, 0.82]]) },
      charge: { dur: 2.1, track: [0, 0.7], whoosh: 0.82, moves: [[0.8, 1.3, 12]], hits: [H({ t0: 0.85, t1: 1.3, range: 3.2, arc: 70, dmg: 30, knock: true, w: 2.5 })], pose: retime(PA.run.pose, [[0, 0], [0.8, 0], [0.95, 0.12], [1.45, 0.38], [2.1, 0.72]]) },
      toll: { dur: 2.4, p2: true, track: [0, 0.4], events: [{ t: 0.95, fn: 'toll' }, { t: 1.55, fn: 'toll' }],
        pose: t => kf(t, [[0, ODRIN_STANCE], [0.8, { hy: -0.1, sx: -0.35, nx: -0.4, rax: -2.6, rfx: -0.5, lax: -2.6, lfx: -0.5, wx: -0.4 }], [0.95, { hy: -0.25, sx: 0.4, nx: 0.3, rax: -0.6, lax: -0.6, wx: 1.1, llx: -0.6, lkx: 0.8 }], [1.45, { hy: -0.1, sx: -0.3, rax: -2.4, lax: -2.4, wx: -0.4 }], [1.55, { hy: -0.25, sx: 0.4, rax: -0.6, lax: -0.6, wx: 1.1 }], [2.4, ODRIN_STANCE]]) },
      graves: { dur: 2.2, p2: true, track: [0, 0.7], events: [{ t: 0.8, fn: 'graves' }],
        pose: t => kf(t, [[0, ODRIN_STANCE], [0.7, { hy: -0.05, sx: -0.2, rax: -2.8, wx: -0.6, lax: -0.6 }], [0.85, { hy: -0.45, sx: 0.6, hx: 0.4, rax: -0.4, wx: 1.6, llx: -1, lkx: 1.3, rlx: 0.6 }], [1.6, { hy: -0.4, sx: 0.55, rax: -0.4, wx: 1.6, llx: -1, lkx: 1.3 }], [2.2, ODRIN_STANCE]]) },
    },
    pick(d, b) { const p2 = b.phase === 2; return d < 5.5 ? (p2 ? ['reap2', 'slam', 'toll', 'graves', 'reap'] : ['reap', 'reap2', 'slam', 'reap']) : (p2 ? ['charge', 'graves', 'charge'] : ['charge', 'slam']); },
  });
  const HEL_STANCE = { rax: -0.4, rfx: -0.55, wx: 0.8, lax: -0.2, lfx: -0.4, laz: 0.1, llx: -0.2, lkx: 0.3, rlx: 0.1, rkx: 0.2, hy: -0.05, sx: 0.08 };
  const hel = makeDuelist({
    id: 'hel', name: '初燈 ‧ 赫爾', rigKind: 'player', scale: 1.6, home: new V3(8, 0, -259), homeYaw: 0, maxHp: 1200, maxPoise: 120, shards: 6000,
    trailCol: 0xff8a3d, stance: HEL_STANCE, run: 4.2, walk: 1.4, close: 3.9, think: [0.8, 1.4], p2think: [0.5, 0.95], p2speed: 1.1, evade: 0.2, ringCol: 0xff9a4a,
    tint: { 0x25252a: [0x141214], 0x4a201c: [0x6a1c0c], 0x4b4f55: [0x2a2622, undefined, { metalness: 0.7 }], 0x34373c: [0x1b1816], 0x2b211b: [0x231a14], 0x8a6a3a: [0xc8962e, 0x2a1400, { metalness: 0.85 }],
      0x1d1d21: [0x0e0c0c], 0xffb35a: [0xffc070, 0xff6a10, { emissiveIntensity: 4 }], 0x8f979c: [0x55504a], 0xffb070: [0xffc090, 0xff5a10, { emissiveIntensity: 2 }] },
    extra(r) {
      r.halo = J(r.head, 0, 0.23, -0.05); const fl = M(0xffd27a, { em: 0xff7a1f, ei: 3, clone: true });
      for (let i = 0; i < 7; i++) { const a = Math.PI * 0.15 + i / 6 * Math.PI * 0.7; P(r.halo, G.cone4, fl, Math.cos(a) * 0.16, Math.sin(a) * 0.12, 0, 0.025, 0.16 + (i % 2) * 0.08, 0.025, 0, 0, a - Math.PI / 2); }
      const l = new THREE.PointLight(0xff7a2a, 6, 9, 1.8); l.position.set(0, -0.17, 0); r.lantern.add(l); r.lanternLight = l;
    },
    atks: {
      slash: { dur: 1.1, track: [0, 0.42], whoosh: 0.48, moves: [[0.46, 0.6, 2.8]], hits: [H({ t0: 0.5, t1: 0.6, range: 3.6, arc: 150, dmg: 22, w: 1.5 })], pose: retime(PA.l1.pose, [[0, 0], [0.48, 0.11], [0.57, 0.2], [0.66, 0.3], [1.1, 0.62]]) },
      twin: { dur: 1.8, track: [0, 0.4, 0.62, 0.78], whoosh: 0.44, whoosh2: 0.86, moves: [[0.44, 0.57, 2.2], [0.85, 0.98, 2.6]], hits: [H({ t0: 0.47, t1: 0.56, range: 3.6, arc: 150, dmg: 18, w: 1.5 }), H({ t0: 0.88, t1: 0.97, range: 3.6, arc: 150, dmg: 18, w: 1.5 })],
        pose: seq([0, retime(PA.l1.pose, [[0, 0], [0.44, 0.11], [0.53, 0.2], [0.64, 0.3]])], [0.64, retime(PA.l2.pose, [[0.64, 0], [0.85, 0.11], [0.94, 0.2], [1.04, 0.3], [1.8, 0.62]])]) },
      overhead: { dur: 1.7, track: [0, 0.68], whoosh: 0.78, moves: [[0.76, 0.88, 2.4]], events: [{ t: 0.86, fn: 'quake' }], hits: [H({ t0: 0.82, t1: 0.92, range: 3.9, arc: 70, dmg: 30, knock: true, w: 3 })], pose: retime(PA.heavy.pose, [[0, 0], [0.78, 0], [0.88, 0.1], [1.3, 0.5], [1.7, 0.86]]) },
      thrust: { dur: 1.5, track: [0, 0.6], whoosh: 0.66, moves: [[0.66, 0.88, 10]], hits: [H({ t0: 0.7, t1: 0.9, range: 3.2, arc: 50, dmg: 26, w: 2 })], pose: retime(PA.run.pose, [[0, 0], [0.66, 0], [0.78, 0.12], [1.0, 0.38], [1.5, 0.72]]) },
      leap: { dur: 2.2, track: [0, 0.55], events: [{ t: 0.6, fn: 'leapStart' }, { t: 1.2, fn: 'leapLand' }],
        pose: t => kf(t, [[0, HEL_STANCE], [0.55, { hy: -0.4, sx: 0.5, llx: -1.1, lkx: 1.7, rlx: 0.7, rkx: 1.1, rax: -0.5, wx: 0.4, lax: 0.4 }], [0.85, { rax: -3.05, rfx: -0.5, wx: -0.45, sx: -0.5, lax: -2.6, llx: -0.6, lkx: 0.8, rlx: 0.5 }],
          [1.2, { rax: -0.7, wx: 1.25, sx: 0.75, hx: 0.38, hy: -0.38, llx: -1.15, lkx: 1.15, rlx: 0.75, lax: -0.5 }], [1.7, { rax: -0.7, wx: 1.25, sx: 0.7, hy: -0.36, llx: -1.1, lkx: 1.1 }], [2.2, HEL_STANCE]]) },
      lantern: { dur: 2.4, track: [0, 0.5], events: [{ t: 0.45, fn: 'flareCue' }, { t: 1.05, fn: 'flare' }],
        pose: t => kf(t, [[0, HEL_STANCE], [0.9, { lax: -2.9, lfx: -0.2, laz: 0.2, sx: -0.3, nx: -0.3, rax: -0.2, wx: 1.2, hy: -0.05 }], [1.1, { lax: -1.2, lfx: 0, sx: 0.4, nx: 0.2, rax: -0.3, wx: 1.2, hy: -0.3, llx: -0.8, lkx: 1 }], [1.8, { lax: -1.2, sx: 0.35, hy: -0.28, llx: -0.8, lkx: 1 }], [2.4, HEL_STANCE]]) },
      combo3: { dur: 2.6, p2: true, track: [0, 0.38, 0.6, 0.78, 1.05, 1.25], whoosh: 0.42, whoosh2: 0.84, moves: [[0.42, 0.54, 2.2], [0.84, 0.96, 2.4], [1.36, 1.48, 3]],
        hits: [H({ t0: 0.45, t1: 0.54, range: 3.6, arc: 150, dmg: 20, w: 1.5 }), H({ t0: 0.86, t1: 0.95, range: 3.6, arc: 150, dmg: 20, w: 1.5 }), H({ t0: 1.42, t1: 1.52, range: 4.0, arc: 70, dmg: 32, knock: true, w: 3 })], events: [{ t: 1.46, fn: 'quake' }],
        pose: seq([0, retime(PA.l1.pose, [[0, 0], [0.42, 0.11], [0.5, 0.2], [0.62, 0.3]])], [0.62, retime(PA.l2.pose, [[0.62, 0], [0.82, 0.11], [0.92, 0.2], [1.02, 0.3]])], [1.02, retime(PA.l3.pose, [[1.02, 0], [1.34, 0.26], [1.44, 0.34], [1.8, 0.56], [2.6, 0.82]])]) },
      flameLine: { dur: 2.2, p2: true, track: [0, 0.8], events: [{ t: 0.9, fn: 'flameLine' }], pose: retime(PA.heavy.pose, [[0, 0], [0.85, 0], [0.95, 0.1], [1.6, 0.5], [2.2, 0.86]]) },
    },
    pick(d, b) { const p2 = b.phase === 2; return d < 4.5 ? (p2 ? ['combo3', 'twin', 'overhead', 'lantern', 'slash'] : ['slash', 'twin', 'overhead', 'lantern']) : d < 10 ? (p2 ? ['thrust', 'leap', 'flameLine', 'combo3'] : ['thrust', 'leap', 'slash']) : (p2 ? ['leap', 'flameLine'] : ['leap', 'thrust']); },
  });
  // v7 movesets. Holds sit just before the whoosh; links fire after a hit (branch) or inside a wind-up (feint).
  Object.assign(ilei.atks.slash, { hold: { t: 0.42, d: [0.3, 0.6], c: 0.4 }, links: [{ t: 0.68, to: 'twin', at: 0.64, c: 0.35 }, { t: 0.68, to: 'spin', at: 0.3, c: 0.45, p2: true }] });
  Object.assign(ilei.atks.overhead, { hold: { t: 0.6, d: [0.3, 0.6], c: 0.35 }, links: [{ t: 0.5, to: 'thrust', at: 0.45, c: 0.3, feint: true }] });
  Object.assign(ilei.atks.thrust, { hold: { t: 0.55, d: [0.3, 0.7], c: 0.5 } });
  Object.assign(ilei.atks.twin, { links: [{ t: 1.02, to: 'overhead', at: 0.62, c: 0.35, p2: true }] });
  ilei.atks.mirrorRain = { dur: 2.2, p2: true, track: [0, 0.6], events: [{ t: 0.7, fn: 'mirrorDrop' }, { t: 1.1, fn: 'mirrorDrop' }, { t: 1.5, fn: 'mirrorDrop' }],
    pose: t => kf(t, [[0, ILEI_STANCE], [0.6, { ...ILEI_STANCE, lax: -2.9, lfx: -0.1, laz: 0.3, sx: -0.25, nx: -0.35 }], [1.7, { ...ILEI_STANCE, lax: -2.8, lfx: -0.1, laz: 0.4, sx: -0.2, nx: -0.3 }], [2.2, ILEI_STANCE]]) };
  Object.assign(odrin.atks.reap, { hold: { t: 0.78, d: [0.3, 0.7], c: 0.45 }, links: [{ t: 1.15, to: 'slam', at: 0.55, c: 0.35 }] });
  Object.assign(odrin.atks.slam, { hold: { t: 0.9, d: [0.3, 0.6], c: 0.5 } });
  Object.assign(odrin.atks.reap2, { links: [{ t: 1.9, to: 'charge', at: 0.5, c: 0.3, far: 3 }] });
  Object.assign(odrin.atks.charge, { links: [{ t: 1.35, to: 'reap', at: 0.7, c: 0.45, p2: true }] });
  Object.assign(odrin.atks.toll, { links: [{ t: 1.7, to: 'charge', at: 0.6, c: 0.4 }] });
  odrin.atks.reap3 = { ...odrin.atks.reap2, p2: true, links: [{ t: 1.9, to: 'slam', at: 0.72, c: 1 }] }; // a three-hit string only in phase 2
  Object.assign(hel.atks.slash, { hold: { t: 0.4, d: [0.3, 0.6], c: 0.4 }, links: [{ t: 0.64, to: 'twin', at: 0.62, c: 0.3 }, { t: 0.64, to: 'thrust', at: 0.5, c: 0.3, far: 2.5 }] });
  Object.assign(hel.atks.overhead, { hold: { t: 0.66, d: [0.3, 0.75], c: 0.5 }, links: [{ t: 0.55, to: 'lantern', at: 0.3, c: 0.25, feint: true }] });
  Object.assign(hel.atks.twin, { links: [{ t: 1.02, to: 'overhead', at: 0.6, c: 0.3 }, { t: 1.02, to: 'lantern', at: 0.3, c: 0.2, p2: true }] });
  Object.assign(hel.atks.thrust, { hold: { t: 0.58, d: [0.3, 0.7], c: 0.45 } });
  hel.atks.lampRain = { dur: 2.5, p2: true, track: [0, 0.6], events: [{ t: 0.8, fn: 'emberDrop' }, { t: 1.25, fn: 'emberDrop' }, { t: 1.7, fn: 'emberDrop' }],
    pose: t => kf(t, [[0, HEL_STANCE], [0.65, { ...HEL_STANCE, lax: -3.0, lfx: -0.1, laz: 0.2, sx: -0.3, nx: -0.4 }], [1.9, { ...HEL_STANCE, lax: -2.9, lfx: -0.1, laz: 0.3, sx: -0.25, nx: -0.35 }], [2.5, HEL_STANCE]]) };
  { const p0 = ilei.pick; ilei.pick = (d, b) => (b.phase === 2 && d >= 4 ? [...p0(d, b), 'mirrorRain', 'mirrorRain'] : p0(d, b)); }
  { const p0 = odrin.pick; odrin.pick = (d, b) => (b.phase === 2 && d < 5.5 ? [...p0(d, b), 'reap3'] : p0(d, b)); }
  { const p0 = hel.pick; hel.pick = (d, b) => (b.phase === 2 && d >= 4.5 ? [...p0(d, b), 'lampRain', 'lampRain'] : p0(d, b)); }
  Object.assign(BA.sweep, { hold: { t: 0.78, d: [0.3, 0.6], c: 0.4 }, links: [{ t: 1.45, to: 'claw', at: 0.3, c: 0.35, near: 6 }] });
  Object.assign(BA.slam, { hold: { t: 1.1, d: [0.3, 0.6], c: 0.5 } });
  Object.assign(BA.lash, { links: [{ t: 1.0, to: 'sweep', at: 0.75, c: 0.3, p2: true, near: 7 }] });
  Object.assign(BA.claw, { links: [{ t: 0.75, to: 'slam', at: 0.8, c: 0.3 }] });
  // v8 強化殘影 moves: only the boosted echoes use these (`tr: true`)
  ilei.atks.mirrorStorm = { dur: 2.6, tr: true, track: [0, 0.5], events: [{ t: 0.35, fn: 'blink' }, { t: 0.8, fn: 'fan' }, { t: 1.4, fn: 'blink' }, { t: 1.85, fn: 'fan' }], pose: t => ilei.atks.mirrorRain.pose(t * 2.2 / 2.6) };
  odrin.atks.charge2 = { ...odrin.atks.charge, tr: true, links: [{ t: 1.35, to: 'slam', at: 0.55, c: 1 }] };
  odrin.atks.reap4 = { ...odrin.atks.reap2, tr: true, links: [{ t: 1.9, to: 'charge2', at: 0.5, c: 1 }] }; // reap → charge → slam, one long string
  hel.atks.pyre = { dur: 2.9, tr: true, track: [0, 0.8], events: [{ t: 0.9, fn: 'flameLine' }, { t: 1.6, fn: 'emberDrop' }, { t: 2.1, fn: 'emberDrop' }], pose: t => hel.atks.lampRain.pose(t * 2.5 / 2.9) };
  BA.tidal = { ...BA.slam, dur: 3.5, tr: true, events: [{ t: 1.38, fn: 'slamImpact' }, { t: 2.05, fn: 'tideRing' }, { t: 2.7, fn: 'tideRing' }] };
  { const p0 = ilei.pick; ilei.pick = (d, b) => (b.trial && d >= 3 ? [...p0(d, b), 'mirrorStorm'] : p0(d, b)); }
  { const p0 = odrin.pick; odrin.pick = (d, b) => (b.trial && d < 6 ? [...p0(d, b), 'reap4'] : p0(d, b)); }
  { const p0 = hel.pick; hel.pick = (d, b) => (b.trial && d >= 4 ? [...p0(d, b), 'pyre'] : p0(d, b)); }
  for (const b of [ilei, odrin, hel]) b.onReset = r => { r.rig.root.scale.setScalar(r.scale); if (r.rig.lanternLight) r.rig.lanternLight.intensity = 6; };
  addVeil(-41.5, -160, new V3(-1, 0, 0), 6.5).boss = ilei;
  addVeil(28.5, -215, new V3(1, 0, 0), 6.5).boss = odrin;
  addVeil(8, -234, new V3(0, 0, -1), 10.5).boss = hel;

  // ------------------------------------------------------------ boss movesets: delayed swings, feints, branching follow-ups
  /** Flash on the weapon: k=0 "this swing is being held", k=1 "it's coming now". Why: a delay must be readable, not a trap. */
  function glint(b, k) {
    b.rig.root.updateMatrixWorld(true);
    const p = b.rig.tipB ? b.rig.tipB.getWorldPosition(new V3()) : b.pos.clone().setY((b.hitY || 2) + 1);
    impact(p, k ? 0xffffff : 0xfff0b8, (k ? 1.2 : 2.0) * Math.min(2, b.scale || 1.6)); sfx.glint(k);
  }
  /**
   * Shared by every boss's attack state.
   * hold {t, d:[min,max], c, p2}: with chance c, freeze at the wind-up peak for a random extra beat, keep tracking, glint at the
   *   start and again just before release. links [{t, to, at, c, p2, near, far, feint}]: at time t, maybe cut into another attack
   *   at its time `at` — the same opener can end three different ways. At most two links per attack, so strings stay readable.
   * @param {object} b boss @param {number} bdt boss-clock step @param {object} table its attacks @param {number} d distance to player
   * @return {number} previous clock value for this frame's events and hit windows. Time: O(links)
   */
  function flowAtk(b, bdt, table, d) {
    const a = b.atk, prev = b.t - bdt, h = a.hold;
    if (h && !b.heldDone && (!h.p2 || b.phase === 2)) {
      if (b.holdT == null && prev < h.t && b.t >= h.t) {
        if (rnd() < Math.min(0.9, (h.c ?? 0.5) * (b.trial ? b.trial.mix : 1))) { b.holdT = h.d[0] + rnd() * (h.d[1] - h.d[0]); b.holdCue = false; b.t = h.t; glint(b, 0); W.stats.bossHolds = (W.stats.bossHolds | 0) + 1; return prev; }
        b.heldDone = true;
      } else if (b.holdT != null) {
        b.holdT -= bdt;
        if (b.holdT > 0) { b.t = h.t; if (!b.holdCue && b.holdT < 0.24) { b.holdCue = true; glint(b, 1); } return h.t; }
        b.t = h.t - b.holdT; b.holdT = null; b.heldDone = true; return h.t;
      }
    }
    if (a.links && b.linkN < 2) for (const L of a.links) {
      if (!(prev < L.t && b.t >= L.t) || (L.p2 && b.phase !== 2) || (L.near && d > L.near) || (L.far && d < L.far) || rnd() >= Math.min(1, (L.c ?? 0.5) * (b.trial ? b.trial.mix : 1))) continue;
      const over = b.t - L.t; b.atk = table[L.to]; b.atkKey = L.to; b.t = L.at + over; b.hitSet.clear(); b.linkN++; b.holdT = null; b.heldDone = false;
      if (L.feint) sfx.swing(0.5);
      W.stats.bossLinks = (W.stats.bossLinks | 0) + 1; return L.at;
    }
    return prev;
  }
  function duelEvent(b, fn) {
    const s = b.scale;
    if (fn === 'shardLine' || fn === 'flameLine') {
      const dir = new V3().subVectors(player.pos, b.pos).setY(0).normalize(), n = fn === 'flameLine' ? 10 : 6;
      for (let i = 0; i < n; i++) addSpike(b.pos.clone().addScaledVector(dir, 2.4 + i * 1.6), 0.35 + i * 0.07, fn === 'flameLine' ? 26 : 18);
      if (fn === 'flameLine') for (const sd of [-1, 1]) { const side = new V3(dir.z, 0, -dir.x); for (let i = 0; i < 4; i++) addSpike(b.pos.clone().addScaledVector(dir, 4 + i * 2.4).addScaledVector(side, sd * (1.4 + i * 0.8)), 0.7 + i * 0.09, 22); }
      sfx.slam(); shake(0.3);
    } else if (fn === 'fan') {
      b.rig.root.updateMatrixWorld(true); const from = new V3(); b.rig.R.ha.getWorldPosition(from);
      const base = new V3().subVectors(player.pos.clone().setY(1.2), from).normalize();
      for (const a of [-0.22, 0, 0.22]) addShot(from, base.clone().applyAxisAngle(new V3(0, 1, 0), a));
      sfx.throw();
    } else if (fn === 'blink') {
      burst(b.pos.clone().setY(1.4), 30, 0xb9fff6, { speed: 5, size: 0.08, life: 0.5 }); sfx.shatter();
      const side = rnd() < 0.5 ? -1 : 1, a = player.yaw + Math.PI + side * 1.0, tp = player.pos.clone().add(new V3(Math.sin(a) * 3.2, 0, Math.cos(a) * 3.2));
      if (walkSD(tp.x, tp.z) < -0.6) b.pos.copy(tp); b.yaw = yawTo(b.pos, player.pos);
      burst(b.pos.clone().setY(1.4), 30, 0xb9fff6, { speed: 5, size: 0.08, life: 0.5 });
    } else if (fn === 'quake') {
      const p = b.pos.clone().addScaledVector(fwd(b.yaw), 2.2 * s / 1.6); burst(p.clone().setY(0.3), 30, b.ringCol, { speed: 7, up: 4, size: 0.12, life: 0.6 });
      addRing(p, { r0: 0.3, speed: 8, max: 2.4 + s, dmg: 16 }); shake(0.5); sfx.slam();
    } else if (fn === 'toll') {
      sfx.toll(); shake(0.45); addRing(b.pos, { r0: 2, speed: 9.5, max: 15, dmg: 22 }); burst(b.pos.clone().setY(3.5), 22, b.ringCol, { speed: 6, size: 0.1, life: 0.8, g: 3 });
    } else if (fn === 'graves') {
      sfx.slam(); shake(0.4); const c = player.pos.clone();
      for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; addSpike(c.clone().add(new V3(Math.cos(a) * 2.3, 0, Math.sin(a) * 2.3)), 0.45, 20); }
      addSpike(c, 1.0, 24);
    } else if (fn === 'flareCue') { // v9: the lantern flares up before the blast, so the ring can be read and rolled
      if (b.rig.lanternLight) b.rig.lanternLight.intensity = 22; burst(b.pos.clone().setY(2.8 * (b.scale || 1.6) / 1.6), 26, 0xffc070, { speed: 2, up: 2, size: 0.1, life: 0.5 }); sfx.flareCue();
    } else if (fn === 'flare') {
      sfx.toll(); shake(0.6); hitstop(0.06); addRing(b.pos, { r0: 1.2, speed: 10, max: 8.5, dmg: 18 }); burst(b.pos.clone().setY(2.6), 60, 0xffb060, { speed: 10, size: 0.12, life: 0.7, g: 4 });
      if (b.rig.lanternLight) b.rig.lanternLight.intensity = 40;
    } else if (fn === 'mirrorDrop' || fn === 'emberDrop') {
      // falling shards / embers that chase the player in three waves; each lands on a marked circle 0.55s later
      const c = player.pos.clone(), n = fn === 'emberDrop' ? 3 : 2, dmg = fn === 'emberDrop' ? 20 : 16;
      addSpike(c, 0.55, dmg); for (let i = 0; i < n; i++) { const a = rnd() * TAU, r = 2 + rnd() * 1.6; addSpike(c.clone().add(new V3(Math.cos(a) * r, 0, Math.sin(a) * r)), 0.6 + i * 0.05, dmg); }
      sfx.throw(); burst(b.rig.L.ha.getWorldPosition(new V3()), 10, b.ringCol, { speed: 3, size: 0.07, life: 0.5, g: -3 });
    } else if (fn === 'leapStart') {
      b.leapFrom = b.pos.clone(); const v = player.pos.clone().sub(b.pos); const L = v.length(); if (L > 12) v.multiplyScalar(12 / L);
      b.leapTo = b.pos.clone().add(v).addScaledVector(v.clone().normalize(), -1.2); sfx.swing(2);
    } else if (fn === 'leapLand') {
      burst(b.pos.clone().setY(0.3), 40, b.ringCol, { speed: 9, up: 4, size: 0.15, life: 0.8 }); shake(0.8); sfx.slam();
      b.hitSet.clear(); runHits(b, { hits: [{ t0: 0, t1: 1, range: 3.0, arc: 360, dmg: 26, poise: 1, knock: true, w: 3 }] }, 0, 0.5, [player]);
      addRing(b.pos, { r0: 1, speed: 11, max: 6, dmg: 0 });
    }
  }
  /**
   * Humanoid boss brain: approach → strafe → pick an attack by distance; reacts to the player's swings with an occasional
   * back-step (duelists only). Phase 2 at half health: faster clock, extra moves. @param {object} b @param {number} dt
   */
  function updateDuel(b, dt) {
    const r = b.rig; b.flash -= dt; b.evadeCd -= dt;
    if (b.state === 'dormant' || !r.root.visible) {
      b.pose = mix(b.pose, { ...BASE, ...b.stance, hy: -0.08 }, Math.min(1, dt * 4)); applyHuman(r, b.pose);
      r.root.position.copy(b.pos); r.root.rotation.y = b.yaw; return;
    }
    const sp = (b.phase === 2 ? b.p2speed : 1) * trialSp(b), bdt = dt * sp; b.t += bdt;
    const d = dist2D(b.pos, player.pos), pAlive = player.state !== 'dead';
    const face = rate => { b.yaw += wrap(yawTo(b.pos, player.pos) - b.yaw) * Math.min(1, dt * rate); };
    let target = { ...BASE, ...b.stance }, moveSpd = 0;
    b.poiseT += dt; if (b.poiseT > 3) b.poise = Math.min(b.maxPoise, b.poise + 14 * dt);
    if (b.state === 'intro') {
      target = kf(b.t, [[0, { ...BASE, hy: -0.4, llx: -1.2, lkx: 2.0, rlx: 0.3, rkx: 1.5, sx: 0.5, nx: 0.4, rax: -0.2, wx: 1.4 }], [1.3, { ...BASE, hy: -0.4, llx: -1.2, lkx: 2.0, rlx: 0.3, rkx: 1.5, sx: 0.5, nx: 0.4, wx: 1.4 }], [2.0, { ...BASE, ...b.stance, sx: -0.3, nx: -0.3, rax: -2.2, wx: -0.4 }], [2.6, { ...BASE, ...b.stance }]]);
      if (b.t - bdt < 1.9 && b.t >= 1.9) { addRing(b.pos, { r0: 1.5, speed: 12, max: 12, dmg: 0 }); shake(0.3); sfx.toll(); }
      if (b.t > 2.6) { setB('idle', b); b.think = 0.4; }
    } else if (b.state === 'idle') {
      if (pAlive) {
        face(b.phase === 2 ? 5 : 3.8); b.think -= dt * (b.trial ? b.trial.think : 1); fwd(b.yaw, camF);
        if (d > b.close) { moveSpd = d > 9 ? b.run : b.run * 0.7; b.pos.addScaledVector(camF, moveSpd * sp * dt); }
        else { camR.set(camF.z, 0, -camF.x); b.pos.addScaledVector(camR, b.strafe * b.walk * dt); moveSpd = b.walk * 0.8; if (rnd() < dt * 0.5) b.strafe *= -1; }
        const ps = player.state;
        if (b.evade && b.evadeCd <= 0 && d < 3.6 && (ps === 'attack' || ps === 'heavy') && player.t < 0.12 && rnd() < b.evade) { setB('evade', b); b.evadeCd = 2.5; }
        else if (b.pendingPhase) { b.pendingPhase = false; setB('phase', b); }
        else if (b.think <= 0) {
          let pool = b.pick(d, b).filter(k => b.phase === 2 || !b.atks[k].p2), k;
          for (let i = 0; i < 4; i++) { k = pool[Math.floor(rnd() * pool.length)]; if (k !== b.last) break; }
          b.last = k; b.atk = b.atks[k]; b.atkKey = k; setB('attack', b);
        }
      }
      b.walkPh += moveSpd * dt / (0.95 * b.scale) * Math.PI;
      const k = clamp(moveSpd / 3, 0, 1); if (k > 0.05) target = mix(target, { ...gaitPose(b.walkPh, k, clamp((moveSpd - 3) / 2, 0, 1), 0, 0), rax: b.stance.rax, rfx: b.stance.rfx, wx: b.stance.wx }, Math.min(1, k * 1.4));
    } else if (b.state === 'evade') {
      const prev = b.t - bdt; fwd(b.yaw, camF); b.pos.addScaledVector(camF, -lungeD([0, 0.3, 4.2], prev, b.t));
      target = kf(b.t, [[0, { ...BASE, ...b.stance }], [0.12, { ...BASE, sx: -0.3, hy: -0.18, llx: 0.5, lkx: 0.9, rlx: -0.6, rkx: 0.3, rax: -0.6, wx: 0.3, lax: 0.5 }], [0.5, { ...BASE, ...b.stance }]]);
      if (b.t > 0.5) { setB('idle', b); b.think = 0.05; }
    } else if (b.state === 'attack') {
      const prev = flowAtk(b, bdt, b.atks, d), a = b.atk;
      if (inTrack(a.track, b.t) || b.holdT > 0) face(b.phase === 2 ? 4.2 : 3.2);
      for (const [t0, t1, m] of a.moves || []) if (b.t > t0 && prev < t1) { fwd(b.yaw, camF); const dd = m * (Math.min(b.t, t1) - Math.max(prev, t0)) / (t1 - t0); if (d > b.r + player.r + 0.4 || m > 5) b.pos.addScaledVector(camF, dd); }
      if ((a.whoosh && prev < a.whoosh && b.t >= a.whoosh) || (a.whoosh2 && prev < a.whoosh2 && b.t >= a.whoosh2)) sfx.bigSwing();
      for (const ev of a.events || []) if (prev < ev.t && b.t >= ev.t) duelEvent(b, ev.fn);
      if (b.atkKey === 'leap' && b.leapFrom && b.t > 0.6 && b.t <= 1.2 + bdt) { const u = clamp((b.t - 0.6) / 0.6, 0, 1); b.pos.lerpVectors(b.leapFrom, b.leapTo, ss(u)); b.jumpY = Math.sin(Math.PI * u) * 3.8; } else b.jumpY = 0;
      runHits(b, a, prev, b.t, [player]);
      target = { ...BASE, ...a.pose(b.t) }; if (b.holdT > 0) target.sx += Math.sin(W.time * 38) * 0.02;
      if (b.t >= a.dur) { setB('idle', b); b.leapFrom = null; const [t0, t1] = b.phase === 2 ? b.p2think : b.thinkR; b.think = t0 + rnd() * (t1 - t0); }
    } else if (b.state === 'broken') {
      target = kf(b.t, [[0, { ...BASE, sx: -0.4, hy: -0.1 }], [0.45, { ...BASE, hy: -0.48, llx: -1.3, lkx: 2.2, rlx: 0.2, rkx: 1.7, sx: 0.6, nx: 0.5, rax: 0.2, wx: 1.4, lax: 0.1 }]]);
      if (b.t > 2.8) { setB('idle', b); b.think = 0.2; }
    } else if (b.state === 'critted') {
      target = kf(player.t, [[0, { ...BASE, hy: -0.48, llx: -1.3, lkx: 2.2, sx: 0.6, nx: 0.5 }], [0.58, { ...BASE, hy: -0.48, llx: -1.3, lkx: 2.2, sx: 0.6, nx: 0.5 }], [0.72, { ...BASE, hy: -0.3, sx: -0.5, nx: -0.5, rax: 0.4, lax: 0.4 }], [1.6, { ...BASE, hy: -0.55, tx: -0.6, llx: -0.8, lkx: 1.5, rlx: -0.2, rkx: 1.2, sx: 0.3 }]]);
      if (b.t > 2.4) { setB('idle', b); b.think = 0.3; }
    } else if (b.state === 'phase') {
      target = kf(b.t, [[0, { ...BASE, hy: -0.3, sx: 0.5, nx: 0.4, llx: -0.8, lkx: 1.3 }], [0.9, { ...BASE, sx: -0.45, nx: -0.6, rax: -1.3, raz: -1.1, lax: -1.3, laz: 1.1, wx: 0.2 }], [1.4, { ...BASE, ...b.stance, sx: -0.2 }], [2.4, { ...BASE, ...b.stance }]]);
      if (b.t - bdt < 0.95 && b.t >= 0.95) {
        b.phase = 2; sfx.toll(); shake(0.9); hitstop(0.1); burst(b.pos.clone().setY(b.hitY + 0.8), 60, b.ringCol, { speed: 9, size: 0.12, life: 1, g: 6 }); addRing(b.pos, { r0: 2, speed: 16, max: 8, dmg: 0, push: 1 });
        call('toast', b.phaseLine || ((b.name.split(' ‧ ')[1] || b.name.split(',')[0]) + '的氣息變了'));
        for (const m of r.mats) if (m.emissive && m.emissiveIntensity) m.emissiveIntensity *= 1.8;
        if (r.lanternLight) r.lanternLight.intensity = 14;
      }
      if (b.t > 2.4) { setB('idle', b); b.think = 0.2; }
    } else if (b.state === 'dead') {
      target = kf(b.t, [[0, { ...BASE, sx: -0.5, nx: -0.6, hy: -0.1 }], [1.0, { ...BASE, hy: -0.48, llx: -1.3, lkx: 2.2, rlx: 0.2, rkx: 1.7, sx: 0.7, nx: 0.6, rax: 0.3, lax: 0.3, wx: 1.6 }], [2.4, { ...BASE, hy: -0.6, tx: 1.35, ty: -0.45, llx: -0.3, lkx: 0.6, rax: -2.4, lax: -2.4 }]]);
      if (b.t > 2.2 && b.t - dt <= 2.2) burst(b.pos.clone().setY(1.2 * b.scale), 80, b.ringCol, { speed: 6, size: 0.14, life: 1.2, g: -1 });
      if (b.t > 2.2) r.root.scale.setScalar(b.scale * Math.max(0.01, 1 - (b.t - 2.2) * 1.2));
      if (b.t > 3.0) r.root.visible = false;
    }
    if (b.impulse.lengthSq() > 0.01) { b.pos.addScaledVector(b.impulse, dt); b.impulse.multiplyScalar(Math.exp(-dt * 7)); }
    b.react = Math.max(0, b.react - dt / 0.32);
    if (b.react > 0) { const k = ss(b.react) * (b.state === 'attack' ? 0.4 : 1); target = add(target, { sx: -0.35 * k, nx: -0.35 * k, hy: -0.06 * k, rax: 0.25 * k }); }
    b.pose = mix(b.pose, target, Math.min(1, dt * (b.state === 'attack' ? 30 : b.react > 0.5 ? 36 : 14)));
    applyHuman(r, b.pose); secondary(r, dt, moveSpd, 0, W.time);
    r.root.position.set(b.pos.x, b.jumpY || 0, b.pos.z); r.root.rotation.y = b.yaw;
  }

  // ------------------------------------------------------------ keeper NPC 珂菈 and the bell altar
  const npc = { name: '守燈人 珂菈', pos: new V3(5.4, 0, 3.4), here: true, rig: humanoid({ kind: 'sentry' }) };
  tint(npc.rig, { 0x1e2125: [0x3b2a24], 0x2f3238: [0x5a3f32], 0x9cc3c0: [0x2a2120, 0x000000, { metalness: 0.2, roughness: 0.8 }], 0xb9fff6: [0xffd8a0, 0xff9a40] });
  npc.rig.root.position.copy(npc.pos); npc.rig.root.rotation.y = -2.2; scene.add(npc.rig.root);
  npc.pose = { ...BASE, hy: -0.42, llx: -1.5, lkx: 2.5, rlx: -1.2, rkx: 2.2, sx: 0.35, nx: 0.25, rax: -0.7, rfx: -1.2, lax: -0.75, lfx: -1.3, wx: 1.2 };
  { const lg = J(npc.rig.L.ha, 0, -0.12, 0.05); P(lg, G.oct, emberMat, 0, 0, 0, 0.06, 0.09, 0.06); }
  applyHuman(npc.rig, npc.pose);
  const bellAltar = { pos: new V3(8, 0, -265), ready: false };
  {
    const g = J(scene, bellAltar.pos.x, 0, bellAltar.pos.z);
    P(g, G.cyl6, darkStone, 0, 0.3, 0, 2.6, 0.6, 2.6); P(g, G.cyl6, stone, 0, 0.75, 0, 1.6, 0.3, 1.6);
    const hb = J(g, 0, 2.2, 0); bellAltar.heart = bell(hb, 1.4, M(0x4a5e5b, { em: 0xff8a2a, ei: 0, rough: 0.5, clone: true }));
    bellAltar.light = new THREE.PointLight(0xffa24a, 0, 16, 1.6); bellAltar.light.position.set(0, 2.5, 0); g.add(bellAltar.light); bellAltar.mesh = g;
  }

  // ------------------------------------------------------------ story: flags, cutscenes, endings, save
  const AREAS = ['凍潮海岸', '沉鐘迴廊', '潮心階'];
  const story = { seen: {}, flags: {}, talk: {}, area: 0, saveT: 0, endings: [], bellFall: 0, tint: 0, joy: 0, mood: null, moodK: 0, pendBark: null };
  /**
   * Non-blocking subtitle line while you play ("邊看邊打"). Keyed lines play once ever (the key is saved with `seen`).
   * @param {string|null} key @param {string} who speaker ('' = narration) @param {string} text @param {string} [mood]
   */
  function bark(key, who, text, mood) {
    if (key) { if (story.seen['b_' + key]) return false; story.seen['b_' + key] = true; }
    call('bark', { who, text, mood: mood || '', d: 2.6 + text.length * 0.11 * TXS }); return true;
  }

  let cine = null, cineCam = false;
  const v3 = a => new V3(a[0], a[1], a[2]);
  const at = (p, dx, dy, dz) => [p.x + dx, dy, p.z + dz];
  /** Camera framing on an entity from its facing direction. @return {Array} [camPos, lookAt] */
  function frame(e, dist, h, look, side = 0.5) { const f = fwd(e.yaw), sd = new V3(f.z, 0, -f.x); return [[e.pos.x + f.x * dist + sd.x * side * dist, h, e.pos.z + f.z * dist + sd.z * side * dist], [e.pos.x, look, e.pos.z]]; }
  const SCENES = {
    opening: () => [
      { d: 6, cam: [[40, 26, 24], [0, 0, -50]], cam2: [[28, 20, 8], [0, 0, -60]], title: '玻璃潮', text: '那一夜，潮心鐘敲了最後一聲。', mood: 'sad' },
      { d: 6, cam: [[4, 4, 6], [8, 62, -300]], cam2: [[2, 3, 2], [8, 50, -300]], text: '海在鐘聲裡停住，凍成了一整片玻璃。' },
      { d: 6, cam: [[-6, 3, -16], [-30, 14, -20]], cam2: [[6, 3, -24], [25, 16, -55]], text: '沉沒的鐘樓還在響。只要鐘聲不停，潮就回不來。' },
      { d: 5.5, cam: [[0, 2.2, -4], [2.4, 1.8, 1.6]], cam2: [[-1.5, 1.8, -3], [1.6, 1.4, 1.2]], text: '燈芯人一個接一個熄了。你是最後一個。' },
      { d: 5, cam: [[1.5, 1.6, 6.5], [5.4, 0.9, 3.4]], cam2: [[2.2, 1.5, 6], [5.4, 0.9, 3.4]], who: '守燈人 珂菈', text: '醒了？你的燈還亮著，那就夠了。', mood: 'warm' },
      { d: 5.5, cam: [[2.2, 1.5, 6], [5.4, 0.9, 3.4]], cam2: [[3, 1.7, 5.4], [5.4, 0.9, 3.4]], who: '守燈人 珂菈', text: '沿著海岸往前走。去把那些鐘，一口一口敲停。' },
    ],
    area1: () => [
      { d: 5, cam: [[-16, 6, -100], [-16, 1, -150]], cam2: [[-13, 4, -108], [-16, 1, -160]], title: '沉鐘迴廊', text: '鐘殼後面，是一條沉在潮底的迴廊。', mood: 'eerie' },
      { d: 5, cam: [[-28, 3.2, -160.5], [-58, 2.2, -160]], cam2: [[-35, 3, -160], [-58, 2.4, -160]], text: '這裡的鐘早就啞了，只剩鏡子還記得溺者的臉。' },
    ],
    area2: () => [
      { d: 5, cam: [[-10, 3.4, -177], [8, 6, -215]], cam2: [[-3, 3.2, -189], [8, 8, -225]], title: '潮心階', text: '階梯一路往上，通往懸在天上的潮心鐘。', mood: 'tense' },
      { d: 5, cam: [[8, 3, -226], [8, 40, -300]], cam2: [[8, 2, -230], [8, 55, -300]], text: '鐘下有一盞燈。它比你的燈更老，也更亮。' },
    ],
    intro_vasku: () => { const [c, l] = frame(vasku, 15, 4, 3, 0.3); return [
      { d: 3.2, cam: [c, l], cam2: [[c[0] * 0.9 + vasku.pos.x * 0.1, 3.4, c[2] * 0.9 + vasku.pos.z * 0.1], l], mood: 'tense', title: '鳴殼 ‧ 瓦斯庫', text: '披著鐘殼的潮巨人。每敲一下，海就再凍一層。' }]; },
    intro_ilei: () => { const [c, l] = frame(ilei, 6, 2.2, 1.9, 0.4); return [
      { d: 3.6, cam: [c, l], cam2: [[c[0], 2.0, c[2]], l], mood: 'eerie', title: '鏡裔 ‧ 伊蕾', who: '伊蕾', text: '別碰這些鏡子。每一面裡，都有一個還沒被忘記的人。' }]; },
    intro_odrin: () => { const [c, l] = frame(odrin, 9, 3, 2.8, -0.4); return [
      { d: 3.6, cam: [c, l], cam2: [[c[0], 2.4, c[2]], l], mood: 'tense', title: '葬潮騎士 ‧ 歐德林', who: '歐德林', text: '……又一盞燈。和他們一樣，留下來吧。' }]; },
    intro_hel: () => { const [c, l] = frame(hel, 8, 2.4, 2.4, 0.35); return [
      { d: 4, cam: [c, l], cam2: [[c[0], 2.2, c[2]], l], mood: 'tense', title: '初燈 ‧ 赫爾', who: '赫爾', text: '我是第一個燈芯人。潮心鐘，是我敲的。' },
      { d: 4.5, cam: [[c[0], 2.2, c[2]], l], cam2: [[c[0], 3, c[2]], [hel.pos.x, 2.6, hel.pos.z]], who: '赫爾', text: '敲停它，大潮就會回來，吞掉岸上的一切。你還要往前嗎？' }]; },
    lit_cloister: () => [
      { d: 4.2, mood: 'eerie', cam: [[-14, 12, -112], [-48, 1, -158]], cam2: [[-16, 11, -116], [-55, 1, -160]], text: ilei.defeated ? '鏡庭很安靜。碎鏡子裡，只剩下你自己。' : '西邊的鏡庭閃了一下。好像有人在鏡子裡，跟著你點燈。' }],
    lit_stair: () => [
      { d: 4, mood: 'tense', cam: [[8, 15, -196], [44, 0, -214]], cam2: [[10, 14, -198], [48, 0, -215]], text: odrin.defeated ? '東邊的墓已經不響了。' : '東邊的墓裡，有一口鐘自己響了一聲。', fx() { if (!odrin.defeated) sfx.toll(); } },
      { d: 4, cam: [[11, 2, -206], [8, 40, -300]], cam2: [[11, 1.8, -208], [8, 55, -300]], text: '頭頂上，潮心鐘離你只剩一段階梯。' }],
    after_vasku: () => [
      { d: 4.5, cam: [[-6, 6, -80], [-16, 1, -104]], cam2: [[-10, 4, -90], [-16, 1, -112]], text: '鐘殼碎了。殼後的潮底，露出一條往北的迴廊。', fx() { rubble.active = false; } , must: true },
      { d: 3.4, cam: [[-6, 2.2, -84], [-9, 0.3, -88]], text: '一小塊鐘殼滾到你腳邊，叮了一聲。聽起來有點不服氣。', mood: 'joy' }],
    after_ilei: () => [
      { d: 4.5, cam: [at(ilei.pos, 5, 3, 3), [ilei.pos.x, 0.6, ilei.pos.z]], cam2: [at(ilei.pos, 4, 2, 2), [ilei.pos.x, 0.5, ilei.pos.z]], text: '伊蕾碎成一地鏡片，只留下一顆還溫熱的鏡心。', mood: 'touch' },
      { d: 3.5, who: '伊蕾', text: '……姊姊，替我跟燈說，我不冷了。' },
      { d: 4.2, title: '獲得：鏡心', text: '鏡心記得每一張照過它的臉。它的背面，刻著半口鐘的形狀。' }],
    after_odrin: () => [
      { d: 4.5, cam: [at(odrin.pos, -6, 3.5, 3), [odrin.pos.x, 0.8, odrin.pos.z]], cam2: [at(odrin.pos, -5, 2.5, 2), [odrin.pos.x, 0.6, odrin.pos.z]], text: '騎士的盔鐘裂開，掉出一截生鏽的鐘舌。', mood: 'sad' },
      { d: 3.5, who: '歐德林', text: '……他們的名字，交給你了。' },
      { d: 4.2, title: '獲得：葬鐘之舌', text: '鐘的聲音原來是從這裡來的。鏡子記得臉，鐘記得聲音。' }],
    after_hel: () => [
      { d: 4.2, cam: [at(hel.pos, 4, 2.5, 6), [hel.pos.x, 0.8, hel.pos.z]], cam2: [at(hel.pos, 3, 2, 5), [hel.pos.x, 0.6, hel.pos.z]], text: '赫爾的燈滅了。', mood: 'sad' },
      { d: 5.5, who: '赫爾', text: '燈交給你了。要讓它繼續照著冰，還是照著海……你自己選。' },
      { d: 4, cam: [[8, 3, -244], [8, 2.4, -265]], cam2: [[8, 2.6, -250], [8, 2.4, -265]], text: '潮心鐘的鐘心落在祭壇上，微微發著光。', fx() { bellAltar.ready = true; }, must: true }],
  };
  const LIGHT_SCENES = { cloister: 1, stair: 1 };
  // keeper dialogue: first unseen line set for the current stage, else a stage-specific repeat line
  const SONG1 = '對了……我小時候一直以為潮心鐘會唱歌。很傻吧？'; // the line that plants ending 4 (compared by value, works in any language)
  function npcLines() {
    const f = story.flags, d = id => bosses.find(b => b.id === id).defeated;
    const sets = [];
    if (!story.talk.hello) sets.push(['hello', ['我叫珂菈，替燈芯人守著這盞燈。', '海岸盡頭有一層鹽霧。霧後面是鳴殼，它替潮心鐘守著門。', '累了就回來。燈還亮著，你就還能再站起來。', '……還有，火上那鍋不是燈油，是我的湯。別喝。']]);
    if (d('vasku') && !story.talk.v) sets.push(['v', ['鳴殼倒了？……我聽見遠處有一口鐘停了。', '迴廊西邊有座鏡子做的庭院。我妹妹伊蕾，以前常去那裡。', '如果你見到她……算了。你會知道該怎麼做。']]);
    if (d('ilei') && !story.talk.i) sets.push(['i', ['你身上有鏡子的味道。你見過伊蕾了。', '她替溺者記著每一張臉。現在，換你記著她。', story.flags.tongue ? '臉和聲音，你都帶著了。去鐘下看看吧。' : '可是光記得臉，叫不出名字……要是還找得到鐘的聲音就好了。']]);
    if (lanterns[2].lit && !d('odrin') && !story.talk.o) sets.push(['o', ['潮心階東邊有座墓，騎士在那裡守著溺者。', '他不壞，只是不肯讓他們被忘記。要不要驚動他，你自己決定。', '聽說他的盔裡，藏著一截會響的東西。']]);
    if (d('odrin') && !story.talk.od) sets.push(['od', ['墓那邊安靜了。騎士……把鐘舌交給你了嗎？', '鏡心記得臉，鐘舌記得聲音。兩樣都在，也許還有第三條路。']]);
    if (d('hel') && !story.talk.h) sets.push(['h', ['赫爾……原來第一個燈芯人一直在鐘下面。', '去吧。不管你選什麼，我都會在這盞燈旁邊等。']]);
    const talked = Object.keys(story.talk).filter(k => k !== 'again' && k !== 'song').length;
    if (sets.length) {
      const s = [sets[0][0], sets[0][1].slice()];
      if (!story.flags.song && talked + 1 >= 3) s[1].push(SONG1, '要是你走到鐘下，幫我輕輕敲一下。就一下。', '……不過聽說鐘很挑。在鐘下靠燈油撐著打贏的人，它不肯為他唱。');
      return s;
    }
    return ['again', [d('hel') ? (story.flags.song && !story.flags.clean ? '鐘還在等。……它好像嫌你喝了太多燈油。到鐘下找赫爾的殘影，再試一次？' : story.flags.song || talked >= 3 ? '潮心鐘還在等你的答案。不管是哪一種。' : '潮心鐘還在等你的答案。……說起來，我們好像從來沒有好好聊過。') : d('vasku') ? '別急。鐘不會跑，可是燈油會用完。' : '鹽霧後面的東西很大。翻滾比硬擋更能救你一命。']];
  }
  function talkNpc() {
    const [key, lines] = npcLines(); story.talk[key] = true;
    if (lines.includes(SONG1)) story.flags.song = true; npc.rig.root.rotation.y = yawTo(npc.pos, player.pos);
    player.yaw = yawTo(player.pos, npc.pos);
    const c = [[player.pos.x * 0.55 + npc.pos.x * 0.45 + 1.6, 1.7, player.pos.z * 0.55 + npc.pos.z * 0.45 + 1.6], [npc.pos.x, 1.0, npc.pos.z]];
    playCine(lines.map((t, i) => ({ d: 3.2 + t.length * 0.12 * TXS, cam: i === 0 ? c : undefined, who: npc.name, text: t, mood: i === 0 ? 'warm' : undefined })), () => save());
  }
  function bossIntro(b) {
    boss = b; setB('intro', b);
    if (!story.seen['intro_' + b.id]) playCine('intro_' + b.id, () => startBossFromIntro(b));
    else { startBossFromIntro(b); call('areaTitle', b.name); }
  }
  function startBossFromIntro(b) { if (b.defeated) return; const st = b.state, t = b.t; startBoss(b); if (st === 'intro') { b.t = t; } }
  function onBossDown(b) {
    if (b.trial) return endTrial(b, true);
    if (b === vasku) playCine('after_vasku', () => { call('toast', '往北的路開了'); save(); });
    else if (b === ilei) { story.flags.mirror = true; playCine('after_ilei', save); }
    else if (b === odrin) { story.flags.tongue = true; playCine('after_odrin', save); }
    else if (b === hel) {
      const clean = !!story._helOn && (story.helHeals | 0) === 0; story._helOn = false;
      if (clean && !story.flags.clean) { story.flags.clean = true; story.pendBark = ['clean', '', '你一口燈油都沒喝。……潮心鐘好像，輕輕哼了一聲。', 'joy']; }
      if (story.echo) { story.echo = false; bellAltar.ready = true; call('toast', clean ? '殘影散了。鐘在哼歌' : '殘影散了。這次你喝了 ' + story.helHeals + ' 口燈油'); }
      else playCine('after_hel', () => { call('toast', '走到潮心鐘下的祭壇'); save(); });
    }
    save();
  }
  function finalChoice() {
    const opts = [{ id: 'keep', text: '接過赫爾的燈，讓潮心鐘繼續響' }, { id: 'break', text: '敲碎潮心鐘，讓海醒過來' }];
    const f = story.flags;
    if (f.mirror && f.tongue) opts.push({ id: 'mirror', text: '把鏡心和鐘舌放進潮心鐘' });
    else opts.push({ id: 'mirror', locked: true, text: f.mirror || f.tongue ? '？？？（鐘心上的一個凹槽填上了，另一個還空著）' : '？？？（鐘心上有兩個空著的凹槽）' });
    if (f.song && f.clean) opts.push({ id: 'song', text: '照珂菈說的，輕輕敲一下鐘' });
    else opts.push({ id: 'song', locked: true, text: f.song ? '？？？（鐘好像只肯為不靠燈油打倒赫爾的人唱歌）' : '？？？（珂菈好像還有話沒跟你說完）' });
    if (hel.defeated) opts.push({ id: 'echo', text: '再挑戰一次赫爾的殘影（不會結束旅程）' });
    if (trialsOpen()) opts.push({ id: 'trials', text: '挑戰強化殘影（高等挑戰）' });
    call('choice', { title: '潮心鐘在你面前。你要怎麼做？', options: opts });
  }
  const ENDINGS = { keep: '結局一 ‧ 長夜守燈', break: '結局二 ‧ 潮歸', mirror: '結局三 ‧ 映海', song: '結局四 ‧ 走音的鐘', tea: '結局五 ‧ 鐘下的湯' };
  const ENDING_MOOD = { keep: 'sad', break: 'eerie', mirror: 'touch', song: 'joy', tea: 'warm' };
  /** Fixed chance that 赫爾 accepts a surrender (pure random, no pity; owner's choice). */
  const SURRENDER_P = 0.25;
  // ------------------------------------------------------------ v8 強化殘影: a high-level rematch for each boss
  /** Boost for the echoes. Why these numbers: a level ~90 build hits about ×2.4 harder and has ~2.8× the HP of a fresh
   *  lamplighter, so ×2.5 HP and ×2.2 damage keep the fight about as long and as deadly as a level-1 first meeting,
   *  while the speed-up, more delays/branches and one extra move per boss keep it a test of reading, not of numbers. */
  const TRIAL = { hp: 1.5, dmg: 1.9, poise: 1.1, spd: 1, rec: 1.3, think: 1.3, mix: 1.3 };
  /** Per-boss echo overrides. 赫爾 already has the densest moveset (fire rings + the echo-only pyre), so the global
   *  boost made his echo unwinnable (level-90 bot 0/80); these values give the bot ~4/64 wins and often leave him under 30%. */
  const TRIAL_BOSS = { hel: { hp: 1.15, dmg: 1.4, mix: 1.1, think: 1.1 } };
  /** Echo speed: wind-ups stay almost readable (×spd), recoveries after the last hit and the pause between attacks
   *  are much shorter (×rec, ×think), so punish windows shrink and strings come back to back. */
  const atkEnd = a => a._end ?? (a._end = Math.max(0, ...(a.hits || []).map(h => h.t1), ...(a.events || []).map(e => e.t + 0.25)));
  function trialSp(b) {
    if (!b.trial) return 1;
    return b.state === 'attack' && b.atk && b.t > atkEnd(b.atk) && !(b.atk.links || []).some(L => L.t >= b.t) ? b.trial.rec : b.trial.spd;
  }
  const trialsOpen = () => story.endings.length > 0;
  /** @return {{id:string,text:string,locked?:boolean}[]} one entry per boss, locked until that boss has been beaten */
  function trialList() {
    return bosses.map(b => { const r = (story.trials || {})[b.id]; return { id: 'trial:' + b.id, text: '強化殘影 ‧ ' + b.name + (r ? '（最快 ' + fmtTime(r.best) + '）' : ''), locked: !b.defeated || !!b.trial }; });
  }
  const fmtTime = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  function startTrial(id) {
    const b = bosses.find(x => x.id === id);
    if (!b || !b.defeated || !trialsOpen() || W.over || story.trial || story.echo || bosses.some(x => x.active && !x.defeated)) return false;
    const V = veils.find(v => v.boss === b); if (!V) return false;
    b.baseHp = b.baseHp || b.maxHp; b.basePoise = b.basePoise || b.maxPoise;
    const T = { ...TRIAL, ...(TRIAL_BOSS[b.id] || {}) };
    b.trial = T; b.maxHp = Math.round(b.baseHp * T.hp); b.maxPoise = Math.round(b.basePoise * T.poise); b.dmgMul = T.dmg; W.hazMul = T.dmg;
    b.defeated = false; resetBoss(b); V.active = true;
    story.trial = { id, t0: W.time, lv: levelOf(player.attrs), time: 0, assist: W.assist };
    player.pos.copy(V.pos).addScaledVector(V.dir, 3.2); player.yaw = yawTo(player.pos, b.pos); cam.yaw = player.yaw; cam.pitch = 0.3; setP('idle');
    player.hp = player.maxHp; player.st = player.maxSt; player.fp = player.maxFp; player.heals = player.maxHeals; player.lock = null;
    story.area = areaOf(player.pos.x, player.pos.z); atmo.k = [0, 0, 0]; atmo.k[story.area] = 1;
    call('areaTitle', '強化殘影 ‧ ' + b.name); call('toast', '殘影比本人更快、更狠。倒下不會掉潮晶');
    startBoss(b); story.trial.t0 = W.time; W.stats.trials = (W.stats.trials | 0) + 1; return true;
  }
  /** Put the boss back to "beaten" and, on a win, keep the record (best time, lowest level) per save and in the shell. */
  function endTrial(b, won) {
    const T = story.trial; story.trial = null;
    b.trial = null; b.dmgMul = null; W.hazMul = null; b.maxHp = b.baseHp || b.maxHp; b.maxPoise = b.basePoise || b.maxPoise;
    b.defeated = true; resetBoss(b); for (const v of veils) if (v.boss === b) v.active = false;
    if (!won || !T) return;
    if (T.assist) { // a win with 輔助模式 on at any point is a win, not a record
      call('trial', { id: b.id, name: b.name, time: T.time, level: T.lv, assist: true });
      call('toast', '強化殘影散了：' + fmtTime(T.time) + '（輔助模式，不計紀錄）'); save(); return;
    }
    const R = (story.trials = story.trials || {}), r = R[b.id] || { n: 0, best: Infinity, lv: Infinity }, first = !r.n;
    r.n++; r.best = Math.min(r.best, T.time); r.lv = Math.min(r.lv, T.lv); R[b.id] = r;
    call('trial', { id: b.id, name: b.name, time: T.time, level: T.lv, first, best: r.best, lowest: r.lv });
    call('toast', '強化殘影散了：' + fmtTime(T.time) + '，等級 ' + T.lv + (first ? '（首次通過）' : r.best === T.time ? '（新紀錄）' : ''));
    save();
  }
  /** Re-fight 赫爾's echo from the altar (for the no-lamp-oil condition). Not an ending. */
  function startEcho() {
    if (!hel.defeated || W.over) return;
    bellAltar.ready = false; story.echo = true; story._helOn = false; hel.defeated = false; resetBoss(hel);
    for (const v of veils) if (v.boss === hel) v.active = true;
    player.pos.set(8, 0, -241); player.yaw = Math.PI; cam.yaw = Math.PI; cam.pitch = 0.3; setP('idle');
    player.hp = player.maxHp; player.st = player.maxSt; player.heals = player.maxHeals;
    call('toast', '赫爾的殘影從鐘下站了起來'); bossIntro(hel);
  }
  function choose(id) {
    if (id === 'echo') return startEcho();
    if (id === 'trials') return call('choice', { title: '選一個強化殘影', options: trialList() });
    if (typeof id === 'string' && id.startsWith('trial:')) return startTrial(id.slice(6));
    if (!ENDINGS[id] || id === 'tea' || (id === 'mirror' && !(story.flags.mirror && story.flags.tongue)) || (id === 'song' && !(story.flags.song && story.flags.clean))) return;
    const iD = ilei.defeated, oD = odrin.defeated, wide = [[30, 18, -220], [8, 30, -300]], wide2 = [[22, 14, -236], [8, 40, -300]];
    const S = {
      keep: [
        { d: 5, cam: [[8, 2.6, -252], [8, 2.6, -265]], cam2: [[8, 3, -256], [8, 3, -265]], text: '你接過赫爾的燈，敲響了潮心鐘。', fx() { sfx.toll(); shake(0.5); } },
        { d: 5.5, cam: wide, cam2: wide2, text: '海沒有醒。岸上的人，能再多活一個冬天，然後又一個。' },
        { d: 5.5, text: iD ? '鏡庭空了。再也沒有人記得溺者的臉。' : '鏡庭裡，伊蕾還替溺者記著每一張臉。' },
        { d: 5.5, cam: [[5, 1.6, 7], [2.4, 1.8, 1.6]], cam2: [[4, 1.8, 6], [2.4, 2.2, 1.6]], text: '從此你守在鐘下，成了新的初燈。岸邊的燈，換珂菈一個人守著。' },
        { d: 5, who: '守燈人 珂菈', text: '……燈我會一直點著。哪天你累了，就回來，好嗎？' },
        { d: 6, cam: [[8, 3, -250], [8, 40, -300]], cam2: [[8, 2.4, -256], [8, 52, -300]], text: '鐘聲一年一年地響。沒有人知道，鐘下的人還記不記得回家的路。' }],
      break: [
        { d: 5, cam: [[8, 2.6, -252], [8, 2.6, -265]], cam2: [[8, 3, -256], [8, 3, -265]], text: '你舉起燈，砸在潮心鐘上。', fx() { sfx.shatter(); shake(1); story.bellFall = 0.01; } },
        { d: 5.5, cam: wide, cam2: wide2, text: '鐘碎了。整片玻璃海一起裂開，潮聲從四面八方回來。', fx() { shake(0.8); } },
        { d: 5.5, text: oD ? '沒有人引路。回來的溺者在岸上迷了方向，一直走，一直走。' : '葬潮騎士站在潮線上，領著回來的溺者上岸。他們都沒有臉。' },
        { d: 5.5, cam: [[1.5, 1.6, 6.5], [5.4, 0.9, 3.4]], cam2: [[2.4, 1.6, 5.8], [5.4, 1.0, 3.4]], text: '岸邊，珂菈點著燈，等你回來。' },
        { d: 5, who: '守燈人 珂菈', text: '你回來了……奇怪。海裡，好像有人在叫我的名字。' },
        { d: 6, cam: wide, cam2: [[34, 8, -200], [8, 0, -300]], text: '那天之後，岸上的每一個夜晚，潮聲裡都多了一個聲音。' }],
      mirror: [
        { d: 5, cam: [[8, 2.6, -252], [8, 2.6, -265]], cam2: [[8, 3, -256], [8, 3, -265]], text: '你把鏡心和鐘舌放進潮心鐘。', fx() { story.tint = 0.01; } },
        { d: 5.5, cam: wide, cam2: wide2, text: '鐘倒著響了一聲。玻璃慢慢化開，海回來了，很慢，很輕。', fx() { sfx.toll(); } },
        { d: 5.5, text: '每一道浪裡都映著一張臉。溺者沒有回來，可是也沒有被忘記。' },
        { d: 5.5, cam: [[1.5, 1.6, 6.5], [5.4, 0.9, 3.4]], cam2: [[2.4, 1.6, 5.8], [5.4, 1.0, 3.4]], who: '守燈人 珂菈', text: '……伊蕾？我看見妳了。' },
        { d: 5, who: '伊蕾', text: '姊姊，燈不用再點了。我們都在這裡。' },
        { d: 6, cam: [[2, 6, 4], [10, 0, -40]], cam2: [[3, 7, 0], [10, 0, -50]], text: '那一年，玻璃海化開了。岸上的人第一次站在海邊，喊出了溺者的名字。' }],
      song: [
        { d: 4.5, cam: [[8, 2.6, -252], [8, 2.6, -265]], cam2: [[8, 2.4, -255], [8, 2.6, -265]], text: '你伸出手，在潮心鐘上輕輕敲了一下。', fx() { sfx.tune(); } },
        { d: 4, cam: [[11, 1.8, -258], [8, 2.4, -265]], text: '鐘發出了一個……非常走音的聲音。', fx() { shake(0.3); sfx.tune(); } },
        { d: 5, cam: wide, cam2: wide2, text: '玻璃海一塊一塊裂開，裂縫跟著拍子跳了起來。', fx() { story.joy = 0.01; sfx.tune(); } },
        { d: 5, cam: [[-54, 2.4, -158.5], [-63, 1.5, -160]], cam2: [[-56.5, 2.1, -159.5], [-63, 1.5, -160]], who: iD ? '' : '伊蕾', text: iD ? '鏡庭裡的碎鏡子，跟著節拍一閃一閃。' : '這是什麼歌？好難聽。……再敲一次。' },
        { d: 5, cam: [[38, 3, -212], [48.5, 1.5, -215]], cam2: [[40, 2.6, -217], [48.5, 1.5, -215]], text: oD ? '墓裡那截鐘舌叮叮噹噹地跟著響，響得很得意。' : '葬潮騎士用盔鐘打著拍子，打得比誰都認真。', fx() { sfx.tune(); } },
        { d: 5, cam: [[1.5, 1.6, 6.5], [5.4, 0.9, 3.4]], cam2: [[2.4, 1.6, 5.8], [5.4, 1.0, 3.4]], who: '守燈人 珂菈', text: '哈哈哈！它真的會唱歌！而且唱得好難聽！' },
        { d: 6, cam: [[2, 20, 12], [8, 30, -260]], cam2: [[4, 26, 0], [8, 40, -300]], text: '從那天起，潮心鐘每天中午都會唱一首走音的歌。海不再凍著，也沒有人被忘記。' }],
    }[id];
    bellAltar.ready = false; playEnding(id, S, iD, oD);
  }
  /** Play an ending's scenes, then record it and show the ending screen. */
  function playEnding(id, S, iD = ilei.defeated, oD = odrin.defeated, after) {
    S[0].mood = ENDING_MOOD[id]; S[0].title = ENDINGS[id]; story.choice = id; if (!story.endings.includes(id)) story.endings.push(id);
    playCine(S, () => { if (after) after(); save(); call('ending', { id, mood: ENDING_MOOD[id], all: Object.keys(ENDINGS), title: ENDINGS[id], stats: { ...W.stats }, seen: story.endings.slice(), optional: { ilei: iD, odrin: oD } }); W.over = 'end'; });
  }
  /** Can the player surrender right now? Only mid-fight with 赫爾 (or his echo). */
  function canSurrender() { return !!(!story.trial && hel.active && !hel.defeated && !hel.dead && player.state !== 'dead' && !cine && !W.over); }
  /**
   * Kneel before 赫爾. Each surrender rolls once at a fixed SURRENDER_P (no pity timer):
   * a hit plays 結局五, a miss plays a short refusal and wakes you at your lantern (no shards lost).
   * @return {boolean} whether the surrender happened. Time: O(1)
   */
  function surrender() {
    if (!canSurrender()) return false;
    const roll = W.surrRoll != null ? W.surrRoll : (env.random || Math.random)(); W.surrRoll = null;
    story.surrenders = (story.surrenders | 0) + 1; W.stats.surrenders = (W.stats.surrenders | 0) + 1;
    sfx.music(false); clearFX(); player.lock = null; setP('idle'); call('boss', null);
    const hp0 = hel.pos.clone(); resetBoss(hel); hel.pos.copy(hp0); hel.yaw = yawTo(hel.pos, player.pos); player.yaw = yawTo(player.pos, hel.pos); // calm pose, stays where he stood
    const p = player.pos, h = hel.pos, behind = [[p.x + (p.x - h.x) * 0.35 + 1.6, 1.9, p.z + (p.z - h.z) * 0.35 + 1.6], [h.x, 1.8, h.z]];
    const kneel = { d: 4.5, cam: behind, cam2: [[behind[0][0] - 0.6, 1.6, behind[0][2] - 0.8], behind[1]], text: '你放下了燈，在潮心鐘下跪了下來。' };
    if (roll < SURRENDER_P) {
      const echo = !!story.echo, shore = [[1.5, 1.6, 6.5], [4.4, 1.0, 3.8]];
      const S = [kneel,
        { d: 4, cam: frame(hel, 4.2, 2.6, 2.4), who: '赫爾', text: '……你也累了啊。' },
        { d: 5, cam: [[p.x + 1.2, 0.7, p.z - 1.2], [(p.x + h.x) / 2, 0.6, (p.z + h.z) / 2]], cam2: [[p.x + 1.6, 0.9, p.z - 2.2], [(p.x + h.x) / 2, 0.6, (p.z + h.z) / 2]], text: '赫爾也把自己的燈放了下來。兩盞燈並排著，火光一樣小。' },
        { d: 5, cam: frame(hel, 3.2, 2.8, 2.6, -0.4), who: '赫爾', text: '我在這裡守了好幾百年，一直在等一個人跟我說：夠了。' },
        { d: 5, cam: [[2, 6, 14], [5, 1, 2]], cam2: [[1, 4.5, 10], [5, 1, 2]], text: '那天傍晚，凍潮海岸的燈旁邊，多了一位很高的客人。', must: true,
          fx() { hel.pos.set(3.4, 0, 4.4); hel.yaw = yawTo(hel.pos, npc.pos); hel.rig.root.position.copy(hel.pos); hel.rig.root.rotation.y = hel.yaw; hel.rig.root.scale.setScalar(1.15); npc.rig.root.rotation.y = yawTo(npc.pos, hel.pos); player.pos.set(1.2, 0, 4.8); player.yaw = yawTo(player.pos, npc.pos); } },
        { d: 5, cam: shore, who: '守燈人 珂菈', text: '你就是赫爾？先喝湯。燈的事，喝完再說。' },
        { d: 4.5, cam: [[npc.pos.x + 0.4, 1.7, npc.pos.z + 2.6], [3.4, 1.8, 4.4]], who: '赫爾', text: '……這湯，跟燈油一個味道。' },
        { d: 6.5, cam: [[-1, 3.6, 10.5], [4, 1, 3.6]], cam2: [[-3, 6.5, 15], [4, 0.6, 2]], text: '潮心鐘那天沒有響，也沒有人去敲它。三個碗，兩盞燈，海靜靜地凍著，好像也在等湯變涼。' }];
      playEnding('tea', S, ilei.defeated, odrin.defeated, () => { if (echo) { story.echo = false; hel.defeated = true; } resetBoss(hel); for (const v of veils) if (v.boss === hel) v.active = !hel.defeated; });
    } else {
      playCine([{ ...kneel, title: '投降', mood: 'sad' },
        { d: 4.5, cam: frame(hel, 4.2, 2.6, 2.4), who: '赫爾', text: '……不收。燈還亮著的人，沒有資格投降。' },
        { d: 4, cam: frame(hel, 6, 3.4, 2.2, -0.6), text: '赫爾抬起手。你的燈芯一暗，又在潮燈旁邊亮了起來。', fx() { sfx.toll(); W.flash = 0.6; } }],
        () => { resetBoss(hel); respawn(); save(); });
    }
    return true;
  }
  /**
   * Cutscene player. Gameplay input is ignored while one runs; enemies hold still; the camera follows the shot list.
   * @param {string|object[]} id key in SCENES or an inline shot list @param {Function} [done] runs after the last shot or a skip
   */
  function playCine(id, done) {
    if (cine) endCine();
    const shots = typeof id === 'string' ? SCENES[id]() : id;
    if (typeof id === 'string') story.seen[id] = true;
    player.lock = null; buf.a = null;
    cine = { shots, i: -1, t: 0, done, from: null, to: null }; nextShot();
  }
  function nextShot() {
    cine.i++; cine.t = 0;
    if (cine.i >= cine.shots.length) return endCine();
    const s = cine.shots[cine.i];
    if (s.fx) { s.fx(); s.fxDone = true; }
    if (s.cam) { cine.from = s.cam; cine.to = s.cam2 || s.cam; cineCam = true; }
    else if (cine.to) cine.from = cine.to;
    if (s.mood) story.mood = s.mood;
    call('cine', { who: s.who || '', text: s.text || '', title: s.title || '', i: cine.i, n: cine.shots.length, mood: story.mood || '' });
  }
  /** Advance one line; a shot with text holds at least 0.6 s so a mashed button can't eat it. */
  function cineNext() { if (cine && cine.t > 0.6) nextShot(); }
  function endCine() { const d = cine && cine.done; cine = null; cineCam = false; story.mood = null; call('cine', null); cam.pos.copy(cam.obj.position); if (d) d(); }
  /** Skip the rest of the cutscene; shots marked `must` still apply their world change. */
  function skipCine() { if (!cine) return; for (let i = cine.i + 1; i < cine.shots.length; i++) { const s = cine.shots[i]; if (s.fx && s.must && !s.fxDone) s.fx(); } endCine(); }
  function updateCine(dt) {
    cine.t += dt; const s = cine.shots[cine.i];
    if (cineCam && cine.from) {
      const u = ss(clamp(cine.t / s.d, 0, 1)), A = cine.from, B = s.cam ? cine.to : cine.from;
      cam.obj.position.lerpVectors(v3(A[0]), v3(B[0]), u); cam.obj.lookAt(new V3().lerpVectors(v3(A[1]), v3(B[1]), u));
      if (W.shake > 0) { const k = W.shake * W.shake * 0.25; cam.obj.position.x += Math.sin(W.time * 53) * k; cam.obj.position.y += Math.cos(W.time * 41) * k; W.shake = Math.max(0, W.shake - dt * 2.2); }
      if (Math.abs(cam.obj.fov - 50) > 0.01) { cam.obj.fov = 50; cam.obj.updateProjectionMatrix(); }
    }
    if (cine.t >= s.d) nextShot();
  }
  // per-area atmosphere: fog, sky and key light drift as you move between areas
  const ATM = [
    { fog: 0x2a3035, near: 16, far: 105, sun: 0xffc28e, si: 1.45, hemi: 0x9aa8b2, low: 0x6a4a34, top: 0x06080b },
    { fog: 0x1c2630, near: 12, far: 78, sun: 0xa9c8ff, si: 0.95, hemi: 0x7f97b0, low: 0x24384a, top: 0x04060a },
    { fog: 0x382822, near: 14, far: 110, sun: 0xff9a5a, si: 1.6, hemi: 0xb09a8a, low: 0x8a3a1a, top: 0x0a0605 },
  ];
  // per-mood colour grade for cutscenes: fog tint, key light colour, key light gain
  const MOOD = { sad: { fog: 0x1c2532, sun: 0x9db4d4, si: 0.55 }, joy: { fog: 0x8a6e44, sun: 0xffe2a0, si: 1.7 }, eerie: { fog: 0x18302a, sun: 0x86e0b0, si: 0.6 },
    touch: { fog: 0x5a8a8c, sun: 0xffe8cc, si: 1.3 }, tense: { fog: 0x2e1614, sun: 0xff7048, si: 1.1 }, warm: { fog: 0x3a2c22, sun: 0xffc890, si: 1.1 } };
  let moodNow = null;
  const _c1 = new THREE.Color(), _c2 = new THREE.Color();
  const atmo = { k: [1, 0, 0] };
  function updateAtmosphere(dt) {
    const a = areaOf(player.pos.x, player.pos.z), r = Math.min(1, dt * 0.8);
    for (let i = 0; i < 3; i++) atmo.k[i] = lerp(atmo.k[i], i === a ? 1 : 0, r);
    const blend = key => { _c1.setRGB(0, 0, 0); for (let i = 0; i < 3; i++) _c1.add(_c2.setHex(ATM[i][key]).multiplyScalar(atmo.k[i])); return _c1; };
    const num = key => ATM.reduce((s, A, i) => s + A[key] * atmo.k[i], 0);
    scene.fog.color.copy(blend('fog')); if (story.tint > 0) scene.fog.color.lerp(_c2.setHex(0x5f8f94), Math.min(1, story.tint));
    scene.background.copy(scene.fog.color); sky.material.uniforms.mid.value.copy(scene.fog.color);
    scene.fog.near = num('near') * Q.fogMul; scene.fog.far = num('far') * Q.fogMul; cullChunks(dt);
    sun.color.copy(blend('sun')); sun.intensity = num('si'); hemi.color.copy(blend('hemi'));
    sky.material.uniforms.low.value.copy(blend('low')); sky.material.uniforms.top.value.copy(blend('top'));
    if (story.tint > 0) story.tint = Math.min(1, story.tint + dt * 0.25);
    if (story.joy > 0) { story.joy = Math.min(1, story.joy + dt * 0.3); const j = story.joy; scene.fog.color.lerp(_c2.setHex(0x9a8060), j * 0.7); scene.background.copy(scene.fog.color); sun.intensity *= 1 + j * 0.5; sun.color.lerp(_c2.setHex(0xffe6a8), j * 0.6); skyBell.rotation.z = 0.3 + Math.sin(W.time * 2.4) * 0.25 * j; }
    if (story.mood && MOOD[story.mood]) moodNow = story.mood;
    story.moodK = lerp(story.moodK, story.mood ? 1 : 0, Math.min(1, dt * 1.6));
    if (moodNow && story.moodK > 0.002) { const m = MOOD[moodNow], k = story.moodK * 0.75; scene.fog.color.lerp(_c2.setHex(m.fog), k); scene.background.copy(scene.fog.color); sky.material.uniforms.mid.value.copy(scene.fog.color); sun.color.lerp(_c2.setHex(m.sun), k); sun.intensity *= 1 + (m.si - 1) * story.moodK; }
    if (story.bellFall > 0) { story.bellFall += dt; skyBell.position.y = 62 - story.bellFall * story.bellFall * 3; skyBell.rotation.z += dt * 0.1; if (skyBell.position.y < -40) { skyBell.visible = false; story.bellFall = 0; } }
    bellAltar.mesh.visible = hel.defeated; // the bell's heart only falls to the altar once the first lamplighter is gone
    if (bellAltar.ready) { bellAltar.light.intensity = 10 + Math.sin(W.time * 3) * 3; bellAltar.heart.material.emissiveIntensity = 1.4 + Math.sin(W.time * 3) * 0.4; bellAltar.heart.rotation.y += dt * 0.5; }
    else { bellAltar.light.intensity = 0; bellAltar.heart.material.emissiveIntensity = 0; }
  }
  function updateStory(dt) {
    if (cine) return;
    const a = areaOf(player.pos.x, player.pos.z);
    if (a !== story.area && player.state !== 'dead') {
      story.area = a;
      if (a > 0 && !story.seen['area' + a]) playCine('area' + a, save); else call('areaTitle', AREAS[a]);
    }
    story.saveT += dt; if (story.saveT > 20 && player.state === 'idle' && !boss.active) { story.saveT = 0; save(); }
    storyBeats();
  }
  // lines spoken over gameplay: boss mid-fight lines, hints near optional areas, keeper tips after a death
  const BOSS_BARKS = {
    vasku: { p2: ['', '鐘殼裂開了。殼裡的潮水，比殼更冷。'], low: ['', '鳴殼搖晃了一下，鐘聲開始走調。'] },
    ilei: { p2: ['伊蕾', '你也想被記住嗎？那就留下來，變成一面鏡子。'], low: ['伊蕾', '……姊姊，我好像記不住自己的臉了。'] },
    odrin: { p2: ['歐德林', '鐘啊，再響一次。讓他們聽見。'], low: ['歐德林', '……終於，有人來替我守了嗎。'] },
    hel: { p2: ['赫爾', '我也曾經以為，敲停鐘就能救所有人。'], low: ['赫爾', '好亮的燈……比我的還亮。'] },
  };
  const DEATH_TIPS = { vasku: '鳴殼舉起鐘殼的時候，往旁邊滾，別往後退。', ilei: '伊蕾閃開以後，會從背後回來。等她出手再滾。', odrin: '騎士衝過來的時候別硬擋，他的鐘比你的盾重。', hel: '赫爾跳起來的那一下，晚一點再滾。他的提燈一亮，火圈就要來了，看著圈滾過去。' };
  function storyBeats() {
    if (hel.active && !hel.defeated) { // no-lamp-oil condition for 結局四
      if (!story._helOn) { story._helOn = true; story.helHeals = 0; } else if (player.heals < story._h) story.helHeals += story._h - player.heals;
      story._h = player.heals;
    } else if (story._helOn && !hel.defeated && !hel.dead) story._helOn = false;
    if (story.pendBark && player.state !== 'dead') { const [k, w, t, m] = story.pendBark; story.pendBark = null; bark(k, w, t, m); }
    for (const b of bosses) if (b.active && !b.defeated && BOSS_BARKS[b.id]) {
      const B = BOSS_BARKS[b.id];
      if (b.phase === 2) bark(b.id + '_p2', B.p2[0], B.p2[1], 'tense');
      if (b.hp > 0 && b.hp < b.maxHp * 0.22) bark(b.id + '_low', B.low[0], B.low[1], 'sad');
    }
    const p = player.pos, near = (x, z, r) => (p.x - x) ** 2 + (p.z - z) ** 2 < r * r;
    if (!ilei.defeated && near(-41.5, -160, 13)) bark('mirror_near', '', '鏡子裡，有人比你先轉過頭來。', 'eerie');
    if (!odrin.defeated && near(28.5, -215, 13)) bark('tomb_near', '', '墓裡傳來很輕的鐘聲，像有人在一個一個數人數。', 'eerie');
    if (bellAltar.ready && near(8, -265, 7)) {
      const f = story.flags;
      if (!(f.mirror && f.tongue)) bark(f.mirror || f.tongue ? 'altar_hint1' : 'altar_hint', '', f.mirror || f.tongue ? '你身上的東西，和鐘心上的一個凹槽一模一樣。還差另一個。' : '鐘心上有兩個空著的凹槽：一個圓而平，像小鏡子；一個細長，像少了什麼會響的東西。', 'eerie');
    }
    for (const e of enemies) if (e.name === '鐘衛傀' && !e.dead && near(e.pos.x, e.pos.z, 15)) { bark('elite', '', '那個傀儡比別的高一個頭。它胸口的鐘，還在響。', 'tense'); break; }
    // first sight of each v12 kind: one line that hints at how it fights
    const FIRST = { crawler: ['crawler', '石縫裡有東西在爬，不只一隻。牠們在等你轉身。'], ringer: ['ringer', '一個戴銅鐘斗笠的僧侶，手裡的鈴還沒響。最好別讓它響。'], warden: ['warden', '一面海玻璃大盾擋在路上。盾後的人轉身很慢。'] };
    for (const e of enemies) { const f = FIRST[e.kind]; if (f && !e.dead && !story.seen['b_' + f[0]] && near(e.pos.x, e.pos.z, 13)) { bark(f[0], '', f[1], 'tense'); break; } }
  }
  /** Serializable progress. @return {object} */
  function saveData() {
    return { v: 1, at: Date.now(), lit: lanterns.filter(l => l.lit).map(l => l.id), rest: player.rest.id, defeated: bosses.filter(b => b.defeated || b.trial || (b === hel && story.echo)).map(b => b.id), trials: { ...story.trials }, surrenders: story.surrenders | 0,
      taken: pickups.filter(p => p.taken).map(p => p.id), gate: gate.open, gate2: gate2.open, walls: walls.filter(w => !w.active).map(w => w.id), pl: { attrs: { ...player.attrs }, wpn: player.wpn, spell: player.spell }, shards: player.shards, dropped: player.dropped ? { x: player.dropped.pos.x, z: player.dropped.pos.z, n: player.dropped.n } : null,
      seen: Object.keys(story.seen), flags: { ...story.flags }, talk: { ...story.talk }, endings: story.endings.slice(), altar: bellAltar.ready, stats: { ...W.stats } };
  }
  function save() { story.saveT = 0; if (!W.noSave) call('save', saveData()); }
  /** Restore a save made by saveData(). Unknown ids are ignored so old saves survive content changes. @param {object} d */
  function load(d) {
    if (!d || d.v !== 1) return false;
    for (const L of lanterns) setLit(L, L.id === 'shore' || d.lit.includes(L.id));
    player.rest = lanterns.find(l => l.id === d.rest && l.lit) || lanterns[0];
    for (const b of bosses) { b.defeated = d.defeated.includes(b.id); resetBoss(b); }
    rubble.active = !vasku.defeated; rubble.mesh.visible = rubble.active;
    // v6 and older saves have no `pl`: everyone starts at level 1 with the long sword (their items still count)
    const pl = d.pl || {}; player.attrs = { vig: 10, end: 10, str: 10, dex: 10, lamp: 10 };
    for (const k in player.attrs) if (Number.isFinite(pl.attrs?.[k])) player.attrs[k] = clamp(Math.round(pl.attrs[k]), 10, MAX_ATTR);
    player.bonusHp = 0; player.owned = ['blade']; player.spells = [];
    for (const p of pickups) { p.taken = d.taken.includes(p.id); p.mesh.visible = !p.taken; if (p.taken) applyPickup(p.id, false); }
    recalc(true); equip(player.owned.includes(pl.wpn) ? pl.wpn : 'blade'); player.spell = player.spells[pl.spell] ? pl.spell : 0;
    gate.open = !!d.gate; gate.k = gate.open ? 1 : 0; gate2.open = !!d.gate2; gate2.k = gate2.open ? 1 : 0;
    for (const w of walls) { w.active = !(d.walls || []).includes(w.id); w.k = w.active ? 0 : 1; w.mesh.visible = w.active; w.mesh.scale.setScalar(1); w.mesh.position.y = 0; } player.shards = d.shards | 0;
    player.dropped = d.dropped ? { pos: new V3(d.dropped.x, 0, d.dropped.z), n: d.dropped.n } : null;
    story.seen = Object.fromEntries((d.seen || []).map(k => [k, true])); for (const s of loreSpots) s.glow.material = story.seen['r_' + s.id] ? runeRead : runeMat; story.flags = d.flags || {}; story.talk = d.talk || {}; story.endings = d.endings || []; story.surrenders = d.surrenders | 0; story.echo = false; story.trial = null; story.trials = d.trials && typeof d.trials === 'object' ? d.trials : {};
    bellAltar.ready = hel.defeated; Object.assign(W.stats, d.stats || {});
    player.hp = player.maxHp; respawn(); story.area = areaOf(player.pos.x, player.pos.z); atmo.k = [0, 0, 0]; atmo.k[story.area] = 1;
    return true;
  }
  /** After an ending: put the world back (bell, colours) and let the player choose again. */
  function afterEnding() {
    story.tint = 0; story.joy = 0; story.bellFall = 0; skyBell.visible = true; skyBell.position.y = 62; skyBell.rotation.z = 0.3;
    bellAltar.ready = hel.defeated; W.over = null; player.rest = lanterns[2].lit ? lanterns[2] : player.rest; respawn(); story.area = areaOf(player.pos.x, player.pos.z); atmo.k = [0, 0, 0]; atmo.k[story.area] = 1; save();
  }
  /** Fast travel between lit lanterns (offered after resting). @param {string} id */
  function travel(id) {
    if (typeof id === 'string' && id.startsWith('trial:')) return startTrial(id.slice(6));
    const L = lanterns.find(l => l.id === id && l.lit); if (!L) return;
    player.rest = L; respawn(); story.area = areaOf(player.pos.x, player.pos.z); atmo.k = [0, 0, 0]; atmo.k[story.area] = 1; call('areaTitle', L.name); save();
  }

  // ------------------------------------------------------------ combat core
  const invuln = e => e.kind === 'player' && (e.inv > 0 || e.state === 'dead' || e.state === 'rest' || e.state === 'crit' || e.state === 'veil');
  function alive(e) { return !e.dead && e.hp > 0; }
  /**
   * Resolve active hit windows between prevT and t.
   * @param {object} a attacker @param {object} def @param {number} t0 prev time @param {number} t1 time @param {object[]} targets
   * Time: O(hits × targets). Edge case: windows shorter than a frame still register because we test overlap of (t0,t1].
   */
  function runHits(a, def, t0, t1, targets) {
    if (!def.hits) return;
    def.hits.forEach((h, hi) => {
      if (t1 < h.t0 || t0 > h.t1) return;
      for (const tg of targets) {
        const key = tg.kind + (tg.home ? tg.home.x + ',' + tg.home.z : '') + '#' + hi;
        if (a.hitSet.has(key) || !alive(tg) || invuln(tg)) continue;
        const d = dist2D(a.pos, tg.pos);
        if (d > h.range * (a.reach || 1) + tg.r) continue;
        if (h.arc < 360 && d > 0.3 && Math.abs(wrap(yawTo(a.pos, tg.pos) - a.yaw)) > (h.arc * Math.PI / 360) + Math.atan2(tg.r, Math.max(d, 0.1))) continue;
        a.hitSet.add(key);
        damage(a, tg, h);
      }
    });
  }
  const hitPoint = (a, tg) => new V3().lerpVectors(a.pos, tg.pos, tg.kind === 'boss' ? 0.75 : 0.6).setY(tg.hitY || 1.2);
  /** Apply damage + all feedback (hit-stop, shake, sparks, numbers, stagger). @param {object} a @param {object} tg @param {object} h */
  function damage(a, tg, h) {
    if (tg.kind === 'player') {
      W.hurtBy = a; // v21: who/what landed the last blow, for the death record
      if (guardFacing(tg, a)) {
        if (a.kind !== 'fx' && W.time - tg.guardPressT <= tg.parryWin * (W.assist ? 1.6 : 1)) return parry(a, tg);
        return block(a, tg, h);
      }
      const dmg = Math.round(h.dmg * hurtMul(a));
      tg.hp -= dmg; W.stats.dmgTaken += dmg; W.flash = 1; tg.jit = 0.12; W.coachHits++;
      hitstop(h.knock ? 0.14 : 0.09); shake(h.knock ? 0.8 : 0.45);
      const hp0 = hitPoint(a, tg); burst(hp0, 16, 0xb8321f, { speed: 5, size: 0.08 }); impact(hp0, 0xff6a3a, 0.9); sfx.hurt(h.knock ? 1 : 0.6);
      const away = new V3().subVectors(tg.pos, a.pos).setY(0).normalize();
      if (tg.hp <= 0) { tg.hp = 0; playerDie(); return; }
      // heavy weapons carry armor through the wind-up: the blow still hurts, but it doesn't interrupt the swing
      const armored = (tg.state === 'attack' || tg.state === 'heavy') && tg.atk && tg.atk.armor && tg.t < tg.atk.armor && !h.knock;
      if (armored) return;
      if (tg.state === 'heal' || tg.state === 'heavyCharge' || true) {
        tg.yaw = Math.atan2(-away.x, -away.z);
        if (h.knock) setP('knock'), tg.impulse.copy(away).multiplyScalar(9);
        else setP('stagger'), tg.impulse.copy(away).multiplyScalar(4.5);
      }
      return;
    }
    // player → enemy
    if (tg.kind === 'warden' && shieldUp(tg) && Math.abs(wrap(yawTo(tg.pos, a.pos) - tg.yaw)) < 1.15) return shieldBlock(a, tg, h);
    let dmg = Math.round(h.dmg * (a === player ? attackPower() : a.pmul || 1) * (a.chargeMul || 1));
    tg.hp -= dmg; tg.flash = 0.08; tg.hpShow = 4; W.stats.hitsLanded++; tg.react = 1; tg.jit = h.w >= 2 ? 0.16 : 0.1;
    const hp = hitPoint(a, tg);
    // directional spray: sparks fly the way the blade travels (sideways for slashes, forward for thrusts/overheads)
    const f = fwd(a.yaw), side = new V3(f.z, 0, -f.x), key = a.atk && a.atk.key;
    const sdir = key === 'l1' || key === 'rollAtk' ? side.clone().negate() : key === 'l2' ? side : f.clone().setY(-0.4);
    hitstop(h.w >= 2 ? 0.13 : 0.08); shake(h.w >= 2 ? 0.34 : 0.17);
    burst(hp, h.w >= 2 ? 26 : 14, 0xffd59a, { speed: h.w >= 2 ? 9 : 7, size: 0.055, life: 0.3, dir: sdir, spread: 0.5 });
    burst(hp, 8, tg.kind === 'boss' ? 0x6fb59e : 0x8fe8dc, { speed: 3.5, size: 0.08, life: 0.5, dir: sdir, spread: 0.9 });
    impact(hp, 0xffe2b0, h.w >= 2 ? 1.5 : 1);
    FX.nums.push({ pos: hp, val: dmg, t: 0, kind: h.w >= 2 ? 'big' : '' });
    sfx.hit(h.w || 1);
    if (tg.kind === 'boss') {
      tg.poise -= h.poise * (a.chargeMul || 1); tg.poiseT = 0;
      if (tg.hp <= 0) return bossDie(tg);
      if (tg.phase === 1 && tg.hp <= tg.maxHp * 0.5) tg.pendingPhase = true;
      if (tg.poise <= 0 && tg.state !== 'broken' && tg.state !== 'phase') { tg.poise = tg.maxPoise; setB('broken', tg); sfx.posture(); shake(0.5); hitstop(0.16); }
      return;
    }
    tg.poise -= h.poise * (a.chargeMul || 1);
    if (tg.hp <= 0) return enemyDie(tg, a);
    if (tg.kind === 'ringer' && tg.state === 'attack' && tg.atk === EA.toll && tg.t < 1.25) { // any hit during the raise stops the toll
      tg.poise = 0; W.stats.interrupts = (W.stats.interrupts | 0) + 1;
      if (!W.interruptHint) { W.interruptHint = true; call('toast', '打斷了鐘聲'); }
    }
    tg.impulse.copy(tg.pos).sub(a.pos).setY(0).normalize().multiplyScalar((h.w >= 2 ? 6 : 3) / (tg.mass || 1));
    if (tg.poise <= 0) { tg.poise = tg.maxPoise; tg.state = 'stagger'; tg.t = 0; tg.atk = null; }
    if (tg.state === 'idle') wakeEnemy(tg, false);
  }
  /** Is the player guarding and facing the attacker? Blocks only cover the front ~180°. @return {boolean} */
  function guardFacing(p, a) {
    if (!(p.guarding || p.state === 'deflect' || p.state === 'blockHit')) return false;
    return Math.abs(wrap(yawTo(p.pos, a.pos) - p.yaw)) < 1.6;
  }
  /**
   * Perfect-timed guard press: no damage. Small enemies are left open for a riposte; the boss loses a big chunk of poise.
   * Why time-from-press, not a state: a press already buffered behind hit-stop still counts, so the window feels honest.
   */
  function parry(a, p) {
    W.stats.parries = (W.stats.parries || 0) + 1;
    p.inv = Math.max(p.inv, 0.12); p.st = Math.min(p.maxSt, p.st + 14); p.stDelay = 0;
    p.guardPressT = -9; // one press parries one blow; a multi-hit swing needs a fresh press for each hit
    setP('deflect'); p.t = 0.08; p.vel.set(0, 0, 0);
    const hp0 = new V3().lerpVectors(p.pos, a.pos, 0.35).setY(1.35);
    hitstop(0.17); shake(0.42); W.slow = 0.55; W.slowT = 0.22;
    impact(hp0, 0xfff0c0, 2.1); burst(hp0, 34, 0xffe6a8, { speed: 10, size: 0.05, life: 0.35, g: 2 }); burst(hp0, 10, 0xff9a40, { speed: 4, size: 0.09, life: 0.5 });
    FX.nums.push({ pos: hp0.clone().setY(2.1), val: '彈反', t: 0, kind: 'parry' });
    sfx.parry();
    if (a.kind === 'boss') {
      a.poise -= 36; a.poiseT = 0; a.react = 1; a.jit = 0.2;
      if (a.poise <= 0 && a.state !== 'broken' && a.state !== 'phase') { a.poise = a.maxPoise; setB('broken', a); sfx.posture(); shake(0.6); hitstop(0.2); }
    } else if (EDEF[a.kind]) {
      a.state = 'parried'; a.t = 0; a.atk = null; a.poise = a.maxPoise; a.react = 1; a.jit = 0.2;
      a.impulse.copy(a.pos).sub(p.pos).setY(0).normalize().multiplyScalar(2.5 / (a.mass || 1));
      if (!W.parryHint) { W.parryHint = true; call('toast', '彈反成功！趁它踉蹌時按攻擊處決'); }
    }
  }
  /** Guarded hit: chip damage + stamina drain; empty stamina breaks the guard. */
  /** Extra damage multiplier for hits on the player: elite mobs and 強化殘影 bosses (and their hazards). */
  // 輔助模式 halves what reaches the player (guard stamina drain included, since block() scales by this too)
  const hurtMul = a => (a.dmgMul || 1) * (a.kind === 'fx' ? W.hazMul || 1 : 1) * (a.novice && W.coach ? 0.6 : 1) * (W.assist ? 0.5 : 1);
  function block(a, p, h) {
    W.coachBlocks = (W.coachBlocks | 0) + 1;
    const m = Math.min(1.6, hurtMul(a)); // shields soak a boosted hit only partly
    const away = new V3().subVectors(p.pos, a.pos).setY(0).normalize();
    const hp0 = new V3().lerpVectors(p.pos, a.pos, 0.3).setY(1.3);
    p.st -= m * h.dmg * (h.w >= 2 ? 1.7 : 1.3) + (h.knock ? 12 : 0); p.stDelay = 0.9;
    if (p.st <= 0) {
      p.st = 0; const dmg = Math.round(h.dmg * 0.5 * hurtMul(a)); p.hp -= dmg; W.stats.dmgTaken += dmg; W.flash = 0.6;
      setP('guardBreak'); p.impulse.copy(away).multiplyScalar(5); hitstop(0.14); shake(0.6);
      burst(hp0, 20, 0xffc070, { speed: 7, size: 0.06, life: 0.35 }); impact(hp0, 0xff8a40, 1.3); sfx.guardBreak();
      if (p.hp <= 0) { p.hp = 0; playerDie(); }
      return;
    }
    const chip = Math.max(1, Math.round(h.dmg * 0.12)); p.hp -= chip; W.stats.dmgTaken += chip;
    setP('blockHit'); p.impulse.copy(away).multiplyScalar(h.knock ? 7 : h.w >= 2 ? 4.5 : 3); p.vel.set(0, 0, 0);
    hitstop(h.w >= 2 ? 0.09 : 0.06); shake(h.w >= 2 ? 0.35 : 0.2);
    burst(hp0, 14, 0xffd7a0, { speed: 6, size: 0.045, life: 0.25, dir: away.clone().negate(), spread: 0.8 }); impact(hp0, 0xffe0b0, 0.8);
    sfx.block(h.w || 1);
    if (p.hp <= 0) { p.hp = 0; playerDie(); }
  }
  /**
   * v15 lessons (only with the 新手提示 setting): each fires once, when it first becomes useful, and the shell words it
   * for the current input (keys / pad / touch). The first attack aimed at you also slows time for half a second so the
   * dodge can be learned on a real swing rather than a text box. @return {void}
   */
  function coach() {
    const p = player, S = story.seen, tip = id => { S['t_' + id] = true; call('tip', id); return true; };
    if (p.state === 'dead') return;
    const foes = enemies.filter(e => !e.dead && e.state !== 'idle' && dist2D(e.pos, p.pos) < 9);
    if (!S.t_lock && foes.length && !p.lock) return void tip('lock');
    if (!S.t_dodge) { const e = foes.find(e => e.state === 'attack' && e.t > 0.12 && e.t < 0.3 && dist2D(e.pos, p.pos) < 3.6); if (e) { W.slow = 0.3; W.slowT = 0.5; return void tip('dodge'); } }
    if (!S.t_guard && W.coachHits >= 2) return void tip('guard');
    if (!S.t_parry && (W.coachBlocks | 0) >= 2) return void tip('parry');
    if (!S.t_heal && p.hp < p.maxHp * 0.45 && p.heals > 0 && p.state !== 'heal') return void tip('heal');
    if (!S.t_stam && p.st <= 0) return void tip('stam');
  }
  /** Alert an idle enemy; a crawler drags its pack along with it. @param {object} e @param {boolean} cry play the alert sound */
  function wakeEnemy(e, cry) {
    if (e.dead || (e.state !== 'idle' && e.state !== 'return')) return;
    e.state = 'chase'; e.t = 0; if (cry) sfx.alert();
    if (e.kind === 'crawler') for (const o of enemies) if (o !== e && o.kind === 'crawler' && o.state === 'idle' && !o.dead && dist2D(o.pos, e.pos) < 10) { o.state = 'chase'; o.t = 0; o.cd = 0.6 + rnd(); }
  }
  /** 鐘僧's toll: a short shove ring, then every enemy within 15 m wakes and is roused for 8 s. @param {object} e */
  function tollWake(e) {
    sfx.toll(); shake(0.25); W.stats.tolls = (W.stats.tolls | 0) + 1;
    const c = e.pos.clone(); burst(c.clone().setY(2.2), 26, 0xffc070, { speed: 5, up: 2, size: 0.08, life: 0.6 }); impact(c.clone().setY(2.2), 0xffb050, 1.6);
    addRing(c, { r0: 0.5, speed: 9, max: 4.5, dmg: 9, col: 0xffb050 });
    for (const o of enemies) if (o !== e && alive(o) && dist2D(o.pos, c) < 15) {
      o.rouse = 8; if (o.state === 'idle' || o.state === 'return') { o.state = 'chase'; o.t = 0; o.cd = 0.5 + rnd(); }
      burst(o.pos.clone().setY((o.hitY || 1.2) + 0.3), 10, 0xffa040, { speed: 2, up: 2, size: 0.07, life: 0.5 });
    }
    if (!W.tollHint) { W.tollHint = true; call('toast', '鐘僧搖響了鈴，附近的東西都醒了，也更兇了。下次趁它舉鈴時打斷它'); }
  }
  /** Shield is up except while a spear thrust is out, during the spin, and when it's broken or staggered. */
  function shieldUp(e) { return e.state === 'idle' || e.state === 'chase' || e.state === 'return' || (e.state === 'attack' && e.t < (e.atk.open ?? 0)); }
  /**
   * A hit on the 潮盾兵's shield: a tenth of the damage, no flinch, and it chips the guard (heavy and charged hits chip more).
   * Empty guard throws the shield wide and opens it for a riposte. Guard refills after 3 s without a hit.
   */
  function shieldBlock(a, tg, h) {
    const heavy = h.w >= 2 || (a.chargeMul || 1) > 1.2;
    const dmg = Math.max(1, Math.round(h.dmg * (a === player ? attackPower() : a.pmul || 1) * (a.chargeMul || 1) * 0.1));
    tg.hp -= dmg; tg.hpShow = 4; tg.gp -= heavy ? 2.5 : 1; tg.gpT = 0; tg.jit = 0.1; W.stats.shieldHits = (W.stats.shieldHits | 0) + 1;
    const hp0 = new V3().lerpVectors(tg.pos, a.pos, 0.4).setY(1.3);
    hitstop(heavy ? 0.1 : 0.06); shake(heavy ? 0.3 : 0.15);
    burst(hp0, 18, 0xbff8f2, { speed: 6, size: 0.05, life: 0.3, dir: new V3().subVectors(a.pos, tg.pos).setY(0.3).normalize(), spread: 0.8 }); impact(hp0, 0xbff8f2, 1);
    FX.nums.push({ pos: hp0, val: dmg, t: 0, kind: '' }); sfx.block(h.w || 1);
    if (a === player) player.impulse.copy(player.pos).sub(tg.pos).setY(0).normalize().multiplyScalar(heavy ? 1.5 : 3); // the blade bounces off
    if (tg.hp <= 0) return enemyDie(tg, a);
    if (tg.gp <= 0) {
      tg.gp = 5; tg.state = 'broken'; tg.t = 0; tg.atk = null; tg.react = 1; sfx.guardBreak(); shake(0.45); hitstop(0.14);
      burst(hp0, 26, 0x8ff5e6, { speed: 8, size: 0.08, life: 0.5 });
      if (!W.shieldBreakHint) { W.shieldBreakHint = true; call('toast', '盾被打開了！趁它踉蹌時按攻擊處決'); }
    } else if (!W.shieldHint) { W.shieldHint = true; call('toast', '潮盾兵的盾擋住了。繞到它背後，或用重擊、蓄力把盾打開'); }
    if (tg.state === 'idle') wakeEnemy(tg, false);
  }
  function enemyDie(e, a) {
    e.dead = true; e.state = 'dead'; e.t = 0; e.atk = null;
    player.shards += e.shardsDrop; burst(e.pos.clone().setY(1), 30, 0xbff8f2, { speed: 4, size: 0.1, life: 0.8, g: 6 });
    sfx.shatter(); if (player.lock === e) player.lock = null;
  }

  // ------------------------------------------------------------ player control
  const buf = { a: null, t: 0 };
  function setP(s) { player.state = s; player.t = 0; player.hitSet.clear(); }
  function canAct() { return ['idle'].includes(player.state); }
  function spend(c) { if (player.st <= 0) return false; player.st -= c; player.stDelay = 0.6; return true; }
  const moveDir = new V3(), camF = new V3(), camR = new V3();
  function inputDir(inp) {
    camF.set(Math.sin(cam.yaw), 0, Math.cos(cam.yaw)); camR.set(camF.z, 0, -camF.x);
    moveDir.set(0, 0, 0).addScaledVector(camF, inp.my || 0).addScaledVector(camR, -(inp.mx || 0));
    const m = moveDir.length(); if (m > 1) moveDir.divideScalar(m);
    return Math.min(1, m);
  }
  function faceAction(mag) {
    if (player.lock && alive(player.lock)) player.yaw = yawTo(player.pos, player.lock.pos);
    else if (mag > 0.2) player.yaw = Math.atan2(moveDir.x, moveDir.z);
  }
  function findCritTarget() {
    if (boss.state === 'broken' && boss.active) {
      const d = dist2D(player.pos, boss.pos);
      if (d < 4.2 && Math.abs(wrap(yawTo(boss.pos, player.pos) - boss.yaw)) < 1.2) return boss;
    }
    for (const e of enemies) {
      if (!alive(e)) continue;
      const d = dist2D(player.pos, e.pos);
      if (d < 1.9 && Math.abs(wrap(yawTo(e.pos, player.pos) - e.yaw)) > 2.2 && e.state !== 'attack') return e; // behind: backstab
      if (d < 2.2 && e.state === 'stagger' && e.kind === 'husk' && e.t < 0.7) return e;
      if (d < 2.6 && e.state === 'parried' && e.t < 1.3) return e; // riposte after a parry
      if (d < 2.6 && e.state === 'broken' && e.t < 1.5) return e; // 潮盾兵 with its shield knocked aside
    }
    return null;
  }
  /** Pick the attack for a light press: running thrust after a sprint, low slash out of a roll, else the next combo step. */
  function startLight(mag) {
    const c = findCritTarget();
    if (c) {
      player.crit = c; setP('crit'); player.atk = PA.crit; player.yaw = yawTo(player.pos, c.pos); player.vel.set(0, 0, 0);
      if (c.kind === 'boss') { setB('critted', c); } else { c.state = 'critted'; c.t = 0; c.atk = null; c.yaw = yawTo(c.pos, player.pos) + (Math.abs(wrap(yawTo(c.pos, player.pos) - c.yaw)) > 1.6 ? Math.PI : 0); }
      return;
    }
    const p = player, w = WEAPONS[p.wpn], fromRoll = (p.state === 'roll' && p.t > 0.4) || (p.state === 'idle' && p.sinceRoll < 0.25), fromRun = p.state === 'idle' && p.sprintT > 0.3;
    let def;
    if (fromRun) { def = w.run; def.key = def.key || 'run'; p.chain = 0; faceAction(mag, true); }
    else if (fromRoll) { def = w.roll; def.key = def.key || 'rollAtk'; p.chain = 0; faceAction(mag); }
    else {
      const next = p.state === 'attack' && w.light.includes(p.atk) ? (p.chain + 1) % w.light.length : 0;
      p.chain = next; faceAction(mag); def = w.light[next]; def.key = def.key || 'l' + next;
    }
    if (!spend(def.cost ?? PA.l1.cost)) return;
    setP('attack'); p.atk = def; p.chargeMul = 1; p.vel.set(0, 0, 0); p.sprintT = 0; planLunge(def);
  }
  /** Shorten the lunge so the blade lands at reach instead of carrying the player through the target. */
  function planLunge(def) {
    const p = player; p.lungeK = 1; if (!def.lunge) return;
    const f = fwd(p.yaw); let best = null, bd = 9;
    for (const e of [...enemies.filter(alive), ...(boss.active ? [boss] : [])]) {
      const d = dist2D(p.pos, e.pos); if (d > 4.5) continue;
      const dx = (e.pos.x - p.pos.x) / d, dz = (e.pos.z - p.pos.z) / d;
      if (dx * f.x + dz * f.z > 0.5 && d < bd) { bd = d; best = e; }
    }
    if (best) p.lungeK = clamp((bd - best.r - 0.95) / def.lunge[2], 0.1, 1);
  }
  function startRoll(mag) {
    if (!spend(18)) return;
    player.vel.set(0, 0, 0); player.sprintT = 0;
    if (mag > 0.2) { player.yaw = Math.atan2(moveDir.x, moveDir.z); setP('roll'); }
    else { setP('backstep'); }
    sfx.roll();
  }
  function consume(inp, mag) {
    const ev = inp.events || [];
    for (const e of ev) {
      if (e === 'lock') toggleLock();
      else if (e === 'lockNext') cycleLock();
      else if (e === 'heavyUp') player.heavyHeld = false;
      else if (e === 'spellNext') cycleSpell();
      else { buf.a = e; buf.t = 0.35; if (e === 'heavyDown') player.heavyHeld = true; }
    }
    if (!buf.a) return;
    const s = player.state, t = player.t, a = player.atk;
    const inRecovery = (s === 'attack' || s === 'heavy') && a && t >= a.cancel;
    const rollOk = s === 'idle' || ((s === 'attack' || s === 'heavy') && a && t >= a.rollCancel) || (s === 'roll' && t > 0.48) || (s === 'backstep' && t > 0.34) || (s === 'getup' && t > 0.3) || (s === 'stagger' && t > 0.3) || (s === 'deflect' && t > 0.12) || (s === 'blockHit' && t > 0.14) || (s === 'guardBreak' && t > 0.75);
    if (buf.a === 'roll' && rollOk) { buf.a = null; startRoll(mag); return; }
    if (buf.a === 'light' && (s === 'idle' || inRecovery || (s === 'roll' && t > 0.42) || (s === 'backstep' && t > 0.3) || (s === 'deflect' && t > 0.12) || (s === 'blockHit' && t > 0.2))) { buf.a = null; startLight(mag); return; }
    if (buf.a === 'heavyDown' && (s === 'idle' || inRecovery)) {
      buf.a = null; if (player.st <= 0) return; faceAction(mag); setP('heavyCharge'); player.vel.set(0, 0, 0); player.st -= 8; player.stDelay = 0.8; return;
    }
    if ((buf.a === 'art' || buf.a === 'cast') && (s === 'idle' || inRecovery || (s === 'roll' && t > 0.46) || (s === 'deflect' && t > 0.12))) { const k = buf.a; buf.a = null; startSpecial(k, mag); return; }
    if (buf.a === 'heal' && s === 'idle') { buf.a = null; if (player.heals > 0) { setP('heal'); sfx.heal(); } else call('toast', '燈油用完了'); return; }
    if (buf.a === 'use' && s === 'idle') { buf.a = null; tryUse(); return; }
  }
  function toggleLock() {
    if (player.lock) { player.lock = null; return; }
    let best = null, bs = 1e9;
    const camYaw = cam.yaw;
    for (const e of [...enemies, boss]) {
      if (!alive(e) || (e.kind === 'boss' && !e.active)) continue;
      const d = dist2D(player.pos, e.pos); if (d > 24) continue;
      const s = d + Math.abs(wrap(yawTo(player.pos, e.pos) - camYaw)) * 9;
      if (s < bs) { bs = s; best = e; }
    }
    player.lock = best; if (best) sfx.lock();
  }
  function cycleLock() {
    const list = [...enemies, boss].filter(e => alive(e) && (e.kind !== 'boss' || e.active) && dist2D(player.pos, e.pos) < 24);
    if (!list.length) return; const i = list.indexOf(player.lock); player.lock = list[(i + 1) % list.length];
  }
  function nearbyUse() {
    const dn = npc.here ? dist2D(player.pos, npc.pos) : 99; // the keeper sits beside the shore lantern: whichever is closer wins
    for (const L of lanterns) { const dl = dist2D(player.pos, L.pos); if (dl < 2.4 && dl <= dn) return L.lit ? { type: 'rest', L, text: '休息（' + L.name + '）' } : { type: 'light', L, text: '點亮潮燈' }; }
    if (dn < 2.3) return { type: 'talk', text: '交談（' + npc.name + '）' };
    for (const p of pickups) if (!p.taken && dist2D(player.pos, p.pos) < 1.8) return { type: 'pick', p, text: '拾取' };
    for (const s of loreSpots) if (dist2D(player.pos, s.pos) < 1.7) return { type: 'read', s, text: s.kind === 'rem' ? '查看遺骸' : '閱讀刻字' };
    if (!gate2.open && Math.abs(player.pos.x - gate2.pos.x) < 2.7 && Math.abs(player.pos.z - gate2.pos.z) < 1.8) return { type: 'gate2', text: player.pos.z < gate2.pos.z ? '推開鐵柵' : '從這一側打不開' };
    if (!gate.open && Math.abs(player.pos.x - gate.pos.x) < 3 && Math.abs(player.pos.z - gate.pos.z) < 1.8) return { type: 'gate', text: player.pos.z < gate.pos.z ? '推開鐵柵' : '從這一側打不開' };
    for (const v of veils) {
      if (!v.active || !v.boss || v.boss.defeated) continue;
      const dx = player.pos.x - v.pos.x, dz = player.pos.z - v.pos.z, along = dx * v.dir.x + dz * v.dir.z, side = Math.abs(dx * v.dir.z - dz * v.dir.x);
      if (side < v.w / 2 && along < 0 && along > -2.2) return { type: 'veil', v, text: '穿過鹽霧' };
    }
    if (bellAltar.ready && dist2D(player.pos, bellAltar.pos) < 3) return { type: 'altar', text: '觸碰潮心鐘' };
    return null;
  }
  function tryUse() {
    const u = nearbyUse(); if (!u) return;
    if (u.type === 'rest') { setP('rest'); player.rest = u.L; sfx.rest(); if (u.L.id === 'shore') bark('rest1', npc.name, '燈芯人休息的時候會打呼。你也會。', 'joy'); }
    else if (u.type === 'light') {
      setLit(u.L, true); player.rest = u.L; setP('rest'); sfx.rest(); call('toast', '潮燈點亮了：' + u.L.name); save();
      if (LIGHT_SCENES[u.L.id] && !story.seen['lit_' + u.L.id]) playCine('lit_' + u.L.id, save);
    }
    else if (u.type === 'talk') talkNpc();
    else if (u.type === 'altar') finalChoice();
    else if (u.type === 'pick') {
      const p = u.p; p.taken = true; p.mesh.visible = false; sfx.pickup(); applyPickup(p.id, true);
      call('toast', '獲得 ' + p.name + '：' + p.desc); save();
      const LORE = { oil: ['', '燈油聞起來，有點像珂菈煮的湯。最好別跟她說。', 'joy'], whet: ['', '砥石上有一道一道的刻痕，像有人一邊磨刀一邊數日子。', 'sad'],
        shards: ['', '潮晶叮噹作響。你的口袋第一次這麼熱鬧。', 'joy'], whet2: ['', '這塊砥石泡過很深的潮。拿在手上，能聽見很遠的鐘聲。', 'eerie'],
        vital: ['', '褪色的燈芯。上一個燈芯人，大概就是在這裡熄的。', 'sad'], oil2: ['', '瓶底刻著一行小字：「給下一個人。」', 'touch'], shards2: ['', '又一袋潮晶。你開始懷疑，這些袋子是誰留下的。', 'joy'] };
      if (LORE[p.id]) bark('lore_' + p.id, ...LORE[p.id]);
    } else if (u.type === 'gate') {
      if (player.pos.z < gate.pos.z) { gate.open = true; sfx.gate(); call('toast', '捷徑已開啟，通往岸邊潮燈'); save(); } else call('toast', '從這一側打不開');
    } else if (u.type === 'gate2') {
      if (player.pos.z < gate2.pos.z) { gate2.open = true; sfx.gate(); call('toast', '捷徑已開啟，通往沉鐘迴廊'); save(); } else call('toast', '從這一側打不開');
    } else if (u.type === 'read') {
      const s = u.s, first = !story.seen['r_' + s.id]; story.seen['r_' + s.id] = true;
      bark(null, s.who, s.text, s.mood); s.glow.material = runeRead; sfx.read();
      if (first) { call('toast', '拾得的記憶 ' + loreCount() + '／' + loreSpots.length); save(); }
    } else if (u.type === 'veil') { setP('veil'); player.veil = u.v; player.yaw = Math.atan2(u.v.dir.x, u.v.dir.z); }
  }
  // ------------------------------------------------------------ progression
  /** Re-derive max HP/stamina/FP from attributes. @param {boolean} [fill] refill to the new maxima (resting, leveling) */
  function recalc(fill) {
    const p = player, a = p.attrs;
    p.maxHp = statHp(a.vig) + p.bonusHp; p.maxSt = statSt(a.end); p.maxFp = statFp(a.lamp);
    if (fill) { p.hp = p.maxHp; p.st = p.maxSt; p.fp = p.maxFp; }
    else { p.hp = Math.min(p.hp, p.maxHp); p.st = Math.min(p.st, p.maxSt); p.fp = Math.min(p.fp, p.maxFp); }
  }
  const meetsReq = (w, a = player.attrs) => Object.entries(w.req || {}).every(([k, v]) => a[k] >= v);
  /**
   * Damage multiplier of a weapon for the current attributes: 1 + Σ grade × g(attr), times whetstones and the 燈刃 buff.
   * Below a requirement the weapon is clumsy (×0.6). @param {string} [wid] @return {number} Time: O(1)
   */
  function attackPower(wid = player.wpn, attrs = player.attrs) {
    const w = WEAPONS[wid]; let k = 1;
    for (const s in w.scale) k += GRADE[w.scale[s]] * gScale(attrs[s]);
    return k * (meetsReq(w, attrs) ? 1 : 0.6) * player.dmgMul * (player.buffT > 0 ? 1.2 : 1);
  }
  const spellPower = () => 1 + GRADE.S * gScale(player.attrs.lamp);
  /** Base attack rating shown in the menu: the first light hit's damage at the current attributes. */
  const ratingOf = (wid, attrs) => Math.round(WEAPONS[wid].light[0].hits[0].dmg * attackPower(wid, attrs) / (player.buffT > 0 ? 1.2 : 1));
  /** Leveling happens beside a lit lantern, as rest is the only safe moment. */
  const canLevel = () => player.state !== 'dead' && !W.over && lanterns.some(L => L.lit && dist2D(player.pos, L.pos) < 3.4);
  function levelUp(id) {
    const a = player.attrs; if (!(id in a) || !canLevel() || a[id] >= MAX_ATTR) return false;
    const cost = levelCost(levelOf(a)); if (player.shards < cost) return false;
    player.shards -= cost; a[id]++; recalc(true); sfx.levelUp(); W.stats.levels = (W.stats.levels | 0) + 1; save(); return true;
  }
  function setWeaponMesh(rig, wid) {
    if (!rig.wg) return; for (const k in rig.wg) rig.wg[k].visible = k === wid;
    const [a, b] = WEAPONS[wid].tips; rig.tipA.position.set(0, 0, a); rig.tipB.position.set(0, 0, b);
  }
  function equip(wid) {
    if (!player.owned.includes(wid) || !WEAPONS[wid]) return false;
    player.wpn = wid; player.chain = 0; setWeaponMesh(player.rig, wid); pTrail.c.set(WEAPONS[wid].trail);
    if (!meetsReq(WEAPONS[wid])) call('toast', WEAPONS[wid].name + '：屬性不足，攻擊力打六折');
    return true;
  }
  function setSpell(i) { if (player.spells[i]) player.spell = i; }
  function cycleSpell() {
    if (player.spells.length < 2) return; player.spell = (player.spell + 1) % player.spells.length;
    call('toast', '燈術：' + SPELLS[player.spells[player.spell]].name); sfx.lock();
  }
  /** Weapon art (戰技) or lamp art (燈術): both cost 燈光 and stamina, both are ordinary attack states with events. */
  function startSpecial(kind, mag) {
    const p = player, def = kind === 'art' ? WEAPONS[p.wpn].art : SPELLS[p.spells[p.spell]];
    if (!def) { call('toast', '還沒有學會燈術（地圖上找找發光的綠色物品）'); return; }
    if (p.fp < def.fp) { call('toast', '燈光不足（' + def.name + ' 需要 ' + def.fp + '）'); sfx.alert(); return; }
    if (!spend(def.st)) return;
    p.fp -= def.fp; faceAction(mag); setP('attack'); p.atk = def; p.chargeMul = 1; p.vel.set(0, 0, 0); p.sprintT = 0; p.chain = 0;
    if (def.lunge || def.lunges) planLunge(def.lunge ? def : { lunge: def.lunges[def.lunges.length - 1] });
    if (kind === 'cast') { sfx.cast(0); burst(p.rig.L.ha.getWorldPosition(new V3()), 10, 0xffc070, { speed: 1.5, size: 0.06, life: 0.4, g: -2 }); }
    W.stats[kind === 'art' ? 'arts' : 'casts'] = (W.stats[kind === 'art' ? 'arts' : 'casts'] | 0) + 1;
  }
  const pTargets = () => [...enemies.filter(alive), ...(boss.active ? [boss] : [])];
  /** Damage-dealing source owned by the player (projectiles, shock rings). Carries its own multiplier. */
  const pSrc = (pos, pmul) => ({ kind: 'pfx', pos: pos.clone(), yaw: player.yaw, pmul, hitSet: new Set() });
  /** Radial blast from the player. @param {V3} c centre @param {number} R radius @param {object} h hit @param {number} pmul */
  function pAoe(c, R, h, pmul) {
    for (const tg of pTargets()) if (dist2D(c, tg.pos) < R + tg.r) damage(pSrc(c, pmul), tg, { poise: 8, w: 1, ...h });
  }
  function addPShot(o) {
    const m = J(scene, o.from.x, o.from.y, o.from.z);
    if (o.wave) P(m, G.box, M(0xffc070, { em: 0xff7a1f, ei: 3, op: 0.85 }), 0, 0, 0, 1.6, 0.5, 0.08);
    else { P(m, G.oct, M(0xffe0a0, { em: 0xff8a2a, ei: 3.5 }), 0, 0, 0, 0.17, 0.17, 0.26); P(m, SPH, M(0xffb060, { em: 0xff6a10, ei: 2, op: 0.45 }), 0, 0, 0, 0.3, 0.3, 0.3); }
    m.lookAt(o.from.clone().add(o.dir));
    FX.pshots.push({ p: o.from.clone(), v: o.dir.clone().multiplyScalar(o.speed), life: o.life, r: o.r, h: { poise: 8, w: 1, ...o.h }, src: pSrc(o.from, o.pmul), hit: new Set(), pierce: !!o.pierce, wave: !!o.wave, col: o.col, m });
  }
  /** Aim for player projectiles: the lock target, else straight ahead. */
  function aimDir(from) {
    const lt = player.lock && alive(player.lock) ? player.lock : null;
    if (lt) return new V3(lt.pos.x - from.x, 0, lt.pos.z - from.z).normalize();
    return fwd(player.yaw).clone().setY(0).normalize();
  }
  function playerEvent(fn) {
    const p = player;
    if (fn === 'thud') { shake(0.25); sfx.land(); burst(p.pos.clone().addScaledVector(fwd(p.yaw), 2).setY(0.1), 12, 0x6b645a, { speed: 3, up: 2, size: 0.08, life: 0.5, g: 4 }); }
    else if (fn === 'shock') {
      const c = p.pos.clone().addScaledVector(fwd(p.yaw), 2.2);
      pAoe(c, 3.2, { dmg: 16, poise: 12, w: 2 }, attackPower() * (p.chargeMul || 1));
      addRing(c, { r0: 0.4, speed: 10, max: 3.4, dmg: 0, col: 0xffc46a }); burst(c.clone().setY(0.2), 26, 0x8a7a5a, { speed: 6, up: 4, size: 0.12, life: 0.6, g: 5 }); shake(0.35); sfx.slam();
    } else if (fn === 'bellToll') {
      pAoe(p.pos, 4.6, { dmg: 36, poise: 40, w: 3 }, attackPower());
      addRing(p.pos, { r0: 0.8, speed: 12, max: 5, dmg: 0, col: 0xffc46a }); addRing(p.pos, { r0: 0.3, speed: 7, max: 3.2, dmg: 0, col: 0xfff0c0 });
      burst(p.pos.clone().setY(1.2), 40, 0xffd27a, { speed: 7, size: 0.09, life: 0.6, g: 2 }); sfx.toll(); shake(0.6); hitstop(0.05);
    } else if (fn === 'flameWave') {
      const from = p.pos.clone().addScaledVector(fwd(p.yaw), 1.2).setY(0.6);
      addPShot({ from, dir: aimDir(from), speed: 15, life: 0.75, r: 1.1, h: { dmg: 20, poise: 10, w: 1.5 }, pmul: (attackPower() + spellPower()) / 2, pierce: true, wave: true, col: 0xffa040 });
      sfx.cast(1);
    } else if (fn === 'bolt') {
      p.rig.root.updateMatrixWorld(true); const from = p.rig.L.ha.getWorldPosition(new V3()); from.y = Math.max(from.y, 1.1);
      addPShot({ from, dir: aimDir(from), speed: 21, life: 1.4, r: 0.55, h: { dmg: 28, poise: 10, w: 1.5 }, pmul: spellPower(), col: 0xffb050 });
      sfx.cast(1);
    } else if (fn === 'enchant') {
      p.buffT = 30; call('toast', '燈刃：武器帶著燈火（30 秒，攻擊力 +20%）'); sfx.cast(2);
      p.rig.root.updateMatrixWorld(true); burst(p.rig.tipB.getWorldPosition(new V3()), 24, 0xffa040, { speed: 3, size: 0.08, life: 0.6, g: -1 });
    }
  }
  /** Item effects. @param {string} id @param {boolean} fresh true when picked now (refills), false when restored from a save */
  function applyPickup(id, fresh) {
    if (id === 'oil' || id === 'oil2' || id === 'oil3') { player.maxHeals++; if (fresh) player.heals++; }
    else if (id === 'whet' || id === 'whet2') player.dmgMul = +(player.dmgMul + 0.15).toFixed(2);
    else if (id === 'vital' || id === 'vital2') { player.bonusHp += 20; recalc(); if (fresh) player.hp = Math.min(player.maxHp, player.hp + 20); }
    else if (id.startsWith('w_')) { const w = id.slice(2); if (!player.owned.includes(w)) player.owned.push(w); }
    else if (id.startsWith('sp_')) { const sp = id.slice(3); if (!player.spells.includes(sp)) player.spells.push(sp); }
    else if (fresh) player.shards += id === 'shards3' ? 1500 : id === 'shards2' ? 800 : 400;
  }
  /** @param {object} L lantern @param {boolean} [byChoice] true when the player sat down (offers fast travel), false on respawn */
  function restAt(L, byChoice) {
    player.hp = player.maxHp; player.st = player.maxSt; player.heals = player.maxHeals; player.fp = player.maxFp; player.buffT = 0;
    enemies.forEach(resetEnemy); for (const b of bosses) if (!b.defeated) resetBoss(b); clearFX(); for (const v of veils) v.active = true;
    call('toast', L.name + '：體力恢復，敵人重新出現'); save();
    if (byChoice && player.shards >= levelCost(levelOf(player.attrs))) call('toast', '潮晶夠升一級了：按 Esc →「屬性」加點');
    if (byChoice) { const list = lanterns.filter(l => l.lit && l !== L).map(l => ({ id: l.id, name: l.name })).concat(trialsOpen() ? trialList().filter(x => !x.locked).map(x => ({ id: x.id, name: x.text, trial: true })) : []); if (list.length) call('travel', list); }
  }
  function playerDie() {
    setP('dead'); player.lock = null; W.stats.deaths++;
    const fb = bosses.find(b => b.active && !b.defeated), n = W.stats.deaths;
    call('died', deathInfo(fb));
    if (fb === hel) story.helDeaths = (story.helDeaths | 0) + 1;
    if (fb === hel && story.helDeaths >= 2 && story.seen['b_tip_hel'] && !story.seen['b_surr']) story.pendBark = ['surr', npc.name, '赫爾很強，對吧。……真的打不過的話，也可以把燈放下（Esc 暫停裡）。他不一定收，可是試試看也不丟臉。', 'warm'];
    else if (fb && DEATH_TIPS[fb.id] && !story.seen['b_tip_' + fb.id]) story.pendBark = ['tip_' + fb.id, npc.name, DEATH_TIPS[fb.id], 'warm'];
    else if (n === 3) story.pendBark = ['d3', npc.name, '……第三次了。燈芯很耐燒，可是我數得有點累。', 'joy'];
    else if (n === 10) story.pendBark = ['d10', npc.name, '十次了。我決定不數了。……好吧，我還是會數。', 'joy'];
    else if (n === 25) story.pendBark = ['d25', npc.name, '二十五。我已經把你的名字刻在燈座上了，刻在「最常回來的人」那一格。', 'joy'];
    if (story.trial) { sfx.death(); return; } // a lost challenge costs nothing
    if (player.dropped) player.dropped = null;
    if (player.shards > 0) { player.dropped = { pos: player.pos.clone(), n: player.shards }; player.shards = 0; }
    sfx.death();
  }
  /**
   * v21 death record: area, what killed you (boss id, enemy kind, 'hazard' or 'other') and a place key. Places are the
   * lanterns and boss arenas; farther than `near` it becomes 'id@metres' rounded to 10 m. The shell keeps the tallies.
   * @param {object} [fb] boss being fought @return {{area:number, by:string, place:string, trial:boolean}}
   */
  function deathInfo(fb) {
    const s = W.hurtBy; W.hurtBy = null;
    const by = !s ? 'other' : s.kind === 'boss' ? s.id : s.kind === 'fx' ? (fb ? fb.id : 'hazard') : EDEF[s.kind] ? s.kind : 'other';
    let best = null, bd = 1e9;
    for (const P of places()) { const d = dist2D(P.pos, player.pos); if (d < bd) { bd = d; best = P; } }
    const place = best.id + (bd <= best.near ? '' : '@' + Math.max(10, Math.round(bd / 10) * 10));
    return { area: areaOf(player.pos.x, player.pos.z), by, place, trial: !!story.trial };
  }
  const places = () => lanterns.map(l => ({ id: 'l.' + l.id, name: l.name, pos: l.pos, near: 18 })).concat(bosses.map(b => ({ id: 'b.' + b.id, name: b.name, pos: b.home, near: 30 })));
  /** Display name for a death cause key. @param {string} k @return {string} */
  function deathLabel(k) {
    const b = bosses.find(x => x.id === k); if (b) return b.name;
    if (EDEF[k]) return EDEF[k].name;
    return k === 'hazard' ? '機關與地形' : '其他';
  }
  /** Display text for a place key from deathInfo. @param {string} k @return {string} */
  function placeLabel(k) {
    const [id, m] = String(k).split('@'), P = places().find(x => x.id === id); if (!P) return '某處';
    if (m) return `離${P.name}約 ${m} 公尺`;
    return id[0] === 'b' ? `${P.name}的戰場` : `${P.name}旁`;
  }
  function respawn() {
    const L = player.rest; player.pos.copy(L.pos).add(new V3(-1.2, 0, -1.6)); player.yaw = Math.PI; setP('idle');
    restAt(L); W.over = null; call('death', false); cam.yaw = Math.PI; cam.pitch = 0.32;
    dropMarker.visible = !!player.dropped; if (player.dropped) dropMarker.position.copy(player.dropped.pos);
    if (story.echo) { story.echo = false; hel.defeated = true; resetBoss(hel); bellAltar.ready = true; }
    if (story.trial) { const tb = bosses.find(x => x.id === story.trial.id); if (tb) endTrial(tb, false); }
    story._helOn = false;
    for (const b of bosses) if (!b.defeated && (b.active || b.state !== 'dormant')) resetBoss(b);
    call('boss', null);
  }

  const ease2 = u => 1 - (1 - u) * (1 - u);
  /** Eased root-motion displacement between two times. @return {number} metres */
  const lungeD = (L, t0, t1, pw = 2) => { const e = t => { const u = clamp((t - L[0]) / (L[1] - L[0]), 0, 1); return 1 - Math.pow(1 - u, pw); }; return (e(t1) - e(t0)) * L[2]; };
  /**
   * Locomotion pose from a stride-locked phase: feet travel exactly as far as the body does, so nothing slides.
   * @param {number} ph phase (rad) @param {number} k 0..1 jog amount @param {number} sk 0..1 sprint amount @param {number} lean extra forward lean
   */
  function gaitPose(ph, k, sk, lean, br) {
    const s = Math.sin(ph), c = Math.cos(ph), A = (0.5 + 0.3 * sk) * k, Kn = (0.95 + 0.5 * sk) * k, Aa = (0.45 + 0.35 * sk) * k;
    return {
      ...BASE,
      llx: -A * s - 0.05 * k, rlx: A * s - 0.05 * k,
      lkx: 0.1 + Kn * Math.pow(Math.max(0, c), 1.5) + 0.12 * k, rkx: 0.1 + Kn * Math.pow(Math.max(0, -c), 1.5) + 0.12 * k,
      hy: -0.03 - (0.05 + 0.03 * sk) * k * Math.abs(s) - 0.02 * k + br * 0.2,
      sx: 0.06 + 0.12 * k + 0.2 * sk + lean + br, sy: 0.14 * s * k, nx: -(0.06 * k + 0.12 * sk),
      rax: -0.35 - Aa * 0.6 * s - 0.1 * sk, rfx: -0.55 - 0.4 * sk, wx: 0.75 + 0.45 * sk, raz: 0.05 * k,
      lax: -0.1 + Aa * s, lfx: -0.3 - 0.8 * sk - 0.25 * k, laz: 0.08,
    };
  }
  function updatePlayer(dt, inp) {
    const p = player; p.t += dt; p.inv = Math.max(0, p.inv - dt);
    if (p.buffT > 0) {
      p.buffT -= dt;
      if (p.buffT <= 0) { p.buffT = 0; call('toast', '燈刃的火熄了'); }
      else if (Math.floor(W.time * 24) % 3 === 0) burst(p.rig.tipB.getWorldPosition(new V3()), 1, 0xff9a40, { speed: 0.8, size: 0.06, life: 0.35, g: -2 });
    } buf.t -= dt; if (buf.t <= 0) buf.a = null; p.sinceRoll += dt;
    if (p.state !== 'roll') p.pose.tx = wrap(p.pose.tx); // a finished roll ends at 2π; never unwind it backwards
    const mag = inputDir(inp);
    if (p.lock && (!alive(p.lock) || dist2D(p.pos, p.lock.pos) > 28 || (p.lock.kind === 'boss' && !p.lock.active))) p.lock = null;
    consume(inp, mag);
    // guard: holding the button raises the blade; a fresh press first plays a short deflect (the parry motion)
    {
      const s0 = p.state, a0 = p.atk, fresh = W.time - p.guardPressT < 0.1;
      const canCancel = s0 === 'idle' || ((s0 === 'attack' || s0 === 'heavy') && a0 && p.t >= a0.cancel) || (s0 === 'roll' && p.t > 0.5) || (s0 === 'backstep' && p.t > 0.38) || (s0 === 'blockHit' && p.t > 0.2);
      if (p.guardHeld && fresh && canCancel && s0 !== 'deflect') { setP('deflect'); p.vel.multiplyScalar(0.3); if (p.lock) p.yaw = yawTo(p.pos, p.lock.pos); }
      else if (p.guardHeld && canCancel && s0 !== 'idle') setP('idle');
      p.guarding = p.guardHeld && (p.state === 'idle' || p.state === 'deflect' || p.state === 'blockHit');
    }
    let target;
    const st = p.state, prevSpd = Math.hypot(p.vel.x, p.vel.z);
    if (st === 'idle') {
      const sprint = inp.sprint && mag > 0.3 && p.st > 0 && !p.guarding;
      const top = sprint ? 6.8 : (p.guarding ? 1.8 : 4.3) * Math.min(1, mag * 1.15);
      const want = mag > 0.05 ? new V3(moveDir.x, 0, moveDir.z).normalize().multiplyScalar(top) : new V3();
      // Why exponential accel/decel: reaches 90% of top speed in ~0.16s and stops in ~0.1s — planted, never icy.
      const turning = prevSpd > 2.5 && want.lengthSq() > 1 && (p.vel.x * want.x + p.vel.z * want.z) / (prevSpd * want.length()) < -0.3;
      const rate = turning ? 26 : want.lengthSq() > prevSpd * prevSpd ? 14 : 20;
      p.vel.lerp(want, Math.min(1, dt * rate));
      if (sprint) { p.st -= 16 * dt; p.stDelay = 0.5; p.sprintT += dt; } else p.sprintT = Math.max(0, p.sprintT - dt * 4);
      const spd = Math.hypot(p.vel.x, p.vel.z);
      p.pos.addScaledVector(p.vel, dt);
      if (p.lock && !sprint) p.yaw += wrap(yawTo(p.pos, p.lock.pos) - p.yaw) * Math.min(1, dt * 12);
      else if (spd > 0.3 && mag > 0.05) p.yaw += wrap(Math.atan2(moveDir.x, moveDir.z) - p.yaw) * Math.min(1, dt * (sprint ? 11 : 16));
      // stride-locked gait
      const sk = clamp((spd - 4.3) / 2.5, 0, 1), k = clamp(spd / 4.3, 0, 1);
      const fwdV = fwd(p.yaw); const along = p.vel.x * fwdV.x + p.vel.z * fwdV.z; // backpedal when locked
      const half = lerp(1.15, 1.6, sk);
      p.walkPh += (spd * dt / half) * Math.PI * (along < -0.5 ? -1 : 1);
      const stepI = Math.floor(p.walkPh / Math.PI);
      if (stepI !== p.stepIdx) { p.stepIdx = stepI; if (spd > 1) { sfx.step(0.4 + 0.6 * k + 0.4 * sk); if (sk > 0.3) burst(p.pos.clone().setY(0.08), 3, 0x6b645a, { speed: 1.2, up: 1, size: 0.05, life: 0.4, g: 3 }); } }
      p.acc = lerp(p.acc, (spd - prevSpd) / Math.max(dt, 1e-3), Math.min(1, dt * 10));
      const br = Math.sin(W.time * 1.7) * 0.02 * (1 - k);
      target = k < 0.02 ? { ...BASE, ...GUARD, sx: GUARD.sx + br, rax: GUARD.rax + br } : gaitPose(p.walkPh, k, sk, clamp(p.acc * 0.012, -0.12, 0.12), br);
      if (k >= 0.02 && k < 0.35) target = mix({ ...BASE, ...GUARD }, target, k / 0.35);
      if (p.guarding) { const g = gaitPose(p.walkPh, Math.min(1, spd / 1.8) * 0.45, 0, 0, 0); target = { ...g, ...BLOCK, llx: BLOCK.llx + g.llx, rlx: BLOCK.rlx + g.rlx, lkx: BLOCK.lkx + g.lkx * 0.5, rkx: BLOCK.rkx + g.rkx * 0.5 }; }
      p.moveSpd = spd;
    } else if (st === 'roll' || st === 'backstep') {
      const back = st === 'backstep', dur = back ? 0.46 : 0.6, prev = p.t - dt;
      if (p.t > (back ? 0.03 : 0.05) && p.t < (back ? 0.26 : 0.44)) p.inv = Math.max(p.inv, 0.001);
      fwd(p.yaw, camF);
      p.pos.addScaledVector(camF, back ? -lungeD([0, 0.28, 2.1], prev, p.t) : lungeD([0.03, 0.48, 3.7], prev, p.t, 2.4));
      if (!back && prev < 0.42 && p.t >= 0.42) { sfx.land(); burst(p.pos.clone().setY(0.1), 6, 0x6b645a, { speed: 2, up: 1.2, size: 0.07, life: 0.45, g: 4 }); }
      if (back) target = kf(p.t, [[0, { ...BASE, ...GUARD }], [0.1, { ...BASE, hy: -0.12, sx: -0.3, rax: -0.6, lax: -0.6, llx: -0.7, lkx: 0.7, rlx: 0.3, rkx: 0.4, wx: 0.6 }], [0.32, { ...BASE, hy: -0.16, sx: 0.15, rax: -0.5, lax: -0.4, llx: -0.4, lkx: 0.8, rlx: 0.4, rkx: 0.6, wx: 0.7 }], [0.46, { ...BASE, ...GUARD }]]);
      else {
        const crouch = { ...BASE, hy: -0.16, sx: 0.55, hx: 0.3, llx: -0.9, lkx: 1.3, rlx: -0.2, rkx: 1.0, rax: -1.0, rfx: -1.1, lax: -1.0, lfx: -1.3, wx: 1.3 };
        const ball = { ...BASE, sx: 0.65, hx: 0.35, llx: -1.7, lkx: 2.1, rlx: -1.6, rkx: 2.2, rax: -1.3, rfx: -1.3, lax: -1.3, lfx: -1.4, wx: 1.4 };
        const land = { ...BASE, hy: -0.24, sx: 0.4, llx: -1.0, lkx: 1.4, rlx: 0.35, rkx: 0.9, rax: -0.6, rfx: -0.8, lax: -0.5, lfx: -0.6, wx: 0.9 };
        target = kf(p.t, [[0, crouch], [0.08, ball], [0.38, ball], [0.44, land], [0.6, { ...BASE, ...GUARD, hy: -0.08 }]]);
        target.tx = ss(clamp((p.t - 0.05) / 0.37, 0, 1)) * TAU; target.ty = -0.18 * Math.sin(Math.PI * clamp((p.t - 0.04) / 0.4, 0, 1));
      }
      if (p.t >= dur) { setP('idle'); if (!back) p.sinceRoll = 0; p.vel.copy(fwd(p.yaw)).multiplyScalar(back ? 0 : 1.2); }
    } else if (st === 'attack' || st === 'heavy' || st === 'crit') {
      const a = p.atk, prev = p.t - dt;
      if (a.lunge) { fwd(p.yaw, camF); p.pos.addScaledVector(camF, lungeD(a.lunge, prev, p.t) * (p.lungeK ?? 1)); }
      for (const L of a.lunges || []) { fwd(p.yaw, camF); p.pos.addScaledVector(camF, lungeD(L, prev, p.t) * (L[2] > 0 ? p.lungeK ?? 1 : 1)); }
      if (a.iframes && p.t >= a.iframes[0] && p.t <= a.iframes[1]) p.inv = Math.max(p.inv, 0.001);
      // Why spin the root instead of the pose: a real 360° turn reads at any camera angle; the hits are 360° so aim doesn't change
      if (a.spin) { const u = t => ss(clamp((t - a.spin[0]) / (a.spin[1] - a.spin[0]), 0, 1)); p.yaw += TAU * (u(p.t) - u(prev)); }
      for (const ev of a.events || []) if (prev < ev.t && p.t >= ev.t) playerEvent(ev.fn);
      // commit: only the first 0.09s may still steer (fixes "I pressed a direction just before attacking")
      if (p.t < 0.09) {
        if (p.lock && alive(p.lock)) p.yaw += wrap(yawTo(p.pos, p.lock.pos) - p.yaw) * Math.min(1, dt * 22);
        else if (mag > 0.2) p.yaw += wrap(Math.atan2(moveDir.x, moveDir.z) - p.yaw) * Math.min(1, dt * 18);
      }
      if (a.whoosh && prev < a.whoosh && p.t >= a.whoosh) sfx.swing(a.sw || (st === 'heavy' ? 2 : a.key === 'l2' || a.key === 'l3' ? 1.3 : 1));
      if (st === 'heavy' && prev < 0.1 && p.t >= 0.1) { shake(0.12); sfx.land(); }
      runHits(p, a, prev, p.t, [...enemies.filter(alive), ...(boss.active ? [boss] : [])]);
      hitWalls(p, a, prev, p.t);
      if (st === 'crit') critStep(prev);
      target = { ...BASE, ...a.pose(p.t) };
      if (p.t >= a.dur) { setP('idle'); p.chain = st === 'attack' ? p.chain : 0; p.crit = null; }
    } else if (st === 'heavyCharge') {
      p.charge = Math.min(1, p.t / 0.85);
      if (p.lock && alive(p.lock)) p.yaw += wrap(yawTo(p.pos, p.lock.pos) - p.yaw) * Math.min(1, dt * 6);
      else if (mag > 0.2) p.yaw += wrap(Math.atan2(moveDir.x, moveDir.z) - p.yaw) * Math.min(1, dt * 5);
      const tremble = p.charge >= 1 ? Math.sin(W.time * 60) * 0.015 : 0;
      target = { ...BASE, ...kf(p.charge, [[0, { rax: -2.4, rfx: -0.5, wx: -0.2, sx: -0.25, lax: -2.1, lfx: -0.5, llx: -0.45, lkx: 0.3, rlx: 0.4, rkx: 0.15, hy: -0.05 }], [1, { rax: -3.05, rfx: -0.55, wx: -0.45, sx: -0.52, hy: -0.12, lax: -2.6, lfx: -0.55, llx: -0.7, lkx: 0.6, rlx: 0.55, rkx: 0.3, nx: 0.15 }]]) };
      target.sx += tremble;
      if (p.charge >= 1 && Math.floor(W.time * 12) % 2) burst(p.rig.tipB.getWorldPosition(new V3()), 1, 0xffb070, { speed: 1, size: 0.05, life: 0.3, g: 0 });
      if (p.t - dt < 0.85 && p.t >= 0.85) sfx.charged();
      if (!p.heavyHeld || p.t > 1.6) {
        if (spend(24)) { const hv = WEAPONS[p.wpn].heavy; p.chargeMul = 1 + p.charge * 0.75; const c = p.charge; setP('heavy'); p.atk = hv; hv.key = hv.key || 'heavy'; p.charge = c; planLunge(hv); } else setP('idle');
      }
    } else if (st === 'heal') {
      const spd = mag * 1.4; if (mag > 0.05) { p.pos.addScaledVector(moveDir, spd * dt); p.yaw += wrap(Math.atan2(moveDir.x, moveDir.z) - p.yaw) * Math.min(1, dt * 6); }
      if (p.t - dt < 0.6 && p.t >= 0.6) { p.heals--; p.hp = Math.min(p.maxHp, p.hp + 55); p.fp = Math.min(p.maxFp, p.fp + 15); burst(p.pos.clone().setY(1.3), 18, 0xffb84d, { speed: 2, up: 3, size: 0.07, life: 0.7, g: -2 }); }
      target = { ...BASE, ...GUARD, ...kf(p.t, [[0, { lax: -0.2, lfx: -0.5 }], [0.45, { lax: -1.3, lfx: -1.6, lay: 0.5, laz: -0.3, nx: 0.25, hy: -0.06 }], [0.8, { lax: -1.3, lfx: -1.6, lay: 0.5, laz: -0.3, nx: 0.25, hy: -0.06 }], [1.15, { lax: -0.12, lfx: -0.3 }]]) };
      if (p.t > 1.15) setP('idle');
    } else if (st === 'deflect') {
      // snap the blade out to meet the blow, then settle into the block
      target = kf(p.t, [[0, { ...BASE, ...BLOCK, rax: -0.7, lax: -0.6, wx: 0.4, wy: 0.6 }], [0.07, { ...BASE, ...BLOCK, sy: -0.35, rax: -1.3, raz: 0.2, wx: -0.75, sx: 0.22 }], [0.3, { ...BASE, ...BLOCK }]]);
      if (p.lock && p.t < 0.1) p.yaw += wrap(yawTo(p.pos, p.lock.pos) - p.yaw) * Math.min(1, dt * 20);
      if (p.t > 0.3) setP('idle');
    } else if (st === 'blockHit') {
      target = kf(p.t, [[0, { ...BASE, ...BLOCK, sx: -0.12, hy: -0.16, rax: -0.95, lax: -0.95, lkx: 0.75, rkx: 0.6 }], [0.32, { ...BASE, ...BLOCK }]]);
      if (p.t > 0.32) setP('idle');
    } else if (st === 'guardBreak') {
      target = kf(p.t, [[0, { ...BASE, sx: -0.55, nx: -0.45, rax: 0.9, raz: -0.6, lax: 0.8, laz: 0.6, hy: -0.15, wx: 0.2, llx: 0.3, rlx: -0.4, rkx: 0.5 }], [0.6, { ...BASE, sx: 0.35, hy: -0.22, rax: 0.2, lax: 0.2, wx: 1.2, lkx: 0.8, rkx: 0.8 }], [1.0, { ...BASE, ...GUARD }]]);
      if (p.t > 1.0) setP('idle');
    } else if (st === 'stagger') {
      target = kf(p.t, [[0, { ...BASE, sx: -0.45, nx: -0.4, rax: 0.4, lax: 0.5, hy: -0.12, llx: 0.25, rlx: -0.35, rkx: 0.4, wx: 0.6 }], [0.42, { ...BASE, ...GUARD }]]);
      if (p.t > 0.42) setP('idle');
    } else if (st === 'knock') {
      target = { ...BASE, tx: -ss(p.t / 0.35) * 1.45, ty: -0.5 * ss(p.t / 0.35), rax: 0.5, lax: 0.5, llx: -0.5, rlx: -0.2, wx: 0.8 };
      if (p.t - dt < 0.33 && p.t >= 0.33) { sfx.land(); shake(0.2); burst(p.pos.clone().setY(0.1), 10, 0x6b645a, { speed: 2.5, up: 1.5, size: 0.08, life: 0.5, g: 4 }); }
      if (p.t > 1.05) { setP('getup'); p.inv = 0.45; }
    } else if (st === 'getup') {
      target = { ...BASE, tx: -1.45 * (1 - ss(p.t / 0.5)), ty: -0.5 * (1 - ss(p.t / 0.5)), llx: -1.2 * (1 - ss(p.t / 0.5)), lkx: 1.4 * (1 - ss(p.t / 0.5)), wx: 0.6 };
      if (p.t > 0.55) setP('idle');
    } else if (st === 'dead') {
      target = { ...BASE, ...kf(p.t, [[0, { sx: -0.3 }], [0.5, { hy: -0.45, sx: 0.4, llx: -1.4, lkx: 2.4, rlx: -1.4, rkx: 2.4, rax: 0.3, lax: 0.3, wx: 1 }], [1.2, { hy: -0.6, tx: 1.35, ty: -0.45, llx: -0.3, lkx: 0.6, rax: -2.4, lax: -2.4, wx: 1 }]]) };
      if (p.t > 1.1 && !W.over) { W.over = 'dead'; call('death', true); }
      if (p.t > 4.6) respawn();
    } else if (st === 'rest') {
      target = { ...BASE, hy: -0.42, llx: -1.5, lkx: 2.5, rlx: 0.2, rkx: 1.6, sx: 0.3, nx: 0.3, rax: -0.6, rfx: -0.9, wx: 1.2, lax: -0.9, lfx: -1 };
      if (p.t - dt < 0.9 && p.t >= 0.9) restAt(p.rest, true);
      if (p.t > 2.0) setP('idle');
    } else if (st === 'veil') {
      const v = p.veil; p.pos.addScaledVector(v.dir, 2.2 * dt); p.walkPh += (2.2 * dt / 0.9) * Math.PI;
      target = gaitPose(p.walkPh, 0.5, 0, 0, 0);
      if ((p.pos.x - v.pos.x) * v.dir.x + (p.pos.z - v.pos.z) * v.dir.z > 2.6) { setP('idle'); v.active = true; bossIntro(v.boss); }
    }
    if (st !== 'idle') { p.vel.multiplyScalar(Math.exp(-dt * 20)); p.sprintT = 0; p.acc = lerp(p.acc, 0, Math.min(1, dt * 8)); }
    // impulse (knockback) with friction
    if (p.impulse.lengthSq() > 0.01) { p.pos.addScaledVector(p.impulse, dt); p.impulse.multiplyScalar(Math.exp(-dt * 9)); }
    // stamina
    p.stDelay -= dt;
    if (p.stDelay <= 0 && !['attack', 'heavy', 'roll', 'backstep', 'heavyCharge'].includes(p.state)) p.st = Math.min(p.maxSt, p.st + (p.state === 'heal' ? 18 : p.guarding || p.state === 'blockHit' ? 16 : 45) * dt);
    p.st = Math.max(-10, p.st);
    // pick up dropped shards
    if (p.dropped && dist2D(p.pos, p.dropped.pos) < 1.2 && p.state !== 'dead') { p.shards += p.dropped.n; call('toast', '取回潮晶 ' + p.dropped.n); p.dropped = null; dropMarker.visible = false; sfx.pickup(); }
    // Pose blend: keyframed actions already ease, so blend near-instantly (no lag = no float); locomotion a bit softer.
    const k = st === 'idle' ? 18 : st === 'roll' || st === 'backstep' ? 45 : st === 'attack' || st === 'heavy' ? 40 : 24;
    p.pose = mix(p.pose, target, Math.min(1, dt * k));
    if (p.state === 'roll') { p.pose.tx = target.tx; p.pose.ty = target.ty; } // tumble angle must not lag or the roll looks floaty
  }
  function critStep(prev) {
    const c = player.crit; if (!c) return;
    if (prev < 0.58 && player.t >= 0.58) {
      const dmg = Math.round((c.kind === 'boss' ? 150 : 220) * player.dmgMul);
      c.hp -= dmg; c.flash = 0.12; c.hpShow = 4; hitstop(0.24); shake(0.85); sfx.hit(3); sfx.crit();
      const hp = c.pos.clone().setY(c.critY || 1.1);
      burst(hp, 40, 0xffd59a, { speed: 9, size: 0.08, life: 0.5 }); burst(hp, 20, 0xb8321f, { speed: 5, size: 0.1, life: 0.6 }); impact(hp, 0xffe2b0, 2.2); c.react = 1; c.jit = 0.2;
      FX.nums.push({ pos: hp, val: dmg, t: 0, kind: 'crit' });
      if (c.kind === 'boss') { if (c.hp <= 0) bossDie(c); else if (c.phase === 1 && c.hp <= c.maxHp * 0.5) c.pendingPhase = true; }
      else if (c.hp <= 0) enemyDie(c, player);
    }
  }

  // ------------------------------------------------------------ enemy AI
  function updateEnemy(e, dt) {
    if (e.dead) {
      e.t += dt;
      e.pose = mix(e.pose, { ...BASE, hy: -0.5, tx: e.kind === 'husk' ? 1.4 : -1.4, ty: -0.45, llx: -1, lkx: 1.6 }, Math.min(1, dt * 6));
      applyHuman(e.rig, e.pose); e.rig.root.visible = e.t < 1.6;
      return;
    }
    e.t += dt; e.cd -= dt; e.flash -= dt; e.hpShow -= dt;
    const pd = dist2D(e.pos, player.pos), pAlive = player.state !== 'dead';
    const husk = e.kind === 'husk', S = ST[e.kind];
    let target = S ? { ...BASE, ...S } : { ...BASE, hx: husk ? 0.35 : 0, sx: husk ? 0.2 : 0, rax: -0.4, wx: 0.6, lax: -0.1 };
    const face = (rate) => { e.yaw += wrap(yawTo(e.pos, player.pos) - e.yaw) * Math.min(1, dt * rate); };
    const turn = (max) => { const dy = wrap(yawTo(e.pos, player.pos) - e.yaw); e.yaw += clamp(dy, -max * dt, max * dt); return dy; }; // capped turn rate: you can out-circle it
    // roused by a 鐘僧's toll: faster, attacks more often, embers shed from the body
    const rz = e.rouse > 0 ? 1.3 : 1;
    if (e.rouse > 0) { e.rouse -= dt; e.cd -= dt * 0.8; if (rnd() < dt * 5) burst(e.pos.clone().setY((e.hitY || 1.2) + 0.2), 1, 0xffa040, { speed: 0.8, up: 1.5, size: 0.06, life: 0.6, g: -1 }); }
    if (e.kind === 'warden') { e.gpT += dt; if (e.gpT > 3 && e.gp < 5) e.gp = Math.min(5, e.gp + dt * 0.6); }
    e.react = Math.max(0, e.react - dt / 0.3); e.spd = e.state === 'chase' ? e.spd : lerp(e.spd, 0, Math.min(1, dt * 10));
    if (e.state === 'idle') {
      target.sx += Math.sin(W.time * 1.3 + e.home.x) * 0.05; target.nx += Math.sin(W.time * 0.7 + e.home.z) * 0.12; target.sz = Math.sin(W.time * 0.9 + e.home.x) * 0.06;
      if (pAlive && pd < e.sight) wakeEnemy(e, true);
    } else if (e.state === 'chase') {
      if (!pAlive || dist2D(e.pos, e.home) > 24) { e.state = 'return'; }
      else if (e.kind === 'crawler') {
        face(9);
        const tx = (player.pos.x - e.pos.x) / (pd || 1), tz = (player.pos.z - e.pos.z) / (pd || 1);
        let mx, mz;
        if (e.backT > 0) { e.backT -= dt; mx = -tx * 3.4; mz = -tz * 3.4; } // skitter back out of reach after a pounce
        else {
          // circle at pounce distance; the pack spreads because each picks its own side and flips now and then
          const far = pd > 7, rad = clamp((pd - 4.2) * 1.6, -3, far ? 5.2 : 3.5), tan = far ? 0 : 2.6 * e.orbit;
          mx = tx * rad - tz * tan; mz = tz * rad + tx * tan;
          if (rnd() < dt * 0.3) e.orbit *= -1;
        }
        e.pos.x += mx * dt * rz; e.pos.z += mz * dt * rz; e.spd = lerp(e.spd, Math.hypot(mx, mz) * rz, Math.min(1, dt * 10));
        e.walk += e.spd * dt / 0.5 * Math.PI; const a = Math.sin(e.walk), k = Math.min(1, e.spd / 3);
        Object.assign(target, { llx: target.llx + 0.5 * a * k, rlx: target.rlx - 0.5 * a * k, rax: target.rax - 0.45 * a * k, lax: target.lax + 0.45 * a * k, hy: target.hy - 0.04 * Math.abs(a) * k, sz: 0.1 * a * k });
        if (pd < 6 && e.cd <= 0 && e.backT <= 0) {
          e.state = 'attack'; e.t = 0; e.atk = EA.pounce; e.hitSet.clear();
          for (const o of enemies) if (o !== e && o.kind === 'crawler' && dist2D(o.pos, e.pos) < 9) o.cd = Math.max(o.cd, 0.7); // never the whole pack at once
        }
      } else if (e.kind === 'ringer') {
        face(3); e.tollCd -= dt;
        const want = pd < 5.5 ? -1.7 : pd > 10 ? 1.6 : 0; // keeps its distance and lets the others do the work
        e.spd = lerp(e.spd, want * rz, Math.min(1, dt * 5)); fwd(e.yaw, camF); e.pos.addScaledVector(camF, e.spd * dt);
        target.hy += Math.sin(W.time * 5) * 0.015 * Math.min(1, Math.abs(e.spd));
        if (pd < 2.4 && e.cd <= 0) { e.state = 'attack'; e.t = 0; e.atk = EA.bell; e.hitSet.clear(); }
        else if (e.tollCd <= 0 && pd < 15) { e.state = 'attack'; e.t = 0; e.atk = EA.toll; e.hitSet.clear(); e.tollCd = 8 + rnd() * 3; }
      } else if (e.kind === 'warden') {
        const dy = turn(1.25 * rz);
        e.spd = lerp(e.spd, pd > 2.6 && Math.abs(dy) < 1.2 ? 1.5 * rz : 0, Math.min(1, dt * 5));
        fwd(e.yaw, camF); e.pos.addScaledVector(camF, e.spd * dt);
        e.walk += e.spd * dt / 0.8 * Math.PI; const a = Math.sin(e.walk), k = Math.min(1, e.spd / 1.5);
        Object.assign(target, { llx: target.llx + 0.4 * a * k, rlx: target.rlx - 0.4 * a * k, lkx: target.lkx + 0.3 * Math.max(0, Math.cos(e.walk)) * k, hy: target.hy - 0.04 * Math.abs(a) * k });
        if (e.cd <= 0) {
          let atk = null;
          if (pd < 2.7 && Math.abs(dy) > 2.0) atk = EA.spin; // you got behind it: it swings round, slowly
          else if (Math.abs(dy) < 0.5) atk = pd < 2.0 ? EA.bash : pd < 3.6 ? EA.thrust : null;
          if (atk) { e.state = 'attack'; e.t = 0; e.atk = atk; e.hitSet.clear(); }
        }
      } else if (husk) {
        face(4);
        e.spd = lerp(e.spd, pd > 1.9 ? 2.3 * rz : 0, Math.min(1, dt * (pd > 1.9 ? 7 : 14)));
        fwd(e.yaw, camF); e.pos.addScaledVector(camF, e.spd * dt);
        e.walk += e.spd * dt / 0.72 * Math.PI; // stride-locked shamble with a dragging right leg
        const a = Math.sin(e.walk), c = Math.cos(e.walk), k = e.spd / 2.3;
        Object.assign(target, { llx: -0.5 * a * k, rlx: 0.35 * a * k - 0.1 * k, lkx: 0.15 + 0.85 * Math.max(0, c) * k, rkx: 0.15 + 0.45 * Math.max(0, -c) * k, hy: -0.05 * Math.abs(a) * k - 0.03,
          sy: 0.12 * a * k, sz: 0.07 * a * k, rax: -0.45 + 0.2 * a * k, lax: -0.3 - 0.35 * a * k, lfx: -0.5, nx: 0.1 * Math.abs(c) * k });
        if (pd < 2.5 && e.cd <= 0) { e.state = 'attack'; e.t = 0; e.atk = rnd() < 0.35 ? EA.hook2 : EA.hook; e.hitSet.clear(); }
      } else {
        face(5);
        e.spd = lerp(e.spd, pd < 4.5 ? -1.3 : 0, Math.min(1, dt * 6));
        fwd(e.yaw, camF); e.pos.addScaledVector(camF, e.spd * dt);
        Object.assign(target, { hy: Math.sin(W.time * 2.2 + e.home.x) * 0.03, sx: 0.08 - e.spd * 0.06, lax: -0.35, laz: 0.25, rax: -0.35, raz: -0.25, lfx: -0.5, rfx: -0.5 });
        if (e.cd <= 0) { e.state = 'attack'; e.t = 0; e.atk = pd < 2.6 ? EA.swipe : EA.throw; e.hitSet.clear(); }
      }
    } else if (e.state === 'return') {
      e.yaw += wrap(yawTo(e.pos, e.home) - e.yaw) * Math.min(1, dt * 4);
      fwd(e.yaw, camF); e.pos.addScaledVector(camF, 2.6 * dt);
      if (dist2D(e.pos, e.home) < 0.5) { e.state = 'idle'; e.hp = e.maxHp; e.yaw = e.homeYaw; }
      if (pAlive && pd < 8 && dist2D(e.pos, e.home) < 18) e.state = 'chase';
    } else if (e.state === 'attack') {
      const a = e.atk, prev = e.t - dt;
      if (inTrack(a.track, e.t)) { if (e.kind === 'warden') turn(1.6); else face(husk ? 3.2 : e.kind === 'crawler' ? 8 : 4); }
      if (a.spin && e.t > a.spin[0] && prev < a.spin[1]) e.yaw += Math.PI / (a.spin[1] - a.spin[0]) * (Math.min(e.t, a.spin[1]) - Math.max(prev, a.spin[0]));
      for (const [t0, t1, s] of a.moves || []) if (e.t > t0 && prev < t1) { fwd(e.yaw, camF); e.pos.addScaledVector(camF, s * (Math.min(e.t, t1) - Math.max(prev, t0))); }
      if ((a.whoosh && prev < a.whoosh && e.t >= a.whoosh) || (a.whoosh2 && prev < a.whoosh2 && e.t >= a.whoosh2)) sfx.swing(0.8);
      for (const ev of a.events || []) if (prev < ev.t && e.t >= ev.t && ev.fn === 'toll') tollWake(e);
      for (const ev of a.events || []) if (prev < ev.t && e.t >= ev.t && ev.fn === 'shoot') {
        const from = e.pos.clone().setY(2.1), aim = player.pos.clone().setY(1.1).add(player.impulse.clone().multiplyScalar(0));
        addShot(from, aim.sub(from).normalize()); sfx.throw();
      }
      runHits(e, a, prev, e.t, [player]);
      Object.assign(target, a.pose(e.t));
      if (e.t >= a.dur) {
        e.state = 'chase'; e.t = 0;
        e.cd = (e.novice && W.coach ? 1.4 : 0) + (husk ? 0.7 + rnd() * 1.3 : e.kind === 'crawler' ? 1.4 + rnd() * 1.6 : e.kind === 'warden' ? 1.1 + rnd() : e.kind === 'ringer' ? 2 : 1.8 + rnd() * 1.2);
        if (a === EA.pounce) e.backT = 0.7;
      }
    } else if (e.state === 'broken') {
      // shield knocked aside: arms wide, wide open for a riposte
      Object.assign(target, kf(e.t, [[0, { sx: -0.5, nx: -0.4, lax: 0.6, laz: 1.0, lfx: -0.2, rax: 0.6, raz: -0.4, hy: -0.1, llx: 0.3 }], [1.5, { sx: -0.3, lax: 0.3, laz: 0.6, rax: 0.3, hy: -0.15, lkx: 0.4, rkx: 0.4 }], [1.9, {}]]));
      if (e.t > 1.9) { e.state = 'chase'; e.t = 0; e.cd = 0.4; }
    } else if (e.state === 'stagger') {
      Object.assign(target, { sx: -0.4, nx: -0.4, rax: 0.4, lax: 0.4, hy: -0.1 });
      if (e.t > 1.0) { e.state = 'chase'; e.t = 0; e.cd = 0.4; }
    } else if (e.state === 'parried') {
      // knocked off balance: arms thrown wide, open for a riposte
      Object.assign(target, kf(e.t, [[0, { sx: -0.6, nx: -0.5, rax: 1.1, raz: -0.5, lax: 0.9, laz: 0.5, hy: -0.08, llx: 0.35, rlx: -0.3 }], [0.9, { sx: -0.35, rax: 0.6, lax: 0.6, hy: -0.18, lkx: 0.5, rkx: 0.5 }], [1.5, { sx: 0.1 }]]));
      if (e.t > 1.5) { e.state = 'chase'; e.t = 0; e.cd = 0.3; }
    } else if (e.state === 'critted') {
      const pt = player.t;
      Object.assign(target, pt < 0.58 ? { sx: -0.3, rax: 0.3, lax: 0.3 } : { sx: 0.6, hy: -0.4, llx: -1, lkx: 1.5, rax: 0.6, lax: 0.6 });
      if (player.state !== 'crit') { e.state = 'chase'; e.t = 0; }
    }
    if (e.impulse.lengthSq() > 0.01) { e.pos.addScaledVector(e.impulse, dt); e.impulse.multiplyScalar(Math.exp(-dt * 9)); }
    // flinch: an additive recoil layered on any action, so every hit visibly lands even when the enemy keeps attacking
    if (e.react > 0) { const r = ss(e.react) * (e.state === 'attack' ? 0.5 : 1); target = add(target, { sx: -0.45 * r, nx: -0.4 * r, hy: -0.08 * r, rax: 0.35 * r, lax: 0.3 * r, sy: 0.25 * r }); }
    e.pose = mix(e.pose, target, Math.min(1, dt * (e.state === 'attack' ? 30 : e.react > 0.5 ? 40 : 14)));
  }
  const inTrack = (tr, t) => { if (!tr) return false; for (let i = 0; i < tr.length; i += 2) if (t >= tr[i] && t <= tr[i + 1]) return true; return false; };

  // ------------------------------------------------------------ boss AI
  function setB(s, b = boss) { b.state = s; b.t = 0; b.hitSet.clear(); b.holdT = null; b.heldDone = false; b.linkN = 0; }
  /** Wake a boss and make it the focused one (HUD bar, camera framing, lock-on). */
  function startBoss(b = boss) {
    if (b.defeated) return;
    boss = b; b.active = true; setB('intro', b); W.stats.bossTries++;
    call('boss', { name: boss.name, hp: boss.hp, max: boss.maxHp }); sfx.music(true);
  }
  function pickBossAttack(d) {
    const p2 = vasku.phase === 2;
    let pool;
    if (d < 6) pool = p2 ? ['sweep', 'slam2', 'combo', 'claw', 'toll', 'toll', 'slam'] : ['sweep', 'slam', 'combo', 'claw', 'sweep'];
    else if (d < 11) pool = p2 ? ['leap', 'lash', 'rupture', 'slam2', 'rupture'] : ['leap', 'lash', 'slam', 'lash'];
    else pool = p2 ? ['leap', 'rupture', 'lash'] : ['leap', 'lash'];
    let k; for (let i = 0; i < 4; i++) { k = pool[Math.floor(rnd() * pool.length)]; if (k !== vasku.last) break; }
    if (vasku.trial && d < 9 && rnd() < 0.2 && vasku.last !== 'tidal') k = 'tidal';
    vasku.last = k; return k;
  }
  function bossEvent(fn) {
    const b = vasku;
    if (fn === 'tideRing') { // echo only: the slam keeps ringing outward, roll through each wave
      burst(b.pos.clone().setY(0.4), 28, 0x8ff5e6, { speed: 6, up: 3, size: 0.12, life: 0.6 }); addRing(b.pos, { r0: 1.2, speed: 7.5, max: 13, dmg: 20, col: 0x8ff5e6 }); shake(0.35); sfx.toll(); return;
    }
    if (fn === 'slamImpact') {
      const p = b.pos.clone().addScaledVector(fwd(b.yaw), 4.9); burst(p.clone().setY(0.3), 34, 0xd9e6e2, { speed: 7, up: 4, size: 0.14, life: 0.7 });
      addRing(p, { r0: 0.3, speed: 9, max: 3.2, dmg: 18 }); shake(0.6); sfx.slam();
    } else if (fn === 'leapStart') {
      b.leapFrom = b.pos.clone(); const lead = player.pos.clone();
      const v = lead.sub(b.pos); const L = v.length(); if (L > 13) v.multiplyScalar(13 / L);
      b.leapTo = b.pos.clone().add(v).addScaledVector(v.clone().normalize(), -0.5); sfx.swing(2);
    } else if (fn === 'leapLand') {
      burst(b.pos.clone().setY(0.3), 46, 0xd9e6e2, { speed: 9, up: 4, size: 0.16, life: 0.8 }); shake(0.9); sfx.slam();
      b.hitSet.clear(); runHits(b, { hits: [{ t0: 0, t1: 1, range: 3.6, arc: 360, dmg: 32, poise: 1, knock: true, w: 3 }] }, 0, 0.5, [player]);
      addRing(b.pos, { r0: 1, speed: 12, max: 6, dmg: 0 });
    } else if (fn === 'toll') {
      sfx.toll(); shake(0.45); addRing(b.pos, { r0: 2.5, speed: b.phase === 2 ? 11 : 9, max: 17, dmg: 24 });
      burst(b.pos.clone().setY(4.5), 26, 0x9ffcff, { speed: 6, size: 0.1, life: 0.8, g: 3 });
    } else if (fn === 'rupture') {
      sfx.slam(); shake(0.4);
      const dir = new V3().subVectors(player.pos, b.pos).setY(0).normalize();
      const side = new V3(dir.z, 0, -dir.x);
      for (let i = 0; i < 9; i++) { const p = b.pos.clone().addScaledVector(dir, 3 + i * 1.75); addSpike(p, 0.45 + i * 0.07, 22); }
      for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const p = b.pos.clone().addScaledVector(dir, 4 + i * 2.2).addScaledVector(side, s * (1.5 + i * 0.9)); addSpike(p, 0.75 + i * 0.09, 20); }
    }
  }
  function updateVasku(b, dt) {
    const r = b.rig;
    b.flash -= dt;
    if (b.state === 'dormant' || !b.rig.root.visible) {
      b.pose = mix(b.pose, { ...BB, by: -1.1, bx: 0.75, hx: 0.5, rax: -0.2, rfx: -0.2, lax: -0.2 }, Math.min(1, dt * 4));
      applyBoss(r, b.pose); r.root.position.copy(b.pos); r.root.rotation.y = b.yaw; return;
    }
    const sp = (b.phase === 2 ? 1.15 : 1) * trialSp(b);
    const bdt = dt * sp;
    b.t += bdt;
    const d = dist2D(b.pos, player.pos), pAlive = player.state !== 'dead';
    const face = rate => { b.yaw += wrap(yawTo(b.pos, player.pos) - b.yaw) * Math.min(1, dt * rate); };
    let target = { ...BB, bell: Math.sin(W.time * 1.2) * 0.03 };
    // poise regen
    b.poiseT += dt; if (b.poiseT > 3) b.poise = Math.min(b.maxPoise, b.poise + 16 * dt);
    if (b.state === 'intro') {
      target = kf(b.t, [[0, { ...BB, by: -1.1, bx: 0.75, hx: 0.5 }], [1.4, { ...BB, by: 0.3, bx: -0.35, hx: -0.4, raz: -0.5, laz: 0.6 }], [1.6, { ...BB, by: 0.1, bx: -0.2, bell: 0.25 }], [2.6, { ...BB }]]);
      if (b.t - bdt < 1.45 && b.t >= 1.45) { sfx.toll(); shake(0.4); addRing(b.pos, { r0: 2, speed: 14, max: 18, dmg: 0 }); }
      if (b.t > 2.6) { setB('idle', b); b.think = 0.5; }
    } else if (b.state === 'idle') {
      if (!pAlive) { target.bx = 0.1; }
      else {
        face(b.phase === 2 ? 2.6 : 2.0);
        b.think -= dt * (b.trial ? b.trial.think : 1);
        fwd(b.yaw, camF);
        let mv = 0;
        if (d > 6.5) { b.pos.addScaledVector(camF, (b.phase === 2 ? 3.4 : 2.7) * dt); mv = 1; }
        else { camR.set(camF.z, 0, -camF.x); b.pos.addScaledVector(camR, b.strafe * 1.2 * dt); mv = 0.5; if (rnd() < dt * 0.4) b.strafe *= -1; }
        target.lx = Math.sin(W.time * 5) * 0.25 * mv; target.by = -Math.abs(Math.sin(W.time * 5)) * 0.12 * mv;
        if (b.pendingPhase) { b.pendingPhase = false; setB('phase', b); }
        else if (b.think <= 0) { const k = pickBossAttack(d); b.atk = BA[k]; b.atkKey = k; setB('attack', b); }
      }
    } else if (b.state === 'attack') {
      const prev = flowAtk(b, bdt, BA, d), a = b.atk;
      if (inTrack(a.track, b.t) || b.holdT > 0) face(b.phase === 2 ? 3.6 : 2.8);
      for (const [t0, t1, s] of a.moves || []) if (b.t > t0 && prev < t1) { fwd(b.yaw, camF); b.pos.addScaledVector(camF, s * sp * (Math.min(b.t, t1) - Math.max(prev, t0)) / sp * sp); }
      if ((a.whoosh && prev < a.whoosh && b.t >= a.whoosh) || (a.whoosh2 && prev < a.whoosh2 && b.t >= a.whoosh2)) sfx.bigSwing();
      for (const ev of a.events || []) if (prev < ev.t && b.t >= ev.t) bossEvent(ev.fn);
      if (b.atkKey === 'leap' && b.leapFrom && b.t > 0.66 && b.t <= 1.36 + bdt) {
        const u = clamp((b.t - 0.66) / 0.7, 0, 1); b.pos.lerpVectors(b.leapFrom, b.leapTo, ss(u)); b.jumpY = Math.sin(Math.PI * u) * 4.5;
      } else b.jumpY = 0;
      runHits(b, a, prev, b.t, [player]);
      target = { ...BB, ...a.pose(b.t) }; if (b.holdT > 0) target.bx = (target.bx || 0) + Math.sin(W.time * 34) * 0.025;
      if (b.t >= a.dur) {
        setB('idle', b); b.leapFrom = null;
        b.think = b.phase === 2 ? 0.25 + rnd() * 0.6 : 0.55 + rnd() * 0.9;
        if (b.phase === 2 && rnd() < 0.28 && d < 7) { b.think = 0; } // occasional chained follow-up
      }
    } else if (b.state === 'broken') {
      target = kf(b.t, [[0, { ...BB, by: 0.1, bx: -0.4 }], [0.5, { ...BB, by: -1.0, bx: 0.85, hx: 0.6, rax: 0.1, lax: 0.1, lfx: -0.2 }]]);
      if (b.t > 3.0) { setB('idle', b); b.think = 0.2; }
    } else if (b.state === 'critted') {
      target = kf(player.t, [[0, { ...BB, by: -1.0, bx: 0.85, hx: 0.6 }], [0.58, { ...BB, by: -1.0, bx: 0.85, hx: 0.6 }], [0.7, { ...BB, by: -0.5, bx: -0.5, hx: -0.6, bz: 0.3 }], [1.6, { ...BB, by: -1.2, bx: 0.6, bz: 0.2 }]]);
      if (b.t > 2.4) { setB('idle', b); b.think = 0.4; }
    } else if (b.state === 'phase') {
      target = kf(b.t, [[0, { ...BB, by: -0.8, bx: 0.7 }], [0.9, { ...BB, by: 0.5, bx: -0.55, hx: -0.6, raz: -1.3, laz: 1.3, rax: -0.5, lax: -0.5 }], [1.1, { ...BB, by: 0.2, bx: -0.3, bell: 0.35, raz: -1, laz: 1 }], [1.6, { ...BB, bell: -0.3, raz: -1, laz: 1 }], [3.2, { ...BB }]]);
      if (b.t - bdt < 1.05 && b.t >= 1.05) {
        b.phase = 2; sfx.toll(); sfx.toll(); shake(1); hitstop(0.12);
        r.cracks.forEach(c => (c.material.emissiveIntensity = 2.2)); r.eyeM.emissiveIntensity = 5;
        burst(b.pos.clone().setY(4.6), 60, 0xff9a4a, { speed: 9, size: 0.12, life: 1, g: 6 });
        addRing(b.pos, { r0: 2, speed: 16, max: 9, dmg: 0, push: 1 });
        call('toast', '鳴殼的鐘裂開了');
      }
      if (b.t > 3.2) { setB('idle', b); b.think = 0.3; }
    } else if (b.state === 'dead') {
      target = kf(b.t, [[0, { ...BB, by: 0.2, bx: -0.5, hx: -0.7 }], [1.4, { ...BB, by: -1.5, bx: 1.0, hx: 0.6, rax: 0.2, lax: 0.2 }]]);
      if (b.t > 1.2 && r.bellMesh.visible) { r.bellMesh.visible = false; burst(b.pos.clone().setY(4), 90, 0x6fd6b8, { speed: 10, size: 0.18, life: 1.4, g: 9 }); sfx.shatter(); shake(1); }
      if (b.t > 3.2) { r.root.visible = false; }
    }
    if (b.impulse.lengthSq() > 0.01) { b.pos.addScaledVector(b.impulse, dt); b.impulse.multiplyScalar(Math.exp(-dt * 6)); }
    b.react = Math.max(0, b.react - dt / 0.32);
    if (b.react > 0) { const k = ss(b.react) * (b.state === 'attack' ? 0.4 : 1); target = add(target, { bx: -0.14 * k, by: -0.1 * k, hx: -0.3 * k, bz: 0.06 * k }); }
    b.pose = mix(b.pose, target, Math.min(1, dt * (b.state === 'attack' ? 22 : b.react > 0.5 ? 30 : 8)));
    applyBoss(r, b.pose);
    r.root.position.set(b.pos.x, b.jumpY || 0, b.pos.z); r.root.rotation.y = b.yaw;
  }
  function bossDie(b = boss) {
    if (b.trial && story.trial) story.trial.time = W.time - story.trial.t0;
    b.hp = 0; b.dead = true; b.defeated = true; b.active = false; setB('dead', b);
    W.slow = 0.25; W.slowT = 2.2; shake(1); hitstop(0.3); sfx.bossDie(); sfx.music(false);
    player.shards += b.shards || 3000; for (const v of veils) if (v.boss === b) v.active = false; if (player.lock === b) player.lock = null;
    clearFX(); W.stats.kills = (W.stats.kills || 0) + 1;
    setTimeout0(() => { call('boss', null); onBossDown(b); }, 2.6);
  }
  const timers = [];
  function setTimeout0(fn, s) { timers.push({ fn, t: s }); }

  // ------------------------------------------------------------ effects update
  function updateFX(dt) {
    for (let i = 0; i < NP; i++) {
      const q = FX.parts[i];
      if (q.life > 0) {
        q.life -= dt; q.vel.y -= q.g * dt; q.pos.addScaledVector(q.vel, dt);
        if (q.pos.y < 0.03) { q.pos.y = 0.03; q.vel.multiplyScalar(0.5); q.vel.y *= -0.3; }
        const s = q.size * Math.max(0, q.life / q.max);
        _m.compose(q.pos, _q, _s.set(s, s, s));
      } else _m.makeScale(0, 0, 0);
      partMesh.setMatrixAt(i, _m);
    }
    partMesh.instanceMatrix.needsUpdate = true;
    for (let i = FX.rings.length - 1; i >= 0; i--) {
      const R = FX.rings[i]; R.r += R.speed * dt;
      R.mesh.scale.set(R.r, 1, R.r); R.mesh.material.opacity = 0.6 * (1 - R.r / R.max);
      const pd = dist2D(R.c, player.pos);
      if (!R.hit && (R.dmg > 0 || R.push) && Math.abs(pd - R.r) < 0.7 + player.r && !invuln(player) && player.state !== 'dead') {
        R.hit = true;
        if (R.dmg > 0) damage({ pos: R.c, yaw: 0, kind: 'fx' }, player, { dmg: R.dmg, w: 2, knock: false });
        else { player.impulse.copy(player.pos).sub(R.c).setY(0).normalize().multiplyScalar(10); setP('stagger'); }
      }
      if (R.r >= R.max) { scene.remove(R.mesh); FX.rings.splice(i, 1); }
    }
    for (let i = FX.spikes.length - 1; i >= 0; i--) {
      const S = FX.spikes[i]; S.t += dt;
      S.dec.material.opacity = S.t < 0 ? 0.55 * (1 + Math.sin(W.time * 30) * 0.2) * ss(1 + S.t / 0.5) : Math.max(0, 0.4 - S.t);
      S.sp.position.y = S.t < 0 ? -2.4 : S.t < 0.08 ? lerp(-2.4, 0, S.t / 0.08) : S.t < 1.0 ? 0 : lerp(0, -2.6, (S.t - 1) / 0.5);
      if (S.t >= 0 && S.t - dt < 0) { burst(S.p.clone().setY(0.4), 8, 0x9ffcff, { speed: 5, size: 0.08 }); sfx.spike(); }
      if (!S.hit && S.t >= 0 && S.t < 0.18 && dist2D(S.p, player.pos) < 1.05 + player.r && !invuln(player) && player.state !== 'dead') { S.hit = true; damage({ pos: S.p, yaw: 0, kind: 'fx' }, player, { dmg: S.dmg, w: 2 }); }
      if (S.t > 1.5) { scene.remove(S.dec); scene.remove(S.sp); FX.spikes.splice(i, 1); }
    }
    for (let i = FX.shots.length - 1; i >= 0; i--) {
      const S = FX.shots[i]; S.life -= dt; S.p.addScaledVector(S.v, dt); S.m.position.copy(S.p);
      const chest = player.pos.clone().setY(1.1);
      let gone = S.life <= 0 || S.p.y < 0 || walkSD(S.p.x, S.p.z) > 1.5;
      if (!gone && S.p.distanceTo(chest) < 0.6 && !invuln(player) && player.state !== 'dead') { damage({ pos: S.p.clone().sub(S.v), yaw: 0, kind: 'fx' }, player, { dmg: 13, w: 1 }); gone = true; }
      if (gone) { burst(S.p, 8, 0xb8fff7, { speed: 3, size: 0.06 }); scene.remove(S.m); FX.shots.splice(i, 1); }
    }
    for (let i = FX.pshots.length - 1; i >= 0; i--) {
      const S = FX.pshots[i]; S.life -= dt; S.p.addScaledVector(S.v, dt); S.m.position.copy(S.p); S.src.pos.copy(S.p).addScaledVector(S.v, -0.05);
      if (Math.floor(W.time * 40) % 2) burst(S.p, 1, S.col, { speed: 0.6, size: S.wave ? 0.12 : 0.07, life: 0.3, g: -1 });
      let gone = S.life <= 0 || walkSD(S.p.x, S.p.z) > 1.5;
      for (const tg of [...enemies.filter(alive), ...(boss.active ? [boss] : [])]) {
        if (gone || S.hit.has(tg)) continue;
        if (dist2D(S.p, tg.pos) < S.r + tg.r) { S.hit.add(tg); damage(S.src, tg, S.h); if (!S.pierce) gone = true; }
      }
      if (gone) { burst(S.p, 14, S.col, { speed: 4, size: 0.08, life: 0.4 }); impact(S.p, S.col, 1.2); scene.remove(S.m); FX.pshots.splice(i, 1); }
    }
    for (let i = FX.nums.length - 1; i >= 0; i--) { FX.nums[i].t += dt; if (FX.nums[i].t > 1.1) FX.nums.splice(i, 1); }
  }

  // ------------------------------------------------------------ collisions
  const _blk = [];
  function resolve(e) {
    for (let it = 0; it < 3; it++) {
      const d = walkSD(e.pos.x, e.pos.z) + e.r;
      if (d > 0) {
        const h = 0.05, gx = walkSD(e.pos.x + h, e.pos.z) - walkSD(e.pos.x - h, e.pos.z), gz = walkSD(e.pos.x, e.pos.z + h) - walkSD(e.pos.x, e.pos.z - h), gl = Math.hypot(gx, gz) || 1;
        e.pos.x -= gx / gl * d; e.pos.z -= gz / gl * d;
      }
    }
    _blk.length = 0;
    if (!gate.open) _blk.push(gate);
    if (!gate2.open) _blk.push(gate2);
    for (const w of walls) if (w.active) _blk.push(w);
    if (rubble.active) _blk.push(rubble);
    for (const v of veils) if (v.active && v.boss && !v.boss.defeated && !(e === player && player.state === 'veil')) _blk.push(v);
    for (const B of _blk) {
      const dx = e.pos.x - B.pos.x, dz = e.pos.z - B.pos.z, ox = B.hx + e.r - Math.abs(dx), oz = B.hz + e.r - Math.abs(dz);
      if (ox > 0 && oz > 0) { if (ox < oz) e.pos.x += Math.sign(dx || 1) * ox; else e.pos.z += Math.sign(dz || 1) * oz; }
    }
  }
  function separate(a, b) {
    const dx = a.pos.x - b.pos.x, dz = a.pos.z - b.pos.z, d = Math.hypot(dx, dz), m = a.r + b.r;
    if (d < m && d > 1e-4) { const push = (m - d) / d; const wa = b.kind === 'boss' ? 1 : 0.5; a.pos.x += dx * push * wa; a.pos.z += dz * push * wa; b.pos.x -= dx * push * (1 - wa); b.pos.z -= dz * push * (1 - wa); }
  }

  // ------------------------------------------------------------ camera
  const cam = { yaw: Math.PI, pitch: 0.32, dist: 5.6, obj: new THREE.PerspectiveCamera(56, 16 / 9, 0.1, 600), look: new V3(0, 1.5, 0), pos: new V3(), fov: 56 };
  cam.obj.position.set(0, 3, 5);
  /**
   * Third-person follow. Why split smoothing: horizontal follow is stiff (no rubber-band drift behind the player),
   * vertical is soft (no bob from the gait). Lock-on keeps both fighters framed. Shake is trauma² with a roll component.
   */
  function updateCamera(dt, inp) {
    if (cineCam) return;
    const p = player;
    if (p.lock && alive(p.lock)) {
      const want = yawTo(p.pos, p.lock.pos), d = dist2D(p.pos, p.lock.pos);
      cam.yaw += wrap(want - cam.yaw) * Math.min(1, dt * (d < 2.5 ? 4 : 9));
      const big = p.lock.kind === 'boss' && p.lock.r > 1.2;
      cam.pitch = lerp(cam.pitch, big ? clamp(0.1 + 1.7 / Math.max(d, 2), 0.1, 0.42) : 0.28, Math.min(1, dt * 4));
    } else {
      cam.yaw -= (inp.lookX || 0) * 0.0032; cam.pitch = clamp(cam.pitch + (inp.lookY || 0) * 0.0026, -0.3, 1.1);
    }
    const dist = boss.active ? (boss.r > 1.2 ? 7.0 : 6.0) : cineCam ? cam.dist : 5.2;
    cam.dist = lerp(cam.dist, dist, Math.min(1, dt * 2));
    const lockOn = p.lock && alive(p.lock);
    const tx = lockOn ? lerp(p.pos.x, p.lock.pos.x, 0.28) : p.pos.x, tz = lockOn ? lerp(p.pos.z, p.lock.pos.z, 0.28) : p.pos.z;
    const ty = lockOn ? lerp(1.5, p.lock.lockY || 1.2, 0.25) : 1.5;
    const kh = Math.min(1, dt * 20), kv = Math.min(1, dt * 7);
    cam.look.x += (tx - cam.look.x) * kh; cam.look.z += (tz - cam.look.z) * kh; cam.look.y += (ty - cam.look.y) * kv;
    const cp = Math.cos(cam.pitch);
    const want = new V3(cam.look.x - Math.sin(cam.yaw) * cp * cam.dist, cam.look.y + Math.sin(cam.pitch) * cam.dist + 0.35, cam.look.z - Math.cos(cam.yaw) * cp * cam.dist);
    // keep the camera out of cliffs by pulling it in along the boom
    for (let i = 0; i < 8; i++) { if (want.y > groundH(want.x, want.z) + 0.5) break; want.lerp(cam.look, 0.2); }
    // and in front of pillars: shorten the boom to where it would enter one (ray vs circle in xz)
    { const dx = want.x - cam.look.x, dz = want.z - cam.look.z, L2 = dx * dx + dz * dz; let tMin = 1;
      if (L2 > 1e-4) for (const [bx, bz, br, bh] of camBlockers) {
        const fx = cam.look.x - bx, fz = cam.look.z - bz, R = br + 0.35, b = fx * dx + fz * dz, c = fx * fx + fz * fz - R * R, disc = b * b - L2 * c;
        if (disc <= 0 || c < 0) continue; const t0 = (-b - Math.sqrt(disc)) / L2;
        if (t0 > 0 && t0 < tMin && want.y < bh + 0.5) tMin = t0;
      }
      if (tMin < 1) { const k = Math.max(0.12, tMin - 0.04); want.set(cam.look.x + (want.x - cam.look.x) * k, lerp(cam.look.y, want.y, k), cam.look.z + (want.z - cam.look.z) * k); } }
    cam.pos.lerp(want, Math.min(1, dt * 24));
    const s = W.shake * W.shake, t = W.time * 53;
    cam.obj.position.set(cam.pos.x + (Math.sin(t) + Math.sin(t * 2.3) * 0.5) * s * 0.22, cam.pos.y + Math.sin(t * 1.3 + 1) * s * 0.24, cam.pos.z + Math.cos(t * 0.9) * s * 0.22);
    cam.obj.lookAt(cam.look);
    cam.obj.rotateZ(Math.sin(t * 0.7) * s * 0.035);
    const fovT = 56 + (p.state === 'idle' && p.sprintT > 0.2 ? 4 : 0) - (W.freeze > 0 && W.shake > 0.6 ? 2 : 0);
    cam.fov = lerp(cam.fov, fovT, Math.min(1, dt * 6)); if (Math.abs(cam.obj.fov - cam.fov) > 0.01) { cam.obj.fov = cam.fov; cam.obj.updateProjectionMatrix(); }
    W.shake = Math.max(0, W.shake - dt * 2.2);
  }

  const pTrail = makeTrail(0xffc890, 1), bTrail = makeTrail(0xff9a50, 0.8), cTrail = makeTrail(0xffd2a0, 0.6);
  // ------------------------------------------------------------ main update
  /**
   * Advance one frame. @param {number} realDt seconds @param {object} inp input snapshot @return {void}
   * Time: O(entities + particles). Hit-stop freezes simulation but keeps camera shake + effects alive.
   */
  function update(realDt, inp = {}) {
    realDt = Math.min(realDt, 1 / 20);
    W.time += realDt;
    { const g = !!inp.guard; if (g && !player.guardPrev) { player.parryWin = W.time - player.guardPressT < 0.6 ? 0.1 : 0.2; player.guardPressT = W.time; } // spamming shrinks the window
      player.guardPrev = g; player.guardHeld = g; }
    for (let i = timers.length - 1; i >= 0; i--) { timers[i].t -= realDt; if (timers[i].t <= 0) { const f = timers[i].fn; timers.splice(i, 1); f(); } }
    if (W.slowT > 0) { W.slowT -= realDt; if (W.slowT <= 0) W.slow = 1; }
    let dt = realDt * W.slow;
    if (W.freeze > 0) { W.freeze -= realDt; dt = 0; }
    W.flash = Math.max(0, W.flash - realDt * 3);
    if (cine) { updateCine(realDt); if (inp.events) for (const e of inp.events) if (e === 'use' || e === 'roll' || e === 'light') cineNext(); inp = { events: [] }; }
    if (dt > 0) {
      updatePlayer(dt, inp);
      // far-away idle enemies sleep (hidden, not simulated) so three areas cost about one area per frame
      for (const e of enemies) { const far = dist2D(e.pos, player.pos) > Q.enemyFar && e.state === 'idle'; if (far) e.rig.root.visible = false; else if (!e.dead && !e.rig.root.visible) e.rig.root.visible = true; e.sleep = far; if (!far && !cine) updateEnemy(e, dt); }
      for (const b of bosses) if ((b.state !== 'dormant' || dist2D(b.pos, player.pos) < 80) && (!cine || b.state === 'intro' || b.state === 'dead' || b.state === 'dormant')) b.upd(b, dt);
      updateFX(dt);
      // collisions
      const live = enemies.filter(alive);
      for (const e of live) { separate(e, player); for (const f of live) if (f !== e) separate(e, f); }
      if (boss.active && !boss.dead && boss.state !== 'attack') separate(player, boss);
      else if (boss.active && !boss.dead) { const d = dist2D(player.pos, boss.pos); if (d < boss.r + player.r && !(boss.atkKey === 'leap' && boss.t > 0.6 && boss.t < 1.36)) separate(player, boss); }
      resolve(player); live.forEach(resolve); if (boss.active) resolve(boss);
    } else {
      if (inp.events) for (const e of inp.events) if (e === 'lock') toggleLock(); // never drop a lock press during hit-stop
      consumeEventsDuringFreeze(inp);
    }
    // apply visuals
    applyHuman(player.rig, player.pose);
    player.rig.root.position.copy(player.pos); player.rig.root.rotation.y = player.yaw;
    secondary(player.rig, dt, Math.hypot(player.vel.x, player.vel.z) + (player.state === 'roll' ? 4 : 0), player.acc, W.time);
    for (const e of enemies) {
      if (e.rig.bellGlow) e.rig.bellGlow.emissiveIntensity = e.state === 'attack' && e.atk === EA.toll && e.t < 1.4 ? 0.3 + 3.5 * Math.min(1, e.t / 1.2) * (0.75 + 0.25 * Math.sin(W.time * 40)) : 0.25;
      if (e.sleep) continue; if (!e.dead) applyHuman(e.rig, e.pose); e.rig.root.position.copy(e.pos); e.rig.root.rotation.y = e.yaw; flashMats(e.rig.mats, e.flash > 0); secondary(e.rig, dt, Math.abs(e.spd), 0, W.time); }
    for (const b of bosses) flashMats(b.rig.mats, b.flash > 0);
    // hit-stop shiver: the struck body trembles while time is frozen (sells mass without moving the sim)
    for (const e of [player, ...enemies, ...bosses]) {
      e.jit = Math.max(0, (e.jit || 0) - realDt);
      if (W.freeze > 0 && e.jit > 0) { const a = e.kind === 'boss' ? 0.08 : 0.045; e.rig.root.position.x += (rnd() - 0.5) * a; e.rig.root.position.z += (rnd() - 0.5) * a; }
    }
    // weapon trails (frozen during hit-stop so the arc hangs in the air on contact)
    if (dt > 0) {
      player.rig.root.updateMatrixWorld(true);
      const ps = player.state;
      trailStep(pTrail, player.rig.tipA, player.rig.tipB, (ps === 'attack' || ps === 'heavy' || ps === 'crit') && hitWin(player.atk, player.t), dt);
      for (const e of enemies) {
        e.trail ||= makeTrail(e.kind === 'husk' ? 0x8fe8dc : 0xb9fff6, 0.5);
        const on = !e.dead && e.state === 'attack' && e.atk && e.atk.hits && hitWin(e.atk, e.t);
        if (on || e.trail.pts.length) { e.rig.root.updateMatrixWorld(true); trailStep(e.trail, e.rig.tipA, e.rig.tipB, on, dt); }
      }
      for (const b of bosses) {
        const bon = b.state === 'attack' && hitWin(b.atk, b.t);
        if (b === vasku) {
          if (bon || bTrail.pts.length || cTrail.pts.length) { b.rig.root.updateMatrixWorld(true); trailStep(bTrail, b.rig.tipA, b.rig.tipB, bon && b.atkKey !== 'claw' && b.atkKey !== 'rupture', dt); trailStep(cTrail, b.rig.ctipA, b.rig.ctipB, bon && b.atkKey === 'claw', dt); }
        } else if (bon || b.trail.pts.length) { b.rig.root.updateMatrixWorld(true); trailStep(b.trail, b.rig.tipA, b.rig.tipB, bon && b.atk.hits && b.atk.hits.length, dt); }
      }
    }
    for (const F of flashes) if (F.m.visible) {
      F.t += realDt; const u = F.t / 0.16;
      if (u >= 1) { F.m.visible = false; continue; }
      F.m.quaternion.copy(cam.obj.quaternion); F.m.rotateZ(F.t * 4);
      F.m.scale.setScalar(F.s * (0.5 + 1.3 * ease2(Math.min(1, F.t / 0.05)))); F.m.material.opacity = 1 - u * u;
    }
    for (const p of pickups) if (!p.taken) { p.mesh.rotation.y += realDt * 2; p.mesh.position.y = 0.6 + Math.sin(W.time * 3 + p.pos.x) * 0.12; }
    dropMarker.rotation.y += realDt * 3;
    gate.k = lerp(gate.k, gate.open ? 1 : 0, Math.min(1, realDt * 3)); gate.door.position.y = gate.k * 3.6;
    gate2.k = lerp(gate2.k, gate2.open ? 1 : 0, Math.min(1, realDt * 3)); gate2.door.position.y = gate2.k * 3.6;
    for (const w of walls) if (w.active) { // tells: breathing crack light, drifting motes, a draft you can hear close by
      const d = dist2D(player.pos, w.pos), near = clamp(1 - (d - 2) / 6, 0, 1);
      w.crackM.emissiveIntensity = 0.3 + 0.25 * Math.sin(W.time * 1.7 + w.pos.z) + 0.9 * near;
      if (d < 18 && Math.random() < realDt * 2.2) { const s0 = seed; burst(new V3(w.crackAt.x, 0.4 + Math.random() * 2.2, w.crackAt.z + (Math.random() - 0.5) * 1.4), 1, 0xcff6ef, { speed: 0.5, up: 0.25, size: 0.05, life: 1.6, g: -0.3, dir: new V3(w.side * 0.7, 0.15, 0), spread: 0.4 }); seed = s0; } // cosmetic: leave the seeded stream untouched
      w.draftT -= realDt; if (d < 5 && w.draftT <= 0) { sfx.draft(near); w.draftT = 3 + Math.random() * 2; }
    }
    for (const w of walls) if (!w.active && w.mesh.visible) { w.k += realDt; w.mesh.scale.setScalar(Math.max(0.01, 1 - w.k * 1.6)); w.mesh.position.y = -w.k * 2; if (w.k > 0.6) w.mesh.visible = false; }
    runeMat.emissiveIntensity = 1.3 + Math.sin(W.time * 2.2) * 0.5;
    if (landmarks[0]) landmarks[0].win.opacity = 0.55 + Math.sin(W.time * 0.7) * 0.25 + Math.sin(W.time * 3.1) * 0.05;
    for (const v of veils) { v.mesh.visible = v.active && !!v.boss && !v.boss.defeated; v.mesh.material.opacity = 0.28 + Math.sin(W.time * 2 + v.pos.x) * 0.06; }
    if (rubble.mesh.visible && !rubble.active) { rubble.k = (rubble.k || 0) + realDt; rubble.mesh.position.y = -rubble.k * 2.2; if (rubble.k > 2) rubble.mesh.visible = false; }
    for (const L of lanterns) L.light.intensity = 16 + Math.sin(W.time * 9 + L.pos.z) * 2 + Math.sin(W.time * 23) * 1.5;
    if (story.trial && W.assist) story.trial.assist = true;
    updateAtmosphere(realDt); updateStory(realDt); if (W.coach && !cine) coach();
    updateCamera(realDt, inp);
    sun.position.set(player.pos.x - 34, 30, player.pos.z + 24); sun.target.position.copy(player.pos); rim.position.set(player.pos.x + 26, 16, player.pos.z - 34); rim.target.position.copy(player.pos);
    const u = cine ? null : nearbyUse(); call('prompt', player.state === 'idle' && u ? u.text : null);
  }
  function consumeEventsDuringFreeze(inp) { for (const e of inp.events || []) if (e !== 'lock') { buf.a = e; buf.t = 0.4; if (e === 'heavyDown') player.heavyHeld = true; if (e === 'heavyUp') player.heavyHeld = false; } }
  function flashMats(list, on) { for (const m of list) m.emissive && (on ? m.emissive.setRGB(0.9, 0.9, 0.85) : m.userData.e0 !== undefined ? m.emissive.setHex(m.userData.e0) : (m.userData.e0 = m.emissive.getHex())); }

  // ------------------------------------------------------------ public API
  return {
    THREE, scene, camera: cam.obj, cam, sun, sky, setQuality, Q, chunks, player, enemies, W, FX, gate, gate2, walls, breakWall, loreSpots, loreCount, landmarks, HIDDEN, HROOM, veil, pickups, lanterns, walkSD, groundH, update, BA, PA, EA,
    hud() {
      const lt = player.lock && alive(player.lock) ? player.lock : null;
      return {
        hp: player.hp, maxHp: player.maxHp, st: Math.max(0, player.st), maxSt: player.maxSt, heals: player.heals, maxHeals: player.maxHeals, shards: player.shards,
        fp: Math.max(0, player.fp), maxFp: player.maxFp, wpn: WEAPONS[player.wpn].name, spell: player.spells.length ? SPELLS[player.spells[player.spell]].name : null, buff: player.buffT,
        boss: boss.active || (boss.dead && boss.t < 3) ? { hp: Math.max(0, boss.hp), max: boss.maxHp, name: boss.name, phase: boss.phase } : null,
        lock: lt ? lt.pos.clone().setY(lt.lockY || 1.3) : null,
        bars: enemies.filter(e => alive(e) && e.hpShow > 0).map(e => ({ pos: e.pos.clone().setY(2.5), f: e.hp / e.maxHp })),
        flash: W.flash, state: player.state, crit: !!findCritTargetSafe(),
      };
    },
    setAspect(a) { cam.obj.aspect = a; cam.obj.updateProjectionMatrix(); },
    get boss() { return boss; }, bosses, vasku, ilei, odrin, hel, veils, rubble, npc, bellAltar, story, AREAS,
    /** Everything the attributes / equipment screens show. Read-only snapshot. */
    gear() {
      const a = player.attrs, L = levelOf(a), cost = levelCost(L);
      return {
        level: L, cost, shards: player.shards, canLevel: canLevel(), max: MAX_ATTR,
        attrs: ATTRS.map(x => ({ id: x.id, name: x.name, desc: x.desc, v: a[x.id] })),
        stats: { hp: player.maxHp, st: player.maxSt, fp: player.maxFp, ar: ratingOf(player.wpn, a) },
        preview: Object.fromEntries(ATTRS.map(x => { const n = { ...a, [x.id]: a[x.id] + 1 }; return [x.id, { hp: statHp(n.vig) + player.bonusHp, st: statSt(n.end), fp: statFp(n.lamp), ar: ratingOf(player.wpn, n) }]; })),
        weapons: Object.keys(WEAPONS).map(id => { const w = WEAPONS[id]; return { id, name: w.name, desc: w.desc, art: w.art.name, artDesc: w.art.desc, artFp: w.art.fp, owned: player.owned.includes(id), on: player.wpn === id,
          scale: Object.entries(w.scale).map(([k, g]) => ATTRS.find(x => x.id === k).name + ' ' + g).join('、'), req: Object.entries(w.req).map(([k, v]) => ATTRS.find(x => x.id === k).name + ' ' + v).join('、'), ok: meetsReq(w), ar: ratingOf(id, a) }; }),
        spells: Object.keys(SPELLS).map(id => ({ id, name: SPELLS[id].name, desc: SPELLS[id].desc, fp: SPELLS[id].fp, owned: player.spells.includes(id), on: player.spells[player.spell] === id, slot: player.spells.indexOf(id) })),
      };
    },
    levelUp, recalc, equip, setSpell, get canLevel() { return canLevel(); }, WEAPONS, SPELLS, ATTRS, levelCost, statHp, statSt, statFp, attackPower,
    get cine() { return cine; }, startTrial, endTrial, trialList, TRIAL, TRIAL_BOSS, get trialsOpen() { return trialsOpen(); }, cineNext, cineSkip: skipCine, deathLabel, placeLabel, save: saveData, load, travel, choose, afterEnding, playCine, areaOf, surrender, get canSurrender() { return canSurrender(); }, SURRENDER_P, ENDINGS,
    debug: { setP, startBoss, respawn, resetBoss, bossDie, findCritTarget, talkNpc, finalChoice, bossIntro },
  };
  function findCritTargetSafe() { try { return player.state === 'idle' || player.state === 'attack' ? findCritTarget() : null; } catch { return null; } }
}
