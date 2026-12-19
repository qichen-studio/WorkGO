const http = require('http');
function getJson(url, cb) { http.get(url, (res) => { let s=''; res.on('data', d => s += d); res.on('end', () => cb(JSON.parse(s))); }); }
getJson('http://127.0.0.1:9224/json/list', (list) => {
  const page = list[0];
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0; const pending = new Map();
  function send(method, params={}) { return new Promise((res, rej) => { const i = ++id; pending.set(i, {res, rej}); ws.send(JSON.stringify({id:i, method, params})); }); }
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); } };
  ws.onopen = async () => {
    const expr = `JSON.stringify({
      href: location.href,
      scripts: [...document.scripts].map(s => s.src),
      links: [...document.querySelectorAll('link[rel=stylesheet]')].map(l => l.href),
      sheets: [...document.styleSheets].map(s => s.href),
      hasNavToggle: !!document.querySelector('.nav-toggle'),
      hasNavPanel: !!document.querySelector('.nav-panel'),
      hasStepperHead: !!document.querySelector('.stepper-head'),
      htmlHead: document.head.innerHTML.slice(0, 600),
      railPos: (() => { const el = document.querySelector('.rail'); const cs = el && getComputedStyle(el); return cs ? { position: cs.position, paddingTop: cs.paddingTop } : null; })()
    })`;
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
    console.log(r.result.value);
    ws.close(); process.exit(0);
  };
});
setTimeout(() => process.exit(0), 10000);
