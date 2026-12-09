// Fragenkataloge. Lösungen vor dem Abend gern noch einmal prüfen und ergänzen.

export interface EstimateQ { q: string; a: number; unit: string; note?: string }
export const ESTIMATES: EstimateQ[] = [
  { q: 'Wie hoch ist die Zugspitze?', a: 2962, unit: 'm' },
  { q: 'Wie lang ist der Rhein?', a: 1233, unit: 'km' },
  { q: 'Wie viele Menschen leben auf Island?', a: 390000, unit: 'Einwohner', note: 'rund' },
  { q: 'Wie hoch ist der Eiffelturm?', a: 330, unit: 'm' },
  { q: 'Wie weit ist der Mond im Schnitt von der Erde entfernt?', a: 384400, unit: 'km' },
  { q: 'Wie viele Knochen hat ein erwachsener Mensch?', a: 206, unit: 'Knochen' },
  { q: 'Wie hoch ist der Mount Everest?', a: 8849, unit: 'm' },
  { q: 'Wie viele Menschen leben in Deutschland?', a: 83500000, unit: 'Einwohner', note: 'rund' },
  { q: 'Wie lang ist die Chinesische Mauer mit allen Abschnitten?', a: 21196, unit: 'km' },
  { q: 'Welchen Durchmesser hat die Erde?', a: 12742, unit: 'km' },
  { q: 'Wie viele Tasten hat ein Klavier?', a: 88, unit: 'Tasten' },
  { q: 'Wie groß ist Deutschland?', a: 357592, unit: 'km²' },
  { q: 'Wie tief ist der Marianengraben an der tiefsten Stelle?', a: 10994, unit: 'm' },
  { q: 'Wie hoch ist der Kölner Dom?', a: 157, unit: 'm' },
  { q: 'Wie hoch ist der Berliner Fernsehturm?', a: 368, unit: 'm' },
  { q: 'Wie groß ist der Bodensee?', a: 536, unit: 'km²' },
  { q: 'Wie viele Stufen hat der Eiffelturm bis zur Spitze?', a: 1665, unit: 'Stufen' },
  { q: 'Wie lang ist die Elbe?', a: 1094, unit: 'km' },
  { q: 'Wie schnell ist Schall in Luft (bei 20 °C)?', a: 343, unit: 'm/s' },
  { q: 'Wie viele Länder hat Afrika?', a: 54, unit: 'Länder' },
  { q: 'Wie viele Minuten hat eine Woche?', a: 10080, unit: 'Minuten' },
  { q: 'Wie viele Sekunden hat ein Tag?', a: 86400, unit: 'Sekunden' },
];

export interface YearQ { q: string; a: number }
export const YEARS: YearQ[] = [
  { q: 'Das erste iPhone wird vorgestellt.', a: 2007 },
  { q: 'Die Berliner Mauer fällt.', a: 1989 },
  { q: 'Haribo wird gegründet.', a: 1920 },
  { q: 'Edisons Glühbirne leuchtet erstmals dauerhaft.', a: 1879 },
  { q: 'Der erste Mensch betritt den Mond.', a: 1969 },
  { q: 'Kolumbus erreicht Amerika.', a: 1492 },
  { q: 'Die erste Fußball-Weltmeisterschaft findet statt.', a: 1930 },
  { q: 'Google wird gegründet.', a: 1998 },
  { q: 'Der Euro kommt als Bargeld in die Geldbörsen.', a: 2002 },
  { q: 'Die Titanic sinkt.', a: 1912 },
  { q: 'Das erste Oktoberfest wird gefeiert.', a: 1810 },
  { q: 'Sturm auf die Bastille in Paris.', a: 1789 },
  { q: 'Coca-Cola wird erfunden.', a: 1886 },
  { q: 'Deutschland wird in Rio Fußball-Weltmeister.', a: 2014 },
  { q: 'Facebook geht online.', a: 2004 },
  { q: 'Die erste Tagesschau wird gesendet.', a: 1952 },
  { q: 'Martin Luther veröffentlicht seine 95 Thesen.', a: 1517 },
  { q: 'Bell meldet das Telefon zum Patent an.', a: 1876 },
  { q: 'Der Zweite Weltkrieg endet in Europa.', a: 1945 },
  { q: 'Der Game Boy kommt in Japan auf den Markt.', a: 1989 },
];

