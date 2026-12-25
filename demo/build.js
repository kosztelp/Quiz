/* A demó kitalált tartalma. Futtatás: node demo/build.js → demo/data.js. A képek: demo/kepek/1.jpg … */
const fs = require('fs'), path = require('path');
const c = (by, text, ok, ...bad) => ({ type: 'choice', cat: 'csaladi', by, text, options: [{ text: ok, ok: true }, ...bad.map(t => ({ text: t }))] });
const yn = (by, text, yes, note) => ({ type: 'choice', cat: 'csaladi', by, text, note, options: [{ text: 'Igaz', ok: yes }, { text: 'Hamis', ok: !yes }] });
const t = (by, text, ...accept) => ({ type: 'text', cat: 'csaladi', by, text, accept });
const g = q => ({ ...q, cat: 'muveltseg' });
const items = [
  c('Milán', 'Mit rejtett el Papa a karácsonyfa mögé 2009-ben?', 'Egy élő pontyot', 'Az összes szaloncukrot', 'A távirányítót', 'Egy trombitát'),
  yn('Milán', 'Zsolti egyszer rénszarvasnak öltözve ment dolgozni.', true, 'Állítólag még fizetésemelést is kapott érte.'),
  t('Milán', 'Hogy hívták Ágota kitalált papagáját?', 'Bejgli', 'Bejgli úr'),
  g(c('Milán', 'Melyik a Naprendszer legnagyobb bolygója?', 'Jupiter', 'Szaturnusz', 'Föld', 'Neptunusz')),
  g(t('Milán', 'Ki festette a Mona Lisát?', 'Leonardo da Vinci', 'Leonardo', 'da Vinci')),
  c('Fanni', 'Mivel díszítette Anita a fát, amikor elfogytak a gömbök?', 'Főtt virslivel', 'Zoknikkal', 'Kulcstartókkal', 'Krumplival'),
  c('Fanni', 'Hány bejglit evett meg A. Laci egyetlen este a legenda szerint?', '7 rudat', '2 rudat', '4 rudat', '19 rudat'),
  yn('Fanni', 'Zsuzsi egyszer véletlenül a szomszédnak adta az összes ajándékot.', false, 'Csak a felét.'),
  g(c('Fanni', 'Hány húrja van a hegedűnek?', '4', '5', '6', '3')),
  g(t('Fanni', 'Mi az arany vegyjele?', 'Au')),
  c('Juli', 'Milyen hangszeren tanult meg H. Laci egyetlen dalt?', 'Tangóharmonikán', 'Hárfán', 'Dobon', 'Furulyán'),
  t('Juli', 'Mi volt Ibolya titkos hozzávalója a halászlébe?', 'szaloncukor', 'egy szaloncukor'),
  c('Juli', 'Mit kért Peti a Jézuskától hatévesen?', 'Betonkeverőt', 'Biciklit', 'Kiskutyát', 'Űrhajót'),
  g(c('Juli', 'Melyik ország fővárosa Canberra?', 'Ausztrália', 'Új-Zéland', 'Kanada', 'Dél-Afrika')),
  g(yn('Juli', 'Az Északi-sarkon vadon élő pingvinek laknak.', false, 'A pingvinek szinte mind a déli féltekén élnek.')),
  c('Blanka', 'Mit mond Papa mindig, amikor kinyit egy ajándékot?', '„Pont ilyenem már van!”', '„Ki a feladó?”', '„Ehető?”', '„Hol a blokk?”'),
  yn('Blanka', 'Milán egyszer elaludt a karácsonyfa alatt, és ajándéknak nézték.', true, 'Masni is került rá.'),
  c('Blanka', 'Hol felejtette Anita a halászlét 2015-ben?', 'Az autó tetején', 'A liftben', 'A buszon', 'A pincében'),
  g(t('Blanka', 'Ki írta A Pál utcai fiúkat?', 'Molnár Ferenc', 'Molnár')),
  g(c('Blanka', 'Hány játékosa van egyszerre a pályán egy kosárlabdacsapatnak?', '5', '6', '7', '11')),
  c('Janis', 'Mi volt Zsolti első vállalkozása?', 'Hóemberkölcsönző', 'Fagyizó', 'Bejglifutár', 'Pontyszálloda'),
  t('Janis', 'Milyen színűre festette be Fanni véletlenül a macskát?', 'zöld', 'zöldre'),
  yn('Janis', 'H. Laci fejből tudja a teljes vasúti menetrendet.', false, 'Csak a szombatit.'),
  g(c('Janis', 'Mikor volt a mohácsi csata?', '1526', '1456', '1241', '1686')),
  g(t('Janis', 'Ki szerezte A kékszakállú herceg vára című operát?', 'Bartók Béla', 'Bartók')),
  c('Peti', 'Mit nyert Zsuzsi a falusi tombolán?', 'Egy tonna homokot', 'Egy malacot', 'Egy tévét', 'Egy pár papucsot'),
  c('Peti', 'Melyik táncban lett Ágota képzeletbeli világbajnok?', 'Kacsatánc', 'Tangó', 'Csárdás', 'Breaktánc'),
  t('Peti', 'Mi a neve a család kitalált hajójának?', 'Töltött Káposzta', 'Töltöttkáposzta'),
  g(c('Peti', 'Hány perc van egy napban?', '1440', '1240', '1640', '2400')),
  g(yn('Peti', 'A Balaton Közép-Európa legnagyobb tava.', true)),
];
const people = [['Janis', 'Ibolya'], ['Milán', 'Papa'], ['Blanka', 'Zsuzsi'], ['Juli', 'Zsolti'], ['Fanni', 'Ágota'], ['Peti', 'H. Laci']];
people.forEach(([by, name], i) => {
  const f = path.join(__dirname, 'kepek', `${i + 1}.jpg`);
  if (fs.existsSync(f)) items.push({ type: 'person', by, name, img: 'data:image/jpeg;base64,' + fs.readFileSync(f).toString('base64') });
});
const ev = {
  'Milán': [[1958, 'Papa megnyeri a falu szánkóversenyét egy lavórral'], [1983, 'Zsolti először eszik magában mustárt, és megszereti'], [1999, 'Ágota táncra perdül a hentesnél'], [2009, 'Élő ponty bukkan fel a karácsonyfa mögött'], [2021, 'A család videóhíváson díszít fát, fejjel lefelé']],
  'Fanni': [[1964, 'Ibolya első bejglije téglának bizonyul'], [1987, 'Anita kitölti a család első totószelvényét'], [2001, 'A. Laci megeszik hét rúd bejglit egy este alatt'], [2012, 'Virsli kerül a fára gömbök helyett'], [2023, 'Zsuzsi felhívja a rádiót, és elénekli a himnuszt']],
  'Juli': [[1961, 'Megérkezik a család első rádiója, benne egy egérrel'], [1979, 'H. Laci megtanulja egyetlen dalát tangóharmonikán'], [1994, 'Peti betonkeverőt kér a Jézuskától'], [2006, 'A Trabant utolsó útja: a templomig jut'], [2018, 'Nagy családi pingpongbajnokság a nappaliban']],
  'Blanka': [[1955, 'Papa először mondja: „Pont ilyenem már van!”'], [1976, 'Balatoni nyaralás, ahol két hétig esik az eső'], [1996, 'Milánt ajándéknak nézik a fa alatt'], [2004, 'Leég a mézeskalácsház, senki sem sérül meg'], [2015, 'A halászlé az autó tetején marad']],
  'Janis': [[1968, 'A családi kecske bejut a tanácsházára'], [1985, 'Zsolti megnyitja a hóemberkölcsönzőt'], [1991, 'Megjön az első színes tévé, mindenki a reklámot nézi'], [2008, 'Fanni véletlenül zöldre festi a macskát'], [2019, 'A rénszarvasos pulóverek éve']],
  'Peti': [[1972, 'Zsuzsi egy tonna homokot nyer a tombolán'], [1989, 'Vízre száll a Töltött Káposzta nevű hajó, és el is süllyed'], [2003, 'Ágota megnyeri a kacsatánc-bajnokságot'], [2011, 'Elveszett a fa talpa, egész karácsonykor tartják a fát'], [2024, 'Megszületik az ötlet: legyen családi karácsonyi játék']],
};
const sl = (w, ok, ...bad) => { const { by, ...q } = c('', `Mit jelent: „${w}”?`, ok, ...bad); return q; };
const szleng = [
  sl('lóvé', 'Pénz', 'Lovaglás', 'Szerelem', 'Kávé'),
  sl('bringa', 'Bicikli', 'Lánchíd', 'Edzés', 'Cipő'),
  sl('cringe', 'Kínos', 'Vicces', 'Drága', 'Fáradt'),
  sl('dzsuva', 'Kosz', 'Buli', 'Meleg étel', 'Eső'),
  sl('random', 'Véletlenszerű', 'Gyors', 'Unalmas', 'Titkos'),
  sl('vágod?', 'Érted?', 'Kéred?', 'Fázol?', 'Jössz?'),
  sl('kajak', 'Tényleg, komolyan', 'Éhes', 'Hangos', 'Lassan'),
  { type: 'text', text: 'Írd be: mit jelent a „zsé”?', accept: ['Pénz'] },
];
const cards = Object.entries(ev).flatMap(([by, l]) => l.map(([year, text]) => ({ text, year, by })));
module.exports = { items, cards, szleng };
if (require.main === module) {
  const data = { quiz: { app: 'csaladi-kviz', v: 1, name: 'Demó kérdések (kitalált)', items }, szleng: { app: 'csaladi-kviz', v: 1, name: 'Demó szleng', items: szleng }, deck: { app: 'mikor-volt', v: 1, name: 'Demó események (kitalált)', cards } };
  fs.writeFileSync(path.join(__dirname, 'data.js'), '/* Készítette: demo/build.js. Minden családi adat kitalált. */\nwindow.MV_SAMPLE = ' + JSON.stringify(data) + ';\n');
  console.log(items.length, 'kérdés,', items.filter(q => q.type === 'person').length, 'kép,', cards.length, 'esemény');
}
