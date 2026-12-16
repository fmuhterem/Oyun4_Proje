// Block Blast core logic — pure JS, no three.js dependency.
// 8x8 grid; tray holds 3 multi-cell pieces; full rows/cols rocket away.

export const SIZE = 8;

// Vibrant, deeply saturated Color Block Jam toy-plastic palette (zero pastel/washed tones)
export const BLOCK_COLORS = [
  0xE5252A, // Parlak Kırmızı
  0x1E6FFF, // Parlak Mavi
  0x17B26A, // Canlı Yeşil
  0xFFC800, // Parlak Sarı
  0xFF8A00, // Canlı Turuncu
  0xB02BE0, // Canlı Mor
  0x00B8D9  // Canlı Turkuaz
];
export const BLOCK_NAMES = ["red", "blue", "green", "yellow", "orange", "purple", "cyan"];

// Full Block Blast shape catalog: base shapes expanded with ALL unique 90/180/270° rotations
// AND mirror reflections (L, J, S, Z, T, corners, 1x2..1x5, 2x2, 2x3, 3x3), deduplicated!
function normCells(cells){
  let mx = Infinity, my = Infinity;
  for (const [x, y] of cells) { if (x < mx) mx = x; if (y < my) my = y; }
  return cells.map(([x, y]) => [x - mx, y - my]).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
}
function canonKey(cells){ return normCells(cells).map(([x, y]) => `${x},${y}`).join("|"); }
function rot90(cells){ return normCells(cells.map(([x, y]) => [-y, x])); }
function mirrorX(cells){ return normCells(cells.map(([x, y]) => [-x, y])); }

const BASE_TEMPLATES = [
  { id: "dot",     weight: 0.75, mirror: false, cells: [[0,0]] },                                           // 1x1 (1)
  { id: "bar2",    weight: 1.50, mirror: false, cells: [[0,0],[1,0]] },                                     // 1x2, 2x1 (2)
  { id: "bar3",    weight: 1.45, mirror: false, cells: [[0,0],[1,0],[2,0]] },                               // 1x3, 3x1 (2)
  { id: "bar4",    weight: 1.10, mirror: false, cells: [[0,0],[1,0],[2,0],[3,0]] },                         // 1x4, 4x1 (2)
  { id: "bar5",    weight: 0.55, mirror: false, cells: [[0,0],[1,0],[2,0],[3,0],[4,0]] },                   // 1x5, 5x1 (2)
  { id: "sq2",     weight: 1.45, mirror: false, cells: [[0,0],[1,0],[0,1],[1,1]] },                         // 2x2 (1)
  { id: "rect23",  weight: 0.70, mirror: false, cells: [[0,0],[1,0],[2,0],[0,1],[1,1],[2,1]] },             // 2x3, 3x2 (2)
  { id: "sq3",     weight: 0.50, mirror: false, cells: [[0,0],[1,0],[2,0],[0,1],[1,1],[2,1],[0,2],[1,2],[2,2]] }, // 3x3 (1)
  { id: "corner3", weight: 1.25, mirror: false, cells: [[0,0],[0,1],[1,1]] },                               // Small L corners (4)
  { id: "l4",      weight: 1.05, mirror: true,  cells: [[0,0],[0,1],[0,2],[1,2]] },                         // Big L & J (8)
  { id: "corner5", weight: 0.60, mirror: false, cells: [[0,0],[0,1],[0,2],[1,2],[2,2]] },                   // 3x3 Corner L (4)
  { id: "t4",      weight: 1.05, mirror: false, cells: [[0,0],[1,0],[2,0],[1,1]] },                         // T all 4 dirs (4)
  { id: "sz4",     weight: 0.90, mirror: true,  cells: [[0,0],[1,0],[1,1],[2,1]] }                          // S & Z all 4 dirs (4)
];

export const SHAPES = {};
export const SHAPE_WEIGHTS = {};
{
  const seen = new Set();
  for (const tpl of BASE_TEMPLATES) {
    const seeds = tpl.mirror ? [normCells(tpl.cells), mirrorX(tpl.cells)] : [normCells(tpl.cells)];
    let idx = 0;
    for (const seed of seeds) {
      let cur = seed;
      for (let r = 0; r < 4; r++) {
        const ck = canonKey(cur);
        if (!seen.has(ck)) {
          seen.add(ck);
          const key = `${tpl.id}_${idx++}`;
          SHAPES[key] = cur;
          SHAPE_WEIGHTS[key] = tpl.weight;
        }
        cur = rot90(cur);
      }
    }
  }
}
export const SHAPE_KEYS = Object.keys(SHAPES); // 37 unique deduplicated variants!
const recentSets = []; // keeps shape keys from the last 2 trays to boost variety

