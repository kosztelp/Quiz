/* A család tagjai és a csapatok közös részei. Minden játék ezt használja. */
(function (root) {
  'use strict';
  const FAMILY = ['Milán', 'Fanni', 'H. Laci', 'Ibolya', 'Juli', 'Blanka', 'Janis', 'A. Laci', 'Ágota', 'Zsolti', 'Anita', 'Peti', 'Zsuzsi', 'Papa'];
  const KEY = 'family.teams';
  const bi = typeof module !== 'undefined' && module.exports ? require('./bi.js') : root.MV.bi;
  const norm = s => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

  /* A listában szereplő név, bárhogy írták („h laci” → „H. Laci”); ismeretlenre üres. */
  const who = s => FAMILY.find(n => norm(n) === norm(s)) || '';
  const members = list => [...new Set((Array.isArray(list) ? list : []).map(who).filter(Boolean))];
  const wrote = (team, by) => !!by && (team.members || []).includes(by);
  /* Telefon nélküli vagy épp nem elérhető csapat ugyanezzel a névvel: a belépő telefon ezt viszi tovább. */
  const sameName = (teams, name, free) => teams.find(t => t.name && norm(t.name) === norm(name) && free(t));

  const load = () => { try { return (JSON.parse(localStorage.getItem(KEY)) || []).map(t => ({ name: String(t.name || '').slice(0, 16), members: members(t.members) })); } catch { return []; } };
  const save = teams => { try { localStorage.setItem(KEY, JSON.stringify(teams.map(t => ({ name: t.name, members: t.members || [] })))); } catch (e) { console.warn(e); } };

  /* Névválasztó egy csapathoz. Aki már másik csapatban van, az nem választható. */
  function picker(h, teams, team, change) {
    const taken = n => teams.find(t => t !== team && (t.members || []).includes(n));
    return h('div', { cls: 'members', role: 'group', 'aria-label': bi(`Tagok: ${team.name || 'csapat'}`, 'Members') }, FAMILY.map(n => {
      const on = team.members.includes(n), other = taken(n);
      return h('button', { type: 'button', cls: 'member' + (on ? ' on' : ''), 'aria-pressed': String(on), disabled: !!other, onclick: () => {
        team.members = on ? team.members.filter(x => x !== n) : [...team.members, n]; change();
      } }, n);
    }));
  }
  const author = (h, id, value, onchange) => h('select', { id, onchange: e => onchange(e.target.value) },
    h('option', { value: '' }, bi('Nincs megadva', 'Not set')), FAMILY.map(n => h('option', { value: n, selected: n === value }, n)));

  const api = { FAMILY, who, members, wrote, sameName, load, save, picker, author };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (root.MV = root.MV || {}).family = api;
})(typeof window !== 'undefined' ? window : globalThis);
