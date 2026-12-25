/* Játékszabályok. Tiszta logika: nincs benne se képernyő, se hálózat. */
(function (root) {
  'use strict';
  const { wrote } = typeof module !== 'undefined' && module.exports ? require('../../js/family.js') : root.MV.family;
  const MAX_TOKENS = 5;

  function shuffle(list, rng) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  /* Jó helyen van-e az évszám az adott résben? Azonos évnél mindkét oldal jó. */
  function fits(cards, gap, year) {
    return (gap === 0 || cards[gap - 1].year <= year) &&
      (gap === cards.length || cards[gap].year >= year);
  }

  function insertSorted(cards, card) {
    let i = 0;
    while (i < cards.length && cards[i].year <= card.year) i++;
    cards.splice(i, 0, card);
  }

  function create({ players, cards, target = 10, tokens = 2, rng = Math.random }) {
    if (!players.length) throw new Error('Legalább egy játékos kell.');
    if (cards.length < players.length + 1) throw new Error('Kevés a kártya ennyi játékoshoz.');
    const deck = shuffle(cards, rng);
    const s = {
      players: players.map(p => ({ id: p.id, name: p.name, color: p.color, members: p.members || [], tokens, cards: [deck.pop()] })),
      target, tokensOn: tokens > 0,
      current: null, deck,
      turn: 0, phase: 'place',
      placement: null, guess: null, challenges: [], passes: [],
      result: null, winners: null,
    };
    const first = nextTurn(s, 0);
    if (first < 0) throw new Error('Minden kártyát a saját csapat írt.');
    s.turn = first; s.current = draw(s, first);
    return s;
  }

  /* Egy csapat sosem kap olyan eseményt, amelyet a saját tagja írt. */
  const canDraw = (s, i) => s.deck.some(c => !wrote(s.players[i], c.by));
  function draw(s, i) {
    const at = s.deck.findLastIndex(c => !wrote(s.players[i], c.by));
    return at < 0 ? null : s.deck.splice(at, 1)[0];
  }
  /* Ki jön, from-tól kezdve; akinek már nem jut kártya, kimarad. -1, ha senkinek sem jut. */
  function nextTurn(s, from) {
    for (let k = 0; k < s.players.length; k++) { const i = (from + k) % s.players.length; if (canDraw(s, i)) return i; }
    return -1;
  }
  const ended = s => s.players.some(p => p.cards.length >= s.target) || nextTurn(s, s.turn + 1) < 0;

  const active = s => s.players[s.turn];
  const byId = (s, pid) => s.players.find(p => p.id === pid);

  /* Akiknek még dönteniük kell, hogy vitatják-e a lerakást. */
  function undecided(s) {
    if (s.phase !== 'challenge') return [];
    const taken = 1 + s.challenges.length;
    if (taken >= active(s).cards.length + 1) return [];
    return s.players.filter(p => p.id !== active(s).id && p.tokens > 0 && !wrote(p, s.current.by) &&
      !s.passes.includes(p.id) && !s.challenges.some(c => c.pid === p.id));
  }

  function resolve(s) {
    const me = active(s), card = s.current;
    const ok = fits(me.cards, s.placement, card.year);
    const thief = ok ? null : s.challenges.find(c => fits(me.cards, c.gap, card.year));
    const exact = s.guess !== null && s.guess === card.year;
    if (exact) me.tokens = Math.min(MAX_TOKENS, me.tokens + 1);
    if (ok) me.cards.splice(s.placement, 0, card);
    else if (thief) insertSorted(byId(s, thief.pid).cards, card);
    s.result = { ok, exact, stolenBy: thief ? thief.pid : null };
    s.phase = 'reveal';
  }

  function finish(s) {
    const best = Math.max(...s.players.map(p => p.cards.length));
    s.winners = s.players.filter(p => p.cards.length === best).map(p => p.id);
    s.phase = 'over';
    s.current = null;
  }

  const validGap = (s, g) => Number.isInteger(g) && g >= 0 && g <= active(s).cards.length;

  /* Egy lépés végrehajtása. true, ha szabályos volt; különben az állás nem változik. */
  function act(s, a) {
    const isActive = active(s).id === a.pid;
    switch (a.type) {
      case 'place':
        if (s.phase !== 'place' || !isActive || !validGap(s, a.gap)) return false;
        s.placement = a.gap;
        s.guess = s.tokensOn && Number.isInteger(a.guess) ? a.guess : null;
        s.phase = 'challenge';
        if (!undecided(s).length) resolve(s);
        return true;
      case 'skip':
        if (s.phase !== 'place' || !isActive || active(s).tokens < 1 || !canDraw(s, s.turn)) return false;
        active(s).tokens--;
        s.current = draw(s, s.turn);
        return true;
      case 'challenge':
        if (!undecided(s).some(p => p.id === a.pid) || !validGap(s, a.gap)) return false;
        if (a.gap === s.placement || s.challenges.some(c => c.gap === a.gap)) return false;
        byId(s, a.pid).tokens--;
        s.challenges.push({ pid: a.pid, gap: a.gap });
        if (!undecided(s).length) resolve(s);
        return true;
      case 'pass':
        if (!undecided(s).some(p => p.id === a.pid)) return false;
        s.passes.push(a.pid);
        if (!undecided(s).length) resolve(s);
        return true;
      case 'reveal':
        if (s.phase !== 'challenge') return false;
        resolve(s);
        return true;
      case 'next':
        if (s.phase !== 'reveal') return false;
        if (ended(s)) { finish(s); return true; }
        s.turn = nextTurn(s, s.turn + 1);
        s.current = draw(s, s.turn);
        s.placement = null; s.guess = null; s.challenges = []; s.passes = []; s.result = null;
        s.phase = 'place';
        return true;
      default:
        return false;
    }
  }

  /* Amit a képernyők megkapnak: az évszám csak felfedés után van benne, kép helyett csak jelzés. */
  function view(s) {
    const strip = (c, secret) => {
      const v = { id: c.id, text: c.text, hasImg: !!c.img };
      if (!secret) { v.year = c.year; v.note = c.note || ''; v.by = c.by || ''; }
      return v;
    };
    return {
      players: s.players.map(p => ({ id: p.id, name: p.name, color: p.color, tokens: p.tokens, cards: p.cards.map(c => strip(c)) })),
      target: s.target, tokensOn: s.tokensOn, turn: s.turn, phase: s.phase,
      current: s.current && strip(s.current, s.phase !== 'reveal'),
      left: s.deck.length, canSkip: canDraw(s, s.turn), next: s.phase === 'over' || ended(s) ? null : s.players[nextTurn(s, s.turn + 1)].name, placement: s.placement,
      guess: s.phase === 'reveal' ? s.guess : null,
      challenges: s.challenges.slice(), undecided: undecided(s).map(p => p.id),
      result: s.result, winners: s.winners,
    };
  }

  const api = { create, act, view, fits, undecided, shuffle, MAX_TOKENS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (root.MV = root.MV || {}).engine = api;
})(typeof window !== 'undefined' ? window : globalThis);