function rnd(n){ return Math.floor(Math.random()*n); }
function pickWeighted(entries, weightFn){
  let total = 0;
  for (const e of entries) total += Math.max(0.01, weightFn(e));
  let roll = Math.random() * total;
  for (const e of entries) {
    roll -= Math.max(0.01, weightFn(e));
    if (roll <= 0) return e;
  }
  return entries[entries.length - 1];
}
export function pickShape(){
  const k = pickWeighted(SHAPE_KEYS, key => SHAPE_WEIGHTS[key] || 1);
  return SHAPES[k];
}
export function pickColor(){ return rnd(BLOCK_COLORS.length); }

export function makePiece(){ return { cells: pickShape(), color: pickColor(), rot: 0 }; }
export function makeTray(){ return [makePiece(), makePiece(), makePiece()]; }

// Block Blast Smart Piece Psychology:
// - Early/mid game: favors "hero" pieces that complete a row/col or fit cleanly (satisfying flow!)
// - Late game (score >= 2500 & board >= 65% full): gradually tightens hero rate to create dramatic squeeze moments!
function simulateLineClears(grid, cells, ox, oy){
  let cleared = 0;
  for (let r = 0; r < SIZE; r++) {
    let full = true;
    for (let c = 0; c < SIZE; c++) {
      if (grid[r][c] === -1 && !cells.some(([x, y]) => ox + x === c && oy + y === r)) { full = false; break; }
    }
    if (full) cleared++;
  }
  for (let c = 0; c < SIZE; c++) {
    let full = true;
    for (let r = 0; r < SIZE; r++) {
      if (grid[r][c] === -1 && !cells.some(([x, y]) => ox + x === c && oy + y === r)) { full = false; break; }
    }
    if (full) cleared++;
  }
  return cleared;
}

// True Block Blast Fair Sequential 3-Piece Solvable Tray Generator!
// Simulates placing Piece 1 -> clearing lines -> Piece 2 -> clearing lines -> Piece 3
// so the tray is almost ALWAYS solvable in at least one valid sequence (zero unfair losses!).
function simulatePlaceAndClear(simGrid, cells, ox, oy){
  for (const [x, y] of cells) simGrid[oy + y][ox + x] = 1;
  const fullRows = [], fullCols = [];
  for (let r = 0; r < SIZE; r++) {
    let f = true; for (let c = 0; c < SIZE; c++) if (simGrid[r][c] === -1) { f = false; break; }
    if (f) fullRows.push(r);
  }
  for (let c = 0; c < SIZE; c++) {
    let f = true; for (let r = 0; r < SIZE; r++) if (simGrid[r][c] === -1) { f = false; break; }
    if (f) fullCols.push(c);
  }
  for (const r of fullRows) for (let c = 0; c < SIZE; c++) simGrid[r][c] = -1;
  for (const c of fullCols) for (let r = 0; r < SIZE; r++) simGrid[r][c] = -1;
  return fullRows.length + fullCols.length;
}

function evalFittingShapes(simGrid){
  const clearing = [];
  const fitting = [];
  for (const k of SHAPE_KEYS) {
    const cells = SHAPES[k];
    const { w, h } = dims(cells);
    let bestClr = 0, bestPos = null;
    for (let oy = 0; oy <= SIZE - h; oy++) {
      for (let ox = 0; ox <= SIZE - w; ox++) {
        if (!canPlace(simGrid, cells, ox, oy)) continue;
        const cl = simulateLineClears(simGrid, cells, ox, oy);
        if (!bestPos || cl > bestClr || (cl === bestClr && Math.random() < 0.22)) {
          bestClr = cl;
          bestPos = { ox, oy };
        }
      }
    }
    if (bestPos) {
      const entry = { key: k, cells, bestClr, ox: bestPos.ox, oy: bestPos.oy };
      fitting.push(entry);
      if (bestClr > 0) clearing.push(entry);
    }
  }
  return { clearing, fitting };
}

