/* Kvízszabályok és pontozás. Tiszta logika: az időt kívülről kapja (now, ezredmásodperc). */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const { wrote } = node ? require('../../js/family.js') : root.MV.family;
  const { norm } = node ? require('./questions.js') : root.MV.questions;

  const READ_MS = 5000;    // ennyi ideig látszik csak a kérdés, a válaszok nélkül
  const GRACE_MS = 600;    // ennyi hálózati késést még elnézünk
  const MAX_POINTS = 1000; // jó válasz legfeljebb ennyit ér; gyorsasági pontnál legalább a felét

  /* players: [{id, name, color, key, members}] – akinek nincs key, annak nincs telefonja. seconds: 0 = nincs időkorlát. */
  function create({ players, questions, seconds = 20, speed = true }, now) {
    if (!players.length) throw new Error('Legalább egy játékos kell.');
    if (!questions.length) throw new Error('Nincs kérdés.');
    const s = { players: players.map(p => ({ ...p, score: 0 })), questions, seconds, speed: speed && seconds > 0, i: 0 };
    ready(s, now);
    return s;
  }
  function ready(s, now) { s.phase = 'ready'; s.startedAt = now; s.endsAt = now + READ_MS; s.answers = {}; }
  const question = s => s.questions[s.i];

  /* A kérdés írójának csapata pihen: nem válaszolhat, és pontot sem kap. */
  const resting = s => s.players.filter(p => wrote(p, question(s).by)).map(p => p.id);

  function correct(q, v) {
    if (q.type === 'choice') return !!q.options[v]?.ok;
    return q.accept.some(a => norm(a) === norm(v));
  }
  function points(s, a) {
    if (!a.ok) return 0;
    if (!s.speed) return MAX_POINTS;
    if (a.ms === null) return MAX_POINTS * 0.75; // telefon nélkül nincs mért idő
    return Math.round(MAX_POINTS * (1 - Math.min(1, a.ms / (s.seconds * 1000)) / 2));
  }
  function grade(s, pid, ok) {
    const p = s.players.find(x => x.id === pid);
    const a = s.answers[pid] || (s.answers[pid] = { v: null, ms: null, points: 0 });
    p.score -= a.points;
    a.ok = ok; a.points = points(s, a);
    p.score += a.points;
  }

  /* true, ha a lépés szabályos volt; különben az állás nem változik. */
  function act(s, a, now) {
    const q = question(s);
    switch (a.type) {
      case 'answer': {
        if (s.phase !== 'ask' || !s.players.some(p => p.id === a.pid) || s.answers[a.pid] || resting(s).includes(a.pid)) return false;
        if (s.endsAt !== null && now > s.endsAt + GRACE_MS) return false;
        const v = q.type === 'choice' ? a.v : String(a.v ?? '').trim().slice(0, 80);
        if (q.type === 'choice' ? !Number.isInteger(v) || !q.options[v] : !v) return false;
        s.answers[a.pid] = { v, ms: Math.max(0, now - s.startedAt), points: 0 };
        return true;
      }
      /* A játékvezető dönt: telefon nélküli játékosnál, vagy ha egy beírt választ mégis elfogad. */
      case 'mark': {
        const p = s.players.find(x => x.id === a.pid);
        if (s.phase !== 'reveal' || !p || resting(s).includes(a.pid) || (p.key && (q.type !== 'text' || !s.answers[a.pid]))) return false;
        grade(s, a.pid, !!a.ok);
        return true;
      }
      case 'next':
        if (s.phase === 'ready') {
          s.phase = 'ask'; s.startedAt = now; s.endsAt = s.seconds ? now + s.seconds * 1000 : null;
        } else if (s.phase === 'ask') {
          s.phase = 'reveal'; s.endsAt = null;
          for (const [pid, x] of Object.entries(s.answers)) grade(s, pid, correct(q, x.v));
        } else if (s.phase === 'reveal') s.phase = s.i === s.questions.length - 1 ? 'over' : 'scores';
        else if (s.phase === 'scores') { s.i++; ready(s, now); } else return false;
        return true;
      default: return false;
    }
  }

  /* Újratöltés után a félbemaradt kérdés elölről indul. */
  function resume(s, now) { if (s.phase === 'ready' || s.phase === 'ask') ready(s, now); }

  /* Holtversenynél azonos helyezés: 1, 1, 3. */
  function ranking(s) {
    const r = s.players.map(({ id, name, color, score, members = [] }) => ({ id, name, color, score, members, gained: s.answers[id]?.points || 0 })).sort((a, b) => b.score - a.score);
    r.forEach((p, i) => { p.rank = i && r[i - 1].score === p.score ? r[i - 1].rank : i + 1; });
    return r;
  }

  /* Amit a képernyők megkapnak. A megoldás csak felfedés után van benne. */
  function view(s, now, pid = null) {
    const q = question(s), done = s.phase !== 'ready' && s.phase !== 'ask', mine = pid && s.answers[pid];
    const v = {
      phase: s.phase, i: s.i, n: s.questions.length, total: s.phase === 'ask' ? s.seconds * 1000 : READ_MS,
      left: s.endsAt === null ? null : Math.max(0, s.endsAt - now),
      q: { id: q.id, cat: q.cat, type: q.type, text: q.text, en: q.en || '', hasImg: !!q.img },
      answered: Object.keys(s.answers).length, players: ranking(s), me: pid, resting: resting(s),
      mine: mine ? { v: mine.v, ...(done ? { ok: mine.ok, points: mine.points } : {}) } : null,
    };
    if (q.type === 'choice' && s.phase !== 'ready') { v.q.options = q.options.map(o => o.text); v.q.optionsEn = q.options.map(o => o.en || ''); }
    if (done) {
      v.solution = {
        note: q.note, noteEn: q.noteEn || '', by: q.by || '',
        text: q.type === 'choice' ? q.options.filter(o => o.ok).map(o => o.text).join(', ') : q.accept[0],
        ok: q.type === 'choice' ? q.options.map(o => o.ok) : null,
        counts: q.type === 'choice' ? q.options.map((_, i) => Object.values(s.answers).filter(a => a.v === i).length) : null,
      };
    }
    return v;
  }

  const api = { create, act, view, resume, question, resting, READ_MS, GRACE_MS };
  if (node) module.exports = api; else root.MV.quiz = api;
})(typeof window !== 'undefined' ? window : globalThis);
