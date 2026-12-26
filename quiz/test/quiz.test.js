const test = require('node:test');
const assert = require('node:assert/strict');
const Q = require('../js/questions.js');
const E = require('../js/engine.js');

const IMG = 'data:image/png;base64,AAAA';
const person = (name, wrong) => ({ type: 'person', name, img: IMG, wrong });
const choice = { id: 'q1', type: 'choice', cat: 'csaladi', text: 'K', note: '', options: [{ text: 'a', ok: false }, { text: 'b', ok: true }] };
const typed = { id: 'q2', type: 'text', cat: 'csaladi', text: 'K2', note: 'n', accept: ['Kovács Ödön', 'Papa'] };
const people = [{ id: 'a', name: 'A', key: 'x' }, { id: 'b', name: 'B', key: 'y' }, { id: 'c', name: 'C', key: null }];
const game = (questions, o = {}) => { const s = E.create({ players: people, questions, seconds: 20, ...o }, 0); E.act(s, { type: 'next' }, 0); return s; };

test('hibás kérdés kimarad, név nélküli kép megmarad, de nem játszható', () => {
  assert.equal(Q.cleanItem({ type: 'choice', text: 'x', options: [{ text: 'a' }, { text: 'b' }] }), null);
  assert.equal(Q.cleanItem({ type: 'text', text: 'x', accept: [' '] }), null);
  assert.equal(Q.cleanItem({ type: 'person', name: 'x', img: 'http://rossz' }), null);
  const p = Q.cleanItem(person(''));
  assert.equal(Q.playable(p), false);
  assert.equal(Q.prepare([p]).length, 0);
});
test('tömeges beillesztés', () => {
  const { items, bad } = Q.parseLines('Mi?; jó; rossz; rossz2\nHány?\t12\n\ncsak kérdés', 'muveltseg');
  assert.deepEqual(items.map(i => [i.type, i.cat]), [['choice', 'muveltseg'], ['text', 'muveltseg']]);
  assert.deepEqual(items[0].options.map(o => o.ok), [true, false, false]);
  assert.deepEqual(bad, ['csak kérdés']);
});
test('fájlba mentés és visszatöltés', () => {
  const items = [choice, typed, person('Anna')].map(Q.cleanItem);
  const back = Q.parseSetFile(Q.setFile({ name: 'N', items }));
  assert.equal(back.name, 'N'); assert.equal(back.dropped, 0);
  assert.deepEqual(back.items.map(({ id, ...q }) => q), items.map(({ id, ...q }) => q));
  assert.throws(() => Q.parseSetFile('{"cards":[]}'));
});
test('fényképhez a többi névből lesz rossz válasz, ismétlés nélkül', () => {
  const items = [person('Anna'), person('anna'), person('Béla'), person('Cili', ['Saját'])].map(Q.cleanItem);
  for (const q of Q.prepare(items)) {
    assert.equal(q.type, 'choice');
    assert.equal(q.options.filter(o => o.ok).length, 1);
    const n = q.options.map(o => Q.norm(o.text));
    assert.equal(new Set(n).size, n.length);
  }
  assert.ok(Q.prepare(items, { mix: false })[3].options.some(o => o.text === 'Saját'));
  assert.equal(Q.prepare([Q.cleanItem(person('Anna'))])[0].type, 'text');
});
test('igaz–hamis sorrendje nem keveredik, darabszám korlátozható', () => {
  const yn = Q.cleanItem({ type: 'choice', text: 'x', options: [{ text: 'Igaz' }, { text: 'Hamis', ok: true }] });
  for (let i = 0; i < 20; i++) assert.equal(Q.prepare([yn])[0].options[0].text, 'Igaz');
  assert.equal(Q.prepare([yn, yn, yn], { count: 2 }).length, 2);
});
test('gyorsabb jó válasz többet ér, rossz nullát', () => {
  const s = game([choice]);
  assert.ok(E.act(s, { type: 'answer', pid: 'a', v: 1 }, 2000));
  assert.ok(E.act(s, { type: 'answer', pid: 'b', v: 0 }, 1000));
  assert.ok(!E.act(s, { type: 'answer', pid: 'b', v: 1 }, 1500), 'nem módosítható');
  E.act(s, { type: 'next' }, 3000);
  assert.deepEqual(s.players.map(p => p.score), [950, 0, 0]);
});
test('lejárt idő és érvénytelen válasz nem számít', () => {
  const s = game([choice]);
  for (const v of [7, -1, '1', null]) assert.ok(!E.act(s, { type: 'answer', pid: 'a', v }, 10));
  assert.ok(!E.act(s, { type: 'answer', pid: 'a', v: 1 }, 21000));
  const free = game([choice], { seconds: 0 });
  assert.ok(E.act(free, { type: 'answer', pid: 'a', v: 1 }, 9e6));
  E.act(free, { type: 'next' }, 9e6);
  assert.equal(free.players[0].score, 1000);
});
test('beírós válasz ékezet nélkül is jó, a játékvezető felülbírálhat', () => {
  const s = game([typed]);
  E.act(s, { type: 'answer', pid: 'a', v: ' kovacs  odon.' }, 0);
  E.act(s, { type: 'answer', pid: 'b', v: 'Nagyapa' }, 0);
  E.act(s, { type: 'next' }, 0);
  assert.deepEqual(s.players.map(p => p.score), [1000, 0, 0]);
  E.act(s, { type: 'mark', pid: 'b', ok: true }, 0);
  E.act(s, { type: 'mark', pid: 'c', ok: true }, 0);
  assert.deepEqual(s.players.map(p => p.score), [1000, 1000, 750]);
  E.act(s, { type: 'mark', pid: 'c', ok: false }, 0);
  assert.equal(s.players[2].score, 0);
});
test('telefonos játékos feleletválasztós pontja nem írható át', () => {
  const s = game([choice]); E.act(s, { type: 'next' }, 0);
  assert.ok(!E.act(s, { type: 'mark', pid: 'a', ok: true }, 0));
});
test('a megoldás nem szivárog ki felfedés előtt', () => {
  const s = game([typed, choice]);
  E.act(s, { type: 'answer', pid: 'a', v: 'papa' }, 0);
  assert.ok(!JSON.stringify(E.view(s, 0, 'b')).match(/Papa|papa|Ödön|solution|key/));
  for (let i = 0; i < 3; i++) E.act(s, { type: 'next' }, 0);
  assert.equal(s.phase, 'ready');
  assert.equal(E.view(s, 0).q.options, undefined);
  E.act(s, { type: 'next' }, 0);
  assert.ok(!JSON.stringify(E.view(s, 0, 'b')).includes('"ok"'));
  E.act(s, { type: 'next' }, 0); E.act(s, { type: 'next' }, 0);
  assert.equal(s.phase, 'over');
});
test('holtverseny azonos helyezés', () => {
  const s = game([choice]);
  s.players[0].score = 5; s.players[1].score = 5; s.players[2].score = 1;
  assert.deepEqual(E.view(s, 0).players.map(p => p.rank), [1, 1, 3]);
});

