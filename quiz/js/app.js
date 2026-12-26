/* A kvíz képernyői: kérdések szerkesztése, szoba, játék. */
(function () {
  'use strict';
  const { quiz: E, questions: Q, store: S, net: N, family: F } = window.MV;
  const app = document.getElementById('app');
  const COLORS = ['#c8321f', '#1f7a5c', '#a3490a', '#8a2f86', '#0f6f94', '#5b6b12', '#b02a5e', '#4a4f5c'];
  const MAX_PLAYERS = 20, IMG_SIZE = 1000, LETTERS = 'ABCD';
  const params = new URLSearchParams(location.search);
  const PHOTO = params.get('mod') === 'kep';
  /* A szlengjáték (szleng/) ugyanez a kvíz, de mindenki egyedül játszik, és saját kérdései, szobái, mentése vannak. */
  const SOLO = !!window.MV_SOLO;
  const KEY = SOLO ? 'szleng.' : 'quiz.';
  const TITLE = SOLO ? 'Szlengkitaláló' : PHOTO ? 'Ki van a képen?' : 'Családi kvíz';
  const SETS = SOLO ? 'Szlengkérdések' : 'Kérdések és képek';
  document.title = TITLE;

  /* ---------- segédek ---------- */
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'style') for (const [a, b] of Object.entries(v)) el.style.setProperty(a, b);
      else if (k in el && typeof v !== 'string') el[k] = v;
      else el.setAttribute(k === 'cls' ? 'class' : k, v === true ? '' : v);
    }
    el.append(...kids.flat(Infinity).filter(x => x !== null && x !== undefined && x !== false));
    return el;
  }
  const btn = (label, onclick, cls = '', extra = {}) => h('button', { type: 'button', cls: 'btn ' + cls, onclick, ...extra }, label);
  const show = (...els) => { app.replaceChildren(...els); window.scrollTo(0, 0); };
  const pageHead = (title, back) => h('header', { cls: 'page-head' }, btn('Vissza', back, 'ghost small'), h('h1', {}, title));
  const muted = t => h('p', { cls: 'muted' }, t);
  let toastTimer;
  function toast(text) {
    const t = document.getElementById('toast');
    t.textContent = text; t.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 3800);
  }
  function modal(title, body, buttons = [['Bezárom', null, 'ghost']]) {
    const d = h('dialog', { 'aria-label': title, onclose: () => d.remove() },
      h('div', { cls: 'dlg' }, h('h2', {}, title), body,
        h('div', { cls: 'row end' }, buttons.map(([l, f, c]) => btn(l, () => { d.close(); if (f) f(); }, c)))));
    document.body.append(d); d.showModal();
  }
  const local = {
    get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
    set: (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) { console.warn(e); } },
  };
  /* Játék közben ne aludjon el a képernyő (ahol a böngésző tudja). */
  let lock = null;
  async function stayAwake() {
    if (!G || document.hidden || (lock && !lock.released)) return;
    try { lock = await navigator.wakeLock?.request('screen'); } catch { /* nem baj, ha nem megy */ }
  }
  document.addEventListener('visibilitychange', stayAwake);

  /* ---------- kérdéssorok ---------- */
  let sets = [];
  /* Az oldalba épített kérdéssor (szleng/kerdesek.js). Ha szerkesztik, a böngészőbe mentett változat él; ha törlik, nem jön vissza. */
  const BUILTIN = 'beepitett';
  function addBuiltin() {
    if (!window.MV_BUILTIN || local.get(KEY + 'nobuiltin')) return;
    const b = { ...Q.parseSetFile(JSON.stringify(window.MV_BUILTIN)), id: BUILTIN };
    if (!sets.some(s => s.id === BUILTIN || (s.name === b.name && s.items.length === b.items.length))) sets.push(b);
  }
  async function saveSets() {
    try { await S.set(KEY + 'sets', sets); return true; }
    catch (e) { console.warn(e); toast('Nem sikerült menteni a böngészőbe. Töltsd le fájlba, hogy ne vesszen el.'); return false; }
  }
  const count = s => s.items.filter(Q.playable).length;
  /* A szobakód a címben marad, amíg bent vagyunk: így frissítés után magától visszalép a telefon. */
  function setUrl(code) {
    try { history.replaceState(null, '', location.pathname + (code ? '?szoba=' + code : PHOTO ? '?mod=kep' : '')); } catch (e) { console.warn(e); }
  }
  const goHub = () => { location.href = '../index.html'; };

  async function home() {
    closeSession();
    if (/szoba=/.test(location.search)) setUrl(null);
    let save = null;
    try { save = await S.get(KEY + 'save'); if (save?.state.phase === 'over') { save = null; await S.del(KEY + 'save'); } } catch (e) { console.warn(e); }
    const joined = local.get(KEY + 'join');
    show(h('main', { cls: 'home cloth' }, h('div', { cls: 'home-in' },
      h('h1', { cls: 'hub-title' }, TITLE),
      h('p', { cls: 'lead' }, SOLO ? 'Tudod, mit jelent? Itt mindenki magáért játszik, a saját telefonján.' : PHOTO ? 'A fénykép a nagy képernyőn, a tippek a telefonokon. Ki ismeri fel először?' : 'A kérdés a nagy képernyőn, a válasz a telefonokon. A gyorsabb jó válasz többet ér.'),
      h('div', { cls: 'home-btns' },
        save && btn(save.code ? `Játék folytatása (${save.code})` : 'Játék folytatása', () => resume(save), 'sun'),
        joined && !save && btn(`Vissza a szobába (${joined.code})`, () => joinRoom(joined.code, joined.name), 'sun'),
        btn(SOLO ? 'Szoba nyitása' : 'Játék telefonokkal', () => openLobby(true), 'red'),
        !SOLO && btn('Játék egy eszközön', () => openLobby(false), 'white'),
        btn('Csatlakozás kóddal', () => joinScreen(), 'white')),
      h('div', { cls: 'home-links' },
        btn(SETS, setsScreen, 'outl'), btn('Játékszabály', rules, 'outl'), btn('Vissza a játékokhoz', goHub, 'outl')))));
  }
  function rules() {
    if (SOLO) return modal('Játékszabály', h('div', { cls: 'prose' },
      h('p', {}, 'Mindenki a saját telefonjával lép be, és egyedül játszik. Először csak a kérdés látszik, pár másodperc múlva jönnek a válaszok is.'),
      h('p', {}, 'Egyszer lehet válaszolni, módosítani nem. A jó válasz legfeljebb 1000 pont. Gyorsasági pontozásnál az idő végére ez 500-ra csökken.')));
    modal('Játékszabály', h('div', { cls: 'prose' },
      h('p', {}, 'Először csak a kérdés látszik, pár másodperc múlva jönnek a válaszok is. Minden csapat egyszer válaszolhat, módosítani nem lehet.'),
      h('p', {}, 'Ha a kérdést a csapat egyik tagja írta, az a csapat annál a kérdésnél pihen.'),
      h('p', {}, 'A jó válasz legfeljebb 1000 pont. Gyorsasági pontozásnál az idő végére ez 500-ra csökken.'),
      h('p', {}, 'Akiknél nincs telefon, hangosan mondják vagy leírják a tippjüket. A megoldásnál a játékvezető bejelöli, ha eltalálta: ez 750 pont, gyorsasági pontozás nélkül 1000.')));
  }

  function setsScreen() {
    const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
      const f = file.files[0]; file.value = '';
      if (!f) return;
      try {
        const { dropped, ...d } = Q.parseSetFile(await f.text());
        sets.unshift(d); await saveSets(); setsScreen();
        toast(`Betöltve: ${d.name}, ${d.items.length} kérdés` + (dropped ? `. ${dropped} hibás kimaradt.` : '.'));
      } catch (e) { toast(e.message); }
    } });
    const line = d => h('li', { cls: 'deck-line' },
      h('div', {}, h('strong', {}, d.name), h('span', { cls: 'muted' }, `${d.items.length} kérdés`)),
      h('div', { cls: 'row' }, btn('Szerkesztés', () => editor(d), 'small'), btn('Letöltés', () => download(d), 'ghost small'),
        btn('Törlés', () => modal('Törlöd a kérdéssort?', h('p', {}, `A(z) „${d.name}” kérdéssor és mind a ${d.items.length} kérdése végleg eltűnik.`),
          [['Mégsem', null, 'ghost'], ['Törlöm', async () => { sets = sets.filter(x => x !== d); if (d.id === BUILTIN) local.set(KEY + 'nobuiltin', true); await saveSets(); setsScreen(); }, 'red']]), 'ghost small')));
    show(h('main', { cls: 'page' }, pageHead(SETS, home),
      h('section', {},
        sets.length ? h('ul', { cls: 'plain' }, sets.map(line)) : muted('Még nincs kérdéssorod.'),
        h('div', { cls: 'row' }, btn('Új kérdéssor', () => editor({ id: S.uid(), name: '', items: [] }), 'red'), btn('Betöltés fájlból', () => file.click(), 'ghost'), file),
        muted('A kérdések és a képek csak ebben a böngészőben vannak meg. Ha másik gépen játszotok, vagy biztonsági mentés kell, használd a „Letöltés” gombot.'))));
  }
  function download(d) {
    const a = h('a', { href: URL.createObjectURL(new Blob([Q.setFile(d)], { type: 'application/json' })), download: (d.name || 'kerdessor').replace(/[\\/:*?"<>|]/g, '_') + '.json' });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  /* ---------- szerkesztő ---------- */
  const KINDS = { choice: 'Feleletválasztós', yesno: 'Igaz–hamis', text: 'Beírós', person: 'Ki van a képen?' };
  const isYesNo = q => q.type === 'choice' && q.options.length === 2 && q.options[0].text === 'Igaz' && q.options[1].text === 'Hamis';
  function answerText(q) {
    if (q.type === 'person') return q.name || 'Hiányzik a név, ezért még nem kerül a játékba';
    return q.type === 'text' ? q.accept.join(' / ') : q.options.filter(o => o.ok).map(o => o.text).join(', ');
  }

  function editor(set) {
    let editing = null, img = null, kind = PHOTO ? 'person' : 'choice', cat = 'csaladi', by = '';
    const formBox = h('div', {}), list = h('ul', { cls: 'plain' }), head = h('h2', {});
    async function commit() {
      if (!set.name) { set.name = 'Saját kérdéssor'; name.value = set.name; }
      if (!sets.includes(set)) sets.unshift(set);
      return saveSets();
    }
    const name = h('input', { id: 'sname', maxlength: '60', placeholder: 'pl. Karácsony 2026', value: set.name, oninput: () => { set.name = name.value.trim(); }, onchange: commit });
    const field = (id, label, el) => [h('label', { for: id }, label), el];

    function form(q, focus) {
      editing = q; img = q?.img || null;
      if (q) { kind = isYesNo(q) ? 'yesno' : q.type; if (q.type !== 'person') cat = q.cat; }
      let writer = q ? q.by || '' : by;
      const text = h('textarea', { id: 'qtext', rows: '2', maxlength: '240', placeholder: kind === 'person' ? Q.PERSON_TEXT : SOLO ? 'pl. Mit jelent az, hogy „lóvé”?' : 'pl. Melyik városban ismerkedett meg Nagyi és Papa?' }, q?.text || '');
      const note = h('input', { id: 'qnote', maxlength: '300', value: q?.note || '', placeholder: 'A megoldásnál jelenik meg' });
      const catSel = h('select', { id: 'qcat', onchange: e => { cat = e.target.value; } }, Object.entries(Q.CATS).map(([v, t]) => h('option', { value: v, selected: v === cat }, t)));
      const prev = h('div', { cls: 'img-prev' });
      const pick = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => {
        const f = pick.files[0]; pick.value = '';
        if (!f) return;
        try { img = await S.shrinkImage(f, IMG_SIZE); drawImg(); } catch { toast('Ezt a képet nem tudja megnyitni a böngésző. Próbálj JPG vagy PNG képet.'); }
      } });
      const drawImg = () => prev.replaceChildren(...(img
        ? [h('img', { src: img, alt: 'A kérdés képe' }), btn('Másik kép', () => pick.click(), 'ghost small'), btn('Kép törlése', () => { img = null; drawImg(); }, 'ghost small')]
        : [btn('Kép hozzáadása', () => pick.click(), 'ghost small')]));
      drawImg();

      let body, read;
      if (kind === 'choice') {
        const rows = [0, 1, 2, 3].map(i => {
          const o = q && !isYesNo(q) && q.type === 'choice' ? q.options[i] : null;
          const ok = h('input', { type: 'checkbox', checked: o ? o.ok : !q && i === 0, 'aria-label': `A ${i + 1}. válasz jó` });
          const t = h('input', { maxlength: '80', 'aria-label': `${i + 1}. válasz`, placeholder: i > 1 ? 'Üresen is maradhat' : `${i + 1}. válasz`, value: o?.text || '' });
          return { ok, t, el: h('div', { cls: 'opt-row' }, ok, t) };
        });
        body = [h('b', {}, 'Válaszok'), muted('Pipáld ki, amelyik jó. A sorrendet a játék megkeveri.'), rows.map(r => r.el)];
        read = () => {
          const options = rows.map(r => ({ text: r.t.value.trim(), ok: r.ok.checked })).filter(o => o.text);
          if (options.length < 2) return 'Legalább két válasz kell.';
          if (!options.some(o => o.ok)) return 'Pipáld ki, melyik válasz a jó.';
          return { type: 'choice', options };
        };
      } else if (kind === 'yesno') {
        const no = q && isYesNo(q) && q.options[1].ok;
        const sel = h('select', { id: 'qyn' }, h('option', { value: 'i', selected: !no }, 'Igaz'), h('option', { value: 'h', selected: !!no }, 'Hamis'));
        body = field('qyn', 'A helyes válasz', sel);
        read = () => ({ type: 'choice', options: [{ text: 'Igaz', ok: sel.value === 'i' }, { text: 'Hamis', ok: sel.value === 'h' }] });
      } else if (kind === 'text') {
        const ta = h('textarea', { id: 'qacc', rows: '3', placeholder: 'Balaton\nA Balaton' }, q?.accept?.join('\n') || '');
        body = [field('qacc', 'Elfogadott válaszok, soronként egy', ta), muted('Ékezet és nagybetű nem számít. A megoldásnál az első sor jelenik meg.')];
        read = () => { const accept = ta.value.split('\n').map(x => x.trim()).filter(Boolean); return accept.length ? { type: 'text', accept } : 'Írj be legalább egy elfogadott választ.'; };
      } else {
        const who = h('input', { id: 'qwho', maxlength: '80', value: q?.name || '', placeholder: 'pl. Nagyi' });
        const wrong = h('input', { id: 'qwrong', value: q?.wrong?.join(', ') || '', placeholder: 'pl. Kati néni, Zsuzsi' });
        body = [field('qwho', 'Ki van a képen?', who), field('qwrong', 'Rossz válaszok, vesszővel (nem kötelező)', wrong), muted('Ha üresen hagyod, a család neveiből választ a játék.')];
        read = () => !img ? 'Adj hozzá egy képet.' : !who.value.trim() ? 'Írd be, ki van a képen.'
          : { type: 'person', name: who.value, wrong: wrong.value.split(',').map(x => x.trim()).filter(Boolean) };
      }

      const tabs = h('div', { cls: 'kinds', role: 'group', 'aria-label': 'A kérdés fajtája' }, Object.entries(KINDS).filter(([k]) => !SOLO || k !== 'person').map(([k, t]) =>
        btn(t, () => { kind = k; form(null); }, 'small ' + (k === kind ? '' : 'ghost'), { 'aria-pressed': String(k === kind) })));
      const f = h('form', { cls: 'sheet', onsubmit: async e => {
        e.preventDefault();
        if (kind !== 'person' && !text.value.trim()) { toast('Írd be a kérdést.'); return text.focus(); }
        const r = read();
        if (typeof r === 'string') return toast(r);
        const item = Q.cleanItem({ ...r, cat, by: writer, text: text.value, note: note.value, img, last: q?.last });
        if (editing) set.items[set.items.indexOf(editing)] = item; else set.items.push(item);
        await commit(); draw(); form(null, true);
      } },
        !q && tabs,
        kind === 'person' && [prev, body],
        field('qtext', kind === 'person' ? 'A kérdés szövege (nem kötelező)' : 'Kérdés', text),
        kind !== 'person' && [body, prev],
        !SOLO && h('div', { cls: 'field' }, field('qby', 'Ki írta?', F.author(h, 'qby', writer, v => { writer = v; if (!q) { by = v; byAll.value = v; } }))),
        h('div', { cls: SOLO || kind === 'person' ? '' : 'two' },
          !SOLO && kind !== 'person' && h('div', { cls: 'field' }, field('qcat', 'Témakör', catSel)),
          h('div', { cls: 'field' }, field('qnote', 'Megjegyzés (nem kötelező)', note))),
        pick, h('div', { cls: 'row' }, h('button', { type: 'submit', cls: 'btn red' }, q ? 'Módosítás mentése' : 'Kérdés hozzáadása'), q && btn('Mégsem', () => form(null), 'ghost')));
      formBox.replaceChildren(f);
      if (q) f.scrollIntoView({ block: 'start' });
      if ((q || focus) && kind !== 'person') text.focus();
    }

    const byAll = F.author(h, 'byall', by, v => { by = v; const f = document.getElementById('qby'); if (f && !editing) { f.value = v; f.dispatchEvent(new Event('change')); } });
    /* Sok fénykép egyszerre: a fájlnévből lesz a név (Nagyi.jpg → Nagyi), ha nem gépi sorszám. */
    const many = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: async () => {
      const files = [...many.files]; many.value = '';
      let bad = 0;
      for (const [i, f] of files.entries()) {
        toast(`Képek feldolgozása: ${i + 1}/${files.length}`);
        const base = f.name.replace(/\.[^.]*$/, '').replace(/_/g, ' ').trim();
        const guess = /\d{3,}|^(img|image|dsc|screenshot|whatsapp|kép)\b/i.test(base) ? '' : base.replace(/\s*\(?\d{1,2}\)?$/, '');
        try { set.items.push(Q.cleanItem({ type: 'person', by, name: guess, img: await S.shrinkImage(f, IMG_SIZE) })); } catch (e) { console.warn(e); bad++; }
      }
      if (!files.length) return;
      if (await commit()) toast(`${files.length - bad} kép bekerült.` + (bad ? ` ${bad} képet nem tudott megnyitni a böngésző.` : ''));
      draw();
    } });
    function bulk() {
      const ta = h('textarea', { rows: '9', 'aria-label': 'Kérdések soronként', placeholder: SOLO ? 'Mit jelent: „lóvé”?; Pénz; Ló; Étel; Szerelem\nMit jelent: „bringa”?; Bicikli' : 'Hol nyaraltunk 2010-ben?; Siófok; Eger; Zamárdi; Pécs\nMi volt az első kutyánk neve?; Bodri' });
      const c = h('select', { id: 'bcat' }, Object.entries(Q.CATS).filter(([v]) => v !== 'kep').map(([v, t]) => h('option', { value: v }, t)));
      modal('Több kérdés egyszerre', h('div', { cls: 'prose' },
        h('p', {}, 'Soronként egy kérdés, pontosvesszővel: kérdés; jó válasz; rossz; rossz; rossz. Ha csak a jó válasz van ott, beírós kérdés lesz. Excelből is bemásolhatod.'),
        ta, !SOLO && field('bcat', 'Témakör', c)),
      [['Mégsem', null, 'ghost'], ['Hozzáadom', async () => {
        const { items, bad } = Q.parseLines(ta.value, c.value, by);
        set.items.push(...items); if (items.length) await commit(); draw();
        if (bad.length) modal('Kimaradt sorok', h('div', {}, h('p', {}, `${items.length} kérdés bekerült. Ezeket a sorokat nem tudtam értelmezni:`), h('pre', {}, bad.join('\n'))));
        else toast(`${items.length} kérdés bekerült.`);
      }, 'red']]);
    }
    function draw() {
      head.textContent = `Kérdések: ${set.items.length}`;
      list.replaceChildren(...(set.items.length ? set.items.map(q => h('li', { cls: 'card-line q-line' + (Q.playable(q) ? '' : ' todo') },
        q.img && h('img', { src: q.img, alt: '' }),
        h('div', { cls: 'grow' }, h('strong', {}, q.text), h('span', { cls: 'muted' }, `${SOLO ? '' : Q.CATS[q.cat] + ' · '}${answerText(q)}${q.by ? ` · írta: ${q.by}` : ''}`),
          q.type === 'person' && !q.name && h('input', { 'aria-label': 'Ki van a képen?', placeholder: 'Írd be a nevet', maxlength: '80', onchange: async e => { q.name = e.target.value.trim(); await commit(); draw(); } })),
        h('div', { cls: 'row' }, btn('Szerkesztés', () => form(q), 'ghost small'),
          btn('Törlés', async () => { set.items.splice(set.items.indexOf(q), 1); if (editing === q) form(null); await commit(); draw(); }, 'ghost small', { 'aria-label': 'Törlés: ' + q.text }))))
        : [h('li', { cls: 'muted' }, 'Még üres.')]));
    }
    show(h('main', { cls: 'page' }, pageHead('Kérdéssor szerkesztése', setsScreen),
      h('section', {}, field('sname', 'A kérdéssor neve', name)),
      h('section', {}, h('h2', {}, 'Egyszerre többet'), !SOLO && h('div', { cls: 'field' }, field('byall', 'Ki írta, amit most hozzáadsz?', byAll)), h('div', { cls: 'row' }, !SOLO && btn('Sok fénykép feltöltése', () => many.click(), ''), btn('Kérdések beillesztése', bulk, 'ghost'), many),
        !SOLO && muted('Ha a fénykép fájlneve a név (például Nagyi.jpg), azt már be sem kell írnod.')),
      h('section', {}, h('h2', {}, 'Egyesével'), formBox),
      h('section', {}, head, list)));
    form(null); draw();
  }

  /* ---------- munkamenet ----------
     G.role: 'host' vezeti a játékot (ez a nagy képernyő), 'client' egy játékos telefonja. */
  let G = null;
  const imgs = new Map();
  /* Frissítés után a szoba ugyanazzal a kóddal és ugyanazokkal a játékosokkal nyílik újra. */
  const hostTab = N.tab(KEY + (PHOTO ? 'kep.' : '') + 'host', () => G?.role === 'host' && { code: G.code, opt: G.opt, players: G.players, playing: !!G.state });
  hostTab.onLeave(() => G?.net?.stop());
  async function restore() {
    const d = hostTab.load();
    if (!d) return false;
    if (d.playing) {
      const save = await S.get(KEY + 'save').catch(() => null);
      if (save && save.code === d.code) { await resume(save); return true; }
    }
    G = { role: 'host', code: d.code, ready: false, state: null, sent: new Map(), players: d.players, opt: d.opt };
    if (G.code) startHosting();
    stayAwake(); lobby();
    return true;
  }
  function closeSession() {
    hostTab.clear();
    if (!G) return;
    clearInterval(G.timer); G.net?.stop(); G = null;
    lock?.release?.().catch(() => {}); lock = null;
  }
  const now = () => Date.now();
  const online = p => !p.key || !!G.net?.online(p.key);

  function newPlayer(name, key = null, members = []) {
    const free = COLORS.find(c => !G.players.some(p => p.color === c));
    return { id: S.uid(), name, key, members, color: free || COLORS[G.players.length % COLORS.length] };
  }
  function openLobby(withPhones) {
    closeSession();
    const pr = local.get(KEY + 'prefs') || {};
    const off = (pr.off || []).filter(id => sets.some(s => s.id === id));
    G = { role: 'host', code: withPhones ? N.newCode() : null, ready: false, state: null, sent: new Map(), players: [],
      opt: { off, cats: PHOTO ? ['kep'] : !SOLO && pr.cats || Object.keys(Q.CATS), count: pr.count ?? 0, fair: pr.fair ?? true, seconds: pr.seconds ?? 20, speed: pr.speed ?? true, mix: pr.mix ?? true } };
    const teams = SOLO ? [] : F.load();
    for (const t of (teams.length ? teams : withPhones ? [] : [{ name: '' }, { name: '' }])) G.players.push(newPlayer(t.name, null, t.members));
    if (withPhones) startHosting();
    stayAwake(); lobby();
  }

  function startHosting() {
    const g = G;
    const find = key => g.players.find(p => p.key === key);
    g.net = N.host(g.code, {
      ready: () => { g.ready = true; g.netError = null; if (G === g) refresh(); },
      error: t => { if (G === g) { g.netError = t; toast(t); refresh(); } },
      presence: (key, on) => {
        if (G !== g || !find(key)) return;
        toast(on ? `${find(key).name} visszatért.` : `${find(key).name} kapcsolata megszakadt.`);
        refresh();
      },
      message: (key, m) => {
        if (G !== g) return;
        let p = find(key);
        if (m.t === 'hello') {
          g.sent.delete(key);
          const name = String(m.name || '').trim().slice(0, 16) || 'Névtelen';
          if (!p && (p = F.sameName(g.players, name, x => !x.key || !g.net.online(x.key)))) { p.key = key; persist(); toast(`${p.name} csatlakozott.`); }
          if (!p) {
            if (g.players.length >= MAX_PLAYERS) { g.net.send(key, { t: 'full' }); return g.net.drop(key); }
            p = newPlayer(name, key);
            if (g.state) p.score = 0;
            g.players.push(p); persist();
            toast(`${p.name} csatlakozott.`);
          }
          broadcast(); refresh();
        } else if (m.t === 'answer' && p && g.state) {
          if (E.act(g.state, { type: 'answer', pid: p.id, v: m.v }, now())) { sendTo(p); if (!closeIfDone()) refresh(); }
        } else if (m.t === 'take' && p && !g.state) {
          /* A telefon egy itt már felírt csapatot vesz át. */
          const t = g.players.find(x => x.id === m.id && !x.key);
          if (!t) return;
          t.key = key;
          if (p.members.length) p.key = null; else g.players.splice(g.players.indexOf(p), 1);
          broadcast(); refresh();
        } else if (m.t === 'leave' && p) {
          if (g.state || p.members.length) p.key = null; else g.players.splice(g.players.indexOf(p), 1);
          toast(`${p.name} kilépett.`);
          g.net.drop(key); persist(); broadcast(); refresh();
        }
      },
    });
  }
  /* Ha minden elérhető telefon válaszolt, és telefon nélküli csapat legfeljebb pihen, nem várunk tovább. */
  function closeIfDone() {
    const s = G.state;
    if (s?.phase !== 'ask' || !G.players.length || !G.players.every(p => E.resting(s).includes(p.id) || p.key && (s.answers[p.id] || !online(p))) || !Object.keys(s.answers).length) return false;
    step({ type: 'next' }); return true;
  }
  function step(a) {
    if (!E.act(G.state, a, now())) return;
    persist(); broadcast(); renderHost();
  }
  function sendTo(p) {
    if (!p.key || !G.net) return;
    if (!G.state) return G.net.send(p.key, { t: 'lobby', name: p.name, members: p.members, free: SOLO ? [] : G.players.filter(x => !x.key && x.name).map(x => ({ id: x.id, name: x.name, members: x.members })) });
    const v = E.view(G.state, now(), p.id);
    G.net.send(p.key, { t: 'state', v });
    if (v.q.hasImg && G.sent.get(p.key) !== v.q.id && online(p)) {
      G.sent.set(p.key, v.q.id);
      G.net.send(p.key, { t: 'img', id: v.q.id, data: E.question(G.state).img });
    }
  }
  const broadcast = () => { if (G.net) G.players.forEach(sendTo); };
  const refresh = () => { if (!G) return; G.state ? renderHost() : lobby(); };

  let saving = Promise.resolve();
  function persist() {
    if (!G.state) return;
    const { questions, ...rest } = G.state;
    const data = structuredClone({ code: G.code, opt: G.opt, state: rest });
    hostTab.save();
    saving = saving.then(() => S.set(KEY + 'save', data)).catch(e => console.warn(e));
  }
  async function resume(save) {
    const questions = await S.get(KEY + 'saveq').catch(() => null);
    if (!questions) { await S.del(KEY + 'save'); toast('Ezt a játékot nem lehet folytatni.'); return home(); }
    closeSession();
    G = { role: 'host', code: save.code, ready: false, opt: save.opt, sent: new Map(), players: save.state.players, state: { ...save.state, questions } };
    G.players.forEach(p => { p.members = p.members || []; });
    E.resume(G.state, now());
    if (G.code) startHosting();
    startClock(); stayAwake(); renderHost();
  }
  function startClock() {
    clearInterval(G.timer);
    G.timer = setInterval(() => {
      if (!G) return;
      if (G.role === 'host' && G.state) {
        const { endsAt, phase } = G.state;
        if (endsAt !== null && now() >= endsAt + (phase === 'ask' && G.net ? E.GRACE_MS : 0)) return step({ type: 'next' });
      }
      tick();
    }, 100);
  }
  function tick() {
    const el = document.querySelector('.clock');
    if (!el || G.endsAt === null || G.endsAt === undefined) return;
    const left = Math.max(0, G.endsAt - now());
    el.style.setProperty('--left', left / G.total);
    el.classList.toggle('hurry', G.phase === 'ask' && left < 5000);
    el.querySelector('b').textContent = Math.ceil(left / 1000);
  }

  /* ---------- előkészület ---------- */
  function lobby() {
    hostTab.save();
    const L = G.opt;
    /* Névírás közben egy csatlakozó telefon ne vegye el a beviteli mezőt. */
    const typing = document.activeElement?.dataset?.pname;
    const pool = () => sets.filter(s => !L.off.includes(s.id)).flatMap(s => s.items).filter(q => Q.playable(q) && L.cats.includes(q.cat));
    const info = h('p', { cls: 'muted info' });
    const options = () => ({ count: L.count, mix: L.mix, fair: L.fair, teams: G.players.map(p => p.members) });
    const drawInfo = () => {
      const all = pool(), n = all.length, game = Q.pick(all, options()), teams = G.players;
      const rest = teams.map(t => game.filter(q => F.wrote(t, q.by)).length), lost = [...new Set(all.map(q => q.by).filter(b => b && !teams.some(t => F.wrote(t, b))))];
      const lines = [n ? `${n} kérdésből ${game.length} kerül a játékba.` : 'Ezzel a beállítással nincs egyetlen kérdés sem.'];
      if (n && rest.some(Boolean)) lines.push(rest.every(x => x === rest[0]) ? `Minden csapat ${rest[0]} saját kérdésnél pihen.` : `Nem egyforma a pihenés: ${teams.map((t, i) => `${t.name || `${i + 1}. csapat`} ${rest[i]}`).join(', ')}. Akkor egyforma, ha minden csapatban van kérdésíró.`);
      if (n && lost.length) lines.push(`Egyik csapatban sincs benne: ${lost.join(', ')}. Az ő kérdéseiket mindenki megkapja.`);
      info.replaceChildren(...lines.map(t => h('span', {}, t)));
    };
    const check = (label, right, on, change) => h('label', { cls: 'pick' }, h('input', { type: 'checkbox', checked: on, onchange: e => { change(e.target.checked); drawInfo(); } }), h('span', { cls: 'grow' }, label), h('span', { cls: 'muted' }, right));
    const toggle = (arr, v, on) => on ? [...arr.filter(x => x !== v), v] : arr.filter(x => x !== v);
    const choice = (label, key, opts) => h('div', { cls: 'field' }, h('label', { for: 'o-' + key }, label),
      h('select', { id: 'o-' + key, onchange: e => { L[key] = opts[e.target.selectedIndex][0]; drawInfo(); } }, opts.map(([v, t]) => h('option', { selected: L[key] === v }, t))));

    function start() {
      const items = pool();
      if (!G.players.length) return toast(G.code ? 'Még senki sem csatlakozott.' : 'Adj hozzá legalább egy csapatot.');
      if (!items.length) return toast('Nincs kérdés. Válassz témakört vagy kérdéssort, vagy írj újakat.');
      G.players.forEach((p, i) => { if (!p.name) p.name = `${i + 1}. csapat`; });
      if (!SOLO) F.save(G.players);
      local.set(KEY + 'prefs', { ...(local.get(KEY + 'prefs') || {}), ...L, ...(PHOTO ? { cats: local.get(KEY + 'prefs')?.cats } : {}) });
      const questions = Q.prepare(items, options());
      if (!questions.length) return toast('Ennek az egy csapatnak minden kérdés saját. Adj hozzá még egy csapatot.');
      G.state = E.create({ players: G.players, questions, seconds: L.seconds, speed: L.speed }, now());
      G.players = G.state.players;
      G.sent.clear();
      saving = saving.then(() => S.set(KEY + 'saveq', questions)).catch(e => console.warn(e));
      persist(); broadcast(); startClock(); renderHost();
    }

    const plist = h('ul', { cls: 'plain players teams' }, G.players.map((p, i) => h('li', { style: { '--pc': p.color } }, h('span', { cls: 'dot' }),
      p.key ? h('span', { cls: 'grow' }, p.name, h('span', { cls: 'muted' }, online(p) ? ' (telefonnal)' : ' (nincs kapcsolat)'))
        : h('input', { 'data-pname': p.id, 'aria-label': `${i + 1}. csapat neve`, maxlength: '16', placeholder: `${i + 1}. csapat neve`, value: p.name, oninput: e => { p.name = e.target.value.trim(); }, onchange: broadcast }),
      btn('Törlés', () => { G.players.splice(i, 1); if (p.key) { G.net.send(p.key, { t: 'gone' }); G.net.drop(p.key); } broadcast(); lobby(); }, 'ghost small', { 'aria-label': SOLO ? `${p.name} törlése` : 'Csapat törlése' }),
      !SOLO && F.picker(h, G.players, p, () => { broadcast(); lobby(); }))));
    const add = btn('Csapat hozzáadása', () => { G.players.push(newPlayer('')); lobby(); document.querySelector('.players li:last-child input')?.focus(); }, 'ghost', { disabled: G.players.length >= MAX_PLAYERS });

    let room = null;
    if (G.code) {
      const link = /^https?:$/.test(location.protocol) ? location.href.split(/[?#]/)[0] + '?szoba=' + G.code : null;
      const qr = h('div', { cls: 'qr' });
      if (link) { const q = window.qrcode(0, 'M'); q.addData(link); q.make(); qr.innerHTML = q.createSvgTag({ cellSize: 4, margin: 8, scalable: true }); }
      room = h('section', { cls: 'room cloth' }, h('div', { cls: 'grow' }, h('p', {}, 'Szobakód'), h('div', { cls: 'code' }, G.code),
        h('p', {}, G.netError || (G.ready ? (link ? 'Olvassátok be a képet a telefonnal, vagy lépjetek be a „Csatlakozás kóddal” gombbal.' : 'A „Csatlakozás kóddal” gombbal lehet belépni.') : 'Szoba megnyitása…')),
        link && btn('Link másolása', () => navigator.clipboard.writeText(link).then(() => toast('A link a vágólapon van.'), () => modal('A szoba linkje', h('p', {}, link))), 'white small')), link && qr);
    }
    const all = sets.filter(s => !L.off.includes(s.id)).flatMap(s => s.items).filter(Q.playable);
    const y = window.scrollY, was = !!document.querySelector('.start');
    show(h('main', { cls: 'page' }, pageHead(TITLE, home), room,
      h('section', {}, h('h2', {}, `${SOLO ? 'Játékosok' : 'Csapatok'}: ${G.players.length}`),
        muted(SOLO ? G.players.length ? 'Ha mindenki itt van, indulhat.' : 'Olvassátok be a QR-kódot, és írjátok be a neveteket. Aki belépett, itt jelenik meg.' : G.code ? 'Írd fel a csapatokat, és koppints a tagok nevére. Csapatonként egy telefon elég: belépés után kiválasztja, melyik csapaté.' : 'Koppints a tagok nevére. Mindenki hangosan vagy papíron tippel, a megoldásnál ti jelölitek be, ki találta el.'), plist, !SOLO && h('div', { cls: 'row' }, add)),
      h('section', {}, h('h2', {}, 'Kérdéssorok'),
        sets.length ? sets.map(s => check(s.name, String(count(s)), !L.off.includes(s.id), on => { L.off = toggle(L.off, s.id, !on); lobby(); })) : muted('Még nincs kérdéssorod.'),
        h('div', { cls: 'row' }, btn(SETS + ' szerkesztése', () => G.players.some(p => p.key)
          ? modal('Bezárod a szobát?', h('p', {}, 'A csatlakozott játékosoknak utána újra be kell lépniük.'), [['Maradok', null, 'ghost'], ['Bezárom', () => { closeSession(); setsScreen(); }, 'red']])
          : (closeSession(), setsScreen()), 'ghost small'))),
      !PHOTO && !SOLO && h('section', {}, h('h2', {}, 'Témakörök'), Object.entries(Q.CATS).map(([c, t]) => check(t, String(all.filter(q => q.cat === c).length), L.cats.includes(c), on => { L.cats = toggle(L.cats, c, on); }))),
      h('section', {}, info, h('div', { cls: 'two' },
        choice('Kérdések száma', 'count', [[0, 'Mind'], [5, '5'], [10, '10'], [15, '15'], [20, '20'], [30, '30']]),
        choice('Idő egy kérdésre', 'seconds', [[10, '10 másodperc'], [20, '20 másodperc'], [30, '30 másodperc'], [60, '1 perc'], [0, 'Nincs időkorlát']]),
        choice('Pontozás', 'speed', [[true, 'A gyorsabb többet kap'], [false, 'Minden jó válasz 1000']]),
        !SOLO && choice('Saját kérdések', 'fair', [[true, 'Minden csapat ugyanannyit pihen'], [false, 'Minden kérdés jöjjön']]),
        choice('Sorrend', 'mix', [[true, 'Keverve'], [false, 'Ahogy beírtam']]))),
      h('div', { cls: 'start' }, btn('Kezdjük!', start, 'red big'))));
    drawInfo();
    if (was) window.scrollTo(0, y);
    if (typing) document.querySelector(`[data-pname="${typing}"]`)?.focus({ preventScroll: true });
  }

  /* ---------- játék: közös elemek ---------- */
  const optionEls = (v, make) => h('div', { cls: 'opts' }, v.q.options.map((t, i) => {
    const s = v.solution, cls = 'opt o' + i + (s ? (s.ok[i] ? ' ok' : ' no') : '') + (v.mine?.v === i ? ' mine' : '');
    return make(cls, [h('b', {}, LETTERS[i]), h('span', {}, t), s && s.counts[i] > 0 && h('i', { 'aria-label': `${s.counts[i]} válasz` }, String(s.counts[i]))], i);
  }));
  function clock(v) {
    G.endsAt = v.left === null ? null : now() + v.left; G.total = v.total; G.phase = v.phase;
    return v.left === null ? null : h('div', { cls: 'clock' + (v.phase === 'ready' ? ' soft' : ''), role: 'timer', style: { '--left': v.left / v.total } }, h('i', {}), h('b', {}, String(Math.ceil(v.left / 1000))));
  }
  const board = (v, max = 99) => h('ol', { cls: 'board' }, v.players.slice(0, max).map(p => h('li', { cls: p.id === v.me ? 'me' : '', style: { '--pc': p.color } },
    h('b', {}, `${p.rank}.`), h('span', { cls: 'grow' }, p.name), p.gained > 0 && v.phase !== 'over' && h('em', {}, `+${p.gained}`), h('strong', {}, String(p.score)))));

  /* ---------- a nagy képernyő ---------- */
  function renderHost() {
    const s = G.state, v = E.view(s, now()), q = E.question(s), next = () => step({ type: 'next' });
    const key = v.i + v.phase, fresh = G.shown !== key; G.shown = key;
    const main = [];
    let action = null;
    if (v.phase === 'scores') {
      main.push(h('h2', { cls: 'big-title' }, 'Állás'), board(v));
      action = btn('Következő kérdés', next, 'red big');
    } else if (v.phase === 'over') {
      const win = v.players.filter(p => p.rank === 1).map(p => p.name);
      main.push(h('h2', { cls: 'big-title' }, win.length > 1 ? `Holtverseny: ${win.join(' és ')}` : `${win[0] || 'Senki sem'} nyert!`), board(v));
      action = btn('Új játék', () => { clearInterval(G.timer); G.state = null; saving = saving.then(() => S.del(KEY + 'save')).catch(e => console.warn(e)); broadcast(); lobby(); }, 'red big');
    } else {
      main.push(h('div', { cls: 'q-card' + (fresh && v.phase === 'ready' ? ' deal' : '') }, h('h2', {}, q.text)));
      if (q.img) main.push(h('div', { cls: 'q-img' }, h('img', { src: q.img, alt: 'A kérdéshez tartozó kép' })));
      if (v.q.options) main.push(optionEls(v, (cls, kids) => h('div', { cls }, kids)));
      else if (v.phase === 'ask') main.push(h('p', { cls: 'say' }, 'Írjátok be a választ!'));
      const rest = s.players.filter(p => v.resting.includes(p.id));
      if (rest.length && !v.solution) main.push(h('p', { cls: 'say rest' }, `Pihen: ${rest.map(p => p.name).join(', ')}. Ezt a kérdést közülük írta valaki.`));
      if (v.solution) {
        if (q.type === 'text') main.push(h('p', { cls: 'answer' }, v.solution.text));
        if (v.solution.note) main.push(h('p', { cls: 'say' }, v.solution.note));
        if (v.solution.by) main.push(h('p', { cls: 'say' }, `Írta: ${v.solution.by}`));
        const mark = (p, label) => { const ok = !!s.answers[p.id]?.ok; return btn(label, () => step({ type: 'mark', pid: p.id, ok: !ok }), 'mark' + (ok ? ' on' : ''), { 'aria-pressed': String(ok) }); };
        const typed = q.type === 'text' ? s.players.filter(p => p.key && s.answers[p.id]) : [];
        const locals = s.players.filter(p => !p.key && !v.resting.includes(p.id));
        if (typed.length) main.push(h('div', { cls: 'marks' }, h('p', {}, 'Beírt válaszok. Koppints rá, ha mégis elfogadod:'), typed.map(p => mark(p, `${p.name}: ${s.answers[p.id].v}`))));
        if (locals.length) main.push(h('div', { cls: 'marks' }, h('p', {}, G.code ? 'Telefon nélkül ki találta el?' : 'Ki találta el?'), locals.map(p => mark(p, p.name))));
        const good = s.players.filter(p => p.key && s.answers[p.id]?.ok).map(p => p.name);
        if (good.length && q.type === 'choice') main.push(h('p', { cls: 'say' }, `Eltalálta: ${good.join(', ')}`));
      }
      action = v.phase === 'ready' ? null : v.phase === 'ask' ? btn('Mutasd a megoldást', next, 'outl') : btn(v.i === v.n - 1 ? 'Végeredmény' : 'Állás', next, 'red big');
    }
    const phones = s.players.filter(p => p.key && !v.resting.includes(p.id)).length;
    const el = h('main', { cls: 'quiz cloth p-' + v.phase },
      h('header', { cls: 'bar' }, btn('Kilépés', quit, 'outl small'), h('span', {}, `${v.i + 1}/${v.n} · ${SOLO ? TITLE : Q.CATS[q.cat]}`), h('span', {}, G.code ? (G.ready ? G.code : G.netError ? 'Nincs kapcsolat' : 'Szoba nyitása…') : '')),
      clock(v), h('div', { cls: 'q-main' }, main),
      h('footer', { cls: 'q-foot' }, v.phase === 'ask' && phones > 0 && h('span', { cls: 'say' }, `${v.answered}/${phones} válasz`), action));
    const y = window.scrollY;
    show(el);
    if (!fresh) window.scrollTo(0, y);
    if (v.phase !== 'ask') el.querySelector('.q-foot .btn')?.focus({ preventScroll: true });
  }
  function quit() {
    if (G.role === 'client') return modal('Kilépsz a szobából?', h('p', {}, SOLO ? 'Ugyanezzel a névvel később visszaléphetsz.' : 'A csapatotokat a nagy képernyőnél viszik tovább.'), [['Maradok', null, 'ghost'], ['Kilépek', G.leave, 'red']]);
    modal('Kilépsz?', h('p', {}, G.state.phase === 'over' ? 'A játék véget ért.' : 'Az állást elmentettem, innen a kezdőlapról folytathatod.'), [['Maradok', null, 'ghost'], ['Kilépek', home, 'red']]);
  }

  /* ---------- a játékos telefonja ---------- */
  function joinScreen(code = '') {
    const ci = h('input', { id: 'jc', cls: 'codein', maxlength: '5', autocomplete: 'off', autocapitalize: 'characters', value: code, oninput: () => { ci.value = N.cleanCode(ci.value); } });
    const ni = h('input', { id: 'jn', maxlength: '16', value: local.get(KEY + 'name') || '', autocomplete: 'nickname' });
    show(h('main', { cls: 'page narrow' }, pageHead('Csatlakozás', home), h('form', { cls: 'sheet', onsubmit: e => {
      e.preventDefault();
      if (ci.value.length !== 5) { toast('A szobakód öt betű.'); return ci.focus(); }
      if (!ni.value.trim()) { toast(SOLO ? 'Írd be a neved.' : 'Írd be a csapat nevét.'); return ni.focus(); }
      joinRoom(ci.value, ni.value.trim());
    } }, h('label', { for: 'jc' }, 'Szobakód'), ci, h('label', { for: 'jn' }, SOLO ? 'A neved' : 'Csapatnév (vagy a neved)'), ni, h('button', { type: 'submit', cls: 'btn red big' }, 'Belépek'))));
    (code ? ni : ci).focus();
  }
  function joinRoom(code, name) {
    closeSession();
    const last = local.get(KEY + 'join');
    const key = last?.code === code && last.key ? last.key : S.uid() + S.uid();
    setUrl(code);
    local.set(KEY + 'join', { code, name, key }); local.set(KEY + 'name', name);
    imgs.clear();
    const g = G = { role: 'client', code, name, status: 'connecting', view: null, inLobby: false, typed: '' };
    const end = text => { local.set(KEY + 'join', null); home(); toast(text); };
    g.leave = () => { local.set(KEY + 'join', null); g.net.send({ t: 'leave' }); const n = g.net; g.net = null; setTimeout(() => n.stop(), 300); home(); };
    g.net = N.join(code, key, name, {
      status: st => { if (G === g && g.status !== st) { g.status = st; renderClient(); } },
      message: m => {
        if (G !== g) return;
        if (m.t === 'img') { if (S.isImg(m.data)) { imgs.clear(); imgs.set(m.id, m.data); renderClient(); } }
        else if (m.t === 'lobby') { g.view = null; g.inLobby = true; g.name = String(m.name || g.name); g.team = m; local.set(KEY + 'join', { code, name: g.name, key }); local.set(KEY + 'name', g.name); renderClient(); }
        else if (m.t === 'state') { g.view = m.v; g.at = now() + (m.v.left || 0); renderClient(); }
        else if (m.t === 'full') end(`Ebben a szobában már ${MAX_PLAYERS} ${SOLO ? 'játékos' : 'csapat'} van.`);
        else if (m.t === 'gone') end('A játékvezető kivett a játékból.');
      },
    });
    startClock(); stayAwake(); renderClient();
  }
  function renderClient() {
    const g = G, v = g.view;
    if (!v) {
      const text = N.TROUBLE[g.status] ? N.TROUBLE[g.status]
        : g.status !== 'open' || !g.inLobby ? 'Csatlakozás…' : 'Bent vagy! A játék a nagy képernyőről indul.';
      return show(h('main', { cls: 'home cloth' }, h('div', { cls: 'home-in' }, h('h1', { cls: 'hub-title' }, g.name), h('p', { cls: 'lead', role: 'status' }, text), g.status === 'open' && g.team?.members?.length > 0 && h('p', {}, `Tagok: ${g.team.members.join(', ')}`),
        g.status === 'open' && g.team?.free?.length > 0 && !g.team.members?.length && h('div', { cls: 'home-btns' }, h('p', {}, 'Melyik csapat telefonja ez?'), g.team.free.map(t => btn([h('strong', {}, t.name), t.members.length ? h('small', {}, t.members.join(', ')) : null].filter(Boolean), () => g.net.send({ t: 'take', id: t.id }), 'white team-btn'))),
        h('p', {}, `Szoba: ${g.code}`), btn('Kilépek', g.leave, 'outl'))));
    }
    const key = v.i + v.phase, fresh = g.shown !== key; g.shown = key;
    if (v.phase === 'ready') g.typed = '';
    const typing = document.activeElement?.id === 'typed', main = [], me = v.players.find(p => p.id === v.me), rest = v.resting.includes(v.me);
    const answer = x => { v.mine = { v: x }; g.net.send({ t: 'answer', v: x }); renderClient(); };
    if (v.phase === 'scores' || v.phase === 'over') {
      main.push(h('h2', { cls: 'big-title' }, v.phase === 'over' ? (me?.rank === 1 ? 'Te nyertél!' : `Vége! ${me?.rank}. lettél`) : `${me?.rank}. helyen állsz`), board(v));
    } else {
      if (rest) main.push(h('p', { cls: 'result rest' }, 'Most pihentek. Ezt a kérdést közületek írta valaki, ne súgjatok!'));
      else if (v.solution) main.push(h('p', { cls: 'result ' + (v.mine?.ok ? 'good' : 'bad') }, v.mine?.ok ? `Jó válasz! +${v.mine.points}` : v.mine ? 'Sajnos nem.' : 'Nem jött válasz.'));
      main.push(h('div', { cls: 'q-card' }, h('h2', {}, v.q.text)));
      if (v.q.hasImg && imgs.has(v.q.id)) main.push(h('div', { cls: 'q-img' }, h('img', { src: imgs.get(v.q.id), alt: 'A kérdéshez tartozó kép' })));
      if (v.phase === 'ready') main.push(h('p', { cls: 'say' }, rest ? 'A többiek mindjárt válaszolnak.' : 'Készülj, mindjárt jönnek a válaszok!'));
      else if (v.q.options) main.push(optionEls(v, (cls, kids, i) => h('button', { type: 'button', cls, disabled: rest || !!v.mine || v.phase !== 'ask', onclick: () => answer(i) }, kids)));
      else if (v.phase === 'ask' && !v.mine && !rest) {
        const inp = h('input', { id: 'typed', maxlength: '80', autocomplete: 'off', 'aria-label': 'A válaszod', placeholder: 'A válaszod', value: g.typed, oninput: e => { g.typed = e.target.value; } });
        main.push(h('form', { cls: 'type', onsubmit: e => { e.preventDefault(); if (g.typed.trim()) answer(g.typed.trim()); } }, inp, h('button', { type: 'submit', cls: 'btn sun big' }, 'Küldés')));
      } else if (v.mine) main.push(h('p', { cls: 'say' }, `A te válaszod: ${v.mine.v}`));
      if (v.phase === 'ask' && v.mine) main.push(h('p', { cls: 'say' }, 'Elküldve, várjuk a többieket.'));
      if (v.solution) main.push(v.q.type === 'text' && h('p', { cls: 'answer' }, v.solution.text), v.solution.note && h('p', { cls: 'say' }, v.solution.note), v.solution.by && h('p', { cls: 'say' }, `Írta: ${v.solution.by}`));
    }
    v.left = v.left === null ? null : Math.max(0, g.at - now());
    const y = window.scrollY;
    show(h('main', { cls: 'quiz cloth phone p-' + v.phase },
      h('header', { cls: 'bar' }, btn('Kilépés', quit, 'outl small'), h('span', {}, `${v.i + 1}/${v.n}`), h('strong', {}, `${me?.score ?? 0} pont`)),
      g.status !== 'open' && h('div', { cls: 'netbar', role: 'status' }, N.TROUBLE[g.status] || 'Megszakadt a kapcsolat, újra próbálom…'),
      clock(v), h('div', { cls: 'q-main' }, main.filter(Boolean))));
    if (!fresh) window.scrollTo(0, y);
    if (typing || (fresh && v.phase === 'ask')) document.getElementById('typed')?.focus();
  }

  /* ---------- indulás ---------- */
  (async () => {
    try { sets = (await S.get(KEY + 'sets')) || []; } catch (e) { console.warn(e); toast('A böngésző nem enged menteni, a kérdéseid csak a lap bezárásáig maradnak meg.'); }
    addBuiltin();
    const code = N.cleanCode(params.get('szoba'));
    if (code.length === 5) {
      const last = local.get(KEY + 'join');
      if (last?.code === code) joinRoom(code, last.name); else joinScreen(code);
    } else if (!await restore()) home();
  })();
})();
