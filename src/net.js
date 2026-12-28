// Online link without accounts: small encrypted messages through public MQTT relays over secure WebSocket.
// Own minimal MQTT 3.1.1 client (QoS 0). Every message is AES-GCM encrypted with the key in the invite link.
export const RELAYS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://mqtt.eclipseprojects.io:443/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
const te = new TextEncoder(), td = new TextDecoder();
export const b64 = u => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
export const randId = n => b64(crypto.getRandomValues(new Uint8Array(n)));

export class Mqtt {
  constructor(url, { onOpen, onMessage, onClose }) { Object.assign(this, { url, onOpen, onMessage, onClose, topics: [], ok: false, dead: false, back: 1000, buf: new Uint8Array(0) }); this.connect(); }
  connect() {
    if (this.dead) return; let ws; try { ws = this.ws = new WebSocket(this.url, 'mqtt'); } catch (e) { return this.retry(); }
    ws.binaryType = 'arraybuffer'; this.buf = new Uint8Array(0);
    this.t0 = setTimeout(() => { if (!this.ok && this.ws === ws) ws.close(); }, 9000);
    ws.onopen = () => { const id = te.encode('sd' + randId(9).replace(/[-_]/g, 'x')); this.raw(0x10, [0, 4, 77, 81, 84, 84, 4, 2, 0, 45, 0, id.length, ...id]); };
    ws.onmessage = e => { if (this.ws === ws) this.feed(new Uint8Array(e.data)); };
    ws.onclose = () => { if (this.ws !== ws) return; clearTimeout(this.t0); clearInterval(this.ka); const was = this.ok; this.ok = false; this.ws = null; if (was) this.onClose && this.onClose(this); this.retry(); };
    ws.onerror = () => { };
  }
  retry() { if (this.dead) return; clearTimeout(this.rt); this.rt = setTimeout(() => this.connect(), this.back); this.back = Math.min(this.back * 1.8, 20000); }
  kick() { this.back = 1000; if (!this.ws) { clearTimeout(this.rt); this.connect(); } else if (this.ok) this.ping(); }
  ping() { this.raw(0xc0, []); clearTimeout(this.pt); this.pt = setTimeout(() => { if (this.ws) { try { this.ws.close(); } catch (e) { } if (this.ws) this.ws.onclose && this.ws.onclose(); } }, 7000); }
  raw(h, body) { if (!this.ws || this.ws.readyState !== 1) return false; let n = body.length; const L = []; do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 128; L.push(b); } while (n); const o = new Uint8Array(1 + L.length + body.length); o[0] = h; o.set(L, 1); o.set(body, 1 + L.length); this.ws.send(o); return true; }
  feed(d) {
    if (this.buf.length) { const n = new Uint8Array(this.buf.length + d.length); n.set(this.buf); n.set(d, this.buf.length); d = n; } let i = 0;
    for (; ;) {
      if (d.length - i < 2) break; let len = 0, m = 1, j = i + 1, b, ok = false; do { if (j >= d.length) break; b = d[j++]; len += (b & 127) * m; m *= 128; ok = !(b & 128); } while (!ok && j - i < 6);
      if (!ok || d.length < j + len) break; this.packet(d[i], d.subarray(j, j + len)); i = j + len;
    } this.buf = d.slice(i);
  }
  packet(h, p) {
    const t = h >> 4;
    if (t === 2) { if (p[1] !== 0) return this.ws.close(); this.ok = true; this.back = 1000; clearTimeout(this.t0); this.ka = setInterval(() => this.ping(), 25000); this.topics.forEach(x => this.sub(x)); this.onOpen && this.onOpen(this); }
    else if (t === 13) clearTimeout(this.pt);
    else if (t === 3) { const n = p[0] << 8 | p[1]; const q = h >> 1 & 3; const topic = td.decode(p.subarray(2, 2 + n)); this.onMessage(topic, p.slice(2 + n + (q ? 2 : 0)), this); }
  }
  subscribe(t) { this.topics.push(t); if (this.ok) this.sub(t); }
  sub(t) { const b = te.encode(t); this.raw(0x82, [0, 1, b.length >> 8, b.length & 255, ...b, 0]); }
  publish(t, u8) { const b = te.encode(t), o = new Uint8Array(2 + b.length + u8.length); o[0] = b.length >> 8; o[1] = b.length & 255; o.set(b, 2); o.set(u8, 2 + b.length); return this.raw(0x30, o); }
  close() { this.dead = true; clearTimeout(this.rt); clearInterval(this.ka); clearTimeout(this.pt); try { this.ws && this.ws.close(); } catch (e) { } }
}

