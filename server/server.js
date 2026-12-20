'use strict';
/* SwordA — сервер онлайн-дуэлей.
   Только подбор соперников и пересылка сообщений между двумя игроками. Игровая логика выполняется у игроков (lockstep).
   Без зависимостей: WebSocket (RFC 6455) реализован на встроенных модулях Node.js >= 18. */
const http = require('http'), crypto = require('crypto');
const PORT = process.env.PORT || 8080;
const ORIGINS = (process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);   // например: https://sworda.vercel.app
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11', CODE_CH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_PAYLOAD = 256 * 1024, MAX_REL = 128 * 1024;   // снимок состояния для пересинхронизации бывает крупным

const rooms = new Map();     // код -> { a, b }
let queue = null;            // ожидающий быстрого поиска
let online = 0;

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
  res.end('SwordA server OK\nигроков онлайн: ' + online + '\nкомнат: ' + rooms.size + '\n');
});

// ---------- минимальный WebSocket ----------
class Sock {
  constructor(socket) {
    this.s = socket; this.buf = Buffer.alloc(0); this.alive = true; this.room = null; this.side = -1; this.msgs = 0; this.winStart = Date.now(); this.closed = false;
    socket.on('data', d => this.onData(d));
    socket.on('close', () => this.onClose()); socket.on('error', () => this.onClose());
    socket.setNoDelay(true);
  }
  send(obj) { if (!this.closed) this.frame(1, Buffer.from(JSON.stringify(obj))); }
  frame(op, payload) {
    const n = payload.length; let h;
    if (n < 126) h = Buffer.from([0x80 | op, n]);
    else if (n < 65536) { h = Buffer.alloc(4); h[0] = 0x80 | op; h[1] = 126; h.writeUInt16BE(n, 2); }
    else { h = Buffer.alloc(10); h[0] = 0x80 | op; h[1] = 127; h.writeBigUInt64BE(BigInt(n), 2); }
    try { this.s.write(Buffer.concat([h, payload])); } catch (e) {}
  }
  close() { if (this.closed) return; try { this.frame(8, Buffer.alloc(0)); this.s.end(); } catch (e) {} this.onClose(); }
  onData(d) {
    this.buf = Buffer.concat([this.buf, d]);
    if (this.buf.length > MAX_PAYLOAD * 4) return this.close();
    for (;;) {
      const b = this.buf; if (b.length < 2) return;
      const op = b[0] & 0x0f, fin = b[0] & 0x80, masked = b[1] & 0x80; let len = b[1] & 0x7f, off = 2;
      if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (b.length < 10) return; const L = b.readBigUInt64BE(2); if (L > BigInt(MAX_PAYLOAD)) return this.close(); len = Number(L); off = 10; }
      if (len > MAX_PAYLOAD || !masked) return this.close();
      if (b.length < off + 4 + len) return;
      const mask = b.slice(off, off + 4), data = Buffer.from(b.slice(off + 4, off + 4 + len));
      for (let i = 0; i < len; i++) data[i] ^= mask[i & 3];
      this.buf = b.slice(off + 4 + len);
      if (op === 8) return this.close();
      if (op === 9) { this.frame(10, data); continue; }
      if (op === 10) { this.alive = true; continue; }
      if ((op === 1 || op === 0) && fin) this.onMessage(data.toString('utf8'));
    }
  }
  onMessage(txt) {
    const now = Date.now(); if (now - this.winStart > 1000) { this.winStart = now; this.msgs = 0; }
    if (++this.msgs > 2500) return this.close();         // защита от флуда (обычный игрок шлёт ~70 сообщений/с)
    let m; try { m = JSON.parse(txt); } catch (e) { return; }
    if (!m || typeof m.t !== 'string') return;
    handle(this, m);
  }
  onClose() {
    if (this.closed) return; this.closed = true; online = Math.max(0, online - 1);
    if (queue === this) queue = null;
    leave(this, true);
  }
}
server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'], origin = req.headers.origin;
  if (!key || (req.headers.upgrade || '').toLowerCase() !== 'websocket' || (ORIGINS.length && origin && !ORIGINS.includes(origin))) { socket.write('HTTP/1.1 400 Bad Request\r\n\r\n'); return socket.destroy(); }
  const acc = crypto.createHash('sha1').update(key + GUID).digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + acc + '\r\n\r\n');
  const s = new Sock(socket); online++; s.send({ t: 'hi', online });
});

// ---------- комнаты ----------
function newCode() { for (let k = 0; k < 50; k++) { let c = ''; for (let i = 0; i < 4; i++) c += CODE_CH[crypto.randomInt(CODE_CH.length)]; if (!rooms.has(c)) return c; } return null; }
function pair(code, a, b) {   // a — хозяин (сторона 0), b — гость (сторона 1)
  const room = { a, b, code }; rooms.set(code, room); a.room = b.room = room; a.side = 0; b.side = 1;
  a.send({ t: 'matched', side: 0, code }); b.send({ t: 'matched', side: 1, code });
}
function leave(s, notify) {
  const r = s.room; if (!r) return; s.room = null;
  const other = r.a === s ? r.b : r.a;
  if (r.b === null && r.a === s) { rooms.delete(r.code); return; }       // ждал в комнате в одиночку
  rooms.delete(r.code);
  if (other && other.room === r) { other.room = null; if (notify) other.send({ t: 'opp_left' }); }
}
function handle(s, m) {
  switch (m.t) {
    case 'create': {
      leave(s, true); if (queue === s) queue = null;
      const code = newCode(); if (!code) return s.send({ t: 'err', msg: 'Нет свободных комнат' });
      const room = { a: s, b: null, code }; rooms.set(code, room); s.room = room; s.side = 0; s.send({ t: 'created', code }); break;
    }
    case 'join': {
      leave(s, true); if (queue === s) queue = null;
      const code = String(m.code || '').toUpperCase().trim(), r = rooms.get(code);
      if (!r || r.b || r.a === s) return s.send({ t: 'err', msg: 'Комната не найдена или уже занята' });
      rooms.delete(code); pair(code, r.a, s); break;
    }
    case 'quick': {
      leave(s, true);
      if (queue && queue !== s && !queue.closed) { const a = queue; queue = null; const code = newCode(); if (!code) return s.send({ t: 'err', msg: 'Нет свободных комнат' }); pair(code, a, s); }
      else { queue = s; s.send({ t: 'queued' }); }
      break;
    }
    case 'leave': if (queue === s) queue = null; leave(s, true); s.send({ t: 'left' }); break;
    case 'rel': {
      const r = s.room; if (!r || !r.b) return;
      const o = r.a === s ? r.b : r.a; if (!o || o.closed) return;
      const out = JSON.stringify({ t: 'rel', d: m.d }); if (out.length > MAX_REL) return;
      o.send({ t: 'rel', d: m.d }); break;
    }
    case 'ping': s.send({ t: 'pong', c: m.c }); break;
  }
}
// проверка живости и защита от «зависших» соединений (Render закрывает простаивающие)
setInterval(() => { for (const r of rooms.values()) for (const s of [r.a, r.b]) if (s) s.frame(9, Buffer.alloc(0)); }, 25000);
server.listen(PORT, () => console.log('SwordA server слушает порт ' + PORT));
