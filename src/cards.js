// Card definitions. Data comes from pool.json (generated into data.js); the behaviour is written here.
import { DATA } from './data.js';

export const CARDS = {};
for (const x of DATA) CARDS[x.id] = { ...x, eff: null };
const C = (id, o) => { if (!CARDS[id]) throw new Error('unknown card ' + id); Object.assign(CARDS[id], o); };
const act = o => ({ k: 'act', ...o }), ign = o => ({ k: 'ign', ...o }), quick = o => ({ k: 'quick', ...o }), trig = (on, o) => ({ k: 'trig', on, ...o }), flip = o => ({ k: 'flip', ...o });
const once = 't';

// ---- shared conditions and actions ----
const BEWD = 'Blue-Eyes White Dragon', DM = 'Dark Magician', REBD = 'Red-Eyes Black Dragon', CYD = 'Cyber Dragon';
const has = (d, p, n) => d.mons(p).some(c => c.up && d.isName(c, n));
const isM = c => c.def.kind === 'monster', isST = c => c.def.kind !== 'monster';
const self = (d, c, p, ev) => ev.cards ? ev.cards.includes(c) : ev.card === c;
const oppAtk = (d, c, p, ev) => ev.type === 'attack' && ev.p !== p && ev.att.loc === 'mz';
const byBattle = (d, c, p, ev) => ev.card === c && ev.by === 'battle' && ev.to === 'gy';
const space = (d, p) => d.freeM(p) > 0 && d.canSummon(p);
const inDeck = (d, p, f) => d.p[p].deck.some(c => f(d, c));
const destroyT = { res: function* (d, c, p, L) { d.destroy(d.live(L), c); }, destroys: true };
const drawN = n => function* (d, c, p) { d.draw(p, n, c); };
const attTarget = { z: 'op', f: (d, x) => d.evs.some(v => v.type === 'attack' && v.att === x), msg: 'Quái thú đang tấn công' };
const negAct = function* (d, c, p, L) { const i = d.chain.indexOf(L), T = L.nt || d.chain[i - 1]; if (!T) return; T.negated = true; d.log(`${d.N(c)} vô hiệu việc kích hoạt ${d.N(T.c)}.`); if (d.onField(T.c) && T.c.ep === T.ep) d.destroy([T.c], c); };
const markNeg = function* (d, c, p, L) { L.nt = d.chain[d.chain.length - 1]; };
const ssDeckBattle = (f, pos, msg) => trig('destroyed', { o: true, when: true, loc: 'gy', if: byBattle, can: (d, c, p) => space(d, p) && inDeck(d, p, (d, x) => isM(x) && f(d, x) && d.canSS(p, x)),
  res: function* (d, c, p) { yield* fromDeck(d, p, f, pos, msg, c); } });
function* fromDeck(d, p, f, pos, msg, src, extra = {}) {
  if (!d.freeM(p)) return null; const L = d.uniq(d.p[p].deck.filter(x => isM(x) && f(d, x) && d.canSS(p, x))); if (!L.length) { d.shuffle(p); return null; }
  const [x] = yield* d.pick(p, L, 1, 1, msg, { show: true, why: 'ssdeck', src }); const r = yield* d.ss(p, [{ c: x, pos, ...extra }]); d.shuffle(p); return r[0];
}
function* ssOne(d, p, x, pos = 'ask', o = {}) { if (!x || !d.freeM(p)) return null; const r = yield* d.ss(p, [{ c: x, pos, ...o }]); return r[0] || null; }
const nsSelf = (d, c, p, ev) => ev.normal && ev.cards.includes(c);
const anySum = (d, c, p, ev) => ev.cards.includes(c);
const proc = (can, run) => ({ can: (d, c, p) => d.freeM(p) > 0 && can(d, c, p), run: run || function* (d, c, p) { yield* d.ss(p, [{ c, pos: 'ask' }], { how: 'proc' }); } });
const tribCost = function* (d, c) { d.tribute([c], 'cost'); };
const noneMine = (d, p) => d.mons(p).length === 0 && d.mons(1 - p).length > 0;
const tunerLv = null;

// ================= Blue-Eyes =================
C('kaibaman', { eff: [ign({ label: `Tribute để gọi ${BEWD}`, can: (d, c, p) => d.canSummon(p) && d.p[p].hand.some(x => d.isName(x, BEWD)), cost: tribCost,
  res: function* (d, c, p) { const x = d.p[p].hand.find(x => d.isName(x, BEWD)); yield* ssOne(d, p, x); } })] });
C('lord-of-d', { effect: true });
C('the-white-stone-of-legend', { eff: [trig('gy', { loc: 'gy', if: (d, c, p, ev) => ev.card === c, can: (d, c, p) => inDeck(d, p, (d, x) => d.isName(x, BEWD)), res: function* (d, c, p) { yield* d.search(p, x => d.isName(x, BEWD), `Lấy "${BEWD}"`, c); } })] });
C('kaiser-sea-horse', { trib2: 'LIGHT', effect: true });
C('paladin-of-white-dragon', { eff: [
  trig('dmgStart', { if: (d, c, p, ev) => ev.att === c && ev.tgt !== 'D' && !ev.tgt.up, destroys: true, res: function* (d, c, p, L) { const t = L.ev.tgt; if (t.loc === 'mz' && !t.up) d.destroy([t], c); } }),
  ign({ label: `Tribute để gọi ${BEWD}`, can: (d, c, p) => d.canSummon(p) && !(d.p[p].f.attacked || []).includes(BEWD) && [...d.p[p].hand, ...d.p[p].deck].some(x => d.isName(x, BEWD)), cost: function* (d, c, p) { d.tribute([c], 'cost'); (d.p[p].f.noAtkName ||= []).push(BEWD); },
    res: function* (d, c, p) { const L = d.uniq([...d.p[p].hand, ...d.p[p].deck].filter(x => d.isName(x, BEWD))); if (!L.length) return; const [x] = yield* d.pick(p, L, 1, 1, 'Từ tay hoặc từ Deck', { why: 'ssdeck' }); const k = x.loc === 'deck'; yield* ssOne(d, p, x); if (k) d.shuffle(p); } })] });
const ritPool = (d, p, m) => [...d.p[p].hand.filter(x => isM(x) && x !== m), ...d.mons(p)];
const ritOk = (d, p, m, need) => { const L = ritPool(d, p, m); if (!d.freeM(p)) { return L.some(x => x.loc === 'mz') && L.reduce((s, x) => s + d.lvl(x), 0) >= need; } return L.reduce((s, x) => s + d.lvl(x), 0) >= need; };
C('white-dragon-ritual', { eff: [act({ can: (d, c, p) => d.canSummon(p) && d.p[p].hand.some(m => m.id === 'paladin-of-white-dragon' && ritOk(d, p, m, 4)),
  res: function* (d, c, p) {
    const m = d.p[p].hand.find(m => m.id === 'paladin-of-white-dragon' && ritOk(d, p, m, 4)); if (!m) return; let need = 4; const got = [];
    while (need > 0) { let L = ritPool(d, p, m).filter(x => !got.includes(x)); if (!d.freeM(p) && !got.some(x => x.loc === 'mz')) { const F = L.filter(x => x.loc === 'mz'); if (F.length) L = F; }
      const [x] = yield* d.pick(p, L, 1, 1, `Chọn quái thú để Tribute (còn thiếu ${need} Cấp)`, { why: 'tribute', src: m }); got.push(x); need -= d.lvl(x); }
    d.tribute(got, 'ritual'); yield* d.ss(p, [{ c: m, pos: 'ask' }], { how: 'ritual' });
  } })] });
C('the-flute-of-summoning-dragon', { eff: [act({ can: (d, c, p) => space(d, p) && d.allMons().some(x => x.up && x.id === 'lord-of-d') && d.p[p].hand.some(x => isM(x) && x.def.race === 'Dragon' && d.canSS(p, x)),
  res: function* (d, c, p) { if (!d.allMons().some(x => x.up && x.id === 'lord-of-d')) return; const L = d.p[p].hand.filter(x => isM(x) && x.def.race === 'Dragon' && d.canSS(p, x)); const n = Math.min(2, d.freeM(p)); if (!L.length || !n) return;
    const s = yield* d.pick(p, L, 1, n, 'Chọn tối đa 2 quái thú Dragon trên tay', { why: 'ssmany', show: true }); yield* d.ss(p, s.map(c => ({ c, pos: 'ask' }))); } })] });
