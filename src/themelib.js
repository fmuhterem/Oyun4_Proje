// Procedural 3D diorama backdrop themes (toy-diorama style, low-poly).
// Each theme = ONE merged vertex-colored Lambert mesh (opaque set dressing) +
// ONE merged additive vertex-colored mesh (glow: crystals/lava/aurora) + a
// gradient sky sphere + <=3 drifting cloud meshes + <=1 particle Points +
// <=1 dragon silhouette  ->  <= 8 draw calls, <= ~8k tris per theme.
// No extra lights, no shadows, no textures. Animations are a handful of
// transform updates; the manager freezes them while dragging / on low profile.
import * as THREE from "three";
import { mergeGeometries } from "./world.js";

// Polyhedron geoms (Icosahedron detail-0) are NON-indexed while all other
// primitives are indexed — mergeGeometries returns null on mixed input.
// Normalize everything to non-indexed before merging.
function mergeVC(list){
  const parts = list.map(g => (g.index ? g.toNonIndexed() : g));
  list.forEach((g, i) => { if(parts[i] !== g) g.dispose(); });
  return mergeGeometries(parts, false);
}

// ---------- shared materials (created once, never disposed) ----------
const lambert = new THREE.MeshLambertMaterial({ vertexColors: true });
const glowAdd = new THREE.MeshBasicMaterial({
  vertexColors: true, transparent: true, opacity: 0.88,
  blending: THREE.AdditiveBlending, depthWrite: false
});
const skyMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false });
const cloudMat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.92, depthWrite: false });

