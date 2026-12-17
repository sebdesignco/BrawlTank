'use strict';
/* ===== BrawlTank – Stammdaten ===== */
const WORLD_H = 600;      // Welt-Höhe in Einheiten
const VIEW_H = 320;       // sichtbare Höhe bei Zoom 1
const FLOOR = 560;        // Grundgestein (darunter liegt die Bedienleiste)
const GRAV = 170;
const WIND_K = 4;         // Beschleunigung pro Wind-Einheit
const VEL_K = 5.6;
const VIEW_TOP = 90;       // iPad-Gesamtansicht: oberste sichtbare Welt-Höhe
let TABLET = false;       // iPad-Modus: ganzes Schlachtfeld fest im Bild, kein Zoom        // Mündungsgeschwindigkeit pro Ladungs-Punkt

const VERSION = window.BUILD || '?';   // steht in index.html und version.txt
const COLORS = [
  { id: 'oliv', name: 'Oliv', hex: '#747c3e' },
  { id: 'grau', name: 'Dunkelgrau', hex: '#535963' },
  { id: 'blau', name: 'Blau', hex: '#2f6fc4' },
  { id: 'sand', name: 'Sahara-Beige', hex: '#d8b576' },
  { id: 'rot', name: 'Rot', hex: '#c8372d' },
  { id: 'violett', name: 'Violett', hex: '#8a55c2' },
];
const PALETTE = [...COLORS.map(c => c.hex), '#d9a521', '#3f9a3f', '#e07a1f', '#20a8a0', '#d05a9a', '#e8e4d4', '#6b6f76', '#7a5a34', '#9ab82e'];