export const TRUE_FALSE: { s: string; t: boolean }[] = [
  { s: 'Oktopusse haben drei Herzen.', t: true },
  { s: 'Honig verdirbt praktisch nie.', t: true },
  { s: 'Die Chinesische Mauer ist mit bloßem Auge vom Mond aus zu sehen.', t: false },
  { s: 'Bananen sind botanisch gesehen Beeren.', t: true },
  { s: 'Goldfische haben ein Gedächtnis von nur drei Sekunden.', t: false },
  { s: 'Ein Tag auf der Venus dauert länger als ein Venus-Jahr.', t: true },
  { s: 'Ein Blitz schlägt nie zweimal an derselben Stelle ein.', t: false },
  { s: 'Das Nationaltier Schottlands ist das Einhorn.', t: true },
  { s: 'Stiere werden durch die Farbe Rot wütend.', t: false },
  { s: 'Der Eiffelturm ist im Sommer einige Zentimeter höher als im Winter.', t: true },
  { s: 'Napoleon war für seine Zeit außergewöhnlich klein.', t: false },
  { s: 'Erdnüsse sind keine Nüsse, sondern Hülsenfrüchte.', t: true },
  { s: 'Menschen nutzen nur 10 Prozent ihres Gehirns.', t: false },
  { s: 'Die Augen eines Straußes sind größer als sein Gehirn.', t: true },
  { s: 'Fledermäuse sind blind.', t: false },
  { s: 'Die Flagge Nepals ist nicht rechteckig.', t: true },
  { s: 'Kamele speichern Wasser in ihren Höckern.', t: false },
  { s: 'Erdbeeren sind botanisch gesehen keine Beeren.', t: true },
  { s: 'Die Mona Lisa hängt im Prado in Madrid.', t: false },
  { s: 'Haie gab es schon, bevor es Bäume gab.', t: true },
  { s: 'Der Kölner Dom war nach seiner Fertigstellung einige Jahre das höchste Gebäude der Welt.', t: true },
  { s: 'Ein Jahr auf dem Mars ist kürzer als ein Jahr auf der Erde.', t: false },
  { s: 'Wombats machen würfelförmige Häufchen.', t: true },
  { s: 'Tomaten sind botanisch gesehen Gemüse.', t: false },
];

export const QUIZ: { q: string; o: string[]; a: number }[] = [
  { q: 'Was ist die Hauptstadt Australiens?', o: ['Sydney', 'Canberra', 'Melbourne', 'Perth'], a: 1 },
  { q: 'Wie viele Spieler hat ein Fußballteam auf dem Feld?', o: ['9', '10', '11', '12'], a: 2 },
  { q: 'Welches Element hat das Symbol „Fe“?', o: ['Fluor', 'Eisen', 'Francium', 'Fermium'], a: 1 },
  { q: 'Wer malte „Die Sternennacht“?', o: ['Monet', 'Van Gogh', 'Picasso', 'Dalí'], a: 1 },
  { q: 'Welcher Planet ist der größte?', o: ['Saturn', 'Jupiter', 'Neptun', 'Uranus'], a: 1 },
  { q: 'In welchem Land liegt Machu Picchu?', o: ['Chile', 'Bolivien', 'Peru', 'Mexiko'], a: 2 },
  { q: 'Wie viele Bundesländer hat Deutschland?', o: ['14', '15', '16', '17'], a: 2 },
  { q: 'Welche Sprache hat die meisten Muttersprachler?', o: ['Englisch', 'Spanisch', 'Hindi', 'Mandarin'], a: 3 },
  { q: 'Aus welchem Land kommt ABBA?', o: ['Norwegen', 'Schweden', 'Dänemark', 'Finnland'], a: 1 },
  { q: 'Welcher Fluss fließt am längsten durch Deutschland?', o: ['Elbe', 'Donau', 'Rhein', 'Weser'], a: 2 },
  { q: 'Welches Landtier ist am schnellsten?', o: ['Löwe', 'Gepard', 'Antilope', 'Windhund'], a: 1 },
  { q: 'Wie viele Minuten hat ein Tag?', o: ['1240', '1440', '1600', '1200'], a: 1 },
  { q: 'Wer schrieb „Faust“?', o: ['Schiller', 'Goethe', 'Lessing', 'Kafka'], a: 1 },
  { q: 'Was ist die Hauptzutat von Guacamole?', o: ['Erbse', 'Avocado', 'Gurke', 'Limette'], a: 1 },
  { q: 'Welcher Planet ist der kleinste?', o: ['Mars', 'Merkur', 'Venus', 'Erde'], a: 1 },
  { q: 'Welche Farbe hat ein Rubin?', o: ['Blau', 'Grün', 'Rot', 'Gelb'], a: 2 },
  { q: 'In welcher Stadt steht das Kolosseum?', o: ['Athen', 'Rom', 'Neapel', 'Florenz'], a: 1 },
  { q: 'Welches Gas nehmen Pflanzen für die Photosynthese auf?', o: ['Sauerstoff', 'Stickstoff', 'Kohlendioxid', 'Helium'], a: 2 },
  { q: 'Wie viele Ecken hat ein Sechseck?', o: ['5', '6', '7', '8'], a: 1 },
  { q: 'Welches Instrument hat 88 Tasten?', o: ['Orgel', 'Akkordeon', 'Klavier', 'Cembalo'], a: 2 },
];

