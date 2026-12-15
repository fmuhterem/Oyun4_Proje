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

// Exactly 12 clean, balanced classic Block Blast / Tetris shapes (no weird/asymmetric shapes)
const S = (cells) => cells;
export const SHAPES = {
  dot:    S([[0,0]]),                                                     // 1x1
  duoH:   S([[0,0],[1,0]]),                                               // 1x2
  duoV:   S([[0,0],[0,1]]),                                               // 2x1
  triH:   S([[0,0],[1,0],[2,0]]),                                         // 1x3
  triV:   S([[0,0],[0,1],[0,2]]),                                         // 3x1
  i4h:    S([[0,0],[1,0],[2,0],[3,0]]),                                   // 1x4
  i4v:    S([[0,0],[0,1],[0,2],[0,3]]),                                   // 4x1
  sq2:    S([[0,0],[1,0],[0,1],[1,1]]),                                   // 2x2
  sq3:    S([[0,0],[1,0],[2,0],[0,1],[1,1],[2,1],[0,2],[1,2],[2,2]]),     // 3x3
  lSmall: S([[0,0],[0,1],[1,1]]),                                         // Small L (3 cells)
  lBig:   S([[0,0],[0,1],[0,2],[1,2]]),                                   // Big L (4 cells)
  tShape: S([[0,0],[1,0],[2,0],[1,1]])                                    // T (4 cells)
};
export const SHAPE_KEYS = Object.keys(SHAPES);

// Balanced weighted bag using ONLY the 12 classic shapes
const BAG = [
  "dot","dot",
  "duoH","duoH","duoV","duoV",
  "triH","triH","triV","triV",
  "i4h","i4v",
  "sq2","sq2","sq2",
  "sq3",
  "lSmall","lSmall",
  "lBig","lBig",
  "tShape","tShape"
];

function rnd(n){ return Math.floor(Math.random()*n); }
export function pickShape(){ return SHAPES[BAG[rnd(BAG.length)]]; }
export function pickColor(){ return rnd(BLOCK_COLORS.length); }

export function makePiece(){ return { cells: pickShape(), color: pickColor(), rot: 0 }; }
export function makeTray(){ return [makePiece(), makePiece(), makePiece()]; }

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
