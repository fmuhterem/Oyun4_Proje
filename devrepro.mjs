// Reload page, wait for boot, open rainbow preview, capture exceptions/console. node devrepro.mjs
const port = process.argv[2] || "9334";
const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const page = list.find(t => t.type === "page" && t.url.includes("localhost")) || list.find(t => t.type === "page" && t.url !== "about:blank");
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0; const pend = new Map();
ws.addEventListener("message", e => {
  const m = JSON.parse(e.data);
  if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); return; }
  if (m.method === "Runtime.exceptionThrown") {
    const d = m.params.exceptionDetails;
    console.log("EXC:", (d.exception?.description || d.text || "").slice(0, 600));
    if (d.stackTrace) console.log("STACK:", d.stackTrace.callFrames.slice(0, 4).map(f => `${f.functionName}@${f.url.split("/").pop()}:${f.lineNumber}`).join(" <- "));
  }
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") {
    console.log("CONERR:", (m.params.args || []).map(a => a.value ?? a.description ?? "").join(" ").slice(0, 300));
  }
});
const send = (method, params) => new Promise(res => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async ex => (await send("Runtime.evaluate", { expression: ex, returnByValue: true, awaitPromise: true })).result?.result?.value;
await new Promise(r => ws.onopen = r);
await send("Runtime.enable", {});
await send("Page.enable", {});
await send("Page.reload", { ignoreCache: true });
// wait for __rb
for (let i = 0; i < 60; i++) { await new Promise(r => setTimeout(r, 500)); if (await ev("!!window.__rb")) break; }
await new Promise(r => setTimeout(r, 2500));
console.log("state:", await ev("window.__rb && __rb.state()"));
console.log("openPreview:", await ev("__rb.openPreview('block','rainbow'), 'ok'"));
for (let i = 0; i < 14; i++) {
  await new Promise(r => setTimeout(r, 500));
  const f = await ev("__rb.info().frame");
  console.log("t+" + ((i + 1) * 0.5).toFixed(1) + "s frame=" + f);
}
ws.close();
