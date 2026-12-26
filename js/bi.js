/* Kétnyelvű szövegek: bi('Vissza', 'Back') egyetlen szöveg, a képernyőn magyarul és alatta/mellette kisebben angolul.
   Ahol nem fér el külön elem (tipp a mezőben, legördülő lista), ott „Vissza / Back” lesz belőle. */
(function (root) {
  'use strict';
  const SEP = '\u0001';
  const bi = (hu, en) => en && en !== hu ? hu + SEP + en : hu;
  bi.SEP = SEP;
  bi.flat = s => String(s).replaceAll(SEP, ' / ');
  bi.hu = s => String(s).split(SEP)[0];
  bi.nodes = s => {
    const [hu, ...en] = String(s).split(SEP);
    if (!en.length) return [hu];
    const el = document.createElement('span');
    el.className = 'en'; el.lang = 'en'; el.textContent = en.join(' ');
    return [hu, el];
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = bi;
  else (root.MV = root.MV || {}).bi = bi;
})(typeof window !== 'undefined' ? window : globalThis);