export async function aesKey(raw) { return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']); }
export async function seal(key, obj) { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, te.encode(JSON.stringify(obj)))); const o = new Uint8Array(12 + c.length); o.set(iv); o.set(c, 12); return o; }
export async function open(key, u8) { return JSON.parse(td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u8.subarray(0, 12) }, key, u8.subarray(12)))); }

// A room link. side 'h' (host) listens on <topic>/h, guests listen on <topic>/g.
export class Link {
  constructor({ room, key, side, id, relays, onMsg, onStatus }) {
    Object.assign(this, { room, side, id, onMsg, onStatus, seq: 0, boot: randId(4), seen: new Map(), heard: new Map(), keys: new Map() });
    this.ready = (async () => {
      this.key = await aesKey(unb64(key)); const kp = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey']); this.priv = kp.privateKey; this.pub = b64(new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey)));
      this.base = 'songdau1/' + room; this.in = this.base + '/' + side; this.out = this.base + '/' + (side === 'h' ? 'g' : 'h');
      this.conns = (relays || RELAYS).map(u => { const m = new Mqtt(u, { onOpen: () => this.status(), onClose: () => this.status(), onMessage: (t, p, c) => this.recv(p, c) }); m.subscribe(this.in); return m; });
    })();
  }
  up() { return (this.conns || []).filter(c => c.ok).length; }
  status() { this.onStatus && this.onStatus(this.up()); }
  async shared(pub) { let k = this.keys.get(pub); if (!k) { k = (async () => { const P = await crypto.subtle.importKey('raw', unb64(pub), { name: 'ECDH', namedCurve: 'P-256' }, false, []); return crypto.subtle.deriveKey({ name: 'ECDH', public: P }, this.priv, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); })(); this.keys.set(pub, k); } return k; }
  // to: receiver id or null. sec: part only the receiver can read (needs their public key)
  async send(m, to = null, sec = null, toPub = null) {
    await this.ready; const e = { f: this.id, b: this.boot, n: ++this.seq, to, m };
    if (sec) { e.s = b64big(await seal(await this.shared(toPub), sec)); e.k = this.pub; }
    const u = await seal(this.key, e), now = Date.now(); let L = this.conns.filter(c => c.ok);
    const near = L.filter(c => now - (this.heard.get(c.url + (to || '')) || 0) < 20000); if (near.length >= 2) L = near.slice(0, 2);
    L.forEach(c => c.publish(this.out, u)); return L.length;
  }
  async recv(p, c) {
    let e; try { e = await open(this.key, p); } catch (x) { return; } if (e.f === this.id && e.b === this.boot) return; if (e.to && e.to !== this.id) return;
    this.heard.set(c.url + e.f, Date.now()); this.heard.set(c.url, Date.now());
    const k = e.f + e.b; let s = this.seen.get(k); if (!s) this.seen.set(k, s = new Set()); if (s.has(e.n)) return; s.add(e.n); if (s.size > 600) { const mx = Math.max(...s); for (const n of s) if (n < mx - 300) s.delete(n); }
    if (e.s) { try { e.m.sec = await open(await this.shared(e.k), unb64(e.s)); } catch (x) { return; } }
    this.onMsg(e.m, e.f, e.b + ':' + String(e.n).padStart(9, '0'));
  }
  kick() { (this.conns || []).forEach(c => c.kick()); }
  close() { (this.conns || []).forEach(c => c.close()); }
}
function b64big(u) { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
