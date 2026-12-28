// Computer player. Uses only what its side may know (own hand, face-up cards, counts).
const mon = c => c.def.kind === 'monster';
const val = (d, c) => { // rough worth of a card on the field
  if (!mon(c)) return c.up ? 900 : 1000;
  if (c.loc === 'mz') { if (!c.up) return 1100; const a = d.atk(c), b = d.dfn(c); return Math.max(a, b * .8) + (c.def.extra ? 500 : 0) + (c.def.effect ? 100 : 0) - (c.def.token ? 300 : 0); }
  return c.def.atk + (c.def.effect ? 200 : 0);
};
const max = (L, f) => L.reduce((b, x) => (b === null || f(x) > f(b) ? x : b), null);
export class AI {
  constructor(p) { this.p = p; this.bad = {}; this.turn = 0; }
  mine(d) { return d.mons(this.p); } foes(d) { return d.mons(1 - this.p); }
  knownAtk(d, c) { return c.up ? d.atk(c) : 0; }
  threat(d) { return Math.max(0, ...this.foes(d).filter(c => c.up).map(c => d.atk(c))); }
  power(d) { return Math.max(0, ...this.mine(d).filter(c => c.up).map(c => d.atk(c))); }
  answer(d, q) {
    const f = this['q_' + q.type]; let a = f.call(this, d, q);
    if (!d.okAnswer(q, a)) a = q.type === 'cards' ? q.cards.map((_, i) => i).slice(0, q.min) : 0;
    if (q.err > 2) a = q.type === 'cards' ? q.cards.map((_, i) => i).slice(0, q.min) : (q.pass ? -1 : q.n - 1);
    return a;
  }
  // value in hand: what to keep
  keep(d, c) {
    const H = d.p[this.p].hand, n = c.id, dup = H.filter(x => x.id === n).length - 1; let v = 1000 - dup * 150;
    if (mon(c)) { v = c.def.atk + (c.def.effect ? 300 : 0) - dup * 200; if (c.def.level >= 5) v -= c.def.level >= 7 ? 900 : 400; if (c.def.level >= 7 && H.some(x => ['kaibaman', 'the-flute-of-summoning-dragon', 'black-dragons-chick'].includes(x.id))) v += 700; }
    if (['the-white-stone-of-legend', 'quillbolt-hedgehog', 'shield-warrior', 'elemental-hero-necroshade'].includes(n)) v = 50;
    if (n === 'monster-reborn' || n === 'mirror-force') v = 2500; if (n === 'polymerization') v = 1300 - dup * 600; return v;
  }
  q_cards(d, q) {
    const L = q.cards.map(u => d.cards.get(u)), p = this.p, mineC = c => (d.onField(c) ? c.ctrl : c.owner) === p, idx = L.map((_, i) => i), src = q.src ? d.cards.get(q.src) : null, sid = src ? src.id : '';
    const by = (f, n) => idx.slice().sort((a, b) => f(L[b]) - f(L[a])).slice(0, n);
    const kill = c => (mineC(c) ? -5000 : 0) + val(d, c) + (c.loc !== 'mz' && !c.up ? 300 : 0);
    switch (q.why) {
      case 'discard': case 'limit': return by(c => -this.keep(d, c), q.min);
      case 'tribute': case 'costcard': case 'bbtrib': if (q.why === 'bbtrib') return by(c => { const a = d.atk(c); return d.foes ? 0 : this.foes(d).filter(x => x.up && d.dfn(x) <= a).length * 1000 - a; }, 1); return by(c => -(val(d, c)) - (c.id === 'kaiser-sea-horse' ? -2000 : 0) + (c.def.token ? 800 : 0) - (c.loc === 'hand' ? -200 : 0), q.min);
      case 'search': return by(c => this.want(d, c), q.min);
      case 'ssdeck': case 'sshand': return by(c => this.want(d, c, true) + (c.loc === 'hand' ? 40 : c.loc === 'gy' ? 90 : 0), q.min);
      case 'ssmany': return by(c => c.def.atk, q.max);
      case 'fusion': return by(c => c.def.atk + (c.id === 'elemental-hero-shining-flare-wingman' ? 800 : c.id === 'dark-paladin' ? 500 : 0) + (c.id === 'elemental-hero-wildedge' && this.foes(d).length > 1 ? 400 : 0), 1);
      case 'fmat': return by(c => -(c.loc === 'mz' ? val(d, c) : c.loc === 'gy' ? -500 : c.def.atk * .6), 1);
      case 'kill': case 'killany': case 'killst': { const n = L.filter(c => !mineC(c)).length; return by(kill, Math.max(q.min, Math.min(q.max, n))); }
      case 'reveal': return [0]; case 'recover': return by(c => c.def.atk, 1); case 'setst': return [0]; case 'protect': return by(c => d.atk(c), 1);
      case 'target': return this.target(d, q, L, sid, by, kill, mineC);
    }
    return idx.slice(0, q.min);
  }
  target(d, q, L, sid, by, kill, mineC) {
    const good = { 'rush-recklessly': 1, 'reinforcements': 1, 'magic-formula': 1, 'inferno-fire-blast': 1, 'apprentice-magician': 1, 'blackwing-sirocco-the-dawn': 1 };
    if (sid === 'magical-dimension') return by(c => -val(d, c), 1);
    if (sid === 'magic-formula' || sid === 'inferno-fire-blast' || sid === 'apprentice-magician') return by(c => (mineC(c) ? 5000 : 0) + val(d, c), 1);
    if (good[sid]) { const B = d.att; if (B) { const m = [B.a, B.t].find(x => x !== 'D' && x.ctrl === this.p); if (m && L.includes(m)) return [L.indexOf(m)]; } return by(c => (mineC(c) ? 5000 : 0) + d.atk(c), 1); }
    if (sid === 'armory-arm') return by(c => (mineC(c) ? 5000 : 0) + d.atk(c), 1);
    if (L[0].loc === 'gy') { if (sid === 'magician-of-faith') return by(c => this.spellWorth(c), 1); return by(c => c.def.atk + (c.def.effect ? 200 : 0) + (sid === 'junk-synchron' && c.id === 'doppelwarrior' ? 900 : 0), q.min); }
    if (sid === 'book-of-moon' || sid === 'shrink') { const B = d.att; if (B) { const m = [B.a, B.t].find(x => x !== 'D' && x.ctrl !== this.p); if (m && L.includes(m)) return [L.indexOf(m)]; } return by(c => (mineC(c) ? -9000 : 0) + d.atk(c), 1); }
    const n = L.filter(c => !mineC(c)).length; return by(kill, Math.max(q.min, Math.min(q.max, n)));
  }
  spellWorth(c) { return { 'monster-reborn': 100, 'lightning-vortex': 70, 'dark-magic-attack': 60, 'thousand-knives': 65, 'magical-dimension': 60, 'smashing-ground': 80, 'swords-of-revealing-light': 60 }[c.id] || 30; }
  want(d, c, now) { // search and summon preference
    const p = this.p, H = d.p[p].hand, has = id => H.some(x => x.id === id), F = this.mine(d); let v = c.def.atk || 500; if (c.def.effect) v += 250;
    if (now) return v + (c.def.tuner && F.length > 1 ? 200 : 0);
    if (c.def.level >= 5) v -= 900; v -= H.filter(x => x.id === c.id).length * 500;
    if (c.name === undefined && c.def.name.startsWith('Elemental HERO')) {
      const poly = has('polymerization') || has('miracle-fusion'), pool = [...H, ...F];
      if (poly) for (const f of d.p[p].extra) { const m = f.def.mats || []; if (m.includes(c.def.name) && m.filter(n => n !== c.def.name).every(n => pool.some(x => d.isName(x, n)))) v += 2200 + f.def.atk / 4; }
      if (c.id === 'elemental-hero-stratos') v += 1500;
    }
    if (c.def.set === undefined && c.def.name.startsWith('Blackwing')) { if (c.id.includes('kalut')) v += 900; if (c.id.includes('gale')) v += 1200; if (c.id.includes('bora')) v += 700; }
    if (c.def.tuner && !H.some(x => x.def.tuner) && !F.some(x => x.up && x.def.tuner)) v += 1500; return v;
  }
  q_yn(d, q) { if (q.why === 'mdkill') return this.foes(d).length ? 1 : 0; return 1; }
  q_opt(d, q) {
    const c = q.src ? d.cards.get(q.src) : null;
    if (q.why === 'pos') { const a = c.id === 'vice-dragon' && c.loc === 'hand' ? 1000 : c.def.atk, t = this.threat(d); if (c.id === 'elemental-hero-rampart-blaster') return this.foes(d).length ? 1 : 0; const canAtk = d.tp === this.p && (d.phase === 'MP1' || d.phase === 'BP') && d.turn > 1; if (canAtk && (a > t || !this.foes(d).length)) return 0; return a >= Math.max(1400, t) || a > c.def.def && a >= 1900 && a >= t ? 0 : 1; }
    if (q.why === 'coin') return Math.random() < .5 ? 0 : 1; if (q.why === 'free') return 0;
    if (q.why === 'syn') { let b = 0, bv = 1e9; q.combos.forEach((g, i) => { const v = g.reduce((s, u) => s + val(d, d.cards.get(u)), 0); if (v < bv) { bv = v; b = i; } }); return b; }
    if (q.why === 'atkT') { if (this.plan) { const i = q.uids.indexOf(this.plan.t); this.plan = null; if (i >= 0) return i; } let b = -1, bv = 0; q.uids.forEach((u, i) => { const v = this.atkScore(d, c, u ? d.cards.get(u) : null); if (v > bv) { bv = v; b = i; } }); return b >= 0 ? b : q.labels.length > q.uids.length ? q.labels.length - 1 : 0; }
    return 0;
  }
  atkScore(d, a, t) {
    let av = d.atk(a); const p = this.p; if (a.id === 'elemental-hero-rampart-blaster' && a.pos === 'def') return av / 2;
    if (!t) return av + 100;
    if (a.id === 'cyber-dragon-zwei') av += 300;
    if (d.set(a, 'Elemental HERO') && [0, 1].some(q => d.p[q].fz && d.p[q].fz.up && d.p[q].fz.id === 'skyscraper') && t.up && d.atk(t) > av) av += 1000;
    if (d.set(a, 'Blackwing') && d.p[p].hand.some(c => c.id.includes('kalut'))) av += 1200;
    if (!t.up) return av >= 1600 ? 300 + (d.pierces(a) ? 300 : 0) : 0;
    const tv = t.pos === 'atk' ? d.atk(t) : d.dfn(t), am = t.id === 'blackwing-armor-master' && d.active(t);
    if (av > tv) return am ? 0 : 500 + val(d, t) / 5 + (t.pos === 'atk' ? av - tv : d.pierces(a) ? av - tv : 0) + (av - tv >= d.p[1 - p].lp && t.pos === 'atk' ? 1e5 : 0);
    if (av === tv && t.pos === 'atk' && val(d, t) > val(d, a) + 300) return 200;
    if (a.id === 'blackwing-armor-master' && d.active(a) && av < tv) return 60;
    return 0;
  }
  q_battle(d, q) {
    let b = null, bv = 0;
    q._A.forEach((x, i) => {
      if (x.a === 'atk') q.acts[i].t.forEach(u => { const t = u ? d.cards.get(u) : null; let v = this.atkScore(d, x.c, t); if (v > 0) { v += t ? 1000 : 0; if (t) v += 500 - Math.max(0, d.atk(x.c) - (t.up ? d.atk(t) : 0)) / 10; if (v > bv) { bv = v; b = { i, t: u }; } } });
      if (x.a === 'act' && x.c.id === 'speed-warrior') { bv = 1e6; b = { i, t: null }; }
    });
    if (b) { this.plan = b; return b.i; } return q._A.findIndex(x => x.a === 'm2');
  }
  q_trig(d, q) {
    const A = q._A; if (!q.pass) return 0;
    for (let i = 0; i < A.length; i++) {
      const { c, e } = A[i];
      if (c.id === 'elemental-hero-stratos' && e.label.startsWith('Phá') && (!d.sts(1 - this.p).length || A.some(a => a.c === c && a.e.label.startsWith('Lấy') && d.sts(1 - this.p).length < 2))) continue;
      if (c.id === 'junk-destroyer' && !d.field(1 - this.p).length) continue;
      if (c.id === 'blackwing-silverwind-the-ascendant') { const T = d.targets(e, c, this.p).filter(x => x.ctrl !== this.p); if (!T.length) continue; }
      if (c.id === 'chaos-king-archfiend') { const t = d.att && d.att.t; if (!t || t === 'D' || !t.up || t.pos !== 'atk' || d.dfn(t) >= d.atk(t)) continue; }
      if (c.id === 'blackwing-elphin-the-raven') { if (!this.foes(d).some(x => x.up && x.pos === 'atk' && d.atk(x) > 2200 && d.dfn(x) < 2200) && !this.foes(d).some(x => !x.up)) continue; }
      if (c.id === 'turbo-synchron' && e.label.startsWith('Chuyển')) { const t = d.att.t; if (d.dfn(t) > d.atk(t)) continue; }
      if (c.id === 'battle-fader' && this.p !== d.tp && d.att && d.atk(d.att.a) < 1500 && d.p[this.p].lp > 3000) continue;
      return i;
    }
    return -1;
  }
  danger(d) { // is the current attack bad for me
    const B = d.att; if (!B) return 0; const av = d.atk(B.a);
    if (B.t === 'D') return av; const t = B.t, tv = t.up ? (t.pos === 'atk' ? d.atk(t) : d.dfn(t)) : (t.pos === 'atk' ? d.atk(t) : t.def.def);
    if (av < tv) return 0; return val(d, t) * .6 + (t.pos === 'atk' ? av - tv : 0);
  }
  q_chain(d, q) {
    const p = this.p, A = q._A, last = d.chain[d.chain.length - 1], foe = last && last.p !== p, me = d.p[p], opp = d.p[1 - p];
    let b = -1, bv = 0; const dang = d.att && d.att.a.ctrl !== p && !d.att.negated ? this.danger(d) : 0;
    A.forEach(({ c, e }, i) => {
      let v = 0; const id = c.id, aim = foe && last.t.some(t => t.c.ctrl === p && d.onField(t.c)), hurt = foe && (last.destroys || ['monster-reborn', 'polymerization', 'power-bond', 'miracle-fusion', 'limiter-removal', 'black-whirlwind', 'magic-cylinder', 'enemy-controller'].includes(last.c.id));
      if (d.chain.some(L => L.p === p && L.c.id === id) && !e.neg) return;
      const pending = d.chain.some(L => L.p === p && ['mirror-force', 'sakuretsu-armor', 'magic-cylinder', 'draining-shield', 'negate-attack', 'scrap-iron-scarecrow', 'threatening-roar', 'waboku', 'compulsory-evacuation-device', 'cybernetic-hidden-technology', 'book-of-moon'].includes(L.c.id));
      if (e.neg && foe) { v = hurt ? 900 : id === 'dark-paladin' ? (me.hand.length > 1 && last.c.id !== 'swords-of-revealing-light' ? 300 : 0) : 0; if (id === 'stardust-dragon') { v = last.t.some(t => t.c.ctrl === p) || ['dark-hole', 'mirror-force', 'torrential-tribute', 'lightning-vortex', 'burst-stream-of-destruction'].includes(last.c.id) ? 900 : 0; } }
      else switch (id) {
        case 'mirror-force': v = !pending && dang > 700 ? 900 + 200 * this.foes(d).length : 0; break;
        case 'sakuretsu-armor': case 'magic-cylinder': case 'cybernetic-hidden-technology': v = !pending && dang > 900 ? 1000 : 0; if (id === 'cybernetic-hidden-technology' && v) v = d.atk(d.att.a) >= 2300 ? 600 : 0; break;
        case 'draining-shield': case 'scrap-iron-scarecrow': case 'negate-attack': v = !pending && dang > 700 ? 850 : 0; break;
        case 'waboku': v = !pending && dang > 1300 ? 500 : 0; break;
        case 'threatening-roar': v = q.win === 'bpStart' && d.tp !== p && this.foes(d).reduce((s, x) => s + (x.up && x.pos === 'atk' ? d.atk(x) : 0), 0) > 1800 ? 600 : 0; break;
        case 'trap-hole': case 'bottomless-trap-hole': v = 900; break;
        case 'torrential-tribute': { const m = this.mine(d).reduce((s, x) => s + val(d, x), 0), o = this.foes(d).reduce((s, x) => s + val(d, x), 0); v = d.tp !== p && o > m + 1200 ? 800 : 0; break; }
        case 'compulsory-evacuation-device': v = !pending && this.foes(d).some(x => x.up && x.def.extra) && d.tp !== p ? 900 : !pending && dang > 1600 ? 500 : 0; break;
        case 'call-of-the-haunted': v = (q.win === 'phase' && d.phase === 'EP' && d.tp !== p || dang > 1500 && d.att.t === 'D') && Math.max(0, ...me.gy.filter(x => mon(x) && d.canSS(p, x)).map(x => x.def.atk)) >= 1700 ? 500 : 0; break;
        case 'graceful-revival': v = q.win === 'phase' && d.phase === 'EP' && d.tp !== p && me.hand.some(x => x.def.tuner) ? 400 : 0; break;
        case 'dust-tornado': case 'mystical-space-typhoon': v = d.sts(1 - p).some(x => x.up && ['Continuous', 'Equip', 'Field'].includes(x.def.sub) || x.id === 'swords-of-revealing-light' && x.up) ? 500 : (d.phase === 'EP' && d.tp !== p && d.sts(1 - p).some(x => !x.up)) ? 450 : 0; break;
        case 'raigeki-break': v = me.hand.length > 1 && (dang > 1400 || (d.phase === 'EP' && d.tp !== p && this.threat(d) > this.power(d))) ? 600 : 0; break;
        case 'book-of-moon': v = !pending && dang > 1200 ? 500 : 0; break;
        case 'enemy-controller': v = !pending && e.label.startsWith('Đổi') && dang > 1000 && d.att && d.att.a.pos === 'atk' ? 500 : 0; break;
        case 'magical-dimension': v = this.foes(d).some(x => x.up && d.atk(x) >= 1900) && (dang > 900 || aim) ? 700 : 0; break;
        case 'fiendish-chain': v = d.att ? (dang > 1300 && d.targets(e, c, p).includes(d.att.a) ? 600 : 0) : d.tp !== p && this.foes(d).some(x => x.up && x.def.extra && x.def.effect) ? 500 : 0; break;
        case 'hero-signal': v = 900; break; case 'delta-crow-anti-reverse': v = d.sts(1 - p).filter(x => !x.up).length >= 1 && d.tp === p ? 600 : 0; break;
        case 'limiter-removal': { const B = d.att; if (B && d.dmg && B.a.ctrl === p && B.a.def.race === 'Machine') { const s = d.atk(B.a) * 2 - (B.t === 'D' ? 0 : B.t.pos === 'atk' ? d.atk(B.t) : 1e6); v = s >= opp.lp ? 2000 : B.t !== 'D' && B.t.up && d.atk(B.a) <= (B.t.pos === 'atk' ? d.atk(B.t) : 0) && d.atk(B.t) > 2400 ? 500 : 0; } break; }
        case 'shrink': case 'rush-recklessly': case 'reinforcements': case 'blackwing-kalut-the-moon-shadow': { const B = d.att; if (!B || !d.dmg) break; const m = B.a.ctrl === p ? B.a : B.t, o = m === B.a ? B.t : B.a; if (m === 'D') break; const boost = { 'rush-recklessly': 700, 'reinforcements': 500, 'blackwing-kalut-the-moon-shadow': 1400 }[id] || 0; const mv = m === B.a || m.pos === 'atk' ? d.atk(m) : d.dfn(m); if (m !== B.a && m.pos === 'def') break;
          if (o === 'D') { if (d.atk(m) + boost >= opp.lp && d.atk(m) < opp.lp) v = 1000; break; } const ov = o === B.a || o.pos === 'atk' ? d.atk(o) : d.dfn(o); const nv = id === 'shrink' ? [mv, ov - (o.pos === 'atk' || o === B.a ? Math.ceil(d.origAtk(o) / 2) : 0)] : [mv + boost, ov]; if (mv <= ov && nv[0] > nv[1]) v = 700; break; }
        case 'shield-warrior': { const B = d.att, m = B.a.ctrl === p ? B.a : B.t, o = m === B.a ? B.t : B.a; if (o !== 'D' && m !== 'D') { const mv = m === B.a || m.pos === 'atk' ? d.atk(m) : d.dfn(m), ov = o === B.a || o.pos === 'atk' ? d.atk(o) : d.dfn(o); v = mv <= ov && val(d, m) > 1500 ? 500 : 0; } break; }
        case 'scapegoat': v = d.phase === 'EP' && d.tp !== p ? 300 : dang > 1200 && d.att.t === 'D' ? 700 : 0; break;
        case 'speed-warrior': v = 0; break;
      }
      if (aim && ['book-of-moon'].includes(id)) v = 0;
      if (v > bv) { bv = v; b = i; }
    });
    return b;
  }
  // ----- main phase -----
  q_main(d, q) {
    if (this.turn !== d.turn) { this.turn = d.turn; this.done = {}; }
    let b = -1, bv = 0;
    q._A.forEach((x, i) => { if (!x.c) return; const k = x.a + x.c.uid + ':' + x.i; if ((this.done[k] || 0) >= 2) return; const v = this.score(d, x, q); if (v > bv) { bv = v; b = i; } });
    if (b >= 0) { const x = q._A[b], k = x.a + x.c.uid + ':' + x.i; this.done[k] = (this.done[k] || 0) + 1; return b; }
    const bp = q._A.findIndex(x => x.a === 'bp');
    if (bp >= 0 && this.mine(d).some(c => d.attackTargets(c).some(t => this.atkScore(d, c, t === 'D' ? null : t) > 0))) return bp;
    // set what is left before ending
    return q._A.findIndex(x => x.a === 'end');
  }
  score(d, x, q) {
    const p = this.p, c = x.c, id = c.id, me = d.p[p], opp = d.p[1 - p], F = this.mine(d), E = this.foes(d), T = this.threat(d), P = this.power(d), mp1 = d.phase === 'MP1', bpSoon = mp1 && d.turn > 1 && !me.f.noBP, H = me.hand;
    const willBattle = bpSoon && F.concat([]).some(m => d.attackTargets(m).some(t => this.atkScore(d, m, t === 'D' ? null : t) > 0));
    const lvlN = c.def.level;
    if (x.a === 'syn') {
      const C = d.synCombos(p, c).map(g => ({ g, v: g.reduce((s, m) => s + val(d, m), 0) })).sort((a, b) => a.v - b.v)[0]; let w = c.def.atk + 700; if (id === 'junk-warrior') w += 300; if (id === 'junk-destroyer') w += 700 * Math.min(C.g.length - 1, d.field(1 - p).length); if (id === 'colossal-fighter') w = d.cont(c, 'a') * 0 + 2800 + 100 * [0, 1].reduce((s, k) => s + d.p[k].gy.filter(z => z.def.race === 'Warrior').length, 0) + 500; if (id === 'stardust-dragon') w += 500; if (id === 'red-dragon-archfiend') w += 300; if (id === 'blackwing-silverwind-the-ascendant') w += 200; if (id === 'armory-arm') w = P >= 1500 && C.g.length <= F.length - 1 ? 2600 : 900; if (id === 'junk-archer') w += E.length ? 500 : 0; if (id === 'blackwing-armor-master') w += 500;
      const biggest = Math.max(...C.g.map(m => d.atk(m))); if (biggest >= c.def.atk + 200) return 0;
      if (C.g.length >= 3 && w < C.v + 200) return 0; return w > C.v * .75 ? 3000 + w - C.v * .3 : 0;
    }
    if (x.a === 'ssp') { if (id === 'vice-dragon') return H.some(m => m.def.tuner) || F.some(m => m.def.tuner) || true ? 2600 : 0; if (id === 'red-eyes-darkness-dragon') { const a = 2400 + 300 * (me.gy.filter(z => z.def.race === 'Dragon').length + 1); return a >= 3000 && a > T ? 2500 : 0; } if (id === 'elemental-hero-bubbleman') return 1500; if (id.includes('gale') || id.includes('bora')) return 2700; return 2600; }
    if (x.a === 'ns') return this.nsScore(d, c, T, P, bpSoon);
    if (x.a === 'set') {
      if (c.def.flip) return 1450 - (F.length ? 50 : 0) ; const need = d.tribNeed(p, c); if (need) return 0; if (['junk-synchron', 'marauding-captain', 'elemental-hero-stratos', 'breaker-the-magical-warrior'].includes(id)) return 0;
      if (c.def.def >= 1500 && c.def.def > c.def.atk || c.def.atk < T || c.def.atk < 1300) return 500 + c.def.def / 5 + (['masked-dragon', 'shining-angel', 'apprentice-magician', 'cyber-larva'].includes(id) ? 300 : 0); return 0;
    }
    if (x.a === 'flip') { if (c.def.flip) return id === 'old-vindictive-magician' && !E.length ? 0 : 1600; return c.def.atk > T && c.def.atk >= 1000 ? 1300 : 0; }
    if (x.a === 'pos') { const a = d.atk(c), b = d.dfn(c); if (id === 'elemental-hero-rampart-blaster') return 0; if (c.pos === 'def') return bpSoon && (a > T || !E.length && a > 0) && a >= 1000 ? 1200 : 0; if (!mp1 || !bpSoon) return (a < T && a < 2400 && b > a - 500) || (a < T && b >= T) ? 350 : 0; return a < T && !d.attackTargets(c).some(t => this.atkScore(d, c, t === 'D' ? null : t) > 0) && (b >= T || a < 1500) ? 400 : 0; }
    if (x.a === 'sst') {
      const k = c.def; if (me.sz.filter(Boolean).length >= 4) return 0; if (k.sub === 'Field') return 0; if (k.kind === 'trap') return 210; if (['mystical-space-typhoon', 'book-of-moon', 'enemy-controller', 'shrink', 'rush-recklessly', 'scapegoat', 'magical-dimension', 'limiter-removal'].includes(id)) return q._A.some(z => z.a === 'bp') && id !== 'scapegoat' ? 40 : 205; return 0;
    }
    return this.actScore(d, x, { p, c, id, me, opp, F, E, T, P, mp1, bpSoon, willBattle, H });
  }
  nsScore(d, c, T, P, bpSoon) {
    const p = this.p, F = this.mine(d), H = d.p[p].hand, E = this.foes(d), id = c.id, need = d.tribNeed(p, c), free = d.freeNS(p, c, false); let a = c.def.atk;
    if (id === 'proto-cyber-dragon' || id === 'cyber-dragon-zwei') a += 200;
    if (need && !free) { const av = F.filter(m => d.tribOk(m)).map(m => [val(d, m), d.tribVal(m, c)]).sort((x, y) => x[0] / x[1] - y[0] / y[1]); let s = 0, n = 0; for (const [v, k] of av) { if (n >= need) break; s += v; n += k; } if (id === 'dark-magician-girl') a += 300 * d.p[p].gy.filter(z => z.id === 'dark-magician').length; if (id === 'strong-wind-dragon' && F.some(m => m.def.race === 'Dragon')) a += 900; return a + 200 > s && (a > T || a >= 2400) ? 1500 + a - s * .5 : 0; }
    if (c.def.flip) return 0;
    let v = 1000 + a / 2; const space = d.freeM(p) > 1;
    if (id === 'kaibaman') return H.some(m => m.id === 'blue-eyes-white-dragon') ? 2600 : 300; if (id === 'black-dragons-chick') return H.some(m => m.id === 'red-eyes-black-dragon') ? 2600 : 200;
    if (id === 'lord-of-d') return H.some(m => m.id === 'the-flute-of-summoning-dragon') && H.filter(m => m.def.race === 'Dragon').some(m => m.def.level >= 7) ? 2700 : 700;
    if (id === 'junk-synchron') return space && d.p[p].gy.some(m => mon(m) && m.def.level <= 2) ? 2800 : F.some(m => m.up && [2, 4, 5].includes(m.def.level)) ? 2500 : 900;
    if (id.includes('blizzard')) return space && d.p[p].gy.some(m => mon(m) && d.set(m, 'Blackwing') && m.def.level <= 4) ? 2800 : F.length ? 1500 : 500;
    if (id === 'elemental-hero-stratos') return 2700; if (id === 'marauding-captain') return H.some(m => mon(m) && m.def.level <= 4 && m !== c) ? 2300 : 1200; if (id === 'breaker-the-magical-warrior') return d.sts(1 - p).length ? 2400 : 1800; if (id === 'kaiser-sea-horse') v += 400; if (id === 'skilled-dark-magician') v += 300;
    if (id === 'blackwing-sirocco-the-dawn' || id === 'big-piece-golem' || id === 'blackwing-elphin-the-raven') v += 600;
    if (c.def.tuner) { const L = d.p[p].extra.filter(s => s.def.sub === 'Synchro' && F.some(m => m.up && !m.def.tuner && m.def.level + c.def.level === s.def.level && (!s.def.syn.t || s.def.syn.t(d, c)))); if (L.length) return 2500; if (a < 1300) return a > T && bpSoon && !E.length ? 700 : 0; }
    if (a < 1000 && id !== 'speed-warrior') return bpSoon && !E.length && !d.sts(1 - p).length ? 600 : 0; if (id === 'speed-warrior') return bpSoon && (T < 1800) ? 1500 : 0;
    if (a < T && !(c.def.pierce && a > 1700) && a < 1900) return a >= 1800 ? 550 : 200; return v;
  }
  actScore(d, x, o) {
    const { p, c, id, me, opp, F, E, T, P, bpSoon, willBattle, H, mp1 } = o, up = E.filter(m => m.up), sumE = L => L.reduce((s, m) => s + val(d, m), 0), hidden = d.sts(1 - p).filter(s => !s.up).length;
    switch (id) {
      case 'polymerization': case 'power-bond': case 'miracle-fusion': { const O = id === 'miracle-fusion' ? { from: ['field', 'gy'], ban: true, f: (d, f) => d.set(f, 'Elemental HERO') } : id === 'power-bond' ? { from: ['hand', 'field'], f: (d, f) => f.def.race === 'Machine' } : { from: ['hand', 'field'] }; const L = d.fusions(p, O); const b = max(L, f => f.def.atk); if (!b) return 0; const lost = Math.max(0, ...F.filter(m => m.up && (b.def.mats || []).includes(d.name(m))).map(m => d.atk(m))); if (b.def.atk < lost + 200) return 0;
        if (id === 'power-bond') { const n = b.def.atk * 2; if (!bpSoon) return 0; const kill = b.id === 'cyber-twin-dragon' ? n * 2 : n; const wall = E.length ? Math.min(...E.map(m => m.up ? (m.pos === 'atk' ? d.atk(m) : 0) : 0)) : 0; return kill - wall * 1 >= opp.lp || me.lp > b.def.atk + 1500 && n > T + 500 ? 2900 : 0; } return 2850 + b.def.atk / 20; }
      case 'burst-stream-of-destruction': return sumE(E) >= 2500 || E.length >= 2 ? 2500 : 0;
      case 'trade-in': case 'cards-of-consonance': case 'tuning': case 'e-emergency-call': case 'resonator-call': return 2950;
      case 'the-flute-of-summoning-dragon': return H.some(m => m.def.race === 'Dragon' && m.def.level >= 5) ? 2950 : 0;
      case 'white-dragon-ritual': return 2300; case 'fusion-recovery': return 2000; case 'the-warrior-returning-alive': return me.gy.some(m => m.id === 'elemental-hero-stratos' || m.id === 'junk-synchron' || m.def.race === 'Warrior' && m.def.atk >= 1500) ? 1900 : 300;
      case 'kaibaman': case 'black-dragons-chick': return 2900;
      case 'paladin-of-white-dragon': return !bpSoon || !E.length === false && P < T ? 1500 : 1400;
      case 'skilled-dark-magician': return 2600; case 'breaker-the-magical-warrior': return d.sts(1 - p).length ? 2300 : 0;
      case 'dark-magic-attack': return d.sts(1 - p).length >= 1 ? 2400 + 100 * d.sts(1 - p).length : 0;
      case 'thousand-knives': case 'smashing-ground': case 'soul-taker': case 'fissure': { if (!E.length) return 0; const b = max(up.length ? up : E, m => val(d, m)); return id === 'fissure' && up.length > 1 && T >= P ? 300 : val(d, b) >= 1500 ? 2200 : 700; }
      case 'hammer-shot': { const b = max(d.allMons().filter(m => m.pos === 'atk'), m => d.atk(m)); return b && b.ctrl !== p && d.atk(b) >= 1700 ? 2250 : 0; }
      case 'sages-stone': return 2900; case 'dark-magic-curtain': return me.lp >= 3000 && (T > P || !F.length) && T < 2500 ? 1600 : 0;
      case 'magical-dimension': return E.length && T >= 1900 && F.some(m => val(d, m) < 1500) ? 2000 : 0; case 'magic-formula': return 1700;
      case 'inferno-fire-blast': return opp.lp <= 2400 ? 9000 : (mp1 && bpSoon && F.some(m => m.id === 'red-eyes-black-dragon' && d.attackTargets(m).some(t => this.atkScore(d, m, t === 'D' ? null : t) > 600))) ? 0 : 1500;
      case 'time-wizard': return sumE(E) > sumE(F) + 800 && me.lp > 3000 ? 1500 : 0;
      case 'stamping-destruction': case 'mystical-space-typhoon': return d.sts(1 - p).length ? (willBattle && hidden || d.sts(1 - p).some(s => s.up)) ? 2350 : id === 'stamping-destruction' ? 1200 : 0 : 0;
      case 'elemental-hero-thunder-giant': return E.some(m => m.up && d.origAtk(m) < d.atk(c) && val(d, m) > 1300) && H.length ? 2100 : 0; case 'elemental-hero-tempest': return 0;
      case 'skyscraper': return F.some(m => d.set(m, 'Elemental HERO')) || H.some(m => mon(m)) ? 1800 : 0;
      case 'cyber-dragon-zwei': return H.some(m => ['polymerization', 'power-bond'].includes(m.id)) ? 2400 : 0; case 'limiter-removal': return 0;
      case 'quillbolt-hedgehog': return d.freeM(p) > 1 || F.some(m => m.def.tuner) ? 2750 : 0;
      case 'junk-archer': return E.length ? 2600 : 0; case 'armory-arm': return c.loc === 'mz' ? (F.some(m => m !== c && m.up && d.atk(m) >= 1500 && m.pos === 'atk') ? 2650 : 0) : 0;
      case 'blackwing-gale-the-whirlwind': return up.some(m => d.atk(m) >= 1300) ? 2650 : 0;
      case 'blackwing-sirocco-the-dawn': { if (!bpSoon) return 0; const o2 = F.filter(m => m !== c && m.up && d.set(m, 'Blackwing')); const tot = o2.reduce((s, m) => s + d.atk(m), 0) + d.atk(c); return o2.length && T >= P && tot > T && T > 0 ? 1100 : 0; }
      case 'blackwing-ghibli-the-searing-wind': return bpSoon && c.pos === 'atk' && d.origAtk(c) < 1000 ? 1300 : 0; case 'black-whirlwind': return 2960;
      case 'blackwing-armor-master': return 2000; case 'black-winged-dragon': return E.length ? 2000 : 0; case 'delta-crow-anti-reverse': return hidden ? 2400 : 0;
      case 'monster-reborn': { const L = [...me.gy, ...opp.gy].filter(m => mon(m) && d.canSS(p, m)); const b = Math.max(0, ...L.map(m => m.def.atk)); return b >= 2300 || b >= 1900 && (b > T || !F.length) ? 2500 : 0; }
      case 'book-of-moon': return bpSoon && T >= P && P > 0 && up.some(m => d.atk(m) === T && m.def.def < P) ? 1100 : 0;
      case 'enemy-controller': { if (x.e.label.startsWith('Đổi')) return bpSoon && T >= P && P > 0 && up.some(m => d.atk(m) === T && m.pos === 'atk' && d.dfn(m) < P) ? 1100 : 0; const m = F.find(m => val(d, m) < 1200); return m && bpSoon && T >= 2000 && T > P ? 1500 : 0; }
      case 'swords-of-revealing-light': return T > P && E.length || !F.length && E.length ? 1000 : 0;
      case 'lightning-vortex': return up.length >= 2 || T > P && T >= 2000 ? 2300 : 0; case 'dark-hole': return sumE(E) > sumE(F) + 1700 ? 2700 : 0;
      case 'shrink': case 'rush-recklessly': case 'reinforcements': case 'waboku': case 'threatening-roar': return 0; case 'raigeki-break': return 0;
      case 'call-of-the-haunted': return bpSoon && Math.max(0, ...me.gy.filter(m => mon(m) && d.canSS(p, m)).map(m => m.def.atk)) > T ? 1500 : 0; case 'graceful-revival': return H.some(m => m.def.tuner) || F.some(m => m.def.tuner) ? 1300 : 0;
      case 'compulsory-evacuation-device': return up.some(m => m.def.extra) ? 1500 : 0; case 'fiendish-chain': return up.some(m => m.def.effect && m.def.extra) ? 800 : 0; case 'dust-tornado': return willBattle && hidden ? 1500 : 0;
      case 'cybernetic-hidden-technology': return 0; case 'scapegoat': return 0;
    }
    return 0;
  }
}
