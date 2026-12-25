# Családi karácsony

Három játék és egy bónusz a böngészőben, közös kezdőlappal:

- **Kvíz** (`quiz/`): családi és műveltségi kérdések. A kérdés a nagy képernyőn látszik, a válasz a telefonokról jön.
- **Ki van a képen?** (`quiz/?mod=kep`): ugyanaz a kvíz, csak fényképekkel. A képek a sima kvízbe is bekeverhetők a „Ki van a képen?” témakörrel.
- **Mikor volt?** (`timeline/`): idővonalas játék saját eseményekkel, a [kosztelp/timeline](https://github.com/kosztelp/timeline) másolata.

Bónusz:

- **Szlengkitaláló** (`szleng/`): a kvíz motorja, de külön játékként. Mindenki egyedül játszik, QR-kóddal lép be a telefonjáról. Saját kérdéssorai, szobái és mentése vannak, a családi kvíz kérdéseivel nem keveredik. A fájlformátuma ugyanaz, mint a kvízé.

## Kérdések feltöltése

Kvíz → **Kérdések és képek** → **Új kérdéssor**.

| Mit | Hogyan |
| --- | --- |
| Sok fénykép | „Sok fénykép feltöltése”. A fájlnév lesz a név: `Nagyi.jpg` → Nagyi. A rossz válaszok a többi feltöltött névből jönnek. |
| Sok kérdés | „Kérdések beillesztése”, soronként: `kérdés; jó válasz; rossz; rossz; rossz`. Csak jó válasszal beírós kérdés lesz. Excelből is másolható. |
| Egyesével | Feleletválasztós, igaz–hamis, beírós vagy „Ki van a képen?”, bármelyikhez tehető kép. |

Családi események: Mikor volt? → **Paklik és szerkesztő** → **Családi események**. Soronként: `1998; Megszületett Anna`.

**A feltöltött kérdések és képek csak abban a böngészőben vannak meg, ahol készültek.** Másik gépre a „Letöltés”, majd ott a „Betöltés fájlból” gombbal vihetők át. A letöltött fájlt ne tedd ebbe a repóba, ha nem szeretnéd, hogy a családi képek nyilvánosak legyenek.

## Csapatok és kérdésírók

- Az előkészítő képernyőn minden csapatnak neve és tagjai vannak. A tagok a család listájából választhatók (`js/family.js`), egy ember csak egy csapatban lehet. A csapatokat a kvíz és a Mikor volt? közösen megjegyzi abban a böngészőben.
- Minden kérdésnél, képnél és eseménynél megadható, **ki írta**. A kvízben az ő csapata annál a kérdésnél pihen, a Mikor volt? játékban a csapat nem kapja meg az eseményt, és másnál sem vitathatja.
- Alapból minden csapattól ugyanannyi kérdés kerül a kvízbe, így mindenki ugyanannyit pihen. Ehhez minden csapatba kell kérdésíró.
- Fájlban az író a `by` mező, például `"by": "Juli"`.

## Játék

- **Telefonokkal:** a szobát a nagy képernyőn kell megnyitni, a többiek QR-kóddal vagy szobakóddal lépnek be. Internet kell hozzá, és a szobát nyitó lapnak végig nyitva kell maradnia.
- **Egy eszközön:** mindenki hangosan tippel, a megoldásnál kell bejelölni, ki találta el.
- A kettő keverhető: a szobához telefon nélküli csapat is adható.

A kvízben legfeljebb 20, a Mikor volt? játékban 8 csapat lehet.

## Közzététel

Statikus oldal, nem kell fordítani. GitHub Pages: Settings → Pages → Deploy from a branch → `main`, `/ (root)`.

## Fejlesztés

| Fájl | Feladata |
| --- | --- |
| `index.html` | közös kezdőlap |
| `js/family.js` | családtagok, csapatok |
| `quiz/js/questions.js` | kérdésfajták, témakörök, importálás, keverés |
| `quiz/js/engine.js` | játékmenet, pontozás |
| `quiz/js/app.js` | képernyők, szerkesztő, szoba |
| `quiz/css/quiz.css` | a kvíz kinézete |

A kvíz a `timeline/` mappából használja a mentést (`store.js`), a hálózatot (`net.js`), az alap stíluslapot, a betűket és a külső könyvtárakat.

Tesztek: `node --test`

## Demó ág

Ez a `demo` ág csak kipróbálásra való: a családi kérdések, az események és a képeken szereplő emberek kitaláltak. A végleges játék a `main` ágon van, ezt ne olvaszd bele. A demó külön tárolóba ment, így nem keveredik az éles játék adataival. A tartalom a `demo/build.js`-ben módosítható, utána: `node demo/build.js`.