// ---------- tiny helpers ----------
function mulberry32(seed){
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const _c = new THREE.Color();
function paint(geo, hex, jit = 0.07, r){
  const n = geo.attributes.position.count;
  const cols = new Float32Array(n * 3);
  _c.setHex(hex);
  const cr = _c.r, cg = _c.g, cb = _c.b;
  for(let i = 0; i < n; i++){
    const j = r ? 1 + (r() * 2 - 1) * jit : 1;
    cols[i*3] = cr * j; cols[i*3+1] = cg * j; cols[i*3+2] = cb * j;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  return geo;
}
const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const _m = new THREE.Matrix4();
function xf(geo, x, y, z, o = {}){
  _e.set(o.rx || 0, o.ry || 0, o.rz || 0); _q.setFromEuler(_e);
  _p.set(x, y, z); _s.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1);
  _m.compose(_p, _q, _s);
  geo.applyMatrix4(_m);
  return geo;
}
// gradient sky sphere (vertex color by height)
function skyGeo(topHex, botHex, r = 44){
  const g = new THREE.IcosahedronGeometry(r, 1);
  const pos = g.attributes.position, n = pos.count;
  const cols = new Float32Array(n * 3);
  const a = _c.setHex(topHex).clone(), b = new THREE.Color(botHex);
  for(let i = 0; i < n; i++){
    const t = THREE.MathUtils.clamp((pos.getY(i) / r + 1) * 0.5, 0, 1);
    _c.copy(b).lerp(a, Math.pow(t, 0.8));
    cols[i*3] = _c.r; cols[i*3+1] = _c.g; cols[i*3+2] = _c.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  return g;
}
// radial-colored low-poly ground disc
function groundGeo(rIn, rOut, y, hexIn, hexOut, seed, jitterY = 0.22){
  const g = new THREE.CircleGeometry(rOut, 30, 0, Math.PI * 2);
  g.rotateX(-Math.PI / 2);
  const r = mulberry32(seed), pos = g.attributes.position, n = pos.count;
  const cols = new Float32Array(n * 3);
  const a = new THREE.Color(hexIn), b = new THREE.Color(hexOut);
  for(let i = 0; i < n; i++){
    const x = pos.getX(i), z = pos.getZ(i);
    const d = Math.min(1, Math.hypot(x, z) / rOut);
    pos.setY(i, y + (r() * 2 - 1) * jitterY * Math.min(1, d * 1.4));
    _c.copy(a).lerp(b, Math.pow(d, 0.75));
    cols[i*3] = _c.r; cols[i*3+1] = _c.g; cols[i*3+2] = _c.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  g.computeVertexNormals();
  return g;
}
// prop factories (each returns painted+placed geometry) --------------------
function rock(r, hex, x, y, z, seed, flat = 0.7){
  const g = new THREE.IcosahedronGeometry(r, 0);
  const rr = mulberry32(seed);
  xf(g, x, y, z, { rx: rr()*3, ry: rr()*3, rz: rr()*3, sx: 1, sy: flat, sz: 1 });
  return paint(g, hex, 0.12, rr);
}
function cone(r, h, seg, hex, x, y, z, o = {}){
  return paint(xf(new THREE.ConeGeometry(r, h, seg), x, y, z, o), hex, 0.08, mulberry32((x*13+z*7)|0));
}
function blob(r, hex, x, y, z, o = {}){
  return paint(xf(new THREE.SphereGeometry(r, 7, 5), x, y, z, o), hex, 0.05, mulberry32((x*11+z*3)|0));
}
function crystal(r, h, hex, x, y, z, o = {}){
  const g = new THREE.ConeGeometry(r, h, 5);
  g.translate(0, h / 2, 0);
  return paint(xf(g, x, y, z, o), hex, 0.15, mulberry32((x*17+z*5)|0));
}
// stylized dragon silhouette (merged into ONE geometry)
function dragonGeo(hex){
  const parts = [];
  const P = (g, x,y,z, o={}) => parts.push(xf(g, x,y,z, o));
  P(new THREE.IcosahedronGeometry(0.9, 0), 0, 0, 0, { sx: 1.9, sy: 0.55, sz: 0.8 });      // body
  P(new THREE.ConeGeometry(0.34, 1.6, 5), 0, 0.42, 0.95, { rx: Math.PI / 2 - 0.5 });      // neck
  P(new THREE.BoxGeometry(0.5, 0.34, 0.9), 0, 0.78, 1.55);                                 // head
  P(new THREE.ConeGeometry(0.12, 0.7, 4), -0.16, 0.95, 1.5, { rx: -0.7 });                 // horn L
  P(new THREE.ConeGeometry(0.12, 0.7, 4), 0.16, 0.95, 1.5, { rx: -0.7 });                  // horn R
  P(new THREE.IcosahedronGeometry(0.5, 0), 0, -0.05, -1.15, { sx: 1.6, sy: 0.5, sz: 0.7 }); // tail
  P(new THREE.ConeGeometry(0.1, 1.1, 4), 0, -0.05, -2.1, { rx: Math.PI / 2 + 0.5 });       // tail spike
  // wings: two flattened swept triangles (separate geometries — xf mutates!)
  P(new THREE.ConeGeometry(1.5, 0.9, 3), -1.35, 0.35, -0.15, { rz: 1.15, sz: 0.28 });
  P(new THREE.ConeGeometry(1.5, 0.9, 3), 1.35, 0.35, -0.15, { rz: -1.15, sx: -1, sz: 0.28 });
  const g = mergeVC(parts.map(p => paint(p, hex, 0.05, mulberry32(7))));
  parts.forEach(p => p.dispose());
  return g;
}
// drifting cloud = merged flattened spheres (one mesh per cloud)
function cloudGeo(hex, seed){
  const r = mulberry32(seed), parts = [];
  const n = 4 + (r() * 3 | 0);
  for(let i = 0; i < n; i++){
    const s = new THREE.SphereGeometry(0.8 + r() * 0.9, 7, 5);
    parts.push(xf(s, (i - n/2) * 0.9 + r() * 0.4, r() * 0.35, (r() - 0.5) * 0.8,
      { sx: 1.5, sy: 0.55, sz: 1.1 }));
  }
  const g = mergeVC(parts.map(p => paint(p, hex, 0.04, r)));
  parts.forEach(p => p.dispose());
  return g;
}
// particle field (snow / embers) — one Points per theme
function pointsField(count, area, size, hex, seed, additive){
  const r = mulberry32(seed);
  const pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
  _c.setHex(hex);
  for(let i = 0; i < count; i++){
    pos[i*3]   = area.x0 + r() * (area.x1 - area.x0);
    pos[i*3+1] = area.y0 + r() * (area.y1 - area.y0);
    pos[i*3+2] = area.z0 + r() * (area.z1 - area.z0);
    const j = 0.75 + r() * 0.5;
    col[i*3] = _c.r * j; col[i*3+1] = _c.g * j; col[i*3+2] = _c.b * j;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({
    size, map: softDotTex(), transparent: true, depthWrite: false,
    vertexColors: true, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    sizeAttenuation: true, opacity: additive ? 0.95 : 0.85
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.userData.area = area;
  return pts;
}
let _softDot = null;
function softDotTex(){
  if(_softDot) return _softDot;
  const cv = document.createElement("canvas"); cv.width = cv.height = 64;
  const x = cv.getContext("2d");
  const gr = x.createRadialGradient(32, 32, 2, 32, 32, 30);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.6, "rgba(255,255,255,.55)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  _softDot = new THREE.CanvasTexture(cv);
  return _softDot;
}

// ---------- theme palette ----------
const SKY = {
  varsayilan_acik_mavi: ["#8fd0ff", "#eef8ff"],
  ejderha_dagi_magarasi: ["#120a24", "#3d2054"],
  zumrut_ova: ["#6fa8e8", "#ffd9a3"],
  volkan_kalbi: ["#2a0d12", "#ff8a4a"],
  karli_zirve: ["#0d1f42", "#a8d8ff"],
  bulut_adalari: ["#c86bff", "#8ff2e4"]
};
const FOG = {
  varsayilan_acik_mavi: ["#cfe6ff", 17, 44],
  ejderha_dagi_magarasi: ["#241533", 15, 40],
  zumrut_ova: ["#f5cf9e", 17, 46],
  volkan_kalbi: ["#571f16", 16, 44],
  karli_zirve: ["#bcdcff", 17, 44],
  bulut_adalari: ["#ffc4ec", 17, 44]
};

// =====================================================================
// THEME BUILDERS — each returns { group, update(t,dt), fog }
// Board stays clear: |x|<4.4 && -4.5<z<7.5 is kept free of tall props.
// =====================================================================
function buildVarsayilan(){
  const r = mulberry32(101), solid = [], glow = [], anim = [];
  solid.push(groundGeo(4.6, 22, -1.02, 0xdceeff, 0x9cc4f2, 11, 0.10));
  // soft lavender platform disc under the board
  solid.push(paint(xf(new THREE.CylinderGeometry(5.4, 5.8, 0.5, 26), 0, -1.18, 0), 0xcfe4ff, 0.03, r));
  // distant soft hills
  for(let i = 0; i < 7; i++){
    const a = (i / 7) * Math.PI * 2 + r() * 0.5;
    const rad = 12 + r() * 5;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad - 2;
    if(Math.abs(x) < 5 && z > -6 && z < 8) continue;
    solid.push(blob(2.2 + r() * 1.6, i % 2 ? 0xa9c8f0 : 0x93b8e8, x, -0.7, z,
      { sx: 1.4, sy: 0.42, sz: 1.1, ry: r() * 3 }));
  }
  // floating pastel cubes (toy blocks echoing the game, kept desaturated) —
  // merged into ONE mesh that bobs/rotates as a group (+1 draw call total)
  const fc = [0xffb3c8, 0xbfe3ff, 0xc9f2c7, 0xffe3a3];
  const fcParts = [];
  for(let i = 0; i < 6; i++){
    fcParts.push(xf(new THREE.BoxGeometry(0.5 + r() * 0.4, 0.5 + r() * 0.4, 0.5 + r() * 0.4, 2),
      (r()-0.5)*16, 3.5 + r() * 4.5, -7 - r() * 6, { ry: r() * 3 }));
  }
  const fcMesh = new THREE.Mesh(mergeVC(fcParts.map((p, i) => paint(p, fc[i % 4], 0.05, r))), lambert);
  fcMesh.userData = { y0: 0, sp: 0.5, ph: 0, groupBob: true };
  anim.push(fcMesh);
  // clouds
  const clouds = [];
  for(let i = 0; i < 3; i++){
    const m = new THREE.Mesh(cloudGeo(0xffffff, 300 + i), cloudMat);
    m.position.set(-14 + i * 9 + r() * 3, 7.5 + r() * 3, -9 - r() * 5);
    m.scale.setScalar(1.6 + r());
    m.userData = { sp: 0.25 + r() * 0.3, x0: m.position.x };
    clouds.push(m); anim.push(m);
  }
  return finish("varsayilan_acik_mavi", solid, glow, anim, { clouds });
}

function buildCave(){
  const r = mulberry32(202), solid = [], glow = [], anim = [];
  // dark cave shell: giant inward rock ring + ground
  solid.push(groundGeo(5.0, 22, -1.02, 0x2a1c3e, 0x120a20, 21, 0.3));
  solid.push(paint(xf(new THREE.CylinderGeometry(6.2, 7.4, 1.4, 24), 0, -1.6, 0), 0x3a2a52, 0.08, r));
  // arch of rocks behind the board (cave wall)
  for(let i = 0; i < 9; i++){
    const t = (i / 8 - 0.5) * 2.4;
    const x = t * 5.6, z = -8.5 - Math.abs(t) * 1.8 - r() * 1.5;
    const h = 5.5 + (1 - Math.abs(t)) * 4.5 + r() * 2;
    solid.push(rock(1.7 + r() * 1.1, i % 2 ? 0x4a3560 : 0x372850, x, h * 0.4 - 0.8, z, 40 + i, 1.15));
  }
  // side walls
  for(const sx of [-1, 1]) for(let i = 0; i < 4; i++){
    solid.push(rock(1.5 + r(), 0x3d2b55, sx * (7.5 + i * 1.6), 0.5 + r() * 2.5, -4 + i * 2.2, 60 + i + sx, 1.1));
  }
  // stalactites hanging from above (back half only)
  for(let i = 0; i < 8; i++){
    const x = -8 + i * 2.3 + r(), z = -9 - r() * 4;
    solid.push(cone(0.5 + r() * 0.5, 2.2 + r() * 2.4, 5, 0x2c1f42, x, 8.5 - r() * 1.5, z,
      { rx: Math.PI + (r() - 0.5) * 0.2 }));
  }
  // glowing crystals on walls/ground (additive)
  const crys = [[-5.5,0.4,-6.5,1.4],[5.2,0.2,-7.2,1.1],[-6.8,-0.2,-3,1.8],[6.6,-0.3,-2.5,1.5],[-3.5,0.1,-9.5,2.0],[3.8,0.3,-10,1.6]];
  for(const [x,y,z,s] of crys)
    glow.push(crystal(0.34*s, 1.7*s, 0x7fe8ff, x, y, z, { rz: (r()-0.5)*0.5, rx: (r()-0.5)*0.4 }));
  glow.push(crystal(0.3, 1.4, 0xc77dff, -6.9, -0.5, -6.8, { rz: 0.4 }));
  // lava cracks: glowing seams in the floor + wall bases
  for(let i = 0; i < 5; i++){
    const x = -5 + i * 2.4 + r() * 0.8, z = -2.5 - r() * 4;
    glow.push(paint(xf(new THREE.BoxGeometry(0.16, 0.05, 1.6 + r() * 1.6, 1), x, -0.98, z,
      { ry: r() * 0.9 - 0.45 }), 0xff7a2a, 0.1, r));
  }
  // gold piles (treasure hoard feel)
  for(const [x,z,s] of [[-6.4,-5.8,1],[6.2,-6.2,1.2],[-5.8,-8.6,0.8]]){
    solid.push(paint(xf(new THREE.ConeGeometry(0.9*s, 0.7*s, 7), x, -0.6, z, { ry: r()*3 }), 0xd9a83f, 0.1, r));
    solid.push(paint(xf(new THREE.IcosahedronGeometry(0.4*s, 0), x + 0.5, -0.85, z + 0.3, { sy: 0.6 }), 0xffd977, 0.1, r));
  }
  // static dragon silhouette looming on the back wall
  const dg = new THREE.Mesh(dragonGeo(0x1c1030), lambert);
  dg.position.set(0.5, 4.6, -11.5); dg.rotation.y = 0.15; dg.scale.setScalar(1.5);
  anim.push(dg); // slow hover bob only
  dg.userData = { y0: 4.6, ph: 0, sp: 0.7 };
  // ember/dust motes
  const embers = pointsField(60, { x0: -9, x1: 9, y0: -0.5, y1: 7, z0: -11, z1: -1 }, 0.09, 0xffb066, 404, true);
  anim.push(embers);
  return finish("ejderha_dagi_magarasi", solid, glow, anim, { embers });
}

function buildMeadow(){
  const r = mulberry32(303), solid = [], glow = [], anim = [];
  solid.push(groundGeo(4.8, 22, -1.02, 0xa4d98c, 0x5da35f, 31, 0.35));
  solid.push(paint(xf(new THREE.CylinderGeometry(5.6, 6.1, 0.6, 26), 0, -1.2, 0), 0x7cc46e, 0.05, r));
  // rolling hills ring
  for(let i = 0; i < 8; i++){
    const a = (i / 8) * Math.PI * 2 + r() * 0.4;
    const rad = 10.5 + r() * 4;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad - 2;
    if(Math.abs(x) < 5.2 && z > -5 && z < 8) continue;
    solid.push(blob(2.6 + r() * 1.8, i % 2 ? 0x8fd07e : 0x6fbf63, x, -0.9, z,
      { sx: 1.5, sy: 0.5, sz: 1.2, ry: r() * 3 }));
  }
  // distant purple mountains
  for(let i = 0; i < 6; i++){
    const x = -13 + i * 5.2 + r() * 2, z = -15 - r() * 4;
    solid.push(cone(2.6 + r() * 1.8, 6 + r() * 4, 5, i % 2 ? 0x8d7bb8 : 0x7a68a8, x, 1.6, z, { ry: r() }));
    solid.push(cone(1.4, 2.2, 5, 0xf4f1ff, x, 4.6 + r() * 1.5, z, { ry: r() })); // snow caps
  }
  // trees (cone stacks + trunk), seeded scatter
  for(let i = 0; i < 9; i++){
    const x = (r() - 0.5) * 22, z = -12 + r() * 19;
    if(Math.abs(x) < 4.6 && z > -4.5 && z < 7.5) continue;
    const y = -0.95, s = 0.8 + r() * 0.9;
    solid.push(paint(xf(new THREE.CylinderGeometry(0.09*s, 0.13*s, 0.7*s, 5), x, y + 0.3*s, z), 0x8a5a33, 0.1, r));
    solid.push(cone(0.75*s, 1.6*s, 6, 0x3f9e4d, x, y + 1.3*s, z));
    solid.push(cone(0.55*s, 1.2*s, 6, 0x4fb45e, x, y + 2.1*s, z));
  }
  // flowers: tiny bright buds (kept matte, below block saturation)
  const fl = [0xff8fb3, 0xffd166, 0xffffff, 0xc39bff];
  for(let i = 0; i < 14; i++){
    const x = (r() - 0.5) * 18, z = -10 + r() * 15;
    if(Math.abs(x) < 4.4 && z > -4 && z < 7) continue;
    solid.push(paint(xf(new THREE.IcosahedronGeometry(0.09 + r() * 0.05, 0), x, -0.82 + r() * 0.1, z), fl[i % 4], 0.05, r));
  }
  // rocks
  for(let i = 0; i < 5; i++){
    const x = (r() - 0.5) * 20, z = -11 + r() * 16;
    if(Math.abs(x) < 4.4 && z > -4 && z < 7) continue;
    solid.push(rock(0.4 + r() * 0.5, 0x9aa7b5, x, -0.8, z, 500 + i, 0.6));
  }
  // clouds + dragon flyer
  const clouds = [];
  for(let i = 0; i < 4; i++){
    const m = new THREE.Mesh(cloudGeo(0xffffff, 600 + i), cloudMat);
    m.position.set(-15 + i * 10 + r() * 4, 8 + r() * 3.5, -10 - r() * 6);
    m.scale.setScalar(1.8 + r() * 0.8);
    m.userData = { sp: 0.2 + r() * 0.25, x0: m.position.x };
    clouds.push(m); anim.push(m);
  }
  const dg = new THREE.Mesh(dragonGeo(0x3a2b52), lambert);
  dg.scale.setScalar(1.3); dg.userData = { fly: true, y0: 7.5, ph: 2 };
  anim.push(dg);
  return finish("zumrut_ova", solid, glow, anim, { clouds, dragon: dg });
}

function buildVolcano(){
  const r = mulberry32(404), solid = [], glow = [], anim = [];
  solid.push(groundGeo(5.0, 22, -1.02, 0x3a3234, 0x17120f, 41, 0.4));
  solid.push(paint(xf(new THREE.CylinderGeometry(6.0, 7.2, 1.6, 22), 0, -1.5, 0), 0x2c2622, 0.06, r));
  // basalt platform chunks
  for(let i = 0; i < 8; i++){
    const a = (i / 8) * Math.PI * 2 + r() * 0.4;
    const rad = 6.4 + r() * 2.6;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad - 1;
    if(Math.abs(x) < 4.6 && z > -4 && z < 7.5) continue;
    solid.push(rock(0.9 + r() * 1.1, i % 2 ? 0x4a4038 : 0x3a322c, x, -0.4 + r() * 0.8, z, 700 + i, 0.85));
  }
  // distant volcano cone with glowing crater
  solid.push(cone(5.2, 8.5, 7, 0x4a2c26, 0, 2.6, -17, { ry: 0.4 }));
  solid.push(cone(2.0, 1.6, 7, 0x33201c, 0, 6.6, -17.4, { ry: 0.4 }));
  glow.push(paint(xf(new THREE.CircleGeometry(1.5, 10), 0, 7.0, -16.6, { rx: -Math.PI / 2 + 0.35 }), 0xff5a1e, 0.15, r));
  // lava rivers: glowing winding strips on the ground
  const lavaPaths = [
    [[-7,-4.5],[ -4,-6],[ -1,-5.5],[ 2,-7.5]],
    [[7,-3],[ 5,-5.5],[ 8,-7.5]],
    [[-8,1],[-5,-0.5],[-2,-1.5]]
  ];
  for(const path of lavaPaths){
    for(let i = 0; i < path.length - 1; i++){
      const [x1,z1] = path[i], [x2,z2] = path[i+1];
      const mx = (x1+x2)/2, mz = (z1+z2)/2;
      const len = Math.hypot(x2-x1, z2-z1) + 0.4;
      const ang = Math.atan2(x2-x1, z2-z1);
      glow.push(paint(xf(new THREE.BoxGeometry(0.3, 0.06, len, 1), mx, -0.97, mz,
        { ry: ang, rx: 0 }), 0xff6a1e, 0.2, r));
    }
  }
  // lava pool glow near front-left
  glow.push(paint(xf(new THREE.CircleGeometry(1.1, 12), -6.8, -0.96, 3.4, { rx: -Math.PI/2 }), 0xff7a26, 0.15, r));
  // obsidian shards
  for(let i = 0; i < 6; i++){
    const x = (r()-0.5)*18, z = -9 + r()*14;
    if(Math.abs(x) < 4.4 && z > -4 && z < 7) continue;
    solid.push(crystal(0.3 + r()*0.25, 1.2 + r()*1.2, 0x1c1a22, x, -0.9, z, { rz: (r()-0.5)*0.7 }));
  }
  // rising embers
  const embers = pointsField(90, { x0: -10, x1: 10, y0: -0.5, y1: 9, z0: -14, z1: 4 }, 0.11, 0xffa040, 808, true);
  anim.push(embers);
  return finish("volkan_kalbi", solid, glow, anim, { embers });
}

function buildSnow(){
  const r = mulberry32(505), solid = [], glow = [], anim = [];
  solid.push(groundGeo(4.8, 22, -1.02, 0xf2f8ff, 0xbcd8f0, 51, 0.28));
  solid.push(paint(xf(new THREE.CylinderGeometry(5.7, 6.3, 0.7, 24), 0, -1.25, 0), 0xdceeff, 0.03, r));
  // snowy peaks ring
  for(let i = 0; i < 7; i++){
    const a = (i / 7) * Math.PI * 2 + r() * 0.5;
    const rad = 11 + r() * 4.5;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad - 2;
    if(Math.abs(x) < 5 && z > -6 && z < 8) continue;
    const h = 4 + r() * 3.5;
    solid.push(cone(2.4 + r() * 1.4, h, 5, 0xd7e6f7, x, h*0.32 - 0.9, z, { ry: r() }));
    solid.push(cone(1.1, h*0.42, 5, 0xffffff, x, h*0.32 - 0.9 + h*0.4, z, { ry: r() }));
  }
  // pine trees
  for(let i = 0; i < 9; i++){
    const x = (r() - 0.5) * 22, z = -11 + r() * 17;
    if(Math.abs(x) < 4.6 && z > -4.5 && z < 7.5) continue;
    const y = -0.95, s = 0.8 + r() * 0.9;
    solid.push(paint(xf(new THREE.CylinderGeometry(0.08*s, 0.12*s, 0.6*s, 5), x, y + 0.28*s, z), 0x6b4a2f, 0.1, r));
    for(let k = 0; k < 3; k++)
      solid.push(cone((0.85 - k*0.2)*s, 1.1*s, 6, k % 2 ? 0x2e6b46 : 0x27593c, x, y + (0.7 + k*0.62)*s, z));
    solid.push(cone(0.4*s, 0.5*s, 6, 0xffffff, x, y + 2.6*s, z)); // snow tip
  }
  // ice crystals (additive glow)
  for(const [x,z,s] of [[-5.8,-6.2,1.3],[5.6,-6.8,1.1],[-6.9,-1.5,1.6],[6.8,-2,1.4],[-4,-9.5,1.8],[4.2,-10.2,1.5]])
    glow.push(crystal(0.3*s, 1.8*s, 0x9fe8ff, x, -0.9, z, { rz: (r()-0.5)*0.5, rx: (r()-0.5)*0.4 }));
  // aurora ribbons: additive gradient planes high in the sky
  const aurora = [];
  for(let i = 0; i < 3; i++){
    const g = new THREE.PlaneGeometry(26, 1.6 + i * 0.5, 12, 1);
    const pos = g.attributes.position, n = pos.count;
    const cols = new Float32Array(n * 3);
    const top = new THREE.Color(i % 2 ? 0x5affa0 : 0x7fb8ff), bot = new THREE.Color(0x2a4a8a);
    for(let v = 0; v < n; v++){
      const u = pos.getX(v);
      pos.setZ(v, Math.sin(u * 0.5 + i * 2) * 0.8);
      _c.copy(bot).lerp(top, (pos.getY(v) / 1.6) + 0.5);
      cols[v*3] = _c.r; cols[v*3+1] = _c.g; cols[v*3+2] = _c.b;
    }
    g.setAttribute("color", new THREE.BufferAttribute(cols, 3));
    const m = new THREE.Mesh(g, glowAdd);
    m.position.set(0, 11 + i * 1.4, -16 - i * 2);
    m.rotation.x = -0.15;
    m.userData = { ph: i * 2.1, y0: m.position.y };
    aurora.push(m); anim.push(m);
  }
  // snowfall
  const snow = pointsField(130, { x0: -13, x1: 13, y0: -1, y1: 11, z0: -16, z1: 6 }, 0.16, 0xffffff, 909, false);
  anim.push(snow);
  return finish("karli_zirve", solid, glow, anim, { snow, aurora });
}

function buildIsles(){
  const r = mulberry32(606), solid = [], glow = [], anim = [];
  solid.push(groundGeo(4.8, 22, -1.02, 0xbfeee9, 0x7fc9e8, 61, 0.15));
  // floating islands: grass top + rock cone bottom (each bobs)
  const islands = [];
  for(let i = 0; i < 3; i++){
    const grp = new THREE.Group();
    const rr = mulberry32(700 + i);
    const topG = paint(xf(new THREE.CylinderGeometry(1.1 + rr() * 0.7, 1.3 + rr() * 0.7, 0.5, 8), 0, 0.25, 0), 0x8fe07a, 0.06, rr);
    const botG = paint(xf(new THREE.ConeGeometry(1.2 + rr() * 0.6, 2.2 + rr(), 6), 0, -1.1, 0, { rx: Math.PI }), 0xb08a6a, 0.1, rr);
    const parts = [topG, botG];
    if(i % 2 === 0){ // tiny tree merged into the island (bobs together, +0 draw calls)
      parts.push(paint(xf(new THREE.CylinderGeometry(0.05, 0.07, 0.3, 5), 0.35, 0.62, 0.15), 0x8a5a33, 0.1, rr));
      parts.push(paint(xf(new THREE.ConeGeometry(0.24, 0.75, 5), 0.35, 1.05, 0.15), 0x3f9e4d, 0.05, rr));
    }
    const mini = new THREE.Mesh(mergeVC(parts), lambert);
    mini.position.set((r() - 0.5) * 24, 1.8 + r() * 3.6, -9 - r() * 7);
    mini.userData = { y0: mini.position.y, sp: 0.5 + r() * 0.5, ph: r() * 6, amp: 0.35 + r() * 0.3 };
    islands.push(mini); anim.push(mini);
  }
  // clouds (pink-tinted)
  const clouds = [];
  for(let i = 0; i < 3; i++){
    const m = new THREE.Mesh(cloudGeo(i % 2 ? 0xffd9ec : 0xffffff, 800 + i), cloudMat);
    m.position.set(-16 + i * 8 + r() * 3, 6.5 + r() * 4, -8 - r() * 7);
    m.scale.setScalar(1.7 + r() * 0.9);
    m.userData = { sp: 0.22 + r() * 0.3, x0: m.position.x };
    clouds.push(m); anim.push(m);
  }
  // dragon silhouette drifting far away
  const dg = new THREE.Mesh(dragonGeo(0x5a3a6e), lambert);
  dg.scale.setScalar(1.4); dg.userData = { fly: true, y0: 8.5, ph: 4 };
  anim.push(dg);
  return finish("bulut_adalari", solid, glow, anim, { clouds, islands, dragon: dg });
}

export const BUILDERS = {
  varsayilan_acik_mavi: buildVarsayilan,
  ejderha_dagi_magarasi: buildCave,
  zumrut_ova: buildMeadow,
  volkan_kalbi: buildVolcano,
  karli_zirve: buildSnow,
  bulut_adalari: buildIsles
};

function finish(id, solid, glow, anim, extra = {}){
  const group = new THREE.Group();
  // sky sphere
  const [top, bot] = SKY[id] || SKY.varsayilan_acik_mavi;
  const sky = new THREE.Mesh(skyGeo(top, bot), skyMat);
  sky.renderOrder = -10; sky.frustumCulled = false;
  group.add(sky);
  // merged opaque set + merged additive glow
  if(solid.length){
    const g = mergeVC(solid);
    solid.forEach(p => p.dispose());
    if(g) group.add(new THREE.Mesh(g, lambert));
  }
  if(glow.length){
    const g = mergeVC(glow);
    glow.forEach(p => p.dispose());
    if(g) group.add(new THREE.Mesh(g, glowAdd));
  }
  for(const a of anim) group.add(a);
  group.userData.anim = anim;
  const fog = FOG[id] || FOG.varsayilan_acik_mavi;
  return { id, group, update: makeUpdate(anim, extra), fog };
}

// shared per-frame animator: clouds drift+wrap, islands bob, dragon flyby,
// particles rise/fall, aurora sway, floaters bob. Frozen entirely while dragging.
function makeUpdate(anim, extra){
  const clouds = extra.clouds || [];
  const islands = extra.islands || [];
  const dragon = extra.dragon || null;
  const embers = extra.embers || null;
  const snow = extra.snow || null;
  const aurora = extra.aurora || [];
  const floaters = anim.filter(o => o.userData && o.userData.y0 !== undefined && !o.userData.fly && !(extra.clouds||[]).includes(o) && !(extra.islands||[]).includes(o));
  return function update(t, dt){
    for(const c of clouds){
      c.position.x = c.userData.x0 + Math.sin(t * c.userData.sp + c.userData.x0) * 2.2;
      c.position.y = 7 + Math.sin(t * 0.3 + c.userData.x0) * 0.4;
    }
    for(const isl of islands){
      isl.position.y = isl.userData.y0 + Math.sin(t * isl.userData.sp + isl.userData.ph) * isl.userData.amp;
      isl.rotation.z = Math.sin(t * isl.userData.sp * 0.7 + isl.userData.ph) * 0.03;
    }
    if(dragon){
      const u = (t * 0.018 + dragon.userData.ph * 0.13) % 1;
      dragon.position.set(-18 + u * 36, dragon.userData.y0 + Math.sin(t * 0.5) * 0.8, -11 - Math.sin(u * Math.PI) * 3);
      dragon.rotation.y = (u < 0.5 ? 1 : -1) * 1.35; // face travel direction (+x then -x)
      dragon.rotation.z = Math.sin(t * 0.8) * 0.08;
    }
    const stepParticles = (pts, vy, wob) => {
      if(!pts) return;
      const p = pts.geometry.attributes.position, a = pts.userData.area;
      const arr = p.array;
      for(let i = 0; i < arr.length; i += 3){
        arr[i+1] += vy * dt;
        arr[i] += Math.sin(t * 1.7 + i) * wob * dt;
        if(vy > 0 && arr[i+1] > a.y1) arr[i+1] = a.y0;
        if(vy < 0 && arr[i+1] < a.y0) arr[i+1] = a.y1;
      }
      p.needsUpdate = true;
    };
    stepParticles(embers, 0.55, 0.25);
    stepParticles(snow, -0.45, 0.35);
    for(const au of aurora){
      au.position.y = au.userData.y0 + Math.sin(t * 0.22 + au.userData.ph) * 0.5;
      au.rotation.z = Math.sin(t * 0.15 + au.userData.ph) * 0.05;
    }
    for(const f of floaters){
      f.position.y = f.userData.y0 + Math.sin(t * f.userData.sp + f.userData.ph) * 0.4;
      f.rotation.y += dt * 0.4;
    }
  };
}

// ---------- manager ----------
export function createThemeEnv(scene){
  let current = null;
  let orbit = false;
  let hidden = false;

  function disposeEnv(env){
    if(!env) return;
    env.group.traverse(o => { if(o.geometry && !o.userData?.keepGeo) o.geometry.dispose(); });
    scene.remove(env.group);
    if(scene.fog) scene.fog = null;
  }

  function applyTheme(id){
    disposeEnv(current);
    const def = BUILDERS[id] || BUILDERS.varsayilan_acik_mavi;
    const env = def();
    env.group.rotation.y = 0;
    env.group.visible = !hidden;
    scene.add(env.group);
    scene.fog = hidden ? null : new THREE.Fog(env.fog[0], env.fog[1], env.fog[2]);
    current = env;
    return env;
  }

  return {
    applyTheme,
    setOrbit(on){ orbit = !!on; },
    isOrbit(){ return orbit; },
    setVisible(v){ hidden = !v; if(current){ current.group.visible = v; scene.fog = v ? new THREE.Fog(current.fog[0], current.fog[1], current.fog[2]) : null; } },
    activeId(){ return current ? current.id : null; },
    // Per-frame: animations only when allowed (not dragging, not low profile)
    update(t, dt, animate = true){
      if(!current) return;
      if(orbit) current.group.rotation.y = t * 0.1;
      else if(current.group.rotation.y !== 0) current.group.rotation.y = 0;
      if(animate && current.update) current.update(t, dt);
    },
    // Stats for [PERF] logging / debug
    stats(){
      if(!current) return null;
      let calls = 0, tris = 0;
      current.group.traverse(o => {
        if(o.isMesh || o.isPoints){
          calls++;
          const g = o.geometry;
          tris += g.index ? g.index.count / 3 : g.attributes.position.count / 3;
        }
      });
      return { calls, tris: Math.round(tris) };
    },
    dispose(){ disposeEnv(current); current = null; }
  };
}

// ---------- thumbnail renderer (reuses the caller's WebGLRenderer) ----------
// Renders a theme diorama alone into a small offscreen target -> dataURL.
export function renderThemeThumb(envFactoryId, renderer, w = 240, h = 150){
  const scene2 = new THREE.Scene();
  scene2.add(new THREE.HemisphereLight(0xffffff, 0x334466, 0.9));
  const key = new THREE.DirectionalLight(0xfff4e0, 1.1); key.position.set(4, 8, 6); scene2.add(key);
  const env = (BUILDERS[envFactoryId] || BUILDERS.varsayilan_acik_mavi)();
  scene2.add(env.group);
  scene2.fog = new THREE.Fog(env.fog[0], env.fog[1], env.fog[2]);
  const cam = new THREE.PerspectiveCamera(40, w / h, 0.1, 60);
  cam.position.set(0, 4.2, 10.5); cam.lookAt(0, 0.4, -2.5);
  const prevSize = renderer.getSize(new THREE.Vector2());
  renderer.setSize(w, h, false);
  renderer.render(scene2, cam);
  const url = renderer.domElement.toDataURL("image/png");
  renderer.setSize(prevSize.x, prevSize.y, false);
  env.group.traverse(o => { if(o.geometry) o.geometry.dispose(); });
  return url;
}
