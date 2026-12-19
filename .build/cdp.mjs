const ws = new WebSocket('ws://127.0.0.1:9222/devtools/page/6FCB2FD48E0F4B7CD54B915077A5014D');
let id = 0; const pending = new Map();
function send(method, params={}) { return new Promise((res, rej) => { const i = ++id; pending.set(i, {res, rej}); ws.send(JSON.stringify({id:i, method, params})); }); }
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); } };
ws.onerror = (e) => { console.log('ws error', e.message || e); };
ws.onopen = async () => {
  try {
    const r = await send('Runtime.evaluate', { expression: 'JSON.stringify({href: location.href, ready: document.readyState, title: document.title, html: document.body ? document.body.innerHTML.slice(0,400) : null, scripts: [...document.scripts].map(s=>s.src)})', returnByValue: true });
    console.log(r.result.value);
    const errs = await send('Runtime.evaluate', { expression: 'JSON.stringify(window.__errs||[])', returnByValue: true });
    console.log('errs:', errs.result.value);
  } catch (e) { console.log('eval error', e.message); }
  ws.close();
};
setTimeout(() => process.exit(0), 8000);
