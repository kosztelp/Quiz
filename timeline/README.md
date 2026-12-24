# Mikor volt?

Idővonalas társasjáték a böngészőben: a soron lévő játékos behúzza az eseményt a helyére a saját idővonalán.

- **Egy eszközön:** körbeadva, telefon nélkül. Az `index.html` megnyitásával internet nélkül is megy.
- **Szobakóddal:** mindenki a saját telefonján vagy gépén. A két mód keverhető: a szobához telefon nélküli játékos is adható.
- **Kész paklik:** világtörténelem, magyar történelem, tudomány, kultúra, sport.
- **Pakliszerkesztő:** saját események képpel, tömeges beillesztés, mentés fájlba és betöltés fájlból.

A saját paklik abban a böngészőben maradnak meg, ahol készültek. Másik gépre a „Letöltés” gombbal vihetők át.

## Közzététel

Statikus oldal, nem kell hozzá szerver vagy fordítás. GitHub Pages: Settings → Pages → Deploy from a branch → `main`, `/ (root)`.

Az online szobát a gazda böngészője vezeti, ezért annak végig nyitva kell maradnia. A kapcsolatot a nyilvános PeerJS-kiszolgáló hozza össze; szigorú tűzfal mögül előfordulhat, hogy nem sikerül.

## Fejlesztés

| Fájl | Feladata |
| --- | --- |
| `js/engine.js` | játékszabályok |
| `js/decks.js` | beépített paklik |
| `js/store.js` | mentés, importálás |
| `js/net.js` | online szoba |
| `js/app.js` | képernyők, húzás |

Tesztek: `node --test`

Külső részek: PeerJS (MIT), qrcode-generator (MIT), Alfa Slab One és Alegreya Sans betűtípus (OFL).
