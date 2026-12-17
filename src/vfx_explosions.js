// High-Craft 256x256 4x4 (16-Tile) Particle Atlas + Billboard Sprite Pools (+2 draw calls total!)
// + 20 Truly Distinct Line-Clear Explosion Choreographies (mix of IN-PLACE & FLY-UP).
// Zero runtime object/geometry/material allocations; strict top-edge HUD clamping!
import * as THREE from "three";

// Tile indices inside the 4x4 (256x256) particle atlas
export const TILE = {
  GLOW: 0,
  SMOKE: 1,
  SPARK: 2,
  STAR: 3,
  RING: 4,
  DROPLET: 5,
  DIAMOND: 6,
  SNOWFLAKE: 7,
  BUBBLE: 8,
  HEART: 9,
  NOTE: 10,
  PIXEL: 11,
  PORTAL: 12,
  BOLT: 13,
  METEOR: 14,
  SPLASH: 15
};

// ---------------- 1. Procedural 256x256 4x4 Crisp Particle Texture Atlas ----------------
export function createParticleAtlasTexture(){
  const S = 256;
  const cell = S / 4; // 64px per tile
  const cv = document.createElement("canvas");
  cv.width = cv.height = S;
  const ctx = cv.getContext("2d");
  ctx.clearRect(0, 0, S, S);

  const centerOf = idx => {
    const col = idx % 4, row = Math.floor(idx / 4);
    return { cx: (col + 0.5) * cell, cy: (row + 0.5) * cell, r: cell * 0.42 };
  };

  // 0: Soft Glow
  {
    const { cx, cy, r } = centerOf(TILE.GLOW);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0.00, "rgba(255,255,255,1.0)");
    g.addColorStop(0.26, "rgba(255,255,255,0.88)");
    g.addColorStop(0.58, "rgba(255,255,255,0.32)");
    g.addColorStop(1.00, "rgba(255,255,255,0.0)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  }
  // 1: Layered Soft Smoke Cloud
  {
    const { cx, cy, r } = centerOf(TILE.SMOKE);
    const puffs = [[0,0,0.70,0.72],[-0.28,0.12,0.52,0.55],[0.28,0.08,0.50,0.55],[0.05,-0.26,0.48,0.52],[-0.14,-0.18,0.42,0.45]];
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
  // 2: Sharp Spark
  {
    const { cx, cy, r } = centerOf(TILE.SPARK);
    ctx.save(); ctx.translate(cx, cy);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.92);
    g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.35, "rgba(255,255,255,0.78)"); g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.96); ctx.quadraticCurveTo(r * 0.14, -r * 0.14, r * 0.65, 0);
    ctx.quadraticCurveTo(r * 0.14, r * 0.14, 0, r * 0.96);
    ctx.quadraticCurveTo(-r * 0.14, r * 0.14, -r * 0.65, 0);
    ctx.quadraticCurveTo(-r * 0.14, -r * 0.14, 0, -r * 0.96);
    ctx.fill(); ctx.restore();
  }
  // 3: Crisp 5-Pointed Star
  {
    const { cx, cy, r } = centerOf(TILE.STAR);
    ctx.save(); ctx.translate(cx, cy);
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rad = i % 2 === 0 ? r * 0.92 : r * 0.38;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fillStyle = "rgba(255,255,255,0.96)"; ctx.fill(); ctx.restore();
  }
  // 4: Shockwave Ring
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
    ctx.fillStyle = "rgba(255,255,255,0.92)"; ctx.fill(); ctx.restore();
  }
  // 6: Sharp Faceted Diamond
  {
    const { cx, cy, r } = centerOf(TILE.DIAMOND);
    ctx.save(); ctx.translate(cx, cy);
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.94); ctx.lineTo(r * 0.56, -r * 0.06); ctx.lineTo(0, r * 0.94); ctx.lineTo(-r * 0.56, -r * 0.06); ctx.closePath();
    ctx.fillStyle = "rgba(255,255,255,0.94)"; ctx.fill(); ctx.restore();
  }
  // 7: 6-Branch Snowflake
  {
    const { cx, cy, r } = centerOf(TILE.SNOWFLAKE);
    ctx.save(); ctx.translate(cx, cy);
    ctx.strokeStyle = "rgba(255,255,255,0.96)"; ctx.lineCap = "round";
    for (let k = 0; k < 6; k++) {
      ctx.save(); ctx.rotate((k * Math.PI) / 3);
      ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -r * 0.86); ctx.stroke();
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(0, -r * 0.44); ctx.lineTo(-r * 0.22, -r * 0.62); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -r * 0.44); ctx.lineTo(r * 0.22, -r * 0.62); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }
  // 8: Glossy Soap Bubble
  {
    const { cx, cy, r } = centerOf(TILE.BUBBLE);
    const g = ctx.createRadialGradient(cx, cy, r * 0.15, cx, cy, r * 0.92);
    g.addColorStop(0.00, "rgba(255,255,255,0.08)"); g.addColorStop(0.68, "rgba(255,255,255,0.22)");
    g.addColorStop(0.86, "rgba(255,255,255,0.92)"); g.addColorStop(1.00, "rgba(255,255,255,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r * 0.92, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.96)";
    ctx.beginPath(); ctx.ellipse(cx - r * 0.28, cy - r * 0.30, r * 0.18, r * 0.10, -0.65, 0, Math.PI * 2); ctx.fill();
  }
  // 9: Crisp Heart (Explosion 15)
  {
    const { cx, cy, r } = centerOf(TILE.HEART);
    ctx.save(); ctx.translate(cx, cy + r * 0.08);
    ctx.beginPath();
    ctx.moveTo(0, r * 0.72);
    ctx.bezierCurveTo(-r * 0.95, r * 0.12, -r * 0.85, -r * 0.85, 0, -r * 0.28);
    ctx.bezierCurveTo(r * 0.85, -r * 0.85, r * 0.95, r * 0.12, 0, r * 0.72);
    ctx.closePath();
    ctx.fillStyle = "rgba(255,255,255,0.96)"; ctx.fill(); ctx.restore();
  }
  // 10: Music Note (Explosion 18)
  {
    const { cx, cy, r } = centerOf(TILE.NOTE);
    ctx.save(); ctx.translate(cx, cy);
    ctx.fillStyle = "rgba(255,255,255,0.96)";
    ctx.beginPath(); ctx.ellipse(-r * 0.18, r * 0.44, r * 0.30, r * 0.22, -0.35, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(r * 0.02, -r * 0.72, r * 0.14, r * 1.15);
    ctx.beginPath(); ctx.moveTo(r * 0.08, -r * 0.72); ctx.quadraticCurveTo(r * 0.72, -r * 0.52, r * 0.52, -r * 0.05);
    ctx.lineWidth = 4.2; ctx.strokeStyle = "rgba(255,255,255,0.96)"; ctx.stroke();
    ctx.restore();
  }
  // 11: 8-bit Chunky Pixel Square (Explosion 13)
  {
    const { cx, cy, r } = centerOf(TILE.PIXEL);
    ctx.fillStyle = "rgba(255,255,255,0.98)";
    ctx.fillRect(cx - r * 0.72, cy - r * 0.72, r * 1.44, r * 1.44);
    ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.lineWidth = 2;
    ctx.strokeRect(cx - r * 0.80, cy - r * 0.80, r * 1.60, r * 1.60);
  }
  // 12: Swirling Magic Portal Vortex (Explosion 11)
  {
    const { cx, cy, r } = centerOf(TILE.PORTAL);
    ctx.save(); ctx.translate(cx, cy);
    ctx.strokeStyle = "rgba(255,255,255,0.95)";
    for (let k = 0; k < 3; k++) {
      ctx.save(); ctx.rotate((k * Math.PI * 2) / 3);
      ctx.lineWidth = 3.0; ctx.beginPath();
      ctx.arc(0, 0, r * 0.68, 0, Math.PI * 0.95); ctx.stroke();
      ctx.lineWidth = 2.0; ctx.beginPath();
      ctx.arc(0, 0, r * 0.38, 0.4, Math.PI * 1.2); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }
  // 13: Thick Lightning Bolt (Explosion 17)
  {
    const { cx, cy, r } = centerOf(TILE.BOLT);
    ctx.save(); ctx.translate(cx, cy);
    ctx.fillStyle = "rgba(255,255,255,0.98)";
    ctx.beginPath();
    ctx.moveTo(r * 0.15, -r * 0.92); ctx.lineTo(-r * 0.42, r * 0.06); ctx.lineTo(r * 0.04, r * 0.06);
    ctx.lineTo(-r * 0.18, r * 0.92); ctx.lineTo(r * 0.44, -r * 0.10); ctx.lineTo(-r * 0.02, -r * 0.10);
    ctx.closePath(); ctx.fill(); ctx.restore();
  }
  // 14: Fiery Meteor Rock (Explosion 19)
  {
    const { cx, cy, r } = centerOf(TILE.METEOR);
    ctx.save(); ctx.translate(cx, cy);
    const g = ctx.createRadialGradient(-r * 0.12, -r * 0.12, r * 0.1, 0, 0, r * 0.88);
    g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.55, "rgba(255,220,160,0.9)"); g.addColorStop(1, "rgba(255,100,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rad = r * (i % 2 === 0 ? 0.82 : 0.62);
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath(); ctx.fill(); ctx.restore();
  }
  // 15: Liquid Paint Splash Blob (Explosion 20)
  {
    const { cx, cy, r } = centerOf(TILE.SPLASH);
    ctx.save(); ctx.translate(cx, cy);
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.beginPath(); ctx.arc(0, 0, r * 0.48, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath(); ctx.arc(Math.cos(a) * r * 0.68, Math.sin(a) * r * 0.68, r * (i % 2 ? 0.18 : 0.24), 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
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
    float col = mod(idx, 4.0);
    float row = floor(idx / 4.0);
    vec2 localUv = mix(vec2(0.05), vec2(0.95), vec2(rp.x, 1.0 - rp.y));
    vec2 uv = (vec2(col, 3.0 - row) + localUv) / 4.0;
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
    this.size[i] = s0; this.alpha[i] = a0;
  }

  update(dt, viewH, dpr){
    const n = this.count;
    if (n === 0) { if (this.geo.drawRange.count !== 0) this.geo.setDrawRange(0, 0); return; }
    this.mat.uniforms.uScale.value = (viewH || 800) * (dpr || 1.5) * 0.56;
    let i = n - 1;
    while (i >= 0) {
      const a = this.age[i] + dt;
      const lf = this.life[i];
      const i3 = i * 3;
      if (a >= lf || this.pos[i3 + 1] > this.maxY[i]) {
        const last = this.count - 1;
        if (i !== last) {
          const l3 = last * 3;
          this.pos[i3] = this.pos[l3]; this.pos[i3 + 1] = this.pos[l3 + 1]; this.pos[i3 + 2] = this.pos[l3 + 2];
          this.col[i3] = this.col[l3]; this.col[i3 + 1] = this.col[l3 + 1]; this.col[i3 + 2] = this.col[l3 + 2];
          this.size[i] = this.size[last]; this.alpha[i] = this.alpha[last];
          this.tile[i] = this.tile[last]; this.rot[i] = this.rot[last];
          this.vx[i] = this.vx[last]; this.vy[i] = this.vy[last]; this.vz[i] = this.vz[last];
          this.gx[i] = this.gx[last]; this.gy[i] = this.gy[last]; this.gz[i] = this.gz[last];
          this.drag[i] = this.drag[last]; this.age[i] = this.age[last]; this.life[i] = this.life[last];
          this.s0[i] = this.s0[last]; this.s1[i] = this.s1[last];
          this.a0[i] = this.a0[last]; this.a1[i] = this.a1[last];
          this.r0[i] = this.r0[last]; this.g0[i] = this.g0[last]; this.b0[i] = this.b0[last];
          this.r1[i] = this.r1[last]; this.g1[i] = this.g1[last]; this.b1[i] = this.b1[last];
          this.vrot[i] = this.vrot[last]; this.maxY[i] = this.maxY[last];
        }
        this.count--;
        i--;
        continue;
      }
      this.age[i] = a;
      const p = a / lf;
      const d = Math.max(0, 1 - this.drag[i] * dt);
      this.vx[i] = (this.vx[i] + this.gx[i] * dt) * d;
      this.vy[i] = (this.vy[i] + this.gy[i] * dt) * d;
      this.vz[i] = (this.vz[i] + this.gz[i] * dt) * d;
      this.pos[i3]     += this.vx[i] * dt;
      this.pos[i3 + 1] += this.vy[i] * dt;
      this.pos[i3 + 2] += this.vz[i] * dt;
      this.rot[i] += this.vrot[i] * dt;
      this.size[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * p;
      const fade = p < 0.14 ? (p / 0.14) : (1 - (p - 0.14) / 0.86);
      this.alpha[i] = Math.max(0, this.a0[i] * fade + this.a1[i] * p);
      this.col[i3]     = this.r0[i] + (this.r1[i] - this.r0[i]) * p;
      this.col[i3 + 1] = this.g0[i] + (this.g1[i] - this.g0[i]) * p;
      this.col[i3 + 2] = this.b0[i] + (this.b1[i] - this.b0[i]) * p;
      i--;
    }
    this.posAttr.needsUpdate = true;
    this.colAttr.needsUpdate = true;
    this.sizeAttr.needsUpdate = true;
    this.alphaAttr.needsUpdate = true;
    this.tileAttr.needsUpdate = true;
    this.rotAttr.needsUpdate = true;
    this.geo.setDrawRange(0, this.count);
  }
}

export class AtlasParticlePool {
  constructor(scene){
    this.atlasTex = createParticleAtlasTexture();
    this.add = new SpriteSubPool(scene, this.atlasTex, 380, true);
    this.norm = new SpriteSubPool(scene, this.atlasTex, 220, false);
  }
  emitAdd(...args){ this.add.emit(...args); }
  emitNorm(...args){ this.norm.emit(...args); }
  isActive(){ return this.add.count > 0 || this.norm.count > 0; }
  update(dt, viewH, dpr){
    if (this.add.count > 0 || this.add.geo.drawRange.count > 0) this.add.update(dt, viewH, dpr);
    if (this.norm.count > 0 || this.norm.geo.drawRange.count > 0) this.norm.update(dt, viewH, dpr);
  }
}

// ---------------- 3. 20 Truly Distinct Explosion Definitions (Mix of IN-PLACE & FLY-UP!) ----------------
export const EXPLOSION_DEFS = [
  { id: 1,  name: "Voxel Parçalanma", mode: "inplace", preDur: 0.08, flyDur: 0.00, delayStep: 0.022, hitStopMs: 36, shake: 0.34, sfxId: "clear_voxel" },
  { id: 2,  name: "Cam Kırılması",    mode: "inplace", preDur: 0.14, flyDur: 0.00, delayStep: 0.024, hitStopMs: 42, shake: 0.28, sfxId: "clear_glass" },
  { id: 3,  name: "Toz Olma",         mode: "inplace", preDur: 0.34, flyDur: 0.00, delayStep: 0.030, hitStopMs: 0,  shake: 0.14, sfxId: "clear_dust" },
  { id: 4,  name: "Elektrik",         mode: "flyup",   preDur: 0.06, flyDur: 0.34, delayStep: 0.018, hitStopMs: 44, shake: 0.40, sfxId: "clear_electric" },
  { id: 5,  name: "Buz Kırılması",    mode: "inplace", preDur: 0.16, flyDur: 0.00, delayStep: 0.024, hitStopMs: 38, shake: 0.30, sfxId: "clear_ice" },
  { id: 6,  name: "Havai Fişek",      mode: "flyup",   preDur: 0.06, flyDur: 0.42, delayStep: 0.026, hitStopMs: 48, shake: 0.38, sfxId: "clear_firework" },
  { id: 7,  name: "Kara Delik",       mode: "inplace", preDur: 0.28, flyDur: 0.00, delayStep: 0.020, hitStopMs: 52, shake: 0.46, sfxId: "clear_blackhole" },
  { id: 8,  name: "Konfeti Topu",     mode: "inplace", preDur: 0.10, flyDur: 0.00, delayStep: 0.022, hitStopMs: 28, shake: 0.26, sfxId: "clear_confetti" },
  { id: 9,  name: "Lav / Ateş",       mode: "flyup",   preDur: 0.06, flyDur: 0.38, delayStep: 0.020, hitStopMs: 42, shake: 0.42, sfxId: "clear_lava" },
  { id: 10, name: "Baloncuk",         mode: "inplace", preDur: 0.18, flyDur: 0.00, delayStep: 0.026, hitStopMs: 0,  shake: 0.18, sfxId: "clear_bubble" },
  // +10 NEW DISTINCT EXPLOSIONS (Item 8: 11..20)
  { id: 11, name: "Sihirli Portal",   mode: "inplace", preDur: 0.24, flyDur: 0.00, delayStep: 0.024, hitStopMs: 38, shake: 0.30, sfxId: "clear_11" },
  { id: 12, name: "Domino Zinciri",   mode: "inplace", preDur: 0.12, flyDur: 0.00, delayStep: 0.055, hitStopMs: 24, shake: 0.26, sfxId: "clear_12" },
  { id: 13, name: "Pixel Dağılma",    mode: "inplace", preDur: 0.10, flyDur: 0.00, delayStep: 0.024, hitStopMs: 30, shake: 0.24, sfxId: "clear_13" },
  { id: 14, name: "Roket",            mode: "flyup",   preDur: 0.06, flyDur: 0.40, delayStep: 0.022, hitStopMs: 44, shake: 0.40, sfxId: "clear_14" },
  { id: 15, name: "Kalp / Sevgi",     mode: "inplace", preDur: 0.14, flyDur: 0.00, delayStep: 0.026, hitStopMs: 0,  shake: 0.18, sfxId: "clear_15" },
  { id: 16, name: "Kum Fırtınası",    mode: "inplace", preDur: 0.22, flyDur: 0.00, delayStep: 0.024, hitStopMs: 0,  shake: 0.20, sfxId: "clear_16" },
  { id: 17, name: "Şimşek Çakması",   mode: "inplace", preDur: 0.16, flyDur: 0.00, delayStep: 0.022, hitStopMs: 50, shake: 0.46, sfxId: "clear_17" },
  { id: 18, name: "Müzik Notaları",   mode: "inplace", preDur: 0.14, flyDur: 0.00, delayStep: 0.032, hitStopMs: 24, shake: 0.22, sfxId: "clear_18" },
  { id: 19, name: "Meteor Yağmuru",   mode: "inplace", preDur: 0.22, flyDur: 0.00, delayStep: 0.028, hitStopMs: 44, shake: 0.42, sfxId: "clear_19" },
  { id: 20, name: "Sıvı Sıçrama",     mode: "inplace", preDur: 0.16, flyDur: 0.00, delayStep: 0.024, hitStopMs: 26, shake: 0.26, sfxId: "clear_20" },
  // +3 NEW SPECTACLE explosions (fly-up wanderers -> shower bursts!)
  { id: 21, name: "Gökyüzü Gezgini", mode: "flyup",   preDur: 0.06, flyDur: 0.62, delayStep: 0.024, hitStopMs: 40, shake: 0.40, sfxId: "clear_21" },
  { id: 22, name: "Süpernova",        mode: "flyup",   preDur: 0.06, flyDur: 0.50, delayStep: 0.020, hitStopMs: 46, shake: 0.48, sfxId: "clear_22" },
  { id: 23, name: "Parça Sağanağı",   mode: "flyup",   preDur: 0.06, flyDur: 0.55, delayStep: 0.026, hitStopMs: 42, shake: 0.44, sfxId: "clear_23" }
];

// ---------------- 3b. +32 PROCEDURAL Spectacle Variants (ids 24-55) ----------------
// Each block is dealt traj (0-7 flight path) x fxId (100-115 burst recipe) -> 55 visually distinct pops!
const _EXTRA_TRAJ = ["Karmakarışık Süzülüş","Kozmik Sarmal","Sarkaç Yay","Takla Şovu","Yıldırım Zigzag","Uykulu Süzülme","Batış-Patlama","Meteor Dalış"];
const _EXTRA_FX   = ["Ateş ve Duman","Ejderha Erimesi","Kum Hortumu","Elmas Yağmuru","Konfeti Fırtınası","Yıldırım Ağı","Baloncuk Yükselişi","Kar Fırtınası","Kalp Çiçeği","Mücevher Sağanağı","Lav Sıçraması","Gökkuşağı Patlaması","Piksel Dağılması","Portal Girdabı","Nota Seli","Kum Fırtınası"];
const _EXTRA_SFX  = ["clear_firework","clear_lava","clear_electric","clear_confetti","clear_blackhole","clear_glass","clear_bubble","clear_dust","clear_voxel","clear_11","clear_12","clear_13","clear_14","clear_15","clear_16","clear_17","clear_18","clear_19","clear_20"];
for(let i = 0; i < 32; i++){
  const id = 24 + i;
  const inplace = (i % 4 !== 0); // 75% transform IN PLACE — only a few actually fly away
  const anim = (i * 3 + 1) % 8;
  EXPLOSION_DEFS.push({
    id,
    name: `${inplace ? "Yerinde" : _EXTRA_TRAJ[i % 8]} × ${_EXTRA_FX[(i * 5 + 7) % 16]}`,
    mode: inplace ? "inplace" : "flyup",
    preDur: inplace ? 0.36 + ((i * 17) % 22) / 100 : 0.05,
    flyDur: 0.44 + ((i * 37) % 30) / 100, delayStep: 0.020 + ((i * 13) % 10) / 1000,
    hitStopMs: 28 + ((i * 11) % 22), shake: 0.30 + ((i * 7) % 20) / 100, sfxId: _EXTRA_SFX[i % _EXTRA_SFX.length],
    traj: i % 8, fxId: 100 + ((i * 5 + 7) % 16), anim
  });
}

// ---------------- 4. Unique Burst Choreography Dispatcher (All 20 Variants!) ----------------
const CONFETTI_COLS = [0xE5252A, 0xFFC800, 0x17B26A, 0x1E6FFF, 0xB02BE0, 0xFF8A00, 0x00B8D9];
const LOVE_COLS     = [0xFF3377, 0xFF66AA, 0xFF99CC, 0xFFC800, 0xFFFFFF];
const SAND_COLS     = [0xF5C26B, 0xE09F3E, 0xFFE29A, 0xC67D24];
const NOTE_COLS     = [0x1E6FFF, 0xFF8A00, 0xB02BE0, 0x17B26A, 0xFFC800, 0xFF3B7F];

const _IS_MOBILE_VFX = typeof window !== "undefined" &&
  ((window.matchMedia && window.matchMedia("(pointer:coarse)").matches) || (window.devicePixelRatio || 1) > 2);

export function triggerExplosionBurst(id, x, y, z, colorHex, isCombo, isLow, maxY, atlas, lineBurst, CELL){
  const kScale = isLow ? 0.45 : (_IS_MOBILE_VFX ? (isCombo ? 0.78 : 0.62) : (isCombo ? 1.25 : 1.0));
  const N = base => Math.max(2, Math.round(base * kScale));

  switch (id) {
    case 1: { // Voxel Shatter
      const cnt = isLow ? 6 : (_IS_MOBILE_VFX ? (isCombo ? 10 : 8) : (isCombo ? 18 : 14));
      for (let i = 0; i < cnt && lineBurst.cCount < lineBurst.C_MAX; i++) {
        const idx = lineBurst.cCount++;
        const gx = (i % 3) - 1, gy = Math.floor(i / 9) - 0.5, gz = (Math.floor(i / 3) % 3) - 1;
        const spd = 2.0 + Math.random() * 2.2;
        lineBurst.cpx[idx] = x + gx * CELL * 0.26;
        lineBurst.cpy[idx] = y + (gy + 0.5) * CELL * 0.22;
        lineBurst.cpz[idx] = z + gz * CELL * 0.26;
        lineBurst.cvx[idx] = gx * spd + (Math.random() - 0.5) * 1.6;
        lineBurst.cvy[idx] = 2.0 + Math.random() * 2.2;
        lineBurst.cvz[idx] = gz * spd + (Math.random() - 0.5) * 1.6;
        lineBurst.crx[idx] = Math.random() * 6.28; lineBurst.cry[idx] = Math.random() * 6.28;
        lineBurst.cavx[idx] = (Math.random() - 0.5) * 14; lineBurst.cavy[idx] = (Math.random() - 0.5) * 14;
        const dur = 0.62 + Math.random() * 0.22;
        lineBurst.clife[idx] = dur; lineBurst.cmax[idx] = dur;
        lineBurst.csc[idx] = 0.86; lineBurst.csx[idx] = 1; lineBurst.csy[idx] = 1; lineBurst.csz[idx] = 1;
        lineBurst.cbounced[idx] = 1; lineBurst.cky[idx] = maxY;
        _cA.setHex(colorHex); lineBurst.crumbMesh.setColorAt(idx, _cA);
      }
      if (lineBurst.crumbMesh.instanceColor) lineBurst.crumbMesh.instanceColor.needsUpdate = true;
      atlas.emitAdd(x, y + 0.08, z, 0, 0.2, 0, TILE.RING, 0xffffff, colorHex, 0.55, 2.1, 0.9, 0, 0.30, 0, 0.5, 0, 0, 0, maxY);
      atlas.emitAdd(x, y + 0.14, z, 0, 0.3, 0, TILE.GLOW, 0xffffff, colorHex, 0.9, 0.2, 0.85, 0, 0.22, 0, 1, 0, 0, 0, maxY);
      break;
    }
    case 2: { // Glass Shatter
      atlas.emitAdd(x, y + 0.18, z, 0, 0.1, 0, TILE.GLOW, 0xffffff, 0xc8f4ff, 1.35, 0.2, 0.95, 0, 0.18, 0, 1, 0, 0, 0, maxY);
      const cnt = N(11);
      for (let i = 0; i < cnt; i++) {
        const a = (i / cnt) * 6.283 + (Math.random() - 0.5) * 0.35;
        const spd = 2.4 + Math.random() * 2.8;
        atlas.emitAdd(x, y + 0.14, z, Math.cos(a) * spd, 1.5 + Math.random() * 2.2, Math.sin(a) * spd,
          TILE.DIAMOND, i % 3 === 0 ? 0xffffff : colorHex, 0xb8f4ff, 0.48 + Math.random() * 0.22, 0.08, 0.96, 0, 0.55 + Math.random() * 0.2, -7.5, 0.9, (Math.random() - 0.5) * 12, 0, 0, maxY);
      }
      for (let i = 0; i < N(5); i++) {
        const a = Math.random() * 6.283;
        atlas.emitAdd(x + Math.cos(a) * 0.2, y + 0.2, z + Math.sin(a) * 0.2, Math.cos(a) * 1.4, 0.8 + Math.random(), Math.sin(a) * 1.4,
          TILE.SPARK, 0xffffff, 0xe0f8ff, 0.55, 0.05, 1.0, 0, 0.32, 0, 1.5, 4.0, 0, 0, maxY);
      }
      break;
    }
    case 3: { // Thanos Dust
      const cnt = N(16);
      for (let i = 0; i < cnt; i++) {
        const ox = (Math.random() - 0.5) * CELL * 0.85, oz = (Math.random() - 0.5) * CELL * 0.85;
        atlas.emitNorm(x + ox, y + 0.06 + Math.random() * 0.25, z + oz,
          0.9 + Math.random() * 1.6, 0.6 + Math.random() * 1.2, -0.35 + (Math.random() - 0.5) * 0.8,
          i % 3 === 0 ? TILE.SMOKE : TILE.PIXEL, colorHex, 0x8f887d,
          i % 3 === 0 ? 0.38 : 0.22, 0.04, 0.92, 0, 0.72 + Math.random() * 0.36, 0.55, 0.8, (Math.random() - 0.5) * 5, 1.8, -0.4, maxY);
      }
      break;
    }
    case 4: { // Electric Fly-Up
      atlas.emitAdd(x, y, z, 0, 0, 0, TILE.GLOW, 0xffffff, 0x38bdf8, 1.6, 0.25, 1.0, 0, 0.20, 0, 1, 0, 0, 0, maxY);
      atlas.emitAdd(x, y, z, 0, 0, 0, TILE.RING, 0x7dd3fc, 0x0ea5e9, 0.5, 2.4, 0.95, 0, 0.26, 0, 0.5, 0, 0, 0, maxY);
      const cnt = N(12);
      for (let i = 0; i < cnt; i++) {
        const a = (i / cnt) * 6.283 + (Math.random() - 0.5) * 0.25;
        const spd = 2.8 + Math.random() * 3.0;
        atlas.emitAdd(x, y, z, Math.cos(a) * spd, (Math.random() - 0.3) * 3.2, Math.sin(a) * spd,
          TILE.SPARK, 0xffffff, i % 2 === 0 ? 0x38bdf8 : 0x818cf8, 0.62, 0.08, 1.0, 0, 0.38 + Math.random() * 0.18, -1.5, 2.2, (Math.random() - 0.5) * 14, 0, 0, maxY);
      }
      break;
    }
    case 5: { // Ice Freeze & Shatter
      atlas.emitNorm(x, y + 0.14, z, 0, 0.45, 0, TILE.SMOKE, 0xdff6ff, 0x7dd3fc, 0.65, 1.8, 0.62, 0, 0.68, 0.25, 1.2, 1.2, 0, 0, maxY);
      atlas.emitAdd(x, y + 0.10, z, 0, 0.1, 0, TILE.RING, 0xffffff, 0x38bdf8, 0.45, 2.0, 0.9, 0, 0.28, 0, 0.5, 0, 0, 0, maxY);
      const cnt = N(10);
      for (let i = 0; i < cnt; i++) {
        const a = (i / cnt) * 6.283 + (Math.random() - 0.5) * 0.3;
        const spd = 1.8 + Math.random() * 2.2;
        const isFlake = i % 2 === 0;
        atlas.emitAdd(x, y + 0.15, z, Math.cos(a) * spd, 1.2 + Math.random() * 1.8, Math.sin(a) * spd,
          isFlake ? TILE.SNOWFLAKE : TILE.DIAMOND, 0xffffff, 0x7ae8ff, isFlake ? 0.50 : 0.42, 0.08, 0.96, 0, 0.65 + Math.random() * 0.22, isFlake ? -2.2 : -6.5, 1.1, (Math.random() - 0.5) * 8, 0, 0, maxY);
      }
      break;
    }
    case 6: { // Firework Flower
      atlas.emitAdd(x, y, z, 0, 0, 0, TILE.RING, 0xfff59d, colorHex, 0.45, 2.5, 0.95, 0, 0.34, 0, 0.5, 0, 0, 0, maxY);
      const cnt = N(14);
      for (let i = 0; i < cnt; i++) {
        const a = (i / cnt) * 6.283;
        const spd = 2.8 + (i % 2) * 1.3;
        const col = i % 3 === 0 ? 0xffe066 : (i % 3 === 1 ? colorHex : CONFETTI_COLS[i % CONFETTI_COLS.length]);
        atlas.emitAdd(x, y, z, Math.cos(a) * spd, 1.2 + Math.sin(a * 2) * 1.1, Math.sin(a) * spd,
          i % 2 === 0 ? TILE.STAR : TILE.DROPLET, 0xffffff, col, 0.50, 0.08, 1.0, 0, 0.68 + Math.random() * 0.24, -4.4, 2.1, (Math.random() - 0.5) * 6, 0, 0, maxY);
      }
      break;
    }
    case 7: { // Black Hole Implosion -> Shockwave
      atlas.emitAdd(x, y + 0.16, z, 0, 0.05, 0, TILE.GLOW, 0xffffff, 0xc84dff, 1.75, 0.1, 1.0, 0, 0.24, 0, 1, 0, 0, 0, maxY);
      atlas.emitAdd(x, y + 0.12, z, 0, 0.05, 0, TILE.RING, 0xe879f9, 0x6d28d9, 0.35, 2.8, 0.98, 0, 0.34, 0, 0.5, 0, 0, 0, maxY);
      const cnt = N(10);
      for (let i = 0; i < cnt; i++) {
        const a = (i / cnt) * 6.283;
        const spd = 3.0 + Math.random() * 2.2;
        atlas.emitAdd(x, y + 0.15, z, Math.cos(a) * spd, 0.8 + Math.random() * 1.4, Math.sin(a) * spd,
          i % 2 === 0 ? TILE.STAR : TILE.GLOW, 0xffffff, i % 2 === 0 ? 0xc084fc : 0x38bdf8, 0.44, 0.05, 0.96, 0, 0.50 + Math.random() * 0.2, -1.2, 1.6, 5.0, 0, 0, maxY);
      }
      break;
    }
    case 8: { // Confetti Cannon
      atlas.emitAdd(x, y + 0.16, z, 0, 0.2, 0, TILE.RING, 0xffe066, 0xff4da6, 0.45, 1.85, 0.88, 0, 0.24, 0, 0.5, 0, 0, 0, maxY);
      const cnt = N(14);
      for (let i = 0; i < cnt; i++) {
        const a = (i / cnt) * 6.283 + (Math.random() - 0.5) * 0.4;
        const spd = 1.4 + Math.random() * 2.2;
        const col = CONFETTI_COLS[i % CONFETTI_COLS.length];
        const tile = i % 3 === 0 ? TILE.STAR : (i % 3 === 1 ? TILE.BUBBLE : TILE.DIAMOND);
        atlas.emitAdd(x, y + 0.16, z, Math.cos(a) * spd, 2.4 + Math.random() * 2.2, Math.sin(a) * spd,
          tile, col, col, 0.44 + Math.random() * 0.16, 0.16, 0.96, 0, 0.85 + Math.random() * 0.28, -3.2, 1.4, (Math.random() - 0.5) * 10, 0, 0, maxY);
      }
      break;
    }
    case 9: { // Lava / Fire Rocket
      atlas.emitAdd(x, y, z, 0, 0.2, 0, TILE.GLOW, 0xfff8b8, 0xff4500, 1.55, 0.35, 1.0, 0, 0.32, 0.4, 1.5, 0, 0, 0, maxY);
      atlas.emitAdd(x, y, z, 0, 0.1, 0, TILE.RING, 0xffd54f, 0xff3d00, 0.45, 2.2, 0.9, 0, 0.28, 0, 0.5, 0, 0, 0, maxY);
      for (let i = 0; i < N(4); i++) {
        atlas.emitNorm(x + (Math.random() - 0.5) * 0.35, y + 0.1, z + (Math.random() - 0.5) * 0.35,
          (Math.random() - 0.5) * 1.4, 0.9 + Math.random() * 1.1, (Math.random() - 0.5) * 1.4,
          TILE.SMOKE, 0x4b536b, 0x1c202e, 0.55, 1.65, 0.72, 0, 0.65 + Math.random() * 0.22, 0.5, 1.2, (Math.random() - 0.5) * 3, 0, 0, maxY);
      }
      for (let i = 0; i < N(10); i++) {
        const a = Math.random() * 6.283, spd = 2.0 + Math.random() * 2.6;
        atlas.emitAdd(x, y, z, Math.cos(a) * spd, 1.2 + Math.random() * 2.0, Math.sin(a) * spd,
          TILE.SPARK, 0xfff59d, 0xff4500, 0.48, 0.06, 1.0, 0, 0.46 + Math.random() * 0.2, -5.2, 1.3, 6.0, 0, 0, maxY);
      }
      break;
    }
    case 10: { // Bubble Pop
      atlas.emitAdd(x, y + 0.20, z, 0, 0.1, 0, TILE.RING, 0xffffff, 0x7ce8ff, 0.5, 1.9, 0.85, 0, 0.24, 0, 0.5, 0, 0, 0, maxY);
      const cnt = N(11);
      for (let i = 0; i < cnt; i++) {
        const a = (i / cnt) * 6.283 + (Math.random() - 0.5) * 0.4;
        const spd = 1.2 + Math.random() * 1.9;
        const isBub = i % 2 === 0;
        atlas.emitAdd(x, y + 0.18, z, Math.cos(a) * spd, isBub ? (1.3 + Math.random() * 1.4) : (1.6 + Math.random() * 1.5), Math.sin(a) * spd,
          isBub ? TILE.BUBBLE : TILE.DROPLET, 0xe8fbff, isBub ? 0xd8b4fe : colorHex,
          isBub ? 0.52 : 0.34, isBub ? 0.18 : 0.06, 0.92, 0, 0.72 + Math.random() * 0.26, isBub ? 0.35 : -5.5, 1.3, 0, 0, 0, maxY);
      }
      break;
    }
    // ================= +10 NEW DISTINCT EXPLOSIONS (11..20) =================
    case 11: { // Sihirli Portal: glowing violet-cyan portal opens + stars fountain out!
      atlas.emitAdd(x, y + 0.18, z, 0, 0.05, 0, TILE.PORTAL, 0xe066ff, 0x38bdf8, 0.65, 2.35, 1.0, 0, 0.44, 0, 0.5, 7.5, 0, 0, maxY);
      atlas.emitAdd(x, y + 0.14, z, 0, 0.05, 0, TILE.RING, 0xffffff, 0xb02be0, 0.4, 2.4, 0.9, 0, 0.32, 0, 0.5, 0, 0, 0, maxY);
      for (let i = 0; i < N(11); i++) {
        const a = (i / N(11)) * 6.283;
        const spd = 1.8 + Math.random() * 2.2;
        atlas.emitAdd(x, y + 0.18, z, Math.cos(a) * spd, 2.0 + Math.random() * 2.2, Math.sin(a) * spd,
          TILE.STAR, 0xffffff, i % 2 === 0 ? 0xe066ff : 0x38bdf8, 0.46, 0.08, 1.0, 0, 0.62 + Math.random() * 0.2, -2.5, 1.2, 6.0, 0, 0, maxY);
      }
      break;
    }
    case 12: { // Domino Zinciri: crisp wave pop + bright expanding halo ring
      atlas.emitAdd(x, y + 0.14, z, 0, 0.1, 0, TILE.RING, 0xffffff, colorHex, 0.42, 2.15, 0.96, 0, 0.28, 0, 0.5, 0, 0, 0, maxY);
      atlas.emitAdd(x, y + 0.18, z, 0, 0.2, 0, TILE.GLOW, 0xffffff, colorHex, 1.05, 0.15, 0.92, 0, 0.20, 0, 1, 0, 0, 0, maxY);
      for (let i = 0; i < N(8); i++) {
        const a = (i / N(8)) * 6.283;
        atlas.emitAdd(x, y + 0.16, z, Math.cos(a) * 2.4, 1.5 + Math.random() * 1.4, Math.sin(a) * 2.4,
          TILE.SPARK, 0xffffff, colorHex, 0.42, 0.06, 0.95, 0, 0.38, -3.5, 1.6, 5.0, 0, 0, maxY);
      }
      break;
    }
    case 13: { // Pixel Dağılma: 8-bit chunky squares rising upward!
      const cnt = N(14);
      for (let i = 0; i < cnt; i++) {
        const ox = ((i % 4) - 1.5) * CELL * 0.22;
        const oz = (Math.floor(i / 4) - 1.5) * CELL * 0.22;
        atlas.emitAdd(x + ox, y + 0.10, z + oz, (Math.random() - 0.5) * 1.1, 2.2 + Math.random() * 2.2, (Math.random() - 0.5) * 1.1,
          TILE.PIXEL, colorHex, 0xffffff, 0.34, 0.06, 0.98, 0, 0.58 + Math.random() * 0.25, 0.6, 1.0, 0, 0, 0, maxY);
      }
      break;
    }
    case 14: { // Roket (fly-up apex): huge colorful firework ring + dark billowing smoke ring!
      atlas.emitAdd(x, y, z, 0, 0, 0, TILE.GLOW, 0xffffff, colorHex, 1.75, 0.25, 1.0, 0, 0.28, 0, 1, 0, 0, 0, maxY);
      atlas.emitAdd(x, y, z, 0, 0, 0, TILE.RING, 0xffffff, colorHex, 0.5, 2.7, 0.95, 0, 0.34, 0, 0.5, 0, 0, 0, maxY);
      for (let i = 0; i < N(6); i++) {
        const a = (i / N(6)) * 6.283;
        atlas.emitNorm(x, y, z, Math.cos(a) * 2.0, 0.4, Math.sin(a) * 2.0,
          TILE.SMOKE, 0xd8e0f0, 0x454d63, 0.45, 1.25, 0.70, 0, 0.56, 0.3, 1.4, 2.0, 0, 0, maxY);
      }
      for (let i = 0; i < N(10); i++) {
        const a = (i / N(10)) * 6.283;
        atlas.emitAdd(x, y, z, Math.cos(a) * 3.0, 1.0 + Math.random() * 1.6, Math.sin(a) * 3.0,
          TILE.STAR, 0xfff59d, CONFETTI_COLS[i % CONFETTI_COLS.length], 0.46, 0.08, 1.0, 0, 0.58, -4.0, 1.6, 5.0, 0, 0, maxY);
      }
      break;
    }
    case 15: { // Kalp / Sevgi: floating pink/red hearts + golden stars + pink glow
      atlas.emitAdd(x, y + 0.16, z, 0, 0.2, 0, TILE.GLOW, 0xff99cc, 0xff3377, 1.3, 0.2, 0.85, 0, 0.32, 0, 1, 0, 0, 0, maxY);
      const cnt = N(11);
      for (let i = 0; i < cnt; i++) {
        const a = (i / cnt) * 6.283 + (Math.random() - 0.5) * 0.4;
        const col = LOVE_COLS[i % LOVE_COLS.length];
        atlas.emitAdd(x + Math.cos(a) * 0.18, y + 0.16, z + Math.sin(a) * 0.18,
          Math.cos(a) * 1.1, 1.8 + Math.random() * 1.8, Math.sin(a) * 1.1,
          i % 3 === 0 ? TILE.STAR : TILE.HEART, col, 0xffffff, 0.48, 0.14, 0.98, 0, 0.82 + Math.random() * 0.28, 0.2, 1.4, (Math.random() - 0.5) * 3, 0, 0, maxY);
      }
      break;
    }
    case 16: { // Kum Fırtınası: golden sand grains swirling in a whirlwind vortex!
      atlas.emitNorm(x, y + 0.14, z, 0, 0.5, 0, TILE.SMOKE, 0xf5c26b, 0x8f6224, 0.55, 1.55, 0.55, 0, 0.62, 0.3, 1.0, 6.0, 0.6, 0, maxY);
      const cnt = N(16);
      for (let i = 0; i < cnt; i++) {
        const a = (i / cnt) * 6.283;
        // Tangential vortex velocity!
        const tx = -Math.sin(a) * 2.8 + Math.cos(a) * 1.0;
        const tz =  Math.cos(a) * 2.8 + Math.sin(a) * 1.0;
        const col = SAND_COLS[i % SAND_COLS.length];
        atlas.emitAdd(x + Math.cos(a) * 0.24, y + 0.12, z + Math.sin(a) * 0.24, tx, 1.4 + Math.random() * 1.6, tz,
          TILE.PIXEL, col, 0xffe8a8, 0.24, 0.05, 0.94, 0, 0.68 + Math.random() * 0.25, 0.4, 1.1, 8.0, 0, 0, maxY);
      }
      break;
    }
    case 17: { // Şimşek Çakması: thick lightning bolt strikes from sky + white flash + shockwave!
      atlas.emitAdd(x, y + 1.6, z, 0, -2.0, 0, TILE.BOLT, 0xffffff, 0x60a5fa, 1.85, 0.65, 1.0, 0, 0.26, 0, 0.5, 0, 0, 0, maxY);
      atlas.emitAdd(x, y + 0.65, z, 0, -0.5, 0, TILE.BOLT, 0xffffff, 0x38bdf8, 1.65, 0.55, 1.0, 0, 0.26, 0, 0.5, 0, 0, 0, maxY);
      atlas.emitAdd(x, y + 0.14, z, 0, 0, 0, TILE.GLOW, 0xffffff, 0x93c5fd, 1.9, 0.15, 1.0, 0, 0.22, 0, 1, 0, 0, 0, maxY);
      atlas.emitAdd(x, y + 0.10, z, 0, 0.05, 0, TILE.RING, 0xffffff, 0x38bdf8, 0.5, 2.7, 0.98, 0, 0.30, 0, 0.5, 0, 0, 0, maxY);
      for (let i = 0; i < N(10); i++) {
        const a = (i / N(10)) * 6.283;
        atlas.emitAdd(x, y + 0.16, z, Math.cos(a) * 3.2, 1.2 + Math.random() * 1.8, Math.sin(a) * 3.2,
          TILE.SPARK, 0xffffff, 0x60a5fa, 0.50, 0.06, 1.0, 0, 0.38, -2.0, 1.8, 8.0, 0, 0, maxY);
      }
      break;
    }
    case 18: { // Müzik Notaları: colorful floating notes + rhythmic sound-wave rings!
      atlas.emitAdd(x, y + 0.15, z, 0, 0.2, 0, TILE.RING, 0xffe066, 0xb02be0, 0.4, 2.1, 0.92, 0, 0.34, 0, 0.5, 0, 0, 0, maxY);
      atlas.emitAdd(x, y + 0.22, z, 0, 0.3, 0, TILE.RING, 0x38bdf8, 0x17b26a, 0.3, 1.6, 0.85, 0, 0.42, 0, 0.5, 0, 0, 0, maxY);
      const cnt = N(10);
      for (let i = 0; i < cnt; i++) {
        const a = (i / cnt) * 6.283;
        const col = NOTE_COLS[i % NOTE_COLS.length];
        atlas.emitAdd(x, y + 0.18, z, Math.cos(a) * 1.4, 2.0 + Math.random() * 1.6, Math.sin(a) * 1.4,
          TILE.NOTE, col, 0xffffff, 0.52, 0.16, 0.98, 0, 0.80 + Math.random() * 0.24, -0.6, 1.3, (Math.random() - 0.5) * 4, 0, 0, maxY);
      }
      break;
    }
    case 19: { // Meteor Yağmuru: flaming meteor slams down + blazing ember sparks!
      atlas.emitAdd(x - 0.35, y + 1.0, z - 0.25, 1.8, -5.2, 1.2, TILE.METEOR, 0xfff59d, 0xff4500, 0.95, 0.35, 1.0, 0, 0.24, 0, 0.2, 8.0, 0, 0, maxY);
      atlas.emitAdd(x, y + 0.16, z, 0, 0.1, 0, TILE.GLOW, 0xfff8b8, 0xff5500, 1.55, 0.2, 1.0, 0, 0.28, 0, 1, 0, 0, 0, maxY);
      atlas.emitAdd(x, y + 0.10, z, 0, 0.05, 0, TILE.RING, 0xffa83e, 0xe5252a, 0.45, 2.3, 0.95, 0, 0.30, 0, 0.5, 0, 0, 0, maxY);
      for (let i = 0; i < N(11); i++) {
        const a = (i / N(11)) * 6.283;
        atlas.emitAdd(x, y + 0.14, z, Math.cos(a) * (2.2 + Math.random() * 2.0), 1.8 + Math.random() * 2.4, Math.sin(a) * (2.2 + Math.random() * 2.0),
          i % 3 === 0 ? TILE.METEOR : TILE.SPARK, 0xffe066, 0xff3b00, 0.45, 0.06, 1.0, 0, 0.52, -6.5, 1.2, 6.0, 0, 0, maxY);
      }
      break;
    }
    case 20: { // Sıvı Sıçrama: liquid paint splat + glossy bouncing droplets + colored puddle ring!
      atlas.emitNorm(x, y + 0.08, z, 0, 0.04, 0, TILE.SPLASH, colorHex, colorHex, 0.65, 1.85, 0.88, 0, 0.55, 0, 0.5, 1.5, 0, 0, maxY);
      atlas.emitAdd(x, y + 0.10, z, 0, 0.05, 0, TILE.RING, 0xffffff, colorHex, 0.4, 2.0, 0.85, 0, 0.28, 0, 0.5, 0, 0, 0, maxY);
      const cnt = N(12);
      for (let i = 0; i < cnt; i++) {
        const a = (i / cnt) * 6.283 + (Math.random() - 0.5) * 0.35;
        const spd = 1.6 + Math.random() * 2.4;
        atlas.emitAdd(x, y + 0.14, z, Math.cos(a) * spd, 2.2 + Math.random() * 2.0, Math.sin(a) * spd,
          TILE.DROPLET, 0xffffff, colorHex, 0.44, 0.08, 0.96, 0, 0.60 + Math.random() * 0.22, -7.8, 1.0, 0, 0, 0, maxY);
      }
      break;
    }
    case 21: { // Gökyüzü Gezgini (wander apex): block bursts into a swirling galaxy of pixels + stars!
      atlas.emitAdd(x, y, z, 0, 0, 0, TILE.GLOW, 0xffffff, colorHex, 1.6, 0.2, 1.0, 0, 0.30, 0, 1, 0, 0, 0, maxY);
      atlas.emitAdd(x, y, z, 0, 0, 0, TILE.RING, 0xffffff, colorHex, 0.45, 2.4, 0.95, 0, 0.32, 0, 0.5, 0, 0, 0, maxY);
      const cnt = N(16);
      for (let i = 0; i < cnt; i++) {
        const a = (i / cnt) * 6.283 + Math.random() * 0.4;
        const spd = 1.4 + Math.random() * 2.6;
        // Tangential spiral swirl — pieces orbit outward like a tiny galaxy!
        const tx = -Math.sin(a) * spd * 0.9 + Math.cos(a) * spd * 0.4;
        const tz =  Math.cos(a) * spd * 0.9 + Math.sin(a) * spd * 0.4;
        atlas.emitAdd(x, y, z, tx, 1.0 + Math.random() * 2.2, tz,
          i % 3 === 0 ? TILE.STAR : TILE.PIXEL, CONFETTI_COLS[i % CONFETTI_COLS.length], colorHex,
          0.40, 0.07, 0.96, 0, 0.70 + Math.random() * 0.25, -2.6, 1.2, (Math.random() - 0.5) * 6, 0, 0, maxY);
      }
      break;
    }
    case 22: { // Süpernova (fly-up apex): blinding core flash + double shockwave + ember rain!
      atlas.emitAdd(x, y, z, 0, 0, 0, TILE.GLOW, 0xffffff, 0xfff3b0, 2.1, 0.12, 1.0, 0, 0.34, 0, 1, 0, 0, 0, maxY);
      atlas.emitAdd(x, y, z, 0, 0, 0, TILE.RING, 0xffffff, 0xffd54f, 0.5, 3.4, 1.0, 0, 0.36, 0, 0.5, 0, 0, 0, maxY);
      atlas.emitAdd(x, y, z, 0, 0, 0, TILE.RING, colorHex, 0xff6a00, 0.4, 4.6, 0.9, 0.05, 0.44, 0, 0.5, 0, 0, 0, maxY);
      const cnt = N(14);
      for (let i = 0; i < cnt; i++) {
        const a = (i / cnt) * 6.283;
        const spd = 2.6 + Math.random() * 2.8;
        atlas.emitAdd(x, y, z, Math.cos(a) * spd, 0.8 + Math.random() * 2.4, Math.sin(a) * spd,
          TILE.METEOR, 0xfff59d, CONFETTI_COLS[i % CONFETTI_COLS.length], 0.44, 0.10, 1.0, 0, 0.55 + Math.random() * 0.2, -5.5, 0.9, 0, 0, 0, maxY);
      }
      for (let i = 0; i < N(6); i++) {
        const a = (i / N(6)) * 6.283;
        atlas.emitNorm(x, y, z, Math.cos(a) * 1.2, 0.5, Math.sin(a) * 1.2,
          TILE.SMOKE, 0x5a4632, 0x241a10, 0.5, 1.6, 0.6, 0, 0.7, 0.4, 1.2, 1.5, 0, 0, maxY);
      }
      break;
    }
    case 23: { // Parça Sağanağı (fly-up apex): block explodes into a SHOWER of tumbling diamond shards!
      atlas.emitAdd(x, y, z, 0, 0.1, 0, TILE.GLOW, 0xffffff, colorHex, 1.4, 0.18, 0.95, 0, 0.26, 0, 1, 0, 0, 0, maxY);
      const cnt = N(20);
      for (let i = 0; i < cnt; i++) {
        const a = (i / cnt) * 6.283 + (Math.random() - 0.5) * 0.5;
        const spd = 1.8 + Math.random() * 3.0;
        atlas.emitAdd(x, y, z, Math.cos(a) * spd, 1.6 + Math.random() * 2.6, Math.sin(a) * spd,
          i % 2 === 0 ? TILE.DIAMOND : TILE.PIXEL, CONFETTI_COLS[i % CONFETTI_COLS.length], 0xffffff,
          0.36 + Math.random() * 0.14, 0.05, 0.98, 0, 0.75 + Math.random() * 0.3, -6.5, 0.8, (Math.random() - 0.5) * 10, 0, 0, maxY);
      }
      // Secondary mini-bursts around the blast so it reads as a multi-piece shatter!
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * 6.283 + 0.4;
        atlas.emitAdd(x + Math.cos(a) * 0.4, y + 0.15, z + Math.sin(a) * 0.4, Math.cos(a) * 1.4, 1.2, Math.sin(a) * 1.4,
          TILE.SPARK, 0xffffff, colorHex, 0.4, 0.05, 0.95, 0, 0.4, -3.0, 1.4, 6.0, 0, 0, maxY);
      }
      break;
    }
    default: {
      // ids 24-55 arrive here as fxId 100-115 -> procedural recipe engine (16 burst themes x block color!)
      const r = Math.max(0, Math.min(15, id - 100));
      const ACC = [0xffd54f, 0x38bdf8, 0xff3d81, 0x4ade80, 0xb02be0, 0xff6a00];
      const acc = ACC[(x * 7 + z * 13) % ACC.length | 0];
      const cnt = N(16 + (r % 5) * 4);
      atlas.emitAdd(x, y, z, 0, 0.1, 0, TILE.GLOW, 0xffffff, colorHex, 1.3, 0.2, 0.95, 0, 0.3, 0, 1, 0, 0, 0, maxY);
      if (r % 4 === 0) atlas.emitAdd(x, y, z, 0, 0, 0, TILE.RING, 0xffffff, colorHex, 0.4, 2.6, 0.95, 0, 0.34, 0, 0.5, 0, 0, 0, maxY);
      else if (r % 4 === 2) { // vertical plasma beam column — no ring, totally different silhouette
        for (let b = 0; b < 4; b++) atlas.emitAdd(x, y + b * 0.45, z, 0, 3.5 + b * 0.4, 0, TILE.GLOW, 0xffffff, acc, 0.55 - b * 0.08, 0.1, 0.9, 0, 0.22, 0, 0.8, 0, 0, 0, maxY);
      }
      for (let i = 0; i < cnt; i++) {
        const a = (i / cnt) * 6.283 + (Math.random() - 0.5) * 0.5;
        const spd = 1.5 + Math.random() * 2.8;
        let tile = TILE.PIXEL, c0 = CONFETTI_COLS[i % CONFETTI_COLS.length], c1 = colorHex;
        let vx = Math.cos(a) * spd, vy = 1.4 + Math.random() * 2.4, vz = Math.sin(a) * spd;
        let grav = -3.5, life = 0.6 + Math.random() * 0.3, s0 = 0.36;
        switch (r) {
          case 0: tile = TILE.GLOW; c0 = 0xfff3b0; c1 = 0xff6a00; vy = 2.2 + Math.random() * 2.0; grav = -1.2; life = 0.7; // ATEŞ: blocks rocket up wreathed in flame + smoke
            atlas.emitNorm(x, y, z, vx * 0.4, vy * 0.6, vz * 0.4, TILE.SMOKE, 0x6b5a48, 0x2a2018, 0.5, 1.7, 0.55, 0, 0.6, 0.3, 1.3, 1.6, 0, 0, maxY); break;
          case 1: tile = TILE.DROPLET; c0 = 0xd9f99d; c1 = 0x22c55e; vy = -0.4 - Math.random() * 0.6; grav = -2.2; life = 0.9; s0 = 0.3; break; // ERİME: green melt drips downward
          case 2: tile = TILE.SMOKE; c0 = 0xd6b25e; c1 = 0x8a6420; vx = -Math.sin(a) * spd; vz = Math.cos(a) * spd; vy = 1.2 + Math.random(); grav = -0.4; life = 0.8; break; // KUM HORTUMU
          case 3: tile = TILE.DIAMOND; c0 = acc; c1 = 0xffffff; grav = -7.5; vy = 2.6 + Math.random() * 2.0; s0 = 0.3; life = 0.85; break; // ELMAS YAĞMURU
          case 4: tile = i % 3 === 0 ? TILE.HEART : TILE.STAR; c0 = CONFETTI_COLS[i % 7]; c1 = 0xffffff; vy = 2.4 + Math.random() * 1.8; grav = -1.6; life = 0.9; s0 = 0.44; break; // KONFETİ
          case 5: tile = TILE.BOLT; c0 = 0xffffff; c1 = 0x60a5fa; vy = 3.2; grav = -8; life = 0.4; s0 = 0.5; break; // YILDIRIM AĞI
          case 6: tile = TILE.BUBBLE; c0 = 0xdff8ff; c1 = acc; vy = 1.6 + Math.random() * 1.6; grav = 1.8; life = 1.0; s0 = 0.4; break; // BALONCUK yükselir
          case 7: tile = TILE.SNOWFLAKE; c0 = 0xffffff; c1 = 0x7ae8ff; vy = 0.8 + Math.random(); grav = -1.0; life = 1.0; s0 = 0.36; break; // KAR
          case 8: tile = TILE.HEART; c0 = 0xff66aa; c1 = 0xff3377; vy = 1.8 + Math.random() * 1.6; grav = -0.8; life = 1.0; s0 = 0.46; break; // KALP
          case 9: tile = TILE.DIAMOND; c0 = acc; c1 = colorHex; vy = 3.0 + Math.random() * 2.2; grav = -6.0; life = 0.8; s0 = 0.34; break; // MÜCEVHER
          case 10: tile = TILE.SPLASH; c0 = 0xffe04a; c1 = 0xff4500; vy = 2.0 + Math.random() * 2.0; grav = -8.5; life = 0.7; s0 = 0.55; break; // LAV
          case 11: c0 = CONFETTI_COLS[i % 7]; c1 = CONFETTI_COLS[(i + 3) % 7]; vy = 1.6 + Math.random() * 2.0; grav = -2.4; life = 0.8; break; // GÖKKUŞAĞI
          case 12: tile = TILE.PIXEL; c0 = colorHex; c1 = acc; vy = 2.6 + Math.random() * 2.2; grav = -4.5; life = 0.7; s0 = 0.4; break; // PİKSEL
          case 13: tile = TILE.PORTAL; c0 = 0xb02be0; c1 = 0x00e5ff; vx = -Math.cos(a) * spd * 0.7; vz = -Math.sin(a) * spd * 0.7; vy = 1.4; grav = -0.5; life = 0.9; s0 = 0.42; break; // PORTAL girdabı
          case 14: tile = TILE.NOTE; c0 = NOTE_COLS[i % NOTE_COLS.length]; c1 = 0xffffff; vy = 2.0 + Math.random() * 1.6; grav = -0.7; life = 1.0; s0 = 0.46; break; // NOTA
          default: tile = TILE.PIXEL; c0 = SAND_COLS[i % SAND_COLS.length]; c1 = 0xffe8a8; vx = -Math.sin(a) * spd; vz = Math.cos(a) * spd; vy = 1.2 + Math.random() * 1.6; grav = -0.5; life = 0.8; s0 = 0.26; // KUM
        }
        atlas.emitAdd(x, y, z, vx, vy, vz, tile, c0, c1, s0, 0.06, 0.95, 0, life, grav, 1.1, (Math.random() - 0.5) * 6, 0, 0, maxY);
      }
      // second signature wave: every recipe gets its own follow-up flourish so bursts never read alike
      if (r % 3 === 0) {
        for (let i = 0; i < N(6); i++) {
          const a = (i / 6) * 6.283 + r;
          atlas.emitAdd(x, y + 0.1, z, Math.cos(a) * 3.2, 0.6 + Math.random() * 1.2, Math.sin(a) * 3.2,
            TILE.SPARK, 0xffffff, acc, 0.4, 0.05, 0.9, 0, 0.2, -4.5, 2.0, 8.0, 0, 0, maxY);
        }
      } else if (r % 3 === 1) {
        atlas.emitAdd(x, y + 0.15, z, 0, 1.4, 0, TILE.RING, 0xffffff, acc, 0.5, 1.9, 0.9, 0, 0.3, 0, 0.4, 0, 0, maxY);
      } else {
        for (let i = 0; i < N(5); i++) {
          atlas.emitAdd(x + (Math.random() - 0.5) * 0.5, y + Math.random() * 0.4, z + (Math.random() - 0.5) * 0.5,
            (Math.random() - 0.5) * 1.4, 2.2 + Math.random() * 1.6, (Math.random() - 0.5) * 1.4,
            TILE.DIAMOND, 0xffffff, colorHex, 0.3, 0.05, 0.85, 0, 0.5, -6.5, 1.0, 5.0, 0, 0, maxY);
        }
      }
      break;
    }
  }
}