C('polymerization', { eff: [act({ can: (d, c, p) => d.fusions(p, { from: ['hand', 'field'] }).length > 0, res: function* (d, c, p) { yield* d.fusion(p, { from: ['hand', 'field'] }); } })] });
C('burst-stream-of-destruction', { eff: [act({ destroys: true, can: (d, c, p) => has(d, p, BEWD) && d.mons(1 - p).length > 0 && !(d.p[p].f.attacked || []).includes(BEWD), cost: function* (d, c, p) { (d.p[p].f.noAtkName ||= []).push(BEWD); }, res: function* (d, c, p) { d.destroy(d.mons(1 - p), c); } })] });
C('trade-in', { eff: [act({ can: (d, c, p) => d.p[p].hand.some(x => x !== c && isM(x) && d.lvl(x) === 8) && d.p[p].deck.length >= 2, cost: function* (d, c, p) { yield* d.discard(p, 1, 'Bỏ 1 quái thú Cấp 8', x => x !== c && isM(x) && d.lvl(x) === 8); }, res: drawN(2) })] });
C('cards-of-consonance', { eff: [act({ can: (d, c, p) => d.p[p].hand.some(x => x.def.tuner && x.def.race === 'Dragon' && x.def.atk <= 1000) && d.p[p].deck.length >= 2, cost: function* (d, c, p) { yield* d.discard(p, 1, 'Bỏ 1 Tuner Dragon có ATK từ 1000 trở xuống', x => x.def.tuner && x.def.race === 'Dragon' && x.def.atk <= 1000); }, res: drawN(2) })] });
C('blue-eyes-ultimate-dragon', { mats: [BEWD, BEWD, BEWD] });

// ================= Dark Magician =================
C('dark-magician-girl', { effect: true, selfAtk: d => 300 * [0, 1].reduce((s, q) => s + d.p[q].gy.filter(x => d.isName(x, DM) || d.isName(x, 'Magician of Black Chaos')).length, 0) });
C('skilled-dark-magician', { eff: [ign({ label: `Tribute với 3 Spell Counter để gọi ${DM}`, can: (d, c, p) => (c.ct.spell || 0) >= 3 && d.canSummon(p) && [...d.p[p].hand, ...d.p[p].deck, ...d.p[p].gy].some(x => d.isName(x, DM) && x.loc !== 'none'), cost: tribCost,
  res: function* (d, c, p) { const L = d.uniq([...d.p[p].hand, ...d.p[p].deck, ...d.p[p].gy].filter(x => d.isName(x, DM))); if (!L.length) return; const [x] = yield* d.pick(p, L, 1, 1, `Chọn "${DM}"`, { why: 'ssdeck', show: true }); const k = x.loc === 'deck'; yield* ssOne(d, p, x); if (k) d.shuffle(p); } })] });
C('magicians-valkyria', { effect: true });
C('breaker-the-magical-warrior', { selfAtk: (d, c) => 300 * (c.ct.spell || 0), eff: [trig('summon', { if: nsSelf, res: function* (d, c, p) { if (c.loc === 'mz' && c.up) c.ct.spell = 1; } }),
  ign({ label: 'Gỡ Spell Counter, phá hủy 1 Spell/Trap', can: (d, c) => c.ct.spell > 0, cost: function* (d, c) { c.ct.spell--; }, t: { z: 'st', msg: 'Chọn 1 Spell/Trap để phá hủy' }, ...destroyT })] });
const canCounter = (d, x) => x.up && ((x.id === 'skilled-dark-magician' && (x.ct.spell || 0) < 3) || (x.id === 'breaker-the-magical-warrior' && !(x.ct.spell > 0)));
C('apprentice-magician', { eff: [trig('summon', { if: anySum, t: { z: 'any', f: canCounter, msg: 'Đặt 1 Spell Counter lên' }, res: function* (d, c, p, L) { const x = d.one(L); if (x && canCounter(d, x)) x.ct.spell = (x.ct.spell || 0) + 1; } }),
  trig('destroyed', { o: true, loc: 'gy', if: (d, c, p, ev) => ev.card === c && ev.by === 'battle', can: (d, c, p) => space(d, p) && inDeck(d, p, (d, x) => isM(x) && x.def.race === 'Spellcaster' && x.def.level <= 2 && d.canSS(p, x)), res: function* (d, c, p) { yield* fromDeck(d, p, (d, x) => x.def.race === 'Spellcaster' && x.def.level <= 2, 'fd', 'Chọn quái thú Spellcaster Cấp 2 trở xuống', c); } })] });
C('magician-of-faith', { tuner: false, eff: [flip({ t: { z: 'mygy', f: (d, x) => x.def.kind === 'spell', msg: 'Chọn 1 Spell trong Mộ' }, res: function* (d, c, p, L) { const x = d.one(L); if (x && x.loc === 'gy') d.toHand([x], c); } })] });
C('old-vindictive-magician', { tuner: false, eff: [flip({ t: { z: 'op', msg: 'Chọn quái thú để phá hủy' }, ...destroyT })] });
C('buster-blader', { effect: true, selfAtk: (d, c) => 500 * (d.mons(1 - c.ctrl).filter(x => x.up && x.def.race === 'Dragon').length + d.p[1 - c.ctrl].gy.filter(x => x.def.race === 'Dragon').length) });
C('dark-magic-attack', { eff: [act({ destroys: true, can: (d, c, p) => has(d, p, DM) && d.sts(1 - p).length > 0, res: function* (d, c, p) { d.destroy(d.sts(1 - p), c); } })] });
C('thousand-knives', { eff: [act({ can: (d, c, p) => has(d, p, DM), t: { z: 'op', msg: 'Chọn quái thú để phá hủy' }, ...destroyT })] });
C('sages-stone', { eff: [act({ can: (d, c, p) => space(d, p) && has(d, p, 'Dark Magician Girl') && [...d.p[p].hand, ...d.p[p].deck].some(x => d.isName(x, DM)), res: function* (d, c, p) { if (!d.freeM(p)) return; const L = d.uniq([...d.p[p].hand, ...d.p[p].deck].filter(x => d.isName(x, DM))); if (!L.length) return; const [x] = yield* d.pick(p, L, 1, 1, 'Từ tay hoặc từ Deck', { why: 'ssdeck' }); const k = x.loc === 'deck'; yield* ssOne(d, p, x); if (k) d.shuffle(p); } })] });
C('magical-dimension', { eff: [act({ can: (d, c, p) => d.canSummon(p) && d.hasUp(p, x => x.def.race === 'Spellcaster') && d.p[p].hand.some(x => isM(x) && x.def.race === 'Spellcaster' && d.canSS(p, x)), t: { z: 'my', msg: 'Chọn quái thú để Tribute' },
  res: function* (d, c, p, L) { const x = d.one(L); if (!x || x.loc !== 'mz') return; d.tribute([x], 'effect'); const H = d.p[p].hand.filter(x => isM(x) && x.def.race === 'Spellcaster' && d.canSS(p, x)); if (!H.length) return; const [m] = yield* d.pick(p, H, 1, 1, 'Chọn Spellcaster trên tay', { why: 'sshand', show: true }); if (!(yield* ssOne(d, p, m))) return;
    const T = d.allMons(); if (T.length && (yield* d.yn(p, 'Phá hủy 1 quái thú trên Sân?', c, 'mdkill'))) { const [k] = yield* d.pick(p, T, 1, 1, 'Chọn quái thú để phá hủy', { why: 'kill', show: true }); d.clock++; d.destroy([k], c); } } })] });
C('dark-magic-curtain', { eff: [act({ can: (d, c, p) => space(d, p) && !d.p[p].f.sums && inDeck(d, p, (d, x) => d.isName(x, DM)), cost: function* (d, c, p) { d.pay(p, Math.ceil(d.p[p].lp / 2)); }, res: function* (d, c, p) { yield* fromDeck(d, p, (d, x) => d.isName(x, DM), 'ask', DM, c); d.p[p].f.noSummon = true; } })] });
C('magic-formula', { eqAtk: 700, eff: [act({ t: { z: 'mz', up: true, f: (d, x) => d.isName(x, DM) || d.isName(x, 'Dark Magician Girl'), msg: 'Chọn quái thú để trang bị' }, res: function* (d, c, p, L) { const x = d.one(L, true); if (x && x.loc === 'mz') c.eq = { c: x, ep: x.ep }; } }),
  trig('gy', { loc: 'gy', if: (d, c, p, ev) => ev.card === c && ['sz'].includes(ev.from), res: function* (d, c, p) { d.heal(p, 1000); } })] });
C('dark-paladin', { mats: [DM, 'Buster Blader'], nomi: true, selfAtk: d => 500 * (d.allMons().filter(x => x.up && x.def.race === 'Dragon').length + [0, 1].reduce((s, q) => s + d.p[q].gy.filter(x => x.def.race === 'Dragon').length, 0)),
  eff: [quick({ label: 'Bỏ 1 lá, vô hiệu Spell', dmg: true, stay: true, neg: (d, c, p, L) => L.card && L.c.def.kind === 'spell', can: (d, c, p) => d.p[p].hand.length > 0, cost: function* (d, c, p) { yield* d.discard(p, 1); }, tgt: markNeg, destroys: true, res: negAct })] });

