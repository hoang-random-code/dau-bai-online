import { CARDS } from './cards.js'; import { DECKS } from './decks.js'; import { cardArt } from '../art/art.js'; import { RULES } from './rules.js'; import { STATS } from './stats.js';
import { HostRoom, GuestRoom, SoloRoom } from './game.js'; import { randId } from './net.js';
const $ = s => document.querySelector(s), app = $('#app'), layer = $('#layer');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS = { get(k) { try { return JSON.parse(localStorage.getItem('sd.' + k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem('sd.' + k, JSON.stringify(v)); } catch (e) { } }, del(k) { try { localStorage.removeItem('sd.' + k); } catch (e) { } } };
const canOnline = () => { const h = location.hostname; return !/(^|\.)(claude\.ai|claudeusercontent\.com|claude\.site)$/.test(h) && !window.claude && !window.__noNet && typeof WebSocket !== 'undefined' && !!(window.crypto && crypto.subtle); };
const relays = () => window.__relays || undefined;
let room = null, page = 'home', arg = null, sel = [], selKey = '', lastLog = 0, toasts = [], toasting = false, sheet = null, said = null, artN = 0;

// ---------- card drawing ----------
const kindOf = c => c.kind === 'spell' ? 'spell' : c.kind === 'trap' ? 'trap' : c.token ? 'token' : c.sub === 'Fusion' ? 'fusion' : c.sub === 'Synchro' ? 'synchro' : c.sub === 'Ritual' ? 'ritual' : c.sub === 'Normal' ? 'normal' : 'effect';
const art = id => cardArt(id, 'a' + (++artN % 100000));
const BACK = '<div class="back"><svg viewBox="0 0 100 132" preserveAspectRatio="none"><g fill="none" stroke="#c98aa0" stroke-width="2"><path d="M10 10h80v112H10z"/><path d="M50 22 82 66 50 110 18 66z"/><path d="M50 40 68 66 50 92 32 66z"/></g><circle cx="50" cy="66" r="7" fill="#f0c35a"/></svg></div>';
function face(id, o = {}) { const c = CARDS[id]; const st = c.kind === 'monster' ? `<div class="st"><span class="lv">${c.level}★</span><span>${o.a ?? c.atk}/${o.d ?? c.def}</span></div>` : `<div class="st"><span>${c.sub === 'Normal' ? '' : c.sub}</span></div>`; return `<div class="face" style="--kc:var(--k-${kindOf(c)})"><div class="nm">${esc(c.name)}</div><div class="ar">${art(id)}</div>${st}</div>`; }
const KN = { spell: 'Spell', trap: 'Trap', token: 'Token', fusion: 'Fusion', synchro: 'Synchro', ritual: 'Ritual', normal: 'Quái thú thường', effect: 'Quái thú hiệu ứng' };
function detail(id, extra = '') {
  const c = CARDS[id], k = kindOf(c), T = c.kind === 'monster' ? [c.attr, c.race, `Cấp ${c.level}`, KN[k], ...(c.tuner ? ['Tuner'] : []), ...(c.flip ? ['Flip'] : [])] : [`${c.sub === 'Normal' ? '' : c.sub + ' '}${KN[k]}`];
  return `<div class="cd" style="--kc:var(--k-${k})"><div class="pic">${art(id)}</div><div><h3>${esc(c.name)}</h3><p class="gl">${esc(c.g)}</p></div><div class="ty">${T.map(x => `<span>${esc(x)}</span>`).join('')}${c.kind === 'monster' ? `<span><b>ATK ${c.atk}</b></span><span><b>DEF ${c.def}</b></span>` : ''}</div>${extra}<div class="tx">${esc(c.t)}</div></div>`;
}
const names = s => { const S = room && room.snap(); return [0, 1].map(p => S && S.seats[p] ? S.seats[p].name : 'Người chơi ' + (p + 1)); };
const txt = s => { const N = names(); return esc(s).replace(/\{([01])\}/g, (_, p) => esc(N[p])).replace(/\[\[([\w-]+)\]\]/g, (_, i) => CARDS[i] ? esc(CARDS[i].name) : i); };
const txtB = s => { const N = names(); return esc(s).replace(/\{([01])\}/g, (_, p) => esc(N[p])).replace(/\[\[([\w-]+)\]\]/g, (_, i) => CARDS[i] ? `<button data-do="card" data-id="${i}">${esc(CARDS[i].name)}</button>` : i); };

// ---------- sheets ----------
function openSheet(html, key) { sheet = key || 'x'; layer.innerHTML = `<div class="shade" data-do="shade"><div class="sheet" role="dialog" aria-modal="true">${html}<button class="btn wide" style="margin-top:12px" data-do="close">Đóng</button></div></div>`; }
function closeSheet() { sheet = null; layer.innerHTML = ''; }

// ---------- pages ----------
const top = (t, back = 'home') => `<div class="top"><button class="btn sm" data-do="go" data-to="${back}">Quay lại</button><h2>${t}</h2></div>`;
const deckTile = (d, on, act) => `<button class="deck${on ? ' on' : ''}" style="--dc:${d.color}" data-do="${act}" data-id="${d.id}">${art(d.main[0] === 'junk-synchron' ? 'junk-warrior' : d.id === 'rda' ? 'red-dragon-archfiend' : d.id === 'bw' ? 'blackwing-armor-master' : d.id === 'hero' ? 'elemental-hero-flame-wingman' : d.id === 'cyber' ? 'cyber-end-dragon' : d.main[0])}<div><b>${esc(d.name)}</b><small>${esc(d.sub)}</small>${STATS.win[d.id] ? `<small class="pct">Thắng ${STATS.win[d.id].toLocaleString('vi-VN')}% khi máy đấu thử</small>` : ''}</div></button>`;
const P = {
  home() {
    const nm = LS.get('name') || '', sv = LS.get('host'), so = LS.get('solo'), on = canOnline();
    return `<div class="page"><div class="hero"><div><h1>Song Đấu</h1><p style="margin-top:12px">Đấu bài theo luật gốc với các bộ bài thời Fusion và Synchro. Tạo phòng, gửi link, bạn bè mở ra là chơi.</p></div>
<div class="fan">${['dark-magician', 'blue-eyes-white-dragon', 'stardust-dragon'].map((id, i) => `<div style="transform:rotate(${(i - 1) * 11}deg);transform-origin:50% 130%;z-index:${i === 1 ? 2 : 1}">${face(id)}</div>`).join('')}</div></div>
<div class="panel"><label for="name">Tên của bạn</label><input id="name" maxlength="16" autocomplete="off" value="${esc(nm)}" placeholder="Ví dụ: Bi"></div>
<div class="menu"><button class="btn go" data-do="host" ${on ? '' : 'disabled'}>Tạo phòng mời bạn bè<small>${on ? 'Bạn nhận một link để gửi qua Zalo, Messenger' : 'Bản xem thử này không kết nối được, cần mở game ở link công khai'}</small></button>
${sv && on && Date.now() - sv.t < 864e5 ? `<button class="btn" data-do="rehost">Vào lại phòng đang dở</button>` : ''}
<button class="btn" data-do="solo">Đấu với máy<small>Tập làm quen trước khi đấu với bạn</small></button>${so && so.m && so.m.st === 'duel' ? `<button class="btn" data-do="resolo">Chơi tiếp ván với máy</button>` : ''}
<button class="btn" data-do="go" data-to="decks">Xem các bộ bài<small>${DECKS.length} bộ, ${new Set(DECKS.flatMap(d => [...d.main, ...d.extra])).size} lá khác nhau</small></button><button class="btn" data-do="go" data-to="rules">Luật chơi</button></div>
<p class="foot">Game do người hâm mộ tự làm để chơi với bạn bè, không chính thức và không liên quan đến Konami. Tên lá bài thuộc về chủ sở hữu của chúng. Hình trong game là hình vẽ riêng, không phải tranh gốc.</p></div>`;
  },
  rules: () => `<div class="page">${top('Luật chơi')}${RULES.map(([h, t], i) => `<details ${i < 3 ? 'open' : ''}><summary>${h}</summary><p>${esc(t)}</p></details>`).join('')}</div>`,
  decks: () => `<div class="page">${top('Các bộ bài')}<div class="decks">${DECKS.map(d => deckTile(d, false, 'deck')).join('')}</div>${STATS.games ? `<p class="foot">Tỷ lệ thắng tính từ ${STATS.games.toLocaleString('vi-VN')} ván máy đấu với máy, đổi lượt đi trước. Người thật chơi sẽ khác, đây chỉ là con số tham khảo.</p>` : ''}</div>`,
  deck() { const d = DECKS.find(x => x.id === arg), G = L => { const m = new Map(); L.forEach(i => m.set(i, (m.get(i) || 0) + 1)); return `<div class="grid">${[...m].map(([i, n]) => `<button data-do="card" data-id="${i}" aria-label="${esc(CARDS[i].name)}">${face(i)}${n > 1 ? `<span class="x">×${n}</span>` : ''}</button>`).join('')}</div>`; };
    const F = k => d.main.filter(i => CARDS[i].kind === k);
    return `<div class="page">${top(esc(d.name), 'decks')}<p>${esc(d.sub)}. Chạm vào lá bài để đọc hiệu ứng.</p>${[['Quái thú', F('monster')], ['Spell', F('spell')], ['Trap', F('trap')], ['Extra Deck', d.extra]].map(([h, L]) => `<h3 style="margin:18px 0 8px">${h} (${L.length})</h3>${G(L)}`).join('')}</div>`; },
};
function lobby(S) {
  const me = S.you, host = room instanceof HostRoom, solo = room.solo, my = me >= 0 ? S.seats[me] : null;
  const seat = p => { const s = S.seats[p]; if (!s) return `<div class="seat"><b>Đang chờ bạn</b><small>Gửi link để mời</small></div>`; const dn = s.deck && s.deck !== 'chosen' ? DECKS.find(d => d.id === s.deck).name : s.deck ? 'Đã chọn bộ bài' : 'Đang chọn bộ bài'; return `<div class="seat${s.ready ? ' ok' : ''}"><b>${esc(s.name)}${p === me ? ' (bạn)' : ''}</b><small>${p !== me && !s.on ? 'Mất kết nối' : esc(dn)}</small><small style="display:block">${s.ready ? 'Sẵn sàng' : 'Chưa sẵn sàng'}</small></div>`; };
  const net = solo ? '' : `<small><span class="dot${room.up ? ' on' : ''}"></span>${room.up ? 'Đã kết nối' : 'Đang kết nối…'}</small>`;
  return `<div class="page"><div class="top"><button class="btn sm" data-do="leave">Rời phòng</button><h2>${solo ? 'Đấu với máy' : 'Phòng đấu'}</h2>${net}</div>
${slow()}${host ? `<div class="panel"><b>Link mời bạn bè</b><div class="link"><input id="lk" readonly value="${esc(inviteUrl())}"><button class="btn go" data-do="copy">Chép link</button></div>${navigator.share ? '<button class="btn wide" style="margin-top:8px" data-do="share">Gửi qua ứng dụng khác</button>' : ''}<p class="foot" style="margin:10px 0 0">Bạn của bạn mở link là vào phòng, không cần tài khoản. Hãy giữ trang này mở trong lúc chơi, vì ván đấu chạy trên máy bạn.</p></div>` : ''}
<div class="seats">${seat(0)}${seat(1)}</div>${S.score[0] + S.score[1] ? `<p style="text-align:center;font-weight:700">Tỷ số ${S.score[0]} : ${S.score[1]}</p>` : ''}
${my ? `<h3 style="margin:18px 0 10px">Chọn bộ bài của bạn</h3><div class="decks">${DECKS.map(d => deckTile(d, my.deck === d.id, 'pickdeck')).join('')}</div>
${solo ? `<h3 style="margin:18px 0 10px">Bộ bài của máy</h3><select id="foe" aria-label="Bộ bài của máy"><option value="">Ngẫu nhiên</option>${DECKS.map(d => `<option value="${d.id}" ${room.foeDeck === d.id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select>` : ''}
<div style="position:sticky;bottom:0;padding:12px 0;background:var(--felt2)"><button class="btn go wide" data-do="ready" ${my.deck ? '' : 'disabled'}>${solo ? 'Bắt đầu' : my.ready ? 'Bỏ sẵn sàng' : 'Sẵn sàng'}</button></div>` : `<div class="panel">Phòng đã đủ hai người, bạn đang xem. Ván đấu sẽ hiện ở đây khi bắt đầu.</div>`}</div>`;
}
const inviteUrl = () => location.href.split('#')[0] + '#r=' + room.room + '.' + room.key;

// ---------- duel table ----------
const PH = { DP: 'Draw Phase', SP: 'Standby Phase', MP1: 'Main Phase 1', BP: 'Battle Phase', MP2: 'Main Phase 2', EP: 'End Phase' };
let V = null, S = null, acts = new Map(), pickable = new Map();
function prep() { // which cards react to a tap now
  acts = new Map(); pickable = new Map(); const r = V.req; if (!r) return;
  if (r.type === 'main' || r.type === 'battle') r.acts.forEach((a, i) => { if (a.uid) { if (!acts.has(a.uid)) acts.set(a.uid, []); acts.get(a.uid).push([a, i]); } });
  if (r.type === 'cards') r.cards.forEach((c, i) => pickable.set(c.u, i));
  if (r.type === 'chain' || r.type === 'trig') r.acts.forEach((a, i) => { if (!pickable.has(a.uid)) pickable.set(a.uid, i); });
  if (r.uids) r.uids.forEach((u, i) => { if (u) pickable.set(u, i); });
}
const cls = u => { let c = ''; if (acts.has(u)) c += ' can'; if (pickable.has(u)) c += V.req.type === 'cards' && sel.includes(pickable.get(u)) ? ' sel' : ' pick'; if (V.att && (V.att.a === u || V.att.t === u)) c += ' atk'; return c; };
function zone(c, st) {
  if (!c) return `<div class="z${st ? ' st' : ''}"></div>`; const m = 'pos' in c, k = c.id && CARDS[c.id]; let num = '';
  if (m && 'a' in c) { const f = (v, b) => `<span class="${v > b ? 'up' : v < b ? 'dn' : ''}">${v}</span>`; num = `<div class="num">${c.pos === 'atk' ? '' : ''}${f(c.a, k.atk)}/${f(c.d, k.def)}</div>`; }
  const ct = c.ct ? `<span class="ctr">${Object.values(c.ct)[0]}</span>` : '', ng = c.neg ? '<div class="negd">Vô hiệu</div>' : '';
  const own = !c.up && c.id ? `<div style="opacity:.62">${face(c.id)}</div>` : c.up ? face(c.id) : BACK;
  return `<button class="z${st ? ' st' : ''}${m && c.pos === 'def' ? ' def' : ''}${cls(c.u)}" data-do="tap" data-u="${c.u}" aria-label="${c.id ? esc(CARDS[c.id].name) : 'Lá úp'}"><div class="in">${own}</div>${num}${ct}${ng}</button>`;
}
function bar(p, side) {
  const x = V.pl[p], s = S.seats[p], n = Array.isArray(x.hand) ? x.hand.length : x.hand;
  return `<div class="bar${V.tp === p ? ' act' : ''}"><span class="who">${s.kind === 'remote' || side === 'op' && !room.solo ? `<span class="dot${(room instanceof GuestRoom ? room.on : s.on) ? ' on' : ''}"></span>` : ''}${esc(s.name)}</span><span class="lp">${x.lp}</span>
<span class="chip">Tay <b>${n}</b></span><span class="chip">Deck <b>${x.deck}</b></span><button class="chip${x.gy.some(c => cls(c.u)) ? ' can' : ''}" data-do="pile" data-p="${p}" data-z="gy">Mộ <b>${x.gy.length}</b></button><button class="chip${Array.isArray(x.extra) && x.extra.some(c => acts.has(c.u)) ? ' can' : ''}" data-do="pile" data-p="${p}" data-z="extra">Extra <b>${Array.isArray(x.extra) ? x.extra.length : x.extra}</b></button></div>`;
}
const fz = p => { const c = V.pl[p].fz; return c ? `<button class="fz${cls(c.u)}" data-do="tap" data-u="${c.u}" aria-label="Field Spell">${c.up ? art(c.id) : BACK}</button>` : `<div class="fz" style="display:grid;place-items:center">Field</div>`; };
const mini = (c, i, on) => `<div class="it"><button class="it" style="width:100%" data-do="opt" data-i="${i}"><div class="${on ? 'sel' : ''}">${c.id ? face(c.id, c) : BACK}</div>${where(c)}</button>${c.id ? `<button class="info" data-do="card" data-id="${c.id}" aria-label="Đọc hiệu ứng">i</button>` : ''}</div>`;
const LOC = { hand: 'trên tay', deck: 'trong Deck', gy: 'trong Mộ', extra: 'Extra Deck', mz: 'trên Sân', sz: 'trên Sân', fz: 'Field', ban: 'đã loại' };
const where = c => `${c.p === V.me ? 'Của bạn' : 'Đối thủ'}, ${LOC[c.loc] || ''}`;
const WHY = { attack: 'Đối thủ đang tấn công', summon: 'Có quái thú vừa ra Sân', set: 'Đối thủ vừa Set quái thú', phase: 'Đối thủ sắp chuyển phase', bpStart: 'Bắt đầu Battle Phase', dmg: 'Damage Step', mainEnd: 'Hết Main Phase', ep: 'End Phase', main: 'Chuỗi vừa xử lý xong' };
function askBox() {
  const r = V.req, over = V.over; if (over) {
    const w = over.winner, me = V.me, t = w < 0 ? 'Hòa' : me < 0 ? `${esc(S.seats[w].name)} thắng` : w === me ? 'Bạn thắng!' : 'Bạn thua ván này', y = { lp: 'LP về 0', deck: 'hết bài để rút', quit: 'đầu hàng', turns: 'quá 200 lượt' }[over.why];
    const my = me >= 0 ? S.seats[me] : null; return `<div class="ask"><div class="msg" style="font-size:22px">${t}<small>Lý do: ${y}. Tỷ số ${S.score[0]} : ${S.score[1]}</small></div><div class="btns">${my ? `<button class="btn go" data-do="again">${my.ready ? 'Đang chờ đối thủ' : 'Đấu tiếp'}</button><button class="btn" data-do="redeck">Đổi bộ bài</button>` : ''}<button class="btn" data-do="log">Nhật ký</button><button class="btn" data-do="leave">Rời phòng</button></div></div>`;
  }
  if (!r) return `<div class="ask idle"><div class="msg"><small>${V.wait >= 0 ? `Đang chờ ${esc(S.seats[V.wait].name)}…` : ''}${!room.solo && room instanceof GuestRoom && !room.on ? ' Chưa nghe thấy máy chủ phòng, đang kết nối lại.' : ''}</small></div></div>`;
  if (room.pend) return `<div class="ask idle"><div class="msg"><small>Đang gửi…</small></div></div>`;
  const src = r.src && r.src.id ? `<small>${esc(CARDS[r.src.id].name)}</small>` : '';
  if (r.type === 'main' || r.type === 'battle') {
    const B = r.acts.map((a, i) => a.a === 'bp' ? `<button class="btn go" data-do="ans" data-i="${i}">Vào Battle Phase</button>` : a.a === 'm2' ? `<button class="btn go" data-do="ans" data-i="${i}">Xong, sang Main Phase 2</button>` : a.a === 'end' && r.type === 'main' ? `<button class="btn" data-do="ans" data-i="${i}">Kết thúc lượt</button>` : '').join('');
    const can = [...acts.values()].some(L => r.type === 'main' || L.some(([a]) => a.a === 'atk')); return `<div class="ask"><div class="msg">${r.type === 'battle' ? (can ? 'Chạm quái thú viền vàng để tấn công' : 'Không còn quái thú nào tấn công được') : 'Lượt của bạn: chạm lá bài viền vàng để dùng'}</div><div class="btns">${B}</div></div>`;
  }
  if (r.type === 'cards') { const one = r.max === 1; return `<div class="ask"><div class="msg">${txt(r.msg)}${src}${one ? '' : `<small>Đã chọn ${sel.length}, cần ${r.min === r.max ? r.min : `${r.min} đến ${r.max}`}</small>`}</div><div class="strip">${r.cards.map((c, i) => mini(c, i, sel.includes(i))).join('')}</div><button class="btn go wide" data-do="ok" ${sel.length >= r.min && sel.length <= r.max ? '' : 'disabled'}>Xác nhận</button></div>`; }
  if (r.type === 'chain' || r.type === 'trig') { const last = V.chain[V.chain.length - 1]; return `<div class="ask"><div class="msg">${r.type === 'trig' ? esc(r.msg) : last ? `${last.p === V.me ? 'Bạn' : 'Đối thủ'} kích hoạt ${esc(CARDS[last.id].name)}. Bạn đáp lại không?` : `${WHY[r.win] || 'Bạn có thể đáp lại'}. Kích hoạt gì không?`}</div><div class="strip">${r.acts.map((a, i) => `<div class="it wd"><button class="it" style="width:100%" data-do="ans" data-i="${i}"><div class="pick">${face(a.card.id)}</div>${a.label ? esc(a.label) : 'Kích hoạt'}</button><button class="info" data-do="card" data-id="${a.card.id}" aria-label="Đọc hiệu ứng">i</button></div>`).join('')}</div>${r.pass ? `<button class="btn wide" data-do="ans" data-i="-1">Bỏ qua</button>` : ''}</div>`; }
  if (r.type === 'yn') return `<div class="ask"><div class="msg">${txt(r.msg)}${src}</div><div class="btns"><button class="btn go" data-do="ans" data-i="1">Có</button><button class="btn" data-do="ans" data-i="0">Không</button></div></div>`;
  if (r.type === 'opt') return `<div class="ask"><div class="msg">${txt(r.msg)}</div><div class="opts">${r.labels.map((l, i) => `<button class="btn" data-do="ans" data-i="${i}">${txt(l)}${r.uids && r.uids[i] ? stats(r.uids[i]) : ''}</button>`).join('')}</div></div>`;
  return '';
}
const find = u => { for (const x of V.pl) for (const c of [...x.mz, ...x.sz, x.fz, ...x.gy, ...x.ban, ...(Array.isArray(x.hand) ? x.hand : []), ...(Array.isArray(x.extra) ? x.extra : [])]) if (c && c.u === u) return c; return null; };
const stats = u => { const c = find(u); return c && 'a' in c && c.up ? ` · ${c.pos === 'atk' ? 'Thế công, ATK ' + c.a : 'Thế thủ, DEF ' + c.d}` : c && c.pos === 'def' ? ' · Thế thủ' : ''; };
function duel() {
  const me = V.me < 0 ? 0 : V.me, op = 1 - me, A = V.pl[me], B = V.pl[op], rev = a => a.slice().reverse(); prep(); const key = S.rq + (V.req ? V.req.type : ''); if (key !== selKey) { selKey = key; sel = []; }
  return `<div class="duel${V.req && ['cards', 'chain', 'trig'].includes(V.req.type) && !room.pend ? ' pr' : ''}"><div class="bar" style="padding:3px 8px"><span class="who" style="font-weight:600;font-size:13px">Lượt ${V.turn}: ${esc(S.seats[V.tp].name)}</span><button class="chip" data-do="log">Nhật ký</button>${V.me >= 0 ? `<button class="chip" data-do="menu">Tùy chọn</button>` : '<span class="chip">Đang xem</span>'}</div>
${bar(op, 'op')}<div class="rows"><div class="row">${rev(B.sz).map(c => zone(c, 1)).join('')}</div><div class="row">${rev(B.mz).map(c => zone(c)).join('')}</div>
<div class="mid">${fz(op)}<div class="ph"><b>${PH[V.ph] || ''}</b><small>${V.over ? 'Ván đấu kết thúc' : V.tp === V.me ? 'Lượt của bạn' : `Lượt của ${esc(S.seats[V.tp].name)}`}</small></div>${fz(me)}</div>
<div class="row">${A.mz.map(c => zone(c)).join('')}</div><div class="row">${A.sz.map(c => zone(c, 1)).join('')}</div></div>
${V.chain.length ? `<div class="chainbar">${V.chain.map((l, i) => `<span class="${l.p === me ? 'me' : ''}">Chain ${i + 1}: ${esc(CARDS[l.id].name)}</span>`).join('')}</div>` : ''}${bar(me, 'me')}
${Array.isArray(A.hand) && !(V.req && ['cards', 'chain', 'trig'].includes(V.req.type) && !room.pend) ? `<div class="hand" id="hand">${A.hand.map(c => `<button class="hc${cls(c.u)}" data-do="tap" data-u="${c.u}" aria-label="${esc(CARDS[c.id].name)}">${face(c.id)}</button>`).join('')}</div>` : ''}${askBox()}</div>`;
}
const ACT = { ns: 'Normal Summon', set: 'Set úp ở Thế thủ', ssp: 'Special Summon', sst: 'Set úp', flip: 'Flip Summon', syn: 'Synchro Summon', atk: 'Tấn công' };
function actLabel(a, c) { if (a.a === 'pos') return c && c.pos === 'atk' ? 'Chuyển sang Thế thủ' : 'Chuyển sang Thế công'; if (a.a === 'act') return a.label || 'Kích hoạt'; if (a.a === 'ns' && CARDS[a.id].level >= 5) return 'Normal Summon (cần Tribute nếu lá không miễn)'; return ACT[a.a]; }
function cardSheet(u) {
  const c = find(u); if (!c) return; if (!c.id) return openSheet('<p>Lá bài úp của đối thủ. Bạn chưa biết đó là lá gì.</p>');
  let x = ''; const L = acts.get(u) || []; if (L.length) x += `<div class="opts">${L.map(([a, i]) => `<button class="btn go" data-do="ans" data-i="${i}">${actLabel(a, c)}</button>`).join('')}</div>`;
  if ('pos' in c && c.up) x += `<div class="ty"><span>Hiện tại: ATK ${c.a}, DEF ${c.d}</span><span>${c.pos === 'atk' ? 'Thế công' : 'Thế thủ'}</span>${c.neg ? '<span>Hiệu ứng đang bị vô hiệu</span>' : ''}${c.nm ? `<span>Đang mang tên ${esc(c.nm)}</span>` : ''}</div>`;
  if (c.ct) x += `<div class="ty"><span>${Object.entries(c.ct).map(([k, n]) => k === 'turn' ? `Còn ${n} lượt` : `${n} ${{ spell: 'Spell', wedge: 'Wedge', feather: 'Black Feather' }[k]} Counter`).join(', ')}</span></div>`;
  if (c.eq) { const t = find(c.eq); if (t && t.id) x += `<div class="ty"><span>Gắn với ${esc(CARDS[t.id].name)}</span></div>`; } openSheet(detail(c.id, x), 'c' + u);
}
function pile(p, z) { const x = V.pl[p], L = x[z], own = p === V.me, N = { gy: 'Mộ', extra: 'Extra Deck' }[z]; if (!Array.isArray(L)) return openSheet(`<p>Extra Deck của đối thủ còn ${L} lá.</p>`); const g = K => `<div class="grid">${K.slice().reverse().map(c => `<button class="${acts.has(c.u) ? 'can' : ''}" data-do="tap" data-u="${c.u}">${face(c.id)}</button>`).join('')}</div>`;
  openSheet(`<h3 style="margin-bottom:10px">${N} của ${own ? 'bạn' : esc(S.seats[p].name)}</h3>${L.length ? g(L) : '<p>Chưa có lá nào.</p>'}${z === 'gy' && x.ban.length ? `<h3 style="margin:16px 0 10px">Đã loại khỏi cuộc chơi</h3>${g(x.ban)}` : ''}`); }

// ---------- event banners ----------
function news() {
  const L = V.logs.filter(l => l.n > lastLog); if (!V.logs.length) return; const first = lastLog === 0 && V.logs[V.logs.length - 1].n > 40; lastLog = V.logs[V.logs.length - 1].n; if (first) return;
  for (const l of L) { let h = null, t = 850; const mine = l.p === V.me;
    if (l.k === 'turn') h = `<div>${mine ? 'Đến lượt bạn' : `Lượt của ${esc(S.seats[l.p].name)}`}</div>`; else if (l.k === 'act' && !mine) { h = `${face(l.id)}<div>${txt(l.s)}</div>`; t = 1500; } else if (l.k === 'summon' && l.card && !mine) h = `${face(l.card)}<div>${txt(l.s)}</div>`; else if (l.k === 'attack') h = `<div>${txt(l.s)}</div>`; else if (l.k === 'dmg') h = [`<div>${esc(S.seats[l.p].name)} −${l.v} LP</div>`, 'dmg']; else if (l.k === 'coin' || l.k === 'negatk') h = `<div>${txt(l.s)}</div>`;
    if (h) toasts.push([Array.isArray(h) ? h[0] : h, Array.isArray(h) ? h[1] : '', t]); }
  if (toasts.length > 7) toasts.splice(0, toasts.length - 7); if (!toasting) runToast();
}
function runToast() { const t = toasts.shift(), el = $('#toast'); if (!t) { toasting = false; el.innerHTML = ''; return; } toasting = true; el.innerHTML = `<div class="toast ${t[1]}" role="status">${t[0]}</div>`; setTimeout(runToast, toasts.length > 3 ? t[2] * .6 : t[2]); }

// ---------- render ----------
let redeck = false;
function fit() { // card size from the space that is really free
  const d = $('.duel'), r = d && d.querySelector('.rows'); if (!r || !r.clientHeight) return; const h = r.clientHeight - r.querySelector('.mid').offsetHeight - 24;
  d.style.setProperty('--cw', Math.max(32, Math.min(d.clientWidth * .174, 92, h / 4.36)).toFixed(1) + 'px');
}
window.addEventListener('resize', fit);
function render() {
  const hs = $('#hand') ? $('#hand').scrollLeft : 0, y = window.scrollY, ae = document.activeElement && document.activeElement.id;
  if (!room) { app.innerHTML = (P[page] || P.home)(); return; }
  S = room.snap(); if (!S) { app.innerHTML = `<div class="page"><div class="top"><button class="btn sm" data-do="leave">Rời phòng</button><h2>Đang vào phòng</h2></div><div class="panel"><p><span class="dot${room.up ? ' on' : ''}"></span>${room.up ? 'Đã có mạng, đang tìm máy của chủ phòng.' : 'Đang kết nối…'}</p>${slow()}<p>Nếu chờ lâu, hãy nhắn chủ phòng mở lại trang game.</p></div></div>`; return; }
  V = S.view; if (S.st === 'lobby' || !V || (redeck && S.st === 'over')) { app.innerHTML = lobby(S); lastLog = 0; window.scrollTo(0, y); return; }
  redeck = false; app.innerHTML = duel(); fit(); if ($('#hand')) $('#hand').scrollLeft = hs; news(); if (sheet && sheet[0] === 'c' && V.req) { /* keep the open card, refresh its buttons */ const u = +sheet.slice(1); if (find(u)) cardSheet(u); else closeSheet(); }
}
let rq = 0; const later = () => { if (!rq) rq = requestAnimationFrame(() => { rq = 0; render(); }); };
function send(i) { closeSheet(); const r = S.rq; if (!V.req) return; room.answer(r, i); later(); }
const slow = () => room && !room.solo && !room.up && Date.now() - room.t0 > 9000 ? '<p class="warn">Chưa kết nối được. Thử đổi từ Wi-Fi sang 4G hoặc ngược lại, tắt trình chặn quảng cáo, rồi tải lại trang.</p>' : '';
function setRoom(r) { room = r; r.t0 = Date.now(); setTimeout(() => { if (room === r) later(); }, 9500); lastLog = 0; toasts = []; r.onSay = (p, s) => { const N = names(); $('#say').innerHTML = `<div class="say">${esc(N[p])}: ${esc(s)}</div>`; clearTimeout(said); said = setTimeout(() => { $('#say').innerHTML = ''; }, 3500); }; }
const myName = () => { const v = $('#name') ? $('#name').value.trim() : LS.get('name'); if (v) LS.set('name', v); return v || ''; };
const go = p => { page = p; render(); window.scrollTo(0, 0); };

const DO = {
  go: e => go(e.to), deck: e => { arg = e.id; go('deck'); }, card: e => openSheet(detail(e.id)), close: closeSheet, shade: (e, ev) => { if (ev.target.classList.contains('shade')) closeSheet(); },
  host() { const n = myName(); setRoom(new HostRoom({ room: randId(6), key: randId(16), name: n || 'Chủ phòng', relays: relays(), onChange: later, store: o => LS.set('host', o) })); LS.set('host', null); later(); window.scrollTo(0, 0); },
  rehost() { const h = LS.get('host'); if (!h) return later(); setRoom(new HostRoom({ room: h.room, key: h.key, saved: h.m, relays: relays(), onChange: later, store: o => LS.set('host', o) })); later(); },
  solo() { setRoom(new SoloRoom({ name: myName() || 'Bạn', onChange: later, store: o => LS.set('solo', o) })); later(); window.scrollTo(0, 0); },
  resolo() { const s = LS.get('solo'); if (!s) return; setRoom(new SoloRoom({ saved: s.m, onChange: later, store: o => LS.set('solo', o) })); later(); },
  leave() { if (S && S.st === 'duel' && S.you >= 0) return openSheet(`<h3>Rời ván đang đấu?</h3><p>${room.solo ? 'Ván với máy được lưu lại, bạn chơi tiếp sau được.' : 'Ván vẫn được giữ. Bạn vào lại bằng link cũ hoặc nút "Vào lại phòng đang dở".'}</p><button class="btn red wide" data-do="leave2">Rời phòng</button>`); DO.leave2(); },
  leave2() { closeSheet(); if (room) { if (room.leave && S && S.st !== 'duel') room.leave(); const r = room; setTimeout(() => r.close(), 200); } room = null; redeck = false; if (location.hash) history.replaceState(null, '', location.pathname + location.search); go('home'); },
  async copy() { const u = inviteUrl(); try { await navigator.clipboard.writeText(u); $('[data-do=copy]').textContent = 'Đã chép'; } catch (e) { const i = $('#lk'); i.focus(); i.select(); try { document.execCommand('copy'); } catch (x) { } } },
  share() { navigator.share({ title: 'Song Đấu', text: 'Vào đấu bài với mình nhé!', url: inviteUrl() }).catch(() => { }); },
  pickdeck: e => { room.seat({ deck: e.id, ready: false }); later(); },
  ready() { const me = S.seats[S.you]; if (room.solo) { const f = $('#foe') ? $('#foe').value : room.foeDeck || ''; room.foeDeck = f; room.foe({ deck: f || DECKS[Math.floor(Math.random() * DECKS.length)].id, ready: true }); } redeck = false; room.seat({ ready: !me.ready }); later(); },
  again() { if (room.solo) return DO.ready(); room.seat({ ready: !S.seats[S.you].ready }); later(); }, redeck() { redeck = true; if (S.seats[S.you].ready) room.seat({ ready: false }); later(); },
  ans: e => send(+e.i),
  opt: e => { const r = V.req, i = +e.i; if (!r || r.type !== 'cards') return; toggle(i); },
  ok: () => { if (sel.length >= V.req.min) { const s = sel.slice(); send(s); } },
  tap: e => { const u = +e.u, r = V.req; if (r && pickable.has(u)) { const i = pickable.get(u); if (r.type === 'cards') return toggle(i); if (r.type === 'opt' && r.uids) return send(i); if (r.type === 'trig' || r.type === 'chain') { const n = r.acts.filter(a => a.uid === u).length; const c = r.acts[i].card; return openSheet(detail(c.id, `<div class="opts">${r.acts.map((a, j) => a.uid === u ? `<button class="btn go" data-do="ans" data-i="${j}">${a.label ? esc(a.label) : 'Kích hoạt'}</button>` : '').join('')}</div>`)); } } cardSheet(u); },
  pile: e => pile(+e.p, e.z),
  log: () => openSheet(`<h3 style="margin-bottom:8px">Nhật ký</h3><div class="log">${V.logs.filter(l => l.s).slice().reverse().map(l => `<div class="${l.k === 'turn' ? 't' : ''}">${txtB(l.s)}</div>`).join('')}</div>`),
  menu: () => { const m = S.seats[S.you].mode, B = (k, n, t) => `<button class="btn${m === k ? ' go' : ''}" data-do="mode" data-m="${k}">${n}<br><small style="font-weight:400">${t}</small></button>`; openSheet(`<h3>Hỏi đáp lại</h3><div class="opts" style="margin:10px 0 16px">${B('auto', 'Tự động', 'Chỉ hỏi lúc đáng hỏi')}${B('all', 'Luôn hỏi', 'Hỏi ở mọi lúc luật cho phép')}${B('off', 'Không hỏi', 'Bỏ qua mọi cơ hội đáp lại')}</div>${room.solo ? '' : `<h3>Nhắn nhanh</h3><div class="btns" style="margin:10px 0 16px">${['Hay quá!', 'Chờ mình chút', 'Nhanh lên nào', 'Chơi tốt lắm!', 'Haha'].map(s => `<button class="btn sm" data-do="say" data-s="${s}">${s}</button>`).join('')}</div>`}<div class="opts"><button class="btn" data-do="rulesheet">Xem luật chơi</button><button class="btn red" data-do="quit">Đầu hàng</button><button class="btn" data-do="leave">Rời phòng</button></div>`); },
  mode: e => { room.seat({ mode: e.m }); closeSheet(); later(); }, say: e => { room.say(S.you, e.s); if (room instanceof GuestRoom) room.link && room.say(e.s); closeSheet(); }, rulesheet: () => openSheet(RULES.map(([h, t]) => `<details><summary>${h}</summary><p>${esc(t)}</p></details>`).join('')),
  quit: () => openSheet('<h3>Đầu hàng ván này?</h3><p>Đối thủ được tính thắng.</p><button class="btn red wide" data-do="quit2">Đầu hàng</button>'), quit2: () => { closeSheet(); room.quit(); later(); },
};
function toggle(i) { const r = V.req; if (r.max === 1) sel = sel[0] === i ? [] : [i]; else if (sel.includes(i)) sel = sel.filter(x => x !== i); else if (sel.length < r.max) sel = [...sel, i]; const st = document.querySelector('.strip'), x = st ? st.scrollLeft : 0; render(); const s2 = document.querySelector('.strip'); if (s2) s2.scrollLeft = x; }
document.addEventListener('click', ev => { const b = ev.target.closest('[data-do]'); if (!b || b.disabled) return; const f = DO[b.dataset.do]; if (f) f(b.dataset, ev); });
document.addEventListener('change', ev => { if (ev.target.id === 'name') LS.set('name', ev.target.value.trim()); if (ev.target.id === 'foe') room.foeDeck = ev.target.value; });
document.addEventListener('keydown', ev => { if (ev.key === 'Escape') closeSheet(); });
const wake = () => { if (document.visibilityState !== 'hidden' && room) room.wake(); }; document.addEventListener('visibilitychange', wake); window.addEventListener('online', wake); window.addEventListener('pageshow', wake);

function boot() {
  const m = /^#r=([\w-]{6,12})\.([\w-]{20,24})$/.exec(location.hash);
  if (m && canOnline()) { const h = LS.get('host'); if (h && h.room === m[1]) return DO.rehost(); let id = LS.get('id'); if (!id) LS.set('id', id = randId(9)); const nm = LS.get('name'); const join = n => { setRoom(new GuestRoom({ room: m[1], key: m[2], name: n, id, relays: relays(), onChange: later })); later(); };
    if (nm) return join(nm); app.innerHTML = `<div class="page"><div class="hero"><h1>Song Đấu</h1><p>Bạn được mời vào một ván đấu bài.</p></div><div class="panel"><label for="name">Tên của bạn</label><input id="name" maxlength="16" autocomplete="off" placeholder="Ví dụ: Nam"></div><button class="btn go wide" data-do="join">Vào phòng</button></div>`; DO.join = () => join(myName() || 'Khách'); return; }
  render();
}
window.addEventListener('hashchange', () => { if (/^#r=/.test(location.hash) && !room) boot(); });
boot();
