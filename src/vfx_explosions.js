// High-Craft 256x256 Particle Atlas + Billboard Sprite Pools (+2 draw calls total!)
// + 10 Truly Distinct Line-Clear Explosion Choreographies (mix of IN-PLACE & FLY-UP).
// Zero runtime object/geometry/material allocations; strict top-edge HUD clamping!
import * as THREE from "three";

// Tile indices inside the 3x3 (256x256) particle atlas
export const TILE = {
  GLOW: 0,
  SMOKE: 1,
  SPARK: 2,
  STAR: 3,
  RING: 4,
  DROPLET: 5,
  DIAMOND: 6,
  SNOWFLAKE: 7,
  BUBBLE: 8
};

// ---------------- 1. Procedural 256x256 3x3 Crisp Particle Texture Atlas ----------------
export function createParticleAtlasTexture(){
  const S = 256;
  const cell = S / 3; // 85.33px per tile
  const cv = document.createElement("canvas");
  cv.width = cv.height = S;
  const ctx = cv.getContext("2d");
  ctx.clearRect(0, 0, S, S);

  const centerOf = idx => {
    const col = idx % 3, row = Math.floor(idx / 3);
    return { cx: (col + 0.5) * cell, cy: (row + 0.5) * cell, r: cell * 0.43 };
  };

  // 0: Soft Glow (gaussian radial orb with hot core)
  {
    const { cx, cy, r } = centerOf(TILE.GLOW);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0.00, "rgba(255,255,255,1.0)");
    g.addColorStop(0.24, "rgba(255,255,255,0.88)");
    g.addColorStop(0.55, "rgba(255,255,255,0.32)");
    g.addColorStop(1.00, "rgba(255,255,255,0.0)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  }

  // 1: Layered Soft Smoke Cloud
  {
    const { cx, cy, r } = centerOf(TILE.SMOKE);
    const puffs = [
      [0, 0, 0.70, 0.72], [-0.28, 0.12, 0.52, 0.55], [0.28, 0.08, 0.50, 0.55],
      [0.05, -0.26, 0.48, 0.52], [-0.14, -0.18, 0.42, 0.45]
    ];
    for (const [ox, oy, rr, a] of puffs) {
      const px = cx + ox * r, py = cy + oy * r, pr = rr * r;
      const g = ctx.createRadialGradient(px, py, 0, px, py, pr);
      g.addColorStop(0.0, `rgba(255,255,255,${a})`);
      g.addColorStop(0.55, `rgba(255,255,255,${a * 0.45})`);
      g.addColorStop(1.0, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.fill();
    }
  }

  // 2: Sharp Spark / Lightning Streak
  {
    const { cx, cy, r } = centerOf(TILE.SPARK);
    ctx.save(); ctx.translate(cx, cy);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.92);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.35, "rgba(255,255,255,0.75)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    // Tall sharp needle + horizontal cross flare
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.96); ctx.quadraticCurveTo(r * 0.14, -r * 0.14, r * 0.65, 0);
    ctx.quadraticCurveTo(r * 0.14, r * 0.14, 0, r * 0.96);
    ctx.quadraticCurveTo(-r * 0.14, r * 0.14, -r * 0.65, 0);
    ctx.quadraticCurveTo(-r * 0.14, -r * 0.14, 0, -r * 0.96);
    ctx.fill();
    ctx.restore();
  }

  // 3: Crisp 5-Pointed Star
  {
    const { cx, cy, r } = centerOf(TILE.STAR);
    ctx.save(); ctx.translate(cx, cy);
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rad = i % 2 === 0 ? r * 0.92 : r * 0.38;
      const x = Math.cos(a) * rad, y = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.7, "rgba(255,255,255,0.92)");
    g.addColorStop(1, "rgba(255,255,255,0.35)");
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
  }

  // 4: Glowing Shockwave Ring
  {
    const { cx, cy, r } = centerOf(TILE.RING);
    const g = ctx.createRadialGradient(cx, cy, r * 0.45, cx, cy, r * 0.96);
    g.addColorStop(0.00, "rgba(255,255,255,0)");
    g.addColorStop(0.45, "rgba(255,255,255,0.20)");
    g.addColorStop(0.72, "rgba(255,255,255,1.0)");
    g.addColorStop(0.86, "rgba(255,255,255,0.55)");
    g.addColorStop(1.00, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.96, 0, Math.PI * 2); ctx.fill();
  }

  // 5: Glossy Water Droplet
  {
    const { cx, cy, r } = centerOf(TILE.DROPLET);
    ctx.save(); ctx.translate(cx, cy);
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.90);
    ctx.bezierCurveTo(r * 0.65, -r * 0.05, r * 0.62, r * 0.78, 0, r * 0.85);
    ctx.bezierCurveTo(-r * 0.62, r * 0.78, -r * 0.65, -r * 0.05, 0, -r * 0.90);
    ctx.closePath();
    const g = ctx.createRadialGradient(-r * 0.16, r * 0.12, r * 0.05, 0, r * 0.15, r * 0.85);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.55, "rgba(255,255,255,0.82)");
    g.addColorStop(1, "rgba(255,255,255,0.28)");
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
  }

  // 6: Sharp Faceted Diamond / Glass Shard
  {
    const { cx, cy, r } = centerOf(TILE.DIAMOND);
    ctx.save(); ctx.translate(cx, cy);
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.94);
    ctx.lineTo(r * 0.56, -r * 0.06);
    ctx.lineTo(0, r * 0.94);
    ctx.lineTo(-r * 0.56, -r * 0.06);
    ctx.closePath();
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.fill();
    // Bright upper-left facet catch-light
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.94); ctx.lineTo(-r * 0.56, -r * 0.06); ctx.lineTo(0, -r * 0.06); ctx.closePath();
    ctx.fillStyle = "rgba(255,255,255,1.0)";
    ctx.fill();
    ctx.restore();
  }

  // 7: 6-Branch Snowflake Crystal
  {
    const { cx, cy, r } = centerOf(TILE.SNOWFLAKE);
    ctx.save(); ctx.translate(cx, cy);
    ctx.strokeStyle = "rgba(255,255,255,0.96)";
    ctx.lineCap = "round";
    for (let k = 0; k < 6; k++) {
      ctx.save(); ctx.rotate((k * Math.PI) / 3);
      ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -r * 0.86); ctx.stroke();
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(0, -r * 0.44); ctx.lineTo(-r * 0.22, -r * 0.62); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -r * 0.44); ctx.lineTo(r * 0.22, -r * 0.62); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  // 8: Glossy Soap Bubble (rim + specular dot)
  {
    const { cx, cy, r } = centerOf(TILE.BUBBLE);
    const g = ctx.createRadialGradient(cx, cy, r * 0.15, cx, cy, r * 0.92);
    g.addColorStop(0.00, "rgba(255,255,255,0.08)");
    g.addColorStop(0.68, "rgba(255,255,255,0.22)");
    g.addColorStop(0.86, "rgba(255,255,255,0.92)");
    g.addColorStop(0.95, "rgba(255,255,255,0.65)");
    g.addColorStop(1.00, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.92, 0, Math.PI * 2); ctx.fill();
    // Bright curved specular highlight
    ctx.fillStyle = "rgba(255,255,255,0.96)";
    ctx.beginPath(); ctx.ellipse(cx - r * 0.30, cy - r * 0.32, r * 0.20, r * 0.11, -0.65, 0, Math.PI * 2); ctx.fill();
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// ---------------- 2. Pre-Allocated Billboard Atlas Sprite Pool (Additive + Normal = +2 Draw Calls!) ----------------
const VERT = `
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aAlpha;
  attribute float aTile;
  attribute float aRot;
  uniform float uScale;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vTile;
  varying float vRot;
  void main() {
    vColor = aColor;
    vAlpha = aAlpha;
    vTile = aTile;
    vRot = aRot;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp(aSize * uScale / max(1.0, -mvPos.z), 1.0, 160.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const FRAG = `
  uniform sampler2D uAtlas;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vTile;
  varying float vRot;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float c = cos(vRot), s = sin(vRot);
    vec2 rp = vec2(p.x * c - p.y * s, p.x * s + p.y * c) + 0.5;
    if (rp.x < 0.0 || rp.x > 1.0 || rp.y < 0.0 || rp.y > 1.0) discard;
    float idx = floor(vTile + 0.5);
    float col = mod(idx, 3.0);
    float row = floor(idx / 3.0);
    // Flip Y for canvas top-left origin + 4% safe inset to eliminate tile-edge bleeding
    vec2 localUv = mix(vec2(0.04), vec2(0.96), vec2(rp.x, 1.0 - rp.y));
    vec2 uv = (vec2(col, 2.0 - row) + localUv) / 3.0;
    vec4 tex = texture2D(uAtlas, uv);
    float a = tex.a * vAlpha;
    if (a < 0.015) discard;
    gl_FragColor = vec4(tex.rgb * vColor, a);
  }
