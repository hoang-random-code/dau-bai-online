// Runs a match. The host's page owns the engine; every seat only receives its own view.
import { Duel } from './engine.js'; import { AI } from './ai.js'; import { DECKS } from './decks.js'; import { buildView, worthAsking } from './view.js'; import { Link, randId } from './net.js';
const deckOf = id => DECKS.find(d => d.id === id) || DECKS[0];
const clean = s => String(s || '').replace(/[{}\[\]<>]/g, '').slice(0, 16);

export class Match {
  // seats: [{kind:'local'|'remote'|'ai', name, deck, ready, mode}]
  constructor({ seats, onChange, speed = 750, save }) { Object.assign(this, { seats, onChange, speed, save, st: 'lobby', v: Date.now(), score: [0, 0], first: null, firstDraw: true, spect: [], answers: [], q: null, d: null }); }
  bump() { this.v++; if (this.save) this.save(this.dump()); this.onChange(); }
  dump() { return { st: this.st, seats: this.seats.map(s => ({ ...s, on: undefined, pub: undefined })), score: this.score, first: this.first, firstDraw: this.firstDraw, cfg: this.cfg || null, answers: this.answers, quit: this.quit ?? null }; }
  static restore(o, args) {
    const m = new Match({ ...args, seats: o.seats }); Object.assign(m, { score: o.score, first: o.first, firstDraw: o.firstDraw, cfg: o.cfg, quit: o.quit });
    if (o.cfg && o.st !== 'lobby') { m.build(); m.st = 'duel'; m.answers = []; let bad = false; for (const a of o.answers) { if (m.r.done) break; try { m.r = m.g.next(a); m.answers.push(a); } catch (e) { bad = true; break; } } if (bad) { m.st = 'lobby'; m.d = null; } else { m.q = m.r.done ? null : m.r.value; if (m.r.done || o.quit != null) { m.st = 'over'; if (o.quit != null) m.d.over = { winner: 1 - o.quit, why: 'quit' }; } } }
    return m;
  }
  canStart() { return this.seats.every(s => s && s.deck && s.ready); }
  start() {
    if (this.first === null) this.first = crypto.getRandomValues(new Uint8Array(1))[0] & 1;
    else if (this.d && this.d.over && this.d.over.winner >= 0) this.first = 1 - this.d.over.winner; // the loser goes first
    this.cfg = { decks: this.seats.map(s => s.deck), seed: randId(18), first: this.first, firstDraw: this.firstDraw }; this.answers = []; this.quit = null; this.build(); this.st = 'duel'; this.pump();
  }
  build() { const c = this.cfg; this.d = new Duel({ decks: c.decks.map(deckOf), seed: c.seed, first: c.first, firstDraw: c.firstDraw }); this.ai = this.seats.map((s, i) => s.kind === 'ai' ? new AI(i) : null); this.g = this.d.run(); this.r = this.g.next(); this.q = this.r.value; }
  feed(a) { this.answers.push(a); this.r = this.g.next(a); this.q = this.r.done ? null : this.r.value; }
  pump() {
    clearTimeout(this.tm);
    for (let i = 0; i < 5000; i++) {
      if (!this.q) { if (this.st === 'duel') { this.st = 'over'; const w = this.d.over.winner; if (w >= 0) this.score[w]++; this.seats.forEach(s => { s.ready = s.kind === 'ai'; }); } break; }
      const s = this.seats[this.q.p];
      if (s.kind === 'ai') { const quiet = this.q.type === 'chain' || this.q.type === 'trig'; const a = this.ai[this.q.p].answer(this.d, this.q); if (quiet && a === -1) { this.feed(a); continue; } this.tm = setTimeout(() => { if (this.q) { this.feed(a); this.pump(); } }, this.speed); break; }
      if (this.q.type === 'chain' && (s.mode === 'off' || (s.mode !== 'all' && !worthAsking(this.d, this.q)))) { this.feed(-1); continue; }
      break;
    }
    this.bump();
  }
  answer(p, n, a) { if (this.st !== 'duel' || !this.q || this.q.p !== p || n !== this.answers.length) return false; if (!this.d.okAnswer(this.q, a)) return false; this.feed(a); this.pump(); return true; }
  surrender(p) { if (this.st !== 'duel') return; clearTimeout(this.tm); this.quit = p; this.d.over = { winner: 1 - p, why: 'quit' }; this.d.log(`{${p}} đầu hàng. {${1 - p}} thắng trận!`, { k: 'over' }); this.q = null; this.st = 'over'; this.score[1 - p]++; this.seats.forEach(s => { s.ready = s.kind === 'ai'; }); this.bump(); }
  snap(seat) {
    return { v: this.v, st: this.st, you: seat, score: this.score, firstDraw: this.firstDraw, seats: this.seats.map(s => s ? { name: s.name, deck: seat === this.seats.indexOf(s) || this.st !== 'lobby' ? s.deck : s.deck ? 'chosen' : null, ready: !!s.ready, on: s.kind === 'remote' ? !!s.on : true, kind: s.kind, mode: s.mode || 'auto' } : null), rq: this.answers.length, view: this.d && this.st !== 'lobby' ? buildView(this.d, seat, this.st === 'duel' ? this.q : null) : null };
  }
  setSeat(p, o) { const s = this.seats[p]; if (!s) return; if ('mode' in o && ['auto', 'all', 'off'].includes(o.mode)) s.mode = o.mode; if ('name' in o) s.name = clean(o.name) || s.name; if (this.st !== 'duel') { if (o.deck && DECKS.some(d => d.id === o.deck)) s.deck = o.deck; if ('ready' in o) s.ready = !!o.ready && !!s.deck; if (this.canStart()) return this.start(); } this.bump(); }
}

