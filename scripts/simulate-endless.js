import DIFFICULTY from "../src/difficulty.json" with { type: "json" };
import {
  SIZE, SHAPES, emptyGrid, makeSmartTray, anyFit, hasAnyMove, canPlace, place,
  findClears, applyClear, scoreFor
} from "../src/blocks.js";

const gameCount = Number(process.env.GAMES) || DIFFICULTY.simulation.games;
const seed = Number(process.env.SEED) || 1;
const { secondsPerMove, secondsJitter } = DIFFICULTY.simulation;
let randomState = seed >>> 0;
const random = () => {
  randomState = (1664525 * randomState + 1013904223) >>> 0;
  return randomState / 0x100000000;
};
Math.random = random;

function filledCount(grid){
  return grid.reduce((total, row) => total + row.filter(cell => cell !== -1).length, 0);
}

function placementOptions(grid, cells){
  const options = [];
  let width = 0, height = 0;
  for(const [x, y] of cells){ width = Math.max(width, x + 1); height = Math.max(height, y + 1); }
  for(let y = 0; y <= SIZE - height; y++){
    for(let x = 0; x <= SIZE - width; x++){
      if(canPlace(grid, cells, x, y)) options.push([x, y]);
    }
  }
  return options;
}

function countRemainingMoves(grid, tray, skippedIndex){
  let count = 0;
  for(let i = 0; i < tray.length && count < 20; i++){
    if(i === skippedIndex || !tray[i]) continue;
    count += placementOptions(grid, tray[i].cells).length;
  }
  return Math.min(count, 20);
}

function chooseMove(grid, tray){
  const options = [];
  for(let i = 0; i < tray.length; i++){
    const piece = tray[i];
    if(!piece) continue;
    for(const [x, y] of placementOptions(grid, piece.cells)){
      const next = grid.map(row => row.slice());
      place(next, piece, x, y);
      const clears = findClears(next);
      applyClear(next, clears.cells);
      let remainingFitCount = 0;
      for(let j = 0; j < tray.length; j++){
        if(j !== i && tray[j] && anyFit(next, tray[j].cells)) remainingFitCount++;
      }
      const remainingMoves = countRemainingMoves(next, tray, i);
      options.push({
        i, x, y, piece,
        quality: DIFFICULTY.simulation.botClearBias * (clears.rows + clears.cols)
          + DIFFICULTY.simulation.botMobilityBias * remainingFitCount
          + remainingMoves * 0.05
      });
    }
  }
  if(!options.length) return null;
  options.sort((a, b) => b.quality - a.quality);
  const topCount = Math.max(1, Math.ceil(options.length * DIFFICULTY.simulation.botTopFraction));
  return options[Math.floor(random() * topCount)];
}

function generousRun(gameIndex, sessionElapsedMs){
  return gameIndex < DIFFICULTY.warmup.maxGames || sessionElapsedMs < DIFFICULTY.warmup.sessionMs;
}

function playGame(gameIndex, sessionElapsedMs){
  let grid = emptyGrid();
  let score = 0, linesTotal = 0, combo = 0, elapsed = 0, moves = 0;
  const fillSamples = [];
  let tray = makeSmartTray(grid, score, true, generousRun(gameIndex, sessionElapsedMs), linesTotal);

  while(hasAnyMove(grid, tray)){
    const move = chooseMove(grid, tray);
    if(!move) break;
    place(grid, move.piece, move.x, move.y);
    const clears = findClears(grid);
    const clearedCells = clears.cells.length;
    const clearedLines = clears.rows + clears.cols;
    if(clearedCells){
      combo++;
      linesTotal += clearedLines;
      score += scoreFor(move.piece.cells.length, clearedCells) + (combo - 1) * 65;
      applyClear(grid, clears.cells);
    }else{
      combo = 0;
      score += move.piece.cells.length * 10;
    }

    tray[move.i] = null;
    moves++;
    elapsed += secondsPerMove * (1 + (random() * 2 - 1) * secondsJitter);
    fillSamples.push(filledCount(grid) / (SIZE * SIZE) * 100);

    if(tray.every(piece => !piece)){
      if(!anyFit(grid, SHAPES.dot_0)) break;
      tray = makeSmartTray(grid, score, false, generousRun(gameIndex, sessionElapsedMs + elapsed * 1000), linesTotal);
      if(!tray.some(piece => piece && anyFit(grid, piece.cells))){
        throw new Error(`Fairness invariant failed after game ${gameIndex + 1}, move ${moves}`);
      }
    }else if(!hasAnyMove(grid, tray)){
      break;
    }
  }

  return {
    score,
    lines: linesTotal,
    moves,
    durationSeconds: elapsed,
    fillPercent: filledCount(grid) / (SIZE * SIZE) * 100,
    fillSamples
  };
}

function average(items, key){
  return items.reduce((sum, item) => sum + item[key], 0) / items.length;
}

const results = [];
let sessionElapsedMs = 0;
for(let i = 0; i < gameCount; i++){
  const result = playGame(i, sessionElapsedMs);
  results.push(result);
  sessionElapsedMs += result.durationSeconds * 1000;
}

const earlyGames = results.slice(0, Math.min(DIFFICULTY.warmup.maxGames, results.length));
const laterGames = results.slice(earlyGames.length);
const fillSamples = results.flatMap(result => result.fillSamples);
const buckets = [
  { label: "<50%", min: 0, max: 50 },
  { label: "50-59%", min: 50, max: 60 },
  { label: "60-69%", min: 60, max: 70 },
  { label: "70-79%", min: 70, max: 80 },
  { label: "80-89%", min: 80, max: 90 },
  { label: "90-99%", min: 90, max: 100 },
  { label: "100%", min: 100, max: 101 }
];

console.log(`Endless bot simulation: ${results.length} games, seed ${seed}`);
console.log(`Bot pace: ${secondsPerMove}s per move (±${Math.round(secondsJitter * 100)}%)`);
console.log(`First ${earlyGames.length} games avg: ${(average(earlyGames, "durationSeconds") / 60).toFixed(2)} min, ${average(earlyGames, "moves").toFixed(1)} moves, score ${average(earlyGames, "score").toFixed(0)}, end fill ${average(earlyGames, "fillPercent").toFixed(1)}%`);
if(laterGames.length) console.log(`Games ${earlyGames.length + 1}-${results.length} avg: ${(average(laterGames, "durationSeconds") / 60).toFixed(2)} min, ${average(laterGames, "moves").toFixed(1)} moves, score ${average(laterGames, "score").toFixed(0)}, end fill ${average(laterGames, "fillPercent").toFixed(1)}%`);
console.log(`All games avg: ${(average(results, "durationSeconds") / 60).toFixed(2)} min, score ${average(results, "score").toFixed(0)}, moves ${average(results, "moves").toFixed(1)}, end fill ${average(results, "fillPercent").toFixed(1)}%`);
const highFillSamples = fillSamples.filter(fill => fill >= 70 && fill < 80).length;
console.log(`Board states at 70-79% full: ${highFillSamples}/${fillSamples.length} turns (${(highFillSamples / fillSamples.length * 100).toFixed(1)}%)`);
console.log("Game-end fill distribution:");
for(const bucket of buckets){
  const count = results.filter(result => result.fillPercent >= bucket.min && result.fillPercent < bucket.max).length;
  console.log(`  ${bucket.label.padEnd(7)} ${String(count).padStart(3)} games (${(count / results.length * 100).toFixed(1)}%)`);
}
