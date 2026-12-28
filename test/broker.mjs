// Tiny MQTT 3.1.1 relay for tests only (QoS 0, exact topics). Needs the "ws" package.
import { createRequire } from 'module'; const { WebSocketServer } = createRequire(process.cwd() + '/')('ws');
export function broker(port, { drop = 0 } = {}) {
  const S = new Set(), w = new WebSocketServer({ port, handleProtocols: p => p.has('mqtt') ? 'mqtt' : false }); let bytes = 0, msgs = 0;
  w.on('connection', s => { s.T = new Set(); S.add(s); s.on('close', () => S.delete(s)); s.on('message', b => {
    const t = b[0] >> 4; let i = 1, n = 0, m = 1, x; do { x = b[i++]; n += (x & 127) * m; m *= 128; } while (x & 128); const p = b.subarray(i, i + n);
    if (t === 1) s.send(Buffer.from([0x20, 2, 0, 0])); else if (t === 8) { const l = p.readUInt16BE(2); s.T.add(p.subarray(4, 4 + l).toString()); s.send(Buffer.from([0x90, 3, p[0], p[1], 0])); } else if (t === 12) s.send(Buffer.from([0xd0, 0]));
    else if (t === 3) { const l = p.readUInt16BE(0), topic = p.subarray(2, 2 + l).toString(); for (const o of S) if (o.T.has(topic) && Math.random() >= drop) { o.send(b); bytes += b.length; msgs++; } } }); });
  return { cut() { for (const s of S) s.terminate(); }, stat: () => ({ bytes, msgs, clients: S.size }), close() { this.cut(); w.close(); } };
}
