// Opens the built page twice (a host and a friend with the invite link) in two separate DOMs and plays by pressing buttons.
import { createRequire } from 'module'; import fs from 'fs'; import { webcrypto } from 'crypto'; import assert from 'assert'; import { broker } from './broker.mjs';
const rq = createRequire(process.cwd() + '/'), { JSDOM, VirtualConsole } = rq('jsdom'), WS = rq('ws'); const html = fs.readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8').replace(/<link rel="(stylesheet|preconnect)"[^>]*>/g, '');
const port = 18200 + Math.floor(Math.random() * 500), B = broker(port), errs = []; const sleep = t => new Promise(r => setTimeout(r, t));
function open(url, store = {}) {
  const vc = new VirtualConsole(); vc.on('jsdomError', e => { if (!/Not implemented/.test(e.message)) errs.push(e.message + (e.cause ? ' ' + e.cause.stack : '')); }); vc.on('error', (...a) => errs.push(a.join(' ')));
  const d = new JSDOM(html, { url, runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc, beforeParse(w) { Object.defineProperty(w, 'crypto', { value: webcrypto }); w.WebSocket = WS; w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder; w.Uint8Array = Uint8Array; w.ArrayBuffer = ArrayBuffer; w.__relays = ['ws://127.0.0.1:' + port]; w.scrollTo = () => { }; for (const k in store) w.localStorage.setItem(k, store[k]); } });
  return d.window;
}
let seed = +process.argv[2] || 7; const R = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, any = L => L[Math.floor(R() * L.length)];
const click = (w, el) => { el.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); }; const q = (w, s) => [...w.document.querySelectorAll(s)].filter(e => !e.disabled);
const until = async (f, ms, what) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error('timeout: ' + what + '\n' + errs.join('\n')); await sleep(20); } };
const seen = {}; const note = k => { seen[k] = (seen[k] || 0) + 1; };
function press(w) { // one step of a clumsy player who uses only what is on the screen
  const sheet = q(w, '.sheet .opts [data-do=ans]'); if (sheet.length) { note('sheet'); return click(w, any(sheet)); } const close = q(w, '.sheet [data-do=close]'); if (close.length) return click(w, close[0]);
  const ok = q(w, '.ask [data-do=ok]')[0]; if (ok) { note('ok'); return click(w, ok); } const opt = q(w, '.ask [data-do=opt]'); if (opt.length) { note('opt'); return click(w, any(opt)); }
  const strip = q(w, '.ask .strip [data-do=ans]'); if (strip.length) { note('chain'); const all = q(w, '.ask [data-do=ans]'); return click(w, R() < .7 ? any(strip) : all[all.length - 1]); }
  const can = q(w, '.can[data-do=tap]'); if (can.length && R() < .82) { note('tap'); return click(w, any(can)); } const a = q(w, '.ask [data-do=ans]'); if (a.length) { note('ans'); return click(w, any(a)); }
}
const H = open('https://example.test/game/'); assert(q(H, '[data-do=host]').length, 'host button works'); H.document.querySelector('#name').value = 'An'; click(H, q(H, '[data-do=host]')[0]); await until(() => H.document.querySelector('#lk'), 3000, 'lobby');
const link = H.document.querySelector('#lk').value; assert(/#r=/.test(link)); console.log('link', link.replace(/\.[\w-]+$/, '.<key>'));
let G = open(link); G.document.querySelector('#name').value = 'Bình <b>'; click(G, q(G, '[data-do=join]')[0]); await until(() => /Bình/.test(H.document.querySelector('#app').textContent) && G.document.querySelector('[data-do=pickdeck]'), 6000, 'friend joins'); assert(!H.document.querySelector('.seat b b'), 'names are escaped');
const pick = (w, i) => click(w, q(w, '[data-do=pickdeck]')[i]); pick(H, +process.argv[3] || 0); pick(G, +process.argv[4] || 5); await until(() => q(H, '[data-do=ready]').length && q(G, '[data-do=ready]').length, 4000, 'ready buttons'); click(H, q(H, '[data-do=ready]')[0]); click(G, q(G, '[data-do=ready]')[0]);
await until(() => H.document.querySelector('.duel') && G.document.querySelector('.duel'), 4000, 'duel starts'); let n = 0, over = 0; const T = Date.now(); let reloaded = false;
while (Date.now() - T < 45000 && !over) { for (const w of [H, G]) { press(w); } await sleep(8); n++; if (/Bạn thắng!|Bạn thua/.test(H.document.querySelector('#app').textContent)) over = 1; if (n === 200 && !reloaded) { reloaded = true; const st = {}; for (let i = 0; i < G.localStorage.length; i++) st[G.localStorage.key(i)] = G.localStorage.getItem(G.localStorage.key(i)); G.close(); G = open(link, st); await until(() => G.document.querySelector('.duel'), 8000, 'friend reloads and is back in the duel'); note('reload'); } }
await sleep(300); console.log({ over, n, secs: (Date.now() - T) / 1000, seen, host: H.document.querySelector('.ask .msg')?.textContent, guest: G.document.querySelector('.ask .msg')?.textContent, errs: errs.slice(0, 5) });
assert(over, 'a full game ends'); assert(/Bạn thắng!|Bạn thua/.test(G.document.querySelector('#app').textContent), 'friend sees the end'); assert(errs.length === 0, 'no script errors');
if (process.env.DUMP) { fs.writeFileSync(process.env.DUMP, H.document.documentElement.outerHTML); }
console.log('UI ONLINE OK'); process.exit(0);
