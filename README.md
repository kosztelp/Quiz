# Családi karácsony

Két játék és egy bónusz a böngészőben, közös kezdőlappal:

- **Kvíz** (`quiz/`): családi és műveltségi kérdések. A kérdés a nagy képernyőn látszik, a válasz a telefonokról jön.
- **Ki van a képen?** (`quiz/?mod=kep`): ugyanaz a kvíz, csak fényképekkel. A képek a sima kvízbe is bekeverhetők a „Ki van a képen?” témakörrel.

Bónusz:

- **Szlengkitaláló** (`szleng/`): a kvíz motorja, de külön játékként. Mindenki egyedül játszik, QR-kóddal lép be a telefonjáról. Saját kérdéssorai, szobái és mentése vannak, a családi kvíz kérdéseivel nem keveredik. A kérdései be vannak építve (`szleng/kerdesek.js`), nem kell betölteni őket. A fájlformátuma ugyanaz, mint a kvízé.

## Kérdések feltöltése

Kvíz → **Kérdések és képek** → **Új kérdéssor**.

| Mit | Hogyan |
| --- | --- |
| Sok fénykép | „Sok fénykép feltöltése”. A fájlnév lesz a név: `Nagyi.jpg` → Nagyi. A rossz válaszok a többi feltöltött névből jönnek. |
| Sok kérdés | „Kérdések beillesztése”, soronként: `kérdés; jó válasz; rossz; rossz; rossz`. Csak jó válasszal beírós kérdés lesz. Excelből is másolható. |
| Egyesével | Feleletválasztós, igaz–hamis, beírós vagy „Ki van a képen?”, bármelyikhez tehető kép. |

Családi eseményből évszámos kvízkérdés lesz: `Mikor született meg Anna?; 1998; 1995; 1999; 2001`.

**A családi kérdések és a képek be vannak építve** (`quiz/kerdesek/`), nem kell betölteni őket. Ez a mappa nyilvános. Amit ezen felül szerkesztesz vagy töltesz fel, csak abban a böngészőben van meg, ahol készült: másik gépre a „Letöltés”, majd ott a „Betöltés fájlból” gombbal vihető át.

## Csapatok és kérdésírók

- Az előkészítő képernyőn minden csapatnak neve és tagjai vannak. A tagok a család listájából választhatók (`js/family.js`), egy ember csak egy csapatban lehet. A csapatokat a játék megjegyzi abban a böngészőben.
- Minden kérdésnél és képnél megadható, **ki írta**. Az ő csapata annál a kérdésnél pihen.
- Alapból minden csapattól ugyanannyi kérdés kerül a kvízbe, így mindenki ugyanannyit pihen. Ehhez minden csapatba kell kérdésíró.
- Fájlban az író a `by` mező, például `"by": "Juli"`. A `"last": true` jelű kérdés mindig a játék utolsó kérdése.

## Játék

- **Telefonokkal:** a szobát a nagy képernyőn kell megnyitni, a többiek QR-kóddal vagy szobakóddal lépnek be. Internet kell hozzá, és a szobát nyitó lapnak végig nyitva kell maradnia.
- **Egy eszközön:** mindenki hangosan tippel, a megoldásnál kell bejelölni, ki találta el.
- A kettő keverhető: a szobához telefon nélküli csapat is adható.

Legfeljebb 20 játékos vagy csapat lehet.

- A QR-kód mellett a főoldalon is be lehet írni a szobakódot. A szleng kódja S-sel kezdődik, a kvízé soha, így mindenki a jó játékba jut.
- Ha egy telefon válaszadás közben veszíti el a kapcsolatot, a válaszát visszatéréskor magától újraküldi. A gazda 8 másodpercig vár a frissen kiesett telefonra.

## Két nyelv

Minden szöveg magyarul és kisebb betűvel angolul is látszik. A felület szövegei `bi('magyar', 'English')` alakúak (`js/bi.js`). A kérdéseknél az `en`, a válaszoknál szintén az `en`, a megjegyzésnél a `noteEn` mező az angol változat, egyik sem kötelező.

## Közzététel

Statikus oldal, nem kell fordítani. GitHub Pages: Settings → Pages → Deploy from a branch → `main`, `/ (root)`.

## Fejlesztés

| Fájl | Feladata |
| --- | --- |
| `index.html` | közös kezdőlap |
| `js/bi.js` | kétnyelvű szövegek |
| `js/family.js` | családtagok, csapatok |
| `quiz/js/questions.js` | kérdésfajták, témakörök, importálás, keverés |
| `quiz/js/engine.js` | játékmenet, pontozás |
| `quiz/js/app.js` | képernyők, szerkesztő, szoba |
| `quiz/css/quiz.css` | a kvíz kinézete |

A `timeline/` mappában a közös részek vannak: mentés (`store.js`), hálózat (`net.js`), alap stíluslap, betűk és külső könyvtárak. A mappa neve a kivett idővonalas játékból maradt.

Tesztek: `node --test`