export function makeSmartTray(grid, score = 0, guaranteedFit = false, generousEarly = false, linesTotal = 0){
  let filled = 0;
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (grid[r][c] !== -1) filled++;
  const fillRatio = filled / (SIZE * SIZE);

  // Item 6f Ethical Fair Linear Difficulty Curve:
  // - First ~3 games or first ~5 minutes: generous (smaller/fitting pieces favored)
  // - Afterward: smooth linear difficulty ramp (0..1) by score & total cleared lines
  // - NEVER artificially generates unplaceable pieces to force purchases; fairness invariant (at least 1 fits) ALWAYS holds!
  const diff = generousEarly ? 0 : Math.min(1, Math.max(0, (score / 6000) * 0.6 + (linesTotal / 40) * 0.4));
  const recentSet = new Set(recentSets.flat());

  const entryWeight = (e) => {
    let w = SHAPE_WEIGHTS[e.key] || 1.0;
    if (recentSet.has(e.key)) w *= 0.22;
    if (generousEarly) {
      if (e.cells.length <= 3) w *= 1.65;
      else if (e.cells.length >= 6) w *= 0.45;
    } else {
      // Smooth linear shift toward larger shapes as difficulty increases (still always fair!)
      if (e.cells.length >= 5) w *= (0.75 + diff * 0.85);
      if (e.cells.length <= 2) w *= (1.25 - diff * 0.45);
    }
    // Always protect crowded boards fairly by boosting small/fitting pieces
    if (fillRatio >= 0.58) {
      if (e.cells.length <= 2) w *= 2.4;
      else if (e.cells.length === 3) w *= 1.6;
      else if (e.cells.length >= 6) w *= 0.35;
    } else if (fillRatio < 0.28 && e.cells.length === 1) {
      w *= 0.45;
    }
    return w;
  };

  const sim = grid.map(r => r.slice());
  const out = [];
  const usedKeys = new Set();

  for (let slot = 0; slot < 3; slot++) {
    const { clearing, fitting } = evalFittingShapes(sim);
    let chosen = null;

    const clearChance = guaranteedFit ? 1.0
      : (generousEarly ? 0.82 : Math.max(0.32, 0.72 - diff * 0.35));
    const wantClear = clearing.length > 0 && (
      slot === 0 ? Math.random() < clearChance : (slot === 1 && Math.random() < clearChance * 0.55)
    );

    if (wantClear) {
      const pool = clearing.filter(e => !usedKeys.has(e.key));
      const src = pool.length ? pool : clearing;
      chosen = pickWeighted(src, e => entryWeight(e) * (1 + e.bestClr * 1.4));
    } else if (fitting.length > 0) {
      const varied = fitting.filter(e => !usedKeys.has(e.key));
      const src = varied.length ? varied : fitting;
      chosen = pickWeighted(src, entryWeight);
    }

    if (chosen) {
      usedKeys.add(chosen.key);
      out.push({ cells: chosen.cells, color: pickColor(), rot: 0, key: chosen.key });
      simulatePlaceAndClear(sim, chosen.cells, chosen.ox, chosen.oy);
    } else {
      // Fairness fallback: check if ANY shape fits on the actual grid; else give 1x1
      const realFit = evalFittingShapes(grid).fitting;
      const fb = realFit.length ? realFit[rnd(realFit.length)] : { key: "dot_0", cells: SHAPES.dot_0 };
      usedKeys.add(fb.key);
      out.push({ cells: fb.cells, color: pickColor(), rot: 0, key: fb.key });
    }
  }

  // Record this set for the 2-set variety memory
  recentSets.push([...usedKeys]);
  if (recentSets.length > 2) recentSets.shift();

  for (let i = out.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    const tmp = out[i]; out[i] = out[j]; out[j] = tmp;
  }
  return out;
}

// Helper for Item 4: checks if piece fits in ANY 90/180/270° rotation on current grid
export function canFitIfRotated(grid, cells){
  let cur = cells;
  for (let r = 0; r < 3; r++) {
    cur = rotateCells(cur);
    if (anyFit(grid, cur)) return true;
  }
  return false;
}

export function isGridEmpty(grid){
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (grid[r][c] !== -1) return false;
  return true;
}

export function gridDangerLevel(grid, tray){
  let filled = 0;
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (grid[r][c] !== -1) filled++;
  const fillRatio = filled / (SIZE * SIZE);
  let legalSpots = 0;
  for (const p of tray) {
    if (!p) continue;
    const { w, h } = dims(p.cells);
    for (let oy = 0; oy <= SIZE - h; oy++) {
      for (let ox = 0; ox <= SIZE - w; ox++) {
        if (canPlace(grid, p.cells, ox, oy)) { legalSpots++; if (legalSpots >= 8) break; }
      }
      if (legalSpots >= 8) break;
    }
  }
  return { fillRatio, legalSpots, inDanger: fillRatio >= 0.70 || (filled >= 36 && legalSpots <= 3) };
}

