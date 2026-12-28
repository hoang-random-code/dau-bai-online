// Duel engine: rules only, no DOM. Rules base: official Rulebook 8.0 (Synchro era), without Xyz.
// The duel is a generator. It yields a request {p,type,...} and receives the answer,
// so a duel can be rebuilt exactly from its seed and the list of answers.
import { CARDS } from './cards.js';

export class Over extends Error { constructor(w, why) { super('over'); this.winner = w; this.why = why; } }

function rng(seed) { // xmur3 + sfc32
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = h << 13 | h >>> 19; }
  const n = () => { h = Math.imul(h ^ h >>> 16, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909); return (h ^= h >>> 16) >>> 0; };
  let a = n(), b = n(), c = n(), d = n();
  return () => { a |= 0; b |= 0; c |= 0; d |= 0; const t = (a + b | 0) + d | 0; d = d + 1 | 0; a = b ^ b >>> 9; b = c + (c << 3) | 0; c = c << 21 | c >>> 11; c = c + t | 0; return (t >>> 0) / 4294967296; };
}

export class Duel {
  constructor({ decks, seed = 'x', first = 0, firstDraw = true, names = ['P1', 'P2'] }) {
    this.rand = rng(String(seed));
    this.names = names; this.firstDraw = firstDraw;
    this.tp = first; this.turn = 0; this.phase = ''; this.dmg = null;
    this.clock = 0; this.evq = []; this.evs = []; this.chain = []; this.resolving = null;
    this.delayed = []; this.logs = []; this.logN = 0; this.att = null; this.over = null; this.bpEnd = false;
    this.cards = new Map(); this.nextUid = 1;
    this.p = [0, 1].map(() => ({ lp: 8000, hand: [], deck: [], extra: [], gy: [], ban: [], mz: [null, null, null, null, null], sz: [null, null, null, null, null], fz: null, f: {}, stats: {} }));
    const all = [];
    decks.forEach((dk, p) => {
      for (const id of dk.main) all.push([p, 'deck', id]);
      for (const id of dk.extra) all.push([p, 'extra', id]);
    });
    this.shuffleArr(all); // uids carry no information about the deck list order
    for (const [p, loc, id] of all) { const c = this.make(id, p); c.loc = loc; this.p[p][loc].push(c); }
    for (const q of this.p) { this.shuffleArr(q.deck); q.extra.sort((a, b) => a.id < b.id ? -1 : 1); }
  }
  make(id, owner) {
    const def = CARDS[id]; if (!def) throw new Error('no card ' + id);
    const c = { uid: this.nextUid++, id, def, owner, ctrl: owner, loc: 'deck', ep: 0 };
    this.fresh(c); this.cards.set(c.uid, c); return c;
  }
  fresh(c) {
    c.up = false; c.pos = 'atk'; c.mods = []; c.ct = {}; c.f = {}; c.neg = false; c.link = null; c.eq = null;
    c.setTurn = 0; c.sumTurn = 0; c.how = null; c.atkN = 0; c.atkT = []; c.posTurn = 0; c.oa = null; c.od = null; c.bd = false; c.used = {};
  }
  shuffleArr(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.rand() * (i + 1));[a[i], a[j]] = [a[j], a[i]]; } }
  shuffle(p) { this.shuffleArr(this.p[p].deck); }

  // ---------- log ----------
  log(s, x = {}) { this.logs.push({ n: ++this.logN, s, ...x }); if (this.logs.length > 400) this.logs.splice(0, 100); }
  N(c) { return `[[${c.id}]]`; }
  P(p) { return `{${p}}`; }

  // ---------- questions ----------
  *ask(q) {
    for (; ;) { const a = yield q; if (this.okAnswer(q, a)) return a; q.err = (q.err || 0) + 1; }
  }
  okAnswer(q, a) {
    if (q.type === 'cards') {
      if (!Array.isArray(a) || a.length < q.min || a.length > q.max || new Set(a).size !== a.length) return false;
      return a.every(i => Number.isInteger(i) && i >= 0 && i < q.cards.length);
    }
    return Number.isInteger(a) && a >= (q.pass ? -1 : 0) && a < q.n;
  }
  // pick cards out of a list; answers automatically when there is no choice
  *pick(p, cards, min, max, msg, o = {}) {
    max = Math.min(max, cards.length); if (cards.length < min) return [];
    if (!max) return [];
    if (min === max && min === cards.length) return cards.slice();
    if (min === max && !o.show && cards.every(c => c.id === cards[0].id && c.loc === cards[0].loc && c.loc !== 'mz' && c.loc !== 'sz')) return cards.slice(0, min);
    const a = yield* this.ask({ p, type: 'cards', cards: cards.map(c => c.uid), min, max, msg, why: o.why || null, src: o.src ? o.src.uid : null });
    return a.map(i => cards[i]);
  }
  *yn(p, msg, c, why) { return (yield* this.ask({ p, type: 'yn', n: 2, msg, src: c ? c.uid : null, why })) === 1; }
  *opt(p, msg, labels, c, why) { return yield* this.ask({ p, type: 'opt', n: labels.length, labels, msg, src: c ? c.uid : null, why }); }
  *posn(p, c, msg) { return (yield* this.ask({ p, type: 'opt', n: 2, labels: ['Thế công', 'Thế thủ'], msg: msg || `Chọn thế cho ${this.N(c)}`, src: c.uid, why: 'pos' })) === 0 ? 'atk' : 'def'; }

  // ---------- queries ----------
  op(p) { return 1 - p; }
  mons(p) { return this.p[p].mz.filter(Boolean); }
  allMons() { return [...this.mons(this.tp), ...this.mons(1 - this.tp)]; }
  sts(p) { const q = this.p[p]; return [...q.sz.filter(Boolean), ...(q.fz ? [q.fz] : [])]; }
  allSts() { return [...this.sts(this.tp), ...this.sts(1 - this.tp)]; }
  field(p) { return [...this.mons(p), ...this.sts(p)]; }
  freeM(p) { return this.p[p].mz.filter(x => !x).length; }
  freeS(p) { return this.p[p].sz.filter(x => !x).length; }
  onField(c) { return c.loc === 'mz' || c.loc === 'sz' || c.loc === 'fz'; }
  isMon(c) { return c.def.kind === 'monster'; }
  negated(c) {
    if (c.neg) return true;
    if (c.loc === 'mz' && !c.def.immuneTrap) for (const q of this.p) for (const s of q.sz) if (s && s.up && s.id === 'fiendish-chain' && s.link && s.link.c === c && s.link.ep === c.ep) return true;
    return false;
  }
  active(c) { return this.onField(c) && c.up && !this.negated(c); }
  activeOn(p, id) { return this.field(p).filter(c => c.id === id && this.active(c)); }
  name(c) {
    if (c.f.nameAs && c.loc === 'mz') return c.f.nameAs;
    if (c.def.nameOn && c.up && c.def.nameOn[c.loc] && !(c.loc === 'mz' && this.negated(c))) return c.def.nameOn[c.loc];
    if (c.def.nameOn && c.loc === 'gy' && c.def.nameOn.gy) return c.def.nameOn.gy;
    return c.def.name;
  }
  isName(c, n) { return this.name(c) === n; }
  set(c, s) { return this.name(c).includes(s) || (c.def.also || []).includes(s); }
  race(c, r) { return c.def.race === r; }
  lvl(c) { return c.def.level; }
  tuner(c) { return !!c.def.tuner; }
  isEffect(c) { return this.isMon(c) && !!c.def.effect; }
  hasUp(p, f) { return this.mons(p).some(c => c.up && f(c)); }

  origAtk(c) { return this.orig(c, 'a'); }
  origDef(c) { return this.orig(c, 'd'); }
  orig(c, s) {
    let a = c.oa ?? c.def.atk, d = c.od ?? c.def.def;
    for (const m of c.mods) {
      if (m.t === 'swapOrig') [a, d] = [d, a];
      else if (m.t === 'halfOrigA') a = Math.floor(a / 2);
    }
    return s === 'a' ? a : d;
  }
  cont(c, s) { // continuous bonus: own effect, equips
    let v = 0;
    if (s === 'a' && c.def.selfAtk && this.active(c)) v += c.def.selfAtk(this, c);
    if (c.loc === 'mz' && c.up) for (const q of this.p) for (const e of q.sz) if (e && e.up && e.eq && e.eq.c === c && e.eq.ep === c.ep) {
      if (s === 'a' && e.def.eqAtk && !this.negated(e)) v += e.def.eqAtk; if (s === 'a' && e.eq.atk) v += e.eq.atk;
    }
    return v;
  }
  stat(c, s) {
    let v = this.orig(c, s);
    for (const m of c.mods) if (m.s === s || m.s === 'b') {
      if (m.t === 'add') v += m.v; else if (m.t === 'set') v = s === 'a' ? (m.va ?? m.v) : (m.vd ?? m.v);
    }
    v += this.cont(c, s);
    return Math.max(0, v);
  }
  atk(c) { return c.loc === 'mz' ? this.stat(c, 'a') : c.def.atk; }
  dfn(c) { return c.loc === 'mz' ? this.stat(c, 'd') : c.def.def; }
  addAtk(c, v, until) { c.mods.push({ s: 'a', t: 'add', v, until }); }
  addDef(c, v, until) { c.mods.push({ s: 'd', t: 'add', v, until }); }
  setAtk(c, v, until) { c.mods.push({ s: 'a', t: 'set', v: v - this.cont(c, 'a'), until }); }
  setDef(c, v, until) { c.mods.push({ s: 'd', t: 'set', v: v - this.cont(c, 'd'), until }); }

  unaffected(c, src) { return !!(src && c.loc === 'mz' && c.def.immuneTrap && src.def.kind === 'trap' && this.active(c)); }
  canTarget(c, src, p) {
    if (c.loc === 'mz' && c.up) {
      if (c.def.race === 'Dragon') for (const q of [0, 1]) if (this.activeOn(q, 'lord-of-d').length) return false;
      if (c.id === 'turbo-warrior' && this.active(c) && src.def.kind === 'monster' && src.def.level <= 6) return false;
    }
    return true;
  }
  zone(z, p) {
    const o = 1 - p, q = this.p;
    switch (z) {
      case 'mz': return this.allMons(); case 'my': return this.mons(p); case 'op': return this.mons(o);
      case 'st': return this.allSts(); case 'myst': return this.sts(p); case 'opst': return this.sts(o);
      case 'any': return [...this.field(p), ...this.field(o)]; case 'opany': return this.field(o);
      case 'gy': return [...q[p].gy, ...q[o].gy]; case 'mygy': return q[p].gy; case 'opgy': return q[o].gy;
      case 'hand': return q[p].hand; case 'deck': return q[p].deck;
    }
    throw new Error('zone ' + z);
  }
  targets(e, c, p, ctx) {
    const t = e.t; if (!t) return null;
    return this.zone(t.z, p).filter(x => (x !== c || t.self) && (!t.up || x.up) && (!t.f || t.f(this, x, c, p, ctx)) && this.canTarget(x, c, p));
  }

  // ---------- movement ----------
  detach(c) {
    const q = this.p[c.ctrl], o = this.p[c.owner];
    if (c.loc === 'mz' || c.loc === 'sz') { const i = q[c.loc].indexOf(c); if (i >= 0) q[c.loc][i] = null; }
    else if (c.loc === 'fz') { if (q.fz === c) q.fz = null; }
    else { const a = o[c.loc]; const i = a ? a.indexOf(c) : -1; if (i >= 0) a.splice(i, 1); }
  }
  // move several cards as one event. reason: battle|effect|cost|tribute|synchro|fusion|ritual|rule
  send(list, to, reason, x = {}) {
    this.clock++;
    const out = [], left = [];
    for (const c of list) {
      const from = c.loc, wasField = this.onField(c), prev = { c, from, up: c.up, pos: c.pos, ctrl: c.ctrl, atk: from === 'mz' ? this.atk(c) : c.def.atk, dfn: from === 'mz' ? this.dfn(c) : c.def.def, ep: c.ep, name: this.name(c), link: c.link, neg: wasField && this.negated(c) };
      let dest = to;
      if (wasField && c.f.banOut && dest !== 'ban') dest = 'ban';
      const proper = c.f.proper;
      this.detach(c); c.ep++;
      const eqTo = c.eq;
      this.fresh(c); c.ctrl = c.owner;
      if (c.def.token) { c.loc = 'none'; prev.to = 'none'; }
      else {
        if ((dest === 'hand' || dest === 'deck') && c.def.extra) dest = 'extra';
        if (dest === 'gy' || dest === 'ban') { c.up = true; c.f.proper = proper; }
        c.loc = dest; prev.to = dest;
        if (dest === 'deck' && x.top) this.p[c.owner].deck.push(c); else this.p[c.owner][dest].push(c);
      }
      if (dest === 'gy' && reason === 'fusion') c.f.fusMat = true;
      c.last = prev; prev.reason = reason; prev.eqTo = eqTo;
      if (wasField) left.push(prev);
      if (prev.to === 'gy') this.emit({ type: 'gy', card: c, from, reason, prev, sy: x.sy });
      out.push(c);
    }
    if (to === 'deck') for (const p of new Set(list.map(c => c.owner))) if (!x.top) this.shuffle(p);
    for (const pr of left) this.afterLeave(pr, reason, x);
    this.checkEquips();
    return out;
  }
  afterLeave(pr, reason, x) {
    const c = pr.c;
    if (c.def.onLeave && !pr.neg && pr.up) c.def.onLeave(this, c, pr);
    // cards linked to this monster
    for (const q of this.p) for (const s of q.sz.slice()) if (s && s.up && s.link && s.link.c === c && s.link.ep === pr.ep) {
      if (s.link.mode === 'leave' || x.destroyed) { s.link = null; this.destroyRule([s]); }
    }
    if (reason !== 'swap' && this.att) {
      if (this.att.a === c) this.att.gone = true;
    }
  }
  checkEquips() {
    const bad = [];
    for (const q of this.p) for (const s of q.sz) if (s && s.up && s.eq && !(s.eq.c.loc === 'mz' && s.eq.c.ep === s.eq.ep && s.eq.c.up)) bad.push(s);
    if (bad.length) this.destroyRule(bad);
  }
  destroyRule(list) { // destroyed by game mechanics or by a lingering effect, no chain
    list = list.filter(c => this.onField(c)); if (!list.length) return [];
    this.log(`${list.map(c => this.N(c)).join(', ')} bị phá hủy.`, { k: 'destroy' });
    const prevs = list.map(c => c.ctrl);
    const out = this.sendDestroyed(list, 'gy', 'effect');
    return out;
  }
  sendDestroyed(list, to, by, src) {
    const info = list.map(c => ({ c, ctrl: c.ctrl, from: c.loc, link: c.link }));
    const out = this.send(list, to, by === 'battle' ? 'battle' : 'effect', { destroyed: true });
    for (const i of info) this.emit({ type: 'destroyed', card: i.c, by, ctrl: i.ctrl, from: i.from, srcP: src ? src.ctrl : null, to: i.c.loc });
    return out;
  }
  // destroy by card effect. returns the cards really destroyed
  destroy(list, src, to = 'gy') {
    list = [...new Set(list)].filter(c => this.onField(c) && !c.bd && !this.unaffected(c, src));
    if (!list.length) return [];
    this.log(`${list.map(c => c.up ? this.N(c) : (c.loc === 'mz' ? 'Quái thú úp' : 'Lá úp') + ` ${this.N(c)}`).join(', ')} bị phá hủy.`, { k: 'destroy', ids: list.map(c => c.uid) });
    this.sendDestroyed(list, to, 'effect', src);
    return list;
  }
  toHand(list, src) {
    list = list.filter(c => !this.unaffected(c, src)); if (!list.length) return [];
    this.log(`${list.map(c => this.onField(c) && !c.up ? 'Lá úp' : this.N(c)).join(', ')} trở về tay.`); return this.send(list, 'hand', 'effect');
  }
  banish(list, src, reason = 'effect') {
    list = list.filter(c => !this.unaffected(c, src)); if (!list.length) return [];
    this.log(`${list.map(c => this.N(c)).join(', ')} bị loại khỏi cuộc chơi.`); return this.send(list, 'ban', reason);
  }
  emit(ev) { ev.t = this.clock; this.evq.push(ev); }

  draw(p, n, src) {
    const q = this.p[p]; let k = 0; this.clock++;
    for (; k < n; k++) {
      if (!q.deck.length) { this.log(`${this.P(p)} không còn bài để rút.`); throw new Over(1 - p, 'deck'); }
      const c = q.deck.pop(); c.loc = 'hand'; c.ep++; q.hand.push(c);
    }
    this.log(`${this.P(p)} rút ${n} lá.`, { k: 'draw', p, n });
  }
  *search(p, f, msg, src, from = ['deck']) {
    const L = from.flatMap(z => this.p[p][z].filter(c => f(c))); if (!L.length) { if (from.includes('deck')) this.shuffle(p); return null; }
    const [c] = yield* this.pick(p, this.uniq(L), 1, 1, msg, { show: true, why: 'search', src });
    this.clock++; this.send([c], 'hand', 'effect'); this.log(`${this.P(p)} lấy ${this.N(c)} lên tay.`, { k: 'search', id: c.id }); this.shuffle(p); return c;
  }
  uniq(L) { const s = new Set(); return L.filter(c => { const k = c.id + c.loc + (c.loc === 'gy' ? c.uid : ''); if (s.has(k)) return false; s.add(k); return true; }); }

  damage(p, n, src, kind = 'effect', x = {}) {
    n = Math.max(0, Math.floor(n)); if (!n) return 0;
    if (kind === 'effect') {
      const b = this.activeOn(p, 'black-winged-dragon');
      if (b.length) { b[0].ct.feather = (b[0].ct.feather || 0) + 1; this.log(`${this.N(b[0])} nhận 1 Black Feather Counter thay cho ${n} sát thương.`); return 0; }
    } else {
      if (this.p[p].f.noBD) { this.log(`${this.P(p)} không chịu sát thương chiến đấu.`); return 0; }
      if (this.p[p].f.nextBD0) { this.p[p].f.nextBD0--; this.log(`${this.P(p)}: sát thương chiến đấu lần này giảm xuống 0.`); return 0; }
    }
    this.clock++; this.p[p].lp = Math.max(0, this.p[p].lp - n);
    this.log(`${this.P(p)} mất ${n} LP.`, { k: 'dmg', p, v: n, kind });
    if (kind === 'battle') this.emit({ type: 'battleDmg', p, n, att: x.att, tgt: x.tgt });
    if (this.p[p].lp <= 0) throw new Over(1 - p, 'lp');
    return n;
  }
  heal(p, n) { n = Math.floor(n); if (n <= 0) return; this.clock++; this.p[p].lp += n; this.log(`${this.P(p)} hồi ${n} LP.`, { k: 'heal', p, v: n }); }
  pay(p, n) { n = Math.floor(n); this.p[p].lp -= n; this.log(`${this.P(p)} trả ${n} LP.`, { k: 'pay', p, v: n }); if (this.p[p].lp <= 0) throw new Over(1 - p, 'lp'); }
  *discard(p, n, msg, f, why = 'discard') {
    const L = this.p[p].hand.filter(c => !f || f(c)); if (L.length < n) return null;
    const cs = yield* this.pick(p, L, n, n, msg || `Chọn ${n} lá trên tay để bỏ`, { why });
    this.log(`${this.P(p)} bỏ ${cs.map(c => this.N(c)).join(', ')} trên tay.`); this.send(cs, 'gy', 'cost', { discard: true }); return cs;
  }
  tribute(list, reason = 'tribute') { this.log(`Tribute ${list.map(c => this.N(c)).join(', ')}.`); this.send(list, 'gy', reason); }

  // ---------- positions ----------
  flipUp(c, pos) { c.up = true; if (pos) c.pos = pos; this.emit({ type: 'flip', card: c }); }
  *changePos(c, pos, src) { // by effect
    if (c.loc !== 'mz' || this.unaffected(c, src)) return;
    if (c.pos === pos && c.up) return; const was = c.up; this.clock++;
    c.pos = pos; if (!was) this.flipUp(c);
    this.log(`${this.N(c)} chuyển sang ${pos === 'atk' ? 'Thế công' : 'Thế thủ'}.`);
  }
  turnDown(c, src) {
    if (c.loc !== 'mz' || !c.up || c.def.token || this.unaffected(c, src)) return false;
    this.clock++; const k = { proper: c.f.proper, banOut: c.f.banOut }; const { atkN, atkT, posTurn, sumTurn, setTurn } = c;
    this.fresh(c); c.f = k; Object.assign(c, { atkN, atkT, posTurn, sumTurn, setTurn }); c.pos = 'def'; c.up = false; c.fep = (c.fep || 0) + 1;
    this.log(`${this.N(c)} bị úp xuống Thế thủ.`); this.checkEquips();
    for (const q of this.p) for (const s of q.sz) if (s && s.link && s.link.c === c && s.id === 'fiendish-chain') s.link = { c: null }; // it stays on the field, meaningless
    return true;
  }
  *control(c, p, until) {
    if (!this.freeM(p) || c.loc !== 'mz' || c.ctrl === p) return false;
    const z = this.p[c.ctrl].mz; z[z.indexOf(c)] = null; const m = this.p[p].mz; m[m.indexOf(null)] = c; c.ctrl = p; this.clock++;
    c.atkN = 0; c.atkT = [];
    this.log(`${this.P(p)} giành quyền điều khiển ${this.N(c)}.`);
    if (until) this.delayed.push({ when: 'ep', turn: this.turn, run: function* (d) { if (c.loc === 'mz' && c.ctrl === p) { if (!(yield* d.control(c, 1 - p))) d.destroyRule([c]); } } });
    return true;
  }

  // ---------- summoning ----------
  canSummon(p) { return !this.p[p].f.noSummon; }
  canSS(p, c, how) {
    if (!this.canSummon(p)) return false;
    if (c.def.noSS) return false;
    if (how === 'proc' || how === 'fusion' || how === 'synchro' || how === 'ritual') return true;
    if (c.def.nomi) return false;
    if ((c.def.extra || c.def.sub === 'Ritual') && !c.f.proper) return false;
    return true;
  }
  place(c, p, pos, up, zone = 'mz') {
    this.detach(c); c.ep++; const pr = c.f.proper; this.fresh(c); c.f.proper = pr; c.loc = zone; c.ctrl = p;
    const m = this.p[p][zone]; if (zone === 'fz') this.p[p].fz = c; else m[m.indexOf(null)] = c; c.pos = pos; c.up = up;
  }
  // special summon a group. items: [{c,pos}] pos: atk|def|fd|ask
  *ss(p, items, x = {}) {
    items = items.filter(i => this.canSS(p, i.c, x.how || 'effect')).slice(0, this.freeM(x.to ?? p)); if (!items.length) return [];
    const to = x.to ?? p;
    for (const i of items) if (!i.pos || i.pos === 'ask') i.pos = yield* this.posn(p, i.c);
    this.clock++;
    const froms = items.map(i => i.c.loc), out = [];
    for (const i of items) {
      this.place(i.c, to, i.pos === 'fd' ? 'def' : i.pos, i.pos !== 'fd'); i.c.sumTurn = this.turn; i.c.how = x.how || 'effect';
      if (['fusion', 'synchro', 'ritual'].includes(x.how)) i.c.f.proper = true;
      if (i.neg) i.c.neg = true; if (i.after) i.after(i.c); out.push(i.c);
    }
    this.p[p].f.sums = (this.p[p].f.sums || 0) + 1;
    this.log(`${this.P(p)} ${{ fusion: 'Fusion Summon', synchro: 'Synchro Summon', ritual: 'Ritual Summon' }[x.how] || 'Special Summon'} ${out.map(c => c.up ? this.N(c) : '1 quái thú úp').join(', ')}.`, { k: 'summon', ids: out.map(c => c.uid), how: x.how || 'special', card: out[0].up ? out[0].id : null });
    this.emit({ type: 'summon', how: x.how || 'special', special: true, cards: out, p, froms, mats: x.mats, matsN: x.matsN });
    return out;
  }
  tribNeed(p, c, set) { const l = c.def.level; let n = l >= 7 ? 2 : l >= 5 ? 1 : 0; return n; }
  freeNS(p, c, set) { // ways to skip the tribute
    if (this.tribNeed(p, c) === 0) return null;
    if (c.def.noTrib && c.def.noTrib(this, c, p, set)) return 'self';
    if (!set && c.def.level >= 5 && this.set(c, 'Elemental HERO')) { const n = this.p[p].gy.find(x => x.id === 'elemental-hero-necroshade' && !x.f.usedNec); if (n) return n; }
    return null;
  }
  tribOk(x) { return !x.f.noTribS; }
  tribVal(x, c) { return x.def.trib2 && this.active(x) && c.def.attr === x.def.trib2 ? 2 : 1; }
  tribPossible(p, c, set) {
    const n = this.tribNeed(p, c); if (!n) return this.freeM(p) > 0;
    const L = this.mons(p).filter(x => this.tribOk(x)); let s = 0; for (const x of L) s += this.tribVal(x, c);
    return s >= n;
  }
  canNS(p, c, set) {
    if (!this.isMon(c) || c.def.extra || c.def.sub === 'Ritual' || c.def.nomi || c.def.noNS) return false;
    if (this.p[p].f.ns || this.p[p].f.noNS) return false; if (!set && !this.canSummon(p)) return false;
    return this.tribPossible(p, c, set) || (this.freeM(p) > 0 && !!this.freeNS(p, c, set));
  }
  *normal(p, c, set) {
    const n = this.tribNeed(p, c); let tr = [];
    if (n) {
      const free = this.freeM(p) > 0 ? this.freeNS(p, c, set) : null, can = this.tribPossible(p, c, set);
      let skip = !!free;
      if (free && can) skip = (yield* this.opt(p, `${set ? 'Set' : 'Normal Summon'} ${this.N(c)}`, ['Không cần Tribute', `Tribute ${n} quái thú`], c, 'free')) === 0;
      if (skip) { if (free !== 'self') free.f.usedNec = true; }
      else {
        const L = this.mons(p).filter(x => this.tribOk(x)); let need = n;
        while (need > 0) {
          const one = need === 1 ? L : L; // one at a time, so a double tribute can be chosen first
          const [x] = yield* this.pick(p, one, 1, 1, `Chọn quái thú để Tribute (còn thiếu ${need})`, { why: 'tribute', src: c });
          L.splice(L.indexOf(x), 1); tr.push(x); need -= this.tribVal(x, c);
        }
      }
    }
    const info = tr.map(x => ({ id: x.id, race: x.def.race, oa: this.origAtk(x) }));
    if (tr.length) this.tribute(tr);
    this.p[p].f.ns = (this.p[p].f.ns || 0) + 1; this.clock++;
    if (set) { this.place(c, p, 'def', false); c.setTurn = this.turn; this.log(`${this.P(p)} Set 1 quái thú${n && tr.length ? ' (có Tribute)' : ''}.`, { k: 'set', p }); yield* this.settle('set'); return; }
    this.place(c, p, 'atk', true); c.sumTurn = this.turn; c.how = tr.length ? 'tribute' : 'normal';
    if (c.def.onTrib && info.length) c.def.onTrib(this, c, info);
    this.p[p].f.sums = (this.p[p].f.sums || 0) + 1;
    this.log(`${this.P(p)} ${tr.length ? 'Tribute Summon' : 'Normal Summon'} ${this.N(c)}.`, { k: 'summon', ids: [c.uid], how: 'normal', card: c.id });
    this.emit({ type: 'summon', how: tr.length ? 'tribute' : 'normal', normal: true, cards: [c], p });
    yield* this.settle('summon');
  }
  *flipSummon(p, c) {
    c.up = true; c.pos = 'atk'; c.posTurn = this.turn; c.sumTurn2 = this.turn; this.clock++; this.p[p].f.sums = (this.p[p].f.sums || 0) + 1;
    this.log(`${this.P(p)} Flip Summon ${this.N(c)}.`, { k: 'summon', ids: [c.uid], how: 'flip', card: c.id });
    this.emit({ type: 'summon', how: 'flip', flip: true, cards: [c], p }); this.emit({ type: 'flip', card: c });
    yield* this.settle('summon');
  }
  // --- fusion ---
  // assign one distinct card to every material name
  fusAssign(names, pool, picked = []) {
    if (!names.length) return picked;
    for (const c of pool) if (!picked.includes(c) && this.isName(c, names[0])) { const r = this.fusAssign(names.slice(1), pool, [...picked, c]); if (r) return r; }
    return null;
  }
  fusPool(p, o) {
    const q = this.p[p]; let L = [];
    if (o.from.includes('hand')) L.push(...q.hand.filter(c => this.isMon(c)));
    if (o.from.includes('field')) L.push(...this.mons(p));
    if (o.from.includes('gy')) L.push(...q.gy.filter(c => this.isMon(c)));
    return o.src ? L.filter(c => c !== o.src) : L;
  }
  fusOk(p, f, pool, pre = []) { // can f be made, zone space included
    const need = f.def.mats.slice(); for (const c of pre) { const i = need.findIndex(n => this.isName(c, n)); if (i < 0) return false; need.splice(i, 1); }
    const rest = pool.filter(c => !pre.includes(c));
    if (this.freeM(p) > 0 || pre.some(c => c.loc === 'mz')) return !!this.fusAssign(need, rest);
    // field is full: one material must come from the field
    return rest.filter(c => c.loc === 'mz').some(c => { const n2 = need.slice(); const i = n2.findIndex(n => this.isName(c, n)); if (i < 0) return false; n2.splice(i, 1); return !!this.fusAssign(n2, rest.filter(x => x !== c)); });
  }
  fusions(p, o) {
    if (!this.canSummon(p)) return []; const pool = this.fusPool(p, o);
    return this.p[p].extra.filter(f => f.def.sub === 'Fusion' && (!o.f || o.f(this, f)) && this.fusOk(p, f, pool));
  }
  *fusion(p, o) {
    const L = this.fusions(p, o); if (!L.length) { this.log('Không đủ nguyên liệu Fusion, hiệu ứng không xử lý được.'); return null; }
    const [f] = yield* this.pick(p, this.uniq(L), 1, 1, 'Chọn quái thú Fusion', { why: 'fusion' });
    const pool = this.fusPool(p, o), got = [];
    while (got.length < f.def.mats.length) {
      const c2 = this.uniqMat(pool.filter(c => !got.includes(c) && this.fusOk(p, f, pool, [...got, c])));
      const [m] = yield* this.pick(p, c2, 1, 1, `Chọn nguyên liệu Fusion cho ${this.N(f)} (${got.length + 1}/${f.def.mats.length})`, { why: 'fmat', src: f });
      got.push(m);
    }
    this.log(`Nguyên liệu Fusion: ${got.map(c => this.N(c)).join(', ')}.`);
    this.send(got, o.ban ? 'ban' : 'gy', 'fusion');
    const r = yield* this.ss(p, [{ c: f, pos: 'ask' }], { how: 'fusion', mats: got }); return r[0] || null;
  }
  uniqMat(L) { const s = new Set(); return L.filter(c => { if (c.loc === 'mz') return true; const k = c.id + c.loc; if (s.has(k)) return false; s.add(k); return true; }); }
  // --- synchro ---
  synCombos(p, s) {
    const M = this.mons(p).filter(c => c.up && !c.def.noSyn), out = [], S = s.def.syn, seen = new Set();
    const isT = c => this.tuner(c) && !c.def.token;
    for (const t of M) if (isT(t) && (!S.t || S.t(this, t))) {
      const non = M.filter(c => c !== t && !isT(c) && (!S.n || S.n(this, c)));
      for (let m = 1; m < 1 << non.length; m++) {
        const g = non.filter((_, i) => m >> i & 1); if (g.length < (S.min || 1)) continue;
        let sums = new Set([0]); for (const c of [t, ...g]) { const n = new Set(); for (const v of sums) { n.add(v + this.lvl(c)); if (c.id === 'tuningware' && !this.negated(c)) n.add(v + 2); } sums = n; }
        if (sums.has(s.def.level)) out.push([t, ...g]);
      }
    }
    return out;
  }
  synchros(p) { return this.canSummon(p) ? this.uniq(this.p[p].extra.filter(s => s.def.sub === 'Synchro' && this.synCombos(p, s).length)) : []; }
  *synchro(p, s) {
    const C = this.synCombos(p, s); let i = 0;
    if (C.length > 1) i = yield* this.ask({ p, type: 'opt', n: C.length, labels: C.map(g => g.map(c => this.N(c)).join(' + ')), combos: C.map(g => g.map(c => c.uid)), msg: `Chọn nguyên liệu Synchro cho ${this.N(s)}`, src: s.uid, why: 'syn' });
    const g = C[i]; this.log(`Nguyên liệu Synchro: ${g.map(c => this.N(c)).join(', ')}.`);
    const flare = g.filter(c => c.id === 'flare-resonator' && !this.negated(c)).length;
    this.send(g, 'gy', 'synchro', { sy: s });
    const r = yield* this.ss(p, [{ c: s, pos: 'ask' }], { how: 'synchro', mats: g, matsN: g.length - 1 });
    if (r[0] && flare) this.addAtk(r[0], 300 * flare);
    yield* this.settle('summon');
  }

  // ---------- activation ----------
  effSpeed(c, e) { if (e.sp) return e.sp; if (c.def.kind === 'trap') return c.def.sub === 'Counter' ? 3 : 2; if (e.k === 'quick') return 2; if (c.def.kind === 'spell' && c.def.sub === 'Quick-Play') return 2; return 1; }
  owner(c) { return this.onField(c) ? c.ctrl : c.owner; }
  // may player p activate effect e of card c now? ctx {open:true} = own main phase free timing
  canAct(p, c, e, ctx) {
    const q = this.p[p], sp = this.effSpeed(c, e), last = this.chain[this.chain.length - 1];
    if (!ctx.open) { if (sp < 2) return false; if (last && last.sp === 3 && sp < 3) return false; }
    if (this.dmg) { if (e.k !== 'trig' && e.k !== 'flip') { if (this.dmg === 'start' && !this.chain.length) return false; if (this.dmg === 'calc') { if (!e.calc) return false; } else if (e.calc) return false; else if (this.dmg === 'start' || this.dmg === 'before') { if (!e.dmg) return false; } else if (!e.dmgLate && !e.neg) return false; } } else if (e.calc) return false;
    if (e.k === 'act') {
      if (c.loc === 'hand') {
        if (c.def.kind === 'trap') { if (!c.def.fromHand || !c.def.fromHand(this, c, p)) return false; }
        else if (this.tp !== p) return false;
        if (c.def.kind === 'spell' && !['MP1', 'MP2'].includes(this.phase) && c.def.sub !== 'Quick-Play') return false;
        if (c.def.sub !== 'Field' && !this.freeS(p)) return false;
      } else if (c.loc === 'sz' || c.loc === 'fz') {
        if (c.up) return false;
        if (c.setTurn === this.turn && (c.def.kind === 'trap' || c.def.sub === 'Quick-Play')) return false;
        if (c.def.kind === 'spell' && c.def.sub !== 'Quick-Play' && !ctx.open) return false;
      } else return false;
    } else {
      const loc = e.loc || (c.def.kind === 'monster' ? 'mz' : 'sz');
      if (c.loc !== loc) return false;
      if (loc === 'mz' || loc === 'sz') { if (!c.up || this.negated(c) || c.bd && e.k !== 'trig') return false; }
      if (e.k === 'ign' && !ctx.open) return false;
      if (e.once && c.used[e.once] === this.turn) return false;
    }
    if (e.ev) { const m = this.evs.find(v => e.ev(this, c, p, v)); if (!m) return false; }
    if (e.neg) { if (!last || last.negated || !e.neg(this, c, p, last)) return false; }
    if (e.can && !e.can(this, c, p)) return false;
    if (e.t) { const T = this.targets(e, c, p); if (T.length < (e.t.n ?? 1)) return false; }
    return true;
  }
  actions(p, ctx) { // all activations p can make now
    const q = this.p[p], out = [];
    const scan = c => { const E = c.def.eff; if (E) for (let i = 0; i < E.length; i++) { const e = E[i]; if (e.k === 'trig' || e.k === 'flip') continue; if (this.canAct(p, c, e, ctx)) out.push({ c, e, i }); } };
    q.hand.forEach(scan); this.mons(p).forEach(scan); this.sts(p).forEach(scan); q.gy.forEach(scan);
    return out;
  }
  *activate(p, c, e, ev) {
    const L = { c, ep: 0, e, p, sp: this.effSpeed(c, e), t: [], negated: false, card: e.k === 'act', kind: c.def.kind, d: {}, ev };
    if (!ev && e.ev) L.ev = this.evs.find(v => e.ev(this, c, p, v));
    if (e.k === 'act') {
      if (c.loc === 'hand') {
        if (c.def.sub === 'Field') { for (const q of [0, 1]) if (this.p[q].fz) this.destroyRule([this.p[q].fz]); this.place(c, p, 'atk', true, 'fz'); }
        else this.place(c, p, 'atk', true, 'sz');
      } else { if (c.def.sub === 'Field') { const o = this.p[1 - p].fz; if (o) this.destroyRule([o]); } c.up = true; }
    }
    if (e.once) c.used[e.once] = this.turn;
    L.ep = c.ep; L.loc = c.loc;
    this.log(`${this.P(p)} kích hoạt ${this.N(c)}${e.label ? ` (${e.label})` : ''}.`, { k: 'act', p, id: c.id, uid: c.uid });
    if (e.cost) yield* e.cost(this, c, p, L);
    if (e.t) {
      const T = this.targets(e, c, p), n = e.t.n ?? 1, mx = typeof e.t.max === 'function' ? e.t.max(this, c, p, L) : (e.t.max ?? n);
      const s = yield* this.pick(p, T, n, Math.min(mx, T.length), e.t.msg || 'Chọn mục tiêu', { why: 'target', src: c });
      this.aim(L, s);
    }
    if (e.tgt) yield* e.tgt(this, c, p, L);
    L.destroys = typeof e.destroys === 'function' ? e.destroys(this, c, p, L) : !!e.destroys;
    if (this.onField(c)) L.ep = c.ep;
    this.chain.push(L);
    if (L.card && c.def.kind === 'spell') for (const m of this.mons(p)) if (m.id === 'nitro-warrior' && this.tp === p && this.active(m) && m.used.nitro !== this.turn) { m.used.nitro = this.turn; m.f.nitro = this.turn; }
    if (L.card && c.def.kind === 'spell') L.sdm = [0, 1].flatMap(q => this.activeOn(q, 'skilled-dark-magician')).map(m => [m, m.ep]);
    return L;
  }
  aim(L, list) { for (const x of list) L.t.push({ c: x, ep: x.ep }); if (list.length) this.log(`→ mục tiêu: ${list.map(x => this.onField(x) && !x.up ? (x.loc === 'mz' ? 'quái thú úp' : 'lá úp') : this.N(x)).join(', ')}.`, { k: 'aim', ids: list.map(x => x.uid) }); }
  live(L, up) { return L.t.filter(x => x.c.ep === x.ep && x.c.loc !== 'none' && (!up || x.c.up)).map(x => x.c); }
  one(L, up) { return this.live(L, up)[0] || null; }

  ctxKind() { return this.win; }
  // ask p for a fast effect. returns true if one was put on the chain
  *offer(p) {
    const A = this.actions(p, { open: false }); if (!A.length) return false;
    const i = yield* this.ask({ p, type: 'chain', n: A.length, pass: true, acts: A.map(a => ({ uid: a.c.uid, i: a.i, label: a.e.label || null })), win: this.win, hot: A.some(a => a.e.ev || a.e.neg || a.e.calc) || this.chain.length > 0, _A: A });
    if (i < 0) return false;
    yield* this.activate(p, A[i].c, A[i].e); return true;
  }
  *respond() { // build the chain on top of what is there
    let who = this.chain.length ? 1 - this.chain[this.chain.length - 1].p : this.tp, passes = 0;
    while (passes < 2) { if (yield* this.offer(who)) { passes = 0; who = 1 - who; } else { passes++; who = 1 - who; } }
  }
  *resolveChain() {
    const C = this.chain; this.evs = []; const w = this.win;
    while (C.length) {
      const L = C[C.length - 1]; this.resolving = L;
      const c = L.c, multi = C.length > 1 || L.i > 1;
      if (L.negated) this.log(`${this.N(c)} đã bị vô hiệu.`);
      else {
        let ok = true;
        if (L.card && (c.def.kind === 'spell' || c.def.kind === 'trap') && ['Continuous', 'Field', 'Equip'].includes(c.def.sub) && !(this.onField(c) && c.ep === L.ep && c.up)) ok = false;
        if (ok && !L.card && L.e.stay && !(c.ep === L.ep && this.active(c))) ok = false;
        if (ok && !L.card && (L.loc === 'mz' || L.loc === 'sz') && c.ep === L.ep && c.loc === L.loc && this.negated(c)) ok = false;
        if (ok && (c.def.kind === 'spell' || c.def.kind === 'trap') && L.t.length === 1) {
          const t = L.t[0].c; if (t.loc === 'mz' && t.def.race === 'Machine' && this.activeOn(t.ctrl, 'cyber-phoenix').some(x => x.pos === 'atk')) { ok = false; this.log(`${this.N({ id: 'cyber-phoenix' })} vô hiệu hiệu ứng của ${this.N(c)}.`); }
        }
        if (ok) { this.log(`Xử lý ${this.N(c)}.`, { k: 'res', id: c.id }); if (L.e.res) yield* L.e.res(this, c, L.p, L); }
        else this.log(`${this.N(c)} không xử lý được.`);
        if (L.sdm) for (const [m, ep] of L.sdm) if (m.ep === ep && this.active(m) && (m.ct.spell || 0) < 3) m.ct.spell = (m.ct.spell || 0) + 1;
      }
      C.pop(); L.done = true; (this._done ||= []).push(L);
    }
    this.resolving = null;
    const D = this._done; this._done = [];
    for (const L of D) { // spent spells and traps leave the field after the whole chain
      const c = L.c;
      if (L.card && this.onField(c) && c.ep === L.ep && c.up) {
        const stays = ['Continuous', 'Field'].includes(c.def.sub) || (c.def.sub === 'Equip' && c.eq) || c.f.stay;
        if (stays && !L.negated) continue;
        if (c.f.reset && !L.negated) { c.up = false; c.f = {}; c.setTurn = this.turn; this.log(`${this.N(c)} được Set lại.`); continue; }
        const k = this.clock; const q = this.evq.length; this.send([c], 'gy', 'rule'); this.clock = k; for (let j = q; j < this.evq.length; j++) this.evq[j].t = k;
      }
    }
    this.log('', { k: 'chainEnd' });
  }
  // after any action: triggers first, then fast effects, until both players pass
  *settle(win) {
    const w0 = this.win; this.win = win || this.win;
    let first = true;
    for (let guard = 0; guard < 200; guard++) {
      this.evs = this.evq; this.evq = [];
      const used = yield* this.triggers();
      if (!used) { yield* this.respond(); if (!this.chain.length) break; }
      else yield* this.respond();
      yield* this.resolveChain();
      if (this.chain.length === 0 && this.win === 'attack') this.win = 'attack2';
    }
    this.evs = []; this.win = w0;
  }
  *triggers() {
    const L = [[], []], seen = new Set(), lastT = this.clock;
    for (const ev of this.evs) {
      const cand = new Set([...(ev.card ? [ev.card] : []), ...this.allMons(), ...this.allSts(), ...this.p[0].gy, ...this.p[1].gy, ...this.p[0].hand, ...this.p[1].hand]);
      for (const c of cand) {
        const E = c.def.eff; if (!E) continue;
        for (let i = 0; i < E.length; i++) {
          const e = E[i]; if (e.k === 'flip' ? ev.type !== 'flip' || ev.card !== c : e.k !== 'trig' || e.on !== ev.type) continue;
          const key = c.uid + ':' + i + (e.each ? ':' + ev.t : ''); if (seen.has(key)) continue;
          const p = this.owner(c), loc = e.loc || 'mz';
          if (loc !== 'any' && c.loc !== loc) continue;
          if (e.k === 'flip' && !(c.loc === 'mz' && c.up)) continue;
          if ((c.loc === 'mz' || c.loc === 'sz') && (!c.up || this.negated(c))) continue;
          if (c.loc === 'gy' && c.last && c.last.neg && c.last.from === 'mz' && ev.type !== 'phase' && ev.card === c) { /* a negated monster's effect in the GY still activates */ }
          if (e.when && e.o && ev.t !== lastT) continue; // "when ... you can" misses the timing
          if (e.once && c.used[e.once] === this.turn) continue;
          if (e.if && !e.if(this, c, p, ev)) continue;
          if (e.can && !e.can(this, c, p, ev)) continue;
          if (e.t && this.targets(e, c, p).length < (e.t.n ?? 1)) continue;
          if (this.dmg && e.noDmg) continue;
          seen.add(key); L[p].push({ c, e, i, ev });
        }
      }
    }
    let any = false; const tp = this.tp;
    for (const [p, o] of [[tp, false], [1 - tp, false], [tp, true], [1 - tp, true]]) {
      let G = L[p].filter(x => !!x.e.o === o);
      while (G.length) {
        G = G.filter(x => (!x.e.can || x.e.can(this, x.c, p, x.ev)) && (!x.e.t || this.targets(x.e, x.c, p).length >= (x.e.t.n ?? 1)) && (x.e.loc === 'any' || x.c.loc === (x.e.loc || 'mz')));
        if (!G.length) break; let k = 0;
        if (o || G.length > 1) k = yield* this.ask({ p, type: 'trig', n: G.length, pass: o, acts: G.map(a => ({ uid: a.c.uid, i: a.i, label: a.e.label || null })), msg: o ? 'Bạn có muốn kích hoạt hiệu ứng này?' : 'Chọn hiệu ứng vào chain trước', _A: G });
        if (k < 0) break;
        const x = G.splice(k, 1)[0]; yield* this.activate(p, x.c, x.e, x.ev); any = true;
      }
    }
    return any;
  }

  // ---------- phases ----------
  *run() {
    try {
      for (const p of [0, 1]) this.drawQuiet(p, 5);
      this.log('Bắt đầu trận đấu.', { k: 'start' });
      for (; ;) {
        this.turn++; yield* this.turnRun(); this.tp = 1 - this.tp;
        if (this.turn > 200) throw new Over(-1, 'turns');
      }
    } catch (e) {
      if (!(e instanceof Over)) throw e;
      this.over = { winner: e.winner, why: e.why };
      this.log(e.winner < 0 ? 'Trận đấu hòa.' : `${this.P(e.winner)} thắng trận!`, { k: 'over' });
      return this.over;
    }
  }
  drawQuiet(p, n) { const q = this.p[p]; for (let i = 0; i < n; i++) { const c = q.deck.pop(); c.loc = 'hand'; q.hand.push(c); } }
  *turnRun() {
    const tp = this.tp, q = this.p[tp];
    for (const x of this.p) x.f = {}; this.bpEnd = false; this.bpDone = false;
    for (const c of this.allMons()) { c.atkN = 0; c.atkT = []; c.f.res = 0; }
    this.log(`Lượt ${this.turn}: ${this.P(tp)}`, { k: 'turn', p: tp });
    this.setPhase('DP'); if (this.turn > 1 || this.firstDraw) this.draw(tp, 1); yield* this.settle('phase');
    this.setPhase('SP'); this.emit({ type: 'phase', ph: 'SP', p: tp }); yield* this.settle('phase');
    this.setPhase('MP1'); let r = yield* this.main();
    if (r === 'battle') { yield* this.battle(); this.setPhase('MP2'); yield* this.main(); }
    yield* this.endPhase();
  }
  setPhase(ph) { this.phase = ph; }
  mainActs() {
    const p = this.tp, q = this.p[p], A = [];
    for (const c of q.hand) {
      if (this.canNS(p, c, false)) A.push({ a: 'ns', c }); if (this.canNS(p, c, true)) A.push({ a: 'set', c });
      if (c.def.proc && this.canSummon(p) && c.def.proc.can(this, c, p)) A.push({ a: 'ssp', c });
      if (c.def.kind !== 'monster' && (c.def.sub === 'Field' || this.freeS(p))) A.push({ a: 'sst', c });
    }
    for (const x of this.actions(p, { open: true })) A.push({ a: 'act', c: x.c, i: x.i, e: x.e, label: x.e.label });
    for (const s of this.synchros(p)) A.push({ a: 'syn', c: s });
    for (const c of this.mons(p)) if (c.sumTurn !== this.turn && c.setTurn !== this.turn && c.posTurn !== this.turn && !c.atkN && !c.f.attd) {
      if (!c.up) { if (this.canSummon(p)) A.push({ a: 'flip', c }); } else A.push({ a: 'pos', c });
    }
    if (this.phase === 'MP1' && this.turn > 1 && !q.f.noBP) A.push({ a: 'bp' });
    A.push({ a: 'end' }); return A;
  }
  *main() {
    const p = this.tp;
    for (; ;) {
      const A = this.mainActs();
      const i = yield* this.ask({ p, type: 'main', n: A.length, acts: A.map(x => ({ a: x.a, uid: x.c ? x.c.uid : null, i: x.i, label: x.label || null })), _A: A });
      const x = A[i];
      if (x.a === 'ns') yield* this.normal(p, x.c, false);
      else if (x.a === 'set') yield* this.normal(p, x.c, true);
      else if (x.a === 'ssp') { yield* x.c.def.proc.run(this, x.c, p); yield* this.settle('summon'); }
      else if (x.a === 'sst') { if (x.c.def.sub === 'Field') { if (this.p[p].fz) this.send([this.p[p].fz], 'gy', 'rule'); this.place(x.c, p, 'atk', false, 'fz'); } else this.place(x.c, p, 'atk', false, 'sz'); x.c.setTurn = this.turn; this.log(`${this.P(p)} Set 1 lá Spell/Trap.`, { k: 'set', p }); }
      else if (x.a === 'act') { yield* this.activate(p, x.c, x.e); this.win = 'main'; yield* this.respond(); yield* this.resolveChain(); yield* this.settle('main'); }
      else if (x.a === 'syn') yield* this.synchro(p, x.c);
      else if (x.a === 'flip') yield* this.flipSummon(p, x.c);
      else if (x.a === 'pos') { x.c.pos = x.c.pos === 'atk' ? 'def' : 'atk'; x.c.posTurn = this.turn; this.log(`${this.P(p)} chuyển ${this.N(x.c)} sang ${x.c.pos === 'atk' ? 'Thế công' : 'Thế thủ'}.`); }
      else { const n = this.logN, k = this.actCount(); yield* this.settle(x.a === 'bp' ? 'mainEnd' : 'phase'); if (this.actCount() !== k) continue; return x.a === 'bp' ? 'battle' : 'end'; }
    }
  }
  actCount() { return this.logs.reduce((s, l) => l.k === 'act' ? l.n : s, 0); }

  // ---------- battle ----------
  cantDeclare(p) {
    if (this.p[p].f.noAtk) return true;
    return this.sts(1 - p).some(c => c.id === 'swords-of-revealing-light' && this.active(c) && c.f.stay);
  }
  attackLimit(c) { let n = 1; if (this.active(c)) { if (c.id === 'cyber-twin-dragon') n = 2; if (c.f.extraAtk === this.turn) n = 2; } return n; }
  // list of legal targets; 'D' = direct attack
  attackTargets(c) {
    const p = c.ctrl, F = this.p[p].f, opp = this.mons(1 - p);
    if (!c.up || this.cantDeclare(p)) return [];
    const ram = c.id === 'elemental-hero-rampart-blaster' && this.active(c) && c.pos === 'def';
    if (c.pos !== 'atk' && !ram) return [];
    if (F.onlyAtk && !(F.onlyAtk.c === c && F.onlyAtk.ep === c.ep)) return [];
    if (F.noAtkName && F.noAtkName.some(n => this.isName(c, n))) return [];
    for (const s of this.allSts()) if (s.up && s.id === 'fiendish-chain' && s.link && s.link.c === c && s.link.ep === c.ep && !c.def.immuneTrap) return [];
    const multi = c.id === 'elemental-hero-wildedge' && this.active(c);
    if (ram) return c.atkN < 1 ? ['D'] : [];
    if (multi) { if (c.atkN && c.atkT.includes('D')) return []; }
    else if (c.atkN >= this.attackLimit(c)) return [];
    if (!opp.length) return multi && c.atkN ? [] : ['D'];
    let T = opp.filter(t => !this.shielded(t));
    if (multi) T = T.filter(t => !c.atkT.includes(t.uid + ':' + t.ep));
    return T;
  }
  shielded(t) {
    if (!t.up) return false;
    if (t.def.race === 'Spellcaster' && this.activeOn(t.ctrl, 'magicians-valkyria').some(v => v !== t)) return true;
    if (t.def.race === 'Warrior' && this.activeOn(t.ctrl, 'marauding-captain').some(v => v !== t)) return true;
    return false;
  }
  *battle() {
    const p = this.tp; this.setPhase('BP'); this.log(`${this.P(p)} vào Battle Phase.`, { k: 'bp' }); this.p[p].f.bp = true;
    yield* this.settle('bpStart');
    while (!this.bpEnd) {
      const A = [];
      for (const c of this.mons(p)) if (this.attackTargets(c).length) A.push({ a: 'atk', c });
      for (const x of this.actions(p, { open: false })) A.push({ a: 'act', c: x.c, i: x.i, e: x.e, label: x.e.label });
      A.push({ a: 'm2' }); A.push({ a: 'end' });
      const i = yield* this.ask({ p, type: 'battle', n: A.length, acts: A.map(x => ({ a: x.a, uid: x.c ? x.c.uid : null, i: x.i, label: x.label || null, t: x.a === 'atk' ? this.attackTargets(x.c).map(t => t === 'D' ? 0 : t.uid) : null })), _A: A });
      const x = A[i];
      if (x.a === 'atk') yield* this.attack(x.c);
      else if (x.a === 'act') { yield* this.activate(p, x.c, x.e); this.win = 'battle'; yield* this.respond(); yield* this.resolveChain(); yield* this.settle('battle'); }
      else { const k = this.actCount(); yield* this.settle('bpEndStep'); if (this.actCount() !== k && !this.bpEnd) continue; break; }
    }
    this.expire('ebp'); this.att = null; for (const c of this.allMons()) delete c.f.attd2;
  }
  *chooseTarget(c, cancel) {
    const T = this.attackTargets2(c); if (!T.length) return null;
    if (T.length === 1 && !cancel) return T[0];
    const labels = T.map(t => t === 'D' ? 'Tấn công trực tiếp' : (t.up ? this.N(t) : 'Quái thú úp')); if (cancel) labels.push('Ngừng tấn công');
    const i = yield* this.ask({ p: c.ctrl, type: 'opt', n: labels.length, labels, uids: T.map(t => t === 'D' ? 0 : t.uid), msg: cancel ? `Sân đối thủ đã thay đổi: ${this.N(c)} chọn lại mục tiêu` : `${this.N(c)} tấn công`, src: c.uid, why: 'atkT' });
    return i >= T.length ? 'stop' : T[i];
  }
  attackTargets2(c) { // for replays the declared attack is already counted
    const n = c.atkN, a = c.atkT; if (this.att && this.att.a === c) { c.atkN = Math.max(0, n - 1); c.atkT = a.slice(0, -1); }
    const T = this.attackTargets(c); c.atkN = n; c.atkT = a; return T;
  }
  *attack(a) {
    const p = a.ctrl, o = 1 - p; let t = yield* this.chooseTarget(a, false); if (!t) return;
    this.clock++;
    const B = this.att = { a, t, aep: a.ep, tep: t === 'D' ? 0 : t.ep, negated: false, gone: false, def: t !== 'D' && t.pos === 'def', extra: {} };
    a.atkN++; a.atkT.push(t === 'D' ? 'D' : t.uid + ':' + t.ep); a.f.attd = this.turn; this.p[p].f.attacked = (this.p[p].f.attacked || []).concat(this.name(a));
    this.log(`${this.N(a)} tấn công ${t === 'D' ? 'trực tiếp' : t.up ? this.N(t) : 'quái thú úp'}.`, { k: 'attack', a: a.uid, t: t === 'D' ? 0 : t.uid, id: a.id });
    this.emit({ type: 'attack', att: a, tgt: t, p });
    let count = this.mons(o).length;
    for (; ;) {
      yield* this.settle('attack');
      if (B.negated || this.bpEnd || a.loc !== 'mz' || a.ep !== B.aep || !a.up || a.ctrl !== p || (a.pos !== 'atk' && !(a.id === 'elemental-hero-rampart-blaster' && B.t === 'D'))) { this.att = null; return; }
      const n = this.mons(o).length, tt = B.t, bad = tt === 'D' ? n !== count : (tt.loc !== 'mz' || tt.ep !== B.tep || tt.ctrl !== o || n !== count);
      if (!bad) break; count = n;
      a.atkN = Math.max(a.atkN, 1);
      const r = yield* this.chooseTarget(a, true); if (!r || r === 'stop') { this.log(`${this.N(a)} ngừng tấn công.`); this.att = null; return; }
      B.t = r; B.tep = r === 'D' ? 0 : r.ep; a.atkT[a.atkT.length - 1] = r === 'D' ? 'D' : r.uid + ':' + r.ep; this.log(`${this.N(a)} chuyển sang tấn công ${r === 'D' ? 'trực tiếp' : r.up ? this.N(r) : 'quái thú úp'}.`, { k: 'attack', a: a.uid, t: r === 'D' ? 0 : r.uid, id: a.id });
    }
    yield* this.damageStep(B);
    this.dmg = null; this.expire('eds');
    if (B.chain2) yield* this.secondAttack(B);
    this.att = null;
  }
  *secondAttack(B) { const x = B.chain2, a = B.a; if (this.bpEnd || a.loc !== 'mz' || x.c.loc !== 'mz' || x.c.ep !== x.ep || a.pos !== 'atk') return;
    this.log(`${this.N(a)} tấn công lần thứ hai.`); a.f.forceT = x; a.atkN = Math.max(0, a.atkN - 1); this.att = null; yield* this.attackOn(a, x.c); }
  *attackOn(a, t) { const f = this.attackTargets; this.attackTargets = c => c === a ? [t].filter(z => z.loc === 'mz') : f.call(this, c); try { yield* this.attack(a); } finally { this.attackTargets = f; } }
  fighting(B) { return B.a.loc === 'mz' && B.a.ep === B.aep && (B.t === 'D' || (B.t.loc === 'mz' && B.t.ep === B.tep)); }
  battleSafe(c, foe, B) { // cannot be destroyed by battle
    const p = c.ctrl, act = this.active(c);
    if (this.p[p].f.waboku || B.safe === p) return true;
    if (c.f.tempest && c.f.tempest.some(x => x.c.loc === 'mz' && x.c.ep === x.ep && this.active(x.c))) return true;
    if (act) {
      if (c.id === 'blackwing-armor-master') return true;
      if (c.id === 'sonic-chick' && foe && B.vals.get(foe) >= 1900) return true;
      if (c.id === 'strong-wind-dragon' && foe && this.atk(foe) === this.atk(c)) return true;
      if (c.id === 'dark-resonator' && c.used.res !== this.turn) { c.used.res = this.turn; this.log(`${this.N(c)} không bị phá hủy lần đầu trong lượt này.`); return true; }
    }
    if (this.set(c, 'Blackwing') && c.up && this.tp !== p && this.p[p].f.silver !== true && this.activeOn(p, 'blackwing-silverwind-the-ascendant').length) { this.p[p].f.silver = true; this.log(`Quái thú "Blackwing" đầu tiên trong lượt này không bị phá hủy bởi chiến đấu.`); return true; }
    return false;
  }
  *damageStep(B) {
    const { a } = B, p = a.ctrl, o = 1 - p; let t = B.t;
    this.dmg = 'start'; this.emit({ type: 'dmgStart', att: a, tgt: t }); yield* this.settle('dmg');
    if (!this.fighting(B)) return yield* this.dmgFinish(B);
    this.dmg = 'before';
    if (t !== 'D' && !t.up) { t.up = true; B.flipped = true; this.log(`${this.N(t)} được lật ngửa.`, { k: 'flip', uid: t.uid }); }
    yield* this.settle('dmg');
    if (!this.fighting(B)) return yield* this.dmgFinish(B);
    this.dmg = 'calc'; B.vals = new Map(); yield* this.settle('dmg');
    if (!this.fighting(B)) return yield* this.dmgFinish(B);
    // damage calculation
    let av = this.atk(a), tv = t === 'D' ? 0 : t.pos === 'atk' ? this.atk(t) : this.dfn(t);
    if (a.id === 'cyber-dragon-zwei' && this.active(a) && t !== 'D') av += 300;
    if (a.id === 'blackwing-armed-wing' && this.active(a) && t !== 'D' && t.pos === 'def') av += 500;
    if (a.id === 'elemental-hero-rampart-blaster' && a.pos === 'def') av = Math.floor(av / 2);
    if (t !== 'D' && this.set(a, 'Elemental HERO') && [0, 1].some(q => this.p[q].fz && this.p[q].fz.id === 'skyscraper' && this.active(this.p[q].fz)) && this.atk(t) > av) av += 1000;
    for (const m of [a, t]) if (m !== 'D' && m.f.nitro === this.turn && this.active(m)) { if (m === a) av += 1000; else if (t.pos === 'atk') tv += 1000; m.f.nitro = 0; }
    B.vals.set(a, av); if (t !== 'D') B.vals.set(t, t.pos === 'atk' ? tv : this.atk(t));
    B.av = av; B.tv = tv; let dead = [];
    const noDmg = [a, t].some(m => m !== 'D' && m.id === 'blackwing-armor-master' && this.active(m));
    this.log(t === 'D' ? `${this.N(a)}: ${av} ATK tấn công trực tiếp.` : `${this.N(a)} ${av} ATK đấu ${this.N(t)} ${tv} ${t.pos === 'atk' ? 'ATK' : 'DEF'}.`, { k: 'calc' });
    const armor = m => m !== 'D' && m.id === 'blackwing-armor-master' && this.active(m);
    const hit = (pl, n) => { if ((pl === p && armor(a)) || (pl === o && armor(t))) return; this.damage(pl, n, null, 'battle', { att: a, tgt: t }); };
    let dmgTo = null;
    if (t === 'D') dmgTo = [o, av];
    else if (t.pos === 'atk') {
      if (av > tv) { dead.push([t, a]); dmgTo = [o, av - tv]; }
      else if (av < tv) { dead.push([a, t]); dmgTo = [p, tv - av]; }
      else if (av > 0) dead.push([t, a], [a, t]);
    } else {
      if (av > tv) { dead.push([t, a]); if (this.pierces(a)) dmgTo = [o, av - tv]; }
      else if (av < tv) dmgTo = [p, tv - av];
    }
    dead = dead.filter(([c, foe]) => !this.battleSafe(c, foe, B)); B.dead = dead; for (const [c] of dead) c.bd = true;
    if (dmgTo) hit(dmgTo[0], dmgTo[1]);
    B.done = true; B.tDef = t !== 'D' && t.pos === 'def';
    this.dmg = 'after'; if (B.flipped && t.loc === 'mz') this.emit({ type: 'flip', card: t });
    this.emit({ type: 'afterCalc', att: a, tgt: t, B }); yield* this.settle('dmg');
    yield* this.dmgFinish(B);
  }
  pierces(a) { return this.active(a) && !!a.def.pierce; }
  *dmgFinish(B) {
    this.dmg = 'end'; const { a, t } = B;
    if (B.dead) {
      const L = B.dead.filter(([c]) => c.loc === 'mz' && c.bd); for (const [c] of L) c.bd = false;
      if (L.length) {
        this.log(`${L.map(([c]) => this.N(c)).join(', ')} bị phá hủy trong chiến đấu.`, { k: 'destroy', ids: L.map(([c]) => c.uid) });
        const kills = L.map(([c, k]) => ({ c, k, kep: k.ep, ctrl: c.ctrl, kc: k.ctrl, atk: this.atk(c) }));
        this.sendDestroyed(L.map(x => x[0]), 'gy', 'battle');
        for (const x of kills) if (x.k.loc === 'mz' && x.k.ep === x.kep) this.emit({ type: 'kill', killer: x.k, victim: x.c, toGy: x.c.loc === 'gy', B });
      }
    }
    if (a.loc === 'mz' && a.ep === B.aep && B.done) {
      if (a.id === 'spear-dragon' && this.active(a) && a.pos === 'atk') { a.pos = 'def'; this.log(`${this.N(a)} chuyển sang Thế thủ.`); }
      if (a.id === 'twin-sword-marauder' && this.active(a) && B.tDef && a.f.twin !== this.turn) { a.f.twin = this.turn; a.f.extraAtk = this.turn; }
      if (t !== 'D') this.emit({ type: 'dmgEnd', att: a, tgt: t, B });
    }
    yield* this.settle('dmg');
    for (const c of this.allMons()) c.bd = false;
  }

  // ---------- end phase ----------
  expire(u) { for (const c of this.allMons()) c.mods = c.mods.filter(m => m.until !== u); }
  *endPhase() {
    const p = this.tp; this.setPhase('EP');
    this.emit({ type: 'phase', ph: 'EP', p });
    const D = this.delayed.filter(x => x.when === 'ep' && x.turn === this.turn); this.delayed = this.delayed.filter(x => !D.includes(x));
    yield* this.settle('ep');
    for (const x of D) yield* x.run(this);
    yield* this.settle('ep');
    for (const s of this.sts(1 - p)) if (s.id === 'swords-of-revealing-light' && s.up && s.f.stay) { s.f.n = (s.f.n || 0) + 1; if (s.f.n >= 3) this.destroyRule([s]); }
    yield* this.settle('ep');
    const h = this.p[p].hand; if (h.length > 6) {
      const n = h.length - 6, cs = yield* this.pick(p, h.slice(), n, n, `Tay tối đa 6 lá: chọn ${n} lá để bỏ`, { why: 'limit' });
      this.log(`${this.P(p)} bỏ ${cs.map(c => this.N(c)).join(', ')} vì quá 6 lá trên tay.`); this.send(cs, 'gy', 'rule'); yield* this.settle('ep');
    }
    for (const c of this.allMons()) { c.mods = c.mods.filter(m => m.until !== 'eot'); if (c.f.nameAs) delete c.f.nameAs; delete c.f.attd; }
  }
}
