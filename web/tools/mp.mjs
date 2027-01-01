// Dev-only multiplayer harness: isolated headless Chrome clients (real mouse clicks) + ws bots. Needs the dev server and a relay running.
//   node tools/mp.mjs [relay]          smoke test: one browser creates a room, one joins by the pictures, one bot joins
// In a scenario script: const m = await import('<this file>'); const A = await m.launch('A', { relay, save }); await A.click('Main Bersama'); ...
import { spawn } from 'node:child_process'; import { writeFileSync, mkdirSync, rmSync } from 'node:fs'; import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url'; import os from 'node:os'; import path from 'node:path';
const WebSocketLib = createRequire(new URL('../../server/package.json', import.meta.url))('ws');
export const GAME = process.env.GAME ?? 'http://localhost:5173/', RELAY = process.env.RELAY ?? 'ws://localhost:9080', OUT = process.env.MP_OUT ?? path.join(os.tmpdir(), 'mp');
export const PICTURES = ['kucing', 'bulan', 'padi', 'bintang', 'layang', 'perahu', 'buku', 'lampu'];
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', open = new Set();
/** a finished-story save (same shape as tools/ibadah.js simpan) */
export const SAVE = (jantina = 'lelaki', lagi = {}) => ({ v: 1, watak: { jantina, asked: true, changed: 1 }, cerita: { bab: 1, step: 0, done: {}, selesai: {}, prolog: true, mati: true }, firstDone: { gerak: true, karim: true, faiz: true, intro_sapu: true, intro_pustaka: true, intro_baju: true }, settings: { suara: false, muzik: false }, ...lagi });

