/* Képernyők és játékmenet. */
(function () {
  'use strict';
  const { engine: E, store: S, net: N, family: F, builtinDecks } = window.MV;
  const app = document.getElementById('app');
  const COLORS = ['#c8321f', '#1f7a5c', '#a3490a', '#8a2f86', '#0f6f94', '#5b6b12', '#b02a5e', '#4a4f5c'];
  const MAX_PLAYERS = 8;
  /* Bemutató beágyazva (pl. zárt keretben): ott nincs se hálózat, se letöltés. */
  const DEMO = !!window.MV_DEMO;
  const canShareLink = /^https?:$/.test(location.protocol);

  /* ---------- segédek ---------- */
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'style') for (const [a, b] of Object.entries(v)) el.style.setProperty(a, b);
      else if (k in el && k !== 'list' && typeof v !== 'string') el[k] = v;
      else el.setAttribute(k === 'cls' ? 'class' : k, v === true ? '' : v);
    }
    el.append(...kids.flat(Infinity).filter(x => x !== null && x !== undefined && x !== false));
    return el;
  }
  const btn = (label, onclick, cls = '', extra = {}) => h('button', { type: 'button', cls: 'btn ' + cls, onclick, ...extra }, label);
  const fmtYear = y => y < 0 ? `i. e. ${-y}` : String(y);
  const show = (...els) => { app.replaceChildren(...els); window.scrollTo(0, 0); };
  let toastTimer;
  function toast(text) {
    const t = document.getElementById('toast');
    t.textContent = text; t.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 3800);
  }
  function modal(title, body, buttons = []) {
    const d = h('dialog', { 'aria-label': title, onclose: () => d.remove(), onclick: e => { if (e.target === d) d.close(); } },
      h('div', { cls: 'dlg' }, h('h2', {}, title), body,
        h('div', { cls: 'row end' }, (buttons.length ? buttons : [['Bezárom', null, 'ghost']]).map(([l, f, c]) => btn(l, () => { d.close(); if (f) f(); }, c)))));
    document.body.append(d); d.showModal();
    return d;
  }
  /* A kártya színsávja a kort jelzi: régi = kék, mai = piros. */
  function era(y) {
    const stops = [[-500, 225], [1000, 205], [1500, 178], [1800, 145], [1900, 80], [1950, 46], [1985, 26], [2025, 4]];
    let i = 1;
    while (i < stops.length - 1 && y > stops[i][0]) i++;
    const [a, ha] = stops[i - 1], [b, hb] = stops[i];
    const k = Math.min(1, Math.max(0, (y - a) / (b - a)));
    return `hsl(${ha + (hb - ha) * k} 70% 34%)`;
  }
  const imgs = new Map();
  function cardEl(c, cls = '') {
    const known = c.year !== undefined;
    return h('div', { cls: `card ${cls} ${known ? '' : 'secret'}`, style: known ? { '--era': era(c.year) } : {} },
      h('div', { cls: 'year' }, known ? fmtYear(c.year) : '?'),
      c.hasImg && imgs.has(c.id) && h('img', { src: imgs.get(c.id), alt: '', draggable: false }),
      h('div', { cls: 'txt' }, c.text));
  }
  const pageHead = (title, back) => h('header', { cls: 'page-head' }, btn('Vissza', back, 'ghost small'), h('h1', {}, title));

  /* ---------- paklik ---------- */
  let myDecks = [];
  const allDecks = () => [...myDecks, ...builtinDecks];
  async function saveDecks() {
    try { await S.set('decks', myDecks); return true; }
    catch (e) { console.warn(e); toast('Nem sikerült menteni a böngészőbe. Töltsd le a paklit fájlba, hogy ne vesszen el.'); return false; }
  }

  /* ---------- főoldal ---------- */
  async function home() {
    closeSession();
    let save = null;
    if (/szoba=/.test(location.search)) setUrl(null);
    try { save = await S.get('save'); if (save?.state.phase === 'over') { save = null; await S.del('save'); } } catch (e) { console.warn(e); }
    const joined = readJoin();
    const demo = [[1492, 'Kolumbusz partra száll Amerikában'], [1896, 'Megnyílik a budapesti földalatti'], null, [2007, 'Megjelenik az első iPhone']];
    show(h('main', { cls: 'home cloth' },
      h('div', { cls: 'home-in' },
        h('h1', {}, 'Mikor volt?'),
        h('p', { cls: 'lead' }, 'Húzd be az eseményt a helyére az idővonaladon. Aki először gyűjti össze a kártyákat, nyer.'),
        h('div', { cls: 'fan', 'aria-hidden': 'true' }, demo.map(d => cardEl(d ? { year: d[0], text: d[1] } : { text: 'Ember lép a Holdra' }))),
        h('div', { cls: 'home-btns' },
          save && btn(save.online ? `Szoba folytatása (${save.code})` : 'Játék folytatása', () => resume(save), 'sun'),
          joined && !save && btn(`Vissza a szobába (${joined.code})`, () => joinRoom(joined.code, joined.name), 'sun'),
          btn('Játék egy eszközön', () => openLobby(false), 'red'),
          !DEMO && btn('Szoba nyitása telefonokhoz', () => openLobby(true), 'white'),
          !DEMO && btn('Csatlakozás kóddal', () => joinScreen(), 'white')),
        h('div', { cls: 'home-links' },
          btn('Paklik és szerkesztő', decksScreen, 'outl'),
          btn('Játékszabály', rules, 'outl'),
          h('a', { cls: 'btn outl', href: '../index.html' }, 'Vissza a játékokhoz')))));
  }
  function rules() {
    modal('Játékszabály', h('div', { cls: 'prose' },
      h('p', {}, 'Mindenki egy kártyával kezd. A soron lévő játékos kap egy új eseményt, évszám nélkül, és behúzza oda, ahová szerinte időben illik.'),
      h('p', {}, 'Ha jó a hely, a kártya az övé marad. Ha nem, elveszíti. Azonos évszámnál mindkét sorrend jó.'),
      h('p', {}, 'Ha az eseményt a csapat egyik tagja írta, azt a csapat nem kapja meg, és másnál sem vitathatja.'),
      h('p', {}, 'Az nyer, aki először összegyűjti a beállított számú kártyát. Ha elfogy a pakli, a legtöbb kártya nyer.'),
      h('h3', {}, 'Zsetonok (kikapcsolható)'),
      h('ul', {},
        h('li', {}, 'Egy zsetonért másik kártyát kérhetsz a saját körödben.'),
        h('li', {}, 'Egy zsetonért vitathatod más lerakását: megmutatod, szerinted hová való. Ha ő tévedett és te eltaláltad, tiéd a kártya. A zseton mindenképp elfogy.'),
        h('li', {}, `Ha lerakáskor a pontos évszámot is eltalálod, kapsz egy zsetont. Legfeljebb ${E.MAX_TOKENS} lehet nálad.`))));
  }

  /* ---------- paklik listája ---------- */
  function decksScreen() {
    const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
      const f = file.files[0]; file.value = '';
      if (!f) return;
      try {
        const { dropped, ...d } = S.parseDeckFile(await f.text());
        myDecks.unshift(d); await saveDecks(); decksScreen();
        toast(`Betöltve: ${d.name}, ${d.cards.length} kártya` + (dropped ? `. ${dropped} hibás kimaradt.` : '.'));
      } catch (e) { toast(e.message); }
    } });
    const line = d => h('li', { cls: 'deck-line' },
      h('div', {}, h('strong', {}, d.name), h('span', { cls: 'muted' }, `${d.cards.length} kártya`)),
      h('div', { cls: 'row' }, d.builtin
        ? btn('Másolat szerkesztése', async () => {
          const c = { id: S.uid(), name: d.name + ' (saját)', cards: d.cards.map(S.cleanCard) };
          myDecks.unshift(c); await saveDecks(); editor(c);
        }, 'ghost small')
        : [btn('Szerkesztés', () => editor(d), 'small'),
          !DEMO && btn('Letöltés', () => download(d), 'ghost small'),
          btn('Törlés', () => modal('Törlöd a paklit?', h('p', {}, `A(z) „${d.name}” pakli és mind a ${d.cards.length} kártyája végleg eltűnik.`),
            [['Mégsem', null, 'ghost'], ['Törlöm', async () => { myDecks = myDecks.filter(x => x !== d); await saveDecks(); decksScreen(); }, 'red']]), 'ghost small')]));
    show(h('main', { cls: 'page' }, pageHead('Paklik', home),
      h('section', {}, h('h2', {}, 'Saját paklik'),
        myDecks.length ? h('ul', { cls: 'plain' }, myDecks.map(line)) : h('p', { cls: 'muted' }, 'Még nincs saját paklid. Csinálj egyet, írj bele eseményeket évszámmal, a játék pedig megkeveri őket.'),
        h('div', { cls: 'row' },
          btn('Új pakli', () => { const d = { id: S.uid(), name: '', cards: [] }; editor(d); }, 'red'),
          btn('Pakli betöltése fájlból', () => file.click(), 'ghost'), file)),
      h('section', {}, h('h2', {}, 'Kész paklik'), h('ul', { cls: 'plain' }, builtinDecks.map(line)))));
  }
  function download(d) {
    const a = h('a', { href: URL.createObjectURL(new Blob([S.deckFile(d)], { type: 'application/json' })), download: (d.name || 'pakli').replace(/[\\/:*?"<>|]/g, '_') + '.json' });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  /* ---------- pakliszerkesztő ---------- */
  function editor(deck) {
    let editing = null, img = null, by = '';
    const list = h('ul', { cls: 'plain cards-list' }), count = h('h2', {});
    async function commit() {
      if (!deck.name.trim()) { deck.name = 'Saját pakli'; name.value = deck.name; }
      if (!myDecks.includes(deck)) myDecks.unshift(deck);
      return saveDecks();
    }
    const name = h('input', { id: 'dname', maxlength: '60', placeholder: 'pl. Családi pakli', value: deck.name, onchange: () => { deck.name = name.value.trim(); commit(); } });
    const text = h('textarea', { id: 'ctext', rows: '2', maxlength: '160', placeholder: 'pl. Megszületett Anna' });
    const year = h('input', { id: 'cyear', inputmode: 'numeric', maxlength: '5', placeholder: 'pl. 1998' });
    const bc = h('input', { type: 'checkbox', id: 'cbc' });
    const note = h('input', { id: 'cnote', maxlength: '300', placeholder: 'Felfedéskor jelenik meg' });
    const writer = F.author(h, 'cby', '', v => { if (!editing) by = v; });
    const preview = h('div', { cls: 'img-prev' });
    const pick = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => {
      const f = pick.files[0]; pick.value = '';
      if (!f) return;
      try { img = await S.shrinkImage(f); drawImg(); } catch { toast('Ezt a képet nem tudja megnyitni a böngésző. Próbálj JPG vagy PNG képet.'); }
    } });
    function drawImg() {
      preview.replaceChildren(...(img
        ? [h('img', { src: img, alt: 'A kártya képe' }), btn('Kép törlése', () => { img = null; drawImg(); }, 'ghost small')]
        : [btn('Kép hozzáadása', () => pick.click(), 'ghost small')]));
    }
    const submit = h('button', { type: 'submit', cls: 'btn red' });
    const cancel = btn('Mégsem', () => load(null), 'ghost');
    function load(c) {
      editing = c; img = c?.img || null;
      text.value = c?.text || ''; year.value = c ? Math.abs(c.year) : ''; bc.checked = c ? c.year < 0 : false; note.value = c?.note || ''; writer.value = c ? c.by || '' : by;
      submit.textContent = c ? 'Módosítás mentése' : 'Kártya hozzáadása';
      cancel.hidden = !c; drawImg();
      if (c) { form.scrollIntoView({ block: 'center' }); text.focus(); }
    }
    const form = h('form', { cls: 'sheet', onsubmit: async e => {
      e.preventDefault();
      const y = year.value.trim();
      if (!text.value.trim()) { toast('Írd be, mi történt.'); return text.focus(); }
      if (!/^\d{1,5}$/.test(y)) { toast('Az évszám csak számjegyekből állhat, például 1998.'); return year.focus(); }
      const c = S.cleanCard({ text: text.value, year: bc.checked ? -Number(y) : Number(y), note: note.value, by: writer.value, img });
      if (editing) deck.cards[deck.cards.indexOf(editing)] = c; else deck.cards.push(c);
      await commit(); load(null); draw(); text.focus();
    } },
      h('label', { for: 'ctext' }, 'Esemény'), text,
      h('div', { cls: 'two' },
        h('div', {}, h('label', { for: 'cyear' }, 'Évszám'), year),
        h('label', { cls: 'check' }, bc, 'időszámításunk előtt')),
      h('label', { for: 'cnote' }, 'Megjegyzés (nem kötelező)'), note,
      h('label', { for: 'cby' }, 'Ki írta?'), writer,
      preview, pick, h('div', { cls: 'row' }, submit, cancel));
    function draw() {
      count.textContent = `Kártyák a pakliban: ${deck.cards.length}`;
      const sorted = deck.cards.slice().sort((a, b) => a.year - b.year);
      list.replaceChildren(...(sorted.length ? sorted.map(c => h('li', { cls: 'card-line', style: { '--era': era(c.year) } },
        h('b', {}, fmtYear(c.year)), c.img ? h('img', { src: c.img, alt: '' }) : null, h('span', {}, c.text, c.by && h('small', { cls: 'muted' }, ` (írta: ${c.by})`)),
        h('div', { cls: 'row' }, btn('Szerkesztés', () => load(c), 'ghost small'),
          btn('Törlés', async () => { deck.cards.splice(deck.cards.indexOf(c), 1); if (editing === c) load(null); await commit(); draw(); }, 'ghost small', { 'aria-label': 'Törlés: ' + c.text }))))
        : [h('li', { cls: 'muted' }, 'Még üres. Az első kártyát fent tudod hozzáadni.')]));
    }
    function bulk() {
      const who = F.author(h, 'bby', by, v => { by = v; });
      const ta = h('textarea', { rows: '9', 'aria-label': 'Események soronként', placeholder: '1998; Megszületett Anna\n2010; Beköltöztünk a házba' });
      modal('Több kártya egyszerre', h('div', {}, h('p', {}, 'Soronként egy esemény: évszám, pontosvessző, szöveg. Excelből két oszlopot is bemásolhatsz.'), ta, h('label', { for: 'bby' }, 'Ki írta?'), who),
        [['Mégsem', null, 'ghost'], ['Hozzáadom', async () => {
          const { cards, bad } = S.parseLines(ta.value);
          cards.forEach(c => { if (who.value) c.by = who.value; });
          deck.cards.push(...cards); if (cards.length) await commit(); draw();
          if (bad.length) modal('Kimaradt sorok', h('div', {}, h('p', {}, `${cards.length} kártya bekerült. Ezekben a sorokban nem találtam évszámot és szöveget:`), h('pre', {}, bad.join('\n'))));
          else toast(`${cards.length} kártya bekerült.`);
        }, 'red']]);
    }
    show(h('main', { cls: 'page' }, pageHead('Pakli szerkesztése', decksScreen),
      h('section', {}, h('label', { for: 'dname' }, 'A pakli neve'), name),
      h('section', {}, form),
      h('section', {}, count, h('div', { cls: 'row' }, btn('Több kártya egyszerre', bulk, 'ghost'),
        btn('Játék ezzel a paklival', () => { if (!deck.cards.length) return toast('Előbb adj hozzá kártyákat.'); openLobby(false, [deck.id]); }, '')), list)));
    load(null); draw();
  }

  /* ---------- munkamenet ----------
     G.role: 'host' vezeti a játékot (egy eszközön is), 'client' csatlakozott. */
  let G = null;
  let drag = null;
  /* Frissítés után a szoba ugyanazzal a kóddal és ugyanazokkal a csapatokkal nyílik újra. */
  const hostTab = N.tab('mv.host', () => G?.role === 'host' && { online: G.online, code: G.code, lobby: G.lobby, playing: !!G.state });
  hostTab.onLeave(() => G?.net?.stop());
  async function restore() {
    const d = hostTab.load();
    if (!d) return false;
    if (d.playing) {
      const save = await S.get('save').catch(() => null);
      if (save && save.code === d.code) { resume(save); return true; }
    }
    G = { role: 'host', online: d.online, code: d.code, ready: false, state: null, sent: new Map(), lobby: d.lobby };
    if (G.online) startHosting();
    lobby();
    return true;
  }
  /* A szobakód a címben marad, így a telefon frissítés után magától visszalép. */
  const setUrl = code => { try { history.replaceState(null, '', location.pathname + (code ? '?szoba=' + code : '')); } catch (e) { console.warn(e); } };
  function closeSession() { hostTab.clear(); if (G && G.net) G.net.stop(); G = null; drag?.cancel(); }
  const readPrefs = () => { try { return JSON.parse(localStorage.getItem('mv.prefs')) || {}; } catch { return {}; } };
  const readJoin = () => { try { return JSON.parse(localStorage.getItem('mv.join')); } catch { return null; } };
  const put = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) { console.warn(e); } };

  function newPlayer(name, key = null, members = []) {
    const used = G.lobby.players.map(p => p.color);
    return { id: S.uid(), name, key, members, color: COLORS.find(c => !used.includes(c)) || COLORS[0] };
  }
  function openLobby(online, deckIds) {
    closeSession();
    const pr = readPrefs();
    const known = (pr.deckIds || []).filter(id => allDecks().some(d => d.id === id));
    G = { role: 'host', online, code: online ? N.newCode() : null, ready: false, state: null, sent: new Map(),
      lobby: { players: [], deckIds: deckIds || (known.length ? known : [builtinDecks[0].id]), target: pr.target || 5, tokens: pr.tokens ?? 2 } };
    const teams = F.load();
    for (const t of (teams.length ? teams : online ? [] : [{ name: '' }, { name: '' }]).slice(0, MAX_PLAYERS)) G.lobby.players.push(newPlayer(t.name, null, t.members));
    if (online) startHosting();
    lobby();
  }
  function startHosting() {
    const g = G;
    g.net = N.host(g.code, {
      ready: () => { g.ready = true; g.netError = null; if (G === g) refresh(); },
      error: t => { if (G === g) { toast(t); g.netError = t; refresh(); } },
      presence: (key, on) => {
        if (G !== g) return;
        const p = g.lobby.players.find(x => x.key === key);
        if (p) toast(on ? `${p.name} visszatért.` : `${p.name} kapcsolata megszakadt.`);
        broadcast(); refresh();
      },
      message: (key, m) => {
        if (G !== g) return;
        if (m.t === 'hello') {
          g.sent.delete(key);
          const name = String(m.name || '').trim().slice(0, 16) || 'Névtelen';
          let p = g.lobby.players.find(x => x.key === key);
          if (!p && (p = F.sameName(g.lobby.players, name, x => !x.key || !g.net.online(x.key)))) { p.key = key; persist(); toast(`${p.name} csatlakozott.`); }
          if (!p) {
            if (g.lobby.players.length >= MAX_PLAYERS) { g.net.send(key, { t: 'full' }); return g.net.drop(key); }
            g.lobby.players.push(newPlayer(name, key));
            toast(`${name} csatlakozott.` + (g.state ? ' A következő játékban már játszik.' : ''));
            persist();
          }
          broadcast(); refresh();
        } else if (m.t === 'act' && m.a && typeof m.a === 'object') hostAct(m.a, key);
        else if (m.t === 'take' && !g.state) {
          const L = g.lobby.players, p = L.find(x => x.key === key), t = L.find(x => x.id === m.id && !x.key);
          if (!p || !t) return;
          t.key = key;
          if (p.members.length) p.key = null; else L.splice(L.indexOf(p), 1);
          broadcast(); refresh();
        }
        else if (m.t === 'leave') {
          const i = g.lobby.players.findIndex(x => x.key === key);
          if (i >= 0) {
            const p = g.lobby.players[i];
            if (g.state || p.members.length) p.key = null; else g.lobby.players.splice(i, 1);
            toast(`${p.name} kilépett.`);
          }
          g.net.drop(key); persist(); broadcast(); refresh();
        }
      },
    });
  }
  const refresh = () => { if (!G) return; if (G.role === 'host' && !G.state) lobby(); else renderGame(); };

  /* Kit irányít ez az eszköz? A gazda viszi azokat is, akiknek épp nincs kapcsolatuk. */
  const controls = (p, key) => key ? p.key === key : (!p.key || !G.net?.online(p.key));
  const ownedBy = key => G.lobby.players.filter(p => controls(p, key)).map(p => p.id);

  function hostAct(a, key = null) {
    const s = G.state;
    if (!s) return;
    const mine = ownedBy(key);
    if (a.type === 'reveal' ? key !== null : a.type === 'next' ? key && !mine.includes(s.players[s.turn].id) : !mine.includes(a.pid)) return;
    if (!E.act(s, a)) return;
    persist(); broadcast(); renderGame();
  }
  const act = a => G.role === 'host' ? hostAct(a) : G.net.send({ t: 'act', a });

  function visibleImages(v) {
    const ids = v.players.flatMap(p => p.cards).concat(v.current || []).filter(c => c.hasImg).map(c => c.id);
    return ids;
  }
  function broadcast() {
    if (!G?.net || G.role !== 'host') return;
    const v = G.state && E.view(G.state);
    for (const p of G.lobby.players) {
      if (!p.key) continue;
      if (!v) {
        G.net.send(p.key, { t: 'lobby', me: p.id, players: G.lobby.players.map(x => ({ id: x.id, name: x.name || 'Névtelen', color: x.color, members: x.members, free: !x.key && !!x.name })) });
        continue;
      }
      const sent = G.sent.get(p.key) || new Set(); G.sent.set(p.key, sent);
      for (const id of visibleImages(v)) if (!sent.has(id) && G.net.online(p.key)) { sent.add(id); G.net.send(p.key, { t: 'img', id, data: imgs.get(id) }); }
      G.net.send(p.key, { t: 'state', v, owned: ownedBy(p.key), offline: offline() });
    }
  }
  const offline = () => G.lobby.players.filter(p => p.key && !G.net?.online(p.key)).map(p => p.id);
  let saving = Promise.resolve();
  function persist() {
    if (!G || G.role !== 'host' || !G.state) return;
    hostTab.save();
    const data = structuredClone({ online: G.online, code: G.code, lobby: G.lobby, state: G.state });
    saving = saving.then(() => S.set('save', data)).catch(e => console.warn(e));
  }
  function resume(save) {
    closeSession();
    G = { role: 'host', online: save.online, code: save.code, ready: false, state: save.state, lobby: save.lobby, sent: new Map() };
    G.lobby.players.forEach(p => { p.members = p.members || []; });
    loadImages();
    if (G.online) startHosting();
    renderGame();
  }
  function loadImages() {
    imgs.clear();
    const s = G.state;
    for (const c of [...s.deck, s.current, ...s.players.flatMap(p => p.cards)]) if (c?.img) imgs.set(c.id, c.img);
  }

  /* ---------- előkészület ---------- */
  function lobby() {
    hostTab.save();
    if (document.activeElement?.dataset?.pname && G.lobbyEl?.isConnected) { G.lobbyPlayers?.(); return; }
    const L = G.lobby;
    const plist = h('ul', { cls: 'plain players teams' });
    const info = h('p', { cls: 'muted' });
    const addBtn = btn('Csapat hozzáadása', () => { L.players.push(newPlayer('')); drawPlayers(); plist.querySelector('li:last-child input')?.focus(); }, 'ghost');
    const startBtn = btn('Keverés és kezdés', start, 'red big');
    function drawPlayers() {
      const focus = document.activeElement?.dataset?.pname;
      const row = new Map([...plist.children].map(li => [li.dataset.id, li]));
      plist.replaceChildren(...L.players.map((p, i) => {
        const li = h('li', { 'data-id': p.id, style: { '--pc': p.color } }, h('span', { cls: 'dot' }),
          p.key ? h('span', { cls: 'grow' }, p.name, h('span', { cls: 'muted' }, G.net?.online(p.key) ? ' (telefonnal)' : ' (nincs kapcsolat)'))
            : (row.get(p.id)?.querySelector('input') || h('input', { 'data-pname': p.id, 'aria-label': `${i + 1}. csapat neve`, maxlength: '16', placeholder: `${i + 1}. csapat neve`, value: p.name, oninput: e => { p.name = e.target.value.trim(); if (G.online) broadcast(); } })),
          i > 0 && btn('Fel', () => { [L.players[i - 1], L.players[i]] = [p, L.players[i - 1]]; drawPlayers(); }, 'ghost small', { 'aria-label': 'Előrébb a sorrendben' }),
          btn('Törlés', () => { L.players.splice(i, 1); if (p.key) { G.net.send(p.key, { t: 'gone' }); G.net.drop(p.key); } drawPlayers(); broadcast(); }, 'ghost small', { 'aria-label': 'Csapat törlése' }),
          F.picker(h, L.players, p, () => { drawPlayers(); broadcast(); }));
        return li;
      }));
      if (focus) plist.querySelector(`[data-pname="${focus}"]`)?.focus();
      addBtn.disabled = L.players.length >= MAX_PLAYERS;
      drawInfo();
    }
    function drawInfo() {
      const n = pool().length, need = L.players.length * L.target;
      info.textContent = !n ? 'Válassz legalább egy paklit.' : `${n} kártya kerül a pakliba.` + (n < need ? ' Lehet, hogy elfogy, mielőtt valaki célba ér. Olyankor a legtöbb kártya nyer.' : '');
    }
    const pool = () => allDecks().filter(d => L.deckIds.includes(d.id)).flatMap(d => d.cards);
    function start() {
      const cards = pool();
      if (!L.players.length) return toast('Adj hozzá legalább egy csapatot.');
      if (cards.length < L.players.length + 1) return toast(`Ennyi csapathoz legalább ${L.players.length + 1} kártya kell. Válassz még paklit.`);
      L.players.forEach((p, i) => { if (!p.name) p.name = `${i + 1}. csapat`; });
      if (L.players.every(p => cards.every(c => F.wrote(p, c.by)))) return toast('Minden eseményt ez a csapat írt. Adj hozzá még egy csapatot vagy paklit.');
      F.save(L.players);
      put('mv.prefs', { deckIds: L.deckIds, target: L.target, tokens: L.tokens });
      G.state = E.create({ players: L.players, target: L.target, tokens: L.tokens, cards: cards.map(c => ({ id: S.uid(), text: c.text, year: c.year, note: c.note || '', by: c.by || '', ...(c.img ? { img: c.img } : {}) })) });
      G.sent.clear(); G.ui = null; loadImages(); persist(); broadcast(); renderGame();
    }
    const choice = (label, key, opts) => h('div', { cls: 'field' }, h('label', { for: 's-' + key }, label),
      h('select', { id: 's-' + key, onchange: e => { L[key] = Number(e.target.value); drawInfo(); } }, opts.map(([v, t]) => h('option', { value: String(v), selected: L[key] === v }, t))));
    const deckRow = d => h('label', { cls: 'pick' }, h('input', { type: 'checkbox', checked: L.deckIds.includes(d.id), onchange: e => {
      L.deckIds = e.target.checked ? [...L.deckIds, d.id] : L.deckIds.filter(x => x !== d.id); drawInfo();
    } }), h('span', { cls: 'grow' }, d.name), h('span', { cls: 'muted' }, String(d.cards.length)));

    let room = null;
    if (G.online) {
      const link = canShareLink ? location.href.split(/[?#]/)[0] + '?szoba=' + G.code : null;
      const qr = h('div', { cls: 'qr' });
      if (link) { const q = window.qrcode(0, 'M'); q.addData(link); q.make(); qr.innerHTML = q.createSvgTag({ cellSize: 4, margin: 8, scalable: true }); }
      room = h('section', { cls: 'room cloth' },
        h('div', { cls: 'grow' }, h('p', {}, 'Szobakód'), h('div', { cls: 'code' }, G.code),
          h('p', {}, G.netError || (G.ready ? 'A többiek a „Csatlakozás kóddal” gombbal lépnek be.' + (link ? ' Vagy olvassák be a képet a telefonjukkal.' : '') : 'Szoba megnyitása…')),
          link && btn('Link másolása', () => navigator.clipboard.writeText(link).then(() => toast('A link a vágólapon van.'), () => modal('A szoba linkje', h('p', {}, link))), 'white small')),
        link && qr);
    }
    const el = G.lobbyEl = h('main', { cls: 'page' }, pageHead(G.online ? 'Szoba' : 'Játék egy eszközön', home), room,
      h('section', {}, h('h2', {}, 'Csapatok'), h('p', { cls: 'muted' }, 'Ebben a sorrendben jönnek. Koppints a tagok nevére: a csapat nem kapja meg a saját tagja eseményeit.' + (G.online ? ' Csapatonként egy telefon elég: belépés után kiválasztja, melyik csapaté.' : '')), plist, h('div', { cls: 'row' }, addBtn)),
      h('section', {}, h('h2', {}, 'Paklik'),
        myDecks.map(deckRow), builtinDecks.map(deckRow), info),
      h('section', { cls: 'two' },
        choice('Ennyi kártyával lehet nyerni', 'target', [[3, '3 (villámjáték)'], [5, '5'], [7, '7'], [10, '10'], [15, '15']]),
        choice('Zsetonok', 'tokens', [[0, 'Nem kellenek'], [1, 'Fejenként 1'], [2, 'Fejenként 2'], [3, 'Fejenként 3']])),
      h('div', { cls: 'start' }, startBtn));
    G.lobbyPlayers = drawPlayers;
    const y = window.scrollY, was = !!document.querySelector('.start');
    show(el); drawPlayers();
    if (was) window.scrollTo(0, y);
  }

  /* ---------- csatlakozás ---------- */
  function joinScreen(code = '') {
    const last = readJoin();
    const ci = h('input', { id: 'jc', cls: 'codein', maxlength: '5', autocomplete: 'off', autocapitalize: 'characters', value: code, oninput: () => { ci.value = N.cleanCode(ci.value); } });
    const ni = h('input', { id: 'jn', maxlength: '16', value: last?.name || '', autocomplete: 'nickname' });
    show(h('main', { cls: 'page narrow' }, pageHead('Csatlakozás', home),
      h('form', { cls: 'sheet', onsubmit: e => {
        e.preventDefault();
        if (ci.value.length !== 5) { toast('A szobakód öt betű.'); return ci.focus(); }
        if (!ni.value.trim()) { toast('Írd be a csapat nevét.'); return ni.focus(); }
        joinRoom(ci.value, ni.value.trim());
      } }, h('label', { for: 'jc' }, 'Szobakód'), ci, h('label', { for: 'jn' }, 'Csapatnév (vagy a neved)'), ni,
        h('button', { type: 'submit', cls: 'btn red big' }, 'Belépek'))));
    (code ? ni : ci).focus();
  }
  function joinRoom(code, name) {
    closeSession();
    const last = readJoin();
    const key = last?.code === code && last.key ? last.key : S.uid() + S.uid();
    put('mv.join', { code, name, key });
    setUrl(code);
    const g = G = { role: 'client', online: true, code, status: 'connecting', view: null, owned: [], offline: [] };
    imgs.clear();
    const leave = () => { put('mv.join', null); g.net.send({ t: 'leave' }); g.net.stop(); g.net = null; home(); };
    g.leave = leave;
    const end = text => { put('mv.join', null); home(); toast(text); };
    g.net = N.join(code, key, name, {
      status: st => { if (G !== g) return; g.status = st; g.view ? renderGame() : wait(); },
      message: m => {
        if (G !== g) return;
        if (m.t === 'img') { if (S.isImg(m.data)) imgs.set(m.id, m.data); }
        else if (m.t === 'lobby') { g.view = null; g.lobby = m; const me = m.players.find(p => p.id === m.me); if (me) put('mv.join', { code, name: me.name, key }); wait(); }
        else if (m.t === 'state') { g.view = m.v; g.owned = m.owned; g.offline = m.offline; renderGame(); }
        else if (m.t === 'full') end(`Ebben a szobában már ${MAX_PLAYERS} csapat van.`);
        else if (m.t === 'gone') end('A szoba gazdája kivett a játékból.');
      },
    });
    function wait() {
      const text = N.TROUBLE[g.status] ? N.TROUBLE[g.status]
        : g.status !== 'open' || !g.lobby ? 'Csatlakozás…' : 'Bent vagy. A játékot a szoba gazdája indítja el.';
      show(h('main', { cls: 'page narrow' }, h('h1', {}, `Szoba: ${code}`), h('p', { role: 'status' }, text),
        g.lobby && h('ul', { cls: 'plain players' }, g.lobby.players.map(p => h('li', { style: { '--pc': p.color } }, h('span', { cls: 'dot' }), p.name + (p.id === g.lobby.me ? ' (te)' : '')))),
        (() => {
          const me = g.status === 'open' && g.lobby?.players.find(p => p.id === g.lobby.me), free = g.lobby?.players.filter(p => p.free) || [];
          return me && !me.members.length && free.length > 0 && h('section', {}, h('h2', {}, 'Melyik csapat telefonja ez?'), free.map(t => btn([h('strong', {}, t.name), t.members.length ? h('small', {}, t.members.join(', ')) : null].filter(Boolean), () => g.net.send({ t: 'take', id: t.id }), 'team-btn')));
        })(),
        btn('Kilépek', leave, 'ghost')));
    }
    wait();
  }

  /* ---------- játékasztal ---------- */
  function buildTable() {
    const u = { seats: new Map(), draft: null, guess: '', challenger: null, turnKey: '' };
    u.stand = h('div', { cls: 'standing', role: 'list', 'aria-label': 'Állás' });
    u.table = h('div', { cls: 'table-area' }, u.cloth = h('div', { cls: 'cloth oval' }), u.center = h('div', { cls: 'center' }));
    u.line = h('div', { cls: 'line' });
    u.status = h('p', { cls: 'status', 'aria-live': 'polite' });
    u.actions = h('div', { cls: 'actions' });
    u.net = h('div', { cls: 'netbar', role: 'status', hidden: true });
    u.info = h('span', { cls: 'left' });
    u.root = h('main', { cls: 'game' },
      h('header', { cls: 'bar' }, btn('Kilépés', quit, 'outl small'), u.info, btn('Szabály', rules, 'outl small')),
      u.net, u.stand, u.table,
      h('section', { cls: 'tray' }, u.status, u.line, h('div', { cls: 'ends', 'aria-hidden': 'true' }, h('span', {}, 'korábban'), h('i', {}), h('span', {}, 'később')), u.actions));
    return u;
  }
  function quit() {
    if (G.role === 'client') return modal('Kilépsz a szobából?', h('p', {}, 'A lapjaidat a szoba gazdája viszi tovább.'), [['Maradok', null, 'ghost'], ['Kilépek', G.leave, 'red']]);
    const over = G.state.phase === 'over';
    modal('Kilépsz?', h('p', {}, over ? 'A játék véget ért.' : 'Az állást elmentettem, a főoldalról folytathatod.' + (G.online ? ' Amíg nem jössz vissza, a többiek várnak.' : '')), [['Maradok', null, 'ghost'], ['Kilépek', home, 'red']]);
  }
  function showPlayer(p, v) {
    modal(`${p.name} idővonala`, h('div', { cls: 'mini-line' }, p.cards.map(c => cardEl(c))));
  }
  function detail(c) {
    modal(fmtYear(c.year), h('div', { cls: 'detail' }, c.hasImg && imgs.has(c.id) && h('img', { src: imgs.get(c.id), alt: '' }), h('p', {}, c.text), c.note && h('p', { cls: 'muted' }, c.note)));
  }

  function renderGame() {
    if (!G) return;
    if (drag) { drag.pending = true; return; }
    const v = G.role === 'host' ? E.view(G.state) : G.view;
    if (!v) return;
    const owned = G.role === 'host' ? ownedBy(null) : G.owned;
    const off = G.role === 'host' ? offline() : G.offline;
    if (!G.ui) G.ui = buildTable();
    const u = G.ui;
    if (!u.root.isConnected) show(u.root);
    const me = v.players[v.turn], mine = owned.includes(me.id), n = v.players.length;
    const name = id => v.players.find(p => p.id === id)?.name || '';
    const key = v.turn + '/' + (v.current?.id || '');
    const newTurn = u.turnKey !== key;
    if (newTurn) { u.turnKey = key; u.draft = null; u.guess = ''; u.challenger = null; }
    if (v.phase !== 'place') u.draft = null;
    if (u.challenger && !v.undecided.includes(u.challenger)) u.challenger = null;
    u.root.style.setProperty('--pc', me.color);
    u.root.classList.toggle('done', v.phase === 'over');

    u.info.textContent = `${v.left} kártya a pakliban`;
    u.net.hidden = G.role === 'host' ? !(G.online && !G.ready) : G.status === 'open';
    u.net.textContent = G.role === 'host' ? (G.netError || 'Szoba újranyitása…') : N.TROUBLE[G.status] || 'Megszakadt a kapcsolat, újra próbálom…';

    /* állás */
    const top = Math.max(...v.players.map(p => p.cards.length));
    u.stand.replaceChildren(...v.players.slice().sort((a, b) => b.cards.length - a.cards.length).map(p =>
      h('div', { role: 'listitem', cls: 'st' + (p.id === me.id ? ' now' : ''), style: { '--pc': p.color, '--w': Math.min(100, 100 * p.cards.length / v.target) + '%' } },
        h('span', { cls: 'st-n' }, p.name), h('b', {}, `${p.cards.length}/${v.target}`), h('i', {}))));

    /* székek: a soron lévő mindig alul, a többiek sorrendben körben */
    for (const [id, el] of u.seats) if (!v.players.some(p => p.id === id)) { el.remove(); u.seats.delete(id); }
    const pow = x => Math.sign(x) * Math.abs(x) ** 0.7;
    v.players.forEach((p, i) => {
      let el = u.seats.get(p.id);
      if (!el) { el = h('button', { type: 'button', cls: 'seat' }); u.seats.set(p.id, el); u.table.append(el); }
      const t = 2 * Math.PI * ((i - v.turn + n) % n) / n;
      el.style.setProperty('--x', 50 - 50 * pow(Math.sin(t)) + '%');
      el.style.setProperty('--y', 50 + 50 * pow(Math.cos(t)) + '%');
      el.style.setProperty('--pc', p.color);
      el.classList.toggle('active', i === v.turn);
      el.tabIndex = i === v.turn ? -1 : 0;
      el.onclick = () => showPlayer(p, v);
      el.setAttribute('aria-label', `${p.name}, ${p.cards.length} kártya. Idővonal megnyitása`);
      el.replaceChildren(
        h('span', { cls: 'hand' }, p.cards.map(c => h('span', { cls: 'mini', style: { '--era': era(c.year) } }, c.year < 0 ? '−' + -c.year : String(c.year)))),
        h('span', { cls: 'plate' }, h('span', { cls: 'pn' }, p.name), v.tokensOn && tokens(p.tokens), off.includes(p.id) && h('span', { cls: 'off' }, 'nincs kapcsolat')));
    });

    /* az asztal közepe */
    const c = v.current;
    if (v.phase === 'reveal') {
      const r = v.result;
      const verdict = r.ok ? 'Jó helyre került!' : r.stolenBy ? `${name(r.stolenBy)} viszi a kártyát!` : 'Nem ide való.';
      u.center.replaceChildren(h('div', { cls: 'reveal ' + (r.ok ? 'good' : 'bad') }, cardEl(c, 'big' + (u.revealed === key ? '' : ' flip')),
        h('p', { cls: 'verdict' }, verdict), c.note && h('p', { cls: 'note' }, c.note), c.by && h('p', { cls: 'note' }, `Írta: ${c.by}`)));
      u.revealed = key;
    } else if (v.phase === 'place' && u.draft === null) {
      const el = cardEl(c, 'big' + (mine ? ' grab' : '') + (newTurn ? ' deal' : ''));
      if (mine) startDrag(el, c, u);
      u.center.replaceChildren(el);
    } else if (v.phase === 'over') u.center.replaceChildren();
    else u.center.replaceChildren(h('div', { cls: 'slot' }, h('p', {}, c.text)));

    /* a soron lévő idővonala */
    const keep = u.line.scrollLeft;
    const base = v.phase === 'reveal' && v.result.ok ? me.cards.filter(x => x.id !== c.id) : me.cards;
    const placedAt = v.phase === 'place' ? u.draft : v.phase === 'over' ? null : v.placement;
    const canPick = (v.phase === 'place' && mine) || (v.phase === 'challenge' && u.challenger);
    const kids = [];
    let placedEl = null;
    for (let g = 0; g <= base.length; g++) {
      const ch = v.challenges.find(x => x.gap === g);
      if (placedAt === g) {
        placedEl = cardEl(c, 'placed ' + (v.phase === 'reveal' ? (v.result.ok ? 'good' : 'bad') : ''));
        if (v.phase === 'place' && mine) { placedEl.classList.add('grab'); startDrag(placedEl, c, u); }
        placedEl.dataset.gap = g;
        kids.push(placedEl);
      } else if (canPick && !(ch && v.phase === 'challenge')) {
        const where = g === 0 ? `${fmtYear(base[0].year)} elé` : g === base.length ? `${fmtYear(base[g - 1].year)} után` : `${fmtYear(base[g - 1].year)} és ${fmtYear(base[g].year)} közé`;
        kids.push(h('button', { type: 'button', cls: 'gap', 'data-gap': String(g), 'aria-label': where, onclick: () => pickGap(g) }, 'ide'));
      } else kids.push(h('span', { cls: 'gap still' }, ch && h('span', { cls: 'claim', style: { '--pc': v.players.find(p => p.id === ch.pid).color } }, name(ch.pid))));
      if (g < base.length) { const b = base[g], el = cardEl(b); el.onclick = () => detail(b); kids.push(el); }
    }
    u.line.replaceChildren(...kids);
    u.line.scrollLeft = keep;
    if (newTurn || (placedEl && u.shown !== key + v.phase + placedAt)) {
      u.shown = key + v.phase + placedAt;
      const target = placedEl || null;
      u.line.scrollLeft = target ? target.offsetLeft - (u.line.clientWidth - target.offsetWidth) / 2 : (u.line.scrollWidth - u.line.clientWidth) / 2;
    }

    /* mondat és gombok */
    const A = [];
    const who = h('b', { cls: 'who' }, me.name);
    const tok = v.tokensOn ? tokens(me.tokens) : null;
    if (v.phase === 'place') {
      u.status.replaceChildren(who, ...(tok ? [tok] : []), h('span', {}, mine ? (u.draft === null ? 'jön. Húzd be a kártyát a helyére!' : 'jön. Biztos ide teszed?') : 'jön, most gondolkodik.'));
      if (mine) {
        if (u.draft !== null) {
          const inp = v.tokensOn && h('input', { id: 'guess', inputmode: 'numeric', maxlength: '6', placeholder: 'pl. 1969', value: u.guess, oninput: e => { u.guess = e.target.value; } });
          if (inp) A.push(h('label', { cls: 'guess', for: 'guess' }, h('span', {}, 'Pontos év?'), inp, h('span', { cls: 'bonus', title: 'Ha eltalálod, kapsz egy zsetont' }, '+1', tokens(1))));
          A.push(btn('Ide teszem', () => {
            const t = u.guess.trim();
            act({ type: 'place', pid: me.id, gap: u.draft, guess: /^-?\d{1,5}$/.test(t) ? Number(t) : null });
          }, 'red'), btn('Vissza', () => { u.draft = null; renderGame(); }, 'quiet'));
        } else if (v.tokensOn && me.tokens > 0 && v.canSkip) A.push(btn('Másik kártyát kérek (1 zseton)', () => act({ type: 'skip', pid: me.id }), 'quiet'));
      }
    } else if (v.phase === 'challenge') {
      const minePending = v.undecided.filter(id => owned.includes(id)), wait = v.undecided.filter(id => !owned.includes(id));
      if (u.challenger) {
        u.status.replaceChildren(h('b', { cls: 'who' }, name(u.challenger)), h('span', {}, 'vitatja. Koppints arra a helyre, ahová szerinte való!'));
        A.push(btn('Mégsem vitatja', () => { u.challenger = null; renderGame(); }, 'quiet'));
      } else {
        u.status.replaceChildren(who, h('span', {}, 'ide tette.' + (minePending.length ? ' Vitatja valaki?' : wait.length ? ` Várunk rájuk: ${wait.map(name).join(', ')}` : '')));
        for (const id of minePending) A.push(btn(minePending.length === 1 && G.role === 'client' ? 'Vitatom (1 zseton)' : `${name(id)} vitatja`, () => { u.challenger = id; renderGame(); }, 'chip', { style: { '--pc': v.players.find(p => p.id === id).color } }));
        if (minePending.length) A.push(btn(wait.length ? 'Nem vitatom' : 'Felfedés', () => { for (const id of minePending) act({ type: 'pass', pid: id }); }, 'red'));
        else if (G.role === 'host') A.push(btn('Nem várunk, felfedés', () => act({ type: 'reveal' }), 'quiet'));
      }
    } else if (v.phase === 'reveal') {
      const r = v.result, last = v.next === null;
      u.status.replaceChildren(who, h('span', {}, `${r.ok ? 'megtartja a kártyát' : 'nem kap kártyát'}: ${fmtYear(c.year)}.` + (r.exact ? ' Pontos évszám, jár érte a zseton!' : v.guess !== null ? ` A tippje ${fmtYear(v.guess)} volt.` : '')));
      if (mine || G.role === 'host') A.push(btn(last ? 'Eredmény' : `Következő: ${v.next}`, () => act({ type: 'next' }), 'red'));
    } else u.status.replaceChildren(h('b', {}, 'Vége a játéknak.'));
    u.actions.replaceChildren(...A);

    if (v.phase === 'over') {
      const win = v.winners.map(name);
      const rank = v.players.slice().sort((a, b) => b.cards.length - a.cards.length);
      u.center.replaceChildren(h('div', { cls: 'over' }, h('h2', {}, win.length > 1 ? `Holtverseny: ${win.join(' és ')}` : `${win[0]} nyert!`),
        h('ol', {}, rank.map(p => h('li', { style: { '--pc': p.color } }, h('span', { cls: 'dot' }), h('span', { cls: 'grow' }, p.name), h('b', {}, `${p.cards.length} kártya`)))),
        G.role === 'host' ? btn('Új játék', () => { G.state = null; G.ui = null; broadcast(); lobby(); }, 'red') : h('p', {}, 'Új játékot a szoba gazdája indíthat.')));
    }

    function pickGap(g) {
      if (v.phase === 'place') { u.draft = g; renderGame(); }
      else { const pid = u.challenger; u.challenger = null; act({ type: 'challenge', pid, gap: g }); if (G?.role === 'client') renderGame(); }
    }
  }
  const tokens = k => h('span', { cls: 'tokens', role: 'img', 'aria-label': `${k} zseton` }, Array.from({ length: k }, () => h('i', {})));

  /* ---------- húzás egérrel és ujjal ---------- */
  function startDrag(el, c, u) {
    el.addEventListener('pointerdown', e => {
      if (e.button || drag) return;
      e.preventDefault();
      const x0 = e.clientX, y0 = e.clientY, box = el.getBoundingClientRect();
      let ghost = null, over = null, x = x0, y = y0, raf = 0;
      const zones = () => [...u.line.querySelectorAll('[data-gap]')];
      function hit() {
        const r = u.line.getBoundingClientRect();
        let best = null, dist = Infinity;
        if (y > r.top - 50) for (const z of zones()) {
          const b = z.getBoundingClientRect(), d = Math.abs((b.left + b.right) / 2 - x);
          if (d < dist) { dist = d; best = z; }
        }
        if (best !== over) { over?.classList.remove('hot'); best?.classList.add('hot'); over = best; }
      }
      function tick() {
        const r = u.line.getBoundingClientRect();
        if (y > r.top - 50) {
          if (x < r.left + 45) u.line.scrollLeft -= 7;
          else if (x > r.right - 45) u.line.scrollLeft += 7;
        }
        hit(); raf = requestAnimationFrame(tick);
      }
      function move(ev) {
        if (ev.pointerId !== e.pointerId) return;
        x = ev.clientX; y = ev.clientY;
        if (!ghost) {
          if (Math.hypot(x - x0, y - y0) < 6) return;
          ghost = cardEl(c, 'flying'); document.body.append(ghost);
          el.classList.add('lifted'); u.root.classList.add('dragging');
          tick();
        }
        ghost.style.transform = `translate(${x - ghost.offsetWidth / 2}px, ${y - ghost.offsetHeight * 0.7}px) rotate(-3deg)`;
      }
      function done(commit) {
        cancelAnimationFrame(raf);
        window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', stop);
        const moved = !!ghost;
        ghost?.remove(); over?.classList.remove('hot'); el.classList.remove('lifted'); u.root.classList.remove('dragging');
        const pending = drag?.pending; drag = null;
        if (commit && moved && over) u.draft = Number(over.dataset.gap);
        else if (commit && !moved && u.draft === null) toast('Húzd le a kártyát az idővonalra, vagy koppints egy „ide” helyre.');
        if (moved || pending) renderGame();
      }
      const up = ev => { if (ev.pointerId === e.pointerId) done(true); };
      const stop = ev => { if (ev.pointerId === e.pointerId) done(false); };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', stop);
      drag = { pending: false, cancel: () => done(false) };
    });
  }

  /* ---------- indulás ---------- */
  (async () => {
    try { myDecks = (await S.get('decks')) || [{ id: S.uid(), name: 'Családi események', cards: [] }]; } catch (e) { console.warn(e); toast('A böngésző nem enged menteni, a paklijaid csak a lap bezárásáig maradnak meg.'); }
    const code = N.cleanCode(new URLSearchParams(location.search).get('szoba'));
    if (code.length === 5) {
      const last = readJoin();
      if (last?.code === code) joinRoom(code, last.name); else joinScreen(code);
    } else if (!await restore()) home();
  })();
})();