// ================= Red-Eyes =================
C('black-dragons-chick', { eff: [ign({ label: `Đưa vào Mộ để gọi ${REBD}`, can: (d, c, p) => d.canSummon(p) && d.p[p].hand.some(x => d.isName(x, REBD)), cost: function* (d, c) { d.log(`${d.N(c)} vào Mộ.`); d.send([c], 'gy', 'cost'); }, res: function* (d, c, p) { yield* ssOne(d, p, d.p[p].hand.find(x => d.isName(x, REBD))); } })] });
C('red-eyes-darkness-dragon', { effect: true, nomi: true, selfAtk: (d, c) => 300 * d.p[c.ctrl].gy.filter(x => x.def.race === 'Dragon').length, proc: { can: (d, c, p) => d.mons(p).some(x => d.isName(x, REBD) && x.up), run: function* (d, c, p) { const [x] = yield* d.pick(p, d.mons(p).filter(x => d.isName(x, REBD) && x.up), 1, 1, `Tribute "${REBD}"`, { why: 'tribute' }); d.tribute([x]); yield* d.ss(p, [{ c, pos: 'ask' }], { how: 'proc' }); } } });
C('red-eyes-wyvern', { eff: [trig('phase', { o: true, loc: 'gy', once, if: (d, c, p, ev) => ev.ph === 'EP' && ev.p === p, can: (d, c, p) => !d.p[p].f.ns && space(d, p), cost: function* (d, c, p) { d.banish([c], null, 'cost'); d.p[p].f.noNS = true; }, t: { z: 'mygy', f: (d, x, c, p) => isM(x) && d.set(x, 'Red-Eyes') && d.canSS(p, x), msg: 'Chọn quái thú "Red-Eyes" trong Mộ' }, res: function* (d, c, p, L) { const x = d.one(L); if (x && x.loc === 'gy') yield* ssOne(d, p, x); } })] });
C('black-skull-dragon', { mats: ['Summoned Skull', REBD], also: ['Archfiend'] });
C('summoned-skull', { also: ['Archfiend'] });
C('meteor-black-dragon', { mats: [REBD, 'Meteor Dragon'] });
C('thousand-dragon', { mats: ['Time Wizard', 'Baby Dragon'] });
C('inferno-fire-blast', { eff: [act({ can: (d, c, p) => !(d.p[p].f.attacked || []).includes(REBD), cost: function* (d, c, p) { (d.p[p].f.noAtkName ||= []).push(REBD); }, t: { z: 'my', up: true, f: (d, x) => d.isName(x, REBD), msg: `Chọn "${REBD}"` }, res: function* (d, c, p, L) { const x = d.one(L, true); if (x) d.damage(1 - p, d.origAtk(x), c); } })] });
C('masked-dragon', { eff: [ssDeckBattle((d, x) => x.def.race === 'Dragon' && x.def.atk <= 1500, 'ask', 'Chọn quái thú Dragon có ATK từ 1500 trở xuống')] });
C('time-wizard', { eff: [ign({ once, label: 'Tung đồng xu', destroys: true, res: function* (d, c, p) {
  const k = yield* d.opt(p, 'Đoán đồng xu', ['Sấp', 'Ngửa'], c, 'coin'), r = d.rand() < .5 ? 0 : 1; d.log(`Đồng xu: ${r ? 'Ngửa' : 'Sấp'}, đoán ${k === r ? 'đúng' : 'sai'}.`, { k: 'coin' });
  if (k === r) d.destroy(d.mons(1 - p), c); else { const M = d.mons(p), a = new Map(M.map(x => [x, x.up ? d.atk(x) : 0])); const D = d.destroy(M, c); if (D.length) d.damage(p, D.reduce((s, x) => s + a.get(x), 0) / 2, c); } } })] });
C('stamping-destruction', { eff: [act({ can: (d, c, p) => d.hasUp(p, x => x.def.race === 'Dragon'), t: { z: 'st', msg: 'Chọn 1 Spell/Trap để phá hủy' }, destroys: true, res: function* (d, c, p, L) { const x = d.one(L); if (!x) return; const o = x.ctrl; if (d.destroy([x], c).length) d.damage(o, 500, c); } })] });
C('burst-breath', { eff: [act({ destroys: true, can: (d, c, p) => d.mons(p).some(x => x.up && x.def.race === 'Dragon' && d.allMons().some(y => y !== x && y.up && d.dfn(y) <= d.atk(x))), cost: function* (d, c, p, L) { const M = d.mons(p).filter(x => x.up && x.def.race === 'Dragon'); const [x] = yield* d.pick(p, M, 1, 1, 'Tribute 1 quái thú Dragon', { why: 'bbtrib' }); L.d.a = d.atk(x); d.tribute([x], 'cost'); }, res: function* (d, c, p, L) { d.destroy(d.allMons().filter(x => x.up && d.dfn(x) <= L.d.a), c); } })] });
C('spear-dragon', { pierce: true, effect: true });

// ================= Elemental HERO =================
const EH = 'Elemental HERO';
C('elemental-hero-bubbleman', { proc: proc((d, c, p) => d.p[p].hand.length === 1), eff: [trig('summon', { o: true, when: true, if: anySum, can: (d, c, p) => d.p[p].hand.length === 0 && d.field(p).every(x => x === c) && d.p[p].deck.length >= 2, res: function* (d, c, p) { if (d.p[p].hand.length === 0 && d.field(p).every(x => x === c)) d.draw(p, 2, c); } })] });
C('elemental-hero-wildheart', { immuneTrap: true, effect: true });
C('elemental-hero-bladedge', { pierce: true, effect: true });
C('elemental-hero-stratos', { eff: [
  trig('summon', { o: true, when: true, label: 'Lấy 1 quái thú "HERO"', if: (d, c, p, ev) => (ev.normal || ev.special) && ev.cards.includes(c) && c.f.str !== ev.t, can: (d, c, p) => inDeck(d, p, (d, x) => isM(x) && d.set(x, 'HERO')), cost: function* (d, c, p, L) { c.f.str = L.ev.t; }, res: function* (d, c, p) { yield* d.search(p, x => isM(x) && d.set(x, 'HERO'), 'Chọn 1 quái thú "HERO"', c); } }),
  trig('summon', { o: true, when: true, label: 'Phá hủy Spell/Trap', if: (d, c, p, ev) => (ev.normal || ev.special) && ev.cards.includes(c) && c.f.str !== ev.t, can: (d, c, p) => d.mons(p).some(x => x !== c && x.up && d.set(x, 'HERO')) && d.allSts().length > 0, cost: function* (d, c, p, L) { c.f.str = L.ev.t; }, res: function* (d, c, p) { const n = d.mons(p).filter(x => x !== c && x.up && d.set(x, 'HERO')).length, S = d.allSts(); if (!n || !S.length) return; const s = yield* d.pick(p, S, 1, n, 'Chọn Spell/Trap để phá hủy', { why: 'killst', show: true }); d.destroy(s, c); } })] });
