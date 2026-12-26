/* A kvíz képernyői: kérdések szerkesztése, szoba, játék. */
(function () {
  'use strict';
  const { quiz: E, questions: Q, store: S, net: N, family: F, bi } = window.MV;
  const app = document.getElementById('app');
  const COLORS = ['#c8321f', '#1f7a5c', '#a3490a', '#8a2f86', '#0f6f94', '#5b6b12', '#b02a5e', '#4a4f5c'];
  const MAX_PLAYERS = 20, IMG_SIZE = 1000, LETTERS = 'ABCD';
  const params = new URLSearchParams(location.search);
  const PHOTO = params.get('mod') === 'kep';
  /* A szlengjáték (szleng/) ugyanez a kvíz, de mindenki egyedül játszik, és saját kérdései, szobái, mentése vannak. */
  const SOLO = !!window.MV_SOLO;
  const KEY = SOLO ? 'szleng.' : 'quiz.';
  const TITLE = SOLO ? bi('Szlengkitaláló', 'Guess the slang') : PHOTO ? bi('Ki van a képen?', 'Who is in the picture?') : bi('Családi kvíz', 'Family quiz');
  const SETS = SOLO ? bi('Szlengkérdések', 'Slang questions') : bi('Kérdések és képek', 'Questions and pictures');
  document.title = bi.hu(TITLE);

  /* ---------- segédek ---------- */
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (let [k, v] of Object.entries(props || {})) {
      if (typeof v === 'string' && k !== 'value') v = bi.flat(v);
      if (v === null || v === undefined || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'style') for (const [a, b] of Object.entries(v)) el.style.setProperty(a, b);
      else if (k in el && typeof v !== 'string') el[k] = v;
      else el.setAttribute(k === 'cls' ? 'class' : k, v === true ? '' : v);
    }
    el.append(...kids.flat(Infinity).filter(x => x !== null && x !== undefined && x !== false).flatMap(x => typeof x !== 'string' ? [x] : tag === 'option' || tag === 'textarea' ? [bi.flat(x)] : bi.nodes(x)));
    return el;
  }
  const btn = (label, onclick, cls = '', extra = {}) => h('button', { type: 'button', cls: 'btn ' + cls, onclick, ...extra }, label);
  const show = (...els) => { app.replaceChildren(...els); window.scrollTo(0, 0); };
  const pageHead = (title, back) => h('header', { cls: 'page-head' }, btn(bi('Vissza', 'Back'), back, 'ghost small'), h('h1', {}, title));
  const muted = t => h('p', { cls: 'muted' }, t);
  let toastTimer;
  function toast(text) {
    const t = document.getElementById('toast');
    t.replaceChildren(...bi.nodes(text)); t.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 3800);
  }
  function modal(title, body, buttons = [[bi('Bezárom', 'Close'), null, 'ghost']]) {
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
    /* A böngészőbe korábban mentett példány is kapja meg az angol szöveget. */
    const sig = q => q.text + '|' + q.options?.map(o => o.text).join('|');
    const en = new Map(b.items.map(q => [sig(q), q]));
    for (const s of sets) s.items = s.items.map(q => !q.en && en.has(sig(q)) ? { ...en.get(sig(q)), id: q.id } : q);
    if (!sets.some(s => s.id === BUILTIN || (s.name === b.name && s.items.length === b.items.length))) sets.push(b);
  }
  /* A kvíz beépített kérdéssorai (quiz/kerdesek/). Csak a gazda gépe tölti le őket, a csatlakozó telefonok nem. */
  /* A szám a kérdéssor változata: ha egy beépített kérdés változik, növeld, és a régi kérdés jele (sig) kerüljön a fájl old listájába. */
  const FILES = SOLO ? {} : { csaladi: 2, kepek: 1 };
  const SRC = new URL('kerdesek/', location.href);
  const get = async f => { const x = await fetch(new URL(f + '?v=7', SRC)); if (!x.ok) throw new Error(f + ': ' + x.status); return x; };
  const dataUrl = blob => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(blob); });
  let loading = null;
  const loadFiles = () => loading ||= (async () => {
    const done = await Promise.all(Object.entries(FILES).map(async ([f, rev]) => {
      const id = BUILTIN + '-' + f;
      if (sets.some(s => s.id === id && (s.rev || 1) >= rev) || local.get(KEY + 'nobuiltin.' + id)) return null;
      const d = await (await get(f + '.json')).json();
      await Promise.all(d.items.map(async q => { for (const k of ['img', 'noteImg']) if (q[k]) q[k] = await dataUrl(await (await get(q[k])).blob()); }));
      return { ...Q.parseSetFile(JSON.stringify(d)), id, rev, old: d.old || [] };
    }));
    const sig = q => [q.type, q.text, q.name, q.options?.map(o => o.text + o.ok)].join('|');
    for (const { old, ...b } of done.filter(Boolean)) {
      const known = new Set([...b.items.map(sig), ...old]), off = [];
      for (const s of sets) if (s.id === b.id) { s.id = S.uid(); s.name = b.name; }
      /* A korábban fájlból betöltött példány ne duplázza a kérdéseket: ha nincs benne más, elmarad, ha eltér, kikapcsolva megmarad. */
      sets = sets.filter(s => s.name !== b.name || !s.items.every(q => known.has(sig(q)) || q.type === 'person' && !q.name));
      for (const s of sets) if (s.name === b.name) { s.name = b.name.slice(0, 50) + ' (régi)'; off.push(s.id); }
      if (off.length) { const pr = local.get(KEY + 'prefs') || {}; local.set(KEY + 'prefs', { ...pr, off: [...(pr.off || []), ...off] }); }
      sets.push(b);
    }
    if (done.some(Boolean)) await saveSets();
  })().catch(e => { console.warn(e); loading = null; toast(bi('Nem sikerült letölteni a beépített kérdéseket. Ellenőrizd az internetet, és próbáld újra.', 'Could not download the built-in questions. Check the internet and try again.')); });
  /* Amíg a kérdések és képek le nem töltődtek, a gomb vár. */
  const withSets = f => async () => { const t = setTimeout(() => toast(bi('Kérdések betöltése…', 'Loading questions…')), 300); await loadFiles(); clearTimeout(t); f(); };
  async function saveSets() {
    try { await S.set(KEY + 'sets', sets); return true; }
    catch (e) { console.warn(e); toast(bi('Nem sikerült menteni a böngészőbe. Töltsd le fájlba, hogy ne vesszen el.', 'Could not save in the browser. Download it to a file so it is not lost.')); return false; }
  }
  const nth = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  const count = s => s.items.filter(Q.playable).length;
  /* A szobakód a címben marad, amíg bent vagyunk: így frissítés után magától visszalép a telefon. */
  function setUrl(code) {
    try { history.replaceState(null, '', location.pathname + (code ? '?szoba=' + code : PHOTO ? '?mod=kep' : '')); } catch (e) { console.warn(e); }
  }
  const goHub = () => { location.href = '../index.html'; };

  async function home() {
    closeSession();
    loadFiles();
    if (/szoba=/.test(location.search)) setUrl(null);
    let save = null;
    try { save = await S.get(KEY + 'save'); if (save?.state.phase === 'over') { save = null; await S.del(KEY + 'save'); } } catch (e) { console.warn(e); }
    const joined = local.get(KEY + 'join');
    show(h('main', { cls: 'home cloth' }, h('div', { cls: 'home-in' },
      h('h1', { cls: 'hub-title' }, TITLE),
      h('p', { cls: 'lead' }, SOLO ? bi('Tudod, mit jelent? Itt mindenki magáért játszik, a saját telefonján.', 'Do you know what it means? Everyone plays for themselves, on their own phone.') : PHOTO ? bi('A fénykép a nagy képernyőn, a tippek a telefonokon. Ki ismeri fel először?', 'The picture is on the big screen, the guesses are on the phones. Who recognises them first?') : bi('A kérdés a nagy képernyőn, a válasz a telefonokon. A gyorsabb jó válasz többet ér.', 'The question is on the big screen, the answers are on the phones. Faster correct answers score more.')),
      h('div', { cls: 'home-btns' },
        save && btn(save.code ? bi(`Játék folytatása (${save.code})`, 'Continue the game') : bi('Játék folytatása', 'Continue the game'), () => resume(save), 'sun'),
        joined && !save && btn(bi(`Vissza a szobába (${joined.code})`, 'Back to the room'), () => joinRoom(joined.code, joined.name), 'sun'),
        btn(SOLO ? bi('Szoba nyitása', 'Open a room') : bi('Játék telefonokkal', 'Play with phones'), withSets(() => openLobby(true)), 'red'),
        !SOLO && btn(bi('Játék egy eszközön', 'Play on one device'), withSets(() => openLobby(false)), 'white'),
        btn(bi('Csatlakozás kóddal', 'Join with a code'), () => joinScreen(), 'white')),
      h('div', { cls: 'home-links' },
        btn(SETS, withSets(setsScreen), 'outl'), btn(bi('Játékszabály', 'Rules'), rules, 'outl'), btn(bi('Vissza a játékokhoz', 'Back to the games'), goHub, 'outl')))));
  }
  function rules() {
    if (SOLO) return modal(bi('Játékszabály', 'Rules'), h('div', { cls: 'prose' },
      h('p', {}, bi('Mindenki a saját telefonjával lép be, és egyedül játszik. Először csak a kérdés látszik, pár másodperc múlva jönnek a válaszok is.', 'Everyone joins with their own phone and plays alone. First you only see the question, the answers appear a few seconds later.')),
      h('p', {}, bi('Egyszer lehet válaszolni, módosítani nem. A jó válasz legfeljebb 1000 pont. Gyorsasági pontozásnál az idő végére ez 500-ra csökken.', 'You can answer once and cannot change it. A correct answer is worth up to 1000 points. With speed scoring this drops to 500 by the end of the time.'))));
    modal(bi('Játékszabály', 'Rules'), h('div', { cls: 'prose' },
      h('p', {}, bi('Először csak a kérdés látszik, pár másodperc múlva jönnek a válaszok is. Minden csapat egyszer válaszolhat, módosítani nem lehet.', 'First you only see the question, the answers appear a few seconds later. Each team can answer once and cannot change it.')),
      h('p', {}, bi('Ha a kérdést a csapat egyik tagja írta, az a csapat annál a kérdésnél pihen.', 'If a team member wrote the question, that team sits it out.')),
      h('p', {}, bi('A jó válasz legfeljebb 1000 pont. Gyorsasági pontozásnál az idő végére ez 500-ra csökken.', 'A correct answer is worth up to 1000 points. With speed scoring this drops to 500 by the end of the time.')),
      h('p', {}, bi('Akiknél nincs telefon, hangosan mondják vagy leírják a tippjüket. A megoldásnál a játékvezető bejelöli, ha eltalálta: ez 750 pont, gyorsasági pontozás nélkül 1000.', 'If you have no phone, say your guess out loud or write it down. The host marks correct guesses: 750 points, or 1000 without speed scoring.'))));
  }

  function setsScreen() {
    const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
      const f = file.files[0]; file.value = '';
      if (!f) return;
      try {
        const { dropped, ...d } = Q.parseSetFile(await f.text());
        const done = async () => {
          sets.unshift(d); await saveSets(); setsScreen();
          toast(bi(`Betöltve: ${d.name}, ${d.items.length} kérdés.` + (dropped ? ` ${dropped} hibás kimaradt.` : ''), `Loaded: ${d.items.length} questions.` + (dropped ? ` ${dropped} invalid skipped.` : '')));
        };
        /* Frissített fájlnál ne maradjon ott a régi változat is, mert akkor minden kérdés kétszer jönne. */
        const old = sets.filter(x => x.name === d.name);
        if (!old.length) return await done();
        modal(bi('Lecseréled a régit?', 'Replace the old one?'), h('p', {}, bi(`Már van „${d.name}” nevű kérdéssor (${old.map(x => x.items.length).join(' + ')} kérdés). Az új fájlban ${d.items.length} kérdés van.`, `There is already a set with this name. The new file has ${d.items.length} questions.`)),
          [[bi('Mégsem', 'Cancel'), null, 'ghost'], [bi('Mindkettő maradjon', 'Keep both'), done, 'ghost'], [bi('Lecserélem', 'Replace'), () => { sets = sets.filter(x => !old.includes(x)); done(); }, 'red']]);
      } catch (e) { toast(e.message); }
    } });
    const line = d => h('li', { cls: 'deck-line' },
      h('div', {}, h('strong', {}, d.name), h('span', { cls: 'muted' }, bi(`${d.items.length} kérdés`, 'questions'))),
      h('div', { cls: 'row' }, btn(bi('Szerkesztés', 'Edit'), () => editor(d), 'small'), btn(bi('Letöltés', 'Download'), () => download(d), 'ghost small'),
        btn(bi('Törlés', 'Delete'), () => modal(bi('Törlöd a kérdéssort?', 'Delete this question set?'), h('p', {}, bi(`A(z) „${d.name}” kérdéssor és mind a ${d.items.length} kérdése végleg eltűnik.`, `This set and its ${d.items.length} questions will be gone for good.`)),
          [[bi('Mégsem', 'Cancel'), null, 'ghost'], [bi('Törlöm', 'Delete'), async () => { sets = sets.filter(x => x !== d); if (d.id === BUILTIN) local.set(KEY + 'nobuiltin', true); else if (String(d.id).startsWith(BUILTIN)) local.set(KEY + 'nobuiltin.' + d.id, true); await saveSets(); setsScreen(); }, 'red']]), 'ghost small')));
    show(h('main', { cls: 'page' }, pageHead(SETS, home),
      h('section', {},
        sets.length ? h('ul', { cls: 'plain' }, sets.map(line)) : muted(bi('Még nincs kérdéssorod.', 'You have no question sets yet.')),
        h('div', { cls: 'row' }, btn(bi('Új kérdéssor', 'New question set'), () => editor({ id: S.uid(), name: '', items: [] }), 'red'), btn(bi('Betöltés fájlból', 'Load from file'), () => file.click(), 'ghost'), file),
        muted(bi('A kérdések és a képek csak ebben a böngészőben vannak meg. Ha másik gépen játszotok, vagy biztonsági mentés kell, használd a „Letöltés” gombot.', 'Questions and pictures are stored in this browser only. To play on another computer or to make a backup, use “Download”.')))));
  }
  function download(d) {
    const a = h('a', { href: URL.createObjectURL(new Blob([Q.setFile(d)], { type: 'application/json' })), download: (d.name || 'kerdessor').replace(/[\\/:*?"<>|]/g, '_') + '.json' });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  /* ---------- szerkesztő ---------- */
  const KINDS = { choice: bi('Feleletválasztós', 'Multiple choice'), yesno: bi('Igaz–hamis', 'True or false'), text: bi('Beírós', 'Typed answer'), person: bi('Ki van a képen?', 'Who is in the picture?') };
  const isYesNo = q => q.type === 'choice' && q.options.length === 2 && q.options[0].text === 'Igaz' && q.options[1].text === 'Hamis';
  function answerText(q) {
    if (q.type === 'person') return q.name || bi('Hiányzik a név, ezért még nem kerül a játékba', 'The name is missing, so it is not in the game yet');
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
      const en = h('textarea', { id: 'qen', rows: '2', maxlength: '240' }, q?.en || '');
      const noteEn = h('input', { id: 'qnoteen', maxlength: '300', value: q?.noteEn || '' });
      const note = h('input', { id: 'qnote', maxlength: '300', value: q?.note || '', placeholder: bi('A megoldásnál jelenik meg', 'Shown with the solution') });
      const catSel = h('select', { id: 'qcat', onchange: e => { cat = e.target.value; } }, Object.entries(Q.CATS).map(([v, t]) => h('option', { value: v, selected: v === cat }, t)));
      const prev = h('div', { cls: 'img-prev' });
      const pick = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => {
        const f = pick.files[0]; pick.value = '';
        if (!f) return;
        try { img = await S.shrinkImage(f, IMG_SIZE); drawImg(); } catch { toast(bi('Ezt a képet nem tudja megnyitni a böngésző. Próbálj JPG vagy PNG képet.', 'The browser cannot open this picture. Try a JPG or PNG file.')); }
      } });
      const drawImg = () => prev.replaceChildren(...(img
        ? [h('img', { src: img, alt: bi('A kérdés képe', 'Picture for the question') }), btn(bi('Másik kép', 'Change picture'), () => pick.click(), 'ghost small'), btn(bi('Kép törlése', 'Remove picture'), () => { img = null; drawImg(); }, 'ghost small')]
        : [btn(bi('Kép hozzáadása', 'Add a picture'), () => pick.click(), 'ghost small')]));
      drawImg();

      let body, read;
      if (kind === 'choice') {
        const rows = [0, 1, 2, 3].map(i => {
          const o = q && !isYesNo(q) && q.type === 'choice' ? q.options[i] : null;
          const ok = h('input', { type: 'checkbox', checked: o ? o.ok : !q && i === 0, 'aria-label': bi(`A ${i + 1}. válasz jó`, `Answer ${i + 1} is correct`) });
          const t = h('input', { maxlength: '80', 'aria-label': bi(`${i + 1}. válasz`, `Answer ${i + 1}`), placeholder: i > 1 ? bi('Üresen is maradhat', 'Can be left empty') : bi(`${i + 1}. válasz`, `Answer ${i + 1}`), value: o?.text || '' });
          const te = h('input', { maxlength: '80', 'aria-label': bi(`${i + 1}. válasz angolul`, `Answer ${i + 1} in English`), placeholder: bi('Angolul', 'In English'), value: o?.en || '' });
          return { ok, t, te, el: h('div', { cls: 'opt-row' }, ok, t, te) };
        });
        body = [h('b', {}, bi('Válaszok', 'Answers')), muted(bi('Pipáld ki, amelyik jó. A sorrendet a játék megkeveri.', 'Tick the correct one. The game shuffles the order.')), rows.map(r => r.el)];
        read = () => {
          const options = rows.map(r => ({ text: r.t.value.trim(), en: r.te.value.trim(), ok: r.ok.checked })).filter(o => o.text);
          if (options.length < 2) return bi('Legalább két válasz kell.', 'At least two answers are needed.');
          if (!options.some(o => o.ok)) return bi('Pipáld ki, melyik válasz a jó.', 'Tick the correct answer.');
          return { type: 'choice', options };
        };
      } else if (kind === 'yesno') {
        const no = q && isYesNo(q) && q.options[1].ok;
        const sel = h('select', { id: 'qyn' }, h('option', { value: 'i', selected: !no }, bi('Igaz', 'True')), h('option', { value: 'h', selected: !!no }, bi('Hamis', 'False')));
        body = field('qyn', bi('A helyes válasz', 'Correct answer'), sel);
        read = () => ({ type: 'choice', options: [{ text: 'Igaz', en: 'True', ok: sel.value === 'i' }, { text: 'Hamis', en: 'False', ok: sel.value === 'h' }] });
      } else if (kind === 'text') {
        const ta = h('textarea', { id: 'qacc', rows: '3', placeholder: 'Balaton\nA Balaton' }, q?.accept?.join('\n') || '');
        body = [field('qacc', bi('Elfogadott válaszok, soronként egy', 'Accepted answers, one per line'), ta), muted(bi('Ékezet és nagybetű nem számít. A megoldásnál az első sor jelenik meg.', 'Accents and capitals do not matter. The first line is shown as the solution.'))];
        read = () => { const accept = ta.value.split('\n').map(x => x.trim()).filter(Boolean); return accept.length ? { type: 'text', accept } : bi('Írj be legalább egy elfogadott választ.', 'Enter at least one accepted answer.'); };
      } else {
        const who = h('input', { id: 'qwho', maxlength: '80', value: q?.name || '', placeholder: 'pl. Nagyi' });
        const wrong = h('input', { id: 'qwrong', value: q?.wrong?.join(', ') || '', placeholder: 'pl. Kati néni, Zsuzsi' });
        body = [field('qwho', bi('Ki van a képen?', 'Who is in the picture?'), who), field('qwrong', bi('Rossz válaszok, vesszővel (nem kötelező)', 'Wrong answers, separated by commas (optional)'), wrong), muted(bi('Ha üresen hagyod, a család neveiből választ a játék.', 'If left empty, the game picks from the family names.'))];
        read = () => !img ? bi('Adj hozzá egy képet.', 'Add a picture.') : !who.value.trim() ? bi('Írd be, ki van a képen.', 'Enter who is in the picture.')
          : { type: 'person', name: who.value, wrong: wrong.value.split(',').map(x => x.trim()).filter(Boolean) };
      }

      const tabs = h('div', { cls: 'kinds', role: 'group', 'aria-label': bi('A kérdés fajtája', 'Type of question') }, Object.entries(KINDS).filter(([k]) => !SOLO || k !== 'person').map(([k, t]) =>
        btn(t, () => { kind = k; form(null); }, 'small ' + (k === kind ? '' : 'ghost'), { 'aria-pressed': String(k === kind) })));
      const f = h('form', { cls: 'sheet', onsubmit: async e => {
        e.preventDefault();
        if (kind !== 'person' && !text.value.trim()) { toast(bi('Írd be a kérdést.', 'Enter the question.')); return text.focus(); }
        const r = read();
        if (typeof r === 'string') return toast(r);
        const item = Q.cleanItem({ ...r, cat, by: writer, text: text.value, en: en.value, note: note.value, noteEn: noteEn.value, img, noteImg: q?.noteImg, last: q?.last });
        if (editing) set.items[set.items.indexOf(editing)] = item; else set.items.push(item);
        await commit(); draw(); form(null, true);
      } },
        !q && tabs,
        kind === 'person' && [prev, body],
        field('qtext', kind === 'person' ? bi('A kérdés szövege (nem kötelező)', 'Question text (optional)') : bi('Kérdés', 'Question'), text),
        field('qen', bi('A kérdés angolul (nem kötelező)', 'Question in English (optional)'), en),
        kind !== 'person' && [body, prev],
        !SOLO && h('div', { cls: 'field' }, field('qby', bi('Ki írta?', 'Who wrote it?'), F.author(h, 'qby', writer, v => { writer = v; if (!q) { by = v; byAll.value = v; } }))),
        h('div', { cls: SOLO || kind === 'person' ? '' : 'two' },
          !SOLO && kind !== 'person' && h('div', { cls: 'field' }, field('qcat', bi('Témakör', 'Topic'), catSel)),
          h('div', { cls: 'field' }, field('qnote', bi('Megjegyzés (nem kötelező)', 'Note (optional)'), note)),
          h('div', { cls: 'field' }, field('qnoteen', bi('Megjegyzés angolul (nem kötelező)', 'Note in English (optional)'), noteEn))),
        pick, h('div', { cls: 'row' }, h('button', { type: 'submit', cls: 'btn red' }, q ? bi('Módosítás mentése', 'Save changes') : bi('Kérdés hozzáadása', 'Add question')), q && btn(bi('Mégsem', 'Cancel'), () => form(null), 'ghost')));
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
        toast(bi(`Képek feldolgozása: ${i + 1}/${files.length}`, 'Processing pictures'));
        const base = f.name.replace(/\.[^.]*$/, '').replace(/_/g, ' ').trim();
        const guess = /\d{3,}|^(img|image|dsc|screenshot|whatsapp|kép)\b/i.test(base) ? '' : base.replace(/\s*\(?\d{1,2}\)?$/, '');
        try { set.items.push(Q.cleanItem({ type: 'person', by, name: guess, img: await S.shrinkImage(f, IMG_SIZE) })); } catch (e) { console.warn(e); bad++; }
      }
      if (!files.length) return;
      if (await commit()) toast(bi(`${files.length - bad} kép bekerült.` + (bad ? ` ${bad} képet nem tudott megnyitni a böngésző.` : ''), `${files.length - bad} pictures added.` + (bad ? ` ${bad} could not be opened.` : '')));
      draw();
    } });
    function bulk() {
      const ta = h('textarea', { rows: '9', 'aria-label': bi('Kérdések soronként', 'Questions, one per line'), placeholder: SOLO ? 'Mit jelent: „lóvé”?; Pénz; Ló; Étel; Szerelem\nMit jelent: „bringa”?; Bicikli' : 'Hol nyaraltunk 2010-ben?; Siófok; Eger; Zamárdi; Pécs\nMi volt az első kutyánk neve?; Bodri' });
      const c = h('select', { id: 'bcat' }, Object.entries(Q.CATS).filter(([v]) => v !== 'kep').map(([v, t]) => h('option', { value: v }, t)));
      modal(bi('Több kérdés egyszerre', 'Add several questions'), h('div', { cls: 'prose' },
        h('p', {}, bi('Soronként egy kérdés, pontosvesszővel: kérdés; jó válasz; rossz; rossz; rossz. Ha csak a jó válasz van ott, beírós kérdés lesz. Excelből is bemásolhatod.', 'One question per line, with semicolons: question; correct answer; wrong; wrong; wrong. With only a correct answer it becomes a typed question. You can also paste from Excel.')),
        ta, !SOLO && field('bcat', bi('Témakör', 'Topic'), c)),
      [[bi('Mégsem', 'Cancel'), null, 'ghost'], [bi('Hozzáadom', 'Add'), async () => {
        const { items, bad } = Q.parseLines(ta.value, c.value, by);
        set.items.push(...items); if (items.length) await commit(); draw();
        if (bad.length) modal(bi('Kimaradt sorok', 'Skipped lines'), h('div', {}, h('p', {}, bi(`${items.length} kérdés bekerült. Ezeket a sorokat nem tudtam értelmezni:`, `${items.length} questions added. These lines could not be read:`)), h('pre', {}, bad.join('\n'))));
        else toast(bi(`${items.length} kérdés bekerült.`, `${items.length} questions added.`));
      }, 'red']]);
    }
    function draw() {
      head.textContent = `Kérdések / Questions: ${set.items.length}`;
      list.replaceChildren(...(set.items.length ? set.items.map(q => h('li', { cls: 'card-line q-line' + (Q.playable(q) ? '' : ' todo') },
        q.img && h('img', { src: q.img, alt: '' }),
        h('div', { cls: 'grow' }, h('strong', {}, bi(q.text, q.en)), h('span', { cls: 'muted' }, bi.hu(`${SOLO ? '' : bi.hu(Q.CATS[q.cat]) + ' · '}${bi.hu(answerText(q))}${q.by ? ` · írta: ${q.by}` : ''}`)),
          q.type === 'person' && !q.name && h('input', { 'aria-label': bi('Ki van a képen?', 'Who is in the picture?'), placeholder: bi('Írd be a nevet', 'Enter the name'), maxlength: '80', onchange: async e => { q.name = e.target.value.trim(); await commit(); draw(); } })),
        h('div', { cls: 'row' }, btn(bi('Szerkesztés', 'Edit'), () => form(q), 'ghost small'),
          btn(bi('Törlés', 'Delete'), async () => { set.items.splice(set.items.indexOf(q), 1); if (editing === q) form(null); await commit(); draw(); }, 'ghost small', { 'aria-label': 'Törlés: ' + q.text }))))
        : [h('li', { cls: 'muted' }, bi('Még üres.', 'Still empty.'))]));
    }
    show(h('main', { cls: 'page' }, pageHead(bi('Kérdéssor szerkesztése', 'Edit question set'), setsScreen),
      h('section', {}, field('sname', bi('A kérdéssor neve', 'Name of the set'), name)),
      h('section', {}, h('h2', {}, bi('Egyszerre többet', 'Add several')), !SOLO && h('div', { cls: 'field' }, field('byall', bi('Ki írta, amit most hozzáadsz?', 'Who wrote what you are adding now?'), byAll)), h('div', { cls: 'row' }, !SOLO && btn(bi('Sok fénykép feltöltése', 'Upload many pictures'), () => many.click(), ''), btn(bi('Kérdések beillesztése', 'Paste questions'), bulk, 'ghost'), many),
        !SOLO && muted(bi('Ha a fénykép fájlneve a név (például Nagyi.jpg), azt már be sem kell írnod.', 'If the file name is the person’s name (e.g. Nagyi.jpg), you do not need to type it.'))),
      h('section', {}, h('h2', {}, bi('Egyesével', 'One by one')), formBox),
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
    await loadFiles();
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
    G = { role: 'host', code: withPhones ? N.newCode(SOLO) : null, ready: false, state: null, sent: new Map(), players: [],
      opt: { off, cats: PHOTO ? ['kep'] : SOLO ? Object.keys(Q.CATS) : pr.topics || ['csaladi', 'muveltseg'], count: pr.count ?? 0, fair: pr.fair ?? true, seconds: pr.seconds ?? 20, speed: pr.speed ?? true, mix: pr.mix ?? true } };
    /* Egyéni játéknál a múltkori nevek ne üljenek ott telefon nélkül az új szobában. */
    const teams = SOLO || withPhones && !sets.some(s => s.items.some(q => q.by)) ? [] : F.load();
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
        if (!on) (g.lost ||= new Map()).set(key, now());
        if (G !== g || !find(key)) return;
        toast(on ? bi(`${find(key).name} visszatért.`, `${find(key).name} is back.`) : bi(`${find(key).name} kapcsolata megszakadt.`, `${find(key).name} lost connection.`));
        refresh();
      },
      message: (key, m) => {
        if (G !== g) return;
        let p = find(key);
        if (m.t === 'hello') {
          g.sent.delete(key);
          const name = String(m.name || '').trim().slice(0, 16) || 'Névtelen';
          if (!p && (p = F.sameName(g.players, name, x => !x.key || !g.net.online(x.key)))) { p.key = key; persist(); toast(bi(`${p.name} csatlakozott.`, `${p.name} joined.`)); }
          if (!p) {
            if (g.players.length >= MAX_PLAYERS) { g.net.send(key, { t: 'full' }); return g.net.drop(key); }
            p = newPlayer(name, key);
            if (g.state) p.score = 0;
            g.players.push(p); persist();
            toast(bi(`${p.name} csatlakozott.`, `${p.name} joined.`));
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
          toast(bi(`${p.name} kilépett.`, `${p.name} left.`));
          g.net.drop(key); persist(); broadcast(); refresh();
        }
      },
    });
  }
  /* Akinek épp most szakadt meg a kapcsolata, az általában pár másodperc múlva visszajön: addig még számítunk rá. */
  const WAIT_BACK = 8000;
  const gone = p => !online(p) && now() - (G.lost?.get(p.key) ?? G.state.startedAt) > WAIT_BACK;
  /* Ha minden elérhető telefon válaszolt, és telefon nélküli csapat legfeljebb pihen, nem várunk tovább. */
  function closeIfDone() {
    const s = G.state;
    if (s?.phase !== 'ask' || !G.players.length || !G.players.every(p => E.resting(s).includes(p.id) || p.key && (s.answers[p.id] || gone(p))) || !Object.keys(s.answers).length) return false;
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
    if (!questions) { await S.del(KEY + 'save'); toast(bi('Ezt a játékot nem lehet folytatni.', 'This game cannot be continued.')); return home(); }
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
        if (phase === 'ask' && G.net && closeIfDone()) return;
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
    const EACH = !pool().some(q => q.by);
    const info = h('p', { cls: 'muted info' });
    const options = () => ({ count: L.count, mix: L.mix, fair: L.fair, teams: G.players.map(p => p.members) });
    const drawInfo = () => {
      const all = pool(), n = all.length, game = Q.pick(all, options()), teams = G.players;
      const rest = teams.map(t => game.filter(q => F.wrote(t, q.by)).length), lost = [...new Set(all.map(q => q.by).filter(b => b && !teams.some(t => F.wrote(t, b))))];
      const lines = [n ? bi(`${n} kérdésből ${game.length} kerül a játékba.`, `${game.length} of ${n} questions will be played.`) : bi('Ezzel a beállítással nincs egyetlen kérdés sem.', 'There are no questions with these settings.')];
      if (n && rest.some(Boolean)) lines.push(rest.every(x => x === rest[0]) ? bi(`Minden csapat ${rest[0]} saját kérdésnél pihen.`, `Every team sits out ${rest[0]} of its own questions.`) : bi(`Nem egyforma a pihenés: ${teams.map((t, i) => `${t.name || `${i + 1}. csapat`} ${rest[i]}`).join(', ')}. Akkor egyforma, ha minden csapatban van kérdésíró.`, 'Teams sit out unequally. It is equal if every team has a question writer.'));
      if (n && lost.length) lines.push(bi(`Egyik csapatban sincs benne: ${lost.join(', ')}. Az ő kérdéseiket mindenki megkapja.`, 'They are not in any team, so everyone gets their questions.'));
      info.replaceChildren(...lines.map(t => h('span', {}, t)));
    };
    const check = (label, right, on, change) => h('label', { cls: 'pick' }, h('input', { type: 'checkbox', checked: on, onchange: e => { change(e.target.checked); drawInfo(); } }), h('span', { cls: 'grow' }, label), h('span', { cls: 'muted' }, right));
    const toggle = (arr, v, on) => on ? [...arr.filter(x => x !== v), v] : arr.filter(x => x !== v);
    const choice = (label, key, opts) => h('div', { cls: 'field' }, h('label', { for: 'o-' + key }, label),
      h('select', { id: 'o-' + key, onchange: e => { L[key] = opts[e.target.selectedIndex][0]; drawInfo(); } }, opts.map(([v, t]) => h('option', { selected: L[key] === v }, t))));

    function start() {
      const items = pool();
      if (!G.players.length) return toast(G.code ? bi('Még senki sem csatlakozott.', 'Nobody has joined yet.') : bi('Adj hozzá legalább egy csapatot.', 'Add at least one team.'));
      if (!items.length) return toast(bi('Nincs kérdés. Válassz témakört vagy kérdéssort, vagy írj újakat.', 'No questions. Choose a topic or a set, or write new ones.'));
      G.players.forEach((p, i) => { if (!p.name) p.name = EACH ? `${i + 1}. játékos` : `${i + 1}. csapat`; });
      if (!SOLO && !(EACH && G.code)) F.save(G.players);
      local.set(KEY + 'prefs', { ...(local.get(KEY + 'prefs') || {}), ...L, cats: undefined, ...(PHOTO ? {} : { topics: L.cats }) });
      const questions = Q.prepare(items, options());
      if (!questions.length) return toast(bi('Ennek az egy csapatnak minden kérdés saját. Adj hozzá még egy csapatot.', 'This one team wrote every question. Add another team.'));
      G.state = E.create({ players: G.players, questions, seconds: L.seconds, speed: L.speed }, now());
      G.players = G.state.players;
      G.sent.clear();
      saving = saving.then(() => S.set(KEY + 'saveq', questions)).catch(e => console.warn(e));
      persist(); broadcast(); startClock(); renderHost();
    }

    const who = i => EACH ? bi(`${i + 1}. játékos neve`, 'Name') : bi(`${i + 1}. csapat neve`, 'Team name');
    const plist = h('ul', { cls: 'plain players teams' + (EACH ? ' each' : '') }, G.players.map((p, i) => h('li', { style: { '--pc': p.color } }, h('span', { cls: 'dot' }),
      p.key ? h('span', { cls: 'grow' }, p.name, h('span', { cls: 'muted' + (online(p) ? '' : ' off') }, online(p) ? bi(' (telefonnal)', 'on phone') : bi(' (nincs kapcsolat)', 'offline')))
        : h('input', { 'data-pname': p.id, 'aria-label': who(i), maxlength: '16', placeholder: who(i), value: p.name, oninput: e => { p.name = e.target.value.trim(); }, onchange: broadcast }),
      btn(bi('Törlés', 'Delete'), () => { G.players.splice(i, 1); if (p.key) { G.net.send(p.key, { t: 'gone' }); G.net.drop(p.key); } broadcast(); lobby(); }, 'ghost small', { 'aria-label': bi(`${p.name || i + 1} törlése`, 'Remove') }),
      !EACH && F.picker(h, G.players, p, () => { broadcast(); lobby(); }))));
    const add = btn(EACH ? G.code ? bi('Játékos hozzáadása telefon nélkül', 'Add a player without a phone') : bi('Játékos hozzáadása', 'Add a player') : bi('Csapat hozzáadása', 'Add a team'), () => { G.players.push(newPlayer('')); lobby(); document.querySelector('.players li:last-child input')?.focus(); }, 'ghost', { disabled: G.players.length >= MAX_PLAYERS });

    let room = null;
    if (G.code) {
      const link = /^https?:$/.test(location.protocol) ? location.href.split(/[?#]/)[0] + '?szoba=' + G.code : null;
      const qr = h('div', { cls: 'qr' });
      if (link) { const q = window.qrcode(0, 'M'); q.addData(link); q.make(); qr.innerHTML = q.createSvgTag({ cellSize: 4, margin: 8, scalable: true }); }
      room = h('section', { cls: 'room cloth' }, h('div', { cls: 'grow' }, h('p', {}, bi('Szobakód', 'Room code')), h('div', { cls: 'code' }, G.code),
        h('p', {}, G.netError || (G.ready ? (link ? bi('Olvassátok be a QR-kódot a telefon kamerájával.', 'Scan the QR code with your phone camera.') : bi('A „Csatlakozás kóddal” gombbal lehet belépni.', 'Join with the “Join with a code” button.')) : bi('Szoba megnyitása…', 'Opening the room…'))),
        link && G.ready && h('p', { cls: 'manual' }, bi('Vagy írd be a böngészőbe, és add meg a kódot:', 'Or open this page and enter the code:'), h('b', {}, location.host + location.pathname.replace(/[^/]*\/(index\.html)?$/, '').replace(/\/$/, ''))),
        link && btn(bi('Link másolása', 'Copy link'), () => navigator.clipboard.writeText(link).then(() => toast(bi('A link a vágólapon van.', 'The link is on the clipboard.')), () => modal(bi('A szoba linkje', 'Room link'), h('p', {}, link))), 'white small')), link && qr);
    }
    const all = sets.filter(s => !L.off.includes(s.id)).flatMap(s => s.items).filter(Q.playable);
    const y = window.scrollY, was = !!document.querySelector('.start');
    show(h('main', { cls: 'page' }, pageHead(TITLE, home), room,
      h('section', {}, h('h2', {}, `${EACH ? 'Játékosok / Players' : 'Csapatok / Teams'}: ${G.players.length}`),
        muted(EACH && G.code ? G.players.length ? bi('Ha mindenki itt van, indulhat.', 'Once everyone is here, you can start.') : bi('Olvassátok be a QR-kódot, és írjátok be a neveteket. Aki belépett, itt jelenik meg.', 'Scan the QR code and enter your name. Everyone who has joined appears here.') : G.code ? bi('Írd fel a csapatokat, és koppints a tagok nevére. Csapatonként egy telefon elég: belépés után kiválasztja, melyik csapaté.', 'Enter the teams and tap the names of their members. One phone per team is enough: after joining, it picks its team.')
          : EACH ? bi('Írd be a neveket. Mindenki hangosan vagy papíron tippel, a megoldásnál ti jelölitek be, ki találta el.', 'Enter the names. Everyone guesses out loud or on paper, and you mark who got it right.')
          : bi('Koppints a tagok nevére. Mindenki hangosan vagy papíron tippel, a megoldásnál ti jelölitek be, ki találta el.', 'Tap the names of the members. Everyone guesses out loud or on paper, and you mark who got it right.')), plist, h('div', { cls: 'row' }, add)),
      h('section', {}, h('h2', {}, bi('Kérdéssorok', 'Question sets')),
        sets.length ? sets.map(s => check(s.name, String(count(s)), !L.off.includes(s.id), on => { L.off = toggle(L.off, s.id, !on); lobby(); })) : muted(bi('Még nincs kérdéssorod.', 'You have no question sets yet.')),
        h('div', { cls: 'row' }, btn(bi(SOLO ? 'Szlengkérdések szerkesztése' : 'Kérdések szerkesztése', 'Edit questions'), () => G.players.some(p => p.key)
          ? modal(bi('Bezárod a szobát?', 'Close the room?'), h('p', {}, bi('A csatlakozott játékosoknak utána újra be kell lépniük.', 'Players who have joined will have to join again.')), [[bi('Maradok', 'Stay'), null, 'ghost'], [bi('Bezárom', 'Close'), () => { closeSession(); setsScreen(); }, 'red']])
          : (closeSession(), setsScreen()), 'ghost small'))),
      !PHOTO && !SOLO && h('section', {}, h('h2', {}, bi('Témakörök', 'Topics')), Object.entries(Q.CATS).map(([c, t]) => check(t, String(all.filter(q => q.cat === c).length), L.cats.includes(c), on => { L.cats = toggle(L.cats, c, on); }))),
      h('section', {}, info, h('div', { cls: 'two' },
        choice(bi('Kérdések száma', 'Number of questions'), 'count', [[0, bi('Mind', 'All')], [5, '5'], [10, '10'], [15, '15'], [20, '20'], [30, '30']]),
        choice(bi('Idő egy kérdésre', 'Time per question'), 'seconds', [[10, bi('10 másodperc', '10 seconds')], [20, bi('20 másodperc', '20 seconds')], [30, bi('30 másodperc', '30 seconds')], [60, bi('1 perc', '1 minute')], [0, bi('Nincs időkorlát', 'No time limit')]]),
        choice(bi('Pontozás', 'Scoring'), 'speed', [[true, bi('A gyorsabb többet kap', 'Faster = more')], [false, bi('Minden jó válasz 1000', 'Always 1000')]]),
        !EACH && choice(bi('Saját kérdések', 'Own questions'), 'fair', [[true, bi('Minden csapat ugyanannyit pihen', 'Every team sits out equally')], [false, bi('Minden kérdés jöjjön', 'Use every question')]]),
        choice(bi('Sorrend', 'Order'), 'mix', [[true, bi('Keverve', 'Shuffled')], [false, bi('Ahogy beírtam', 'As entered')]]))),
      h('div', { cls: 'start' }, btn(bi('Kezdjük!', 'Start!'), start, 'red big'))));
    drawInfo();
    if (was) window.scrollTo(0, y);
    if (typing) document.querySelector(`[data-pname="${typing}"]`)?.focus({ preventScroll: true });
  }

  /* ---------- játék: közös elemek ---------- */
  const optionEls = (v, make) => h('div', { cls: 'opts' }, v.q.options.map((t, i) => {
    /* Ha csak egy részüknek van fordítása, a többi alá is kerül szöveg, hogy a hiánya ne árulja el a megoldást. */
    const en = v.q.optionsEn?.some(Boolean);
    const s = v.solution, cls = 'opt o' + i + (s ? (s.ok[i] ? ' ok' : ' no') : '') + (v.mine?.v === i ? ' mine' : '');
    return make(cls, [h('b', {}, LETTERS[i]), h('span', {}, en ? t + bi.SEP + (v.q.optionsEn[i] || t) : t), s && s.counts[i] > 0 && h('i', { 'aria-label': bi(`${s.counts[i]} válasz`, 'answers') }, String(s.counts[i]))], i);
  }));
  function clock(v) {
    G.endsAt = v.left === null ? null : now() + v.left; G.total = v.total; G.phase = v.phase;
    return v.left === null ? null : h('div', { cls: 'clock' + (v.phase === 'ready' ? ' soft' : ''), role: 'timer', style: { '--left': v.left / v.total } }, h('i', {}), h('b', {}, String(Math.ceil(v.left / 1000))));
  }
  const board = (v, max = 99) => h('ol', { cls: 'board' }, v.players.slice(0, max).map(p => h('li', { cls: p.id === v.me ? 'me' : '', style: { '--pc': p.color } },
    h('b', {}, `${p.rank}.`), h('span', { cls: 'grow' }, p.name), p.gained > 0 && v.phase !== 'over' && h('em', {}, `+${p.gained}`), h('strong', {}, String(p.score)))));

  /* Ha a két nyelv, a kép és a válaszok együtt nem férnek ki, a tartalom annyit kisebbedik, amennyi kell. */
  function fit() {
    const el = document.querySelector('.quiz .q-main');
    if (!el) return;
    const min = G?.role === 'client' ? 0.72 : 0.55, y = window.scrollY;
    let z = 1;
    el.style.zoom = '';
    while (document.documentElement.scrollHeight > window.innerHeight + 1 && z > min) { z -= 0.04; el.style.zoom = z.toFixed(2); }
    window.scrollTo(0, y);
  }
  window.addEventListener('resize', fit);
  document.fonts?.ready.then(fit);
  app.addEventListener('load', fit, true); // a képek mérete csak betöltés után derül ki

  /* ---------- a nagy képernyő ---------- */
  function renderHost() {
    const s = G.state, v = E.view(s, now()), q = E.question(s), next = () => step({ type: 'next' });
    const key = v.i + v.phase, fresh = G.shown !== key; G.shown = key;
    const main = [];
    let action = null;
    if (v.phase === 'scores') {
      main.push(h('h2', { cls: 'big-title' }, bi('Állás', 'Scores')), board(v));
      action = btn(bi('Következő kérdés', 'Next question'), next, 'red big');
    } else if (v.phase === 'over') {
      const win = v.players.filter(p => p.rank === 1).map(p => p.name);
      main.push(h('h2', { cls: 'big-title' }, win.length > 1 ? bi(`Holtverseny: ${win.join(' és ')}`, 'It’s a tie') : bi(`${win[0]} nyert!`, `${win[0]} won!`)), board(v));
      action = btn(bi('Új játék', 'New game'), () => { clearInterval(G.timer); G.state = null; saving = saving.then(() => S.del(KEY + 'save')).catch(e => console.warn(e)); broadcast(); lobby(); }, 'red big');
    } else {
      main.push(h('div', { cls: 'q-card' + (fresh && v.phase === 'ready' ? ' deal' : '') }, h('h2', {}, bi(q.text, q.en))));
      if (q.img) main.push(h('div', { cls: 'q-img' }, h('img', { src: q.img, alt: bi('A kérdéshez tartozó kép', 'Picture for the question') })));
      if (v.q.options) main.push(optionEls(v, (cls, kids) => h('div', { cls }, kids)));
      else if (v.phase === 'ask') main.push(h('p', { cls: 'say' }, bi('Írjátok be a választ!', 'Type your answer!')));
      const rest = s.players.filter(p => v.resting.includes(p.id));
      if (rest.length && !v.solution) main.push(h('p', { cls: 'say rest' }, bi(`Pihen: ${rest.map(p => p.name).join(', ')}. Ezt a kérdést közülük írta valaki.`, 'They sit this one out: one of them wrote the question.')));
      if (v.solution) {
        if (q.type === 'text') main.push(h('p', { cls: 'answer' }, v.solution.text));
        if (v.solution.note && !q.noteImg) main.push(h('p', { cls: 'say note' }, bi(v.solution.note, v.solution.noteEn)));
        if (v.solution.by) main.push(h('p', { cls: 'say' }, `Írta / Written by: ${v.solution.by}`));
        const mark = (p, label) => { const ok = !!s.answers[p.id]?.ok; return btn(label, () => step({ type: 'mark', pid: p.id, ok: !ok }), 'mark' + (ok ? ' on' : ''), { 'aria-pressed': String(ok) }); };
        const typed = q.type === 'text' ? s.players.filter(p => p.key && s.answers[p.id]) : [];
        const locals = s.players.filter(p => !p.key && !v.resting.includes(p.id));
        if (typed.length) main.push(h('div', { cls: 'marks' }, h('p', {}, bi('Beírt válaszok. Koppints rá, ha mégis elfogadod:', 'Typed answers. Tap one to accept it anyway:')), typed.map(p => mark(p, `${p.name}: ${s.answers[p.id].v}`))));
        if (locals.length) main.push(h('div', { cls: 'marks' }, h('p', {}, G.code ? bi('Telefon nélkül ki találta el?', 'Who got it right without a phone?') : bi('Ki találta el?', 'Who got it right?')), locals.map(p => mark(p, p.name))));
        const good = s.players.filter(p => p.key && s.answers[p.id]?.ok).map(p => p.name);
        if (good.length && q.type === 'choice') main.push(h('p', { cls: 'say' }, `Eltalálta / Got it right: ${good.join(', ')}`));
      }
      action = v.phase === 'ready' ? null : v.phase === 'ask' ? btn(bi('Mutasd a megoldást', 'Show the solution'), next, 'outl') : btn(v.i === v.n - 1 ? bi('Végeredmény', 'Final result') : bi('Állás', 'Scores'), next, 'red big');
    }
    if (v.phase === 'reveal' && q.noteImg) main.splice(0, main.length, h('div', { cls: 'with-map' }, h('div', { cls: 'side' }, [...main]), h('img', { src: q.noteImg, alt: v.solution.note || '' })));
    const phones = s.players.filter(p => p.key && !v.resting.includes(p.id)).length;
    const el = h('main', { cls: 'quiz cloth p-' + v.phase + (v.q.cat === 'kep' ? ' person' : '') + (v.phase === 'reveal' && q.noteImg ? ' mapped' : '') },
      h('header', { cls: 'bar' }, btn(bi('Kilépés', 'Leave'), quit, 'outl small'), h('span', {}, `${v.i + 1}/${v.n} · `, SOLO ? TITLE : Q.CATS[q.cat]), h('span', {}, G.code ? (G.ready ? G.code : G.netError ? bi('Nincs kapcsolat', 'No connection') : bi('Szoba nyitása…', 'Opening…')) : '')),
      clock(v), h('div', { cls: 'q-main' }, main),
      h('footer', { cls: 'q-foot' }, v.phase === 'ask' && phones > 0 && h('span', { cls: 'say' }, bi(`${v.answered}/${phones} válasz`, 'answers')), action));
    const y = window.scrollY;
    show(el); fit();
    if (!fresh) window.scrollTo(0, y);
    if (v.phase !== 'ask') el.querySelector('.q-foot .btn')?.focus({ preventScroll: true });
  }
  function quit() {
    if (G.role === 'client') return modal(bi('Kilépsz a szobából?', 'Leave the room?'), h('p', {}, SOLO ? bi('Ugyanezzel a névvel később visszaléphetsz.', 'You can come back later with the same name.') : bi('A csapatotokat a nagy képernyőnél viszik tovább.', 'Your team will be handled at the big screen.')), [[bi('Maradok', 'Stay'), null, 'ghost'], [bi('Kilépek', 'Leave'), G.leave, 'red']]);
    modal(bi('Kilépsz?', 'Leave?'), h('p', {}, G.state.phase === 'over' ? bi('A játék véget ért.', 'The game is over.') : bi('Az állást elmentettem, innen a kezdőlapról folytathatod.', 'The game is saved. You can continue it from the start page.')), [[bi('Maradok', 'Stay'), null, 'ghost'], [bi('Kilépek', 'Leave'), home, 'red']]);
  }

  /* ---------- a játékos telefonja ---------- */
  function joinScreen(code = '') {
    const ci = h('input', { id: 'jc', cls: 'codein', maxlength: '5', autocomplete: 'off', autocapitalize: 'characters', value: code, oninput: () => { ci.value = N.cleanCode(ci.value); } });
    const ni = h('input', { id: 'jn', maxlength: '16', value: local.get(KEY + 'name') || '', autocomplete: 'nickname' });
    show(h('main', { cls: 'page narrow' }, pageHead(bi('Csatlakozás', 'Join'), home), h('form', { cls: 'sheet', onsubmit: e => {
      e.preventDefault();
      if (ci.value.length !== 5) { toast(bi('A szobakód öt betű.', 'The room code is five letters.')); return ci.focus(); }
      if (!ni.value.trim()) { toast(bi('Írd be a neved.', 'Enter your name.')); return ni.focus(); }
      if (!otherGame(ci.value)) joinRoom(ci.value, ni.value.trim());
    } }, h('label', { for: 'jc' }, bi('Szobakód', 'Room code')), ci, h('label', { for: 'jn' }, SOLO ? bi('A neved', 'Your name') : bi('A neved vagy a csapatotok neve', 'Your name or team name')), ni, h('button', { type: 'submit', cls: 'btn red big' }, bi('Belépek', 'Join')))));
    (code ? ni : ci).focus();
  }
  /* A szleng szobakódja S-sel kezdődik, a kvízé soha: rossz játékban beírt kóddal is a jó oldalra jut a telefon. */
  function otherGame(code) {
    if (code[0] === 'S' === SOLO) return false;
    location.replace((SOLO ? '../quiz/' : '../szleng/') + 'index.html?szoba=' + code);
    return true;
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
        else if (m.t === 'lobby') { g.view = g.sent = null; g.inLobby = true; g.name = String(m.name || g.name); g.team = m; local.set(KEY + 'join', { code, name: g.name, key }); local.set(KEY + 'name', g.name); renderClient(); }
        else if (m.t === 'state') {
          const v = g.view = m.v;
          const a = g.sent;
          g.at = now() + (v.left || 0);
          /* Ha a válasz egy kapcsolatkiesés közben elveszett, visszatérés után újra elküldjük. */
          if (v.phase === 'ask' && !v.mine && a && a.id === v.q.id && a.i === v.i) { v.mine = { v: a.v }; g.net.send({ t: 'answer', v: a.v }); }
          renderClient();
        }
        else if (m.t === 'full') end(bi(`Ebben a szobában már ${MAX_PLAYERS} játékos van.`, `This room already has ${MAX_PLAYERS} players.`));
        else if (m.t === 'gone') end(bi('A játékvezető kivett a játékból.', 'The host removed you from the game.'));
      },
    });
    startClock(); stayAwake(); renderClient();
  }
  function renderClient() {
    const g = G, v = g.view;
    if (!v) {
      const text = N.TROUBLE[g.status] ? N.TROUBLE[g.status]
        : g.status !== 'open' || !g.inLobby ? bi('Csatlakozás…', 'Joining…') : bi('Bent vagy! A játék a nagy képernyőről indul.', 'You’re in! The game starts from the big screen.');
      return show(h('main', { cls: 'home cloth' }, h('div', { cls: 'home-in' }, h('h1', { cls: 'hub-title' }, g.name), h('p', { cls: 'lead', role: 'status' }, text), g.status === 'open' && g.team?.members?.length > 0 && h('p', {}, `Tagok / Members: ${g.team.members.join(', ')}`),
        g.status === 'open' && g.team?.free?.length > 0 && !g.team.members?.length && h('div', { cls: 'home-btns' }, h('p', {}, bi('Melyik csapat telefonja ez?', 'Which team does this phone belong to?')), g.team.free.map(t => btn([h('strong', {}, t.name), t.members.length ? h('small', {}, t.members.join(', ')) : null].filter(Boolean), () => g.net.send({ t: 'take', id: t.id }), 'white team-btn'))),
        h('p', {}, `Szoba / Room: ${g.code}`), btn(bi('Kilépek', 'Leave'), g.leave, 'outl'))));
    }
    const key = v.i + v.phase, fresh = g.shown !== key; g.shown = key;
    if (v.phase === 'ready') g.typed = '';
    const typing = document.activeElement?.id === 'typed', main = [], me = v.players.find(p => p.id === v.me), rest = v.resting.includes(v.me);
    const answer = x => { v.mine = { v: x }; g.sent = { id: v.q.id, i: v.i, v: x }; g.net.send({ t: 'answer', v: x }); renderClient(); };
    if (v.phase === 'scores' || v.phase === 'over') {
      main.push(h('h2', { cls: 'big-title' }, v.phase === 'over' ? (me?.rank === 1 ? bi('Te nyertél!', 'You won!') : bi(`Vége! ${me?.rank}. lettél`, `Game over! You came ${nth(me?.rank)}`)) : bi(`${me?.rank}. helyen állsz`, `You are ${nth(me?.rank)}`)), board(v));
    } else {
      if (rest) main.push(h('p', { cls: 'result rest' }, bi('Most pihentek. Ezt a kérdést közületek írta valaki, ne súgjatok!', 'You sit this one out. One of you wrote this question, so no hints!')));
      else if (v.solution) main.push(h('p', { cls: 'result ' + (v.mine?.ok ? 'good' : 'bad') }, v.mine?.ok ? bi(`Jó válasz! +${v.mine.points}`, 'Correct!') : v.mine ? bi('Sajnos nem.', 'Sorry, no.') : bi('Nem jött válasz.', 'No answer.')));
      main.push(h('div', { cls: 'q-card' }, h('h2', {}, bi(v.q.text, v.q.en))));
      if (v.q.hasImg && imgs.has(v.q.id)) main.push(h('div', { cls: 'q-img' }, h('img', { src: imgs.get(v.q.id), alt: bi('A kérdéshez tartozó kép', 'Picture for the question') })));
      if (v.phase === 'ready') main.push(h('p', { cls: 'say' }, rest ? bi('A többiek mindjárt válaszolnak.', 'The others are about to answer.') : bi('Készülj, mindjárt jönnek a válaszok!', 'Get ready, the answers are coming!')));
      else if (v.q.options) main.push(optionEls(v, (cls, kids, i) => h('button', { type: 'button', cls, disabled: rest || !!v.mine || v.phase !== 'ask', onclick: () => answer(i) }, kids)));
      else if (v.phase === 'ask' && !v.mine && !rest) {
        const inp = h('input', { id: 'typed', maxlength: '80', autocomplete: 'off', 'aria-label': bi('A válaszod', 'Your answer'), placeholder: bi('A válaszod', 'Your answer'), value: g.typed, oninput: e => { g.typed = e.target.value; } });
        main.push(h('form', { cls: 'type', onsubmit: e => { e.preventDefault(); if (g.typed.trim()) answer(g.typed.trim()); } }, inp, h('button', { type: 'submit', cls: 'btn sun big' }, bi('Küldés', 'Send'))));
      } else if (v.mine) main.push(h('p', { cls: 'say' }, `A te válaszod / Your answer: ${v.mine.v}`));
      if (v.phase === 'ask' && v.mine) main.push(h('p', { cls: 'say' }, bi('Elküldve, várjuk a többieket.', 'Sent. Waiting for the others.')));
      if (v.solution) main.push(v.q.type === 'text' && h('p', { cls: 'answer' }, v.solution.text), v.solution.note && h('p', { cls: 'say note' }, bi(v.solution.note, v.solution.noteEn)), v.solution.by && h('p', { cls: 'say' }, `Írta / Written by: ${v.solution.by}`));
    }
    v.left = v.left === null ? null : Math.max(0, g.at - now());
    const y = window.scrollY;
    show(h('main', { cls: 'quiz cloth phone p-' + v.phase },
      h('header', { cls: 'bar' }, btn(bi('Kilépés', 'Leave'), quit, 'outl small'), h('span', {}, `${v.i + 1}/${v.n}`), h('strong', {}, bi(`${me?.score ?? 0} pont`, 'points'))),
      g.status !== 'open' && h('div', { cls: 'netbar', role: 'status' }, N.TROUBLE[g.status] || bi('Megszakadt a kapcsolat, újra próbálom…', 'Connection lost, trying again…')),
      clock(v), h('div', { cls: 'q-main' }, main.filter(Boolean))));
    fit();
    if (!fresh) window.scrollTo(0, y);
    if (typing || (fresh && v.phase === 'ask')) document.getElementById('typed')?.focus();
  }

  /* ---------- indulás ---------- */
  (async () => {
    try { sets = (await S.get(KEY + 'sets')) || []; } catch (e) { console.warn(e); toast(bi('A böngésző nem enged menteni, a kérdéseid csak a lap bezárásáig maradnak meg.', 'The browser does not allow saving. Your questions will be lost when you close the page.')); }
    addBuiltin();
    const code = N.cleanCode(params.get('szoba'));
    if (code.length === 5) {
      if (otherGame(code)) return;
      const last = local.get(KEY + 'join');
      if (last?.code === code) joinRoom(code, last.name); else joinScreen(code);
    } else if (!await restore()) home();
  })();
})();
