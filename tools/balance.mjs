// node tools/balance.mjs <gamesPerPair> [seedTag] [out.json]  : all pairs on all cores, alternating the first player.
import { Worker, isMainThread, workerData, parentPort } from 'worker_threads'; import os from 'os'; import fs from 'fs'; import { fileURLToPath } from 'url';
import { DECKS } from '../src/decks.js'; import { play } from './sim.mjs';
const fd = process.env.FD !== '0';
if (!isMainThread) { const { jobs, tag } = workerData, out = []; for (const [i, j, k] of jobs) { try { const r = play(DECKS[i], DECKS[j], `${tag}${i}-${j}-${k}`, k % 2, { firstDraw: fd }); out.push([i, j, k, r.winner, r.turns, r.why]); } catch (e) { out.push([i, j, k, 'err', 0, e.message]); } } parentPort.postMessage(out); }
else {
  const N = +process.argv[2] || 40, tag = process.argv[3] || 'b', n = DECKS.length, J = []; for (const x of DECKS) if (x.main.length !== 40) console.log('!!', x.id, x.main.length);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = 0; k < N; k++) J.push([i, j, k]);
  const c = os.cpus().length, parts = Array.from({ length: c }, (_, a) => J.filter((_, b) => b % c === a));
  const R = (await Promise.all(parts.map(jobs => new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: { jobs, tag } }); w.on('message', ok); w.on('error', no); })))).flat();
  const W = DECKS.map(() => DECKS.map(() => [0, 0])); let ff = 0, t = 0, g = 0, why = {}, err = 0;
  for (const [i, j, k, w, tu, y] of R) { if (w === 'err') { err++; console.log('ERR', i, j, k, y); continue; } g++; t += tu; why[y] = (why[y] || 0) + 1; const s = w === 0 ? 1 : w === 1 ? 0 : .5; W[i][j][0] += s; W[i][j][1]++; W[j][i][0] += 1 - s; W[j][i][1]++; ff += w === k % 2 ? 1 : w < 0 ? .5 : 0; }
  const id = DECKS.map(d => d.id), tot = W.map(r => r.reduce((a, x) => [a[0] + x[0], a[1] + x[1]], [0, 0]));
  console.log('      ' + id.map(x => x.padStart(6)).join('')); id.forEach((x, i) => console.log(x.padEnd(6) + W[i].map((v, j) => i === j ? '     -' : (100 * v[0] / v[1]).toFixed(0).padStart(6)).join('') + '  | ' + (100 * tot[i][0] / tot[i][1]).toFixed(1)));
  console.log(`${g} games, ${err} errors, first player ${(100 * ff / g).toFixed(1)}%, ${(t / g).toFixed(1)} turns`, why);
  if (process.argv[4]) fs.writeFileSync(process.argv[4], JSON.stringify({ games: g, perPair: N, first: 100 * ff / g, turns: t / g, win: Object.fromEntries(id.map((x, i) => [x, 100 * tot[i][0] / tot[i][1]])), matrix: W.map(r => r.map(v => v[1] ? 100 * v[0] / v[1] : null)) }, null, 1));
  process.exit(0);
}
