const ws = new WebSocket('ws://127.0.0.1:9222/devtools/page/6FCB2FD48E0F4B7CD54B915077A5014D');
let id = 0; const pending = new Map(); const events = [];
function send(method, params={}) { return new Promise((res, rej) => { const i = ++id; pending.set(i, {res, rej}); ws.send(JSON.stringify({id:i, method, params})); }); }
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); } else if (m.method && (m.method.startsWith('Log.') || m.method.startsWith('Runtime.'))) { events.push(m); } };
ws.onopen = async () => {
  await send('Log.enable').catch(()=>{});
  await send('Runtime.enable').catch(()=>{});
  await send('Network.enable').catch(()=>{});
  await send('Page.enable').catch(()=>{});
  await send('Page.reload', {ignoreCache: true}).catch((e)=>console.log('reload err', e.message));
  await new Promise(r=>setTimeout(r, 6000));
  for (const ev of events) {
    if (ev.method === 'Log.entryAdded') console.log('LOG', ev.params.entry.level, ev.params.entry.text, ev.params.entry.url||'');
    else if (ev.method === 'Runtime.exceptionThrown') console.log('EXC', ev.params.exceptionDetails.text, ev.params.exceptionDetails.exception && ev.params.exceptionDetails.exception.description);
    else if (ev.method === 'Runtime.consoleAPICalled') console.log('CONSOLE', ev.params.type, ev.params.args.map(a=>a.value||a.description).join(' '));
  }
  const r = await send('Runtime.evaluate', { expression: 'JSON.stringify({root: document.getElementById("root")?.innerHTML.length, href: location.href})', returnByValue: true });
  console.log('state:', r.result.value);
  ws.close(); process.exit(0);
};
setTimeout(() => process.exit(0), 15000);
