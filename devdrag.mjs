// Device drag benchmark: injects rAF sampler, performs a real touch drag on pad 1,
// reports frame-time stats + __rb.dragStats(). Usage: node devdrag.mjs [port]
const port = process.argv[2] || "9334";
const MOVES = parseInt(process.argv[3] || "24", 10); // ~55 moves ≈ 3s drag
const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const page = list.find(t => t.type === "page" && t.url.includes("localhost"));
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0; const pend = new Map();
ws.addEventListener("message", e => { const m = JSON.parse(e.data); if(m.id && pend.has(m.id)){ pend.get(m.id)(m); pend.delete(m.id); } });
const send = (m, p) => new Promise(res => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
const ev = async ex => (await send("Runtime.evaluate", { expression: ex, returnByValue: true, awaitPromise: true })).result?.result?.value;
await new Promise(r => ws.onopen = r);

// 1) frame-time sampler (always-on ring buffer)
await ev(`window.__ft=[];window.__ftOn=true;(function s(){const t=performance.now();requestAnimationFrame(()=>{if(window.__ftOn){window.__ft.push(performance.now()-t);if(window.__ft.length>1200)window.__ft.shift();}s()})})()`);
await new Promise(r => setTimeout(r, 400));

// 2) pad 1 screen pos + start drag
const pad = await ev(`JSON.stringify(window.__rb.padScreen(1))`);
const p = JSON.parse(pad);
const x0 = p.x, y0 = p.y;
const touch = (type, x, y) => send("Input.dispatchTouchEvent", {
  type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }]
});
await touch("touchStart", x0, y0);
// drag upward toward board over ~MOVES*55ms
const dx = -30, dy = -260;
for(let i = 1; i <= MOVES; i++){
  await touch("touchMove", x0 + dx * i / MOVES, y0 + dy * i / MOVES);
  await new Promise(r => setTimeout(r, 55));
}
const mid = await ev(`JSON.stringify({drag:window.__rb.dragInfo(),ft:window.__ft.length})`);
await touch("touchEnd", 0, 0);
await new Promise(r => setTimeout(r, 300));

// 3) stats: frames captured during the drag window (last ~1.9s of samples)
const stats = await ev(`(()=>{const a=window.__ft.slice(-${Math.ceil(MOVES*55/16.7)+20});if(!a.length)return null;
  const sorted=[...a].sort((x,y)=>x-y);
  const avg=a.reduce((s,v)=>s+v,0)/a.length;
  const p95=sorted[Math.floor(sorted.length*0.95)];
  const mx=sorted[sorted.length-1];
  const over25=a.filter(v=>v>25).length;
  return JSON.stringify({n:a.length,avg:+avg.toFixed(1),p95:+p95.toFixed(1),max:+mx.toFixed(1),over25,drag:window.__rb.dragStats()})})()`);
console.log("MID:", mid);
console.log("STATS:", stats);
ws.close();
