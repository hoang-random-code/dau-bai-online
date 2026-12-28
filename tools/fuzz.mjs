// random players: looks for crashes, card loss, and activation of cards that never happens
import { Duel } from '../src/engine.js'; import { DECKS } from '../src/decks.js'; import { CARDS } from '../src/cards.js';
const N = +process.argv[2] || 500; let s = 12345; const R = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; const used = {}, err = {}; let tot = 0;
function check(d) {
  const seen = new Map(); for (const p of [0, 1]) { const q = d.p[p]; for (const [z, L] of [['hand', q.hand], ['deck', q.deck], ['extra', q.extra], ['gy', q.gy], ['ban', q.ban], ['mz', q.mz.filter(Boolean)], ['sz', q.sz.filter(Boolean)], ['fz', q.fz ? [q.fz] : []]]) for (const c of L) { if (seen.has(c)) throw new Error('dup ' + c.id + ' ' + z + ' ' + seen.get(c)); seen.set(c, z); if (c.loc !== z) throw new Error(`loc ${c.id} ${c.loc} in ${z}`); if (['mz', 'sz', 'fz'].includes(z) ? c.ctrl !== p : c.owner !== p) throw new Error('side ' + c.id + z); } if (q.mz.length !== 5 || q.sz.length !== 5) throw new Error('zones'); }
  for (const c of d.cards.values()) if (!c.def.token && !seen.has(c)) throw new Error('lost ' + c.id + ' ' + c.loc);
}
for (let k = 0; k < N; k++) {
  const a = DECKS[Math.floor(R() * 8)], b = DECKS[Math.floor(R() * 8)], sd = 'f' + k, d = new Duel({ decks: [a, b], seed: sd, first: k % 2 }), g = d.run();
  try { let r = g.next(), n = 0; while (!r.done && ++n < 6000) { const q = r.value; if (!d.chain.length && !d.resolving) check(d);
      let A; if (q.type === 'cards') { const m = q.min + Math.floor(R() * (q.max - q.min + 1)); const I = q.cards.map((_, i) => i); for (let i = I.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [I[i], I[j]] = [I[j], I[i]]; } A = I.slice(0, m); }
      else { A = Math.floor(R() * q.n); if (q.type === 'main' && q.acts[A].a === 'end' && R() < .7) A = Math.floor(R() * q.n); if (q.type === 'chain' && R() < .3) A = -1; const x = q._A && q._A[A]; if (x && x.c && (x.a === undefined || x.a === 'act' || x.a === 'syn' || x.a === 'ssp')) { const kk = x.c.id + (x.a === 'syn' || x.a === 'ssp' ? ':' + x.a : ':' + x.i); used[kk] = (used[kk] || 0) + 1; } }
      r = g.next(A); } tot++; } catch (e) { const m = e.stack.split('\n').slice(0, 4).join(' | '); err[m] = err[m] || [0, a.id, b.id, sd]; err[m][0]++; }
}
console.log('games', tot); for (const k in err) console.log(err[k], k);
const inDecks = new Set(DECKS.flatMap(d => [...d.main, ...d.extra])); const miss = [];
for (const id of inDecks) { const c = CARDS[id]; (c.eff || []).forEach((e, i) => { if (!used[id + ':' + i] && !(e.k === 'trig' && !e.o || e.k === 'flip')) miss.push(id + ':' + i + (e.label ? ` ${e.label}` : '')); }); if (c.sub === 'Synchro' && !used[id + ':syn']) miss.push(id + ' syn'); if (c.proc && !used[id + ':ssp']) miss.push(id + ' ssp'); }
console.log('never used', miss);