export const HIGHER: { q: string; a: string; b: string; win: 'a' | 'b' }[] = [
  { q: 'Mehr Einwohner?', a: 'Berlin', b: 'Hamburg', win: 'a' },
  { q: 'Höher?', a: 'Kölner Dom', b: 'Ulmer Münster', win: 'b' },
  { q: 'Mehr Kalorien (100 g)?', a: 'Avocado', b: 'Banane', win: 'a' },
  { q: 'Länger?', a: 'Donau', b: 'Rhein', win: 'a' },
  { q: 'Größere Fläche?', a: 'Bayern', b: 'Niedersachsen', win: 'a' },
  { q: 'Höher?', a: 'Zugspitze', b: 'Großglockner', win: 'b' },
  { q: 'Älter?', a: 'Coca-Cola', b: 'Pepsi', win: 'a' },
  { q: 'Größere Insel?', a: 'Mallorca', b: 'Kreta', win: 'b' },
  { q: 'Mehr Einwohner?', a: 'Australien', b: 'Kanada', win: 'b' },
  { q: 'Tiefer?', a: 'Bodensee', b: 'Gardasee', win: 'b' },
  { q: 'Schneller?', a: 'Gepard', b: 'Strauß', win: 'a' },
  { q: 'Mehr Einwohner?', a: 'München', b: 'Köln', win: 'a' },
  { q: 'Größere Fläche?', a: 'Mondoberfläche', b: 'Australien', win: 'a' },
  { q: 'Höher?', a: 'Burj Khalifa', b: 'Empire State Building', win: 'a' },
];

export const EMOJI_MOVIES: { e: string; a: string[] }[] = [
  { e: '🦁👑', a: ['der könig der löwen', 'könig der löwen', 'lion king', 'the lion king'] },
  { e: '🚢🧊💔', a: ['titanic'] },
  { e: '🧙‍♂️💍🌋', a: ['der herr der ringe', 'herr der ringe', 'lord of the rings'] },
  { e: '🦈🏖️😱', a: ['der weiße hai', 'weiße hai', 'der weisse hai', 'weisse hai', 'jaws'] },
  { e: '👽📞🏠', a: ['e.t.', 'et', 'e.t', 'e.t. der außerirdische'] },
  { e: '🕷️🧑‍🦱🏙️', a: ['spider-man', 'spiderman', 'spider man'] },
  { e: '👸❄️⛄', a: ['die eiskönigin', 'eiskönigin', 'frozen'] },
  { e: '🦖🏝️🚙', a: ['jurassic park'] },
  { e: '🐠🔍🌊', a: ['findet nemo', 'nemo', 'finding nemo'] },
  { e: '🏴‍☠️🦜⚓', a: ['fluch der karibik', 'pirates of the caribbean', 'pirates of the carribean'] },
  { e: '👻🚫🔫', a: ['ghostbusters', 'ghost busters'] },
  { e: '🐀👨‍🍳🍲', a: ['ratatouille'] },
  { e: '🍫🏭🎫', a: ['charlie und die schokoladenfabrik', 'charlie and the chocolate factory', 'willy wonka'] },
  { e: '🧸🤠🚀', a: ['toy story'] },
  { e: '🏠🎈👴', a: ['oben', 'up'] },
];

