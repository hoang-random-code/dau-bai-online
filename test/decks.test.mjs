// Deck checks: 40 cards, at most 3 copies, every Extra Deck monster can really be made from this deck.
import { DECKS } from '../src/decks.js'; import { CARDS } from '../src/cards.js'; let bad = 0; const no = (...a) => { bad++; console.log('BAD', ...a); };
const used = new Set();
for (const D of DECKS) {
  if (D.main.length !== 40) no(D.id, 'main', D.main.length); if (D.extra.length > 15) no(D.id, 'extra'); const n = {}; for (const c of [...D.main, ...D.extra]) { used.add(c); n[c] = (n[c] || 0) + 1; if (!CARDS[c]) no(D.id, 'unknown', c); if (n[c] > 3) no(D.id, 'copies', c); }
  const M = D.main.map(i => CARDS[i]).filter(c => c.kind === 'monster'), names = [...M, ...D.extra.map(i => CARDS[i])].map(c => c.name);
  for (const id of new Set(D.extra)) { const c = CARDS[id];
    if (c.mats) { for (const m of c.mats) if (typeof m === 'string' && !names.includes(m)) no(D.id, c.name, 'needs', m); }
    else { let can = false; const T = M.filter(x => x.tuner), N = M.filter(x => !x.tuner); for (const t of T) for (const a of N) { if (t.level + a.level === c.level) can = true; for (const b of N) if (t.level + a.level + b.level === c.level) can = true; } if (!can) no(D.id, c.name, 'levels'); } }
}
console.log('decks checked:', DECKS.length, 'problems:', bad, '| cards in no deck:', Object.keys(CARDS).filter(k => !used.has(k) && !CARDS[k].token).join(', ')); process.exit(bad ? 1 : 0);
