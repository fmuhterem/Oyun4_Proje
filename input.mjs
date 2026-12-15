// usage: node input.mjs down|move|up x y
const [,,type,x,y] = process.argv;
const list = await (await fetch("http://127.0.0.1:9333/json")).json();
const page = list.find(t => t.type === "page" && t.url.includes("localhost"));
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0;
const send = (m,p) => new Promise(res => { const i=++id; const h=e=>{const d=JSON.parse(e.data); if(d.id===i){ws.removeEventListener("message",h);res(d);}}; ws.addEventListener("message",h); ws.send(JSON.stringify({id:i,method:m,params:p})); });
await new Promise(r=>ws.onopen=r);
const t = {down:"mousePressed",move:"mouseMoved",up:"mouseReleased"}[type];
await send("Input.dispatch"+t[0].toUpperCase()+t.slice(1),{type:t,x:+x,y:+y,button:"left",clickCount:1});
console.log("sent",type,x,y);
ws.close();