C('elemental-hero-necroshade', { effect: true });
C('winged-kuriboh', { eff: [trig('destroyed', { loc: 'gy', if: (d, c, p, ev) => ev.card === c && ev.to === 'gy', res: function* (d, c, p) { d.p[p].f.noBD = true; d.log(`${d.P(p)} không chịu sát thương chiến đấu trong phần còn lại của lượt.`); } })] });
const killDmg = trig('kill', { if: (d, c, p, ev) => ev.killer === c && ev.toGy, res: function* (d, c, p, L) { const v = L.ev.victim; if (v.loc === 'gy') d.damage(1 - p, v.def.atk, c); } });
const killHeal = trig('kill', { if: (d, c, p, ev) => ev.killer === c && ev.toGy, res: function* (d, c, p, L) { const v = L.ev.victim; if (v.loc === 'gy') d.heal(p, v.def.atk); } });
C('elemental-hero-flame-wingman', { mats: [EH + ' Avian', EH + ' Burstinatrix'], nomi: true, eff: [killDmg] });
C('elemental-hero-thunder-giant', { mats: [EH + ' Sparkman', EH + ' Clayman'], nomi: true, eff: [ign({ once, label: 'Bỏ 1 lá, phá hủy 1 quái thú', can: (d, c, p) => d.p[p].hand.length > 0, cost: function* (d, c, p) { yield* d.discard(p, 1); }, t: { z: 'mz', up: true, f: (d, x, c) => d.origAtk(x) < d.atk(c), msg: 'Chọn quái thú có ATK gốc thấp hơn' }, destroys: true, res: function* (d, c, p, L) { const x = d.one(L, true); if (x) d.destroy([x], c); } })] });
C('elemental-hero-rampart-blaster', { mats: [EH + ' Clayman', EH + ' Burstinatrix'], nomi: true, effect: true });
C('elemental-hero-shining-flare-wingman', { mats: [EH + ' Flame Wingman', EH + ' Sparkman'], nomi: true, selfAtk: (d, c) => 300 * d.p[c.ctrl].gy.filter(x => d.set(x, EH)).length, eff: [killDmg] });
C('elemental-hero-mudballman', { mats: [EH + ' Bubbleman', EH + ' Clayman'], nomi: true });
C('elemental-hero-wildedge', { mats: [EH + ' Wildheart', EH + ' Bladedge'], nomi: true, effect: true });
C('elemental-hero-steam-healer', { mats: [EH + ' Burstinatrix', EH + ' Bubbleman'], nomi: true, eff: [killHeal] });
C('elemental-hero-tempest', { mats: [EH + ' Avian', EH + ' Sparkman', EH + ' Bubbleman'], nomi: true, eff: [ign({ label: 'Đưa 1 lá vào Mộ để bảo vệ 1 quái thú', can: (d, c, p) => d.field(p).some(x => x !== c) , cost: function* (d, c, p) { const [x] = yield* d.pick(p, d.field(p).filter(x => x !== c), 1, 1, 'Chọn 1 lá khác bạn điều khiển để đưa vào Mộ', { why: 'costcard', show: true }); d.log(`${d.N(x)} vào Mộ.`); d.send([x], 'gy', 'cost'); }, tgt: function* (d, c, p, L) { const T = d.mons(p).filter(x => d.canTarget(x, c, p)); if (T.length) d.aim(L, yield* d.pick(p, T, 1, 1, 'Chọn quái thú để bảo vệ', { why: 'protect' })); }, res: function* (d, c, p, L) { const x = d.one(L); if (x && d.active(c)) (x.f.tempest ||= []).push({ c, ep: c.ep }); } })] });
C('e-emergency-call', { eff: [act({ can: (d, c, p) => inDeck(d, p, (d, x) => isM(x) && d.set(x, EH)), res: function* (d, c, p) { yield* d.search(p, x => isM(x) && d.set(x, EH), 'Chọn 1 quái thú "Elemental HERO"', c); } })] });
const mfO = { from: ['field', 'gy'], ban: true, f: (d, f) => d.set(f, EH) };
C('miracle-fusion', { eff: [act({ can: (d, c, p) => d.fusions(p, mfO).length > 0, res: function* (d, c, p) { yield* d.fusion(p, mfO); } })] });
C('fusion-recovery', { eff: [act({ can: (d, c, p) => d.p[p].gy.some(x => x.id === 'polymerization') && d.p[p].gy.some(x => x.f.fusMat), tgt: function* (d, c, p, L) { const a = d.p[p].gy.find(x => x.id === 'polymerization'); const [m] = yield* d.pick(p, d.p[p].gy.filter(x => x.f.fusMat), 1, 1, 'Chọn quái thú đã làm nguyên liệu Fusion', { why: 'recover' }); d.aim(L, [a, m]); }, res: function* (d, c, p, L) { const s = d.live(L).filter(x => x.loc === 'gy'); if (s.length) d.toHand(s, c); } })] });
C('the-warrior-returning-alive', { eff: [act({ t: { z: 'mygy', f: (d, x) => isM(x) && x.def.race === 'Warrior', msg: 'Chọn 1 quái thú Warrior trong Mộ' }, res: function* (d, c, p, L) { const x = d.one(L); if (x && x.loc === 'gy') d.toHand([x], c); } })] });
C('skyscraper', { eff: [act({ res: function* () { } })] });
const hsF = (d, x) => isM(x) && d.set(x, EH) && x.def.level <= 4;
C('hero-signal', { eff: [act({ dmg: true, dmgLate: true, ev: (d, c, p, ev) => ev.type === 'destroyed' && ev.by === 'battle' && ev.to === 'gy' && ev.ctrl === p && isM(ev.card), can: (d, c, p) => space(d, p) && [...d.p[p].hand, ...d.p[p].deck].some(x => hsF(d, x)), res: function* (d, c, p) { if (!d.freeM(p)) return; const L = d.uniq([...d.p[p].hand, ...d.p[p].deck].filter(x => hsF(d, x))); if (!L.length) return; const [x] = yield* d.pick(p, L, 1, 1, 'Chọn quái thú "Elemental HERO" Cấp 4 trở xuống', { why: 'ssdeck', show: true }); const k = x.loc === 'deck'; yield* ssOne(d, p, x); if (k) d.shuffle(p); } })] });

// ================= Cyber Dragon =================
C('cyber-dragon', { effect: true, proc: proc((d, c, p) => noneMine(d, p)) });
C('proto-cyber-dragon', { effect: true, nameOn: { mz: CYD } });
C('cyber-dragon-zwei', { nameOn: { gy: CYD }, eff: [ign({ once, label: `Cho xem 1 Spell để mang tên ${CYD}`, can: (d, c, p) => d.name(c) !== CYD && d.p[p].hand.some(x => x.def.kind === 'spell'), cost: function* (d, c, p) { const [x] = yield* d.pick(p, d.p[p].hand.filter(x => x.def.kind === 'spell'), 1, 1, 'Cho xem 1 lá Spell trên tay', { why: 'reveal' }); d.log(`${d.P(p)} cho xem ${d.N(x)}.`, { k: 'reveal', id: x.id }); }, res: function* (d, c) { if (c.loc === 'mz' && c.up) c.f.nameAs = CYD; } })] });
C('cyber-phoenix', { eff: [trig('destroyed', { o: true, when: true, loc: 'gy', if: byBattle, can: (d, c, p) => d.p[p].deck.length > 0, res: drawN(1) })] });
C('cyber-larva', { eff: [trig('attack', { if: (d, c, p, ev) => ev.tgt === c, res: function* (d, c, p) { d.p[p].f.noBD = true; } }), ssDeckBattle((d, x) => x.id === 'cyber-larva', 'ask', 'Cyber Larva')] });
C('cyber-twin-dragon', { mats: [CYD, CYD], effect: true });
C('cyber-end-dragon', { mats: [CYD, CYD, CYD], pierce: true, effect: true });
const pbO = { from: ['hand', 'field'], f: (d, f) => f.def.race === 'Machine' };
C('power-bond', { eff: [act({ can: (d, c, p) => d.fusions(p, pbO).length > 0, res: function* (d, c, p) { const m = yield* d.fusion(p, pbO); if (!m) return; const n = d.origAtk(m); d.addAtk(m, n); d.log(`${d.N(m)} tăng ${n} ATK.`); d.delayed.push({ when: 'ep', turn: d.turn, run: function* (d) { d.log(`Hiệu ứng ${d.N(c)}.`); d.damage(p, n, c); } }); } })] });
C('limiter-removal', { eff: [act({ dmg: true, can: (d, c, p) => d.hasUp(p, x => x.def.race === 'Machine'), res: function* (d, c, p) { const M = d.mons(p).filter(x => x.up && x.def.race === 'Machine'); for (const m of M) d.setAtk(m, d.atk(m) * 2, 'eot'); d.log(`ATK của ${M.map(x => d.N(x)).join(', ')} được nhân đôi.`); const E = M.map(m => [m, m.ep]); d.delayed.push({ when: 'ep', turn: d.turn, run: function* (d) { d.destroy(E.filter(([m, ep]) => m.ep === ep && m.loc === 'mz').map(x => x[0]), c); } }); } })] });
C('shining-angel', { eff: [ssDeckBattle((d, x) => x.def.attr === 'LIGHT' && x.def.atk <= 1500, 'atk', 'Chọn quái thú LIGHT có ATK từ 1500 trở xuống')] });
const chtF = (d, x) => x.up && (d.isName(x, CYD) || (x.def.mats && x.def.mats.includes(CYD)));
const chtE = { cost: function* (d, c, p) { const [x] = yield* d.pick(p, d.mons(p).filter(x => chtF(d, x)), 1, 1, 'Đưa 1 quái thú vào Mộ', { why: 'costcard', show: true }); d.log(`${d.N(x)} vào Mộ.`); d.send([x], 'gy', 'cost'); }, can: (d, c, p) => d.mons(p).some(x => chtF(d, x)), ev: oppAtk, t: attTarget, ...destroyT };
C('cybernetic-hidden-technology', { eff: [act({ label: 'Kích hoạt và để ngửa trên Sân', can: d => !d.evs.some(v => v.type === 'attack'), res: function* () { } }), act({ label: 'Kích hoạt và phá hủy quái thú tấn công', ...chtE }), quick({ label: 'Phá hủy quái thú tấn công', loc: 'sz', stay: true, ...chtE })] });

// ================= Junk / Stardust =================
C('junk-synchron', { eff: [trig('summon', { o: true, when: true, if: nsSelf, can: (d, c, p) => space(d, p), t: { z: 'mygy', f: (d, x, c, p) => isM(x) && x.def.level <= 2 && !x.def.extra && d.canSS(p, x), msg: 'Chọn quái thú Cấp 2 trở xuống trong Mộ' }, res: function* (d, c, p, L) { const x = d.one(L); if (x && x.loc === 'gy') yield* ssOne(d, p, x, 'def', { neg: true }); } })] });
C('speed-warrior', { eff: [quick({ once, label: 'ATK thành gấp đôi ATK gốc', can: (d, c, p) => d.phase === 'BP' && d.tp === p && c.how === 'normal' && c.sumTurn === d.turn, res: function* (d, c) { if (c.loc === 'mz' && c.up) d.setAtk(c, d.origAtk(c) * 2, 'ebp'); } })] });
C('quillbolt-hedgehog', { eff: [ign({ loc: 'gy', label: 'Special Summon từ Mộ', can: (d, c, p) => space(d, p) && d.hasUp(p, x => d.tuner(x)), res: function* (d, c, p) { if (c.loc === 'gy' && d.hasUp(p, x => d.tuner(x))) yield* ssOne(d, p, c, 'ask', { after: x => { x.f.banOut = true; } }); } })] });
C('shield-warrior', { eff: [quick({ loc: 'gy', calc: true, label: 'Loại lá này, quái thú của bạn không bị phá hủy', can: (d, c, p) => d.att && !d.att.safe && (d.att.a.ctrl === p || (d.att.t !== 'D' && d.att.t.ctrl === p)), cost: function* (d, c) { d.banish([c], null, 'cost'); }, res: function* (d, c, p) { if (d.att) d.att.safe = p; } })] });
C('nitro-synchron', { eff: [trig('gy', { loc: 'gy', if: (d, c, p, ev) => ev.card === c && ev.reason === 'synchro' && ev.sy && ev.sy.def.name.includes('Nitro'), res: drawN(1) })] });
C('turbo-synchron', { eff: [
  trig('attack', { o: true, when: true, label: 'Chuyển mục tiêu sang Thế thủ', if: (d, c, p, ev) => ev.att === c && ev.tgt !== 'D' && ev.tgt.pos === 'atk', res: function* (d, c, p, L) { const t = L.ev.tgt; if (t.loc === 'mz' && t.pos === 'atk') yield* d.changePos(t, 'def', c); } }),
  trig('battleDmg', { o: true, when: true, label: 'Special Summon từ tay', if: (d, c, p, ev) => ev.p === p && ev.att === c, can: (d, c, p, ev) => space(d, p) && d.p[p].hand.some(x => isM(x) && x.def.atk <= ev.n && d.canSS(p, x)), res: function* (d, c, p, L) { const H = d.p[p].hand.filter(x => isM(x) && x.def.atk <= L.ev.n && d.canSS(p, x)); if (!H.length) return; const [x] = yield* d.pick(p, H, 1, 1, `Chọn quái thú có ATK từ ${L.ev.n} trở xuống`, { why: 'sshand', show: true }); yield* ssOne(d, p, x); } })] });
