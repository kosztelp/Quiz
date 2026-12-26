/* Kérdések: ellenőrzés, importálás, és a játékhoz való összekeverés. Nincs benne képernyő. */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const F = node ? require('../../js/family.js') : root.MV.family;
  const S = node ? require('../../timeline/js/store.js') : root.MV.store;

  const bi = node ? require('../../js/bi.js') : root.MV.bi;

  const CATS = { csaladi: bi('Családi', 'Family'), muveltseg: bi('Műveltségi', 'General knowledge'), kep: bi('Ki van a képen?', 'Who is in the picture?') };
  const PERSON_TEXT = 'Ki van a képen?', PERSON_EN = 'Who is in the picture?';
  const str = (v, max) => String(v ?? '').trim().slice(0, max);
  const list = (v, n) => (Array.isArray(v) ? v : []).map(x => str(x, 80)).filter(Boolean).slice(0, n);

  /* Az angol változat (en, noteEn) nem kötelező, és csak akkor marad meg, ha eltér a magyartól. */
  const english = (en, hu, max) => { const t = str(en, max); return t && t !== hu ? t : ''; };

  /* Három fajta kérdés van:
     choice – 2–4 lehetőség, legalább egy jó; text – beírós; person – fénykép és név.
     Hibás kérdésre null. A név nélküli fénykép megmarad, de nem játszható, amíg nincs neve. */
  function cleanItem(c) {
    if (!c || typeof c !== 'object') return null;
    const q = { id: S.uid(), type: c.type, cat: Object.hasOwn(CATS, c.cat) ? c.cat : 'csaladi', text: str(c.text, 240), note: str(c.note, 300) };
    const en = english(c.en, q.text, 240), noteEn = english(c.noteEn, q.note, 300);
    if (en) q.en = en;
    if (noteEn) q.noteEn = noteEn;
    if (F.who(c.by)) q.by = F.who(c.by);
    if (S.isImg(c.img)) q.img = c.img;
    if (S.isImg(c.noteImg)) q.noteImg = c.noteImg; // csak a megoldásnál, a nagy képernyőn látszik
    if (c.last === true) q.last = true;
    if (c.type === 'person') {
      if (!q.img) return null;
      return { ...q, cat: 'kep', text: q.text || PERSON_TEXT, ...(!q.text || q.text === PERSON_TEXT ? { en: PERSON_EN } : {}), name: str(c.name, 80), wrong: list(c.wrong, 3) };
    }
    if (!q.text) return null;
    if (c.type === 'choice') {
      q.options = (Array.isArray(c.options) ? c.options : []).map(o => { const text = str(o?.text, 80), e = english(o?.en, text, 80); return { text, ...(e ? { en: e } : {}), ok: !!o?.ok }; }).filter(o => o.text).slice(0, 4);
      return q.options.length >= 2 && q.options.some(o => o.ok) ? q : null;
    }
    if (c.type === 'text') {
      q.accept = list(c.accept, 12);
      return q.accept.length ? q : null;
    }
    return null;
  }
  const playable = q => q.type !== 'person' || !!q.name;

  function parseSetFile(text) {
    let d;
    try { d = JSON.parse(text); } catch { throw new Error(bi('Ez a fájl nem kérdéssor: nem olvasható a tartalma.', 'This file is not a question set: it cannot be read.')); }
    if (!d || !Array.isArray(d.items)) throw new Error(bi('Ez a fájl nem kérdéssor: nincsenek benne kérdések.', 'This file is not a question set: it has no questions.'));
    const items = d.items.map(cleanItem).filter(Boolean);
    if (!items.length) throw new Error(bi('A fájlban nincs egyetlen érvényes kérdés sem.', 'There are no valid questions in this file.'));
    return { id: S.uid(), name: str(d.name, 60) || 'Importált kérdéssor', items, dropped: d.items.length - items.length };
  }
  const setFile = d => JSON.stringify({ app: 'csaladi-kviz', v: 1, name: d.name, items: d.items.map(({ id, ...q }) => q) }, null, 1);

  /* Soronként: kérdés; jó válasz; rossz; rossz; rossz. Ha csak jó válasz van, beírós kérdés lesz. */
  function parseLines(text, cat, by) {
    const items = [], bad = [];
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim()) continue;
      const [q, ...a] = line.split(line.includes('\t') ? '\t' : ';').map(x => x.trim().replace(/^"(.*)"$/, '$1')).filter(Boolean);
      const item = a.length > 4 ? null : cleanItem(a.length > 1
        ? { type: 'choice', cat, by, text: q, options: a.map((t, i) => ({ text: t, ok: i === 0 })) }
        : { type: 'text', cat, by, text: q, accept: a });
      if (item) items.push(item); else bad.push(line.trim());
    }
    return { items, bad };
  }

  /* Ékezet, kis- és nagybetű, írásjel ne számítson a beírt válasznál. */
  const norm = s => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

  function shuffle(a, rng) {
    a = a.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  /* Mely kérdések kerülnek játékba. teams: csapatonként a tagok nevei.
     fair: minden csapattól ugyanannyi saját kérdés jön, így mindenki ugyanannyiszor pihen.
     Ha valamelyik csapatban nincs kérdésíró, ez nem lehetséges, ilyenkor minden kérdés jöhet. */
  function pick(items, opt = {}) {
    /* A „last” jelű kérdés mindig bekerül, és keverésnél is a játék végére marad. */
    const end = items.filter(q => q.last && playable(q)).slice(-1);
    if (!end.length) return pickRest(items, opt);
    const rest = items.filter(q => q !== end[0]);
    return [...(opt.count === 1 ? [] : pickRest(rest, { ...opt, count: opt.count ? opt.count - 1 : 0 })), ...end];
  }
  function pickRest(items, { count = 0, mix = true, fair = true, teams = [], rng = Math.random } = {}) {
    const own = q => teams.findIndex(t => q.by && t.includes(q.by));
    let src = items.filter(q => playable(q) && (teams.length !== 1 || own(q) < 0));
    if (mix) src = shuffle(src, rng);
    const limit = count || src.length;
    const groups = teams.map((_, i) => src.filter(q => own(q) === i));
    const k = groups.length > 1 && fair ? Math.min(Math.floor(limit / teams.length), ...groups.map(g => g.length)) : 0;
    if (!k) return src.slice(0, limit);
    const free = src.filter(q => own(q) < 0).slice(0, limit - k * teams.length);
    if (!mix) { const keep = new Set([...free, ...groups.flatMap(g => g.slice(0, k))]); return src.filter(q => keep.has(q)); }
    /* Körönként minden csapattól egy: így senki sem pihen háromszor egymás után. */
    const out = [];
    for (let i = 0; i < k; i++) out.push(...shuffle(groups.map(g => g[i]), rng));
    for (const q of free) out.splice(Math.floor(rng() * (out.length + 1)), 0, q);
    return out;
  }

  /* Játékra kész kérdések. A fényképekhez a család és a többi feltöltött kép neveiből kerülnek a rossz válaszok. */
  function prepare(items, opt = {}) {
    const rng = opt.rng || Math.random;
    const pool = items.filter(playable);
    const names = [...new Map(pool.filter(q => q.type === 'person').map(q => [norm(q.name), q.name])).values()];
    return pick(items, opt).map(q => {
      const base = { id: S.uid(), cat: q.cat, text: q.text, en: q.en || '', note: q.note || '', noteEn: q.noteEn || '', by: q.by || '', ...(q.img ? { img: q.img } : {}), ...(q.noteImg ? { noteImg: q.noteImg } : {}) };
      if (q.type === 'text') return { ...base, type: 'text', accept: q.accept };
      let options = q.options;
      if (q.type === 'person') {
        const used = new Set([norm(q.name)]), wrong = [];
        for (const w of [...(q.wrong || []), ...shuffle(F.who(q.name) ? [...F.FAMILY, ...names] : names, rng)]) {
          if (wrong.length < 3 && !used.has(norm(w))) { used.add(norm(w)); wrong.push(w); }
        }
        if (!wrong.length) return { ...base, type: 'text', accept: [q.name] };
        options = [{ text: q.name, ok: true }, ...wrong.map(text => ({ text, ok: false }))];
      }
      const yesNo = options.length === 2 && norm(options[0].text) === 'igaz' && norm(options[1].text) === 'hamis';
      return { ...base, type: 'choice', options: yesNo ? options : shuffle(options, rng) };
    });
  }

  const api = { CATS, PERSON_TEXT, cleanItem, playable, parseSetFile, setFile, parseLines, norm, pick, prepare };
  if (node) module.exports = api; else root.MV.questions = api;
})(typeof window !== 'undefined' ? window : globalThis);