`;

const _cA = new THREE.Color();
const _cB = new THREE.Color();

class SpriteSubPool {
  constructor(scene, atlasTex, maxCount, additive){
    this.max = maxCount;
    this.count = 0;
    this.pos = new Float32Array(maxCount * 3);
    this.col = new Float32Array(maxCount * 3);
    this.size = new Float32Array(maxCount);
    this.alpha = new Float32Array(maxCount);
    this.tile = new Float32Array(maxCount);
    this.rot = new Float32Array(maxCount);

    // CPU simulation arrays (zero per-particle objects!)
    this.vx = new Float32Array(maxCount); this.vy = new Float32Array(maxCount); this.vz = new Float32Array(maxCount);
    this.gx = new Float32Array(maxCount); this.gy = new Float32Array(maxCount); this.gz = new Float32Array(maxCount);
    this.drag = new Float32Array(maxCount);
    this.age = new Float32Array(maxCount); this.life = new Float32Array(maxCount);
    this.s0 = new Float32Array(maxCount); this.s1 = new Float32Array(maxCount);
    this.a0 = new Float32Array(maxCount); this.a1 = new Float32Array(maxCount);
    this.r0 = new Float32Array(maxCount); this.g0 = new Float32Array(maxCount); this.b0 = new Float32Array(maxCount);
    this.r1 = new Float32Array(maxCount); this.g1 = new Float32Array(maxCount); this.b1 = new Float32Array(maxCount);
    this.vrot = new Float32Array(maxCount);
    this.maxY = new Float32Array(maxCount);

    this.geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.pos, 3); this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.colAttr = new THREE.BufferAttribute(this.col, 3); this.colAttr.setUsage(THREE.DynamicDrawUsage);
    this.sizeAttr = new THREE.BufferAttribute(this.size, 1); this.sizeAttr.setUsage(THREE.DynamicDrawUsage);
    this.alphaAttr = new THREE.BufferAttribute(this.alpha, 1); this.alphaAttr.setUsage(THREE.DynamicDrawUsage);
    this.tileAttr = new THREE.BufferAttribute(this.tile, 1); this.tileAttr.setUsage(THREE.DynamicDrawUsage);
    this.rotAttr = new THREE.BufferAttribute(this.rot, 1); this.rotAttr.setUsage(THREE.DynamicDrawUsage);

    this.geo.setAttribute("position", this.posAttr);
    this.geo.setAttribute("aColor", this.colAttr);
    this.geo.setAttribute("aSize", this.sizeAttr);
    this.geo.setAttribute("aAlpha", this.alphaAttr);
    this.geo.setAttribute("aTile", this.tileAttr);
    this.geo.setAttribute("aRot", this.rotAttr);
    this.geo.setDrawRange(0, 0);

    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uAtlas: { value: atlasTex },
        uScale: { value: 420.0 }
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
    });

    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 12 : 10;
    scene.add(this.points);
  }

  emit(x, y, z, vx, vy, vz, tileIdx, colHex0, colHex1, s0, s1, a0, a1, life, gravY = 0, drag = 1.8, vrot = 0, windX = 0, windZ = 0, maxY = 99){
    if (this.count >= this.max) return;
    const i = this.count++;
    const i3 = i * 3;
    this.pos[i3] = x; this.pos[i3 + 1] = y; this.pos[i3 + 2] = z;
    this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz;
    this.gx[i] = windX; this.gy[i] = gravY; this.gz[i] = windZ;
    this.drag[i] = drag;
    this.age[i] = 0; this.life[i] = Math.max(0.05, life);
    this.s0[i] = s0; this.s1[i] = s1;
    this.a0[i] = a0; this.a1[i] = a1;
    this.tile[i] = tileIdx;
    this.rot[i] = Math.random() * 6.283;
    this.vrot[i] = vrot;
    this.maxY[i] = maxY;
    _cA.setHex(colHex0); _cB.setHex(colHex1);
    this.r0[i] = _cA.r; this.g0[i] = _cA.g; this.b0[i] = _cA.b;
    this.r1[i] = _cB.r; this.g1[i] = _cB.g; this.b1[i] = _cB.b;
    this.col[i3] = _cA.r; this.col[i3 + 1] = _cA.g; this.col[i3 + 2] = _cA.b;
    this.size[i] = s0;
    this.alpha[i] = a0;
  }

  update(dt, scaleUniform){
    if (this.count <= 0) return;
    this.mat.uniforms.uScale.value = scaleUniform;
    let i = this.count - 1;
    while (i >= 0) {
      const a = this.age[i] + dt;
      const i3 = i * 3;
      if (a >= this.life[i] || this.pos[i3 + 1] > this.maxY[i]) {
        const last = this.count - 1;
        if (i !== last) {
          const l3 = last * 3;
          this.pos[i3] = this.pos[l3]; this.pos[i3 + 1] = this.pos[l3 + 1]; this.pos[i3 + 2] = this.pos[l3 + 2];
          this.col[i3] = this.col[l3]; this.col[i3 + 1] = this.col[l3 + 1]; this.col[i3 + 2] = this.col[l3 + 2];
          this.size[i] = this.size[last]; this.alpha[i] = this.alpha[last];
          this.tile[i] = this.tile[last]; this.rot[i] = this.rot[last];
          this.vx[i] = this.vx[last]; this.vy[i] = this.vy[last]; this.vz[i] = this.vz[last];
          this.gx[i] = this.gx[last]; this.gy[i] = this.gy[last]; this.gz[i] = this.gz[last];
          this.drag[i] = this.drag[last];
          this.age[i] = this.age[last]; this.life[i] = this.life[last];
          this.s0[i] = this.s0[last]; this.s1[i] = this.s1[last];
          this.a0[i] = this.a0[last]; this.a1[i] = this.a1[last];
          this.r0[i] = this.r0[last]; this.g0[i] = this.g0[last]; this.b0[i] = this.b0[last];
          this.r1[i] = this.r1[last]; this.g1[i] = this.g1[last]; this.b1[i] = this.b1[last];
          this.vrot[i] = this.vrot[last];
          this.maxY[i] = this.maxY[last];
        }
        this.count--;
        i--;
        continue;
      }
      this.age[i] = a;
      const u = a / this.life[i];
      const damp = Math.max(0.2, 1.0 - this.drag[i] * dt);
      this.vx[i] = this.vx[i] * damp + this.gx[i] * dt;
      this.vy[i] = this.vy[i] * damp + this.gy[i] * dt;
      this.vz[i] = this.vz[i] * damp + this.gz[i] * dt;
      this.pos[i3] += this.vx[i] * dt;
      this.pos[i3 + 1] += this.vy[i] * dt;
      this.pos[i3 + 2] += this.vz[i] * dt;
      this.rot[i] += this.vrot[i] * dt;

      // Smooth color, size & alpha curves (brief fade-in first 10% + smooth fade-out)
      this.col[i3]     = this.r0[i] + (this.r1[i] - this.r0[i]) * u;
      this.col[i3 + 1] = this.g0[i] + (this.g1[i] - this.g0[i]) * u;
      this.col[i3 + 2] = this.b0[i] + (this.b1[i] - this.b0[i]) * u;
      this.size[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * u;
      const fadeIn = u < 0.08 ? (u / 0.08) : 1.0;
      const alphaCurve = (this.a0[i] + (this.a1[i] - this.a0[i]) * (u * u)) * fadeIn;
      this.alpha[i] = Math.max(0, alphaCurve);
      i--;
    }
    this.geo.setDrawRange(0, this.count);
    this.posAttr.needsUpdate = true;
    this.colAttr.needsUpdate = true;
    this.sizeAttr.needsUpdate = true;
    this.alphaAttr.needsUpdate = true;
    this.tileAttr.needsUpdate = true;
    this.rotAttr.needsUpdate = true;
  }
}

export class AtlasParticlePool {
  constructor(scene){
    this.atlasTex = createParticleAtlasTexture();
    this.add = new SpriteSubPool(scene, this.atlasTex, 380, true);
    this.norm = new SpriteSubPool(scene, this.atlasTex, 220, false);
  }
  emitAdd(x, y, z, vx, vy, vz, tile, c0, c1, s0, s1, a0, a1, life, gy = 0, drag = 1.6, vrot = 0, wx = 0, wz = 0, maxY = 99){
    this.add.emit(x, y, z, vx, vy, vz, tile, c0, c1, s0, s1, a0, a1, life, gy, drag, vrot, wx, wz, maxY);
  }
  emitNorm(x, y, z, vx, vy, vz, tile, c0, c1, s0, s1, a0, a1, life, gy = 0, drag = 1.6, vrot = 0, wx = 0, wz = 0, maxY = 99){
    this.norm.emit(x, y, z, vx, vy, vz, tile, c0, c1, s0, s1, a0, a1, life, gy, drag, vrot, wx, wz, maxY);
  }
  isActive(){ return this.add.count > 0 || this.norm.count > 0; }
  update(dt, vpHeight = 800, dpr = 1.5){
    if (!this.isActive()) return;
    const scaleU = vpHeight * dpr * 0.44;
    this.add.update(dt, scaleU);
    this.norm.update(dt, scaleU);
  }
}

// ---------------- 3. 10 Truly Distinct Explosion Definitions ----------------
export const EXPLOSION_DEFS = [
  { id: 1,  name: "voxel",     mode: "inplace", sfxId: "clear_voxel",     delayStep: 0.022, preDur: 0.06, flyDur: 0.0,  hitStopMs: 38, shake: 0.36 },
  { id: 2,  name: "glass",     mode: "inplace", sfxId: "clear_glass",     delayStep: 0.024, preDur: 0.14, flyDur: 0.0,  hitStopMs: 32, shake: 0.28 },
  { id: 3,  name: "dust",      mode: "inplace", sfxId: "clear_dust",      delayStep: 0.030, preDur: 0.34, flyDur: 0.0,  hitStopMs: 0,  shake: 0.14 },
  { id: 4,  name: "electric",  mode: "flyup",   sfxId: "clear_electric",  delayStep: 0.018, preDur: 0.05, flyDur: 0.44, hitStopMs: 36, shake: 0.38 },
  { id: 5,  name: "ice",       mode: "inplace", sfxId: "clear_ice",       delayStep: 0.025, preDur: 0.16, flyDur: 0.0,  hitStopMs: 30, shake: 0.26 },
  { id: 6,  name: "firework",  mode: "flyup",   sfxId: "clear_firework",  delayStep: 0.022, preDur: 0.05, flyDur: 0.50, hitStopMs: 0,  shake: 0.30 },
  { id: 7,  name: "blackhole", mode: "inplace", sfxId: "clear_blackhole", delayStep: 0.016, preDur: 0.28, flyDur: 0.0,  hitStopMs: 48, shake: 0.46 },
  { id: 8,  name: "confetti",  mode: "inplace", sfxId: "clear_confetti",  delayStep: 0.024, preDur: 0.14, flyDur: 0.0,  hitStopMs: 0,  shake: 0.24 },
  { id: 9,  name: "lava",      mode: "flyup",   sfxId: "clear_lava",      delayStep: 0.020, preDur: 0.05, flyDur: 0.52, hitStopMs: 32, shake: 0.40 },
  { id: 10, name: "bubble",    mode: "inplace", sfxId: "clear_bubble",    delayStep: 0.028, preDur: 0.20, flyDur: 0.0,  hitStopMs: 0,  shake: 0.16 }
];

const CONFETTI_COLS = [0xff3b5c, 0xffd24a, 0x2ee65c, 0x38bdf8, 0xc084fc, 0xff8a00];

// Emit unique apex / in-place burst for each of the 10 variants!
export function triggerExplosionBurst(id, x, y, z, colorHex, isCombo, isLow, maxY, atlas, lineBurst, cellSize){
  const m = isLow ? 0.52 : (isCombo ? 1.35 : 1.0);
  const cnt = n => Math.max(2, Math.round(n * m));

  switch (id) {
    case 1: {
      // 1) VOXEL SHATTER (in-place): 3x3x3 (27) mini-cubes exploding radially from cell center + shockwave ring!
      const step = cellSize * 0.28;
      let idx = 0;
      for (let gx = -1; gx <= 1; gx++) {
        for (let gy = -1; gy <= 1; gy++) {
          for (let gz = -1; gz <= 1; gz++) {
            idx++;
            if (isLow && (idx & 1)) continue; // 14 cubes on low profile, full 27 on mid/high!
            const ox = gx * step, oy = (gy + 1) * step * 0.7, oz = gz * step;
            const len = Math.max(0.12, Math.hypot(ox, oy, oz));
            const spd = 2.0 + Math.random() * 2.1;
            lineBurst.spawnCustomShard(
              x + ox, y + oy + 0.06, z + oz,
              (ox / len) * spd, 1.8 + (gy + 1) * 0.9 + Math.random() * 1.1, (oz / len) * spd,
              colorHex, 0.72, 0.72, 0.72, 0.62 + Math.random() * 0.20, maxY
            );
          }
        }
      }
      atlas.emitAdd(x, y + 0.10, z, 0, 0.15, 0, TILE.RING, colorHex, 0xffffff, 0.55, 2.35, 0.90, 0.0, 0.30, 0, 0.5, 0, 0, 0, maxY);
      atlas.emitAdd(x, y + 0.14, z, 0, 0.2, 0, TILE.GLOW, 0xffffff, colorHex, 0.95, 0.25, 0.75, 0.0, 0.18, 0, 1.0, 0, 0, 0, maxY);
      break;
    }

    case 2: {
      // 2) GLASS SHATTER (in-place): sharp flat triangular/diamond glass shards + bright light-reflection glints!
      const nShards = cnt(10);
      for (let k = 0; k < nShards; k++) {
        const a = (k / nShards) * 6.283 + (Math.random() - 0.5) * 0.4;
        const spd = 2.2 + Math.random() * 2.5;
        lineBurst.spawnCustomShard(
          x + Math.cos(a) * 0.14, y + 0.14, z + Math.sin(a) * 0.14,
          Math.cos(a) * spd, 2.0 + Math.random() * 2.4, Math.sin(a) * spd,
          k % 3 === 0 ? 0xffffff : 0xb8f4ff, 1.15, 0.18, 0.72, 0.58 + Math.random() * 0.18, maxY
        );
      }
      const nGlint = cnt(9);
      for (let k = 0; k < nGlint; k++) {
        const a = Math.random() * 6.283, spd = 1.6 + Math.random() * 2.6;
        atlas.emitAdd(x, y + 0.18, z, Math.cos(a) * spd, 1.4 + Math.random() * 2.0, Math.sin(a) * spd,
          k % 2 === 0 ? TILE.DIAMOND : TILE.STAR, 0xffffff, 0x7ae8ff, 0.48, 0.08, 1.0, 0.0, 0.46 + Math.random() * 0.18, -5.5, 1.2, 7.0, 0, 0, maxY);
      }
      atlas.emitAdd(x, y + 0.15, z, 0, 0, 0, TILE.GLOW, 0xffffff, 0xb8f4ff, 1.35, 0.35, 0.90, 0.0, 0.16, 0, 0.5, 0, 0, 0, maxY);
      break;
    }

    case 3: {
      // 3) DUST / THANOS SNAP (in-place): warm pixelated dust clouds drifting up-right on wind!
      const nDust = cnt(16);
      for (let k = 0; k < nDust; k++) {
        const ox = (Math.random() - 0.5) * cellSize * 0.75;
        const oz = (Math.random() - 0.5) * cellSize * 0.75;
        atlas.emitNorm(
          x + ox, y + 0.10 + Math.random() * 0.25, z + oz,
          0.9 + Math.random() * 1.4, 0.65 + Math.random() * 1.1, -0.5 - Math.random() * 0.7,
          k % 3 === 0 ? TILE.SMOKE : TILE.SPARK, colorHex, 0x7b7268,
          0.32 + Math.random() * 0.22, 0.08, 0.85, 0.0, 0.68 + Math.random() * 0.32,
          0.55, 0.7, 3.0, 1.4, -0.4, maxY
        );
      }
      break;
    }

    case 4: {
      // 4) ELECTRIC (apex): blinding cyan-white flash + branching lightning spokes + crackling sparks!
      atlas.emitAdd(x, y, z, 0, 0, 0, TILE.GLOW, 0xffffff, 0x38bdf8, 1.85, 0.40, 1.0, 0.0, 0.18, 0, 0.5, 0, 0, 0, maxY);
      atlas.emitAdd(x, y, z, 0, 0, 0, TILE.RING, 0xffffff, 0x1e6fff, 0.45, 2.55, 0.95, 0.0, 0.26, 0, 0.4, 0, 0, 0, maxY);
      // 5 branching lightning arms built from aligned spark needles!
      const arms = isLow ? 3 : 5;
      for (let b = 0; b < arms; b++) {
        const ang = (b / arms) * 6.283 + Math.random() * 0.5;
        for (let seg = 1; seg <= 3; seg++) {
          const dist = seg * 0.36;
          const jx = (Math.random() - 0.5) * 0.18, jz = (Math.random() - 0.5) * 0.18;
          atlas.emitAdd(
            x + Math.cos(ang) * dist + jx, y + (Math.random() - 0.5) * 0.25, z + Math.sin(ang) * dist + jz,
            Math.cos(ang) * 1.4, (Math.random() - 0.5) * 0.8, Math.sin(ang) * 1.4,
            TILE.SPARK, 0xffffff, 0x38bdf8, 0.56 - seg * 0.08, 0.10, 1.0, 0.0, 0.22 + seg * 0.05, 0, 2.0, 0, 0, 0, maxY
          );
        }
      }
      const nSp = cnt(8);
      for (let k = 0; k < nSp; k++) {
        const a = Math.random() * 6.283, spd = 2.4 + Math.random() * 2.8;
        atlas.emitAdd(x, y, z, Math.cos(a) * spd, (Math.random() - 0.3) * 2.2, Math.sin(a) * spd,
          TILE.STAR, 0xffffff, 0x1e6fff, 0.36, 0.06, 0.95, 0.0, 0.42, -4.5, 1.5, 9.0, 0, 0, maxY);
      }
      break;
    }

    case 5: {
      // 5) ICE SHATTER (in-place): frost crystals + spinning snowflakes + cold drifting mist!
      const nCrys = cnt(9);
      for (let k = 0; k < nCrys; k++) {
        const a = (k / nCrys) * 6.283 + Math.random() * 0.3, spd = 1.8 + Math.random() * 2.2;
        lineBurst.spawnCustomShard(
          x, y + 0.14, z, Math.cos(a) * spd, 2.2 + Math.random() * 1.8, Math.sin(a) * spd,
          k % 2 === 0 ? 0xdff8ff : 0x56ccf2, 0.55, 0.95, 0.45, 0.62, maxY
        );
      }
      const nFlake = cnt(8);
      for (let k = 0; k < nFlake; k++) {
        const a = Math.random() * 6.283, spd = 1.0 + Math.random() * 1.8;
        atlas.emitAdd(x, y + 0.18, z, Math.cos(a) * spd, 1.2 + Math.random() * 1.4, Math.sin(a) * spd,
          TILE.SNOWFLAKE, 0xffffff, 0x7ae8ff, 0.48, 0.16, 1.0, 0.0, 0.68 + Math.random() * 0.22, -2.4, 1.6, 4.5, 0, 0, maxY);
      }
      const nMist = cnt(4);
      for (let k = 0; k < nMist; k++) {
        atlas.emitNorm(x + (Math.random() - 0.5) * 0.3, y + 0.12, z + (Math.random() - 0.5) * 0.3,
          (Math.random() - 0.5) * 1.0, 0.45, (Math.random() - 0.5) * 1.0,
          TILE.SMOKE, 0xdff8ff, 0x8ad9ff, 0.55, 1.45, 0.55, 0.0, 0.65, 0.2, 1.2, 1.2, 0, 0, maxY);
      }
      break;
    }

    case 6: {
      // 6) FIREWORK (apex): multi-layered floral burst (ring + outer star petals + hanging weeping sparks)!
      const petalCol = colorHex;
      atlas.emitAdd(x, y, z, 0, 0, 0, TILE.RING, 0xffffff, petalCol, 0.35, 2.45, 0.95, 0.0, 0.36, 0, 0.5, 0, 0, 0, maxY);
      atlas.emitAdd(x, y, z, 0, 0, 0, TILE.GLOW, 0xffffff, 0xffe97a, 1.35, 0.30, 0.95, 0.0, 0.22, 0, 0.8, 0, 0, 0, maxY);
      const nPetals = cnt(10);
      for (let k = 0; k < nPetals; k++) {
        const a = (k / nPetals) * 6.283;
        const spd = 2.6 + (k % 2) * 0.9;
        atlas.emitAdd(x, y, z, Math.cos(a) * spd, Math.sin(a) * 1.4 + 0.4, Math.sin(a) * spd * 0.55,
          TILE.STAR, 0xffffff, petalCol, 0.52, 0.10, 1.0, 0.0, 0.64, -3.6, 2.2, 5.0, 0, 0, maxY);
      }
      const nWeep = cnt(8);
      for (let k = 0; k < nWeep; k++) {
        const a = Math.random() * 6.283, spd = 1.2 + Math.random() * 1.6;
        atlas.emitAdd(x, y, z, Math.cos(a) * spd, 0.6 + Math.random() * 1.1, Math.sin(a) * spd,
          TILE.DROPLET, 0xfff59d, 0xff7a1a, 0.36, 0.08, 0.95, 0.0, 0.82, -4.2, 2.6, 0, 0, 0, maxY);
      }
      break;
    }

    case 7: {
      // 7) BLACK HOLE (in-place): post-implosion massive shockwave + bright white-violet supernova burst!
      atlas.emitNorm(x, y + 0.16, z, 0, 0.05, 0, TILE.SMOKE, 0x160a2e, 0x4c1d95, 0.45, 1.85, 0.88, 0.0, 0.42, 0, 0.8, 4.0, 0, 0, maxY);
      atlas.emitAdd(x, y + 0.14, z, 0, 0.05, 0, TILE.RING, 0xffffff, 0xc84dff, 0.25, 3.10, 1.0, 0.0, 0.34, 0, 0.3, 0, 0, 0, maxY);
      atlas.emitAdd(x, y + 0.16, z, 0, 0, 0, TILE.GLOW, 0xffffff, 0xa855f7, 1.65, 0.20, 1.0, 0.0, 0.24, 0, 0.8, 0, 0, 0, maxY);
      const nRays = cnt(12);
      for (let k = 0; k < nRays; k++) {
        const a = (k / nRays) * 6.283;
        const spd = 3.0 + Math.random() * 1.6;
        atlas.emitAdd(x, y + 0.16, z, Math.cos(a) * spd, 0.8 + Math.random() * 1.5, Math.sin(a) * spd,
          k % 2 === 0 ? TILE.STAR : TILE.SPARK, 0xffffff, k % 3 === 0 ? 0x7ae8ff : 0xc84dff,
          0.44, 0.08, 1.0, 0.0, 0.52, -1.8, 1.4, 8.0, 0, 0, maxY);
      }
      break;
    }

    case 8: {
      // 8) CONFETTI CANNON (in-place): "pop" spraying colorful tumbling ribbons + stars + rising mini balloons!
      const nRib = cnt(12);
      for (let k = 0; k < nRib; k++) {
        const a = Math.random() * 6.283, spd = 1.4 + Math.random() * 2.2;
        const col = CONFETTI_COLS[k % CONFETTI_COLS.length];
        lineBurst.spawnCustomShard(
          x, y + 0.16, z, Math.cos(a) * spd, 2.8 + Math.random() * 2.2, Math.sin(a) * spd,
          col, 1.35, 0.14, 0.52, 0.88 + Math.random() * 0.20, maxY
        );
      }
      const nStar = cnt(7);
      for (let k = 0; k < nStar; k++) {
        const a = Math.random() * 6.283, spd = 1.2 + Math.random() * 1.8;
        const col = CONFETTI_COLS[(k + 2) % CONFETTI_COLS.length];
        atlas.emitAdd(x, y + 0.18, z, Math.cos(a) * spd, 2.0 + Math.random() * 1.6, Math.sin(a) * spd,
          TILE.STAR, col, 0xffffff, 0.44, 0.14, 1.0, 0.0, 0.72, -3.2, 2.0, 6.0, 0, 0, maxY);
      }
      // Buoyant colorful confetti balloons drifting upward
      const nBal = cnt(4);
      for (let k = 0; k < nBal; k++) {
        const col = CONFETTI_COLS[(k + 4) % CONFETTI_COLS.length];
        atlas.emitNorm(x + (Math.random() - 0.5) * 0.25, y + 0.20, z + (Math.random() - 0.5) * 0.25,
          (Math.random() - 0.5) * 0.9, 1.4 + Math.random() * 1.0, (Math.random() - 0.5) * 0.9,
          TILE.BUBBLE, col, 0xffffff, 0.46, 0.56, 0.92, 0.0, 0.78, 0.8, 1.1, 0, 0, 0, maxY);
      }
      break;
    }

    case 9: {
      // 9) LAVA / FIRE (apex): blazing fireball + hot ember sparks + rising dark smoke plume!
      atlas.emitAdd(x, y, z, 0, 0.2, 0, TILE.GLOW, 0xffffff, 0xff4500, 1.75, 0.45, 1.0, 0.0, 0.30, 0.5, 1.0, 0, 0, 0, maxY);
      atlas.emitAdd(x, y, z, 0, 0, 0, TILE.RING, 0xffe066, 0xff3d00, 0.40, 2.30, 0.92, 0.0, 0.28, 0, 0.5, 0, 0, 0, maxY);
      const nEmb = cnt(10);
      for (let k = 0; k < nEmb; k++) {
        const a = Math.random() * 6.283, spd = 1.8 + Math.random() * 2.6;
        atlas.emitAdd(x, y, z, Math.cos(a) * spd, 1.0 + Math.random() * 2.2, Math.sin(a) * spd,
          TILE.SPARK, 0xfff59d, 0xff3d00, 0.42, 0.08, 1.0, 0.0, 0.56, -5.0, 1.4, 5.0, 0, 0, maxY);
      }
      const nSmk = cnt(5);
      for (let k = 0; k < nSmk; k++) {
        atlas.emitNorm(x + (Math.random() - 0.5) * 0.3, y, z + (Math.random() - 0.5) * 0.3,
          (Math.random() - 0.5) * 1.1, 1.1 + Math.random() * 0.9, (Math.random() - 0.5) * 1.1,
          TILE.SMOKE, 0x4a5268, 0x1e2230, 0.55, 1.55, 0.72, 0.0, 0.72, 0.6, 1.2, 1.6, 0, 0, maxY);
      }
      break;
    }

    case 10: {
      // 10) BUBBLE POP (in-place): delicate water droplets + floating mini iridescent bubbles + soft pop ring!
      atlas.emitAdd(x, y + 0.16, z, 0, 0.1, 0, TILE.RING, 0xffffff, 0x5ce1ff, 0.45, 1.95, 0.88, 0.0, 0.24, 0, 0.5, 0, 0, 0, maxY);
      const nDrop = cnt(9);
      for (let k = 0; k < nDrop; k++) {
        const a = (k / nDrop) * 6.283 + Math.random() * 0.3, spd = 1.6 + Math.random() * 1.8;
        atlas.emitAdd(x, y + 0.18, z, Math.cos(a) * spd, 2.0 + Math.random() * 1.5, Math.sin(a) * spd,
          TILE.DROPLET, 0xffffff, 0x38bdf8, 0.38, 0.12, 0.95, 0.0, 0.54, -7.2, 1.0, 0, 0, 0, maxY);
      }
      const nBub = cnt(7);
      for (let k = 0; k < nBub; k++) {
        const a = Math.random() * 6.283, spd = 0.7 + Math.random() * 1.1;
        atlas.emitAdd(x + Math.cos(a) * 0.18, y + 0.18, z + Math.sin(a) * 0.18,
          Math.cos(a) * spd, 1.2 + Math.random() * 1.2, Math.sin(a) * spd,
          TILE.BUBBLE, 0xdff8ff, colorHex, 0.34 + Math.random() * 0.20, 0.52, 0.92, 0.0, 0.74, 0.6, 1.5, 0, 0, 0, maxY);
      }
      break;
    }
  }
}