C('tuningware', { eff: [trig('gy', { loc: 'gy', if: (d, c, p, ev) => ev.card === c && ev.reason === 'synchro', res: drawN(1) })] });
C('doppelwarrior', { eff: [
  trig('summon', { o: true, when: true, noDmg: true, loc: 'hand', label: 'Special Summon từ tay', if: (d, c, p, ev) => ev.special && ev.cards.some((x, i) => ev.froms[i] === 'gy' && x.owner === p), can: (d, c, p) => space(d, p), res: function* (d, c, p) { if (c.loc === 'hand') yield* ssOne(d, p, c); } }),
  trig('gy', { o: true, loc: 'gy', label: 'Gọi 2 Doppel Token', if: (d, c, p, ev) => ev.card === c && ev.reason === 'synchro', can: (d, c, p) => d.freeM(p) >= 2 && d.canSummon(p), res: function* (d, c, p) { if (d.freeM(p) < 2) return; const T = [0, 1].map(() => { const t = d.make('doppel-token', p); t.loc = 'none'; return { c: t, pos: 'atk' }; }); yield* d.ss(p, T); } })] });
C('sonic-chick', { effect: true });
C('tuning', { eff: [act({ can: (d, c, p) => inDeck(d, p, (d, x) => x.def.tuner && d.set(x, 'Synchron')), res: function* (d, c, p) { const x = yield* d.search(p, x => x.def.tuner && d.set(x, 'Synchron'), 'Chọn 1 Tuner "Synchron"', c); if (!x) return; const D = d.p[p].deck; if (D.length) { const t = D[D.length - 1]; d.log(`${d.N(t)} từ trên cùng Deck vào Mộ.`); d.send([t], 'gy', 'effect'); } } })] });
const negAttack = (d, c) => { const B = d.att; if (!B || d.unaffected(B.a, c)) return false; B.negated = true; d.log(`Đòn tấn công của ${d.N(B.a)} bị vô hiệu.`, { k: 'negatk' }); return true; };
C('scrap-iron-scarecrow', { eff: [act({ ev: oppAtk, t: attTarget, res: function* (d, c, p, L) { if (d.one(L)) negAttack(d, c); if (c.loc === 'sz') c.f.reset = true; } })] });
const revive = (id, lv) => C(id, { eff: [act({ can: (d, c, p) => space(d, p), t: { z: 'mygy', f: (d, x, c, p) => isM(x) && (!lv || x.def.level <= lv) && d.canSS(p, x), msg: 'Chọn quái thú trong Mộ' }, res: function* (d, c, p, L) { const x = d.one(L); if (!x || x.loc !== 'gy') return; const r = yield* ssOne(d, p, x, 'atk'); if (r) c.link = { c: r, ep: r.ep, mode: lv ? 'leave' : 'destroyed' }; } })],
  onLeave: (d, c, pr) => { const l = pr.link; if (l && l.c && l.c.loc === 'mz' && l.c.ep === l.ep) d.destroyRule([l.c]); } });
revive('call-of-the-haunted', 0); revive('graceful-revival', 2);
const syn1 = { min: 1 };
const junkT = { t: (d, t) => d.isName(t, 'Junk Synchron'), min: 1 };
C('junk-warrior', { syn: junkT, eff: [trig('summon', { if: (d, c, p, ev) => ev.how === 'synchro' && ev.cards.includes(c), res: function* (d, c, p) { if (c.loc !== 'mz' || !c.up) return; const n = d.mons(p).filter(x => x.up && x.def.level <= 2).reduce((s, x) => s + d.atk(x), 0); if (n) { d.addAtk(c, n); d.log(`${d.N(c)} tăng ${n} ATK.`); } } })] });
C('stardust-dragon', { syn: syn1, eff: [
  quick({ label: 'Tribute để vô hiệu hiệu ứng phá hủy', dmg: true, neg: (d, c, p, L) => L.destroys, cost: function* (d, c) { d.tribute([c], 'cost'); }, tgt: markNeg, destroys: false, res: function* (d, c, p, L) { yield* negAct(d, c, p, L); c.f.sd = d.turn; } }),
  trig('phase', { o: true, loc: 'gy', label: 'Trở lại Sân', if: (d, c, p, ev) => ev.ph === 'EP' && c.f.sd === d.turn, can: (d, c, p) => space(d, p) && d.canSS(p, c), res: function* (d, c, p) { if (c.loc === 'gy') yield* ssOne(d, p, c); } })] });
C('nitro-warrior', { syn: { t: (d, t) => d.isName(t, 'Nitro Synchron'), min: 1 }, eff: [trig('afterCalc', { o: true, label: 'Tấn công lần thứ hai', if: (d, c, p, ev) => ev.att === c && ev.B.dead.some(([x]) => x === ev.tgt) && !ev.B.dead.some(([x]) => x === c), t: { z: 'op', up: true, f: (d, x) => x.pos === 'def' && !x.bd, msg: 'Chọn quái thú ngửa ở Thế thủ' }, res: function* (d, c, p, L) { const x = d.one(L, true); if (!x || x.pos !== 'def' || !d.att) return; yield* d.changePos(x, 'atk', c); if (x.pos === 'atk') d.att.chain2 = { c: x, ep: x.ep }; } })] });
C('turbo-warrior', { syn: { t: (d, t) => d.isName(t, 'Turbo Synchron'), min: 1 }, eff: [trig('attack', { if: (d, c, p, ev) => ev.att === c && ev.tgt !== 'D' && ev.tgt.up && ev.tgt.def.sub === 'Synchro' && ev.tgt.def.level >= 6, res: function* (d, c, p, L) { const t = L.ev.tgt; if (t.loc === 'mz' && t.up) d.setAtk(t, Math.floor(d.atk(t) / 2), 'eds'); } })] });
C('junk-archer', { syn: junkT, eff: [ign({ once, label: 'Loại 1 quái thú đến End Phase', t: { z: 'op', msg: 'Chọn quái thú của đối thủ' }, res: function* (d, c, p, L) { const x = d.one(L); if (!x || x.loc !== 'mz') return; const pos = x.pos, up = x.up, o = x.ctrl; d.banish([x], c); if (x.loc !== 'ban') return; const ep = x.ep; d.delayed.push({ when: 'ep', turn: d.turn, run: function* (d) { if (x.loc !== 'ban' || x.ep !== ep) return; if (!d.freeM(o)) { d.send([x], 'gy', 'rule'); return; } const pr = x.f.proper; d.place(x, o, pos, up); x.f.proper = pr; d.clock++; d.log(`${up ? d.N(x) : 'Quái thú úp'} trở lại Sân.`); } }); } })] });
C('junk-destroyer', { syn: junkT, eff: [trig('summon', { o: true, when: true, if: (d, c, p, ev) => ev.how === 'synchro' && ev.cards.includes(c), destroys: true, tgt: function* (d, c, p, L) { const T = d.zone('any', p).filter(x => d.canTarget(x, c, p)); d.aim(L, yield* d.pick(p, T, 1, L.ev.matsN, `Chọn tối đa ${L.ev.matsN} lá trên Sân để phá hủy`, { why: 'killany', show: true })); }, res: destroyT.res })] });
C('armory-arm', { syn: syn1, eff: [
  ign({ once, label: 'Trang bị cho 1 quái thú', can: (d, c, p) => d.freeS(p) > 0, t: { z: 'mz', up: true, msg: 'Chọn quái thú để trang bị' }, res: function* (d, c, p, L) { const x = d.one(L, true); if (!x || c.loc !== 'mz' || x.loc !== 'mz' || !d.freeS(p)) return; d.place(c, p, 'atk', true, 'sz'); c.used[once] = d.turn; c.eq = { c: x, ep: x.ep, atk: 1000 }; } }),
  ign({ once, loc: 'sz', label: 'Gỡ trang bị và Special Summon', can: (d, c, p) => c.eq && space(d, p), res: function* (d, c, p) { if (c.loc === 'sz' && d.freeM(p)) { yield* ssOne(d, p, c, 'atk'); c.used[once] = d.turn; } } }),
  trig('kill', { loc: 'sz', if: (d, c, p, ev) => c.eq && c.eq.c === ev.killer && ev.toGy, res: function* (d, c, p, L) { const v = L.ev.victim; if (v.loc === 'gy') d.damage(1 - p, v.def.atk, c); } })] });
