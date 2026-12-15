// Block piece meshes — voxel cubes in Color Block Jam palette, 6 buyable skins.
import * as THREE from "three";
import { blockMat } from "./world.js";
import { BLOCK_COLORS } from "./blocks.js";
import { CELL } from "./world.js";

const GEO = new THREE.BoxGeometry(1, 1, 1);
GEO.translate(0, 0.5, 0); // pivot at bottom

export function makeBlockMesh(colorIdx, skinId){
  const s = skinId || "classic";
  const m = blockMat(s, colorIdx);
  const mesh = new THREE.Mesh(GEO, m);
  mesh.castShadow = false;
  return mesh;
}

// piece = {cells:[[x,y]..], color} from blocks.js — returns Group with cubes at cell centers
export function makePieceMesh(piece, skinId){
  const grp = new THREE.Group();
  const s = 0.92; // slight gap between voxels
  const xs = piece.cells.map(c=>c[0]), ys = piece.cells.map(c=>c[1]);
  const x0 = (Math.min(...xs)+Math.max(...xs))/2, y0 = (Math.min(...ys)+Math.max(...ys))/2;
  for(const [x,y] of piece.cells){
    const m = makeBlockMesh(piece.color, skinId);
    m.scale.setScalar(s);
    m.position.set((x - x0) * CELL * s, 0, (y - y0) * CELL * s);
    grp.add(m);
  }
  return grp;
}

// ghost preview cells (translucent)
export function makeGhostMesh(){
  const m = new THREE.MeshBasicMaterial({ color: 0x7dffb0, transparent: true, opacity: 0.28, depthWrite: false });
  return new THREE.Mesh(GEO, m);
}

// rocket block flying up — returns animated group; caller adds to scene & removes
export function makeRocketBlock(colorIdx, skinId){
  const grp = new THREE.Group();
  const b = makeBlockMesh(colorIdx, skinId);
  b.scale.setScalar(0.96);
  grp.add(b);
  // smoke puffs + flame cone
  const smokeM = new THREE.MeshBasicMaterial({ color: 0xd8d4e8, transparent: true, opacity: 0.85 });
  for(let i=0;i<3;i++){
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.12 - i*0.02, 8, 6), smokeM.clone());
    p.position.set((Math.random()-0.5)*0.2, -0.15 - i*0.16, (Math.random()-0.5)*0.2);
    grp.add(p);
  }
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 8),
    new THREE.MeshBasicMaterial({ color: 0xffaa22, transparent: true, opacity: 0.95 }));
  flame.rotation.x = Math.PI; flame.position.y = -0.42;
  grp.add(flame);
  grp.userData.flame = flame;
  return grp;
}

export const SKIN_LIST = [
  { id:"classic",  name:"Classic Plastic",  price: 0,    desc:"Default glossy toy blocks" },
  { id:"neon",     name:"Neon Glow",        price: 800,  desc:"Radiant glowing edges" },
  { id:"diamond",  name:"Diamond Crystal",  price: 1500, desc:"Faceted crystal shine" },
  { id:"gold",     name:"Gold Bar",         price: 2000, desc:"Solid gold ingots" },
  { id:"lava",     name:"Lava",             price: 1500, desc:"Molten ember blocks" },
  { id:"sugar",    name:"Sugar Cube",       price: 800,  desc:"Soft pastel cubes" },
];
export { BLOCK_COLORS };