// Kleine Vektorflaggen für Aufstellung, Spielfeld und Wertung.
const FLAGS = (() => {
  const flags = Object.create(null);
  const rect = (fill, x, y, width, height) => `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="#${fill}"/>`;
  const field = color => rect(color, 0, 0, 60, 36);
  const stripes = (colors, vertical = false) => colors.split(' ').map((color, i, a) =>
    vertical ? rect(color, 60*i/a.length, 0, 60/a.length, 36) : rect(color, 0, 36*i/a.length, 60, 36/a.length)).join('');
  const star = (x, y, r, color = '#ffdf26') => `<path fill="${color}" transform="translate(${x} ${y}) scale(${r/10})" d="M0-10 2.4-3 9.5-3 3.8 1.3 6 8 0 4-6 8-3.8 1.3-9.5-3-2.4-3Z"/>`;
  const add = (code, name, art) => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="72" viewBox="0 0 60 36">${art}</svg>`;
    flags[code] = { name, src: 'data:image/svg+xml,' + encodeURIComponent(svg) };
  };
  add('de', 'Deutschland', stripes('101010 dd001c ffd01a'));
  let us = stripes(Array.from({length: 13}, (_, i) => i % 2 ? 'fff' : 'bd1835').join(' ')) + rect('24356b', 0, 0, 26, 19.4);
  for (let y=0; y<9; y++) for (let x=0; x<6-y%2; x++) us += star(2.2+x*4.3+y%2*2.15, 1.7+y*2, 1, '#fff');
  add('us', 'USA', us);
  add('fr', 'Frankreich', stripes('173892 fff ed2939', true));
  add('cn', 'China', field('e51b23') + star(10,9,6) + star(20,3,2) + star(24,7,2) + star(24,13,2) + star(20,17,2));
  add('it', 'Italien', stripes('009246 fff ce2b37', true));
  add('su', 'UdSSR', field('cc0000') + star(13,5,3.5) + '<path fill="#ffd423" d="M8 13l5-5 4 2-3 3 8 8-2 2-8-8-2 2ZM15 8C32 20 15 28 8 20l-4 4-1-2 5-6C16 26 25 17 15 8Z"/>');
  add('ru', 'Russland', stripes('fff 1348ad d52b1e'));
  add('ua', 'Ukraine', stripes('005bbb ffd500'));
  add('eng', 'England', field('fff') + rect('ce1126', 26,0,8,36) + rect('ce1126', 0,14,60,8));
  add('pl', 'Polen', stripes('fff dc143c'));
  add('at', 'Österreich', stripes('ed2939 fff ed2939'));
  add('jp', 'Japan', field('fff') + '<circle cx="30" cy="18" r="11" fill="#bc002d"/>');
  add('se', 'Schweden', field('006aa7') + rect('fecc02', 19,0,7,36) + rect('fecc02', 0,14.5,60,7));
  add('nl', 'Niederlande', stripes('ae1c28 fff 21468b'));
  return flags;
})();
const aiFlags = Object.keys(FLAGS).filter(code => code !== 'de');
const flagImg = code => FLAGS[code] ? `<img class="flag" alt="${FLAGS[code].name}" src="${FLAGS[code].src}">` : '';
/* Panzer-Profile (rein kosmetisch, gleiche Werte für faires Spiel).
   L=Wannenlänge, hh=Wannenhöhe, gl=Bugschräge, t=Turm, b=Rohr, wn/wr=Laufrollen */
const AI_TYPES = {
  chaos: ['🎲', 'Chaot', 'Wechselt oft Gegner und Ausstattung.'],
  learner: ['🧠', 'Lernender', 'Bleibt am selben Gegner und merkt sich erfolgreiche Munition.'],
  revenge: ['😈', 'Rächer', 'Nimmt sich den letzten Angreifer vor.'],
  crown: ['👑', 'Königsmörder', 'Fordert den Tabellenführer heraus.'],
  guard: ['🛡️', 'Defensiver', 'Kauft zuerst Schutz und repariert früh.'],
  saver: ['💰', 'Geizhals', 'Spart für teure Extras und hält Reserven zurück.'],
  bold: ['💥', 'Draufgänger', 'Setzt früh auf teure Sondermunition.'],
};
const aiLabel = p => AI_TYPES[p.personality]?.slice(0, 2).join(' ') || '';
const TERRAIN_NAMES = { random: 'Wechselnd', flat: 'Flachland', huegel: 'Hügel', berge: 'Gebirge', schlucht: 'Schlucht', tafel: 'Plateau', gipfel: 'Gipfel', hang: 'Hang' };
const TRACE_NAMES = ['Aus', 'Alle', 'Mein letzter Schuss', 'Alle eigenen', 'Letzter je Spieler'];
const WEATHER_NAMES = ['Aus', 'Realistisch', 'Atmosphäre'];

const TANKS = [
  { id: 'leopard2', name: 'Leopard 2', origin: 'Deutschland · 1979', L: 30, hh: 5, gl: 6, t: { type: 'wedge', w: 16, h: 5.2, off: -1 }, b: { len: 20, w: 1.3, evac: .5 }, wn: 7, wr: 1.9, skirt: true },
  { id: 'abrams', name: 'M1 Abrams', origin: 'USA · 1980', L: 30, hh: 4.6, gl: 7, t: { type: 'wedge', w: 17, h: 4.5, off: 0 }, b: { len: 18, w: 1.3, evac: .55 }, wn: 7, wr: 1.8, skirt: true },
  { id: 't34', name: 'T-34/85', origin: 'Sowjetunion · 1944', L: 26, hh: 5.2, gl: 8, t: { type: 'cast', w: 11, h: 5.4, off: 2 }, b: { len: 15, w: 1.2 }, wn: 5, wr: 2.4 },
  { id: 'tiger', name: 'Tiger I', origin: 'Deutschland · 1942', L: 27, hh: 6, gl: 2.5, t: { type: 'box', w: 13, h: 5.4, off: 0 }, b: { len: 18, w: 1.5, brake: true }, wn: 8, wr: 2.3 },
  { id: 'sherman', name: 'M4 Sherman', origin: 'USA · 1942', L: 23, hh: 7, gl: 6, t: { type: 'cast', w: 10, h: 5, off: 1 }, b: { len: 11, w: 1.2 }, wn: 6, wr: 1.6, rollers: true },
  { id: 'challenger2', name: 'Challenger 2', origin: 'Großbritannien · 1998', L: 30, hh: 5, gl: 6, t: { type: 'wedge', w: 17, h: 5, off: -.5 }, b: { len: 20, w: 1.4, evac: .35 }, wn: 6, wr: 2, skirt: true },
  { id: 't72', name: 'T-72', origin: 'Sowjetunion · 1973', L: 27, hh: 4.4, gl: 8, t: { type: 'dome', w: 12, h: 4.2, off: 1 }, b: { len: 19, w: 1.2, evac: .4 }, wn: 6, wr: 2.1 },
  { id: 'panther', name: 'Panther', origin: 'Deutschland · 1943', L: 27, hh: 5.8, gl: 8, t: { type: 'box', w: 12, h: 5.2, off: -.5 }, b: { len: 19, w: 1.3, brake: true }, wn: 8, wr: 2.3 },
];

/* Munition & Ausrüstung. kind steuert das Verhalten. */
const WEAPON_LIST = [
  { id: 'he75', name: 'Sprenggranate 7,5 cm', desc: 'Standardmunition. 99 Stück zum Start.', price: 400, qty: 10, kind: 'he', r: 14, dmg: 1 },
  { id: 'he88', name: '8,8-cm-Granate', desc: 'Mehr Wucht, größerer Krater.', price: 1875, qty: 5, kind: 'he', r: 30, dmg: 50 },
  { id: 'tracer', tier: 1, name: 'Leuchtspur', desc: 'Probeschuss ohne Schaden. Goldene Spur für 5 Sekunden.', price: 10, qty: 20, kind: 'trace', noAI: true },
  { id: 'smokeTrace', tier: 2, name: 'Rauchspur', desc: 'Probeschuss ohne Schaden. Rauchlinie bis zum Rundenende.', price: 500, qty: 10, kind: 'trace', noAI: true },
  { id: 'roller1', icon: 'roller', tier: 1, name: 'Leichte Rollmine', desc: 'Rollt hangabwärts ins Ziel. Kleine Ladung.', price: 5000, qty: 10, kind: 'roller', r: 15, dmg: 1 },
  { id: 'roller', tier: 2, name: 'Rollmine', desc: 'Rollt hangabwärts ins Ziel.', price: 6000, qty: 5, kind: 'roller', r: 30, dmg: 1 },
  { id: 'roller3', icon: 'roller', tier: 3, name: 'Schwere Rollmine', desc: 'Rollt hangabwärts ins Ziel. Riesiger Krater.', price: 6750, qty: 2, kind: 'roller', r: 52, dmg: 1 },
  { id: 'bounce', name: 'Springgranate', desc: 'Springt nach dem Einschlag weiter – drei Detonationen.', price: 10000, qty: 2, kind: 'bounce', r: 18, dmg: 28 },
  { id: 'bunker', bonus: true, name: 'Bunkerbrecher', desc: 'Bohrt sich ein, zündet in der Tiefe.', price: 700, qty: 1, kind: 'bunker', r: 27, dmg: 60 },
  { id: 'katjuscha', bonus: true, name: 'Katjuscha-Salve', desc: 'Fünf Raketen in schneller Folge.', price: 4500, qty: 1, kind: 'he', r: 16, dmg: 22, salvo: 5, rocket: true },
  { id: 'napalm', tier: 1, name: 'Napalm', desc: 'Brennt und fließt in jede Senke.', price: 10000, qty: 10, kind: 'napalm', r: 10, dmg: 0, vol: 1300 },
  { id: 'napalm2', icon: 'napalm', tier: 2, name: 'Heißes Napalm', desc: 'Dreifache Menge – flutet ganze Täler.', price: 20000, qty: 2, kind: 'napalm', r: 12, dmg: 0, vol: 3600 },
  { id: 'cluster', tier: 1, name: 'Streubombe', desc: 'Zerlegt sich am Scheitelpunkt in fünf Sprengköpfe.', price: 10000, qty: 3, kind: 'cluster', r: 16, dmg: 1, subs: 5 },
  { id: 'cluster2', icon: 'cluster', tier: 2, name: 'Schwere Streubombe', desc: 'Neun schwere Sprengköpfe aus dem Scheitelpunkt.', price: 20000, qty: 1, kind: 'cluster', r: 30, dmg: 1, subs: 9 },
  { id: 'v2', tier: 1, family: 'rockets', name: 'V2-Rakete', desc: 'Schwerer Gefechtskopf.', price: 10000, qty: 3, kind: 'he', r: 50, dmg: 90, rocket: true, big: true },
  { id: 'guided', name: 'Lenkflugkörper', desc: 'Suchkopf erfasst nur Ziele in der Nähe.', price: 10000, qty: 6, kind: 'he', r: 26, dmg: 55, rocket: true, guided: true },
  { id: 'laser', name: 'Hochenergielaser', desc: 'Gerader Strahl, brennt durch Gelände. Ladung = Reichweite.', price: 5000, qty: 5, kind: 'laser', r: 3, dmg: 88, noAI: true },
  { id: 'hail', tier: 1, name: 'Splitterhagel', desc: 'Schleudert beim Einschlag sechs Sprengsätze in alle Richtungen.', price: 7000, qty: 2, kind: 'hail', r: 20, dmg: 1, subs: 6, subR: 15 },
  { id: 'hail2', bonus: true, icon: 'hail', tier: 2, name: 'Schwerer Splitterhagel', desc: 'Zehn schwere Sprengsätze in alle Richtungen.', price: 4500, qty: 1, kind: 'hail', r: 28, dmg: 1, subs: 10, subR: 24 },
  { id: 'ring', name: 'Rundumschlag', desc: 'Wachsende Druckwelle um den eigenen Panzer. Fester Radius, kein Eigenschaden.', price: 9000, qty: 5, kind: 'ring', r: 72, dmg: 1, noAI: true },
  { id: 'airstrike', bonus: true, name: 'Luftschlag', desc: 'Rauchmarkierung ruft Jagdbomber.', price: 6900, qty: 1, kind: 'airstrike', r: 20, dmg: 34 },
  { id: 'tsar', tier: 2, family: 'rockets', name: 'Zar-Bombe', desc: 'AN602. Durchschlägt jede Panzerung.', price: 12000, qty: 1, kind: 'tsar', r: 120, dmg: 220, big: true },
  { id: 'dirt', name: 'Erdwall', desc: 'Schüttet Deckung auf.', price: 5000, qty: 5, kind: 'dirt', r: 30, dmg: 0 },
  { id: 'clear', name: 'Räumladung', desc: 'Sprengt Gelände weg. Kein Schaden.', price: 5000, qty: 5, kind: 'clear', r: 44, dmg: 0, noAI: true },
  { id: 'mole1', icon: 'mole', tier: 1, name: 'Kleine Wühlmaus', desc: 'Bohrköpfe fräsen kurze Gräben ins Gelände.', price: 3000, qty: 10, kind: 'mole', r: 5, dmg: 0, dig: .55, noAI: true },
  { id: 'mole', tier: 2, name: 'Wühlmaus', desc: 'Vier Bohrköpfe fräsen Gräben ins Gelände – Stellungen sacken ab.', price: 2500, qty: 5, kind: 'mole', r: 5, dmg: 0, dig: 1, noAI: true },
  { id: 'mole3', icon: 'mole', tier: 3, name: 'Große Wühlmaus', desc: 'Lange, tiefe Gräben nach beiden Seiten.', price: 6750, qty: 2, kind: 'mole', r: 5, dmg: 0, dig: 1.8, noAI: true },
  { id: 'repair', name: 'Feldreparatur', desc: '+10 Panzerung und damit +10 Höchstladung. Kostet keinen Zug.', price: 5000, qty: 10, kind: 'item' },
  { id: 'mag', family: 'magnet', tier: 1, name: 'Magnetschild', desc: 'Lenkt ein gegnerisches Flugobjekt ab. Mit Panzerung kombinierbar.', price: 10000, qty: 2, kind: 'item', charges: 1 },
  { id: 'mag2', family: 'magnet', tier: 2, name: 'Super-Magnetschild', desc: 'Lenkt vier gegnerische Flugobjekte ab. Mit Panzerung kombinierbar.', price: 40000, qty: 2, kind: 'item', charges: 4 },
  { id: 'shield', tier: 1, name: 'Reaktivpanzerung', desc: 'Schluckt 90 % jedes Treffers, bis 100 Punkte verbraucht sind.', price: 20000, qty: 3, kind: 'item', frac: .9, cap: 100 },
  { id: 'shield2', tier: 2, name: 'Verbundpanzerung', desc: 'Schluckt 95 % jedes Treffers, bis 200 Punkte verbraucht sind.', price: 25000, qty: 3, kind: 'item', frac: .95, cap: 200 },
  { id: 'shield3', icon: 'shield2', tier: 3, name: 'Keramikpanzerung', desc: 'Schluckt 99 % jedes Treffers, bis 300 Punkte verbraucht sind.', price: 30000, qty: 2, kind: 'item', frac: .99, cap: 300 },
  { id: 'drone', bonus: true, name: 'Abfangdrohne', desc: 'Schwebt über dem Panzer und fängt das nächste anfliegende Geschoss ab.', price: 5400, qty: 1, kind: 'item' },
  { id: 'auto', name: 'Gefechtsautomatik', desc: 'Aktiviert Panzerung, Magnetschild und Drohne zu Rundenbeginn.', price: 1500, qty: 1, kind: 'passive' },
  { id: 'chute', name: 'Fallschirm', desc: 'Verhindert Sturzschaden. Antippen schaltet ihn ein oder aus.', price: 10000, qty: 8, kind: 'toggle' },
  { id: 'fuel', name: 'Treibstoff', desc: '10 Einheiten Diesel zum Verlegen.', price: 10000, qty: 10, kind: 'passive' },
];
// Reihenfolge der Karten im Depot. Die erste Stufe steht für die ganze Gruppe.
const DEPOT_ORDER = {
  attack: ['he75', 'he88', 'v2', 'bounce', 'hail', 'cluster', 'napalm', 'tracer', 'roller1',
    'clear', 'mole1', 'dirt', 'ring', 'laser', 'guided', 'bunker', 'katjuscha', 'airstrike'],
  defense: ['chute', 'repair', 'mag', 'shield', 'auto', 'fuel', 'drone'],
};
const WEAPONS = {};
WEAPON_LIST.forEach(w => WEAPONS[w.id] = w);

const THEMES = [
  { id: 'steppe', name: 'Steppe', soilTex: 'earth', horizon: 470, sky: ['#5f7f96', '#9fb3b0', '#d9cfa9'], sun: { x: .72, y: 70, r: 16, c: '#fff3c9' }, far: ['#7d8f86', '#5f7164'], cloud: '#eef0e6',
    soil: ['#8a6e45', '#4f3f29', '#2e2419'], top: '#7a6a43', grass: '#5f7a34', grassHi: '#8fa64e', props: ['pine', 'pine', 'hedgehog', 'wire', 'pole'], rough: 1 },
  { id: 'winter', name: 'Winter', soilTex: 'frozen', horizon: 470, sky: ['#7d8b99', '#b5bfc6', '#e3e6e4'], sun: { x: .3, y: 60, r: 12, c: '#ffffff' }, far: ['#a9b4bb', '#8794a0'], cloud: '#f5f7f8',
    soil: ['#6a6259', '#48423c', '#292623'], top: '#8c8f8f', grass: '#e9eef0', grassHi: '#ffffff', props: ['bare', 'bare', 'hedgehog', 'wire', 'pole'], rough: .9, snow: true },
  { id: 'desert', name: 'Wüste', soilTex: 'sand', horizon: 470, tint: .1, sky: ['#4f86b5', '#c7c9a8', '#f0d59a'], sun: { x: .55, y: 48, r: 18, c: '#fffbe0' }, far: ['#c9a873', '#a8824f'], cloud: '#fbf3dc',
    soil: ['#c59b58', '#9a7340', '#5a4124'], top: '#d9b36c', grass: '#e2c583', grassHi: '#f5e0a8', props: ['palm', 'rock', 'hedgehog', 'wire', 'rock'], rough: .7 },
  { id: 'night', name: 'Nachtgefecht', soilTex: 'earth', horizon: 470, sky: ['#070b18', '#111c33', '#2a3550'], moon: { x: .78, y: 55, r: 11 }, far: ['#1a2438', '#111a2a'], cloud: '#3a4664',
    soil: ['#3a3a33', '#28281f', '#141410'], top: '#444638', grass: '#2a3a26', grassHi: '#4d6a44', props: ['pine', 'hedgehog', 'wire', 'pole', 'hedgehog'], rough: 1, night: true, skyline: true },
  { id: 'city', name: 'Trümmerstadt', soilTex: 'rubble', horizon: 470, sky: ['#3b3d4f', '#a2705a', '#f0b56a'], sun: { x: .4, y: 150, r: 22, c: '#ffd9a0' }, far: ['#6b5049', '#3f3033'], cloud: '#d9a98a',
    soil: ['#5e554c', '#403a34', '#221f1c'], top: '#6f665b', grass: '#4a4640', grassHi: '#8a8273', props: ['ruin', 'ruin', 'hedgehog', 'wire', 'pole'], rough: 1.1, skyline: true },
  { id: 'alps', name: 'Hochgebirge', soilTex: 'rock', horizon: 470, sky: ['#5d8fc4', '#a9c4dc', '#dfe8ee'], sun: { x: .25, y: 55, r: 14, c: '#ffffff' }, far: ['#8a9aa8', '#5f6f7c'], cloud: '#f2f5f7',
    soil: ['#7d7a72', '#55524c', '#2c2a27'], top: '#8b8778', grass: '#6f7a52', grassHi: '#e8ecee', props: ['fir', 'fir', 'boulder', 'bunker', 'teeth'], rough: 1.25 },
  { id: 'jungle', name: 'Dschungel', soilTex: 'mud', horizon: 470, sky: ['#b9b56a', '#d8d39a', '#e9e3b4'], sun: { x: .6, y: 70, r: 16, c: '#fff6c8' }, far: ['#6f8a5a', '#4a6340'], cloud: '#eee9c4',
    soil: ['#7a3f2c', '#57291d', '#2c1510'], top: '#5c4a2c', grass: '#3f6a2a', grassHi: '#7fae46', props: ['jungletree', 'banana', 'banana', 'tower', 'sandbag'], rough: 1 },
  { id: 'coast', name: 'Küste', soilTex: 'sand', horizon: 470, sky: ['#4a5058', '#7d848a', '#b4b8b6'], sun: { x: .3, y: 90, r: 14, c: '#e8ecec' }, far: ['#7a7f80', '#5a5f60'], cloud: '#aeb3b5',
    soil: ['#b59a6c', '#8a7350', '#4f412c'], top: '#b8a47c', grass: '#a89a72', grassHi: '#d8ccA4', props: ['bunker', 'teeth', 'teeth', 'sandbag', 'hedgehog', 'wire'], rough: .6 },
];

const NAMES = ['Maximilian', 'Sebastian', 'Elias', 'Julian'];
const AI_NAMES = ['Eisenfaust', 'Wüstenfuchs', 'Stahlwolf', 'Donnerkeil', 'Bulldogge', 'Nordwind', 'Feldmarschall', 'Hammer'];
const TAUNT_FIRE = ['Feuer frei!', 'Post für dich!', 'Kopf einziehen!', 'Gruß aus der Heimat!', 'Das wird teuer!', 'Nimm das!', 'Jetzt wird’s laut!', 'Zielwasser getrunken!'];
const TAUNT_DIE = ['Nicht mein Tag …', 'Autsch.', 'Das gibt Revanche!', 'Wer hat das erlaubt?', 'Sagt meiner Werkstatt Bescheid …', 'Ich war’s nicht!', 'Rückzug!'];
const WALL_NAMES = ['Offen', 'Prallwand', 'Umlauf', 'Beton', 'Zufall'];
const AI_LEVELS = ['Mensch', 'KI · Rekrut', 'KI · Veteran', 'KI · Elite'];