/* ---------- csapatok ---------- */
const F = require('../../js/family.js');
const by = (name, n) => Array.from({ length: n }, (_, i) => Q.cleanItem({ type: 'text', text: name + i, accept: ['x'], by: name }));

test('név felismerése írásmódtól függetlenül, a két Laci külön marad', () => {
  assert.equal(F.who('h laci'), 'H. Laci'); assert.equal(F.who('A.LACI'), 'A. Laci');
  assert.equal(F.who('agota'), 'Ágota'); assert.equal(F.who('Laci'), ''); assert.equal(F.FAMILY.length, 14);
  assert.equal(Q.cleanItem({ type: 'text', text: 'k', accept: ['v'], by: 'juli' }).by, 'Juli');
});
test('az író csapata pihen: nem válaszolhat és pontot sem kaphat', () => {
  const s = E.create({ players: [{ id: 'a', name: 'A', key: null, members: ['Juli'] }, { id: 'b', name: 'B', key: 'y', members: ['Papa'] }], questions: [{ ...typed, by: 'Juli' }], seconds: 20 }, 0);
  E.act(s, { type: 'next' }, 0);
  assert.ok(!E.act(s, { type: 'answer', pid: 'a', v: 'papa' }, 0));
  assert.ok(E.act(s, { type: 'answer', pid: 'b', v: 'papa' }, 0));
  assert.deepEqual(E.view(s, 0, 'a').resting, ['a']);
  assert.ok(!JSON.stringify(E.view(s, 0, 'b').q).includes('Juli'));
  E.act(s, { type: 'next' }, 0);
  assert.ok(!E.act(s, { type: 'mark', pid: 'a', ok: true }, 0));
  assert.equal(E.view(s, 0).solution.by, 'Juli');
});
test('minden csapat ugyanannyit pihen, és senki sem háromszor egymás után', () => {
  const teams = [['Juli', 'Peti'], ['Milán', 'Papa'], ['Fanni']], items = [...by('Juli', 5), ...by('Peti', 4), ...by('Milán', 7), ...by('Fanni', 6), ...by('Anita', 2)];
  const owner = q => teams.findIndex(t => t.includes(q.by));
  for (let n = 0; n < 50; n++) {
    const p = Q.pick(items, { teams }), o = p.map(owner);
    assert.deepEqual([0, 1, 2].map(i => o.filter(x => x === i).length), [6, 6, 6]);
    assert.equal(p.length, 20); assert.equal(new Set(p).size, 20);
    assert.ok(!o.some((x, i) => x >= 0 && x === o[i + 1] && x === o[i + 2]));
  }
  assert.equal(Q.pick(items, { teams, count: 10 }).length, 10);
  assert.equal(Q.pick(items, { teams, fair: false }).length, 24);
  assert.equal(Q.pick(items, { teams: [...teams, ['Zsuzsi']] }).length, 24, 'író nélküli csapatnál minden kérdés jöhet');
  assert.equal(Q.pick(items, { teams: [['Juli']] }).filter(q => q.by === 'Juli').length, 0);
});
test('családtag képéhez a család neveiből jönnek a rossz válaszok', () => {
  const [q] = Q.prepare([Q.cleanItem(person('Papa'))]);
  assert.equal(q.options.length, 4); assert.ok(q.options.every(o => F.FAMILY.includes(o.text)));
});

test('a „last” kérdés mindig utolsó, kevés kérdésnél is bekerül', () => {
  const items = [{ ...choice, last: true }, ...Array.from({ length: 12 }, (_, i) => ({ ...choice, text: 'K' + i, by: i % 2 ? 'Juli' : 'Papa' }))].map(Q.cleanItem);
  assert.equal(Q.parseSetFile(Q.setFile({ name: 'x', items })).items[0].last, true);
  for (const o of [{}, { mix: false }, { count: 5 }, { count: 1 }, { teams: [['Juli'], ['Papa']], count: 5 }]) for (let i = 0; i < 20; i++) {
    const p = Q.pick(items, o);
    assert.equal(p.length, o.count || 13);
    assert.equal(p.at(-1).last, true);
    assert.equal(p.filter(q => q.last).length, 1);
  }
});