C('colossal-fighter', { syn: syn1, selfAtk: d => 100 * [0, 1].reduce((s, q) => s + d.p[q].gy.filter(x => x.def.race === 'Warrior').length, 0), eff: [trig('destroyed', { o: true, when: true, loc: 'gy', if: byBattle, can: (d, c, p) => space(d, p), t: { z: 'gy', f: (d, x, c, p) => isM(x) && x.def.race === 'Warrior' && d.canSS(p, x), msg: 'Chọn quái thú Warrior trong Mộ', self: true }, res: function* (d, c, p, L) { const x = d.one(L); if (x && x.loc === 'gy') yield* ssOne(d, p, x); } })] });
C('marauding-captain', { eff: [trig('summon', { o: true, when: true, if: nsSelf, can: (d, c, p) => space(d, p) && d.p[p].hand.some(x => isM(x) && x.def.level <= 4 && d.canSS(p, x)), res: function* (d, c, p) { const H = d.p[p].hand.filter(x => isM(x) && x.def.level <= 4 && d.canSS(p, x)); if (!H.length) return; const [x] = yield* d.pick(p, H, 1, 1, 'Chọn quái thú Cấp 4 trở xuống trên tay', { why: 'sshand', show: true }); yield* ssOne(d, p, x); } })] });

// ================= Red Dragon Archfiend =================
C('dark-resonator', { effect: true }); C('flare-resonator', { effect: true });
C('vice-dragon', { effect: true, proc: proc((d, c, p) => noneMine(d, p), function* (d, c, p) { yield* d.ss(p, [{ c, pos: 'ask', after: x => { x.oa = 1000; x.od = 1200; } }], { how: 'proc' }); }) });
C('mad-archfiend', { pierce: true, eff: [trig('attack', { if: (d, c, p, ev) => ev.tgt === c && c.pos === 'atk', res: function* (d, c) { if (c.loc === 'mz' && c.up && c.pos === 'atk') yield* d.changePos(c, 'def', c); } })] });
C('strong-wind-dragon', { pierce: true, effect: true, onTrib: (d, c, info) => { const x = info.find(i => i.race === 'Dragon'); if (x) d.addAtk(c, Math.floor(x.oa / 2)); } });
C('battle-fader', { eff: [trig('attack', { o: true, when: true, loc: 'hand', if: (d, c, p, ev) => ev.p !== p && ev.tgt === 'D', can: (d, c, p) => space(d, p), res: function* (d, c, p) { if (c.loc !== 'hand') return; if (yield* ssOne(d, p, c, 'ask', { after: x => { x.f.banOut = true; } })) { d.bpEnd = true; d.log('Battle Phase kết thúc.'); } } })] });
C('twin-sword-marauder', { pierce: true, effect: true });
C('big-piece-golem', { effect: true, noTrib: (d, c, p, set) => !set && noneMine(d, p) });
const golem = o => ({ eff: [trig('summon', { o: true, when: true, if: anySum, can: (d, c, p) => space(d, p) && d.hasUp(p, x => x.id === 'big-piece-golem') && inDeck(d, p, (d, x) => x.id === o), res: function* (d, c, p) { yield* fromDeck(d, p, (d, x) => x.id === o, 'ask', 'Golem', c, { neg: true }); } })] });
C('medium-piece-golem', golem('small-piece-golem')); C('small-piece-golem', golem('medium-piece-golem'));
C('archfiend-soldier', {});
C('resonator-call', { eff: [act({ can: (d, c, p) => inDeck(d, p, (d, x) => isM(x) && d.set(x, 'Resonator')), res: function* (d, c, p) { yield* d.search(p, x => isM(x) && d.set(x, 'Resonator'), 'Chọn 1 quái thú "Resonator"', c); } })] });
C('red-dragon-archfiend', { syn: syn1, eff: [
  trig('afterCalc', { if: (d, c, p, ev) => ev.att === c && ev.B.tDef && !c.bd, destroys: true, res: function* (d, c, p) { d.destroy(d.mons(1 - p).filter(x => x.pos === 'def'), c); } }),
  trig('phase', { stay: true, once, if: (d, c, p, ev) => ev.ph === 'EP' && ev.p === p, can: (d, c, p) => d.mons(p).some(x => x !== c && !x.f.attd), destroys: true, res: function* (d, c, p) { d.destroy(d.mons(p).filter(x => x !== c && !x.f.attd), c); } })] });
C('exploder-dragonwing', { syn: { min: 1, n: (d, x) => x.def.race === 'Dragon' }, eff: [trig('dmgStart', { o: true, if: (d, c, p, ev) => ev.tgt !== 'D' && (ev.att === c || ev.tgt === c), can: (d, c, p, ev) => { const x = ev.att === c ? ev.tgt : ev.att; return x.up && d.atk(c) >= d.atk(x); }, destroys: true, res: function* (d, c, p, L) { const x = L.ev.att === c ? L.ev.tgt : L.ev.att; if (c.loc !== 'mz' || x.loc !== 'mz' || !x.up || d.atk(c) < d.atk(x)) return; const a = d.atk(x); if (d.destroy([x], c).length) d.damage(1 - p, a, c); } })] });
C('chaos-king-archfiend', { syn: { min: 1, t: (d, t) => t.def.race === 'Fiend' }, eff: [trig('attack', { o: true, when: true, if: (d, c, p, ev) => ev.att === c, can: (d, c, p) => d.hasUp(1 - p, () => true), res: function* (d, c, p) { for (const x of d.mons(1 - p)) if (x.up) { const a = d.atk(x), b = d.dfn(x); d.setAtk(x, b, 'ebp'); d.setDef(x, a, 'ebp'); } d.log('ATK và DEF của quái thú đối thủ hoán đổi cho nhau.'); } })] });
C('magical-android', { syn: syn1, eff: [trig('phase', { if: (d, c, p, ev) => ev.ph === 'EP' && ev.p === p, res: function* (d, c, p) { d.heal(p, 600 * d.mons(p).filter(x => x.up && x.def.race === 'Psychic').length); } })] });
C('thought-ruler-archfiend', { syn: syn1, eff: [killHeal, quick({ label: 'Trả 1000 LP để vô hiệu', dmg: true, neg: (d, c, p, L) => L.card && L.t.length === 1 && L.t[0].c.loc === 'mz' && L.t[0].c.def.race === 'Psychic', can: (d, c, p) => d.p[p].lp > 1000, cost: function* (d, c, p) { d.pay(p, 1000); }, tgt: markNeg, destroys: true, res: negAct })] });
C('fiendish-chain', { eff: [act({ t: { z: 'mz', up: true, f: (d, x) => d.isEffect(x), msg: 'Chọn 1 quái thú có hiệu ứng' }, res: function* (d, c, p, L) { const x = d.one(L, true); if (x && x.loc === 'mz') c.link = { c: x, ep: x.ep, mode: 'destroyed' }; } })] });

