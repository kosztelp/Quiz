# Családi karácsony

Három játék a böngészőben, közös kezdőlappal:

- **Kvíz** (`quiz/`): családi és műveltségi kérdések. A kérdés a nagy képernyőn látszik, a válasz a telefonokról jön.
- **Ki van a képen?** (`quiz/?mod=kep`): ugyanaz a kvíz, csak fényképekkel. A képek a sima kvízbe is bekeverhetők a „Ki van a képen?” témakörrel.
- **Mikor volt?** (`timeline/`): idővonalas játék saját eseményekkel, a [kosztelp/timeline](https://github.com/kosztelp/timeline) másolata.

## Kérdések feltöltése

Kvíz → **Kérdések és képek** → **Új kérdéssor**.

| Mit | Hogyan |
| --- | --- |
| Sok fénykép | „Sok fénykép feltöltése”. A fájlnév lesz a név: `Nagyi.jpg` → Nagyi. A rossz válaszok a többi feltöltött névből jönnek. |
| Sok kérdés | „Kérdések beillesztése”, soronként: `kérdés; jó válasz; rossz; rossz; rossz`. Csak jó válasszal beírós kérdés lesz. Excelből is másolható. |
| Egyesével | Feleletválasztós, igaz–hamis, beírós vagy „Ki van a képen?”, bármelyikhez tehető kép. |

Családi események: Mikor volt? → **Paklik és szerkesztő** → **Családi események**. Soronként: `1998; Megszületett Anna`.

**A feltöltött kérdések és képek csak abban a böngészőben vannak meg, ahol készültek.** Másik gépre a „Letöltés”, majd ott a „Betöltés fájlból” gombbal vihetők át. A letöltött fájlt ne tedd ebbe a repóba, ha nem szeretnéd, hogy a családi képek nyilvánosak legyenek.

## Játék

- **Telefonokkal:** a szobát a nagy képernyőn kell megnyitni, a többiek QR-kóddal vagy szobakóddal lépnek be. Internet kell hozzá, és a szobát nyitó lapnak végig nyitva kell maradnia.
- **Egy eszközön:** mindenki hangosan tippel, a megoldásnál kell bejelölni, ki találta el.
- A kettő keverhető: a szobához telefon nélküli játékos is adható.

A kvízben legfeljebb 20, a Mikor volt? játékban 8 játékos lehet.

## Közzététel

Statikus oldal, nem kell fordítani. GitHub Pages: Settings → Pages → Deploy from a branch → `main`, `/ (root)`.

## Fejlesztés

| Fájl | Feladata |
| --- | --- |
| `index.html` | közös kezdőlap |
| `quiz/js/questions.js` | kérdésfajták, témakörök, importálás, keverés |
| `quiz/js/engine.js` | játékmenet, pontozás |
| `quiz/js/app.js` | képernyők, szerkesztő, szoba |
| `quiz/css/quiz.css` | a kvíz kinézete |

A kvíz a `timeline/` mappából használja a mentést (`store.js`), a hálózatot (`net.js`), az alap stíluslapot, a betűket és a külső könyvtárakat.

Tesztek: `node --test`
