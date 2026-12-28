// What one player is allowed to see. seat 0/1 = player, -1 = spectator.
export function buildView(d, seat, q) {
  const mineOf = c => c.ctrl === seat;
  const card = c => {
    if (!c) return null; const o = { u: c.uid, up: c.up ? 1 : 0 };
    if (c.up || mineOf(c)) o.id = c.id;
    if (c.loc === 'mz') {
      o.pos = c.pos;
      if (c.up) { o.a = d.atk(c); o.d = d.dfn(c); if (d.negated(c)) o.neg = 1; const n = d.name(c); if (n !== c.def.name) o.nm = n; } else if (mineOf(c)) { o.a = c.def.atk; o.d = c.def.def; }
    }
    if (c.up) { const ct = {}; for (const k in c.ct) if (c.ct[k]) ct[k] = c.ct[k]; if (Object.keys(ct).length) o.ct = ct; if (c.eq && c.eq.c) o.eq = c.eq.c.uid; if (c.link && c.link.c && c.loc === 'sz') o.eq = c.link.c.uid; if (c.id === 'swords-of-revealing-light') o.ct = { turn: 3 - (c.f.n || 0) }; }
    return o;
  };
  const pub = c => ({ u: c.uid, id: c.id });
  const V = {
    turn: d.turn, tp: d.tp, ph: d.phase, me: seat, logs: d.logs.slice(-60),
    chain: d.chain.map(L => ({ id: L.c.id, p: L.p, neg: L.negated ? 1 : 0, label: L.e.label || null })),
    att: d.att && !d.att.negated ? { a: d.att.a.uid, t: d.att.t === 'D' ? 0 : d.att.t.uid } : null,
    pl: d.p.map((x, p) => ({
      lp: x.lp, hand: p === seat ? x.hand.map(pub) : x.hand.length, deck: x.deck.length, extra: p === seat ? x.extra.map(pub) : x.extra.length,
      gy: x.gy.map(pub), ban: x.ban.map(pub), mz: x.mz.map(card), sz: x.sz.map(card), fz: card(x.fz), f: { noAtk: !!x.f.noAtk, ns: !!x.f.ns },
    })),
    over: d.over, req: null, wait: q ? q.p : -1,
  };
  if (q && q.p === seat) {
    const see = u => { const c = d.cards.get(u); const o = { u, loc: c.loc, p: d.onField(c) ? c.ctrl : c.owner }; if (!d.onField(c) || c.up || mineOf(c)) o.id = c.id; if (c.loc === 'mz') { o.pos = c.pos; if (c.up) { o.a = d.atk(c); o.d = d.dfn(c); } } return o; };
    const r = { type: q.type, msg: q.msg || '', why: q.why || null, n: q.n, pass: !!q.pass, src: q.src ? see(q.src) : null };
    if (q.type === 'cards') { r.cards = q.cards.map(see); r.min = q.min; r.max = q.max; }
    if (q.acts) r.acts = q.acts.map(a => { const o = { ...a }; if (a.uid && !['main', 'battle'].includes(q.type)) o.card = see(a.uid); else if (a.uid) { const c = d.cards.get(a.uid); o.id = c.id; o.loc = c.loc; } return o; });
    if (q.labels) r.labels = q.labels; if (q.uids) r.uids = q.uids; if (q.combos) r.combos = q.combos.map(g => g.map(see)); if (q.win) r.win = q.win;
    V.req = r;
  }
  return V;
}
// Should this optional response window be shown in the "auto" mode?
export function worthAsking(d, q) {
  if (q.type !== 'chain') return true; const p = q.p, last = d.chain[d.chain.length - 1];
  if (last) return last.p !== p;
  const hot = q._A.some(a => a.e.ev || a.e.calc);
  if (d.tp === p) return q.win === 'dmg';
  return hot || q.win === 'dmg' || q.win === 'attack' || q.win === 'bpStart' || (q.win === 'phase' && d.phase === 'EP') || q.win === 'ep' && false;
}
