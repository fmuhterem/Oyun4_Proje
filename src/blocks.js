// Block Blast core logic — pure JS, no three.js dependency.
// 8x8 grid; tray holds 3 multi-cell pieces; full rows/cols rocket away.

export const SIZE = 8;

// Color Block Jam palette (exact)
export const BLOCK_COLORS = [0xe6192e, 0x0066ff, 0x00b84d, 0xffb800, 0x9d17eb, 0xff6600];
export const BLOCK_NAMES = ["ruby", "cobalt", "emerald", "gold", "royal", "orange"];

// Shapes as cell offsets [dx,dy] (dy=0 is top row of the piece)
const S = (cells) => cells;
export const SHAPES = {
  dot:   S([[0,0]]),
  duoH:  S([[0,0],[1,0]]), duoV: S([[0,0],[0,1]]),
  triH:  S([[0,0],[1,0],[2,0]]), triV: S([[0,0],[0,1],[0,2]]),
  sq2:   S([[0,0],[1,0],[0,1],[1,1]]),
  sq3:   S([[0,0],[1,0],[2,0],[0,1],[1,1],[2,1],[0,2],[1,2],[2,2]]),
  l3:    S([[0,0],[0,1],[0,2],[1,2]]), l3r:  S([[1,0],[1,1],[1,2],[0,2]]),
  l3u:   S([[0,0],[1,0],[2,0],[2,1]]), l3ur: S([[0,0],[1,0],[2,0],[0,1]]),
  t4:    S([[0,0],[1,0],[2,0],[1,1]]), t4u: S([[1,0],[0,1],[1,1],[2,1]]),
  t4l:   S([[0,0],[0,1],[1,1],[0,2]]), t4r: S([[1,0],[1,1],[0,1],[1,2]]),
  i4h:   S([[0,0],[1,0],[2,0],[3,0]]), i4v: S([[0,0],[0,1],[0,2],[0,3]]),
  z4:    S([[0,0],[1,0],[1,1],[2,1]]), z4r: S([[1,0],[2,0],[0,1],[1,1]]),
  p5:    S([[0,0],[1,0],[0,1],[1,1],[0,2]]),
  plus:  S([[1,0],[0,1],[1,1],[2,1],[1,2]]),
};
export const SHAPE_KEYS = Object.keys(SHAPES);

// Weighted bag — small pieces more common early, big pieces spice it up
const BAG = [
  "dot","dot","dot","duoH","duoH","duoV","duoV","triH","triV","sq2","sq2",
  "sq3","l3","l3r","l3u","l3ur","t4","t4u","t4l","t4r","i4h","i4v","z4","z4r","p5","plus"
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