// Find optimal move for Publisher Playable Ad / Hint mode (?playable=1)
export function findBestHintMove(grid, tray){
  let best = null, bestScore = -1;
  for (let i = 0; i < 3; i++) {
    const p = tray[i];
    if (!p) continue;
    const { w, h } = dims(p.cells);
    for (let oy = 0; oy <= SIZE - h; oy++) {
      for (let ox = 0; ox <= SIZE - w; ox++) {
        if (!canPlace(grid, p.cells, ox, oy)) continue;
        const sc = simulateLineClears(grid, p.cells, ox, oy) * 100 + p.cells.length * 4;
        if (sc > bestScore) { bestScore = sc; best = { i, ox, oy }; }
      }
    }
  }
  return best;
}

// rotate shape cells 90° CW, normalized to min 0
export function rotateCells(cells){
  let maxX = 0, maxY = 0;
  for(const [x,y] of cells){ maxX=Math.max(maxX,x); maxY=Math.max(maxY,y); }
  const out = cells.map(([x,y]) => [maxY - y, x]);
  // normalize
  let nx = Infinity, ny = Infinity;
  for(const [x,y] of out){ nx=Math.min(nx,x); ny=Math.min(ny,y); }
  return out.map(([x,y]) => [x-nx, y-ny]);
}
export function rotated(piece){ return { cells: rotateCells(piece.cells), color: piece.color, rot: (piece.rot+1)%4 }; }

export function dims(cells){
  let w=0,h=0;
  for(const [x,y] of cells){ w=Math.max(w,x+1); h=Math.max(h,y+1); }
  return {w,h};
}

export function emptyGrid(){ return Array.from({length:SIZE},()=>Array(SIZE).fill(-1)); }

export function canPlace(grid, cells, ox, oy){
  for(const [x,y] of cells){
    const cx=ox+x, cy=oy+y;
    if(cx<0||cy<0||cx>=SIZE||cy>=SIZE) return false;
    if(grid[cy][cx]!==-1) return false;
  }
  return true;
}

export function place(grid, piece, ox, oy){
  const placed=[];
  for(const [x,y] of piece.cells){
    const cx=ox+x, cy=oy+y;
    grid[cy][cx]=piece.color;
    placed.push({x:cx,y:cy});
  }
  return placed;
}

// any legal placement left for a piece?
export function anyFit(grid, cells){
  const {w,h}=dims(cells);
  for(let oy=0;oy<=SIZE-h;oy++) for(let ox=0;ox<=SIZE-w;ox++)
    if(canPlace(grid,cells,ox,oy)) return true;
  return false;
}

export function hasAnyMove(grid, tray){
  return tray.some(p => p && anyFit(grid, p.cells));
}

// full rows + cols -> list of cell coords that rocket away
export function findClears(grid){
  const cells = new Set();
  const rows=[], cols=[];
  for(let y=0;y<SIZE;y++){ let f=true; for(let x=0;x<SIZE;x++) if(grid[y][x]===-1){f=false;break;} if(f) rows.push(y); }
  for(let x=0;x<SIZE;x++){ let f=true; for(let y=0;y<SIZE;y++) if(grid[y][x]===-1){f=false;break;} if(f) cols.push(x); }
  for(const y of rows) for(let x=0;x<SIZE;x++) cells.add(y*SIZE+x);
  for(const x of cols) for(let y=0;y<SIZE;y++) cells.add(y*SIZE+x);
  return { cells: [...cells].map(i=>({x:i%SIZE,y:(i/SIZE)|0})), rows: rows.length, cols: cols.length };
}

export function applyClear(grid, cells){
  for(const {x,y} of cells) grid[y][x]=-1;
}

// score: Block Blast-ish — placed cells + clear bonus
export function scoreFor(placedCount, clearCount){
  return placedCount*10 + clearCount*clearCount*40 + Math.max(0,clearCount-8)*20;
}

// hammer: crush 3x3 around cell (clamped)
export function crush3x3(grid, cx, cy){
  const out=[];
  for(let y=cy-1;y<=cy+1;y++) for(let x=cx-1;x<=cx+1;x++){
    if(x>=0&&y>=0&&x<SIZE&&y<SIZE&&grid[y][x]!==-1){ out.push({x,y}); }
  }
  return out;
}

export function clearRandom(grid, n){
  const filled=[];
  for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++) if(grid[y][x]!==-1) filled.push({x,y});
  for(let i=filled.length-1;i>0;i--){ const j=rnd(i+1); [filled[i],filled[j]]=[filled[j],filled[i]]; }
  return filled.slice(0,Math.min(n,filled.length));
}
