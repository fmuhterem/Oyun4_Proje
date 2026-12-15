// Block piece meshes — Single Merged Geometry per shape (1 draw call per tray/drag piece, ZERO drag allocations!).
import * as THREE from "three";
import {
  blockMat, blockTopMat, BLOCK_GEO, STUD_GEO,
  BRIDGE_X_GEO, BRIDGE_Z_GEO, BRIDGE_DIAG_GEO,
  CONTACT_SHADOW_GEO, CONTACT_SHADOW_MAT, CELL, mergeGeometries
} from "./world.js";
import { BLOCK_COLORS } from "./blocks.js";

// Shared rocket exhaust geometries & materials (ZERO per-rocket allocation!)
const FLAME_OUTER_GEO = new THREE.ConeGeometry(0.22, 0.72, 8);
FLAME_OUTER_GEO.rotateX(Math.PI);
const FLAME_INNER_GEO = new THREE.ConeGeometry(0.12, 0.48, 8);
FLAME_INNER_GEO.rotateX(Math.PI);
const FLAME_OUTER_MAT = new THREE.MeshBasicMaterial({ color: 0xff6b00, transparent: true, opacity: 0.92, toneMapped: false });
const FLAME_INNER_MAT = new THREE.MeshBasicMaterial({ color: 0xfff59d, transparent: true, opacity: 0.98, toneMapped: false });
const NOZZLE_GEO = new THREE.CylinderGeometry(0.14, 0.20, 0.14, 8);
const NOZZLE_MAT = new THREE.MeshStandardMaterial({ color: 0x2a3248, roughness: 0.35, metalness: 0.8 });

// Cache of merged single BufferGeometry per piece shape (cells + studs + bridges -> 1 draw call!)
const MERGED_PIECE_CACHE = new Map();

function shapeKey(cells){
  return cells.map(([x, y]) => `${x},${y}`).sort().join("|");
}

function cloneTranslated(geo, dx, dy, dz){
  const g = geo.clone();
  g.translate(dx, dy, dz);
  return g;
}

export function getMergedPieceGeo(cells){
  const key = shapeKey(cells);
  const cached = MERGED_PIECE_CACHE.get(key);
  if (cached) return cached;

  const xs = cells.map(c => c[0]), ys = cells.map(c => c[1]);
  const x0 = (Math.min(...xs) + Math.max(...xs)) / 2;
  const y0 = (Math.min(...ys) + Math.max(...ys)) / 2;
  const cellSet = new Set(cells.map(([x, y]) => `${x},${y}`));
  const parts = [];

  for (const [x, y] of cells) {
    const px = (x - x0) * CELL;
    const pz = (y - y0) * CELL;
    parts.push(cloneTranslated(BLOCK_GEO, px, 0, pz));
    parts.push(cloneTranslated(STUD_GEO, px, 0, pz));

    const hasR = cellSet.has(`${x + 1},${y}`);
    const hasD = cellSet.has(`${x},${y + 1}`);
    const hasRD = cellSet.has(`${x + 1},${y + 1}`);
    if (hasR) parts.push(cloneTranslated(BRIDGE_X_GEO, px + CELL * 0.5, 0, pz));
    if (hasD) parts.push(cloneTranslated(BRIDGE_Z_GEO, px, 0, pz + CELL * 0.5));
    if (hasR && hasD && hasRD) parts.push(cloneTranslated(BRIDGE_DIAG_GEO, px + CELL * 0.5, 0, pz + CELL * 0.5));
  }

  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  MERGED_PIECE_CACHE.set(key, merged);
  return merged;
}

// Single unit block (used for rockets & shop)
export function makeBlockMesh(colorIdx, skinId, withShadow = false){
  const s = skinId || "classic";
  const grp = new THREE.Group();
  const body = new THREE.Mesh(BLOCK_GEO, blockMat(s, colorIdx));
  const stud = new THREE.Mesh(STUD_GEO, blockTopMat(s, colorIdx));
  body.castShadow = body.receiveShadow = false;
  stud.castShadow = stud.receiveShadow = false;
  grp.add(body, stud);
  if (withShadow) {
    const sh = new THREE.Mesh(CONTACT_SHADOW_GEO, CONTACT_SHADOW_MAT);
    sh.position.y = 0.01;
    grp.add(sh);
  }
  grp.userData.body = body;
  grp.userData.stud = stud;
  return grp;
}

// Tray piece: ONE single merged Mesh (1 draw call, cached geometry, shared MeshStandardMaterial!)
export function makePieceMesh(piece, skinId){
  const s = skinId || "classic";
  const geo = getMergedPieceGeo(piece.cells);
  const mesh = new THREE.Mesh(geo, blockMat(s, piece.color));
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

// Pooled rocket block: merged single-cell block + thruster nozzle + dual-layer flame cone
export function makeRocketBlock(colorIdx, skinId){
  const grp = new THREE.Group();
  const block = makeBlockMesh(colorIdx, skinId, false);
  grp.add(block);

  const nozzle = new THREE.Mesh(NOZZLE_GEO, NOZZLE_MAT);
  nozzle.position.y = -0.05;
  grp.add(nozzle);

  const flameOuter = new THREE.Mesh(FLAME_OUTER_GEO, FLAME_OUTER_MAT);
  flameOuter.position.y = -0.44;
  grp.add(flameOuter);

  const flameInner = new THREE.Mesh(FLAME_INNER_GEO, FLAME_INNER_MAT);
  flameInner.position.y = -0.32;
  grp.add(flameInner);

  grp.userData.block = block;
  grp.userData.flameOuter = flameOuter;
  grp.userData.flameInner = flameInner;
  return grp;
}

export function setRocketBlockSkin(grp, colorIdx, skinId){
  const b = grp.userData.block;
  if (b && b.userData) {
    const s = skinId || "classic";
    if (b.userData.body) b.userData.body.material = blockMat(s, colorIdx);
    if (b.userData.stud) b.userData.stud.material = blockTopMat(s, colorIdx);
  }
}

export const SKIN_LIST = [
  { id:"classic",  name:"Classic Plastic",  price: 0,    desc:"Default glossy Lego blocks" },
  { id:"neon",     name:"Neon Glow",        price: 800,  desc:"Radiant glowing edges" },
  { id:"diamond",  name:"Diamond Crystal",  price: 1500, desc:"Faceted crystal shine" },
  { id:"gold",     name:"Gold Bar",         price: 2000, desc:"Solid gold ingots" },
  { id:"lava",     name:"Lava",             price: 1500, desc:"Molten ember blocks" },
  { id:"sugar",    name:"Sugar Cube",       price: 800,  desc:"Soft pastel cubes" },
];
export { BLOCK_COLORS };
