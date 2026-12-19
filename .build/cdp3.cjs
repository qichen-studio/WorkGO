const http = require('http');
function getJson(url, cb) { http.get(url, (res) => { let s=''; res.on('data', d => s += d); res.on('end', () => cb(JSON.parse(s))); }); }
getJson('http://127.0.0.1:9223/json/list', (list) => {
  const page = list[0];
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0; const pending = new Map();
  function send(method, params={}) { return new Promise((res, rej) => { const i = ++id; pending.set(i, {res, rej}); ws.send(JSON.stringify({id:i, method, params})); }); }
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); } };
  ws.onopen = async () => {
    const expr = `JSON.stringify({
      innerWidth: innerWidth, innerHeight: innerHeight, dpr: devicePixelRatio, mq900: matchMedia('(max-width: 900px)').matches,
      sheets: [...document.styleSheets].map(s => s.href),
      css: [...document.styleSheets].map(s => { try { return s.cssRules.length + ' rules'; } catch(e) { return 'err ' + e.message; } }),
      rail: (() => { const el = document.querySelector('.rail'); if (!el) return null; const cs = getComputedStyle(el); return { position: cs.position, paddingTop: cs.paddingTop, flexDirection: cs.flexDirection, top: cs.top, zIndex: cs.zIndex }; })(),
      toggle: (() => { const el = document.querySelector('.nav-toggle'); if (!el) return null; const cs = getComputedStyle(el); return { display: cs.display, position: cs.position }; })(),
      navPanel: (() => { const el = document.querySelector('.nav-panel'); if (!el) return null; const cs = getComputedStyle(el); return { display: cs.display, position: cs.position }; })(),
      brand: (() => { const el = document.querySelector('.brand'); if (!el) return null; const cs = getComputedStyle(el); return { display: cs.display, justifyContent: cs.justifyContent, top: getComputedStyle(el).top }; })()
    })`;
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
    console.log(r.result.value);
    ws.close(); process.exit(0);
  };
});
setTimeout(() => process.exit(0), 10000);
