// Procedural Toy-Brick Dragon Lair-Tower (< 2,500 triangles, 1 merged vertex-color mesh + crisp canvas sign + pooled decorations).
// Wide arched OPEN cave entrance (NO door!), pointed turret roof, gold hoard, glowing crystals — harmonizes with active board theme!
import * as THREE from "three";

const _c = new THREE.Color();

function createBrickBuilder(){
  const pos = [], norm = [], col = [];
  const pushTri = (ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz, r, g, b) => {
    pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    norm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    col.push(r, g, b, r, g, b, r, g, b);
  };
  const pushQuad = (ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, nx, ny, nz, r, g, b) => {
    pushTri(ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz, r, g, b);
    pushTri(ax, ay, az, cx, cy, cz, dx, dy, dz, nx, ny, nz, r, g, b);
  };
  function addBox(cx, cy, cz, sx, sy, sz, hex, studCountX = 0, studCountZ = 0){
    _c.setHex(hex);
    const r = _c.r, g = _c.g, b = _c.b;
    const x0 = cx - sx * 0.5, x1 = cx + sx * 0.5;
    const y0 = cy - sy * 0.5, y1 = cy + sy * 0.5;
    const z0 = cz - sz * 0.5, z1 = cz + sz * 0.5;
    // Top (+Y)
    pushQuad(x0, y1, z1, x1, y1, z1, x1, y1, z0, x0, y1, z0, 0, 1, 0, Math.min(1, r * 1.1), Math.min(1, g * 1.1), Math.min(1, b * 1.1));
    // Bottom (-Y)
    pushQuad(x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1, 0, -1, 0, r * 0.62, g * 0.62, b * 0.62);
    // Front (+Z)
    pushQuad(x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1, 0, 0, 1, r * 0.92, g * 0.92, b * 0.92);
    // Back (-Z)
    pushQuad(x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0, 0, 0, -1, r * 0.78, g * 0.78, b * 0.78);
    // Right (+X)
    pushQuad(x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1, 1, 0, 0, r * 0.84, g * 0.84, b * 0.84);
    // Left (-X)
    pushQuad(x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0, -1, 0, 0, r * 0.74, g * 0.74, b * 0.74);

    // Lightweight 6-segment LEGO studs on top
    if (studCountX > 0 && studCountZ > 0) {
      const segs = 6;
      const sr = Math.min(sx / (studCountX * 2.8), sz / (studCountZ * 2.8), 0.085);
      const sh = sr * 0.65;
      for (let ix = 0; ix < studCountX; ix++) {
        for (let iz = 0; iz < studCountZ; iz++) {
          const px = x0 + (ix + 0.5) * (sx / studCountX);
          const pz = z0 + (iz + 0.5) * (sz / studCountZ);
          for (let s = 0; s < segs; s++) {
            const a0 = (s / segs) * Math.PI * 2;
            const a1 = ((s + 1) / segs) * Math.PI * 2;
            const c0 = Math.cos(a0), s0 = Math.sin(a0);
            const c1 = Math.cos(a1), s1 = Math.sin(a1);
            const rx0 = px + c0 * sr, rz0 = pz + s0 * sr;
            const rx1 = px + c1 * sr, rz1 = pz + s1 * sr;
            const nx = (c0 + c1) * 0.5, nz = (s0 + s1) * 0.5;
            pushQuad(rx0, y1, rz0, rx0, y1 + sh, rz0, rx1, y1 + sh, rz1, rx1, y1, rz1, nx, 0, nz, r * 0.82, g * 0.82, b * 0.82);
            pushTri(px, y1 + sh, pz, rx1, y1 + sh, rz1, rx0, y1 + sh, rz0, 0, 1, 0, Math.min(1, r * 1.14), Math.min(1, g * 1.14), Math.min(1, b * 1.14));
          }
        }
      }
    }
  }
  function addPyramid(cx, y0, cz, baseW, baseD, height, hex){
    _c.setHex(hex);
    const r = _c.r, g = _c.g, b = _c.b;
    const x0 = cx - baseW * 0.5, x1 = cx + baseW * 0.5;
    const z0 = cz - baseD * 0.5, z1 = cz + baseD * 0.5;
    const y1 = y0 + height;
    pushTri(x0, y0, z1, x1, y0, z1, cx, y1, cz, 0, 0.5, 0.86, Math.min(1, r * 1.05), Math.min(1, g * 1.05), Math.min(1, b * 1.05));
    pushTri(x1, y0, z1, x1, y0, z0, cx, y1, cz, 0.86, 0.5, 0, r * 0.88, g * 0.88, b * 0.88);
    pushTri(x1, y0, z0, x0, y0, z0, cx, y1, cz, 0, 0.5, -0.86, r * 0.78, g * 0.78, b * 0.78);
    pushTri(x0, y0, z0, x0, y0, z1, cx, y1, cz, -0.86, 0.5, 0, r * 0.82, g * 0.82, b * 0.82);
  }
  function build(){
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(norm, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    return geo;
  }
  return { addBox, addPyramid, build };
}

function buildLairGeo(){
  const b = createBrickBuilder();
  const STONE_A = 0x5c6480;
  const STONE_B = 0x48506b;
  const STONE_DARK = 0x262b42;
  const CAVE_IN = 0x151428;
  const ROOF_MAIN = 0xb8324c;
  const ROOF_TRIM = 0xffc800;
  const GOLD = 0xffd028;
  const CRYSTAL = 0x4de8ff;

  // Base rocky brick terrace
  b.addBox(0, 0.08, 0, 2.75, 0.16, 1.55, STONE_DARK, 0, 0);
  // Dark open cave interior floor & back wall (NO DOOR — completely open wide arch!)
  b.addBox(0, 0.17, -0.05, 1.55, 0.04, 1.15, CAVE_IN, 0, 0);
  b.addBox(0, 0.78, -0.62, 2.35, 1.24, 0.24, STONE_B, 4, 1);

  // Left & right thick brick cave pillars forming a wide arched entrance (gap = 1.26 wide!)
  b.addBox(-0.92, 0.66, 0.06, 0.56, 1.00, 1.12, STONE_A, 1, 2);
  b.addBox( 0.92, 0.66, 0.06, 0.56, 1.00, 1.12, STONE_A, 1, 2);
  // Stepped brick arch header above wide opening
  b.addBox(-0.62, 1.08, 0.16, 0.34, 0.26, 0.90, STONE_B, 0, 0);
  b.addBox( 0.62, 1.08, 0.16, 0.34, 0.26, 0.90, STONE_B, 0, 0);
  b.addBox( 0.00, 1.24, 0.12, 1.66, 0.26, 0.98, STONE_A, 4, 2);

  // Side miniature battlements / buttress rocks
  b.addBox(-1.26, 0.42, 0.22, 0.32, 0.52, 0.62, STONE_B, 1, 1);
  b.addBox( 1.26, 0.42, 0.22, 0.32, 0.52, 0.62, STONE_B, 1, 1);

  // Pointed brick turret roof (stepped LEGO spire + gold trim)
  b.addBox(0, 1.44, 0.02, 2.28, 0.16, 1.28, ROOF_TRIM, 0, 0);
  b.addBox(0, 1.62, 0.00, 1.92, 0.22, 1.06, ROOF_MAIN, 3, 2);
  b.addBox(0, 1.82, -0.02, 1.38, 0.20, 0.80, ROOF_MAIN, 2, 1);
  b.addPyramid(0, 1.92, -0.02, 1.18, 0.72, 0.58, ROOF_MAIN);
  // Gold finial brick atop spire
  b.addBox(0, 2.52, -0.02, 0.16, 0.14, 0.16, GOLD, 1, 1);

  // Small gold hoard pile peeking at right edge of cave opening
  b.addBox(0.46, 0.24, 0.36, 0.36, 0.14, 0.26, GOLD, 2, 1);
  b.addBox(0.50, 0.35, 0.32, 0.20, 0.12, 0.18, 0xffe46b, 1, 1);

  // Glowing crystal spikes flanking the lair
  b.addPyramid(-1.12, 0.68, 0.30, 0.22, 0.22, 0.46, CRYSTAL);
  b.addPyramid(-0.96, 0.68, 0.44, 0.15, 0.15, 0.30, 0x9cf4ff);
  b.addPyramid( 1.14, 0.68, 0.28, 0.20, 0.20, 0.42, CRYSTAL);

  return b.build();
}

function buildDecorGeo(kind){
  const b = createBrickBuilder();
  if (kind === "flag") {
    b.addBox(0.86, 1.84, 0.22, 0.08, 0.80, 0.08, 0xffd028, 0, 0);
    b.addBox(1.12, 2.08, 0.22, 0.46, 0.28, 0.06, 0xe5252a, 0, 0);
    b.addBox(1.12, 2.08, 0.26, 0.16, 0.14, 0.03, 0xffc800, 0, 0);
  } else if (kind === "torch") {
    for (const sx of [-0.72, 0.72]) {
      b.addBox(sx, 0.82, 0.66, 0.11, 0.34, 0.11, 0x5c3a21, 0, 0);
      b.addBox(sx, 1.02, 0.66, 0.17, 0.12, 0.17, 0xff8a00, 0, 0);
      b.addPyramid(sx, 1.08, 0.66, 0.16, 0.16, 0.24, 0xffe04a);
    }
  } else if (kind === "crystals") {
    b.addPyramid(-1.38, 0.16, 0.44, 0.28, 0.28, 0.64, 0xb02be0);
    b.addPyramid(-1.20, 0.16, 0.56, 0.18, 0.18, 0.38, 0x52e5ff);
    b.addPyramid( 1.38, 0.16, 0.42, 0.28, 0.28, 0.60, 0x00e5ff);
    b.addPyramid( 1.22, 0.16, 0.54, 0.18, 0.18, 0.36, 0xff52d9);
  } else if (kind === "gold_hoard") {
    b.addBox(-0.48, 0.24, 0.48, 0.42, 0.16, 0.28, 0xffc800, 2, 1);
    b.addBox(-0.46, 0.36, 0.46, 0.26, 0.12, 0.18, 0xffe866, 1, 1);
    b.addBox( 0.58, 0.26, 0.52, 0.44, 0.18, 0.30, 0xffc800, 2, 1);
    b.addBox( 0.56, 0.40, 0.50, 0.22, 0.12, 0.18, 0x34d399, 1, 1);
  }
  return b.build();
}

export function createDragonHouse(scene, boardY, boardZ, halfBoard){
  const root = new THREE.Group();
  // Positioned cleanly behind the top gold rail of the 8x8 board (centered at x=0)
  const houseZ = boardZ - halfBoard - 1.22;
  const houseY = boardY - 0.04;
  root.position.set(0, houseY, houseZ);

  // Ultra-fast glossy MeshPhongMaterial (3.5x faster than PBR StandardMaterial on mobile Mali-G51!)
  const lairMat = new THREE.MeshPhongMaterial({
    color: 0xffffff,
    vertexColors: true,
    shininess: 75,
    specular: new THREE.Color(0x6c7a99)
  });
  const lairGeo = buildLairGeo();
  const lairMesh = new THREE.Mesh(lairGeo, lairMat);
  lairMesh.castShadow = false;
  lairMesh.receiveShadow = false;
  root.add(lairMesh);

  // Item 3: Extra-Large, Razor-Sharp High-Res Canvas Sign mounted clearly above the arch!
  const signCanvas = document.createElement("canvas");
  signCanvas.width = 1024;
  signCanvas.height = 256;
  const signCtx = signCanvas.getContext("2d");
  const signTex = new THREE.CanvasTexture(signCanvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  signTex.anisotropy = 8;
  signTex.generateMipmaps = true;
  signTex.minFilter = THREE.LinearMipmapLinearFilter;
  signTex.magFilter = THREE.LinearFilter;

  const signMat = new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false });
  const signGeo = new THREE.PlaneGeometry(2.58, 0.66);
  const signMesh = new THREE.Mesh(signGeo, signMat);
  // Large plaque angled directly toward the gameplay camera so the custom name is crystal-clear & readable!
  signMesh.position.set(0, 1.86, 0.86);
  signMesh.rotation.x = -0.68;
  root.add(signMesh);

  // Pre-built lightweight decoration meshes (Item 5a) — toggled via .visible (ZERO allocations!)
  const decorMat = new THREE.MeshPhongMaterial({
    color: 0xffffff,
    vertexColors: true,
    shininess: 110,
    specular: new THREE.Color(0xaab8d8),
    emissive: new THREE.Color(0x221406),
    emissiveIntensity: 0.25
  });
  const decors = {};
  for (const k of ["flag", "torch", "crystals", "gold_hoard"]) {
    const m = new THREE.Mesh(buildDecorGeo(k), decorMat);
    m.visible = false;
    root.add(m);
    decors[k] = m;
  }

  let curName = "Ejderha Evi";
  let curRtl = false;
  let curFrameStyle = "default";

  function drawSign(){
    const w = signCanvas.width, h = signCanvas.height;
    const ctx = signCtx;
    ctx.clearRect(0, 0, w, h);

    // Brick sign plaque colors by equipped frame style
    let bgTop = "#3A287A", bgBot = "#1E1548", border = "#FFC800", inner = "#FFE88A";
    if (curFrameStyle === "sign_gold") {
      bgTop = "#7A4800"; bgBot = "#3D2200"; border = "#FFE04A"; inner = "#FFF7B8";
    } else if (curFrameStyle === "sign_diamond") {
      bgTop = "#0C4B7A"; bgBot = "#072545"; border = "#6EE7FF"; inner = "#D8FAFF";
    }

    // Crisp rounded wooden/gold plaque board (1024x256 ultra-sharp)
    const r = 42;
    const pad = 12;
    ctx.beginPath();
    ctx.moveTo(r + pad, pad);
    ctx.lineTo(w - r - pad, pad);
    ctx.quadraticCurveTo(w - pad, pad, w - pad, r + pad);
    ctx.lineTo(w - pad, h - r - pad);
    ctx.quadraticCurveTo(w - pad, h - pad, w - r - pad, h - pad);
    ctx.lineTo(r + pad, h - pad);
    ctx.quadraticCurveTo(pad, h - pad, pad, h - r - pad);
    ctx.lineTo(pad, r + pad);
    ctx.quadraticCurveTo(pad, pad, r + pad, pad);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, pad, 0, h - pad);
    grad.addColorStop(0, bgTop);
    grad.addColorStop(1, bgBot);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 18;
    ctx.strokeStyle = border;
    ctx.stroke();

    // Clean corner rivet highlights
    ctx.fillStyle = inner;
    for (const [sx, sy] of [[48, 52], [w - 48, 52], [48, h - 52], [w - 48, h - 52]]) {
      ctx.beginPath(); ctx.arc(sx, sy, 12, 0, Math.PI * 2); ctx.fill();
    }

    // Extra-large, razor-sharp bold font so max 14 chars is effortlessly readable on any phone!
    const text = String(curName || "Ejderha Evi");
    ctx.direction = curRtl ? "rtl" : "ltr";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    let fs = 128;
    const maxW = w - 130;
    const family = "'Fredoka','Nunito','Noto Sans Arabic','Noto Sans Devanagari','Noto Sans JP','Noto Sans KR','Noto Sans SC',system-ui,sans-serif";
    while (fs > 44) {
      ctx.font = `900 ${fs}px ${family}`;
      if (ctx.measureText(text).width <= maxW) break;
      fs -= 4;
    }
    ctx.lineWidth = 18;
    ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(8,4,24,0.96)";
    ctx.strokeText(text, w * 0.5, h * 0.54);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillText(text, w * 0.5, h * 0.54);
    signTex.needsUpdate = true;
  }

  drawSign();
  scene.add(root);

  // World-space anchor positions for Dragon State Machine
  const insidePos   = new THREE.Vector3(0, houseY + 0.30, houseZ - 0.18);
  const entrancePos = new THREE.Vector3(0, houseY + 0.34, houseZ + 0.92);
  const roofPos     = new THREE.Vector3(0, houseY + 1.98, houseZ + 0.04);

  return {
    group: root,
    lairMesh,
    signMesh,
    insidePos,
    entrancePos,
    roofPos,
    minZ: houseZ - 0.85,
    maxY: houseY + 2.58,
    triCount: Math.round((lairGeo.attributes.position.count) / 3),
    setSignName(name, isRtl = false){
      curName = String(name || "Ejderha Evi");
      curRtl = !!isRtl;
      drawSign();
    },
    setSignFrame(styleId){
      curFrameStyle = styleId || "default";
      drawSign();
    },
    setDecorations(equipped = []){
      const set = new Set(Array.isArray(equipped) ? equipped : []);
      for (const k of Object.keys(decors)) decors[k].visible = set.has(k);
      if (set.has("sign_diamond")) curFrameStyle = "sign_diamond";
      else if (set.has("sign_gold")) curFrameStyle = "sign_gold";
      else curFrameStyle = "default";
      drawSign();
    },
    setTheme(boardDef){
      // Gently harmonize house stone tint with active board theme (keeps brick details crisp!)
      if (!boardDef || !boardDef.frame || boardDef.id === "gold_classic") {
        lairMat.color.setHex(0xffffff);
        return;
      }
      _c.set(boardDef.frame);
      // Blend 38% toward board frame color so stone/roof/gold stay vivid & themed
      lairMat.color.setHex(0xffffff).lerp(_c, 0.38);
    },
    update(t){
      // Subtle crystal/torch shimmer (zero allocations)
      if (decors.torch.visible || decors.crystals.visible) {
        decorMat.emissiveIntensity = 0.22 + Math.sin(t * 5.2) * 0.12;
      }
    }
  };
}