export async function launch(name, { relay = RELAY, save = null, clockSave = null, w = 1280, h = 720, mobile = false } = {}) {
  if (open.size >= 3) throw new Error('max 3 real browsers');
  mkdirSync(OUT, { recursive: true }); const port = 9400 + Math.floor(Math.random() * 500), prof = path.join(OUT, `chrome-${name}-${port}`);
  const chrome = spawn(CHROME, ['--headless=new', '--mute-audio', '--no-first-run', '--no-default-browser-check', '--use-angle=d3d11', '--force-high-performance-gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, `--window-size=${w},${h}`, 'about:blank'], { stdio: 'ignore' });
  let tab; for (let i = 0; i < 60 && !tab; i++) { await sleep(300); try { tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch {} }
  const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
  let n = 0; const wait = new Map(), logs = [], net = { in: 0, out: 0, inN: 0, outN: 0 };
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)?.(d); wait.delete(d.id); return; } const p = d.params;
    if (d.method === 'Runtime.exceptionThrown') logs.push('EXC ' + (p.exceptionDetails.exception?.description ?? p.exceptionDetails.text).slice(0, 300));
    if (d.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(p.type)) logs.push(p.type + ' ' + p.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 300));
    if (d.method === 'Network.webSocketFrameReceived' && !p.response.payloadData.includes('"type":')) { net.in += p.response.payloadData.length; net.inN++; }
    if (d.method === 'Network.webSocketFrameSent' && p.response.payloadData.startsWith('{"t"')) { net.out += p.response.payloadData.length; net.outN++; }
  };
  const cdp = (method, params = {}) => new Promise((r, j) => { const id = ++n; const t = setTimeout(() => j(new Error(name + ' timeout ' + method)), 60000); wait.set(id, (d) => { clearTimeout(t); d.error ? j(new Error(method + ' ' + d.error.message)) : r(d.result); }); ws.send(JSON.stringify({ id, method, params })); });
  const P = {
    name, cdp, logs, net, port,
    /** run an async function body in the page */
    async ev(body) { const r = await cdp('Runtime.evaluate', { expression: `(async()=>{const x=window.__ctx;${body}})()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; },
    async until(body, s = 15) { for (let i = 0; i < s * 10; i++) { if (await P.ev(body).catch(() => false)) return true; await sleep(100); } return false; },
    async shot(file) { const f = path.join(OUT, `${file}.jpg`); writeFileSync(f, Buffer.from((await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 70 })).data, 'base64')); return f; },
    async xy(x, y) { for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await cdp('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 }); },
    /** real click on the first visible control with this text (or CSS selector); fails if something covers it */
    async click(what, s = 8) {
      const find = `const q=${JSON.stringify(what)}; const css=/^[.#\\[]/.test(q); const all=[...document.querySelectorAll(css?q:'button,.menu-item')].filter((e)=>{const r=e.getBoundingClientRect(); return r.width>0&&r.height>0&&!e.disabled&&!e.closest('.gone,.out,.asleep')&&getComputedStyle(e).visibility!=='hidden'}); const t=(e)=>e.innerText.trim(); const e=css?all[0]:(all.find((e)=>t(e)===q)??all.find((e)=>t(e).includes(q))); if(!e) return null; const r=e.getBoundingClientRect(), cx=r.x+r.width/2, cy=r.y+r.height/2, top=document.elementFromPoint(cx,cy); return {x:cx,y:cy,ok:!!top&&(e===top||e.contains(top)), by: top?.className?.toString?.()};`;
      let at; for (let i = 0; i < s * 10; i++) { at = await P.ev(find); if (at?.ok) break; await sleep(100); }
      if (!at) throw new Error(`${name}: no control "${what}"`); if (!at.ok) throw new Error(`${name}: "${what}" covered by .${at.by} at ${Math.round(at.x)},${Math.round(at.y)}`);
      await P.xy(at.x, at.y); await sleep(250);
    },
    async key(code, down) { await P.ev(`document.body.dispatchEvent(new KeyboardEvent('${down ? 'keydown' : 'keyup'}',{code:'${code}',bubbles:true,cancelable:true}))`); },
    async goto(url = GAME + '?relay=' + encodeURIComponent(relay)) { await cdp('Page.navigate', { url }); await sleep(800); if (!await P.until(`return !!x && !!document.querySelector(".menu-item")`, 60)) { await P.shot(name + "-noload"); throw new Error(name + ": game did not load " + logs.join(" | ") + await P.ev(`return location.href+" "+!!x+" "+document.body.innerText.slice(0,200)`)); } await sleep(600); },
    async close() { open.delete(P); try { await Promise.race([cdp('Browser.close'), sleep(2000)]); } catch {} chrome.kill(); await sleep(300); try { rmSync(prof, { recursive: true, force: true }); } catch {} },
  };
  open.add(P);
  await cdp('Page.enable'); await cdp('Runtime.enable'); await cdp('Network.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile }); if (mobile) await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
  if (save || clockSave) await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `if(!sessionStorage.getItem('mp-seed')){sessionStorage.setItem('mp-seed','1');${save ? `localStorage.setItem('dunia-upkk-save-v1',${JSON.stringify(JSON.stringify(save))});` : ''}${clockSave ? `localStorage.setItem('dunia-upkk-clock',${JSON.stringify(JSON.stringify(clockSave))});` : ''}}` });
  await P.goto();
  return P;
}
export async function closeAll() { for (const p of [...open]) await p.close(); }

// ---- real UI journeys from the title menu
export async function createRoom(P) {
  await P.click('Main Bersama'); await P.click('Buat Bilik'); if (!await P.until(`return !!x.net.room?.joined`, 30)) throw new Error(P.name + ': no room');
  await sleep(400); await P.click('Faham'); return P.ev(`return x.net.room.code`);
}
export async function typeCode(P, code) { for (const i of code) await P.click(`.nt-pics button:nth-child(${i + 1})`); await P.click('Masuk'); }
export async function joinRoom(P, code) { await P.click('Main Bersama'); await P.click('Masuk Bilik'); await typeCode(P, code); const ok = await P.until(`return !!x.net.room?.joined`, 30); await sleep(500); return ok; }

// ---- a simulated friend
export async function bot({ relay = RELAY, code = null, n = 0, a = 0, look = { gender: 'L', age: 'kanak' }, key, again } = {}) {
  const ws = new WebSocketLib(relay), B = { ws, msgs: [], bytes: 0, id: '', code: null, pos: null, timer: null };
  ws.on('message', (d) => { B.bytes += d.length; const m = JSON.parse(d.toString()); B.msgs.push(m); if (m.t === 'joined') { B.id = m.id; B.key = m.key; B.code = m.code; } });
  await new Promise((r, j) => { ws.on('open', r); ws.on('error', j); });
  B.send = (o) => ws.readyState === 1 && ws.send(JSON.stringify(o)); B.ev = (e, d) => B.send({ t: 'ev', e, d });
  B.send(code ? { t: 'join', code, n, a, look, key, again, hour: 10, day: 1 } : { t: 'create', n, a, look, hour: 10, day: 1 });
  for (let i = 0; i < 50 && !B.msgs.some((m) => m.t === 'joined' || m.t === 'error'); i++) await sleep(100);
  B.error = B.msgs.find((m) => m.t === 'error')?.code;
  /** stand at (x,y,z), or call f(seconds) -> {x,y,z,r,a,v} ten times a second */
  B.at = (f) => { clearInterval(B.timer); const t0 = Date.now(); B.timer = setInterval(() => { const p = typeof f === 'function' ? f((Date.now() - t0) / 1000) : f; B.pos = p; B.ev('pos', { y: 0, r: 0, a: 'idle', ...p, t: Date.now() }); }, 100); };
  B.close = () => { clearInterval(B.timer); B.send({ t: 'leave' }); ws.close(); }; B.drop = () => { clearInterval(B.timer); ws.terminate(); };
  return B;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const relay = process.argv[2] ?? RELAY;
  try {
    const A = await launch('A', { relay, save: SAVE() }), B = await launch('B', { relay, save: SAVE('perempuan') });
    const code = await createRoom(A), joined = await joinRoom(B, code), C = await bot({ relay, code, n: 4, a: 2 }); await sleep(1000);
    const names = async (p) => p.ev(`return [...x.net.peers.values()].map((q)=>q.name)`);
    console.log({ code: code.map((i) => PICTURES[i]), joined, bot: C.error ?? C.id, A: await names(A), B: await names(B), shot: await A.shot('smoke'), errors: [...A.logs, ...B.logs] });
    C.close(); if (!joined || (await names(A)).length !== 2) process.exitCode = 1;
  } finally { await closeAll(); }
}