export const CATEGORIES = [
  'Biersorte',
  'Automarke',
  'Hauptstadt in Europa',
  'Cocktail',
  'Pizzabelag',
  'Tier im Zoo',
  'Gemüse',
  'Disney-Film',
  'Bundesliga-Verein',
  'Obstsorte',
  'Schnaps',
  'Sportart',
  'Urlaubsland',
  'Süßigkeit',
];

export const TIMELINES: { title: string; items: { t: string; y: number }[] }[] = [
  { title: 'Von alt nach neu', items: [ { t: 'Titanic sinkt', y: 1912 }, { t: 'Mondlandung', y: 1969 }, { t: 'Mauerfall', y: 1989 }, { t: 'Erstes iPhone', y: 2007 } ] },
  { title: 'Von alt nach neu', items: [ { t: 'Kolumbus in Amerika', y: 1492 }, { t: 'Luthers Thesen', y: 1517 }, { t: 'Sturm auf die Bastille', y: 1789 }, { t: 'Erstes Oktoberfest', y: 1810 } ] },
  { title: 'Von alt nach neu', items: [ { t: 'Google', y: 1998 }, { t: 'Facebook', y: 2004 }, { t: 'YouTube', y: 2005 }, { t: 'Instagram', y: 2010 } ] },
  { title: 'Von alt nach neu', items: [ { t: 'Coca-Cola', y: 1886 }, { t: 'Haribo', y: 1920 }, { t: 'Erste Fußball-WM', y: 1930 }, { t: 'Erste Tagesschau', y: 1952 } ] },
  { title: 'Von alt nach neu', items: [ { t: 'Telefon-Patent', y: 1876 }, { t: 'Glühbirne von Edison', y: 1879 }, { t: 'Ende 2. Weltkrieg', y: 1945 }, { t: 'Euro-Bargeld', y: 2002 } ] },
];

export const WHO_OF_US = [
  'Wer kommt am ehesten zu spät zur eigenen Hochzeit?',
  'Wer wird in einer Zombie-Apokalypse als Erstes gefressen?',
  'Wer tanzt heute Nacht als Letztes noch?',
  'Wer würde für 1.000 € eine Woche ohne Handy leben?',
  'Wer schreibt um 3 Uhr nachts die verrücktesten Nachrichten?',
  'Wer wird als Erstes Millionär?',
  'Wer hat das schlechteste Orientierungsvermögen?',
  'Wer verliert heute am ehesten sein Handy?',
  'Wer käme bei „Wer wird Millionär“ am weitesten?',
  'Wer hält am längsten einen Smalltalk mit Fremden durch?',
];

export const HOW_MANY_HERE = [
  'Wie viel Prozent hier waren schon mal nackt baden?',
  'Wie viel Prozent hier haben schon mal einen Flug verpasst?',
  'Wie viel Prozent hier können ein Rad schlagen?',
  'Wie viel Prozent hier haben schon mal Karaoke gesungen?',
  'Wie viel Prozent hier schlafen mit Socken?',
  'Wie viel Prozent hier haben sich schon mal einen Knochen gebrochen?',
  'Wie viel Prozent hier hatten heute schon mehr als drei Getränke?',
  'Wie viel Prozent hier haben schon mal eine Nachricht an die falsche Person geschickt?',
];

export const MEMORY_SYMBOLS = ['🎩', '🥂', '🎲', '💎', '👑', '🍒'];

export const STROOP = [
  { word: 'ROT', color: '#ff453a' },
  { word: 'BLAU', color: '#0a84ff' },
  { word: 'GRÜN', color: '#30d158' },
  { word: 'GELB', color: '#ffd60a' },
];

export const DARES = [
  '10 Liegestütze',
  'Ein Kompliment an die Person links',
  'Die beste Grimasse für 5 Sekunden',
  'Einen Satz wie ein Nachrichtensprecher sagen',
  '15 Sekunden auf einem Bein stehen',
  'Eine Runde Applaus für den Host anstimmen',
];

export function pick<T>(list: T[], n: number, rnd = Math.random): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, n);
}
