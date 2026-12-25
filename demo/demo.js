/* Csak a demó ágon: jelzés a képernyőn, és kész csapatok az első indításhoz. */
(function () {
  'use strict';
  const seed = (k, v) => { try { if (localStorage.getItem(k) === null) localStorage.setItem(k, JSON.stringify(v)); } catch (e) { console.warn(e); } };
  seed('demo.family.teams', [
    { name: 'Szaloncukrok', members: ['Milán', 'Fanni', 'H. Laci', 'Ibolya', 'Papa'] },
    { name: 'Bejglik', members: ['Juli', 'Janis', 'A. Laci', 'Ágota', 'Zsolti'] },
    { name: 'Rénszarvasok', members: ['Blanka', 'Peti', 'Anita', 'Zsuzsi'] },
  ]);
  seed('demo.mv.prefs', { deckIds: ['demo'], target: 3, tokens: 2 });
  const el = document.createElement('div');
  el.textContent = 'DEMÓ · kitalált adatok';
  el.style.cssText = 'position:fixed;left:0;bottom:0;z-index:9;pointer-events:none;background:#12493b;color:#fff;font:700 12px/1.5 Gabarito,sans-serif;padding:1px 12px;border-radius:0 8px 0 0';
  document.body.append(el);
})();
