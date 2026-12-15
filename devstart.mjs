// Start a game on the device WebView (port 9334) then run devdrag benchmark.
const port = process.argv[2] || "9334";
const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const page = list.find(t => t.type === "page" && t.url.includes("localhost"));
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0; const pend = new Map();
ws.addEventListener("message", e => { const m = JSON.parse(e.data); if(m.id && pend.has(m.id)){ pend.get(m.id)(m); pend.delete(m.id); } });
const send = (m, p) => new Promise(res => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
const ev = async ex => (await send("Runtime.evaluate", { expression: ex, returnByValue: true, awaitPromise: true })).result?.result?.value;
await new Promise(r => ws.onopen = r);
console.log("state:", await ev("window.__rb?window.__rb.state():'noRB'"));
await ev("var b=document.getElementById('btnPlay');b&&b.click()");
await new Promise(r => setTimeout(r, 2500));
console.log("state2:", await ev("window.__rb?window.__rb.state():'noRB'"));
ws.close();
