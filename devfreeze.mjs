// Freeze test: wait for demo=rocket clear, start a drag mid-flight,
// sample rocket Y twice during the drag -> must change (animation NOT frozen).
const port = process.argv[2] || "9334";
const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const page = list.find(t => t.type === "page" && t.url.includes("localhost"));
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0; const pend = new Map();
ws.addEventListener("message", e => { const m = JSON.parse(e.data); if(m.id && pend.has(m.id)){ pend.get(m.id)(m); pend.delete(m.id); } });
const send = (m, p) => new Promise(res => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
const ev = async ex => (await send("Runtime.evaluate", { expression: ex, returnByValue: true, awaitPromise: true })).result?.result?.value;
await new Promise(r => ws.onopen = r);

// wait until rockets are airborne (demo fires every ~2.2s)
let probe = null;
for (let k = 0; k < 200; k++) {
  probe = JSON.parse(await ev("JSON.stringify(window.__rb.fxProbe())"));
  if (probe.rockets > 0) break;
  await new Promise(r => setTimeout(r, 50));
}
console.log("PRE :", JSON.stringify(probe));
if (!probe || !probe.rockets) { console.log("NO ROCKETS - abort"); process.exit(1); }

// start drag on pad 1 immediately
const p = JSON.parse(await ev("JSON.stringify(window.__rb.padScreen(1))"));
const touch = (type, x, y) => send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
await touch("touchStart", p.x, p.y);
await touch("touchMove", p.x - 5, p.y - 8);   // pass 6px threshold
await new Promise(r => setTimeout(r, 120));
const d1 = JSON.parse(await ev("JSON.stringify({fx:window.__rb.fxProbe(),drag:!!window.__rb.dragInfo()})"));
// keep dragging ~1.2s while rockets fly/burst
for (let i = 0; i < 20; i++) {
  await touch("touchMove", p.x - 5 - i * 3, p.y - 8 - i * 12);
  await new Promise(r => setTimeout(r, 55));
}
const d2 = JSON.parse(await ev("JSON.stringify({fx:window.__rb.fxProbe(),drag:window.__rb.dragInfo(),stats:window.__rb.dragStats()})"));
await touch("touchEnd", 0, 0);
console.log("D1  :", JSON.stringify(d1));
console.log("D2  :", JSON.stringify(d2));
const moved = d1.fx.rocketY !== d2.fx.rocketY || d1.fx.rockets !== d2.fx.rockets || d2.fx.bursts;
console.log(moved ? "PASS: rockets/bursts kept animating during drag" : "FAIL: animation froze during drag");
ws.close();
