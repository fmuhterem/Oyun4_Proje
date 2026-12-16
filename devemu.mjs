// CDP device-metrics emulation + eval: node devemu.mjs <w> <h> <dpr> "<expr>" [port]
const [w, h, dpr, expr, portArg] = process.argv.slice(2);
const port = portArg || "9223";
const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const page = list.find(t => t.type === "page" && t.url.includes("5199")) || list.find(t => t.type === "page" && t.url !== "about:blank");
if (!page) { console.log("NO PAGE"); process.exit(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0; const pend = new Map();
ws.addEventListener("message", e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } });
const send = (method, params) => new Promise(res => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
await new Promise(r => ws.onopen = r);
if (w) await send("Emulation.setDeviceMetricsOverride", { width: +w, height: +h, deviceScaleFactor: +(dpr || 2), mobile: true });
if (expr) {
  const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) console.log("EXC:", JSON.stringify(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text));
  else console.log(JSON.stringify(r.result?.result?.value ?? r.result, null, 1));
}
ws.close();