// Host side of an online room
export class HostRoom {
  constructor({ room, key, name, saved, relays, onChange, store }) {
    this.room = room; this.key = key; this.onUI = onChange;
    const args = { onChange: () => this.push(), save: o => store && store({ room, key, m: o, t: Date.now() }) };
    this.m = saved ? Match.restore(saved, args) : new Match({ ...args, seats: [{ kind: 'local', name: clean(name) || 'Chủ phòng', deck: null, mode: 'auto' }, null] });
    this.guests = new Map(); // id -> {pub, seat, last, sent}
    this.link = new Link({ room, key, side: 'h', id: 'H', relays, onMsg: (m, f, ord) => this.msg(m, f, ord), onStatus: n => { this.up = n; this.onUI(); } });
    this.iv = setInterval(() => this.tick(), 1000); this.nt = 0; if (saved) this.m.bump();
  }
  tick() { const now = Date.now(); let ch = false; for (const g of this.guests.values()) { const s = g.seat >= 0 ? this.m.seats[g.seat] : null, on = now - g.last < 14000; if (s && s.id === g.id && s.on !== on) { s.on = on; ch = true; } } if (ch) return this.m.bump();
    for (const g of this.guests.values()) if (g.v !== this.m.v && now - g.sent > 1200 && now - g.last < 14000) this.to(g); // not confirmed yet: send again
    if (++this.nt % 5 === 0) this.link.send({ t: 'beat', v: this.m.v }); }
  msg(m, f, ord) {
    let g = this.guests.get(f); if (!g) { if (!m.pub || this.guests.size > 12) return; this.guests.set(f, g = { id: f, last: 0, seat: this.m.seats[1] && this.m.seats[1].id === f ? 1 : -1 }); } if (m.pub) g.pub = m.pub; g.last = Date.now();
    const M = this.m, S = M.seats;
    if (m.t === 'hello') {
      let s = S[1];
      if (!s) { S[1] = { kind: 'remote', id: f, name: clean(m.name) || 'Bạn', deck: null, mode: 'auto', on: true }; g.seat = 1; M.bump(); return; }
      if (s.id === f) { g.seat = 1; const ch = !s.on; s.on = true; if (ch) return M.bump(); } else g.seat = -1; return this.to(g);
    }
    if (g.seat === 1) { const s = S[1]; if (!s.on) { s.on = true; M.bump(); } }
    if (m.t === 'ping') { g.v = m.v; if (m.v !== M.v && Date.now() - (g.sent || 0) > 700) this.to(g); return; }
    if (g.seat !== 1) return;
    if (m.t === 'ans') { if (!M.answer(1, m.q, m.a)) this.to(g); }
    else if (m.t === 'seat') M.setSeat(1, m.o || {}); else if (m.t === 'quit') M.surrender(1);
    else if (m.t === 'leave') { if (M.st !== 'duel') { S[1] = null; g.seat = -1; M.st = 'lobby'; M.bump(); } }
    else if (m.t === 'say') this.say(1, m.s);
  }
  say(p, s) { s = String(s).slice(0, 80); this.onSay && this.onSay(p, s); this.link.send({ t: 'say', p, s }); }
  to(g) { g.sent = Date.now(); if (g.pub) this.link.send({ t: 'snap' }, g.id, this.m.snap(g.seat), g.pub); }
  push() { if (!this.guests) return; for (const g of this.guests.values()) if (Date.now() - g.last < 60000) this.to(g); this.onUI(); }
  snap() { return this.m.snap(0); }
  answer(q, a) { this.m.answer(0, q, a); } seat(o) { this.m.setSeat(0, o); } quit() { this.m.surrender(0); }
  kickGuest() { const M = this.m; if (M.st === 'duel') return; M.seats[1] = null; M.st = 'lobby'; for (const g of this.guests.values()) g.seat = -1; M.bump(); }
  wake() { this.link.kick(); setTimeout(() => this.push(), 600); }
  close() { clearInterval(this.iv); clearTimeout(this.m.tm); this.link.close(); }
}
export class GuestRoom {
  constructor({ room, key, name, id, relays, onChange }) {
    this.name = name; this.onUI = onChange; this.s = null; this.last = 0; this.pend = null; this.order = {};
    this.link = new Link({ room, key, side: 'g', id, relays, onMsg: (m, f, ord) => this.msg(m, f, ord), onStatus: n => { this.up = n; if (n) this.beat(); this.onUI(); } });
    this.iv = setInterval(() => { this.k = (this.k || 0) + 1; if (this.pend && Date.now() - this.pend.t > 1200) { this.pend.t = Date.now(); this.link.send(this.pend.m); } if (this.k % 6 === 0) this.beat(); }, 500);
  }
  async beat() { await this.link.ready; if (!this.link.up()) return; const alive = Date.now() - this.last < 12000; if (!this.s || !alive) this.link.send({ t: 'hello', name: this.name, pub: this.link.pub }); else this.link.send({ t: 'ping', v: this.s.v, pub: this.link.pub }); if (this.on !== alive) { this.on = alive; this.onUI(); } }
  msg(m, f, ord) {
    if (f !== 'H') return; this.last = Date.now(); if (!this.on) { this.on = true; this.onUI(); }
    if (m.t === 'say') { this.onSay && this.onSay(m.p, m.s); return; }
    if (m.t === 'beat') { if (!this.s || m.v !== this.s.v) this.link.send({ t: 'ping', v: this.s ? this.s.v : 0, pub: this.link.pub }); return; }
    if (m.t === 'snap' && m.sec) { const b = ord.split(':')[0]; if (this.boot === b && this.lastOrd && ord <= this.lastOrd) return; this.boot = b; this.lastOrd = ord; this.s = m.sec; if (this.pend && (this.s.rq !== this.pend.m.q || this.s.st !== 'duel')) this.pend = null; this.link.send({ t: 'ping', v: this.s.v }); this.onUI(); }
  }
  snap() { return this.s; }
  answer(q, a) { this.pend = { t: Date.now(), m: { t: 'ans', q, a } }; this.link.send(this.pend.m); }
  seat(o) { if (o.name) this.name = o.name; this.link.send({ t: 'seat', o }); } quit() { this.link.send({ t: 'quit' }); } say(s) { this.link.send({ t: 'say', s }); }
  wake() { this.link.kick(); setTimeout(() => this.beat(), 500); } leave() { this.link.send({ t: 'leave' }); }
  close() { clearInterval(this.iv); this.link.close(); }
}
export class SoloRoom {
  constructor({ name, saved, onChange, store }) { const args = { onChange: () => { if (this.m) this.onUI(); }, save: o => store && store({ solo: 1, m: o, t: Date.now() }) }; this.onUI = onChange; this.solo = true;
    this.m = saved ? Match.restore(saved, args) : new Match({ ...args, seats: [{ kind: 'local', name: clean(name) || 'Bạn', deck: null, mode: 'auto' }, { kind: 'ai', name: 'Máy', deck: null, ready: true, mode: 'auto' }] }); if (saved && this.m.st === 'duel') setTimeout(() => this.m.pump(), 50); }
  snap() { return this.m.snap(0); } answer(q, a) { this.m.answer(0, q, a); } seat(o) { this.m.setSeat(0, o); } foe(o) { Object.assign(this.m.seats[1], o); this.m.bump(); } quit() { this.m.surrender(0); } wake() { } close() { clearTimeout(this.m.tm); }
}
