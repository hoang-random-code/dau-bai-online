// Two separate sides play full games through relays that lose messages, cut connections and get "reloaded".
import { broker } from './broker.mjs'; import { HostRoom, GuestRoom } from '../src/game.js'; import { randId } from '../src/net.js'; import { AI } from '../src/ai.js'; import assert from 'assert';
const B1 = broker(18101, { drop: .15 }), B2 = broker(18102, { drop: .15 }), relays = ['ws://127.0.0.1:18101', 'ws://127.0.0.1:18102', 'ws://127.0.0.1:18199'];
const room = randId(6), key = randId(16); let store = null, H, G, leaks = 0, maxSnap = 0; const sleep = t => new Promise(r => setTimeout(r, t));
const mkH = saved => H = new HostRoom({ room, key, name: 'An', saved, relays, onChange: () => { }, store: o => { store = JSON.parse(JSON.stringify(o)); } });
const mkG = () => G = new GuestRoom({ room, key, name: 'Bình', id: 'guest1', relays, onChange: () => { } });
mkH(); mkG(); const t0 = Date.now(); while (!(G.s && G.s.you === 1)) { await sleep(100); assert(Date.now() - t0 < 20000, 'guest joins'); }
console.log('joined after', Date.now() - t0, 'ms');
const watcher = new GuestRoom({ room, key, name: 'Xem', id: 'guest2', relays, onChange: () => { } });
H.seat({ deck: 'bewd', ready: true }); G.seat({ deck: 'junk', ready: true }); let n = 0, ev = 0, games = 0; const T = Date.now();
const names = v => JSON.stringify(v);
while (games < 3 && Date.now() - T < 55000) {
  await sleep(4); const m = H.m; if (!m) continue;
  if (m.st === 'over') { games++; console.log('game', games, 'winner', m.d.over, 'answers', m.answers.length); if (games < 3) { H.seat({ ready: true }); let k = 0; while (H.m.st !== 'duel' && k++ < 400) { G.seat({ ready: true }); await sleep(60); } } continue; }
  if (m.st !== 'duel' || !m.q) continue; const q = m.q;
  // hidden information: the guest's view never carries the host's hand or set cards
  if (G.s && G.s.view) { const v = G.s.view; assert(typeof v.pl[0].hand === 'number'); assert(typeof v.pl[0].extra === 'number'); for (const c of [...v.pl[0].sz, ...v.pl[0].mz]) if (c && !c.up) assert(!c.id, 'set card leaked'); maxSnap = Math.max(maxSnap, names(G.s).length); }
  if (watcher.s && watcher.s.view) { assert(watcher.s.you === -1); assert(typeof watcher.s.view.pl[0].hand === 'number' && typeof watcher.s.view.pl[1].hand === 'number'); assert(!watcher.s.view.req); }
  const a = (H.ais ||= [new AI(0), new AI(1)])[q.p].answer(m.d, q);
  if (q.p === 0) H.answer(m.answers.length, a); else if (G.s && G.s.rq === m.answers.length && G.s.view && G.s.view.req && !G.pend) G.answer(G.s.rq, a);
  n++; if (n === 60) { B1.cut(); B2.cut(); ev++; } if (n === 150) { H.close(); mkH(store.m); ev++; } if (n === 240) { G.close(); mkG(); ev++; } if (n === 320) { H.close(); await sleep(300); mkH(store.m); ev++; }
}
console.log({ games, loops: n, events: ev, secs: (Date.now() - T) / 1000, maxSnapshotBytes: maxSnap, b1: B1.stat(), b2: B2.stat() }); assert(games === 3, 'three games finished'); assert(ev >= 4);
console.log('ONLINE OK'); process.exit(0);