// ================= Blackwing =================
const BW = 'Blackwing', bw = (d, x) => isM(x) && d.set(x, BW);
const otherBW = n => (d, c, p) => d.mons(p).some(x => x.up && bw(d, x) && !d.isName(x, n));
C('blackwing-blizzard-the-far-north', { noSS: true, eff: [trig('summon', { o: true, when: true, if: nsSelf, can: (d, c, p) => space(d, p), t: { z: 'mygy', f: (d, x, c, p) => bw(d, x) && x.def.level <= 4 && d.canSS(p, x), msg: 'Chọn quái thú "Blackwing" Cấp 4 trở xuống trong Mộ' }, res: function* (d, c, p, L) { const x = d.one(L); if (x && x.loc === 'gy') yield* ssOne(d, p, x, 'def'); } })] });
C('blackwing-gale-the-whirlwind', { proc: proc(otherBW('Blackwing - Gale the Whirlwind')), eff: [ign({ once, label: 'Giảm một nửa ATK và DEF', t: { z: 'op', up: true, msg: 'Chọn quái thú của đối thủ' }, res: function* (d, c, p, L) { const x = d.one(L, true); if (x && x.loc === 'mz') { const a = Math.floor(d.atk(x) / 2), b = Math.floor(d.dfn(x) / 2); d.setAtk(x, a); d.setDef(x, b); d.log(`${d.N(x)} còn ${a} ATK, ${b} DEF.`); } } })] });
C('blackwing-shura-the-blue-flame', { eff: [trig('kill', { o: true, when: true, if: (d, c, p, ev) => ev.killer === c && ev.toGy && ev.ctrl !== p, can: (d, c, p) => space(d, p) && inDeck(d, p, (d, x) => bw(d, x) && x.def.atk <= 1500 && d.canSS(p, x)), res: function* (d, c, p) { yield* fromDeck(d, p, (d, x) => bw(d, x) && x.def.atk <= 1500, 'ask', 'Chọn quái thú "Blackwing" có ATK từ 1500 trở xuống', c, { neg: true }); } })] });
C('blackwing-bora-the-spear', { pierce: true, effect: true, proc: proc(otherBW('Blackwing - Bora the Spear')) });
C('blackwing-sirocco-the-dawn', { noTrib: (d, c, p) => noneMine(d, p), eff: [ign({ once, label: 'Dồn ATK cho 1 "Blackwing"', can: (d, c, p) => d.phase === 'MP1', t: { z: 'my', up: true, f: (d, x) => bw(d, x), msg: 'Chọn quái thú "Blackwing"', self: true }, res: function* (d, c, p, L) { const x = d.one(L, true); if (x) { const n = d.allMons().filter(y => y !== x && y.up && bw(d, y)).reduce((s, y) => s + d.atk(y), 0); if (n) d.addAtk(x, n, 'eot'); d.log(`${d.N(x)} tăng ${n} ATK.`); } }, cost: null, tgt: function* (d, c, p, L) { if (L.t[0]) d.p[p].f.onlyAtk = { c: L.t[0].c, ep: L.t[0].ep }; } })] });
C('blackwing-kalut-the-moon-shadow', { eff: [quick({ loc: 'hand', dmg: true, label: 'Đưa vào Mộ, +1400 ATK', can: (d, c, p) => !!d.dmg && !!kalT(d, p), cost: function* (d, c, p) { d.log(`${d.P(p)} đưa ${d.N(c)} từ tay vào Mộ.`); d.send([c], 'gy', 'cost'); }, res: function* (d, c, p) { const x = kalT(d, p); if (x) { d.addAtk(x, 1400, 'eot'); d.log(`${d.N(x)} tăng 1400 ATK.`); } } })] });
function kalT(d, p) { const B = d.att; if (!B) return null; return [B.a, B.t].find(x => x !== 'D' && x.loc === 'mz' && x.ctrl === p && x.up && bw(d, x)); }
C('blackwing-elphin-the-raven', { noTrib: (d, c, p, set) => !set && d.mons(p).some(x => x.up && bw(d, x)), eff: [trig('summon', { o: true, when: true, if: nsSelf, t: { z: 'op', msg: 'Đổi thế chiến đấu của 1 quái thú' }, res: function* (d, c, p, L) { const x = d.one(L); if (x && x.loc === 'mz') yield* d.changePos(x, x.pos === 'atk' ? 'def' : 'atk', c); } })] });
C('blackwing-mistral-the-silver-shield', { eff: [trig('destroyed', { loc: 'gy', if: (d, c, p, ev) => ev.card === c && ev.to === 'gy', res: function* (d, c, p) { d.p[p].f.nextBD0 = (d.p[p].f.nextBD0 || 0) + 1; } })] });
C('blackwing-ghibli-the-searing-wind', { eff: [trig('attack', { o: true, when: true, loc: 'hand', if: (d, c, p, ev) => ev.p !== p && ev.tgt === 'D', can: (d, c, p) => space(d, p), res: function* (d, c, p) { if (c.loc === 'hand') yield* ssOne(d, p, c); } }), ign({ once, label: 'Hoán đổi ATK và DEF gốc', res: function* (d, c) { if (c.loc === 'mz' && c.up) c.mods.push({ t: 'swapOrig', until: 'eot' }); } })] });
C('black-whirlwind', { eff: [act({ res: function* () { } }), trig('summon', { o: true, when: true, loc: 'sz', stay: true, if: (d, c, p, ev) => ev.normal && ev.p === p && bw(d, ev.cards[0]), can: (d, c, p, ev) => inDeck(d, p, (d, x) => bw(d, x) && x.def.atk < d.atk(ev.cards[0])), res: function* (d, c, p, L) { const m = L.ev.cards[0], a = m.loc === 'mz' ? d.atk(m) : m.last ? m.last.atk : m.def.atk; yield* d.search(p, x => bw(d, x) && x.def.atk < a, `Chọn quái thú "Blackwing" có ATK dưới ${a}`, c); } })] });
C('delta-crow-anti-reverse', { fromHand: (d, c, p) => d.mons(p).filter(x => x.up && bw(d, x)).length === 3, eff: [act({ destroys: true, can: (d, c, p) => d.mons(p).some(x => x.up && bw(d, x)) && d.sts(1 - p).some(x => !x.up), res: function* (d, c, p) { d.destroy(d.sts(1 - p).filter(x => !x.up), c); } })] });
const bwT = { t: (d, t) => bw(d, t), min: 1 };
C('blackwing-armor-master', { syn: bwT, eff: [
  trig('dmgEnd', { o: true, label: 'Đặt Wedge Counter', if: (d, c, p, ev) => ev.att === c && ev.tgt.loc === 'mz' && ev.tgt.up && !ev.tgt.ct.wedge, res: function* (d, c, p, L) { const t = L.ev.tgt; if (t.loc === 'mz' && t.up) t.ct.wedge = 1; } }),
  ign({ label: 'Gỡ mọi Wedge Counter, ATK/DEF về 0', can: (d, c, p) => d.mons(1 - p).some(x => x.ct.wedge), cost: function* (d, c, p, L) { L.d.x = d.mons(1 - p).filter(x => x.ct.wedge).map(x => [x, x.ep]); for (const [x] of L.d.x) x.ct.wedge = 0; }, res: function* (d, c, p, L) { for (const [x, ep] of L.d.x) if (x.loc === 'mz' && x.ep === ep) { d.setAtk(x, 0, 'eot'); d.setDef(x, 0, 'eot'); } } })] });
C('blackwing-armed-wing', { syn: bwT, pierce: true, effect: true });
C('blackwing-silverwind-the-ascendant', { syn: { t: (d, t) => bw(d, t), min: 2 }, eff: [trig('summon', { o: true, when: true, if: (d, c, p, ev) => ev.how === 'synchro' && ev.cards.includes(c), t: { z: 'mz', up: true, f: (d, x, c) => d.dfn(x) < d.atk(c), max: 2, msg: 'Chọn tối đa 2 quái thú có DEF thấp hơn' }, cost: function* (d, c, p) { d.p[p].f.noBP = true; }, destroys: true, res: function* (d, c, p, L) { d.destroy(d.live(L, true), c); } })] });
C('black-winged-dragon', { syn: syn1, selfAtk: (d, c) => -700 * (c.ct.feather || 0), eff: [ign({ once, label: 'Gỡ Black Feather Counter', can: (d, c) => c.ct.feather > 0, cost: function* (d, c, p, L) { L.d.n = c.ct.feather; c.ct.feather = 0; }, t: { z: 'op', up: true, msg: 'Chọn quái thú để giảm ATK' }, res: function* (d, c, p, L) { const x = d.one(L, true); if (!x || x.loc !== 'mz') return; const a = d.atk(x); d.addAtk(x, -700 * L.d.n); d.damage(1 - p, a - d.atk(x), c); } })] });

