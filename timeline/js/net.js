/* Online szoba: a gazda böngészője vezeti a játékot, a többiek hozzá csatlakoznak (PeerJS/WebRTC). */
(function (root) {
  'use strict';
  const PREFIX = root.MV_PREFIX || 'mikorvolt-', PING = 4000, DEAD = 14000;
  const { bi } = root.MV;
  const LETTERS = 'ABCDEFGHJKMNPRTUVXYZ';
  /* S betű csak a szleng szobakódjának az elején van: ebből tudja a főoldal, melyik játékba kell belépni. */
  const newCode = s => (s ? 'S' : '') + Array.from(crypto.getRandomValues(new Uint8Array(s ? 4 : 5)), b => LETTERS[b % LETTERS.length]).join('');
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
          if (m.t !== 'ping') cb.message(key, m); else send(conn, { t: 'ping' });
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
        if (!opened) {
          cb.error(bi('Nem sikerült szobát nyitni. Ellenőrizd az internetkapcsolatot. Közben újra próbálom.', 'Could not open the room. Check the internet connection. Trying again meanwhile.'));
          if (peer.destroyed) setTimeout(open, 4000);
        }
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

  /* cb: message(msg), status('connecting'|'open'|'missing'|'blocked'|'offline')
     missing: nincs ilyen szoba; blocked: nem jön létre a kapcsolat (más hálózat, VPN, vagy épp most tűnt el a gazda).
     Ezek újrapróbálás közben is érvényben maradnak, hogy el lehessen olvasni az okát. */
  function join(code, key, name, cb) {
    let peer, conn, seen = 0, stopped = false, retry = null, live = false, trouble = false, slow = null;
    const fail = st => { trouble = true; clearTimeout(slow); cb.status(st); };
    function again(ms) {
      if (stopped || retry) return;
      live = false;
      retry = setTimeout(() => { retry = null; open(); }, ms);
    }
    function open() {
      if (stopped) return;
      if (peer) peer.destroy();
      clearTimeout(slow);
      if (!trouble) cb.status('connecting');
      seen = Date.now();
      const p = peer = new root.Peer();
      p.on('open', () => {
        if (p !== peer || stopped) return;
        const c = conn = p.connect(PREFIX + code, { reliable: true });
        slow = setTimeout(() => { if (c === conn && !c.open) { fail('blocked'); again(500); } }, 10000);
        c.on('error', e => { console.warn(e.type, e); if (c === conn && !c.open) { fail('blocked'); again(3000); } });
        c.on('open', () => { if (c !== conn) return; live = true; trouble = false; clearTimeout(slow); seen = Date.now(); send(c, { t: 'hello', key, name }); cb.status('open'); });
        c.on('data', m => { if (c !== conn || !m) return; seen = Date.now(); if (m.t !== 'ping') cb.message(m); });
        c.on('close', () => { if (c === conn) { cb.status('connecting'); again(1500); } });
      });
      p.on('error', e => {
        if (p !== peer || stopped) return;
        if (e.type === 'peer-unavailable') fail('missing');
        else if (!live) fail('offline');
        if (!live || e.type === 'peer-unavailable') again(4000);
      });
    }
    open();
    const timer = setInterval(() => {
      if (live) send(conn, { t: 'ping' });
      if (Date.now() - seen > (live ? PING * 3 : DEAD + 4000)) { if (!trouble) cb.status('connecting'); again(100); }
    }, PING);
    /* Lezárt telefonon a kapcsolat csendben megszakadhat. Feloldáskor nem várjuk ki a hosszú időt, hanem rákérdezünk. */
    const wake = () => {
      if (stopped || root.document.hidden) return;
      const at = Date.now();
      if (!live) { if (retry || at - seen > 3000) { clearTimeout(retry); retry = null; again(50); } return; }
      send(conn, { t: 'ping' });
      setTimeout(() => { if (!stopped && live && seen < at) { cb.status('connecting'); again(50); } }, 2500);
    };
    root.document.addEventListener('visibilitychange', wake);
    root.addEventListener('online', wake);
    return { send: m => send(conn, m), stop: () => { stopped = true; root.document.removeEventListener('visibilitychange', wake); root.removeEventListener('online', wake); clearInterval(timer); clearTimeout(retry); clearTimeout(slow); if (peer) peer.destroy(); } };
  }

  const TROUBLE = {
    offline: bi('Nem érem el a csatlakoztató szervert. Van internet a telefonon? Közben tovább próbálkozom.', 'I can’t reach the connection server. Is the phone online? Still trying…'),
    missing: bi('Nem találom ezt a szobát. Olvasd be újra a QR-kódot a nagy képernyőről. Közben tovább próbálkozom.', 'I can’t find this room. Scan the QR code on the big screen again. Still trying…'),
    blocked: bi('Nem érem el a szobát. Ellenőrizd a kódot, csatlakozz ugyanarra a wifire, mint a nagy képernyő, és kapcsold ki a VPN-t. Közben tovább próbálkozom.', 'I can’t reach the room. Check the code, join the same Wi-Fi as the big screen and turn off any VPN. Still trying…'),
  };

  /* A szobát vezető lap frissítés után folytatja. Lapfülenként külön él, és a lap bezárásakor eltűnik. */
  function tab(key, current) {
    const save = () => { const d = current(); if (d) try { sessionStorage.setItem(key, JSON.stringify(d)); } catch (e) { console.warn(e); } };
    root.addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
    return {
      save,
      load: () => { try { return JSON.parse(sessionStorage.getItem(key)); } catch { return null; } },
      clear: () => { try { sessionStorage.removeItem(key); } catch (e) { console.warn(e); } },
      onLeave: stop => root.addEventListener('pagehide', () => { save(); stop(); }),
    };
  }

  (root.MV = root.MV || {}).net = { host, join, newCode, cleanCode, TROUBLE, tab };
})(window);
