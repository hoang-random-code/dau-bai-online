import { Duel } from '../src/engine.js'; import { AI } from '../src/ai.js'; import { DECKS } from '../src/decks.js';
export function play(a, b, seed, first, opt = {}) {
  const d = new Duel({ decks: [a, b], seed, first, ...opt }), ai = [new AI(0), new AI(1)], g = d.run(); let r = g.next(), n = 0;
  while (!r.done) { const q = r.value; if (++n > 20000) throw new Error('too many steps ' + q.type); r = g.next(ai[q.p].answer(d, q)); }
  return { ...d.over, turns: d.turn, steps: n, d };
}
if (process.argv[1] && process.argv[1].endsWith('sim.mjs')) {
  const N = +process.argv[2] || 20, only = process.argv[3], ids = DECKS.map(x => x.id), W = {}, wins = {}, games = {}; let f = 0, tot = 0, turns = 0, why = {}, err = {}, ff = 0;
  for (const x of DECKS) if (x.main.length !== 40) console.log(x.id, x.main.length);
  for (let i = 0; i < DECKS.length; i++) for (let j = i + 1; j < DECKS.length; j++) {
    if (only && ids[i] !== only && ids[j] !== only) continue; let w = 0, n = 0;
    for (let k = 0; k < N; k++) { const sd = `${ids[i]}${ids[j]}${k}${process.argv[4] || ''}`; try { const r = play(DECKS[i], DECKS[j], sd, k % 2, { firstDraw: process.env.FD !== '0' }); n++; tot++; turns += r.turns; why[r.why] = (why[r.why] || 0) + 1; if (r.winner === 0) w++; else if (r.winner < 0) w += .5; if (r.winner === k % 2) ff++; } catch (e) { const m = e.stack.split('\n').slice(0, 3).join(' | '); err[m] = err[m] || [0, sd]; err[m][0]++; } }
    W[ids[i] + ids[j]] = w / n; for (const [x, v] of [[i, w], [j, n - w]]) { wins[ids[x]] = (wins[ids[x]] || 0) + v; games[ids[x]] = (games[ids[x]] || 0) + n; }
  }
  console.log('      ' + ids.map(x => x.padStart(6)).join('')); for (let i = 0; i < ids.length; i++) console.log(ids[i].padEnd(6) + ids.map((_, j) => i === j ? '     -' : (100 * (i < j ? W[ids[i] + ids[j]] : 1 - W[ids[j] + ids[i]])).toFixed(0).padStart(6)).join('') + '  | ' + (100 * wins[ids[i]] / games[ids[i]]).toFixed(1));
  console.log({ tot, avgTurns: turns / tot, firstWin: ff / tot, why }); for (const k in err) console.log(err[k], k);
}