// ================= common cards =================
C('mystical-space-typhoon', { eff: [act({ t: { z: 'st', msg: 'Chọn 1 Spell/Trap để phá hủy' }, ...destroyT })] });
C('monster-reborn', { eff: [act({ can: (d, c, p) => space(d, p), t: { z: 'gy', f: (d, x, c, p) => isM(x) && d.canSS(p, x), msg: 'Chọn 1 quái thú trong Mộ của một trong hai người chơi' }, res: function* (d, c, p, L) { const x = d.one(L); if (x && x.loc === 'gy') yield* ssOne(d, p, x); } })] });
C('book-of-moon', { eff: [act({ t: { z: 'mz', up: true, f: (d, x) => !x.def.token, msg: 'Chọn quái thú để úp xuống' }, res: function* (d, c, p, L) { const x = d.one(L, true); if (x) d.turnDown(x, c); } })] });
C('mirror-force', { eff: [act({ ev: oppAtk, destroys: true, can: (d, c, p) => d.mons(1 - p).some(x => x.pos === 'atk'), res: function* (d, c, p) { d.destroy(d.mons(1 - p).filter(x => x.pos === 'atk'), c); } })] });
C('sakuretsu-armor', { eff: [act({ ev: oppAtk, t: attTarget, ...destroyT })] });
const inSum = (f) => (d, x) => d.evs.some(v => v.type === 'summon' && v.cards.includes(x) && f(v, x));
C('trap-hole', { eff: [act({ ev: (d, c, p, ev) => ev.type === 'summon' && ev.p !== p && (ev.normal || ev.flip) && ev.cards[0].loc === 'mz' && d.atk(ev.cards[0]) >= 1000, t: { z: 'op', f: (d, x) => inSum(v => v.normal || v.flip)(d, x) && d.atk(x) >= 1000, msg: 'Quái thú vừa được Summon' }, ...destroyT })] });
const bth = (d, p, ev) => ev.cards.filter(x => x.loc === 'mz' && x.up && d.atk(x) >= 1500);
C('bottomless-trap-hole', { eff: [act({ ev: (d, c, p, ev) => ev.type === 'summon' && ev.p !== p && bth(d, p, ev).length > 0, destroys: true, tgt: function* (d, c, p, L) { L.d.x = bth(d, p, L.ev).map(x => [x, x.ep]); }, res: function* (d, c, p, L) { const X = L.d.x.filter(([x, ep]) => x.loc === 'mz' && x.ep === ep && x.up && d.atk(x) >= 1500).map(x => x[0]); d.destroy(X, c, 'ban'); } })] });
C('dust-tornado', { eff: [act({ t: { z: 'opst', msg: 'Chọn Spell/Trap của đối thủ' }, destroys: true, res: function* (d, c, p, L) { const x = d.one(L); if (!x || !d.destroy([x], c).length) return; const H = d.p[p].hand.filter(y => isST(y) && (y.def.sub === 'Field' || d.freeS(p) > 0)); if (H.length && (yield* d.yn(p, 'Set 1 Spell/Trap từ tay?', c, 'dtset'))) { const [y] = yield* d.pick(p, H, 1, 1, 'Chọn lá để Set', { why: 'setst', show: true }); if (y.def.sub === 'Field') { if (d.p[p].fz) d.send([d.p[p].fz], 'gy', 'rule'); d.place(y, p, 'atk', false, 'fz'); } else d.place(y, p, 'atk', false, 'sz'); y.setTurn = d.turn; d.log(`${d.P(p)} Set 1 lá Spell/Trap.`); } } })] });
C('swords-of-revealing-light', { eff: [act({ res: function* (d, c, p) { if (!d.onField(c)) return; c.f.stay = true; const F = d.mons(1 - p).filter(x => !x.up); if (F.length) { d.clock++; for (const x of F) d.flipUp(x); d.log(`${F.map(x => d.N(x)).join(', ')} được lật ngửa.`); } } })] });
C('magic-cylinder', { eff: [act({ ev: oppAtk, t: attTarget, res: function* (d, c, p, L) { const x = d.one(L); if (x && x.loc === 'mz') { const a = d.atk(x); if (negAttack(d, c)) d.damage(1 - p, a, c); } } })] });
C('enemy-controller', { eff: [
  act({ label: 'Đổi thế chiến đấu', t: { z: 'op', up: true, msg: 'Chọn quái thú để đổi thế' }, res: function* (d, c, p, L) { const x = d.one(L, true); if (x && x.loc === 'mz') yield* d.changePos(x, x.pos === 'atk' ? 'def' : 'atk', c); } }),
  act({ label: 'Tribute 1 quái thú để giành quyền điều khiển', can: (d, c, p) => d.mons(p).length > 0, cost: function* (d, c, p) { const [x] = yield* d.pick(p, d.mons(p), 1, 1, 'Tribute 1 quái thú', { why: 'tribute', show: true }); d.tribute([x], 'cost'); }, t: { z: 'op', up: true, msg: 'Chọn quái thú để điều khiển' }, res: function* (d, c, p, L) { const x = d.one(L, true); if (x && x.loc === 'mz') yield* d.control(x, p, 'ep'); } })] });
C('negate-attack', { eff: [act({ ev: oppAtk, t: attTarget, res: function* (d, c, p, L) { if (d.one(L)) negAttack(d, c); d.bpEnd = true; d.log('Battle Phase kết thúc.'); } })] });
const best = (d, L, f) => { const v = Math.max(...L.map(f)); return L.filter(x => f(x) === v); };
C('smashing-ground', { eff: [act({ destroys: true, can: (d, c, p) => d.hasUp(1 - p, () => true), res: function* (d, c, p) { const L = d.mons(1 - p).filter(x => x.up); if (!L.length) return; d.destroy(yield* d.pick(p, best(d, L, x => d.dfn(x)), 1, 1, 'Cùng DEF cao nhất: chọn 1', { why: 'kill' }), c); } })] });
C('fissure', { eff: [act({ destroys: true, can: (d, c, p) => d.hasUp(1 - p, () => true), res: function* (d, c, p) { const L = d.mons(1 - p).filter(x => x.up); if (!L.length) return; d.destroy(yield* d.pick(p, best(d, L, x => -d.atk(x)), 1, 1, 'Cùng ATK thấp nhất: chọn 1', { why: 'kill' }), c); } })] });
C('hammer-shot', { eff: [act({ destroys: true, can: d => d.allMons().some(x => x.pos === 'atk'), res: function* (d, c, p) { const L = d.allMons().filter(x => x.pos === 'atk'); if (!L.length) return; d.destroy(yield* d.pick(p, best(d, L, x => d.atk(x)), 1, 1, 'Cùng ATK cao nhất: chọn 1', { why: 'kill' }), c); } })] });
C('threatening-roar', { eff: [act({ can: (d, c, p) => !d.p[1 - p].f.noAtk, res: function* (d, c, p) { d.p[1 - p].f.noAtk = true; d.log(`${d.P(1 - p)} không thể tuyên bố tấn công trong lượt này.`); } })] });
C('waboku', { eff: [act({ can: (d, c, p) => !d.p[p].f.waboku, res: function* (d, c, p) { d.p[p].f.noBD = true; d.p[p].f.waboku = true; } })] });
C('shrink', { eff: [act({ dmg: true, t: { z: 'mz', up: true, msg: 'Chọn quái thú để giảm một nửa ATK gốc' }, res: function* (d, c, p, L) { const x = d.one(L, true); if (x && x.loc === 'mz') { x.mods.push({ t: 'halfOrigA', until: 'eot' }); d.log(`ATK gốc của ${d.N(x)} giảm một nửa.`); } } })] });
const counter = (f, o) => act({ dmg: true, neg: f, tgt: markNeg, destroys: true, res: negAct, ...o });
C('magic-jammer', { eff: [counter((d, c, p, L) => L.card && L.c.def.kind === 'spell', { can: (d, c, p) => d.p[p].hand.some(x => x !== c), cost: function* (d, c, p) { yield* d.discard(p, 1); } })] });
C('seven-tools-of-the-bandit', { eff: [counter((d, c, p, L) => L.card && L.c.def.kind === 'trap', { can: (d, c, p) => d.p[p].lp > 1000, cost: function* (d, c, p) { d.pay(p, 1000); } })] });
C('lightning-vortex', { eff: [act({ destroys: true, can: (d, c, p) => d.p[p].hand.some(x => x !== c) && d.hasUp(1 - p, () => true), cost: function* (d, c, p) { yield* d.discard(p, 1); }, res: function* (d, c, p) { d.destroy(d.mons(1 - p).filter(x => x.up), c); } })] });
C('torrential-tribute', { eff: [act({ destroys: true, ev: (d, c, p, ev) => ev.type === 'summon', can: d => d.allMons().length > 0, res: function* (d, c) { d.destroy(d.allMons(), c); } })] });
C('scapegoat', { eff: [act({ can: (d, c, p) => d.freeM(p) >= 4 && d.canSummon(p) && !d.p[p].f.sums, res: function* (d, c, p) { if (d.freeM(p) < 4) return; const T = [0, 1, 2, 3].map(() => { const t = d.make('sheep-token', p); t.loc = 'none'; return { c: t, pos: 'def', after: x => { x.f.noTribS = true; } }; }); yield* d.ss(p, T); d.p[p].f.noSummon = true; } })] });
C('compulsory-evacuation-device', { eff: [act({ t: { z: 'mz', msg: 'Chọn quái thú để trả về tay' }, res: function* (d, c, p, L) { const x = d.one(L); if (x && x.loc === 'mz') d.toHand([x], c); } })] });
C('dark-hole', { eff: [act({ destroys: true, can: d => d.allMons().length > 0, res: function* (d, c) { d.destroy(d.allMons(), c); } })] });
C('raigeki-break', { eff: [act({ can: (d, c, p) => d.p[p].hand.some(x => x !== c), cost: function* (d, c, p) { yield* d.discard(p, 1); }, t: { z: 'any', msg: 'Chọn 1 lá trên Sân để phá hủy' }, ...destroyT })] });
C('draining-shield', { eff: [act({ ev: oppAtk, t: attTarget, res: function* (d, c, p, L) { const x = d.one(L); if (x && x.loc === 'mz') { const a = d.atk(x); if (negAttack(d, c)) d.heal(p, a); } } })] });
C('rush-recklessly', { eff: [act({ dmg: true, t: { z: 'mz', up: true, msg: 'Chọn quái thú tăng 700 ATK' }, res: function* (d, c, p, L) { const x = d.one(L, true); if (x) d.addAtk(x, 700, 'eot'); } })] });
C('reinforcements', { eff: [act({ dmg: true, t: { z: 'mz', up: true, msg: 'Chọn quái thú tăng 500 ATK' }, res: function* (d, c, p, L) { const x = d.one(L, true); if (x && !d.unaffected(x, c)) d.addAtk(x, 500, 'eot'); } })] });
C('soul-taker', { eff: [act({ t: { z: 'op', up: true, msg: 'Chọn quái thú để phá hủy' }, destroys: true, res: function* (d, c, p, L) { const x = d.one(L, true); if (x && d.destroy([x], c).length) d.heal(1 - p, 1000); } })] });
C('sheep-token', { token: true, noSyn: false }); C('doppel-token', { token: true });

for (const k in CARDS) { const c = CARDS[k]; if (c.kind === 'monster' && c.eff) c.effect = true; if (c.eff) c.eff.forEach(e => { if (e.cost === null) delete e.cost; }); }
