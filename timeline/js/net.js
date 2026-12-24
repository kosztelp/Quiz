/* Online szoba: a gazda böngészője vezeti a játékot, a többiek hozzá csatlakoznak (PeerJS/WebRTC). */
(function (root) {
  'use strict';
  const PREFIX = root.MV_PREFIX || 'mikorvolt-', PING = 4000, DEAD = 14000;
  const LETTERS = 'ABCDEFGHJKMNPRSTUVXYZ';
  const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), b => LETTERS[b % LETTERS.length]).join('');
  const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5);
  const send = (conn, m) => { try { if (conn && conn.open) conn.send(m); } catch (e) { console.warn(e); } };

  /* cb: ready(), message(key, msg), presence(key, online), error(text) */
  function host(code, cb) {
    const clients = new Map(); // titkos kulcs -> {conn, seen, online}
    let peer, stopped = false, tries = 0, opened = false;

    function open() {
      if (stopped) return;
      peer = new root.Peer(PREFIX + code);
      peer.on('open', () => { opened = true; tries = 0; cb.ready(); });
      peer.on('connection', conn => {
        let key = null;
        conn.on('data', m => {
          if (!m || typeof m !== 'object') return;
          if (m.t === 'hello') {
            if (typeof m.key !== 'string' || m.key.length < 10 || m.key.length > 64) return conn.close();
            key = m.key;
            const old = clients.get(key);
            clients.set(key, { conn, seen: Date.now(), online: true });
            if (old && old.conn !== conn) old.conn.close();
          }
          const c = key && clients.get(key);
          if (!c || c.conn !== conn) return;
          c.seen = Date.now();
          if (!c.online) { c.online = true; cb.presence(key, true); }
          if (m.t !== 'ping') cb.message(key, m);
        });
        conn.on('close', () => {
          const c = key && clients.get(key);
          if (c && c.conn === conn && c.online) { c.online = false; cb.presence(key, false); }
        });
        conn.on('error', e => console.warn(e));
      });
      peer.on('disconnected', () => { if (!stopped && !peer.destroyed) setTimeout(() => { if (!stopped && !peer.destroyed && peer.disconnected) peer.reconnect(); }, 2000); });
      peer.on('error', e => {
        if (stopped) return;
        if (e.type === 'unavailable-id' && tries++ < 12) { peer.destroy(); setTimeout(open, 3000); return; }
        if (!opened) cb.error('Nem sikerült szobát nyitni. Ellenőrizd az internetkapcsolatot, majd próbáld újra.');
        console.warn(e.type, e);
      });
    }
    open();
    const timer = setInterval(() => {
      for (const [key, c] of clients) {
        send(c.conn, { t: 'ping' });
        if (c.online && Date.now() - c.seen > DEAD) { c.online = false; cb.presence(key, false); }
      }
    }, PING);
    return {
      send: (key, m) => { const c = clients.get(key); if (c) send(c.conn, m); },
      online: key => !!clients.get(key)?.online,
      drop: key => { const c = clients.get(key); clients.delete(key); if (c) setTimeout(() => c.conn.close(), 400); },
      stop: () => { stopped = true; clearInterval(timer); if (peer) peer.destroy(); },
    };
  }

  /* cb: message(msg), status('connecting'|'open'|'missing') */
  function join(code, key, name, cb) {
    let peer, conn, seen = 0, stopped = false, retry = null, live = false;
    function again(ms) {
      if (stopped || retry) return;
      live = false;
      retry = setTimeout(() => { retry = null; open(); }, ms);
    }
    function open() {
      if (stopped) return;
      if (peer) peer.destroy();
      cb.status('connecting');
      seen = Date.now();
      const p = peer = new root.Peer();
      p.on('open', () => {
        if (p !== peer || stopped) return;
        const c = conn = p.connect(PREFIX + code, { reliable: true });
        c.on('open', () => { if (c !== conn) return; live = true; seen = Date.now(); send(c, { t: 'hello', key, name }); cb.status('open'); });
        c.on('data', m => { if (c !== conn || !m) return; seen = Date.now(); if (m.t !== 'ping') cb.message(m); });
        c.on('close', () => { if (c === conn) { cb.status('connecting'); again(1500); } });
      });
      p.on('error', e => {
        if (p !== peer || stopped) return;
        if (e.type === 'peer-unavailable') cb.status('missing');
        if (!live || e.type === 'peer-unavailable') again(4000);
      });
    }
    open();
    const timer = setInterval(() => {
      if (live) send(conn, { t: 'ping' });
      if (Date.now() - seen > DEAD + 4000) { cb.status('connecting'); again(100); }
    }, PING);
    return { send: m => send(conn, m), stop: () => { stopped = true; clearInterval(timer); clearTimeout(retry); if (peer) peer.destroy(); } };
  }

  (root.MV = root.MV || {}).net = { host, join, newCode, cleanCode };
})(window);
