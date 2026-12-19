// Derived from Signal 199X v3 server.mjs (send, wsAccept and parse).
// Deliberately narrow transport for standard browser clients. One UTF-8 JSON
// object per unfragmented text frame, no extensions or binary messages.
import {createHash} from 'node:crypto';

const decoder = new TextDecoder('utf-8', {fatal:true});
const guid = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

export function handshakeOK(req) {
  return req.method === 'GET' && req.headers.upgrade?.toLowerCase() === 'websocket'
    && req.headers['sec-websocket-version'] === '13'
    && /^[A-Za-z0-9+/]{22}==$/.test(req.headers['sec-websocket-key'] || '');
}

export function reject(socket, status = '403 Forbidden') {
  socket.end('HTTP/1.1 ' + status + '\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
}

export function openSocket(req, socket, onMessage, onClose) {
  const accept = createHash('sha1').update(req.headers['sec-websocket-key'] + guid).digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\n' +
    'Connection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  socket.setNoDelay(true);
  socket.setTimeout(35000, () => socket.destroy());
  let ended = false, pending = Buffer.alloc(0), frames = 0, windowAt = Date.now(), last = windowAt;

  function write(payload, opcode = 1) {
    if (ended || socket.destroyed) return;
    // A stalled reader must reconnect and get a complete snapshot.
    if (payload.length > 65535 || socket.writableLength > 128 * 1024) return socket.destroy();
    const n = payload.length;
    const header = n < 126 ? [128 + opcode, n] : [128 + opcode, 126, n >>> 8, n & 255];
    socket.write(Buffer.concat([Buffer.from(header), payload]));
  }
  function send(event) { write(Buffer.from(JSON.stringify(event))); }
  function finish() {
    if (ended) return;
    ended = true;
    onClose();
  }
  function close(code = 1000) {
    if (ended) return;
    write(Buffer.from([code >>> 8, code & 255]), 8);
    socket.end();
    socket.setTimeout(500, () => socket.destroy());
    finish();
  }
  function receive(bytes) {
    if (ended || socket.destroyed) return;
    if (pending.length + bytes.length > 16384) return close(1009);
    pending = Buffer.concat([pending, bytes]);
    while (!ended && pending.length >= 2) {
      const opcode = pending[0] & 15;
      if ((pending[0] & 240) !== 128 || !(pending[1] & 128)) return close(1002);
      let n = pending[1] & 127, start = 2;
      if (n === 127 || (opcode >= 8 && n > 125)) return close(1009);
      if (n === 126) {
        if (pending.length < 4) return;
        n = pending.readUInt16BE(2);
        if (n < 126) return close(1002);
        start = 4;
      }
      if (n > 2048) return close(1009);
      if (pending.length < start + 4 + n) return;
      const now = Date.now();
      if (now - windowAt >= 1000) { windowAt = now; frames = 0; }
      if (++frames > 48) return close(1008);
      last = now;
      const data = pending.subarray(start + 4, start + 4 + n);
      for (let i = 0; i < n; i++) data[i] ^= pending[start + (i & 3)];
      pending = pending.subarray(start + 4 + n);
      if (opcode === 8) return close(n === 1 ? 1002 : 1000);
      if (opcode === 9) { write(data, 10); continue; }
      if (opcode === 10) continue;
      if (opcode !== 1) return close(1003);
      let msg;
      try { msg = JSON.parse(decoder.decode(data)); }
      catch { return close(1007); }
      if (msg && typeof msg === 'object' && !Array.isArray(msg)) onMessage(msg, now);
    }
  }
  socket.on('data', receive);
  socket.on('error', () => socket.destroy());
  socket.on('end', () => { socket.end(); finish(); });
  socket.on('close', finish);
  return {
    compactTown:true,send, receive, close,
    ping(now) {
      if (now - last > 30000) close(1001);
      else write(Buffer.alloc(0), 9);
    }
  };
}
