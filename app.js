/* =====================================================================
   Chroniken von Kabash – Aufbauspiel-Verwaltung (DSA)
   Reines JavaScript, keine Build-Schritte. Läuft auf GitHub Pages.
   ===================================================================== */
(() => {
'use strict';

const CFG = window.KABASH_CONFIG || {};
const DEFAULT_TITLE = 'Chroniken von Kabash';
const MONTHS = ['Praios, Rondra, Efferd', 'Travia, Boron, Hesinde', 'Firun, Tsa, Phex', 'Peraine, Ingerimm, Rahja'];
const CATEGORIES = ['Felder & Tätigkeiten', 'Produktion', 'Lager', 'Wohnen', 'Verwaltung', 'Infrastruktur', 'Wehr', 'Prestige', 'Glaube', 'Grundbau', 'Ausbau'];
const TABLES = ['game', 'resources', 'worker_categories', 'buildings', 'services', 'ledger', 'characters', 'orders', 'journal', 'reports'];
const OPTIONAL_TABLES = ['ledger', 'characters'];   // fehlen, solange schema.sql nicht neu ausgeführt wurde
const PK = { game: 'id', resources: 'key', worker_categories: 'key' };
const pkOf = t => PK[t] || 'id';
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now() + '-' + Math.random().toString(16).slice(2));

/* ---------------------------------------------------------------------
   Startdaten (Platzhalter – alles anpassbar)
   Eine Ausbaustufe:
     cost        Baukosten (werden bei Baubeginn bezahlt)
     work        benötigte Arbeiter je Bereich. 10 Handwerker = 10 Arbeiter
                 für ein Quartal; mit 8 Arbeitern bleiben 2 für das nächste
                 Quartal offen.
     workers     benötigte Einwohner im laufenden Betrieb (werden den
                 Gebäuden zugeordnet; Teilbesetzung = anteiliger Ertrag)
     upkeep      Verbrauch pro Quartal
     production  Ertrag pro Quartal
   --------------------------------------------------------------------- */
const L = (name, o = {}) => ({ name, cost: {}, work: {}, workers: {}, upkeep: {}, production: {}, ...o });
const B = (name, category, level, levels, o = {}) => ({ id: uid(), name, category, level, levels, status: 'normal', target_level: null,
  work_left: {}, assigned: {}, staff: {}, prod_override: null, paused: false, notes: '', sort: 0,
  image: '', description: '', requirements: '', benefit: '', ...o });

const LG = (name, amount, sort, note = '') => ({ id: uid(), name, amount, cadence: 'quartal', note, active: true, sort });
const C = (kind, name, title, group_name = '', o = {}) => ({ id: uid(), kind, name, title, group_name, player: '', image: '', notes: '', sort: 0, ...o });
/* Fest eingebaute Charaktere – feste IDs, damit Änderungen (Bild, Titel …) in der Datenbank
   dem richtigen Charakter zugeordnet werden. Sie erscheinen immer, auch bei leerer Datenbank. */
const FIXED = {
  lydia: '0b5e0c1a-1d1a-4c00-8000-000000000001', alrik: '0b5e0c1a-1d1a-4c00-8000-000000000002',
  hakon: '0b5e0c1a-1d1a-4c00-8000-000000000003', zhadro: '0b5e0c1a-1d1a-4c00-8000-000000000004',
  piro: '0b5e0c1a-1d1a-4c00-8000-000000000011', tanglan: '0b5e0c1a-1d1a-4c00-8000-000000000012',
  xyston: '0b5e0c1a-1d1a-4c00-8000-000000000013', faldro: '0b5e0c1a-1d1a-4c00-8000-000000000014',
  alricio: '0b5e0c1a-1d1a-4c00-8000-000000000015',
};
/* Lydia – die Lehnsherrin */
const LYDIA_TITLES = [
  'Cavalliera - Lehnsherrin von Kabash',
  'Rechte Schwinge Borons',
  'Kampfschwester der Amazonen zu Kurkum',
  'Trägerin des Vierten Zeichens',
  'Trägerin von Zorn der Nacht und Tanz des Windes',
  'Erneuerin von Bastrabuns Bann',
];
function seedLydia() {
  return C('held', 'Cavalliera Lydia della Kabash d\'Ala Nera', 'Lehnsherrin von Kabash', '', { id: FIXED.lydia, sort: 1, image: 'img/lydia.jpg', details: {
    short: 'Lydia',
    titles: LYDIA_TITLES,
    deeds: [],
    description: '',
  } });
}
/* Hakon – Veteran aus dem Bornland */
const HAKON = {
  title: 'Landhüter und Wildmeister von Kabash',
  details: {
    short: 'Hakon',
    titles: [
      'Grenzschützer des Bornlands',
      'Kampferprobter Veteran',
      'Ausbilder für Nah-/Fernkampfwaffen',
      'Fährtenleser und Waldläufer von Kabash',
      'Kenner der Wildnis',
    ],
    deeds: [],
    description: 'Hakon stammt aus dem Bornland und hat dort lange an der Grenze Dienst getan. Aus dieser Zeit bringt er die Erfahrung unzähliger Gefechte mit – und das Wissen, wie man in der Wildnis überlebt, Spuren liest und sich lautlos durchs Unterholz bewegt.\n\nIn Kabash bietet er seine Fähigkeiten dem Lehen an: Er bildet Wachen und Waffenfähige aus, liest Fährten, führt Jagden und Kundschaftergänge und übernimmt alles, was draußen in Wald und Flur zu tun ist.',
  },
};
function seedHakon() { return C('held', 'Hakon Norbask', HAKON.title, '', { id: FIXED.hakon, sort: 3, image: 'img/hakon.jpg', details: HAKON.details }); }

/* Alle Charaktere: eingebaute + eigene. Ein Datenbank-Eintrag mit gleicher ID (oder gleichem Namen
   aus älteren Spielständen) überschreibt den eingebauten – leere Felder fallen auf den Code zurück. */
let _builtins = null;
const builtinCharacters = () => (_builtins ||= [...seedHeroes(), ...seedNpcs()]);
function allCharacters() {
  const rows = db.characters || [], used = new Set(), out = [];
  const norm = n => String(n || '').toLowerCase().replace(/[^a-zäöüß]/g, '');
  for (const bi of builtinCharacters()) {
    const r = rows.find(x => x.id === bi.id) || rows.find(x => !used.has(x.id) && x.kind === bi.kind &&
      (norm(x.name) === norm(bi.name) || (bi.details?.short && String(x.name).includes(bi.details.short))));
    if (r) used.add(r.id);
    const rd = r?.details || {};
    const c = !r ? { ...bi, builtin: true } : { ...bi, ...r, builtin: true,
      title: r.title || bi.title, image: r.image || bi.image,
      details: { ...bi.details, ...rd,
        titles: rd.titles?.length ? rd.titles : (bi.details?.titles || []),
        description: rd.description || bi.details?.description || '', short: rd.short || bi.details?.short || '' } };
    if (!c.details?.hidden) out.push(c);
  }
  for (const r of rows) if (!used.has(r.id) && !r.details?.hidden) out.push(r);
  return out;
}
const plainRow = c => { const { builtin, ...row } = c; return row; };

/* weitere Spielercharaktere – Angaben folgen */
function seedHeroes() {
  return [
    seedLydia(),
    C('held', 'Alrik von Staubfels', '', '', { id: FIXED.alrik, sort: 2 }),
    seedHakon(),
    C('held', 'Zhadro Bolingares', '', '', { id: FIXED.zhadro, sort: 4 }),
  ];
}
function seedNpcs() {
  return [
    C('npc', 'Piro Marvinko', 'Verwaltungsbeamter', 'Verwaltung', { id: FIXED.piro, sort: 1 }),
    C('npc', 'Tanglan Patavena', 'Verwaltungsbeamter', 'Verwaltung', { id: FIXED.tanglan, sort: 2 }),
    C('npc', "Xyston A'Efferderis dylli Pailos", 'Verwaltungsbeamter', 'Verwaltung', { id: FIXED.xyston, sort: 3 }),
    C('npc', 'Faldro Hylailos', 'Büttel', 'Wache und Sicherheit', { id: FIXED.faldro, sort: 4 }),
    C('npc', 'Alricio dy Vardell', 'Truppführer des Eisenbunds', 'Eisenbund', { id: FIXED.alricio, sort: 5 }),
  ];
}

/* Gebäude aus den Discord-Karten (Dezember 2026). Werden bestehenden Spielständen einmalig hinzugefügt. */
function seedBuildingsV2(RUIN, NEW) {
  RUIN = RUIN || ((o = {}) => L('Ruine', { kind: 'ruine', usable: false, ...o }));
  NEW = NEW || (() => L('Nicht gebaut', { kind: 'neu' }));
  return [
    B('Die alte Mühle', 'Produktion', 0, [RUIN(), L('Intakt', { cost: { dukaten: 15, baumstaemme: 4, bruchstein: 2 }, work: { handwerk: 8 } })],
      { sort: 6, image: 'img/muehle.jpg',
        description: 'Das Mühlrad ist beschädigt, Teile des Dachs sind eingestürzt und das Mahlwerk muss überholt werden. Das Gebäude steht noch und lässt sich mit überschaubarem Aufwand retten.',
        requirements: 'Ein Müller muss gefunden oder zurückgewonnen werden.',
        benefit: 'Verarbeitung von bis zu 10 Getreideeinheiten pro Quartal, sofern genügend Getreide angeliefert wird. Erleichtert die Versorgung der Bevölkerung und kann später Einnahmen durch Mahldienste bringen.' }),
    B('Das alte Verwaltungsgebäude', 'Wichtige Infrastruktur', 0, [RUIN(), L('Intakt', { cost: { dukaten: 85, baumstaemme: 6, bruchstein: 4 }, work: { handwerk: 10 } })],
      { sort: 7, image: 'img/verwaltungsgebaeude.jpg',
        description: 'Das ehemals herrschaftlich genutzte Gebäude ist noch immer eine der wichtigsten baulichen Anlagen Kabashs. Das teilweise eingestürzte Dach, beschädigte Mauerabschnitte und verwahrloste Innenräume machen eine umfassende Restaurierung notwendig. Da die tragende Bausubstanz noch vorhanden ist, muss das Gebäude jedoch nicht vollständig neu errichtet werden.',
        requirements: '',
        benefit: 'Kein unmittelbarer Geldgewinn. Das Gebäude ermöglicht eine geordnete Verwaltung der Baronie und bietet Platz für Schriftverkehr, Vorratsverwaltung und spätere Verwaltungsstellen. Ein wichtiger Schritt vom notdürftig verwalteten Ort hin zu einem funktionierenden Herrschaftssitz.' }),
    B('Der alte Wachposten', 'Infrastruktur und Sicherheit', 0, [RUIN(), L('Intakt', { cost: { dukaten: 40, baumstaemme: 8 }, work: { handwerk: 6 } })],
      { sort: 8, image: 'img/wachposten.jpg',
        description: 'Ein kleiner Wachturm an einer Zufahrt ist teilweise verfallen. Die Palisade ist lückenhaft, der Zugang ungesichert.',
        requirements: 'Eine kleine Wachmannschaft.',
        benefit: 'Kein direkter Geldgewinn. Kann die Sicherheit eines Wegabschnitts verbessern und später die Reaktion auf Überfälle erleichtern.' }),
    B('Getreidespeicher', 'Grundbau', 0, [NEW(), L('Intakt', { cost: { dukaten: 110, baumstaemme: 10, bruchstein: 8 }, work: { handwerk: 8 } })],
      { sort: 14, image: 'img/getreidespeicher.jpg',
        description: 'Ein kleiner, aber geräumiger Speicherbau zur sicheren Einlagerung von bis zu 500 G Getreide. Das Gebäude verfügt über ein stabiles Tragwerk, einen geschützten Lagerbereich und ein steinernes Fundament. Es reduziert Verluste durch Feuchtigkeit und Schädlinge und schafft einen wichtigen Vorrat für die Versorgung der Stadt.',
        requirements: '', benefit: '' }),
  ];
}

function seedData() {
  const resources = [
    { key: 'dukaten', name: 'Dukaten', unit: 'D', amount: 400, sort: 1 },
    { key: 'holzstaemme', name: 'Holzstämme', unit: '', amount: 0, sort: 2 },   // Ernte des Holzfällers
    { key: 'baumstaemme', name: 'Balken', unit: '', amount: 20, sort: 3 },      // Bauholz (H); Schlüssel aus Kompatibilitätsgründen
    { key: 'bretter', name: 'Bretter', unit: '', amount: 0, sort: 4 },
    { key: 'bruchstein', name: 'Bruchstein', unit: '', amount: 60, sort: 5 },
    { key: 'ziegel', name: 'Ziegelsteine', unit: '', amount: 0, sort: 6 },
    { key: 'nahrung', name: 'Nahrung', unit: '', amount: 0, sort: 7 },
  ];
  const worker_categories = [
    { key: 'landwirtschaft', name: 'Landwirtschaft', total: 30, wage: 0, sort: 1 },
    { key: 'handwerk', name: 'Handwerk und Bauwesen', total: 11, wage: 0, sort: 2 },
    { key: 'wald', name: 'Waldwirtschaft', total: 5, wage: 0, sort: 3 },
    { key: 'transport', name: 'Transport und Handel', total: 4, wage: 0, sort: 4 },
    { key: 'versorgung', name: 'Versorgung und Dienste', total: 5, wage: 0, sort: 5 },
    { key: 'verwaltung', name: 'Verwaltung und Sicherheit', total: 6, wage: 0, sort: 6 },
    { key: 'hilfs', name: 'Allgemeine Hilfsarbeiter', total: 7, wage: 0, sort: 7 },
  ];
  /* Gebäude: Zustand 0 = Ruine bzw. nicht gebaut (optional schon nutzbar), Zustand 1 = intakt */
  const NEW = () => L('Nicht gebaut', { kind: 'neu' });
  const RUIN = (o = {}) => L('Ruine', { kind: 'ruine', usable: false, ...o });
  const buildings = [
    B('Winterweizen', 'Felder & Tätigkeiten', 1, [NEW(), L('Intakt', { workers: { landwirtschaft: 25 } })],
      { sort: 1, staff: { landwirtschaft: 25 }, description: 'Felder mit Winterweizen.' }),
    B('Holzfäller', 'Produktion', 1, [NEW(), L('Intakt', { cost: { dukaten: 40, baumstaemme: 4 }, work: { handwerk: 4 },
        workers: { wald: 4 }, upkeep: { dukaten: 12 }, production: { holzstaemme: 12 } })],
      { sort: 2, staff: { wald: 4 }, image: 'img/holzfaeller.jpg',
        description: 'Der Holzfällerbetrieb versorgt die Baronie mit Bauholz und Brennholz. Er verarbeitet gefällte Bäume zu nutzbarem Material und stellt sicher, dass Bauprojekte und die Bevölkerung mit Holz versorgt werden.',
        requirements: 'Noch festzulegen.', benefit: 'Produktion von 12 Holzstämmen pro Quartal. Sie können im Handel zu Balken oder Brettern verarbeitet werden.' }),
    B('Holztransport', 'Felder & Tätigkeiten', 1, [NEW(), L('Intakt', { workers: { transport: 2 } })], { sort: 3, staff: { transport: 2 } }),
    B('Wassermühle', 'Produktion', 1, [RUIN(), L('Intakt', { workers: { transport: 2 } })], { sort: 4, staff: { transport: 2 } }),
    B('Totengräber', 'Felder & Tätigkeiten', 1, [NEW(), L('Intakt', { workers: { hilfs: 3 } })], { sort: 5, staff: { hilfs: 3 }, notes: '*' }),
    B('Kleine Feldziegelei', 'Grundbau', 0, [NEW(), L('Intakt', { cost: { dukaten: 40, baumstaemme: 10 }, work: { handwerk: 6 }, production: { ziegel: 40 } })],
      { sort: 10, image: 'img/feldziegelei.jpg',
        description: 'Eine kleine Feldziegelei mit Trockenschuppen, Arbeits- und Streichtischen, einfachen Unterkünften sowie einem Werkzeugschuppen. Der Brennmeiler wird aus Erde aufgeschüttet und benötigt daher keine zusätzlichen Steinmaterialien. Die Anlage ist auf den Betrieb durch einen spezialisierten Trupp Wanderziegler ausgelegt.',
        requirements: 'Geeignete Lehmvorkommen, ausreichend Wasser und ein zugänglicher Platz für die Ziegelei. Benötigt wird ein eingespielter Trupp aus Ziegelmeister beziehungsweise Brenner, Lehmgräbern, Ziegelstreichern und Hilfskräften.',
        benefit: 'Ermöglicht die örtliche Herstellung von Ziegeln und verringert die Abhängigkeit von zugekauftem Baumaterial. Bei regulärem Betrieb werden 40 t S₁ (Ziegel) pro Quartal hergestellt.' }),
    B('Ziegelei mit gemauertem Brennofen', 'Ausbau', 0, [NEW(), L('Intakt', { cost: { dukaten: 75, baumstaemme: 4, ziegel: 40 }, work: { handwerk: 8 }, production: { ziegel: 60 } })],
      { sort: 11, image: 'img/ziegelei-brennofen.jpg',
        description: 'Die bestehende Feldziegelei wird um einen dauerhaft gemauerten Brennofen erweitert. Der Ofen wird aus den bereits hergestellten Feldbrandziegeln errichtet und ermöglicht regelmäßige, besser kontrollierbare Brennvorgänge. Trockenschuppen, Arbeits- und Streichtische, Unterkünfte und Werkzeugschuppen der Feldziegelei werden weitergenutzt.',
        requirements: 'Bestehende Feldziegelei, ausreichend Feldbrandziegel als Bauvorrat sowie ein erfahrener Ziegelmeister beziehungsweise Brenner.',
        benefit: 'Ermöglicht eine dauerhafte und effizientere Ziegelproduktion. Bei regulärem Betrieb werden 60 t S₁ (Ziegel) pro Quartal hergestellt.' }),
    B('Offenes Rückhaltebecken', 'Infrastruktur', 0, [NEW(), L('Intakt', { cost: { dukaten: 25, baumstaemme: 4 }, work: { handwerk: 10 } })],
      { sort: 12, image: 'img/rueckhaltebecken.jpg',
        description: 'Ein künstlich angelegtes Rückhaltebecken sammelt Regen- und Oberflächenwasser und speichert es für trockene Perioden. Das Becken wird ausgehoben, die Böschungen werden verdichtet und mit einer Lehmschicht abgedichtet. Ein einfacher hölzerner Zulauf und ein regulierbarer Ablauf ermöglichen die Wasserentnahme und verhindern, dass das Becken bei starkem Regen unkontrolliert überläuft.',
        requirements: 'Geeigneter Standort mit natürlichem Wasserzulauf, ausreichend lehmiger Boden und eine Möglichkeit zur Ableitung überschüssigen Wassers.',
        benefit: 'Speichert einen Wasservorrat von ungefähr 200 m³. Das Wasser kann während trockener Sommermonate für die Aufbereitung des Lehms und die Ziegelherstellung genutzt werden. Das Rückhaltebecken ermöglicht dadurch einen verlässlicheren saisonalen Betrieb der Ziegelei.' }),
    B('Wachturm mit Palisade', 'Grundbau', 0, [NEW(), L('Intakt', { cost: { dukaten: 65, baumstaemme: 14 }, work: { handwerk: 12 } })],
      { sort: 13, image: 'img/wachturm-palisade.jpg',
        description: 'Eine eigenständige, frei platzierbare Befestigungsanlage aus einem hölzernen Wachturm und einer geschlossenen Palisade. Der erhöhte Wachstand ermöglicht die Beobachtung des Umlands. Innerhalb der Palisade finden eine kleine Wachmannschaft, Ausrüstung und Vorräte Schutz. Ein gesicherter Zugang ermöglicht kontrollierten Durchlass.',
        requirements: 'Geeigneter Bauplatz mit freier Sicht auf das zu überwachende Gebiet sowie eine verlässliche Wachmannschaft.',
        benefit: 'Sichert einen frei wählbaren Standort, verbessert die Übersicht über Wege und umliegendes Gelände und erschwert Überfälle auf den geschützten Bereich. Kann als vorgeschobener Wachposten, zur Sicherung von Produktionsstätten oder zum Schutz wichtiger Straßen und Übergänge dienen.' }),
    ...seedBuildingsV2(RUIN, NEW),
  ];
  const S = (kind, provider, name, input, output, max, sort, description = '') => ({ id: uid(), kind, provider, name, description, input, output, max_per_quarter: max, active: true, sort });
  const services = [
    S('dienst', 'Sägewerk', 'Holzstämme zu Brettern schneiden', { dukaten: 1, holzstaemme: 1 }, { bretter: 1 }, null, 1, '1 D je Holzstamm.'),
    S('dienst', 'Zimmerei', 'Holzstämme zu Balken behauen', { holzstaemme: 1 }, { baumstaemme: 1 }, null, 2, 'Ein Holzstamm ergibt einen Balken.'),
    S('verkauf', 'Sägewerk', 'Balken verkaufen', { baumstaemme: 1 }, { dukaten: 2 }, null, 11),
    S('verkauf', 'Bauherren im Umland', 'Bauholz verkaufen', { bretter: 1 }, { dukaten: 3.5 }, null, 12),
    S('einkauf', 'Holzhändler', 'Balken kaufen', { dukaten: 3 }, { baumstaemme: 1 }, 100, 2),
    S('einkauf', 'Steinmetzhütte', 'Bruchstein kaufen', { dukaten: 2 }, { bruchstein: 1 }, 100, 3),
    S('verkauf', 'Kornhändler', 'Nahrung verkaufen', { nahrung: 1 }, { dukaten: 0.5 }, 200, 14),
    S('einkauf', 'Kornhändler', 'Nahrung kaufen', { dukaten: 0.8 }, { nahrung: 1 }, 200, 5),
  ];
  const ledger = [
    LG('Gräfliche Abgaben', -18, 1), LG('Pacht und sonstige Einnahmen', 13, 2), LG('Sonstige Einnahmen', 6, 3),
    LG('Wachen und Verwaltung', -4, 4), LG('Pachtausgaben', -15, 5), LG('Sonstige Ausgaben', -13, 6, 'u. a. Alrik 8 D'),
  ];
  const characters = [];   // eingebaute Charaktere kommen aus dem Code, siehe allCharacters()
  const game = [{ id: 1, title: DEFAULT_TITLE, year: 1020, quarter: 1, start_snapshot: {} }];
  const db = { game, resources, worker_categories, buildings, services, ledger, characters, orders: [], journal: [], reports: [] };
  db.game[0].start_snapshot = snapshotOf(db);
  return db;
}

/* ältere Datenstände auf das aktuelle Format bringen */
/* Grundgüter: fehlen sie im Spielstand, werden sie mit Bestand 0 angezeigt
   und beim nächsten Speichern in der Datenbank angelegt. */
const BASE_RESOURCES = [
  ['dukaten', 'Dukaten', 'D'], ['holzstaemme', 'Holzstämme', ''], ['baumstaemme', 'Balken', ''], ['bretter', 'Bretter', ''],
  ['bruchstein', 'Bruchstein', ''], ['ziegel', 'Ziegelsteine', ''], ['nahrung', 'Nahrung', ''],
];
/* Umbenennungen und gestrichene Güter (gelten auch für bestehende Spielstände) */
/* baumstaemme = Balken (Bauholz, „H“ auf den Gebäudekarten); holzstaemme = geerntete Stämme */
const RENAMED_RESOURCES = { baumstaemme: ['Balken', ['Baumstämme', 'Holzstämme']] };
const DROPPED_RESOURCES = ['brennholz'];
const resourceUsed = (d, key) => d.buildings.some(b => (b.levels || []).some(l => ['cost', 'upkeep', 'production'].some(f => Number(l?.[f]?.[key]))) || Number(b.prod_override?.[key]))
  || d.services.some(sv => Number(sv.input?.[key]) || Number(sv.output?.[key]));
function normalize(d) {
  for (const t of TABLES) d[t] = d[t] || [];
  d.resources.forEach(r => { const rn = RENAMED_RESOURCES[r.key]; if (rn && rn[1].includes(r.name)) r.name = rn[0]; });
  d.resources = d.resources.filter(r => !(DROPPED_RESOURCES.includes(r.key) && !Number(r.amount) && !resourceUsed(d, r.key)));
  d.services.forEach(sv => { sv.name = String(sv.name).replace(/^(Rohholz|Baumstämme) (kaufen|verkaufen)$/, 'Balken $2'); });
  BASE_RESOURCES.forEach(([key, name, unit], i) => {
    if (!d.resources.some(r => r.key === key || String(r.name).toLowerCase() === name.toLowerCase()))
      d.resources.push({ key, name, unit, amount: 0, sort: i + 1 });
  });
  d.resources.forEach(r => r.amount = Number(r.amount));
  d.worker_categories.forEach(c => { c.wage = Number(c.wage); c.total = Number(c.total); });
  d.buildings.forEach(b => {
    if (!Array.isArray(b.levels) || !b.levels.length) b.levels = [L('Verfallen')];
    b.levels = b.levels.map(l => ({ ...L(l.name), ...l, work: l.work || mult(l.build_workers, l.quarters || 1) }));
    if (b.levels.length > 2) {   // frühere Versionen hatten mehrere Ausbaustufen
      const keep = Math.min(Math.max(1, b.level), b.levels.length - 1);
      b.levels = [b.levels[0], b.levels[keep]];
      if (b.status === 'im_bau' && b.level >= 1) Object.assign(b, { status: 'normal', target_level: null, work_left: {}, assigned: {} });
      b.level = Math.min(b.level, 1); if (b.target_level) b.target_level = 1;
    }
    if (b.levels.length < 2) b.levels.push(L('Intakt'));
    const z = b.levels[0];
    if (!z.kind) z.kind = /nicht gebaut|unbebaut/i.test(z.name || '') ? 'neu' : 'ruine';
    z.name = z.kind === 'neu' ? 'Nicht gebaut' : 'Ruine';
    if (z.usable === undefined) z.usable = false;
    b.category = b.category || '';
    b.work_left = b.work_left || {};
    b.assigned = b.assigned || {};
    if (b.staff === undefined) b.staff = null;   // null = ältere Daten, wird beim Laden automatisch besetzt
    if (b.prod_override === undefined || isEmptyObj(b.prod_override)) b.prod_override = null;
  });
  d.services.forEach(s => { s.kind = s.kind || 'dienst'; });
  d.buildings.forEach(b => { for (const k of ['image', 'description', 'requirements', 'benefit']) if (b[k] == null) b[k] = ''; });
  d.ledger.forEach(l => { l.amount = Number(l.amount); l.cadence = l.cadence || 'quartal'; });
  d.characters.forEach(c => { c.details = { titles: [], deeds: [], description: '', short: '', ...(c.details || {}) }; });
  return d;
}
const isEmptyObj = m => !m || !Object.keys(m).length;
const mult = (m, f) => Object.fromEntries(Object.entries(m || {}).map(([k, v]) => [k, Number(v) * f]));

/* Einmalige Umstellung (Dezember 2026): drei Holzsorten und neue Gebäudekarten.
   Holzfäller erntet Holzstämme; Sägewerk/Zimmerei machen daraus Bretter bzw. Balken.
   Der Merker liegt in private_settings, damit die Umstellung nur ein einziges Mal läuft
   (gelöschte Gebäude kommen also nicht wieder). */
const MIGRATION_KEY = 'migration_holz_v2';
async function migrateWoodV2() {
  let done = '';
  try { done = await getSetting(MIGRATION_KEY); } catch { try { done = localStorage.getItem('kabash-' + MIGRATION_KEY) || ''; } catch {} }
  if (done) return;
  const swap = m => { if (m && Number(m.baumstaemme) && !Number(m.holzstaemme)) { m.holzstaemme = m.baumstaemme; delete m.baumstaemme; return true; } return false; };
  // Holzfäller: Ertrag auf Holzstämme umstellen
  for (const b of db.buildings.filter(b => /holzf[äa]ller/i.test(b.name))) {
    const row = structuredClone(b);
    const ch = row.levels.map(l => swap(l.production)).some(Boolean) | swap(row.prod_override);
    if (ch) await put('buildings', row);
  }
  // Sägewerk: schneidet jetzt Holzstämme statt Balken
  for (const sv of db.services.filter(sv => sv.kind === 'dienst' && Number(sv.input?.baumstaemme) && Number(sv.output?.bretter))) {
    const row = structuredClone(sv); swap(row.input);
    row.name = 'Holzstämme zu Brettern schneiden';
    if (/je Balken/.test(row.description || '')) row.description = row.description.replace('je Balken', 'je Holzstamm');
    await put('services', row);
  }
  if (!db.services.some(sv => Number(sv.input?.holzstaemme) && Number(sv.output?.baumstaemme))) {
    const sort = Math.max(0, ...db.services.map(x => x.sort || 0)) + 1;
    await put('services', { id: uid(), kind: 'dienst', provider: 'Zimmerei', name: 'Holzstämme zu Balken behauen', description: 'Ein Holzstamm ergibt einen Balken.',
      input: { holzstaemme: 1 }, output: { baumstaemme: 1 }, max_per_quarter: null, active: true, sort });
  }
  // Wachturm mit Palisade: Kosten laut Karte (0 Bruchstein)
  const wt = db.buildings.find(b => b.name === 'Wachturm mit Palisade' && Number(b.levels[1]?.cost?.bruchstein) === 4);
  if (wt) { const row = structuredClone(wt); delete row.levels[1].cost.bruchstein; await put('buildings', row); }
  // neue Gebäudekarten ergänzen
  const fresh = seedBuildingsV2().filter(nb => !db.buildings.some(b => b.name.toLowerCase() === nb.name.toLowerCase()));
  if (fresh.length) await put('buildings', fresh);
  try { await setSetting(MIGRATION_KEY, new Date().toISOString()); } catch { try { localStorage.setItem('kabash-' + MIGRATION_KEY, '1'); } catch {} }
}

/* Güterliste an ältere Spielstände angleichen (nur ergänzen, nie löschen) */
async function migrateResources() {
  // ältere Fassung von Lydia (Heldentaten als Liste) auf Titel umstellen
  const oldLydia = db.characters.find(c => /Lydia/.test(c.name) && /Seite der Amazonen/.test(c.details?.deeds?.[0]?.text || ''));
  if (oldLydia) await put('characters', { ...oldLydia, details: { ...oldLydia.details, titles: [...new Set([...LYDIA_TITLES, ...(oldLydia.details.titles || []).filter(t => !['Trägerin des 4. Zeichens'].includes(t))])], deeds: [] } });
  await migrateWoodV2().catch(e => console.warn('Holz-Umstellung', e));
  // Einheiten bei Baumstämmen, Bruchstein und Ziegelsteinen entfernen (einmalig)
  try {
    if (!localStorage.getItem('kabash-units-v1')) {
      const drop = db.resources.filter(r => ['baumstaemme', 'bruchstein', 'ziegel'].includes(r.key) && ['H', 't S', 't S₁'].includes(r.unit));
      if (drop.length) await put('resources', drop.map(r => ({ ...r, unit: '' })));
      localStorage.setItem('kabash-units-v1', '1');
    }
  } catch (e) { /* ignorieren */ }
  const rows = [];
  const has = (key, name) => db.resources.some(r => r.key === key || r.name.toLowerCase() === name.toLowerCase());
  if (store.kind === 'supabase') {
    const { data } = await store.sb.from('resources').select('key,name');
    for (const sr of data || []) {
      const mem = db.resources.find(r => r.key === sr.key);
      if (mem && mem.name !== sr.name && RENAMED_RESOURCES[sr.key]) rows.push(mem);                       // Umbenennung speichern
      if (!mem && DROPPED_RESOURCES.includes(sr.key)) await store.remove('resources', [sr.key]);         // gestrichenes Gut löschen
    }
    const { data: svs } = await store.sb.from('services').select('id,name');
    const renamed = db.services.filter(sv => (svs || []).some(x => x.id === sv.id && x.name !== sv.name));
    if (renamed.length) await put('services', renamed);
  } else if (store.kind === 'local') store._save();
  let sort = Math.max(0, ...db.resources.map(r => r.sort || 0));
  void has; void sort;
  // Grundgüter, die nur angezeigt, aber noch nicht gespeichert sind, jetzt anlegen
  if (store.kind === 'supabase') {
    const { data } = await store.sb.from('resources').select('key');
    const saved = new Set((data || []).map(r => r.key));
    for (const r of db.resources) if (!saved.has(r.key) && BASE_RESOURCES.some(([k]) => k === r.key)) rows.push(r);
  }
  if (rows.length) await put('resources', rows);
  // ältere Spielstände: reine Einkäufe (nur Dukaten → ein Gut) als Einkauf je Stück führen
  for (const sv of db.services.filter(x => x.kind === 'dienst')) {
    const ins = Object.keys(sv.input || {}), outs = Object.keys(sv.output || {});
    if (ins.length !== 1 || ins[0] !== 'dukaten' || outs.length !== 1 || outs[0] === 'dukaten') continue;
    if (plannedOrders().some(o => o.service_id === sv.id)) continue;
    const per = Number(sv.output[outs[0]]) || 1;
    await put('services', { ...sv, kind: 'einkauf', input: { dukaten: Math.round(Number(sv.input.dukaten) / per * 1000) / 1000 }, output: { [outs[0]]: 1 },
      max_per_quarter: sv.max_per_quarter ? sv.max_per_quarter * per : null });
  }
  // ältere Spielstände: Belegschaften einmalig automatisch zuordnen
  for (const b of [...db.buildings].filter(b => b.staff == null).sort(bySort)) {
    b.staff = {};
    const row = { ...b, staff: operating(b) ? autoStaff(b) : {} };
    await put('buildings', row);
  }
}

/* ---------------------------------------------------------------------
   Datenspeicher: lokal (localStorage) oder Supabase
   --------------------------------------------------------------------- */
class LocalStore {
  constructor() { this.key = 'kabash-lehen-v4'; this.kind = 'local'; }
  async loadAll() {
    try { const raw = localStorage.getItem(this.key); return raw ? JSON.parse(raw) : null; } catch { return null; }
  }
  _save() { try { localStorage.setItem(this.key, JSON.stringify(db)); } catch (e) { toast('Speichern im Browser fehlgeschlagen: ' + e.message, true); } }
  async upsert() { this._save(); }
  async remove() { this._save(); }
  async replaceAll() { this._save(); }
}

class SupabaseStore {
  constructor(url, key) { this.kind = 'supabase'; this.sb = window.supabase.createClient(url, key); }
  async loadAll() {
    const out = {};
    for (const t of TABLES) {
      const { data, error } = await this.sb.from(t).select('*');
      if (error && OPTIONAL_TABLES.includes(t)) { this.missing = [...(this.missing || []), t]; out[t] = []; continue; }
      if (error) throw new Error(`Tabelle „${t}“: ${error.message}`);
      out[t] = data || [];
    }
    return out.game.length ? out : null;
  }
  async upsert(table, rows) {
    if (!rows.length) return;
    if (this.missing?.includes(table)) throw new Error('Für diese Funktion bitte schema.sql im Supabase SQL-Editor noch einmal ausführen.');
    const { error } = await this.sb.from(table).upsert(rows, { onConflict: pkOf(table) });
    if (error) throw new Error(`Speichern (${table}): ${error.message}`);
  }
  async remove(table, ids) {
    if (!ids.length) return;
    const { error } = await this.sb.from(table).delete().in(pkOf(table), ids);
    if (error) throw new Error(`Löschen (${table}): ${error.message}`);
  }
  async replaceAll(data) {
    for (const t of TABLES) {
      if (this.missing?.includes(t)) continue;
      const { error } = await this.sb.from(t).delete().not(pkOf(t), 'is', null);
      if (error) throw new Error(`Leeren (${t}): ${error.message}`);
    }
    for (const t of TABLES) await this.upsert(t, data[t] || []);
  }
}

let store, db = null, session = null, currentTab = 'overview', openReportId = null;
const canEdit = () => store.kind === 'local' || !!session;

async function put(table, rows) {
  rows = [].concat(rows);
  const pk = pkOf(table);
  for (const row of rows) {
    const i = db[table].findIndex(r => r[pk] === row[pk]);
    if (i >= 0) db[table][i] = row; else db[table].push(row);
  }
  await store.upsert(table, rows);
}
async function del(table, ids) {
  ids = [].concat(ids);
  const pk = pkOf(table);
  db[table] = db[table].filter(r => !ids.includes(r[pk]));
  await store.remove(table, ids);
}

/* ---------------------------------------------------------------------
   Hilfsfunktionen
   --------------------------------------------------------------------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => (Math.round(Number(n || 0) * 100) / 100).toLocaleString('de-DE');
const signed = n => (n > 0 ? '+' : '') + fmt(n);
const bySort = (a, b) => (a.sort ?? 0) - (b.sort ?? 0) || String(a.name).localeCompare(String(b.name));
const game = () => db.game[0];
const qLabel = (y, q) => `Q${q} ${y} BF`;
const resName = k => db.resources.find(r => r.key === k)?.name || k;
const catName = k => db.worker_categories.find(c => c.key === k)?.name || k;
const levelOf = (b, lvl) => b.levels?.[lvl];
const amounts = () => Object.fromEntries(db.resources.map(r => [r.key, Number(r.amount)]));
const isEmptyMap = m => !m || !Object.values(m).some(v => Number(v));
const sumMap = m => Object.values(m || {}).reduce((a, v) => a + Number(v || 0), 0);
const clean = m => Object.fromEntries(Object.entries(m || {}).filter(([, v]) => Number(v)));

function mapText(m, nameFn = resName) {
  if (isEmptyMap(m)) return '—';
  return Object.entries(m).filter(([, v]) => Number(v)).map(([k, v]) => `${fmt(v)} ${nameFn(k)}`).join(', ');
}
function mapToInput(m, list) {
  return Object.entries(m || {}).filter(([, v]) => Number(v)).map(([k, v]) => `${list.find(x => x.key === k)?.name || k}: ${v}`).join(', ');
}
function parseMap(str, list, what) {
  const out = {};
  for (const part of String(str || '').split(/[,;\n]+/)) {
    const p = part.trim(); if (!p) continue;
    let name, val, m;
    if ((m = p.match(/^(.+?)\s*[:=]\s*(-?[\d.,]+)$/))) [, name, val] = m;
    else if ((m = p.match(/^(-?[\d.,]+)\s+(.+)$/))) [, val, name] = m;
    else throw new Error(`„${p}“ verstehe ich nicht. Format: Name: Zahl`);
    const item = list.find(x => x.key.toLowerCase() === name.trim().toLowerCase() || x.name.toLowerCase() === name.trim().toLowerCase());
    if (!item) throw new Error(`Unbekannt${what ? ' (' + what + ')' : ''}: „${name.trim()}“`);
    const n = Number(val.includes(',') ? val.replace(/\./g, '').replace(',', '.') : val);
    if (isNaN(n)) throw new Error(`Ungültige Zahl: „${val}“`);
    out[item.key] = (out[item.key] || 0) + n;
  }
  return out;
}
const scale = (m, f) => Object.fromEntries(Object.entries(m || {}).map(([k, v]) => [k, Number(v) * f]));
const affordable = (R, cost) => Object.entries(cost || {}).every(([k, v]) => (R[k] ?? 0) >= Number(v));
const addTo = (R, m, sign = 1) => { for (const [k, v] of Object.entries(m || {})) R[k] = (R[k] ?? 0) + sign * Number(v); return R; };
const missing = (R, cost) => Object.entries(cost || {}).filter(([k, v]) => (R[k] ?? 0) < Number(v)).map(([k, v]) => `${fmt(v - (R[k] ?? 0))} ${resName(k)}`).join(', ');
/* wie viele Einheiten eines Auftrags sind bezahlbar? */
const maxUnits = (R, input) => Math.min(...Object.entries(input || {}).filter(([, v]) => Number(v) > 0).map(([k, v]) => Math.floor((R[k] ?? 0) / Number(v) + 1e-9)), Infinity);

function snapshotOf(d) {
  return {
    resources: Object.fromEntries(d.resources.map(r => [r.key, Number(r.amount)])),
    workers: Object.fromEntries(d.worker_categories.map(c => [c.key, Number(c.total)])),
  };
}

/* Einwohner-Verteilung: Bautrupps (assigned) und Belegschaften (staff) sind fest zugeordnet */
const staffFactor = (need, staff) => {
  const ks = Object.keys(need || {}).filter(k => Number(need[k]) > 0);
  if (!ks.length) return 1;
  return Math.max(0, Math.min(1, ...ks.map(k => Number(staff?.[k] || 0) / Number(need[k]))));
};
const hasUse = l => !!l && (!!l.usable || !isEmptyMap(l.workers) || !isEmptyMap(l.production) || !isEmptyMap(l.upkeep));
const isRuinState = b => b.level < 1;
const repairs = b => (b.levels?.[0]?.kind || 'ruine') === 'ruine';
const stateName = b => b.level >= 1 ? 'Intakt' : (repairs(b) ? 'Ruine' : 'Nicht gebaut');
/* in Betrieb: intakt, oder Ruine, die schon genutzt werden kann (auch während der Reparatur) */
const operating = b => !b.paused && (b.level >= 1 || hasUse(b.levels?.[0]));
function allocation(excludeId = null, list = db.buildings) {
  const total = Object.fromEntries(db.worker_categories.map(c => [c.key, Number(c.total)]));
  const zero = () => Object.fromEntries(db.worker_categories.map(c => [c.key, 0]));
  const bound = zero(), ops = zero(), sites = zero();
  const info = {};
  for (const b of [...list].sort(bySort)) {
    if (b.id === excludeId) continue;
    if (b.status === 'im_bau') {
      addTo(bound, b.assigned); addTo(sites, b.assigned);
      info[b.id] = { role: 'bau', need: b.assigned, ok: true };
    }
    if (operating(b)) {
      const need = levelOf(b, b.level)?.workers || {};
      addTo(bound, b.staff || {}); addTo(ops, b.staff || {});
      const factor = staffFactor(need, b.staff);
      info[b.id] = { role: 'betrieb', need, staff: b.staff || {}, factor, ok: factor >= 1 };
    }
  }
  const free = Object.fromEntries(Object.keys(total).map(k => [k, total[k] - (bound[k] ?? 0)]));
  return { total, bound, ops, sites, free, info };
}
/* freie Einwohner bis zum Bedarf zuordnen */
function autoStaff(b, list = db.buildings) {
  const need = levelOf(b, b.level)?.workers || {}, free = allocation(b.id, list).free, cur = b.staff || {};
  return clean(Object.fromEntries(Object.entries(need).map(([k, n]) => [k, Math.max(0, Math.min(Number(n), Number(cur[k] || 0) + Math.max(0, free[k] ?? 0)))])));
}
/* sinkt die Zahl der Einwohner, werden überzählige Zuordnungen gelöst (zuerst hinten in der Reihenfolge) */
function releaseExcess() {
  const changed = new Map();
  const free = allocation().free;
  for (const [k, f] of Object.entries(free)) {
    let over = -f; if (over <= 0) continue;
    const order = [...db.buildings].sort(bySort).reverse();
    for (const field of ['staff', 'assigned']) for (const b of order) {
      if (over <= 0) break;
      const row = changed.get(b.id) || { ...b, staff: { ...(b.staff || {}) }, assigned: { ...b.assigned } };
      if (field === 'staff' && !operating(b)) continue;
      if (field === 'assigned' && b.status !== 'im_bau') continue;
      const take = Math.min(over, Number(row[field][k] || 0)); if (!take) continue;
      row[field][k] -= take; row[field] = clean(row[field]); over -= take; changed.set(b.id, row);
    }
  }
  return [...changed.values()];
}

function toast(msg, error = false) {
  const t = $('#toast'); t.textContent = msg; t.className = 'toast' + (error ? ' error' : ''); t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => t.hidden = true, error ? 7000 : 3200);
}

/* ---------------------------------------------------------------------
   Dialoge
   --------------------------------------------------------------------- */
function modal(title, body, { submitLabel = 'Speichern', onSubmit, onOpen, wide = false } = {}) {
  const dlg = $('#modal');
  dlg.className = wide ? 'wide' : '';
  dlg.innerHTML = `<form class="modal-form" novalidate>
    <h2>${esc(title)}</h2>
    <div class="modal-body">${body}</div>
    <p class="modal-error" hidden></p>
    <div class="modal-actions">
      <button type="button" class="btn ghost" data-close>${onSubmit ? 'Abbrechen' : 'Schließen'}</button>
      ${onSubmit ? `<button type="submit" class="btn primary">${esc(submitLabel)}</button>` : ''}
    </div></form>`;
  const form = dlg.querySelector('form');
  form.querySelector('[data-close]').onclick = () => dlg.close();
  form.onsubmit = async e => {
    e.preventDefault();
    const err = form.querySelector('.modal-error'); err.hidden = true;
    const btn = form.querySelector('[type=submit]'); btn.disabled = true;
    try { await onSubmit(form); dlg.close(); render(); }
    catch (ex) { err.textContent = ex.message; err.hidden = false; }
    finally { btn.disabled = false; }
  };
  dlg.showModal();
  onOpen?.(form);
  if (!form.contains(document.activeElement) || document.activeElement === form.querySelector('[data-close]'))
    form.querySelector('.modal-body input:not([type=checkbox]):not([disabled]), .modal-body textarea, .modal-body select')?.focus();
}
const val = (form, name) => form.elements[name]?.value?.trim() ?? '';
const num = (form, name, def = 0) => { const v = val(form, name).replace(',', '.'); return v === '' ? def : Number(v); };

/* ---------------------------------------------------------------------
   Kopf & Navigation
   --------------------------------------------------------------------- */
function renderHeader() {
  const g = game();
  $('#title').textContent = g.title || DEFAULT_TITLE;
  document.title = g.title || DEFAULT_TITLE;
  $('#date').textContent = `${qLabel(g.year, g.quarter)} · ${MONTHS[g.quarter - 1]}`;
  const d = amounts().dukaten;
  $('#purse').innerHTML = d === undefined ? '' : `<span class="purse-coin" aria-hidden="true"></span>${fmt(d)} D`;
  $('#purse').classList.toggle('neg', d < 0);
  renderThemeBtn();
  const s = $('#session');
  if (store.kind === 'local') {
    s.innerHTML = `<span class="mode local" title="Daten liegen nur in diesem Browser. Supabase in config.js eintragen.">Lokaler Demo-Modus</span>`;
  } else if (session) {
    s.innerHTML = `<span class="mode">Angemeldet: ${esc(session.user.email)}</span><button class="btn ghost" data-action="logout">Abmelden</button>`;
  } else {
    s.innerHTML = `<span class="mode">Nur Ansicht</span><button class="btn" data-action="login">Anmelden</button>`;
  }
}

/* Hell / Dunkel / Automatisch (folgt Windows bzw. Browser) */
const ICONS = {
  auto: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor"/></svg>',
  light: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="4.2" fill="currentColor"/><g stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/></g></svg>',
  dark: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" fill="currentColor"/></svg>',
};
const THEMES = { auto: [ICONS.auto, 'Automatisch (wie Windows/Browser)'], light: [ICONS.light, 'Hell'], dark: [ICONS.dark, 'Dunkel'] };
function currentTheme() { return document.documentElement.dataset.theme || 'auto'; }
function renderThemeBtn() {
  const [icon, label] = THEMES[currentTheme()];
  const btn = $('#theme-btn'); btn.innerHTML = icon;
  btn.title = `Darstellung: ${label} – klicken zum Wechseln`; btn.setAttribute('aria-label', btn.title);
}
function cycleTheme() {
  const next = { auto: 'light', light: 'dark', dark: 'auto' }[currentTheme()];
  if (next === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = next;
  try { next === 'auto' ? localStorage.removeItem('kabash-theme') : localStorage.setItem('kabash-theme', next); } catch {}
  renderThemeBtn(); toast(`Darstellung: ${THEMES[next][1]}`);
}

/* Seiten und Quartalsschritte in der Adresszeile merken (#quartal/handel …),
   damit Neuladen, Lesezeichen und der Zurück-Knopf funktionieren */
const SLUGS = { overview: 'uebersicht', quarter: 'quartal', buildings: 'gebaeude', figures: 'charaktere', chronicle: 'chronik', admin: 'verwaltung' };
const STEP_SLUGS = { build: 'bauen', people: 'einwohner', yields: 'ertraege', trade: 'handel', close: 'abschluss' };
const OLD_SLUGS = { einwohner: ['quarter', 'people'], handel: ['quarter', 'trade'], finanzen: ['quarter', 'close'], helden: ['figures'], npcs: ['figures'], figuren: ['figures'], berichte: ['chronicle'] };
let currentStep = 'build';
function routeFromHash() {
  const [a, b] = location.hash.slice(1).split('/');
  if (OLD_SLUGS[a]) return OLD_SLUGS[a];
  const tab = Object.keys(SLUGS).find(k => SLUGS[k] === a) || 'overview';
  const step = Object.keys(STEP_SLUGS).find(k => STEP_SLUGS[k] === b);
  return [tab, step];
}
const tabFromHash = () => routeFromHash()[0];
const hashFor = (tab, step) => '#' + SLUGS[tab] + (tab === 'quarter' ? '/' + STEP_SLUGS[step || currentStep] : '');
function goTab(tab, step) {
  if (tab === 'quarter' && step) currentStep = step;
  currentTab = tab;
  const h = hashFor(tab);
  if (location.hash !== h) history.pushState(null, '', h);
  render(); window.scrollTo(0, 0);
}
window.addEventListener('popstate', () => { const [t, st] = routeFromHash(); currentTab = t; if (st) currentStep = st; render(); });

function render() {
  if (!db) return;
  renderHeader();
  document.querySelectorAll('#tabs button').forEach(b => { b.classList.toggle('active', b.dataset.tab === currentTab); b.toggleAttribute('aria-current', b.dataset.tab === currentTab); });
  const views = { overview: viewOverview, quarter: viewQuarter, buildings: viewBuildings, figures: viewFigures, chronicle: viewChronicle, admin: viewAdmin };
  $('#main').innerHTML = (views[currentTab] || viewOverview)();
  if ($('#ledger')) updateLedger();
}
/* einheitlicher Seitenkopf: Titel, eine Zeile Erklärung, Knöpfe rechts */
const pageHead = (title, sub, actions = '') => `<div class="page-head"><div><h1 class="page-title">${title}</h1>${sub ? `<p class="page-sub">${sub}</p>` : ''}</div>${actions ? `<div class="page-actions">${actions}</div>` : ''}</div>`;
const goLink = (tab, step, text) => `<a href="${hashFor(tab, step)}" data-goto="${tab}"${step ? ` data-step="${step}"` : ''}>${text}</a>`;

/* ---------------------------------------------------------------------
   Übersicht
   --------------------------------------------------------------------- */
const kindLabel = k => ({ buchung: 'Buchung', bau: 'Bau', personal: 'Personal', einwohner: 'Einwohner', notiz: 'Notiz' }[k] || k);
function changesText(ch) {
  const parts = [];
  if (!isEmptyMap(ch?.resources)) parts.push(Object.entries(ch.resources).map(([k, v]) => `${signed(v)} ${resName(k)}`).join(', '));
  if (!isEmptyMap(ch?.workers)) parts.push(Object.entries(ch.workers).map(([k, v]) => `${signed(v)} ${catName(k)}`).join(', '));
  return parts.join('; ');
}
function plannedOrders() {
  const g = game();
  return db.orders.filter(o => o.year === g.year && o.quarter === g.quarter && o.status === 'geplant')
    .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
}

function peopleRows(al) {
  const cats = [...db.worker_categories].sort(bySort);
  const row = (name, t, used, fr, cls = '') => `<tr class="${cls}"><td>${name}</td><td class="num">${fmt(t)}</td><td class="num">${fmt(used)}</td>
    <td class="num ${fr < 0 ? 'neg' : ''}"><strong>${fmt(fr)}</strong></td></tr>`;
  const sum = m => cats.reduce((a, c) => a + Number(m[c.key] || 0), 0);
  const where = k => [...db.buildings].sort(bySort).flatMap(b => {
    const out = [];
    if (operating(b) && Number(b.staff?.[k])) out.push(`${fmt(b.staff[k])} ${esc(b.name)}`);
    if (b.status === 'im_bau' && Number(b.assigned?.[k])) out.push(`${fmt(b.assigned[k])} ${esc(b.name)} (Bau)`);
    return out;
  });
  return cats.map(c => { const w = where(c.key);
    return row(`${esc(c.name)}${w.length ? `<div class="where">${w.join(' · ')}</div>` : ''}`, c.total, al.bound[c.key], al.free[c.key]); }).join('')
    + row('<strong>Zusammen</strong>', sum(al.total), sum(al.bound), sum(al.free), 'total-row');
}
const peopleTable = rows => `<div class="table-wrap"><table class="people"><thead><tr><th>Bereich</th><th class="num">Gesamt</th><th class="num">Eingesetzt</th><th class="num">Frei</th></tr></thead><tbody>${rows}</tbody></table></div>`;

function checklist(al, onlyTodo = false) {
  const items = [];
  const idle = db.buildings.filter(b => b.status === 'im_bau' && isEmptyMap(b.assigned));
  const under = db.buildings.filter(b => operating(b) && !isEmptyMap(levelOf(b, b.level)?.workers) && (al.info[b.id]?.factor ?? 1) < 1);
  const free = Object.values(al.free).reduce((a, v) => a + Math.max(0, v), 0);
  const adjusted = db.buildings.filter(b => b.prod_override && operating(b));
  const trades = plannedOrders().length;
  const item = (ok, text, step) => items.push({ ok, html: `<li class="${ok ? 'ok' : 'todo'}"><span class="tick" aria-hidden="true">${ok ? '✓' : '!'}</span>${goLink('quarter', step, text)}</li>` });
  item(!idle.length, idle.length ? `Ohne Bautrupp: ${idle.map(b => esc(b.name)).join(', ')}` : 'Alle Baustellen haben einen Bautrupp', 'build');
  item(!under.length, under.length ? `Nicht voll besetzt: ${under.map(b => esc(b.name)).join(', ')}` : 'Alle Betriebe voll besetzt', 'people');
  item(true, free ? `${fmt(free)} Einwohner sind frei` : 'Keine freien Einwohner', 'people');
  item(true, adjusted.length ? `Angepasste Erträge: ${adjusted.map(b => esc(b.name)).join(', ')}` : 'Erträge: Standard – vorher kurz prüfen', 'yields');
  item(true, trades ? `${trades} Geschäft${trades === 1 ? '' : 'e'} geplant` : 'Kein Handel geplant', 'trade');
  const fc = forecast().total - sumBooked();
  item(amounts().dukaten + fc >= 0, `Voraussichtliches Ergebnis: ${fc > 0 ? '+' : fc < 0 ? '−' : ''}${fmt(Math.abs(fc))} D`, 'close');
  if (onlyTodo) { const t = items.filter(x => !x.ok); return t.length ? `<ul class="checklist">${t.map(x => x.html).join('')}</ul>` : ''; }
  return `<ul class="checklist">${items.map(x => x.html).join('')}</ul>`;
}

function journalList(limit = 0) {
  const g = game();
  let jr = db.journal.filter(j => j.year === g.year && j.quarter === g.quarter).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  const more = limit && jr.length > limit ? jr.length - limit : 0; if (limit) jr = jr.slice(0, limit);
  if (!jr.length) return '<p class="empty">In diesem Quartal ist noch nichts verbucht.</p>';
  return `<ul class="journal">${jr.map(j => `<li><span class="badge paused">${esc(kindLabel(j.kind))}</span> ${esc(j.text)}${changesText(j.changes) ? ` <span class="small muted">(${esc(changesText(j.changes))})</span>` : ''}</li>`).join('')}</ul>
    ${more ? `<p class="small">${goLink('chronicle', null, `+ ${more} weitere im Journal`)}</p>` : ''}`;
}
const quarterResult = r => (r?.data?.finance || []).reduce((a, g) => a + g.lines.reduce((x, l) => x + l.amount, 0), 0);
const signedD = a => `${a > 0 ? '+' : a < 0 ? '−' : '±'}${fmt(Math.abs(a))} D`;

function viewOverview() {
  const g = game(), al = allocation(), E = canEdit(), R = amounts();
  const fc = forecast().total - sumBooked();
  const cats = [...db.worker_categories].sort(bySort);
  const total = cats.reduce((a, c) => a + c.total, 0), free = cats.reduce((a, c) => a + Math.max(0, al.free[c.key]), 0);
  const working = db.buildings.filter(b => operating(b) && b.level >= 1).length;
  const sites = db.buildings.filter(b => b.status === 'im_bau').length, ruins = db.buildings.filter(b => b.level < 1 && b.status !== 'im_bau').length;
  const last = [...db.reports].sort((a, b) => b.year - a.year || b.quarter - a.quarter)[0];
  const kpi = (label, value, sub, cls = '', link = '') => `<div class="kpi ${cls}">${link ? `<a class="kpi-link" ${link}></a>` : ''}<div class="kpi-label">${label}</div><div class="kpi-value">${value}</div><div class="kpi-sub">${sub}</div></div>`;
  const goods = [...db.resources].filter(r => r.key !== 'dukaten').sort(bySort).map(r =>
    `<div class="res"><div class="label">${esc(r.name)}</div><div class="value ${r.amount < 0 ? 'neg' : ''}">${fmt(r.amount)}${r.unit ? ` <span class="small muted">${esc(r.unit)}</span>` : ''}</div></div>`).join('');
  const bars = cats.map(c => {
    const used = al.bound[c.key] || 0, pct = c.total ? Math.min(100, used / c.total * 100) : 0;
    return `<div class="pop-row"><span class="pop-name">${esc(c.name)}</span><span class="pop-bar"><span style="width:${pct}%"></span></span>
      <span class="pop-num">${fmt(used)}/${fmt(c.total)}${al.free[c.key] > 0 ? ` <span class="muted">· ${fmt(al.free[c.key])} frei</span>` : al.free[c.key] < 0 ? ' <span class="neg">· überbelegt</span>' : ''}</span></div>`;
  }).join('');
  const todo = checklist(al);
  return `
  ${pageHead('Lagebild', `Wie steht es um Kabash? Stand ${qLabel(g.year, g.quarter)} · ${MONTHS[g.quarter - 1]}`,
    E ? `<button class="btn" data-action="booking">+ Ereignis</button><button class="btn primary" data-goto="quarter">Quartal planen →</button>` : '')}
  ${store.kind === 'local' ? `<div class="notice small">Demo-Modus: Die Daten liegen nur in diesem Browser. Für die gemeinsame Datenbank Supabase in <code>config.js</code> eintragen.</div>` : ''}
  <div class="kpis">
    ${kpi('Schatzkammer', `${fmt(R.dukaten)} D`, `Quartalsende voraussichtlich <strong>${fmt(R.dukaten + fc)} D</strong>`, R.dukaten < 0 ? 'bad' : '', `href="${hashFor('quarter', 'close')}" data-goto="quarter" data-step="close" aria-label="Zur Quartalsbilanz"`)}
    ${kpi('Quartalsergebnis', signedD(fc), 'Vorschau aus Posten, Betrieben und Handel', fc < 0 ? 'bad' : 'good', `href="${hashFor('quarter', 'close')}" data-goto="quarter" data-step="close" aria-label="Zur Quartalsbilanz"`)}
    ${kpi('Einwohner', `${fmt(total)}`, free ? `<strong>${fmt(free)}</strong> ohne Aufgabe` : 'alle eingesetzt', '', `href="${hashFor('quarter', 'people')}" data-goto="quarter" data-step="people" aria-label="Zu den Einwohnern"`)}
    ${kpi('Gebäude', `${working} in Betrieb`, `${sites ? `${sites} im Bau · ` : ''}${ruins} Ruinen &amp; Baupläne`, '', `href="#${SLUGS.buildings}" data-goto="buildings" aria-label="Zu den Gebäuden"`)}
  </div>
  <div class="grid two">
    <section class="card">
      <div class="card-head"><h2>Was steht an?</h2>${E ? goLink('quarter', null, 'Zum Quartal →') : ''}</div>
      ${todo || '<p class="all-good">✓ Alles erledigt – das Quartal kann abgeschlossen werden.</p>'}
    </section>
    <section class="card">
      <div class="card-head"><h2>Lager</h2>${goLink('quarter', 'trade', 'Zum Markt →')}</div>
      <div class="res-list">${goods}</div>
    </section>
    <section class="card">
      <div class="card-head"><h2>Einwohner</h2>${goLink('quarter', 'people', 'Zuordnen →')}</div>
      <div class="pop">${bars}</div>
    </section>
    <section class="card">
      ${last ? `<div class="card-head"><h2>Letzter Bericht · ${qLabel(last.year, last.quarter)}</h2>${goLink('chronicle', null, 'Öffnen →')}</div>
        <div class="last-report"><div class="lr-result ${quarterResult(last) < 0 ? 'neg' : 'pos'}">${signedD(quarterResult(last))}</div><div class="small muted">Quartalsergebnis</div>
        ${(last.data?.construction || []).filter(c => c.done).length ? `<p class="small">Fertig: ${(last.data.construction.filter(c => c.done)).map(c => esc(c.name)).join(', ')}</p>` : ''}
        ${(last.data?.warnings || []).length ? `<p class="small neg">${last.data.warnings.map(esc).join(' · ')}</p>` : ''}</div>
        <h3 class="mini-head">Journal dieses Quartals</h3>`
      : `<div class="card-head"><h2>Journal dieses Quartals</h2>${goLink('chronicle', null, 'Chronik →')}</div>`}
      ${journalList(4)}
    </section>
  </div>`;
}

/* ---------------------------------------------------------------------
   Gebäude
   --------------------------------------------------------------------- */
function buildingState(b, al) {
  const out = [];
  if (b.status === 'im_bau') out.push(`<span class="badge build">${repairs(b) ? 'In Reparatur' : 'Im Bau'}</span>`);
  else if (b.level < 1) out.push(`<span class="badge ruin">${stateName(b)}${hasUse(b.levels[0]) ? ' · nutzbar' : ''}</span>`);
  if (b.paused) out.push(`<span class="badge paused">Stillgelegt</span>`);
  else if (operating(b)) {
    const inf = al.info[b.id], needsPeople = !isEmptyMap(levelOf(b, b.level)?.workers);
    if (needsPeople && inf?.factor === 0) out.push(`<span class="badge warn">Unbesetzt</span>`);
    else if (needsPeople && inf?.factor < 1) out.push(`<span class="badge warn">Teilbesetzt ${Math.round(inf.factor * 100)} %</span>`);
    else if (b.level >= 1) out.push(`<span class="badge active">${needsPeople || !isEmptyMap(levelOf(b, 1)?.production) ? 'In Betrieb' : 'Intakt'}</span>`);
  }
  return `<span class="badges">${out.join('')}</span>`;
}

/* kurze Mengenangabe mit Kürzel, z. B. „75 D · 4 H · 40 t S₁“ */
const short = k => { const r = db.resources.find(x => x.key === k); return r?.unit || r?.name || k; };
const shortMap = m => Object.entries(m || {}).filter(([, v]) => Number(v)).map(([k, v]) => `${fmt(v)} ${short(k)}`).join(' · ');
const costLine = l => [shortMap(l.cost), sumMap(l.work) ? `${fmt(sumMap(l.work))} AK` : ''].filter(Boolean).join(' · ') || 'kostenlos';
function buildingText(b) {
  if (!b.description && !b.requirements && !b.benefit) return '';
  return `<details class="b-text"><summary>${b.description ? `<span class="b-desc">${esc(b.description)}</span>` : '<span class="muted">Beschreibung</span>'}<span class="b-more">mehr</span></summary>
    ${b.requirements ? `<p><strong>Voraussetzungen:</strong> ${esc(b.requirements)}</p>` : ''}
    ${b.benefit ? `<p><strong>Nutzen:</strong> ${esc(b.benefit)}</p>` : ''}</details>`;
}

function buildingCard(b, al, R, E) {
  const cur = levelOf(b, b.level) || {}, intact = levelOf(b, 1) || {};
  let body = `<dl class="kv">`;
  if (operating(b)) body += `
    ${isEmptyMap(cur.workers) ? '' : `<dt>Besetzung</dt><dd>${staffText(b, cur.workers)}${E ? ` <button class="linkish small" data-action="staff" data-id="${b.id}">zuordnen</button>` : ''}</dd>`}
    ${isEmptyMap(cur.upkeep) ? '' : `<dt>Verbrauch</dt><dd>${mapText(cur.upkeep)} <span class="muted small">/ Quartal</span></dd>`}
    ${isProducer(b) ? `<dt>Ertrag</dt><dd>${b.prod_override ? `<strong>${mapText(b.prod_override)}</strong> <span class="badge build">angepasst</span><br><span class="muted small">Standard: ${mapText(cur.production)}</span>`
      : staffFactor(cur.workers, b.staff) < 1 ? `<strong>${mapText(staffedYield(b))}</strong> <span class="muted small">/ Quartal</span><br><span class="muted small">voll besetzt: ${mapText(cur.production)}</span>`
      : `${mapText(cur.production)} <span class="muted small">/ Quartal</span>`}</dd>` : ''}
    ${b.level < 1 && isEmptyMap(cur.workers) && isEmptyMap(cur.production) ? `<dt>Nutzung</dt><dd>eingeschränkt nutzbar</dd>` : ''}`;
  else if (b.level < 1 && !b.paused && repairs(b)) body += `<dt>Nutzung</dt><dd class="muted">nicht nutzbar</dd>`;
  body += `</dl>`;

  if (b.status === 'im_bau') {
    const total = sumMap(intact.work), left = sumMap(b.work_left);
    const pct = total ? Math.round((total - left) / total * 100) : 0;
    body += `<div class="next"><strong>${repairs(b) ? 'Reparatur läuft' : 'Bau läuft'}</strong>
      <div class="progress"><span style="width:${pct}%"></span></div>
      <dl class="kv small">
        <dt>Noch offen</dt><dd>${mapText(b.work_left, catName)}</dd>
        <dt>Eingeteilt</dt><dd>${isEmptyMap(b.assigned) ? '<span class="neg">niemand – die Arbeit ruht</span>' : mapText(b.assigned, catName)}</dd>
        <dt>Fertig in</dt><dd>${etaText(b)}</dd>
      </dl>
      ${E ? `<button class="btn" data-action="assign" data-id="${b.id}">Bautrupp einteilen</button>` : ''}</div>`;
  } else if (b.level < 1) {
    const costOk = affordable(R, intact.cost);
    body += `<div class="next"><strong>${repairs(b) ? 'Reparatur' : 'Bau'}</strong>
      <div class="cost-line ${costOk ? '' : 'neg'}" title="${esc(mapText(intact.cost))} · ${esc(mapText(intact.work, catName))}">Kosten: ${costLine(intact)}</div>
      <dl class="kv small">
        ${afterText(intact) ? `<dt>Danach</dt><dd>${afterText(intact)}</dd>` : ''}
      </dl>
    </div>`;
  }
  if (b.notes) body += `<p class="small muted"><em>${esc(b.notes)}</em></p>`;
  const canPause = b.level >= 1 || hasUse(cur);
  const startBtn = b.level < 1 && b.status !== 'im_bau' ? `<button class="btn primary" data-action="build" data-id="${b.id}" ${affordable(R, intact.cost) ? '' : 'disabled'}
    title="${affordable(R, intact.cost) ? '' : 'Es fehlen: ' + esc(missing(R, intact.cost))}">${repairs(b) ? 'Reparieren' : 'Bauen'}</button>` : '';
  const actions = E ? `<div class="actions">${startBtn}
    ${canPause ? `<button class="btn" data-action="toggle-pause" data-id="${b.id}">${b.paused ? 'Wieder nutzen' : 'Stilllegen'}</button>` : ''}
    ${b.status === 'im_bau' ? `<button class="btn danger" data-action="cancel-build" data-id="${b.id}">${repairs(b) ? 'Reparatur' : 'Bau'} abbrechen</button>` : ''}
    <button class="btn ghost" data-action="edit-building" data-id="${b.id}">Bearbeiten</button></div>` : '';
  const img = b.image ? `<button class="b-img" data-action="zoom" data-src="${esc(b.image)}" data-title="${esc(b.name)}" aria-label="Bild von ${esc(b.name)} vergrößern"><img src="${esc(b.image)}" alt="" loading="lazy"></button>` : '';
  return `<div class="card b-card">${img}<div class="card-head"><h3>${esc(b.name)}</h3>${buildingState(b, al)}</div>${buildingText(b)}${body}${actions}</div>`;
}

/* Ertrag dieses Quartals: angepasster Wert oder Standard des aktuellen Zustands */
const standardYield = b => levelOf(b, b.level)?.production || {};
const staffedYield = b => {
  const f = staffFactor(levelOf(b, b.level)?.workers, b.staff);
  return Object.fromEntries(Object.entries(standardYield(b)).map(([k, v]) => [k, Math.floor(Number(v) * f)]));
};
const effYield = b => b.prod_override || staffedYield(b);
const isProducer = b => operating(b) && (!isEmptyMap(standardYield(b)) || !isEmptyMap(b.prod_override));

function staffText(b, need) {
  return Object.entries(need).filter(([, n]) => Number(n)).map(([k, n]) => {
    const have = Number(b.staff?.[k] || 0);
    return `<span class="${have < n ? 'neg' : ''}">${fmt(have)}/${fmt(n)} ${esc(catName(k))}</span>`;
  }).join(', ');
}
function afterText(l) {
  return [isEmptyMap(l.production) ? '' : 'Ertrag ' + mapText(l.production),
    isEmptyMap(l.upkeep) ? '' : 'verbraucht ' + mapText(l.upkeep),
    isEmptyMap(l.workers) ? '' : 'braucht ' + mapText(l.workers, catName)].filter(Boolean).join(' · ');
}
function etaText(b) {
  const per = Object.entries(b.work_left || {}).filter(([, v]) => v > 0);
  if (!per.length) return 'diesem Quartal';
  let q = 0;
  for (const [k, v] of per) { const a = Number(b.assigned?.[k] || 0); if (!a) return 'unbestimmt – es fehlt ' + catName(k); q = Math.max(q, Math.ceil(v / a)); }
  return q === 1 ? 'diesem Quartal (bei gleicher Besetzung)' : `${q} Quartalen (bei gleicher Besetzung)`;
}

function yieldTable(al, E) {
  const g = game();
  const prods = [...db.buildings].filter(isProducer).sort(bySort);
  if (!prods.length) return '<section class="card"><p class="empty">Keine Betriebe mit Ertrag.</p></section>';
  const rows = prods.map(b => {
    const std = standardYield(b), exp = staffedYield(b), eff = effYield(b);
    const f = staffFactor(levelOf(b, b.level)?.workers, b.staff);
    const keys = [...new Set([...Object.keys(std), ...Object.keys(b.prod_override || {})])];
    const note = b.paused ? '<span class="badge paused">Stillgelegt</span>' : buildingState(b, al);
    const cells = keys.map(k => E
      ? `<label class="yield"><span>${esc(resName(k))}</span><input type="number" step="any" data-yield="${b.id}" data-res="${esc(k)}" value="${eff[k] ?? 0}" class="${(eff[k] ?? 0) !== (exp[k] ?? 0) ? 'changed' : ''}"><span class="muted small">Std. ${fmt(std[k] ?? 0)}${f < 1 ? ` · bei ${Math.round(f * 100)} % Besetzung ${fmt(exp[k] ?? 0)}` : ''}</span></label>`
      : `${fmt(eff[k] ?? 0)} ${esc(resName(k))}`).join('');
    return `<tr><td><strong>${esc(b.name)}</strong><div class="small muted">${esc(levelOf(b, b.level)?.name || '')}</div></td><td>${note}</td><td><div class="yields">${cells}</div></td></tr>`;
  }).join('');
  return `<section class="card">
    <div class="card-head"><h2>Erträge in ${qLabel(g.year, g.quarter)}</h2>
      ${E ? `<div class="row"><button class="btn ghost" data-action="reset-yields">Alle auf Standard</button><button class="btn primary" data-action="save-yields">Erträge übernehmen</button></div>` : ''}</div>
    <div class="table-wrap"><table><thead><tr><th>Gebäude</th><th></th><th>Ertrag dieses Quartal</th></tr></thead><tbody>${rows}</tbody></table></div>
  </section>`;
}

let buildingFilter = 'all';
const B_FILTERS = [
  ['all', 'Alle', () => true],
  ['active', 'In Betrieb', b => b.level >= 1],
  ['ruins', 'Ruinen', b => b.level < 1 && repairs(b) && b.status !== 'im_bau'],
  ['plans', 'Baupläne', b => b.level < 1 && !repairs(b) && b.status !== 'im_bau'],
  ['site', 'Im Bau', b => b.status === 'im_bau'],
];
function viewBuildings() {
  const al = allocation(), E = canEdit(), R = amounts();
  const [, , test] = B_FILTERS.find(f => f[0] === buildingFilter) || B_FILTERS[0];
  const list = [...db.buildings].filter(test).sort(bySort);
  const groups = {};
  for (const b of list) (groups[b.category || 'Ohne Kategorie'] ||= []).push(b);
  const order = Object.keys(groups).sort((a, b) => {
    const ia = CATEGORIES.indexOf(a), ib = CATEGORIES.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
  });
  const chips = B_FILTERS.map(([id, label, t]) => { const n = db.buildings.filter(t).length;
    return n || id === 'all' ? `<button class="chip ${buildingFilter === id ? 'on' : ''}" data-action="bfilter" data-id="${id}">${label} <span class="chip-n">${n}</span></button>` : ''; }).join('');
  const html = order.map(cat => `<section><h2 class="cat-head">${esc(cat)} <span class="chip-n">${groups[cat].length}</span></h2>
    <div class="grid b-grid">${groups[cat].map(b => buildingCard(b, al, R, E)).join('')}</div></section>`).join('');
  return `${pageHead('Gebäude', 'Alle Gebäude, Ruinen und Baupläne des Lehens. Bauen, Besetzen und Erträge erledigst du im Quartal.',
      E ? `<button class="btn primary" data-action="new-building">+ Gebäude</button>` : '')}
    <div class="chips">${chips}</div>
    ${html || '<p class="empty">Keine Gebäude in dieser Ansicht.</p>'}`;
}

/* ---------------------------------------------------------------------
   Finanzen: laufende Posten und Quartalsbilanz
   --------------------------------------------------------------------- */
const perQuarter = l => Number(l.amount) * (l.cadence === 'monat' ? 3 : 1);
/* Dukaten-Bewegungen des laufenden Quartals, gruppiert wie im Kassenbuch */
function forecast() {
  const g = game(), groups = [];
  const G = (title, lines) => { const l = lines.filter(x => x.amount); if (l.length) groups.push({ title, lines: l }); };
  G('Laufende Einnahmen und Ausgaben', db.ledger.filter(l => l.active).sort(bySort).map(l => ({ text: l.name + (l.cadence === 'monat' ? ` (${fmt(Math.abs(l.amount))} D × 3 Monate)` : ''), note: l.note, amount: perQuarter(l) })));
  const ops = [];
  for (const b of [...db.buildings].filter(operating).sort(bySort)) {
    const lv = levelOf(b, b.level) || {}, f = staffFactor(lv.workers, b.staff);
    const prod = b.prod_override || Object.fromEntries(Object.entries(lv.production || {}).map(([k, v]) => [k, Math.floor(v * f)]));
    const up = Math.ceil(Number(lv.upkeep?.dukaten || 0) * (b.prod_override ? 1 : f));
    if (up) ops.push({ text: `${b.name}: Betriebskosten`, amount: -up });
    if (Number(prod.dukaten)) ops.push({ text: `${b.name}: Ertrag`, amount: Number(prod.dukaten) });
  }
  G('Herrschaftliche Betriebe', ops);
  const trade = plannedOrders().map(o => {
    const sv = db.services.find(x => x.id === o.service_id); if (!sv) return null;
    const amt = (Number(sv.output?.dukaten || 0) - Number(sv.input?.dukaten || 0)) * o.quantity;
    const good = shortMap(sv.kind === 'verkauf' ? scale(sv.input, o.quantity) : scale(clean(Object.fromEntries(Object.entries(sv.output).filter(([k]) => k !== 'dukaten'))), o.quantity));
    return { text: `${sv.name} – ${sv.provider}${good ? ` (${good})` : ''}`, amount: amt };
  }).filter(Boolean);
  G('Handel (geplant)', trade);
  G('Löhne', db.worker_categories.filter(c => c.wage > 0).map(c => ({ text: c.name, amount: -c.wage * c.total })));
  G('Bereits verbucht in diesem Quartal', db.journal.filter(j => j.year === g.year && j.quarter === g.quarter && Number(j.changes?.resources?.dukaten))
    .map(j => ({ text: j.text, amount: Number(j.changes.resources.dukaten) })));
  const total = groups.reduce((a, gr) => a + gr.lines.reduce((x, l) => x + l.amount, 0), 0);
  return { groups, total };
}
function ledgerHtml(groups, total, totalLabel) {
  const amt = a => `<span class="amt ${a < 0 ? 'neg' : 'pos'}">${a > 0 ? '+' : a < 0 ? '−' : ''}${fmt(Math.abs(a))} D</span>`;
  return `<div class="kassenbuch">${groups.map(gr => `<div class="kb-group"><div class="kb-title">${esc(gr.title)}</div>
    ${gr.lines.map(l => `<div class="kb-line"><span class="kb-text">${esc(l.text)}${l.note ? ` <span class="muted small">(${esc(l.note)})</span>` : ''}</span><span class="kb-dots"></span>${amt(l.amount)}</div>`).join('')}
    ${gr.lines.length > 1 ? `<div class="kb-line kb-sub"><span class="kb-text">Zwischensumme</span><span class="kb-dots"></span>${amt(gr.lines.reduce((x, l) => x + l.amount, 0))}</div>` : ''}</div>`).join('')}
    <div class="kb-line kb-total"><span class="kb-text">${esc(totalLabel)}</span><span class="kb-dots"></span>${amt(total)}</div></div>`;
}
function forecastCard() {
  const g = game(), fc = forecast(), d = amounts().dukaten, end = d + fc.total - sumBooked();
  return `<section class="card"><div class="card-head"><h2>Kassenbuch ${qLabel(g.year, g.quarter)}</h2><span class="muted small">Vorschau</span></div>
    ${fc.groups.length ? ledgerHtml(fc.groups, fc.total, 'Quartalsergebnis') : '<p class="empty">Noch keine Bewegungen.</p>'}
    <div class="kb-after">Schatzkammer jetzt <strong>${fmt(d)} D</strong> → am Quartalsende <strong class="${end < 0 ? 'neg' : ''}">${fmt(end)} D</strong></div>
  </section>`;
}
function ledgerCard() {
  const E = canEdit();
  const items = db.ledger.slice().sort(bySort).map(l => `<tr class="${l.active ? '' : 'muted'}">
    <td>${E ? `<button class="linkish" data-action="edit-ledger" data-id="${l.id}">${esc(l.name)}</button>` : esc(l.name)}${l.note ? `<div class="small muted">${esc(l.note)}</div>` : ''}</td>
    <td class="small muted">${l.cadence === 'monat' ? 'monatlich' : 'je Quartal'}${l.active ? '' : ' · pausiert'}</td>
    <td class="num"><span class="${l.amount < 0 ? 'neg' : 'pos'}">${signedD(l.amount).replace('±', '')}</span></td></tr>`).join('');
  return `<section class="card"><div class="card-head"><h2>Laufende Einnahmen & Ausgaben</h2>${E ? `<button class="btn" data-action="new-ledger">+ Posten</button>` : ''}</div>
    <p class="small muted" style="margin-top:0">Abgaben, Pacht, Sold … werden bei jedem Abschluss automatisch verbucht.</p>
    ${items ? `<table><tbody>${items}</tbody></table>` : `<p class="empty">Noch keine laufenden Posten.</p>${E ? '<button class="btn" data-action="seed-ledger">Posten aus dem Discord übernehmen</button>' : ''}`}
  </section>`;
}
/* schon verbuchte Dukaten sind im aktuellen Bestand bereits enthalten */
const sumBooked = () => { const g = game(); return db.journal.filter(j => j.year === g.year && j.quarter === g.quarter).reduce((a, j) => a + Number(j.changes?.resources?.dukaten || 0), 0); };

function ledgerForm(l) {
  const isNew = !l;
  l = l || { id: uid(), name: '', amount: 0, cadence: 'quartal', note: '', active: true, sort: db.ledger.length + 1 };
  modal(isNew ? 'Laufender Posten' : `Posten: ${l.name}`, `
    <label>Bezeichnung</label><input name="name" value="${esc(l.name)}" placeholder="z. B. Gräfliche Abgaben, Sold der Wachen" required>
    <div class="form-row"><div><label>Art</label><select name="sign"><option value="1" ${l.amount >= 0 ? 'selected' : ''}>Einnahme</option><option value="-1" ${l.amount < 0 ? 'selected' : ''}>Ausgabe</option></select></div>
    <div><label>Betrag (Dukaten)</label><input name="amount" inputmode="decimal" value="${l.amount ? Math.abs(l.amount) : ''}" required></div>
    <div><label>Turnus</label><select name="cadence"><option value="quartal" ${l.cadence !== 'monat' ? 'selected' : ''}>je Quartal</option><option value="monat" ${l.cadence === 'monat' ? 'selected' : ''}>je Monat (× 3)</option></select></div></div>
    <div class="form-row"><div><label>Notiz</label><input name="note" value="${esc(l.note || '')}" placeholder="z. B. davon Alrik 8 D"></div>
    <div><label>Aktiv</label><select name="active"><option value="1" ${l.active ? 'selected' : ''}>Ja</option><option value="0" ${l.active ? '' : 'selected'}>Pausiert</option></select></div>
    <div style="max-width:9rem"><label>Reihenfolge</label><input name="sort" type="number" value="${l.sort ?? 0}"></div></div>
    ${isNew ? '' : '<p class="row"><button type="button" class="btn danger" data-del>Posten löschen</button></p>'}`, {
    onOpen: f => f.querySelector('[data-del]')?.addEventListener('click', async () => {
      if (!confirm(`„${l.name}“ löschen?`)) return; await del('ledger', l.id); $('#modal').close(); render();
    }),
    onSubmit: async f => {
      const name = val(f, 'name'); if (!name) throw new Error('Bitte eine Bezeichnung angeben.');
      const a = num(f, 'amount', NaN); if (!(a >= 0)) throw new Error('Bitte einen Betrag ab 0 angeben.');
      await put('ledger', { ...l, name, amount: a * Number(val(f, 'sign')), cadence: val(f, 'cadence'), note: val(f, 'note'), active: val(f, 'active') === '1', sort: Math.floor(num(f, 'sort', 0)) });
    } });
}

/* ---------------------------------------------------------------------
   Helden (Spielercharaktere) und NPCs
   --------------------------------------------------------------------- */
const initials = n => String(n || '?').split(/\s+/).filter(w => /^[A-ZÄÖÜ]/.test(w)).slice(0, 2).map(w => w[0]).join('') || String(n || '?')[0];
function personTile(c, E, big) {
  const pic = c.image
    ? `<button class="p-img" data-action="zoom" data-src="${esc(c.image)}" data-title="${esc(c.name)}" aria-label="Bild von ${esc(c.name)} vergrößern"><img src="${esc(c.image)}" alt="" loading="lazy"></button>`
    : `<div class="p-img p-initials" aria-hidden="true">${esc(initials(c.name))}</div>`;
  if (big) {
    const t = (c.details?.titles || []).filter(x => x !== c.title && !c.name.includes(x));
    const portrait = c.image ? `<div class="p-img"><img src="${esc(c.image)}" alt="" loading="lazy"></div>` : `<div class="p-img p-initials" aria-hidden="true">${esc(initials(c.details?.short || c.name))}</div>`;
    return `<article class="person hero"><button class="hero-open" data-action="hero" data-id="${c.id}" aria-label="Heldenblatt von ${esc(c.name)} öffnen">${portrait}
      <div class="p-body"><h3>${esc(c.name)}</h3>
        ${c.title ? `<div class="p-title">${esc(c.title)}</div>` : ''}
        ${t.length ? `<div class="ribbons small-ribbons">${t.slice(0, 4).map(x => `<span class="ribbon">${esc(x)}</span>`).join('')}${t.length > 4 ? `<span class="ribbon more">+${t.length - 4}</span>` : ''}</div>` : ''}
        <span class="hero-link">Heldenblatt öffnen</span></div></button></article>`;
  }
  return `<article class="person ${big ? 'hero' : ''}">${pic}
    <div class="p-body"><h3>${esc(c.name)}</h3>
      ${c.title ? `<div class="p-title">${esc(c.title)}</div>` : ''}
      ${c.notes ? `<p class="p-notes">${esc(c.notes)}</p>` : ''}
      ${E ? `<button class="linkish small" data-action="edit-person" data-id="${c.id}">bearbeiten</button>` : ''}</div></article>`;
}
function heroSheet(c) {
  const E = canEdit(), d = c.details || {};
  const portrait = c.image ? `<img src="${esc(c.image)}" alt="Porträt von ${esc(c.name)}">` : `<div class="sheet-initials">${esc(initials(d.short || c.name))}</div>`;
  modal('Heldenblatt', `<div class="sheet">
    <div class="sheet-portrait">${portrait}</div>
    <div class="sheet-main">
      <div class="sheet-name">${esc(c.name)}</div>
      ${c.title ? `<div class="sheet-role">${esc(c.title)}</div>` : ''}
      ${(d.titles || []).length ? `<h3>Titel & Würden</h3><ul class="honours">${d.titles.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${d.description ? `<h3>Über ${esc(d.short || c.name)}</h3><p class="sheet-desc">${esc(d.description)}</p>` : ''}
      ${c.notes ? `<p class="sheet-desc">${esc(c.notes)}</p>` : ''}
      ${E ? `<p><button type="button" class="btn" data-sheet-edit>Heldenblatt bearbeiten</button></p>` : ''}
    </div></div>`, { wide: true, onOpen: f => f.querySelector('[data-sheet-edit]')?.addEventListener('click', () => { $('#modal').close(); personForm(c); }) });
}

function viewFigures() {
  const E = canEdit();
  const chars = allCharacters();
  const heroes = chars.filter(c => c.kind === 'held').sort(bySort);
  const npcs = chars.filter(c => c.kind !== 'held').sort(bySort);
  const groups = {};
  for (const c of npcs) (groups[c.group_name || 'Weitere'] ||= []).push(c);
  const npcHtml = Object.entries(groups).map(([gname, cs]) => `<h3 class="sub-head">${esc(gname)}</h3>
    <div class="people-grid">${cs.map(c => personTile(c, E, false)).join('')}</div>`).join('');
  const add = E && heroes.length < 4 ? `<button class="person add-tile" data-action="new-person" data-kind="held"><span>+</span>Held anlegen</button>` : '';
  return `${pageHead('Charaktere', 'Die Helden von Kabash und die Menschen, mit denen sie zu tun haben.',
      E ? `<button class="btn" data-action="new-person" data-kind="held">+ Held</button><button class="btn primary" data-action="new-person" data-kind="npc">+ NPC</button>` : '')}
    <section><h2 class="cat-head">Helden <span class="chip-n">${heroes.length}</span></h2>
      <div class="people-grid heroes">${heroes.map(c => personTile(c, E, true)).join('')}${add}</div></section>
    <section><h2 class="cat-head">NPCs <span class="chip-n">${npcs.length}</span></h2>
      ${npcHtml || `<div class="card"><p class="empty">Noch keine NPCs.</p></div>`}</section>`;
}
function personForm(c, kind = 'npc') {
  const isNew = !c; kind = c?.kind || kind;
  const hero = kind === 'held';
  c = c || { id: uid(), kind, name: '', title: '', group_name: '', player: '', image: '', notes: '', sort: allCharacters().length + 1 };
  const groups = [...new Set(allCharacters().map(x => x.group_name).filter(Boolean))];
  modal(isNew ? (hero ? 'Held anlegen' : 'NPC anlegen') : c.name, `
    <div class="form-row"><div><label>Name</label><input name="name" value="${esc(c.name)}" required></div>
    <div><label>${hero ? 'Profession / Rolle' : 'Amt / Rolle'}</label><input name="title" value="${esc(c.title)}" placeholder="${hero ? 'z. B. Lehnsherrin, Magierin' : 'z. B. Büttel'}"></div>
    ${hero ? ''
      : `<div><label>Gruppe</label><input name="group_name" list="grp-list" value="${esc(c.group_name)}" placeholder="z. B. Verwaltung, Eisenbund"><datalist id="grp-list">${groups.map(x => `<option value="${esc(x)}">`).join('')}</datalist></div>`}</div>
    ${imageField(c.image, hero ? 'Porträt' : 'Bild')}
    ${hero ? `<div class="form-row"><div><label>Rufname</label><input name="short" value="${esc(c.details?.short || '')}" placeholder="z. B. Lydia – für Monogramm und Überschriften"></div></div>
    <label>Titel & Würden <span class="muted small">(je Zeile einer – auch Heldentaten als griffiger Titel)</span></label>
    <textarea name="titles" rows="8" placeholder="Kampfschwester der Amazonen zu Kurkum">${esc((c.details?.titles || []).join('\n'))}</textarea>
    <label>Beschreibung</label><textarea name="description" rows="4" placeholder="Herkunft, Erscheinung, Wesen …">${esc(c.details?.description || '')}</textarea>` : ''}
    <label>Notizen</label><textarea name="notes" rows="3" placeholder="Kurzbeschreibung, Eigenheiten, wichtige Beziehungen …">${esc(c.notes || '')}</textarea>
    <div class="form-row"><div style="max-width:9rem"><label>Reihenfolge</label><input name="sort" type="number" value="${c.sort ?? 0}"></div></div>
    ${isNew ? '' : `<p class="row">${c.builtin && db.characters.some(x => x.id === c.id) ? `<button type="button" class="btn ghost" data-reset title="Eigene Änderungen verwerfen und die im Code hinterlegte Fassung anzeigen">Auf eingebaute Fassung zurücksetzen</button>` : ''}<span class="spacer"></span><button type="button" class="btn danger" data-del>${hero ? 'Held' : 'NPC'} löschen</button></p>`}`, {
    onOpen: f => { wireImageField(f);
      f.querySelector('[data-reset]')?.addEventListener('click', async () => {
        if (!confirm(`Eigene Änderungen an „${c.name}“ verwerfen? Danach gilt wieder die eingebaute Fassung (Titel, Beschreibung, Bild).`)) return;
        await del('characters', c.id); $('#modal').close(); render(); toast('Eingebaute Fassung wiederhergestellt.');
      });
      f.querySelector('[data-del]')?.addEventListener('click', async () => {
      if (!confirm(`„${c.name}“ löschen?`)) return;
      if (c.builtin) await put('characters', { ...plainRow(c), details: { ...(c.details || {}), hidden: true } });   // eingebaute nur ausblenden
      else await del('characters', c.id);
      $('#modal').close(); render(); }); },
    onSubmit: async f => {
      const name = val(f, 'name'); if (!name) throw new Error('Bitte einen Namen angeben.');
      await put('characters', { ...plainRow(c), name, title: val(f, 'title'), player: '', group_name: hero ? '' : val(f, 'group_name'),
        image: imageValue(f), notes: val(f, 'notes'), sort: Math.floor(num(f, 'sort', 0)),
        details: hero ? {
          ...(c.details || {}), short: val(f, 'short'), description: val(f, 'description'),
          titles: val(f, 'titles').split('\n').map(x => x.trim()).filter(Boolean),
        } : (c.details || {}) });
    } });
}

/* ---------------------------------------------------------------------
   Einwohner
   --------------------------------------------------------------------- */
function stepPeople() {
  const al = allocation(), E = canEdit();
  const cats = [...db.worker_categories].sort(bySort);
  const input = (b, field, k, max) => E
    ? `<input type="number" min="0" max="${max}" step="1" data-staff="${b.id}" data-field="${field}" data-cat="${esc(k)}" value="${Number(b[field]?.[k] || 0)}">`
    : fmt(b[field]?.[k] || 0);
  const ops = [...db.buildings].filter(b => operating(b) && !isEmptyMap(levelOf(b, b.level)?.workers)).sort(bySort).map(b => {
    const need = levelOf(b, b.level).workers;
    const cells = Object.entries(need).filter(([, n]) => Number(n)).map(([k, n]) =>
      `<label class="yield"><span>${esc(catName(k))}</span>${input(b, 'staff', k, n)}<span class="muted small">von ${fmt(n)}</span></label>`).join('');
    return `<tr><td><strong>${esc(b.name)}</strong><div class="small muted">${stateName(b)}</div></td><td>${buildingState(b, al)}</td><td><div class="yields">${cells}</div></td></tr>`;
  }).join('');
  const sites = db.buildings.filter(b => b.status === 'im_bau').sort(bySort).map(b => {
    const cells = Object.entries(b.work_left).filter(([, n]) => Number(n)).map(([k, n]) =>
      `<label class="yield"><span>${esc(catName(k))}</span>${input(b, 'assigned', k, n)}<span class="muted small">noch ${fmt(n)} nötig</span></label>`).join('');
    return `<tr><td><strong>${esc(b.name)}</strong><div class="small muted">${repairs(b) ? 'Reparatur' : 'Neubau'}</div></td><td><span class="badge build">Im Bau</span></td><td><div class="yields">${cells}</div></td></tr>`;
  }).join('');
  return `<div class="grid people-layout">
    <section class="card"><div class="card-head"><h2>Bestand</h2>
      ${E ? `<div class="row"><button class="btn" data-action="people-event">+ Zuzug / Ereignis</button><button class="btn ghost" data-action="personnel">Umschulen</button></div>` : ''}</div>
      ${peopleTable(peopleRows(al))}</section>
    <section class="card"><div class="card-head"><h2>Wer arbeitet wo?</h2>
      ${E ? `<div class="row"><button class="btn ghost" data-action="auto-staff">Freie automatisch verteilen</button><button class="btn primary" data-action="save-staff">Zuordnung übernehmen</button></div>` : ''}</div>
      <p class="small muted" style="margin-top:0">Ein Betrieb mit weniger Leuten als nötig produziert anteilig (8 von 10 = 80 %). Bautrupps arbeiten so viel ab, wie Leute eingeteilt sind.</p>
      ${ops || sites ? `<div class="table-wrap"><table><thead><tr><th>Gebäude</th><th></th><th>Zugeordnete Einwohner</th></tr></thead><tbody>${ops}${sites}</tbody></table></div>` : '<p class="empty">Keine Gebäude, die Einwohner brauchen.</p>'}
    </section></div>`;
}

/* ---------------------------------------------------------------------
   Handel: Verkauf & Dienstleistungen
   --------------------------------------------------------------------- */
function plannedQty(sid) { return plannedOrders().filter(o => o.service_id === sid).reduce((s, o) => s + o.quantity, 0); }

/* Handel als Marktstand: je Gut eine Zeile, links Einkauf, rechts Verkauf */
const goodOf = sv => sv.kind === 'verkauf' ? Object.keys(sv.input || {})[0] : Object.keys(sv.output || {})[0];
const unitPrice = sv => sv.kind === 'verkauf' ? Number(sv.output?.dukaten || 0) : Number(sv.input?.dukaten || 0);
function planInput(sv, E) {
  const q = plannedQty(sv.id);
  if (!E) return q ? `<span class="planned">${fmt(q)} geplant</span>` : '';
  return `<input class="plan" type="number" min="0" step="1" ${sv.max_per_quarter ? `max="${sv.max_per_quarter}"` : ''} data-plan="${sv.id}" value="${q || ''}" placeholder="0" title="Menge für dieses Quartal">`;
}
function offerHtml(sv, E) {
  const sale = sv.kind === 'verkauf';
  return `<div class="offer ${plannedQty(sv.id) ? 'has-plan' : ''}">
    <div class="offer-who">${E ? `<button class="linkish" data-action="edit-trader" data-id="${sv.id}" title="Bearbeiten">${esc(sv.provider || sv.name)}</button>` : esc(sv.provider || sv.name)}
      ${sv.description ? `<span class="muted small" title="${esc(sv.description)}"> ⓘ</span>` : ''}
      <div class="small muted">${sale ? '<span class="offer-cap"></span>' : (sv.max_per_quarter ? `max. ${fmt(sv.max_per_quarter)} / Quartal` : 'unbegrenzt')}</div></div>
    <div class="offer-price ${sale ? 'pos' : ''}">${fmt(unitPrice(sv))} D</div>
    ${planInput(sv, E)}
  </div>`;
}
function stepTrade() {
  const g = game(), E = canEdit(), R = amounts();
  const act = db.services.filter(x => x.active);
  const goods = [...db.resources].filter(r => r.key !== 'dukaten').sort(bySort);
  const rows = goods.map(r => {
    const buys = act.filter(x => x.kind === 'einkauf' && goodOf(x) === r.key).sort((a, b) => unitPrice(a) - unitPrice(b));
    const sells = act.filter(x => x.kind === 'verkauf' && goodOf(x) === r.key).sort((a, b) => unitPrice(b) - unitPrice(a));
    const side = (list, kind) => list.length ? list.map(x => offerHtml(x, E)).join('')
      : `<div class="offer empty-offer">${E ? `<button class="linkish small" data-action="new-trader" data-kind="${kind}" data-res="${esc(r.key)}">+ ${kind === 'einkauf' ? 'Händler' : 'Abnehmer'} anlegen</button>` : '<span class="muted small">—</span>'}</div>`;
    return `<div class="market-row">
      <div class="market-side buy">${side(buys, 'einkauf')}</div>
      <div class="market-good"><div class="good-name">${esc(r.name)}</div><div class="good-stock">${fmt(R[r.key])}</div><div class="small muted">im Lager</div><div class="good-delta" data-delta="${esc(r.key)}"></div></div>
      <div class="market-side sell">${side(sells, 'verkauf')}</div>
    </div>`;
  }).join('');
  const services = act.filter(x => x.kind === 'dienst').sort(bySort);
  const serviceRows = services.map(sv => `<tr><td>${E ? `<button class="linkish" data-action="edit-service" data-id="${sv.id}">${esc(sv.provider)}</button>` : esc(sv.provider)}<div class="small muted">${esc(sv.name)}</div></td>
    <td>${mapText(sv.input)} → <strong>${mapText(sv.output)}</strong><div class="small muted">je Einheit${sv.max_per_quarter ? ` · max. ${fmt(sv.max_per_quarter)} / Quartal` : ''}</div></td>
    <td style="width:7rem">${planInput(sv, E)}</td></tr>`).join('');
  const inactive = db.services.filter(x => !x.active).sort(bySort);
  const servicesPlanned = services.some(sv => plannedQty(sv.id));
  return `
    ${E ? `<div class="ledger card" id="ledger">
      <div><span class="muted small">Ausgaben</span><strong class="neg" data-sum="out">0 D</strong></div>
      <div><span class="muted small">Einnahmen</span><strong class="pos" data-sum="in">0 D</strong></div>
      <div><span class="muted small">Saldo</span><strong data-sum="net">0 D</strong></div>
      <div><span class="muted small">Schatzkammer danach</span><strong data-sum="after">${fmt(R.dukaten)} D</strong></div>
      <span class="spacer"></span><span class="small muted" data-dirty hidden>nicht übernommen</span>
      <button class="btn ghost" data-action="new-trader" data-kind="einkauf" title="Neuen Händler anlegen">+ Händler</button><button class="btn ghost" data-action="new-trader" data-kind="verkauf" title="Neuen Abnehmer anlegen">+ Abnehmer</button>
      <button class="btn primary" data-action="save-plans">Übernehmen</button></div>` : ''}
    <div class="market card">
      <div class="market-row market-head"><div>Einkauf <span class="muted small">(günstigster zuerst)</span></div><div>Gut</div><div>Verkauf <span class="muted small">(bester Preis zuerst)</span></div></div>
      ${rows}
    </div>
    <details class="fold card-fold" ${servicesPlanned ? 'open' : ''}><summary>Dienstleistungen <span class="fold-count">· ${services.length}${servicesPlanned ? ' · geplant' : ''}</span></summary>
      <div class="fold-body">
      ${serviceRows ? `<table><thead><tr><th>Anbieter</th><th>Leistung</th><th>Menge</th></tr></thead><tbody>${serviceRows}</tbody></table>` : '<p class="empty">Keine Dienstleistungen.</p>'}
      ${E ? `<p><button class="btn ghost" data-action="new-service">+ Dienstleistung</button></p>` : ''}</div>
    </details>
    ${inactive.length ? `<details class="fold card-fold"><summary>Inaktive Händler & Dienste <span class="fold-count">· ${inactive.length}</span></summary><div class="fold-body"><ul>
      ${inactive.map(x => `<li>${E ? `<button class="linkish" data-action="${x.kind === 'dienst' ? 'edit-service' : 'edit-trader'}" data-id="${x.id}">${esc(x.provider)}</button>` : esc(x.provider)} – ${esc(x.name)}</li>`).join('')}</ul></div></details>` : ''}`;
}
/* Wie viel darf bei Verkäufen (und Diensten, die Güter verbrauchen) höchstens eingetragen werden?
   Grundlage: Lagerbestand + geplante Zukäufe − was andere Pläne schon von dieser Ware nehmen. */
function readPlans() {
  return [...document.querySelectorAll('[data-plan]')].map(inp => ({ inp, sv: db.services.find(x => x.id === inp.dataset.plan), q: Math.max(0, Math.floor(Number(inp.value) || 0)) }));
}
function planCaps(plans) {
  const R = amounts(), inflow = {};
  for (const { sv, q } of plans) for (const [k, v] of Object.entries(sv.output || {})) if (k !== 'dukaten') inflow[k] = (inflow[k] || 0) + v * q;
  const caps = {};
  for (const me of plans) {
    const goods = Object.entries(me.sv.input || {}).filter(([k, v]) => k !== 'dukaten' && Number(v) > 0);
    if (!goods.length) continue;
    let cap = Infinity;
    for (const [k, per] of goods) {
      const others = plans.filter(p => p !== me).reduce((a, p) => a + Number(p.sv.input?.[k] || 0) * p.q, 0);
      const ownOut = Number(me.sv.output?.[k] || 0);   // falls der Dienst dieselbe Ware auch liefert
      cap = Math.min(cap, Math.floor(Math.max(0, (R[k] ?? 0) + (inflow[k] || 0) - ownOut * me.q - others) / per + 1e-9));
    }
    if (me.sv.max_per_quarter) cap = Math.min(cap, me.sv.max_per_quarter);
    caps[me.sv.id] = cap;
  }
  return caps;
}
function updateLedger() {
  const box = $('#ledger'); if (!box) return;
  let out = 0, inc = 0; const delta = {};
  const plans = readPlans(), caps = planCaps(plans);
  for (const { inp, sv } of plans) {
    if (!(sv.id in caps)) continue;
    inp.max = caps[sv.id];
    inp.closest('.offer')?.querySelector('.offer-cap')?.replaceChildren(document.createTextNode(caps[sv.id] > 0 ? `max. ${fmt(caps[sv.id])} möglich` : 'nichts vorrätig'));
    inp.classList.toggle('over', Number(inp.value) > caps[sv.id]);
  }
  document.querySelectorAll('[data-plan]').forEach(inp => {
    const q = Math.max(0, Math.floor(Number(inp.value) || 0)); if (!q) return;
    const sv = db.services.find(x => x.id === inp.dataset.plan);
    out += Number(sv.input?.dukaten || 0) * q; inc += Number(sv.output?.dukaten || 0) * q;
    for (const [k, v] of Object.entries(sv.input || {})) if (k !== 'dukaten') delta[k] = (delta[k] || 0) - v * q;
    for (const [k, v] of Object.entries(sv.output || {})) if (k !== 'dukaten') delta[k] = (delta[k] || 0) + v * q;
  });
  const set = (k, v) => box.querySelector(`[data-sum=${k}]`).textContent = v;
  set('out', fmt(out) + ' D'); set('in', fmt(inc) + ' D');
  const net = inc - out; set('net', (net > 0 ? '+' : '') + fmt(net) + ' D');
  box.querySelector('[data-sum=net]').className = net < 0 ? 'neg' : net > 0 ? 'pos' : '';
  const after = amounts().dukaten - out + inc; set('after', fmt(after) + ' D');
  box.querySelector('[data-sum=after]').className = after < 0 ? 'neg' : '';
  const R = amounts();
  document.querySelectorAll('[data-delta]').forEach(el => {
    const k = el.dataset.delta, d = delta[k] || 0, rest = (R[k] ?? 0) + d;
    el.innerHTML = d ? `<span class="rest-arrow">→</span> <strong>${fmt(rest)}</strong> nach Handel <span class="small">(${d > 0 ? '+' : '−'}${fmt(Math.abs(d))})</span>` : '';
    el.className = 'good-delta ' + (rest < 0 ? 'neg' : d > 0 ? 'pos' : d < 0 ? 'down' : '');
  });
}
function plansDirty() {
  return [...document.querySelectorAll('[data-plan]')].some(inp => Math.max(0, Math.floor(Number(inp.value) || 0)) !== plannedQty(inp.dataset.plan));
}

/* ---------------------------------------------------------------------
   Quartalsberichte
   --------------------------------------------------------------------- */
const DISCORD_ICON = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M19.3 5.3A16.6 16.6 0 0 0 15.2 4l-.5 1a15.4 15.4 0 0 0-5.4 0l-.5-1a16.5 16.5 0 0 0-4.1 1.3C2.1 9.2 1.4 13 1.7 16.8a16.7 16.7 0 0 0 5 2.5l1.1-1.7a10.8 10.8 0 0 1-1.7-.8l.4-.3a11.9 11.9 0 0 0 10.2 0l.4.3a10.8 10.8 0 0 1-1.7.8l1.1 1.7a16.6 16.6 0 0 0 5-2.5c.4-4.4-.7-8.2-3-11.5zM8.5 14.5c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2zm7 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2z"/></svg>';
function viewChronicle() {
  const g = game(), E = canEdit();
  const reps = [...db.reports].sort((a, b) => b.year - a.year || b.quarter - a.quarter);
  const sel = reps.find(r => r.id === openReportId) || reps[0];
  const list = reps.map(r => `<button class="rep-item ${r.id === sel?.id ? 'on' : ''}" data-action="open-report" data-id="${r.id}">
    <span>${qLabel(r.year, r.quarter)}${r.data?.discord_posted_at ? ' <span class="dc-mark" title="in Discord gepostet">' + DISCORD_ICON + '</span>' : ''}</span><span class="small ${quarterResult(r) < 0 ? 'neg' : 'pos'}">${signedD(quarterResult(r))}</span></button>`).join('');
  return `${pageHead('Chronik', 'Was im laufenden Quartal geschehen ist – und die Berichte aller abgeschlossenen Quartale.',
      E ? `<button class="btn" data-action="booking">+ Ereignis</button>` : '')}
    <details class="fold card-fold" open><summary>Journal ${qLabel(g.year, g.quarter)} <span class="fold-count">· laufendes Quartal</span></summary>
      <div class="fold-body">${journalList()}</div></details>
    ${reps.length ? `<div class="report-layout" style="margin-top:1rem">
      <nav class="report-list no-print" aria-label="Quartalsberichte">${list}</nav>
      <div>${renderReport(sel)}<div class="actions no-print"><button class="btn" onclick="window.print()">Drucken / als PDF</button>
        ${E ? `<button class="btn discord-btn" data-action="discord-post" data-id="${sel.id}">${DISCORD_ICON} In Discord posten</button>
        ${sel.data?.discord_posted_at ? `<span class="small muted">gepostet am ${new Date(sel.data.discord_posted_at).toLocaleDateString('de-DE')}</span>` : ''}` : ''}</div></div></div>`
    : `<section class="card" style="margin-top:1rem"><p class="empty">Noch keine Berichte. Der erste entsteht, wenn ${qLabel(g.year, g.quarter)} abgeschlossen wird.</p></section>`}`;
}

function renderReport(r) {
  const d = r.data || {};
  const keys = [...new Set([...Object.keys(d.start?.resources || {}), ...Object.keys(d.end?.resources || {})])];
  const tone = x => x > 0 ? 'pos' : x < 0 ? 'neg' : '';
  const resRows = keys.map(k => {
    const a = d.start?.resources?.[k] ?? 0, b = d.end?.resources?.[k] ?? 0, diff = b - a;
    return `<tr><td>${esc(d.names?.resources?.[k] || resName(k))}</td><td class="num">${fmt(a)}</td><td class="num">${fmt(b)}</td>
      <td class="num ${tone(diff)}">${diff ? signed(diff) : '±0'}</td></tr>`;
  }).join('');
  const wRows = Object.keys(d.end?.workers || {}).map(k => {
    const a = d.start?.workers?.[k] ?? 0, b = d.end?.workers?.[k] ?? 0, diff = b - a;
    return `<tr><td>${esc(d.names?.workers?.[k] || catName(k))}</td><td class="num">${fmt(b)}</td><td class="num ${tone(diff)}">${diff ? signed(diff) : '±0'}</td>
      <td class="num">${fmt(d.bound?.[k] ?? 0)}</td><td class="num">${fmt(b - (d.bound?.[k] ?? 0))}</td></tr>`;
  }).join('');
  const li = (arr, f) => arr?.length ? `<ul>${arr.map(f).join('')}</ul>` : '<p class="empty">—</p>';
  const tradeLine = o => `<li>${o.ok ? '' : '<span class="neg">'}${fmt(o.done ?? o.quantity)}${o.done != null && o.done !== o.quantity ? ` von ${fmt(o.quantity)}` : ''} × ${esc(o.name)} (${esc(o.provider)})${o.ok || o.done ? `: ${esc(o.output_text)} für ${esc(o.input_text)}` : ''}${o.reason ? ` – ${esc(o.reason)}` : ''}${o.ok ? '' : '</span>'}</li>`;
  return `<article class="report">
    <h2>Quartalsbericht ${qLabel(r.year, r.quarter)}</h2>
    <div class="sub">${esc(d.title || DEFAULT_TITLE)} · ${MONTHS[r.quarter - 1]}</div>
    ${d.finance?.length ? `<h3>Einnahmen & Ausgaben</h3>${ledgerHtml(d.finance, d.finance.reduce((a, g) => a + g.lines.reduce((x, l) => x + l.amount, 0), 0), 'Quartalsergebnis')}` : ''}
    <h3>Bauwesen</h3>
    ${li(d.construction, c => `<li><strong>${esc(c.name)}</strong>: ${c.done ? `${c.repair === false ? 'fertig gebaut' : c.repair ? 'repariert – jetzt intakt' : `fertiggestellt – jetzt <em>${esc(c.level_name)}</em>`}${c.staff_text ? ` (${esc(c.staff_text)})` : ''}` : c.idle ? `<span class="neg">Arbeit ruhte – kein Bautrupp eingeteilt</span> (offen: ${esc(c.left_text)})` : `${c.repair === false ? 'Bau' : 'Reparatur'} – gearbeitet haben ${esc(c.worked_text)}, noch offen: ${esc(c.left_text)}`}</li>`)}
    ${d.started?.length ? `<p class="small">Begonnen: ${d.started.map(esc).join(', ')}</p>` : ''}
    <h3>Erträge der Betriebe</h3>
    ${li(d.production, p => `<li><strong>${esc(p.name)}</strong>${p.level_name ? ` (${esc(p.level_name)})` : ''}: ${p.ok ? `${esc(p.production_text)}${p.staffing ? ` <span class="muted">– ${esc(p.staffing)}</span>` : ''}${p.standard_text ? ` <span class="muted">(Standard: ${esc(p.standard_text)})</span>` : ''}${p.upkeep_text && p.upkeep_text !== '—' ? ` <span class="muted">bei Verbrauch von ${esc(p.upkeep_text)}</span>` : ''}` : `<span class="neg">${esc(p.reason)}</span>`}</li>`)}
    ${d.sales?.length ? `<h3>Verkäufe</h3>${li(d.sales, tradeLine)}` : ''}
    ${d.orders?.length ? `<h3>Einkäufe & Dienstleistungen</h3>${li(d.orders, tradeLine)}` : ''}
    ${d.wages?.length ? `<h3>Löhne</h3>${li(d.wages, w => `<li>${esc(w.name)}: ${fmt(w.amount)} Dukaten</li>`)}` : ''}
    ${!d.journal?.length ? '' : `<h3>Buchungen & Ereignisse</h3>`}
    ${!d.journal?.length ? '' : li(d.journal, j => `<li><span class="badge paused">${esc(kindLabel(j.kind))}</span> ${esc(j.text)}${j.changes_text ? ` <span class="small muted">(${esc(j.changes_text)})</span>` : ''}</li>`)}
    ${d.warnings?.length ? `<h3>Hinweise</h3><ul>${d.warnings.map(w => `<li class="neg">${esc(w)}</li>`).join('')}</ul>` : ''}
    <h3>Ressourcen</h3>
    <table><thead><tr><th>Ressource</th><th class="num">Quartalsbeginn</th><th class="num">Quartalsende</th><th class="num">Veränderung</th></tr></thead><tbody>${resRows}</tbody></table>
    <h3>Einwohner</h3>
    <table><thead><tr><th>Bereich</th><th class="num">Bestand</th><th class="num">Veränderung</th><th class="num">Eingesetzt</th><th class="num">Frei</th></tr></thead><tbody>${wRows}</tbody></table>
  </article>`;
}

/* ---------------------------------------------------------------------
   Quartal: geführter Ablauf in fünf Schritten
   --------------------------------------------------------------------- */
function stepBuild() {
  const al = allocation(), E = canEdit(), R = amounts();
  const sites = db.buildings.filter(b => b.status === 'im_bau').sort(bySort);
  const options = db.buildings.filter(b => b.level < 1 && b.status !== 'im_bau').sort((a, b) =>
    (affordable(R, levelOf(b, 1)?.cost) ? 0 : 1) - (affordable(R, levelOf(a, 1)?.cost) ? 0 : 1) || bySort(a, b));
  const thumb = b => b.image ? `<img class="thumb" src="${esc(b.image)}" alt="" loading="lazy">` : `<span class="thumb thumb-empty" aria-hidden="true">${esc(initials(b.name))}</span>`;
  const siteRows = sites.map(b => {
    const it = levelOf(b, 1) || {}, tot = sumMap(it.work), left = sumMap(b.work_left), pct = tot ? Math.round((tot - left) / tot * 100) : 0;
    return `<div class="list-row">${thumb(b)}
      <div class="lr-main"><div class="lr-title">${esc(b.name)} <span class="badge build">${repairs(b) ? 'Reparatur' : 'Neubau'}</span></div>
        <div class="progress"><span style="width:${pct}%"></span></div>
        <div class="small muted">Noch offen: ${mapText(b.work_left, catName)} · fertig in ${etaText(b)}</div></div>
      <div class="lr-side"><div class="small ${isEmptyMap(b.assigned) ? 'neg' : ''}">${isEmptyMap(b.assigned) ? 'kein Bautrupp' : mapText(b.assigned, catName)}</div>
        ${E ? `<div class="row"><button class="btn" data-action="assign" data-id="${b.id}">Bautrupp</button><button class="btn ghost danger" data-action="cancel-build" data-id="${b.id}" title="Abbrechen">✕</button></div>` : ''}</div></div>`;
  }).join('');
  const optRows = options.map(b => {
    const it = levelOf(b, 1) || {}, ok = affordable(R, it.cost);
    return `<div class="list-row ${ok ? '' : 'dim'}">${thumb(b)}
      <div class="lr-main"><div class="lr-title">${esc(b.name)} <span class="badge ${repairs(b) ? 'ruin' : 'paused'}">${repairs(b) ? 'Ruine' : 'Bauplan'}</span>${b.category ? ` <span class="small muted">${esc(b.category)}</span>` : ''}</div>
        <div class="cost-line ${ok ? '' : 'neg'}">${costLine(it)}${ok ? '' : ` · es fehlen ${esc(missing(R, it.cost))}`}</div>
        ${afterText(it) ? `<div class="small muted">Danach: ${afterText(it)}</div>` : ''}</div>
      <div class="lr-side">${E ? `<button class="btn ${ok ? 'primary' : ''}" data-action="build" data-id="${b.id}" ${ok ? '' : 'disabled'}>${repairs(b) ? 'Reparieren' : 'Bauen'}</button>` : ''}</div></div>`;
  }).join('');
  return `<div class="grid two">
    <section class="card"><div class="card-head"><h2>Laufende Baustellen</h2><span class="chip-n">${sites.length}</span></div>
      ${siteRows || '<p class="empty">Gerade wird nichts gebaut.</p>'}
      <p class="hint">Gebaut wird in Arbeitern: Braucht eine Reparatur 10 Handwerker und du teilst 8 ein, bleiben 2 fürs nächste Quartal.</p></section>
    <section class="card"><div class="card-head"><h2>Mögliche Projekte</h2>${goLink('buildings', null, 'Katalog mit Bildern →')}</div>
      ${optRows || '<p class="empty">Keine Ruinen oder Baupläne. Neue Baupläne legst du im Gebäudekatalog an.</p>'}</section>
  </div>`;
}
function stepYields() {
  return `${yieldTable(allocation(), canEdit())}
    <p class="hint">Vorausgefüllt mit dem Standardertrag – bei Teilbesetzung anteilig. Bei guter oder schlechter Ernte hier anpassen; nach dem Abschluss gilt wieder der Standard.</p>`;
}
function stepClose() {
  const g = game(), E = canEdit(), al = allocation();
  return `<div class="grid two">
    <div>
      <section class="card close-card"><h2>Vor dem Abschluss</h2>
        ${checklist(al)}
        ${E ? `<button class="btn primary big wide" data-action="end-quarter">${qLabel(g.year, g.quarter)} abschließen</button>
        <p class="hint">Dann wird gehandelt, produziert, verkauft, verbucht und gebaut – und der Quartalsbericht entsteht. Der letzte Abschluss lässt sich in der Verwaltung rückgängig machen.</p>` : ''}
      </section>
      ${ledgerCard()}
    </div>
    ${forecastCard()}
  </div>`;
}
const STEPS = [
  { id: 'build', label: 'Bauen', view: stepBuild, status: () => {
      const s = db.buildings.filter(b => b.status === 'im_bau'), idle = s.filter(b => isEmptyMap(b.assigned)).length;
      return idle ? [`${idle} ohne Trupp`, true] : [s.length ? `${s.length} Baustelle${s.length === 1 ? '' : 'n'}` : 'nichts im Bau']; } },
  { id: 'people', label: 'Einwohner', view: stepPeople, status: () => {
      const al = allocation(), under = Object.values(al.info).filter(i => i.role === 'betrieb' && i.factor < 1 && !isEmptyMap(i.need)).length;
      const free = Object.values(al.free).reduce((a, v) => a + Math.max(0, v), 0);
      return under ? [`${under} unterbesetzt`, true] : [free ? `${free} frei` : 'alle eingesetzt']; } },
  { id: 'yields', label: 'Erträge', view: stepYields, status: () => {
      const n = db.buildings.filter(b => b.prod_override && operating(b)).length; return [n ? `${n} angepasst` : 'Standard']; } },
  { id: 'trade', label: 'Handel', view: stepTrade, status: () => { const n = plannedOrders().length; return [n ? `${n} geplant` : 'nichts geplant']; } },
  { id: 'close', label: 'Abschluss', view: stepClose, status: () => { const fc = forecast().total - sumBooked(); return [signedD(fc), fc < 0]; } },
];
function viewQuarter() {
  const g = game(), E = canEdit();
  const idx = Math.max(0, STEPS.findIndex(s => s.id === currentStep)), st = STEPS[idx];
  const nav = STEPS.map((s, i) => { const [txt, warn] = s.status();
    return `<button class="step ${i === idx ? 'on' : ''} ${i < idx ? 'past' : ''}" data-goto="quarter" data-step="${s.id}" ${i === idx ? 'aria-current="step"' : ''}>
      <span class="step-n">${i + 1}</span><span class="step-txt"><span class="step-label">${s.label}</span><span class="step-status ${warn ? 'warn' : ''}">${txt}</span></span></button>`; }).join('');
  const prev = STEPS[idx - 1], next = STEPS[idx + 1];
  return `${pageHead('Quartal planen', `${qLabel(g.year, g.quarter)} · ${MONTHS[g.quarter - 1]} – Schritt für Schritt durchgehen, dann abschließen.`,
      E ? `<button class="btn" data-action="booking">+ Ereignis</button>` : '')}
    <nav class="stepper" aria-label="Schritte des Quartals">${nav}</nav>
    <div class="step-body">${st.view()}</div>
    <div class="step-foot">
      ${prev ? `<button class="btn ghost" data-goto="quarter" data-step="${prev.id}">← ${prev.label}</button>` : '<span></span>'}
      ${next ? `<button class="btn primary" data-goto="quarter" data-step="${next.id}">Weiter: ${next.label} →</button>` : ''}
    </div>`;
}

/* ---------------------------------------------------------------------
   Discord: Quartalsbericht als Embeds posten
   Die Webhook-Adresse liegt geschützt in „private_settings“ (nur für
   Angemeldete lesbar) bzw. im Demo-Modus im eigenen Browser.
   --------------------------------------------------------------------- */
const WEBHOOK_KEY = 'discord_webhook';
let privateSettings = null;
async function getSetting(key) {
  if (store.kind === 'local') { try { return localStorage.getItem('kabash-' + key) || ''; } catch { return ''; } }
  if (!session) return '';
  if (!privateSettings) {
    const { data, error } = await store.sb.from('private_settings').select('*');
    if (error) throw new Error('Für Discord bitte schema.sql im Supabase SQL-Editor noch einmal ausführen (Tabelle „private_settings“ fehlt).');
    privateSettings = Object.fromEntries((data || []).map(r => [r.key, r.value]));
  }
  return privateSettings[key] || '';
}
async function setSetting(key, value) {
  if (store.kind === 'local') { try { value ? localStorage.setItem('kabash-' + key, value) : localStorage.removeItem('kabash-' + key); } catch {} return; }
  const { error } = value ? await store.sb.from('private_settings').upsert({ key, value }) : await store.sb.from('private_settings').delete().eq('key', key);
  if (error) throw new Error('Speichern fehlgeschlagen: ' + error.message);
  privateSettings = { ...(privateSettings || {}), [key]: value };
}
const isWebhook = u => /^https:\/\/(?:canary\.|ptb\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+/.test(u);
const siteUrl = (path = '') => /^https?:/.test(location.protocol) ? new URL(path, location.href.split('#')[0]).href : '';

/* Bericht → Discord-Nachricht. Grenzen: 10 Embeds, 6000 Zeichen gesamt, 4096 je Beschreibung. */
function discordPayload(r) {
  const d = r.data || {}, C = { wine: 0x7a2430, gold: 0xa8802a, green: 0x3f6b3a, blue: 0x2f5470, stone: 0x6d5a43, red: 0xa0302a };
  const cut = (t, n) => t.length > n ? t.slice(0, n - 1) + '…' : t;
  const lines = (arr, n = 900) => { let out = ''; for (const l of arr) { if ((out + l).length > n) { out += '\n…'; break; } out += (out ? '\n' : '') + l; } return out; };
  const D = a => `${a > 0 ? '+' : a < 0 ? '−' : '±'}${fmt(Math.abs(a))} D`;
  const result = quarterResult(r);
  const rn = k => d.names?.resources?.[k] || resName(k), wn = k => d.names?.workers?.[k] || catName(k);
  const sumW = m => Object.values(m || {}).reduce((a, v) => a + Number(v || 0), 0);
  const done = (d.construction || []).filter(c => c.done), wip = (d.construction || []).filter(c => !c.done);
  const embeds = [];

  // 1) Überblick
  const highlights = [
    done.length ? `🏰 **Fertig:** ${done.map(c => c.name).join(', ')}` : '',
    d.started?.length ? `🔨 **Begonnen:** ${d.started.join(', ')}` : '',
    wip.length ? `🧱 **Im Bau:** ${wip.map(c => c.name).join(', ')}` : '',
    (d.journal || []).filter(j => j.kind !== 'bau').length ? `📖 **Ereignisse:** ${(d.journal || []).filter(j => j.kind !== 'bau').length}` : '',
    (d.warnings || []).length ? `⚠️ **Hinweise:** ${(d.warnings || []).length}` : '',
  ].filter(Boolean);
  const dStart = d.start?.resources?.dukaten ?? 0, dEnd = d.end?.resources?.dukaten ?? 0;
  const pStart = sumW(d.start?.workers), pEnd = sumW(d.end?.workers);
  embeds.push({
    title: cut(`📜 Quartalsbericht ${qLabel(r.year, r.quarter)}`, 256), url: siteUrl() ? siteUrl() + '#chronik' : undefined, color: C.wine,
    description: cut(`*${MONTHS[r.quarter - 1]} · ${d.title || DEFAULT_TITLE}*\n\n${highlights.join('\n') || 'Ein ruhiges Quartal.'}`, 1500),
    fields: [
      { name: '💰 Quartalsergebnis', value: `**${D(result)}**`, inline: true },
      { name: '🏦 Schatzkammer', value: `${fmt(dStart)} → **${fmt(dEnd)} D**`, inline: true },
      { name: '👥 Einwohner', value: `**${fmt(pEnd)}**${pEnd !== pStart ? ` (${pEnd > pStart ? '+' : '−'}${fmt(Math.abs(pEnd - pStart))})` : ''}`, inline: true },
    ],
    thumbnail: siteUrl() ? { url: siteUrl('img/wappen.png') } : undefined,
  });

  // 2) Einnahmen & Ausgaben
  if (d.finance?.length) embeds.push({ title: '💰 Einnahmen & Ausgaben', color: C.gold,
    fields: d.finance.slice(0, 6).map(g => ({ name: `${g.title} · ${D(g.lines.reduce((a, l) => a + l.amount, 0))}`,
      value: lines(g.lines.map(l => `${l.amount < 0 ? '🔻' : '🔹'} ${l.text} — **${D(l.amount)}**`), 1000) })),
    footer: { text: `Quartalsergebnis ${D(result)}` } });

  // 3) Bauwesen
  const build = [
    ...done.map(c => `✅ **${c.name}** – ${c.repair === false ? 'fertig gebaut' : 'repariert, jetzt intakt'}${c.staff_text ? ` (${c.staff_text})` : ''}`),
    ...wip.map(c => c.idle ? `⏸️ **${c.name}** – Arbeit ruhte (noch offen: ${c.left_text})` : `🧱 **${c.name}** – gearbeitet: ${c.worked_text}; noch offen: ${c.left_text}`),
  ];
  if (build.length) embeds.push({ title: '🏗️ Bauwesen', color: C.stone, description: lines(build, 1500) });

  // 4) Erträge
  const prod = (d.production || []).map(p => p.ok
    ? `🌾 **${p.name}**: ${p.production_text}${p.staffing ? ` *(${p.staffing})*` : ''}${p.upkeep_text && p.upkeep_text !== '—' ? ` · Verbrauch ${p.upkeep_text}` : ''}`
    : `❌ **${p.name}**: ${p.reason}`);
  if (prod.length) embeds.push({ title: '🌾 Erträge der Betriebe', color: C.green, description: lines(prod, 1500) });

  // 5) Handel
  const tl = o => `${o.ok ? '' : '⚠️ '}${fmt(o.done ?? o.quantity)}${o.done != null && o.done !== o.quantity ? `/${fmt(o.quantity)}` : ''}× ${o.name} (${o.provider})${o.done ? `: ${o.output_text} für ${o.input_text}` : ''}${o.reason ? ` – ${o.reason}` : ''}`;
  const tradeFields = [];
  if (d.sales?.length) tradeFields.push({ name: '📤 Verkäufe', value: lines(d.sales.map(tl), 1000) });
  if (d.orders?.length) tradeFields.push({ name: '📥 Einkäufe & Dienstleistungen', value: lines(d.orders.map(tl), 1000) });
  if (tradeFields.length) embeds.push({ title: '⚖️ Handel', color: C.blue, fields: tradeFields });

  // 6) Lager & Einwohner als kleine Tabellen
  const pad = (t, n, right) => { t = String(t); t = t.length > n ? t.slice(0, n - 1) + '…' : t; return right ? t.padStart(n) : t.padEnd(n); };
  const resKeys = [...new Set([...Object.keys(d.start?.resources || {}), ...Object.keys(d.end?.resources || {})])];
  const resTable = ['Gut           Beginn   Ende      ±', ...resKeys.map(k => {
    const a = d.start?.resources?.[k] ?? 0, b = d.end?.resources?.[k] ?? 0, x = b - a;
    return `${pad(rn(k), 13)}${pad(fmt(a), 7, true)}${pad(fmt(b), 7, true)}${pad(x ? (x > 0 ? '+' : '−') + fmt(Math.abs(x)) : '·', 7, true)}`; })].join('\n');
  const wKeys = Object.keys(d.end?.workers || {});
  const popTable = ['Bereich                    Anzahl  Frei', ...wKeys.map(k => {
    const n = d.end.workers[k] ?? 0, fr = n - (d.bound?.[k] ?? 0);
    return `${pad(wn(k), 26)}${pad(fmt(n), 7, true)}${pad(fmt(fr), 6, true)}`; })].join('\n');
  embeds.push({ title: '📦 Lager & Einwohner', color: C.stone, fields: [
    { name: 'Lager', value: cut('```\n' + resTable + '\n```', 1024) },
    { name: 'Einwohner', value: cut('```\n' + popTable + '\n```', 1024) },
  ] });

  // 7) Ereignisse & Hinweise
  const ev = [...(d.journal || []).filter(j => j.kind !== 'bau').map(j => `• ${j.text}${j.changes_text ? ` *(${j.changes_text})*` : ''}`), ...(d.warnings || []).map(w => `⚠️ ${w}`)];
  if (ev.length) embeds.push({ title: '📖 Ereignisse & Hinweise', color: C.red, description: lines(ev, 1500) });

  // Zeichenlimit von Discord (6000) einhalten
  const size = () => JSON.stringify(embeds.map(e => [e.title, e.description, e.footer?.text, (e.fields || []).map(f => f.name + f.value)])).length;
  for (const e of embeds) if (size() > 5800 && e.description) e.description = cut(e.description, 600);
  embeds[embeds.length - 1].footer = { text: `${d.title || DEFAULT_TITLE} · Chronik` };
  embeds[embeds.length - 1].timestamp = new Date(r.created_at || Date.now()).toISOString();
  const avatar = siteUrl('img/wappen.png');
  return { username: 'Chronist von Kabash', ...(avatar ? { avatar_url: avatar } : {}), embeds: JSON.parse(JSON.stringify(embeds)) };
}

/* Vorschau im Discord-Look */
function discordMd(t) {
  return esc(t || '').replace(/```\n?([\s\S]*?)```/g, (_, c) => `<pre>${c}</pre>`).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>').replace(/\n/g, '<br>').replace(/<pre>([\s\S]*?)<\/pre>/g, (_, c) => `<pre>${c.replace(/<br>/g, '\n')}</pre>`);
}
function discordPreview(payload) {
  const hex = n => '#' + n.toString(16).padStart(6, '0');
  return `<div class="dc"><div class="dc-head"><img src="img/wappen.png" alt=""><strong>${esc(payload.username)}</strong><span class="dc-bot">APP</span></div>
    ${payload.embeds.map(e => `<div class="dc-embed" style="border-left-color:${hex(e.color || 0x7a2430)}">
      ${e.thumbnail ? '<img class="dc-thumb" src="img/wappen.png" alt="">' : ''}
      ${e.title ? `<div class="dc-title">${discordMd(e.title)}</div>` : ''}
      ${e.description ? `<div class="dc-desc">${discordMd(e.description)}</div>` : ''}
      ${(e.fields || []).length ? `<div class="dc-fields">${e.fields.map(f => `<div class="dc-field ${f.inline ? 'inline' : ''}"><div class="dc-fname">${discordMd(f.name)}</div><div class="dc-fval">${discordMd(f.value)}</div></div>`).join('')}</div>` : ''}
      ${e.footer ? `<div class="dc-foot">${esc(e.footer.text)}</div>` : ''}</div>`).join('')}</div>`;
}
async function sendToDiscord(url, payload) {
  // als Formular mit payload_json: kein CORS-Vorabaufruf nötig; die Antwort bleibt dabei unlesbar (no-cors)
  const fd = new FormData(); fd.append('payload_json', JSON.stringify(payload));
  await fetch(url, { method: 'POST', body: fd, mode: 'no-cors' });
}
function webhookForm(after) {
  modal('Discord verbinden', `
    <p>Damit die Seite in euren Channel posten kann, braucht sie einen <strong>Webhook</strong>:</p>
    <ol class="small"><li>In Discord: Rechtsklick auf den Channel → <em>Kanal bearbeiten</em> → <em>Integrationen</em> → <em>Webhooks</em> → <em>Neuer Webhook</em></li>
      <li>Optional Namen und Bild ändern, dann <em>Webhook-URL kopieren</em></li><li>Hier einfügen und speichern</li></ol>
    <label>Webhook-URL</label><input name="url" placeholder="https://discord.com/api/webhooks/…" autocomplete="off">
    <p class="hint">${store.kind === 'local' ? 'Im Demo-Modus nur in diesem Browser gespeichert.' : 'Wird geschützt gespeichert – nur angemeldet lesbar, nicht öffentlich.'}</p>`, {
    submitLabel: 'Speichern', onSubmit: async f => {
      const u = val(f, 'url'); if (!isWebhook(u)) throw new Error('Das sieht nicht nach einer Discord-Webhook-URL aus.');
      await setSetting(WEBHOOK_KEY, u); toast('Discord verbunden.'); if (after) setTimeout(after, 50);
    } });
}
async function discordPost(id) {
  const r = db.reports.find(x => x.id === id); if (!r) return;
  let url = await getSetting(WEBHOOK_KEY);
  if (!url) return webhookForm(() => discordPost(id));
  const payload = discordPayload(r), posted = r.data?.discord_posted_at;
  modal(`Quartalsbericht ${qLabel(r.year, r.quarter)} in Discord posten`, `
    ${posted ? `<p class="notice small">Schon gepostet am ${new Date(posted).toLocaleString('de-DE')}. Ein erneutes Posten erzeugt eine zweite Nachricht.</p>` : ''}
    <p class="small muted">So erscheint die Nachricht im Channel:</p>${discordPreview(payload)}`, {
    wide: true, submitLabel: posted ? 'Erneut posten' : 'Jetzt posten', onSubmit: async () => {
      await sendToDiscord(url, payload);
      await put('reports', { ...r, data: { ...r.data, discord_posted_at: new Date().toISOString() } });
      toast('An Discord gesendet – schau kurz in den Channel.');
    } });
}

/* ---------------------------------------------------------------------
   Verwaltung (Stammdaten)
   --------------------------------------------------------------------- */
function viewAdmin() {
  const E = canEdit(), g = game();
  if (!E) return `${pageHead('Verwaltung', '')}<p class="empty">Bitte anmelden, um Stammdaten zu bearbeiten.</p>`;
  const res = [...db.resources].sort(bySort).map(r => `<tr><td>${esc(r.name)}</td><td>${esc(r.unit || '')}</td><td class="num">${fmt(r.amount)}</td>
    <td><button class="linkish small" data-action="edit-resource" data-id="${esc(r.key)}">bearbeiten</button></td></tr>`).join('');
  const cats = [...db.worker_categories].sort(bySort).map(c => `<tr><td>${esc(c.name)}</td><td class="num">${fmt(c.total)}</td><td class="num">${fmt(c.wage)}</td>
    <td><button class="linkish small" data-action="edit-category" data-id="${esc(c.key)}">bearbeiten</button></td></tr>`).join('');
  return `${pageHead('Verwaltung', 'Grundeinstellungen des Lehens: Güter, Bereiche der Einwohner, Spielstand und Sicherung.')}
  <div class="grid two">
    <section class="card"><div class="card-head"><h2>Ressourcen</h2><button class="btn" data-action="new-resource">Neu</button></div>
      <table><thead><tr><th>Name</th><th>Einheit</th><th class="num">Bestand</th><th></th></tr></thead><tbody>${res}</tbody></table>
      <p class="hint">Bestände änderst du über „+ Ereignis“, damit alles im Quartalsbericht auftaucht.</p></section>
    <section class="card"><div class="card-head"><h2>Bereiche der Einwohner</h2><button class="btn" data-action="new-category">Neu</button></div>
      <table><thead><tr><th>Bereich</th><th class="num">Anzahl</th><th class="num">Lohn/Qu.</th><th></th></tr></thead><tbody>${cats}</tbody></table>
      <p class="hint">Lohn = Dukaten je Einwohner und Quartal (0 = keine Lohnkosten). Die Anzahl änderst du über „+ Ereignis“.</p></section>
    <section class="card"><h2>Spiel</h2>
      <dl class="kv"><dt>Titel</dt><dd>${esc(g.title)}</dd><dt>Aktuell</dt><dd>${qLabel(g.year, g.quarter)}</dd></dl>
      <div class="actions"><button class="btn" data-action="edit-game">Titel / Datum ändern</button>
      <button class="btn danger" data-action="undo-quarter" ${db.reports.length ? '' : 'disabled'}>Letzten Abschluss rückgängig</button></div></section>
    <section class="card"><h2>Discord</h2>
      <p class="small">Quartalsberichte lassen sich in der Chronik mit einem Klick in euren Discord-Channel posten. Dafür braucht die Seite einen Webhook.</p>
      <div class="actions"><button class="btn" data-action="discord-setup">Webhook eintragen / ändern</button><button class="btn ghost danger" data-action="discord-remove">Entfernen</button></div></section>
    <section class="card"><h2>Sicherung</h2>
      <p class="small">Exportiert alle Daten als Datei – oder spielt eine Sicherung wieder ein (z. B. vom Demo-Modus nach Supabase).</p>
      <div class="actions"><button class="btn" data-action="export">Exportieren</button><button class="btn" data-action="import">Importieren</button>
      <button class="btn danger" data-action="reset">Auf Startdaten zurücksetzen</button></div></section>
  </div>`;
}

/* ---------------------------------------------------------------------
   Aktionen
   --------------------------------------------------------------------- */
async function addJournal(kind, text, changes = {}) {
  const g = game();
  await put('journal', { id: uid(), year: g.year, quarter: g.quarter, kind, text, changes, created_at: new Date().toISOString() });
}
async function changePeople(pop) {
  const rows = Object.entries(pop).map(([k, v]) => { const c = db.worker_categories.find(x => x.key === k); return { ...c, total: c.total + v }; });
  if (!rows.length) return;
  await put('worker_categories', rows);
  const freed = releaseExcess();
  if (freed.length) { await put('buildings', freed); toast('Zuordnungen angepasst, weil Einwohner fehlen: ' + freed.map(b => b.name).join(', ')); }
}
async function changeResources(delta) {
  const rows = [];
  for (const [k, v] of Object.entries(delta)) {
    const r = db.resources.find(x => x.key === k); if (!r || !Number(v)) continue;
    rows.push({ ...r, amount: Number(r.amount) + Number(v) });
  }
  await put('resources', rows);
}

/* Formularfelder für die Einteilung eines Bautrupps */
function crewFields(b, left, free) {
  const rows = Object.entries(left).filter(([, v]) => v > 0).map(([k, v]) => {
    const avail = Math.max(0, free[k] ?? 0);
    const def = Math.min(v, avail, b.assigned?.[k] ?? Infinity);
    return `<tr><td>${esc(catName(k))}</td><td class="num">${fmt(v)}</td><td class="num">${fmt(avail)}</td>
      <td style="width:7rem"><input name="a_${esc(k)}" type="number" min="0" max="${Math.min(v, avail)}" value="${def === Infinity ? Math.min(v, avail) : def}"></td></tr>`;
  }).join('');
  return `<table class="inline-table"><thead><tr><th>Bereich</th><th class="num">Noch offen</th><th class="num">Frei</th><th>Einteilen</th></tr></thead><tbody>${rows}</tbody></table>
    <p class="hint">Eingeteilte Arbeiter sind bis zum Quartalsende gebunden. Was nicht geschafft wird, bleibt für das nächste Quartal offen – die Einteilung wird dann übernommen.</p>`;
}
function readCrew(f, left, free) {
  const out = {};
  for (const [k, v] of Object.entries(left)) {
    if (!(v > 0)) continue;
    const n = Math.floor(num(f, 'a_' + k, 0));
    if (n < 0 || isNaN(n)) throw new Error(`Ungültige Zahl bei ${catName(k)}.`);
    if (n > Math.max(0, free[k] ?? 0)) throw new Error(`Bei ${catName(k)} sind nur ${Math.max(0, free[k] ?? 0)} frei.`);
    if (n > v) throw new Error(`Bei ${catName(k)} sind nur noch ${v} nötig.`);
    if (n) out[k] = n;
  }
  return out;
}

const actions = {
  async login() {
    modal('Anmelden', `<label>E-Mail</label><input name="email" type="email" autocomplete="username" required>
      <label>Passwort</label><input name="pw" type="password" autocomplete="current-password" required>`, {
      submitLabel: 'Anmelden', onSubmit: async f => {
        const { error } = await store.sb.auth.signInWithPassword({ email: val(f, 'email'), password: f.elements.pw.value });
        if (error) throw new Error(error.message === 'Invalid login credentials' ? 'E-Mail oder Passwort falsch.' : error.message);
      } });
  },
  async logout() { await store.sb.auth.signOut(); },

  'people-event'() { actions.booking(true); },
  async 'save-staff'() {
    const rows = new Map();
    document.querySelectorAll('[data-staff]').forEach(inp => {
      const v = Number(inp.value);
      if (inp.value === '' || !Number.isInteger(v) || v < 0) throw new Error('Bitte nur ganze Zahlen ab 0 eintragen.');
      if (v > Number(inp.max)) throw new Error(`Höchstens ${inp.max} möglich (${catName(inp.dataset.cat)}).`);
      const b = db.buildings.find(x => x.id === inp.dataset.staff);
      const row = rows.get(b.id) || { ...b, staff: { ...(b.staff || {}) }, assigned: { ...b.assigned } };
      row[inp.dataset.field][inp.dataset.cat] = v; rows.set(b.id, row);
    });
    const list = db.buildings.map(b => rows.get(b.id) || b);
    const tmp = allocation(null, list);
    const over = Object.entries(tmp.free).filter(([, f]) => f < 0).map(([k, f]) => `${catName(k)}: ${-f} zu viel`);
    if (over.length) throw new Error('Mehr zugeordnet als Einwohner da sind – ' + over.join(', '));
    const changed = [...rows.values()].map(r => ({ ...r, staff: clean(r.staff), assigned: clean(r.assigned) }))
      .filter(r => { const o = db.buildings.find(b => b.id === r.id); return JSON.stringify(clean(o.staff)) !== JSON.stringify(r.staff) || JSON.stringify(clean(o.assigned)) !== JSON.stringify(r.assigned); });
    await put('buildings', changed);
    toast(changed.length ? 'Zuordnung übernommen.' : 'Keine Änderungen.'); render();
  },
  async 'auto-staff'() {
    const rows = [];
    for (const b of [...db.buildings].filter(operating).sort(bySort)) {
      const staff = autoStaff(b);
      if (JSON.stringify(staff) !== JSON.stringify(clean(b.staff))) { const row = { ...b, staff }; rows.push(row); await put('buildings', row); }
    }
    toast(rows.length ? 'Freie Einwohner verteilt.' : 'Nichts zu verteilen.'); render();
  },
  staff(id) {
    const b = db.buildings.find(x => x.id === id), need = levelOf(b, b.level)?.workers || {}, free = allocation(b.id).free;
    const rows = Object.entries(need).filter(([, n]) => Number(n)).map(([k, n]) => {
      const max = Math.min(n, Math.max(0, free[k] ?? 0));
      return `<tr><td>${esc(catName(k))}</td><td class="num">${fmt(n)}</td><td class="num">${fmt(Math.max(0, free[k] ?? 0))}</td>
        <td style="width:7rem"><input name="s_${esc(k)}" type="number" min="0" max="${max}" value="${Math.min(Number(b.staff?.[k] || 0), max)}"></td></tr>`;
    }).join('');
    modal(`Einwohner zuordnen: ${b.name}`, `<table class="inline-table"><thead><tr><th>Bereich</th><th class="num">Bedarf</th><th class="num">Verfügbar</th><th>Zugeordnet</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="hint">Weniger als der Bedarf ist möglich – dann gibt es anteilig weniger Ertrag.</p>`, {
      onSubmit: async f => {
        const staff = {};
        for (const [k, n] of Object.entries(need)) {
          if (!Number(n)) continue;
          const v = Math.floor(num(f, 's_' + k, 0)), max = Math.min(n, Math.max(0, free[k] ?? 0));
          if (!(v >= 0) || v > max) throw new Error(`${catName(k)}: höchstens ${max}.`);
          if (v) staff[k] = v;
        }
        await put('buildings', { ...b, staff });
      } });
  },
  booking(people = false) {
    const opts = [...db.resources].sort(bySort), cats = [...db.worker_categories].sort(bySort);
    const resFields = `<details class="fold" data-fold="r"><summary>Ressourcenänderung <span class="fold-count"></span></summary>
      <div class="form-row">${opts.map(r => `<div><label>${esc(r.name)} <span class="muted small">(${fmt(r.amount)})</span></label><input name="r_${esc(r.key)}" inputmode="decimal" placeholder="±0"></div>`).join('')}</div></details>`;
    const popFields = `<details class="fold" data-fold="p"><summary>Einwohner <span class="fold-count"></span></summary>
      <div class="form-row">${cats.map(c => `<div><label>${esc(c.name)} <span class="muted small">(${fmt(c.total)})</span></label><input name="p_${esc(c.key)}" type="number" step="1" placeholder="±0"></div>`).join('')}</div></details>`;
    modal(people ? 'Zuzug / Ereignis' : 'Buchung / Ereignis', `
      <label>Beschreibung</label>
      <textarea name="text" rows="3" required placeholder="${people ? 'Was ist geschehen? z. B. Flüchtlinge aus dem Nachbarlehen, Seuche, Hochzeit im Dorf …' : 'Was ist geschehen? z. B. Steuern der Bauern, Geschenk des Grafen, Unwetter …'}"></textarea>
      ${resFields}${popFields}
      <p class="hint">Zum Aufklappen anklicken. Positive Zahlen = Zugang, negative = Abgang, in Klammern steht der aktuelle Bestand. Neue Einwohner sind zunächst frei. Ohne Zahlen wird nur eine Notiz ins Journal geschrieben.</p>`, {
      onOpen: f => {
        f.elements.text.focus();
        const upd = () => f.querySelectorAll('details.fold').forEach(d => {
          const n = [...d.querySelectorAll('input')].filter(i => Number(String(i.value).replace(',', '.'))).length;
          d.querySelector('.fold-count').textContent = n ? `· ${n} ${n === 1 ? 'Änderung' : 'Änderungen'}` : '';
        });
        f.addEventListener('input', upd);
      },
      submitLabel: 'Verbuchen', onSubmit: async f => {
        const text = val(f, 'text'); if (!text) throw new Error('Bitte eine Beschreibung angeben.');
        const delta = {}, pop = {};
        for (const r of opts) { const v = num(f, 'r_' + r.key, 0); if (isNaN(v)) throw new Error(`Ungültige Zahl bei ${r.name}`); if (v) delta[r.key] = v; }
        for (const c of cats) {
          const v = num(f, 'p_' + c.key, 0);
          if (!Number.isInteger(v)) throw new Error(`Bitte ganze Zahlen bei ${c.name}.`);
          if (c.total + v < 0) throw new Error(`${c.name} hat nur ${c.total} Einwohner.`);
          if (v) pop[c.key] = v;
        }
        await changeResources(delta);
        await changePeople(pop);
        await addJournal(isEmptyMap(delta) && isEmptyMap(pop) ? 'notiz' : (isEmptyMap(pop) ? 'buchung' : 'einwohner'), text, { resources: delta, workers: pop });
        toast('Verbucht.');
      } });
  },

  personnel() {
    const cats = [...db.worker_categories].sort(bySort);
    const opt = cats.map(c => `<option value="${esc(c.key)}">${esc(c.name)} (${c.total})</option>`).join('');
    modal('Umschulen / Personal', `
      <label>Art</label><select name="mode">
        <option value="move">Umschulen / umsetzen (von → nach)</option>
        <option value="add">Zuzug / Anwerbung</option>
        <option value="remove">Abwanderung / Verlust</option></select>
      <div class="form-row"><div><label>Von / Bereich</label><select name="from">${opt}</select></div>
      <div data-to><label>Nach</label><select name="to">${opt}</select></div>
      <div><label>Anzahl</label><input name="n" type="number" min="1" value="1"></div></div>
      <label>Kosten in Dukaten (optional)</label><input name="cost" inputmode="decimal" placeholder="0">
      <label>Notiz</label><input name="text" placeholder="z. B. Hilfsarbeiter zu Zimmerleuten ausgebildet">`, {
      submitLabel: 'Übernehmen',
      onOpen: f => { const upd = () => f.querySelector('[data-to]').hidden = f.elements.mode.value !== 'move'; f.elements.mode.onchange = upd; if (cats.some(c => c.key === 'hilfs')) f.elements.from.value = 'hilfs'; upd(); },
      onSubmit: async f => {
        const mode = val(f, 'mode'), from = val(f, 'from'), to = val(f, 'to'), n = Math.floor(num(f, 'n')), cost = num(f, 'cost', 0);
        if (!(n > 0)) throw new Error('Anzahl muss größer als 0 sein.');
        const C = k => db.worker_categories.find(c => c.key === k);
        const w = {};
        if (mode === 'move') {
          if (from === to) throw new Error('Von und Nach sind gleich.');
          if (C(from).total < n) throw new Error(`${C(from).name} hat nur ${C(from).total} Einwohner.`);
          w[from] = -n; w[to] = n;
        } else if (mode === 'add') w[from] = n;
        else { if (C(from).total < n) throw new Error(`${C(from).name} hat nur ${C(from).total} Einwohner.`); w[from] = -n; }
        await changePeople(w);
        const res = cost ? { dukaten: -cost } : {};
        if (cost) await changeResources(res);
        const label = { move: `${n} von ${C(from).name} nach ${C(to).name} umgesetzt`, add: `${n} neue Einwohner (${C(from).name})`, remove: `${n} Einwohner verloren (${C(from).name})` }[mode];
        await addJournal('personal', val(f, 'text') ? `${val(f, 'text')} – ${label}` : label, { workers: w, resources: res });
        toast('Personal angepasst.');
      } });
  },

  async 'end-quarter'() {
    const g = game();
    const idle = db.buildings.filter(b => b.status === 'im_bau' && isEmptyMap(b.assigned)).map(b => b.name);
    if (!confirm(`${qLabel(g.year, g.quarter)} wirklich abschließen?\n\nAufträge werden ausgeführt, Betriebe produzieren, Waren werden verkauft, Bautrupps arbeiten und der Quartalsbericht wird erstellt.${idle.length ? `\n\nAchtung, ohne Bautrupp: ${idle.join(', ')}` : ''}`)) return;
    await endQuarter();
  },

  build(id) {
    const b = db.buildings.find(x => x.id === id), nl = levelOf(b, 1);
    if (!nl || b.level >= 1) return;
    const R = amounts();
    if (!affordable(R, nl.cost)) return toast('Es fehlen: ' + missing(R, nl.cost), true);
    const free = allocation(b.id).free;
    const left = clean(nl.work), what = repairs(b) ? 'Reparatur' : 'Bau';
    modal(`${what}: ${b.name}`, `
      <dl class="kv"><dt>Kosten (sofort)</dt><dd>${mapText(nl.cost)}</dd><dt>Benötigte Arbeiter</dt><dd>${mapText(nl.work, catName)}</dd></dl>
      ${isEmptyMap(left) ? '<p class="small">Keine Arbeiter nötig – wird zum Quartalsende fertig.</p>' : `<h3>Bautrupp für dieses Quartal</h3>${crewFields({}, left, free)}`}
      ${hasUse(b.levels[0]) ? '<p class="small muted">Die Ruine bleibt während der Reparatur nutzbar.</p>' : ''}`, {
      submitLabel: `${what} beginnen`, onSubmit: async f => {
        const assigned = readCrew(f, left, free);
        await changeResources(scale(nl.cost, -1));
        await put('buildings', { ...b, status: 'im_bau', target_level: 1, work_left: left, assigned });
        await addJournal('bau', `${repairs(b) ? 'Reparatur begonnen' : 'Baubeginn'}: ${b.name}`, { resources: scale(nl.cost, -1) });
        toast(`${what} begonnen.`);
      } });
  },

  assign(id) {
    const b = db.buildings.find(x => x.id === id);
    const free = allocation(b.id).free;
    modal(`Bautrupp: ${b.name}`, crewFields(b, b.work_left, free), {
      onSubmit: async f => { await put('buildings', { ...b, assigned: readCrew(f, b.work_left, free) }); } });
  },

  async 'cancel-build'(id) {
    const b = db.buildings.find(x => x.id === id), tl = levelOf(b, b.target_level);
    if (!confirm(`${repairs(b) ? 'Reparatur' : 'Bau'} an „${b.name}“ abbrechen?\nDie Hälfte der Baukosten wird zurückerstattet (abgerundet), die geleistete Arbeit ist verloren.`)) return;
    const refund = Object.fromEntries(Object.entries(tl?.cost || {}).map(([k, v]) => [k, Math.floor(v / 2)]));
    await changeResources(refund);
    await put('buildings', { ...b, status: 'normal', target_level: null, work_left: {}, assigned: {} });
    await addJournal('bau', `${repairs(b) ? 'Reparatur' : 'Bau'} abgebrochen: ${b.name}`, { resources: refund });
    render();
  },

  async 'toggle-pause'(id) {
    const b = db.buildings.find(x => x.id === id);
    const row = { ...b, paused: !b.paused, staff: {} };
    if (!row.paused) row.staff = autoStaff(row);
    await put('buildings', row);
    await addJournal('notiz', `${b.name} ${b.paused ? 'wieder in Gebrauch genommen' : 'stillgelegt'}`);
    render();
  },

  async 'save-yields'() {
    const byB = {};
    document.querySelectorAll('[data-yield]').forEach(inp => {
      const v = Number(String(inp.value).replace(',', '.'));
      if (inp.value === '' || isNaN(v) || v < 0) throw new Error('Bitte nur Zahlen ab 0 eintragen.');
      (byB[inp.dataset.yield] ||= {})[inp.dataset.res] = v;
    });
    const rows = [];
    for (const [id, m] of Object.entries(byB)) {
      const b = db.buildings.find(x => x.id === id), std = staffedYield(b);
      const same = Object.keys({ ...std, ...m }).every(k => Number(m[k] ?? 0) === Number(std[k] ?? 0));
      const next = same ? null : m;
      if (JSON.stringify(next) !== JSON.stringify(b.prod_override)) rows.push({ ...b, prod_override: next });
    }
    await put('buildings', rows);
    toast(rows.length ? 'Erträge übernommen.' : 'Keine Änderungen.');
    render();
  },
  async 'reset-yields'() {
    const rows = db.buildings.filter(b => b.prod_override).map(b => ({ ...b, prod_override: null }));
    await put('buildings', rows); toast('Alle Erträge auf Standard.'); render();
  },
  zoom(_, el) { modal(el.dataset.title || 'Bild', `<img class="zoom-img" src="${esc(el.dataset.src)}" alt="">`, { wide: true }); },
  'new-person'(_, el) { personForm(null, el?.dataset.kind || 'npc'); },
  'edit-person'(id) { personForm(allCharacters().find(x => x.id === id)); },
  hero(id) { heroSheet(allCharacters().find(x => x.id === id)); },
  async 'seed-npcs'() { await put('characters', seedNpcs()); render(); },
  async 'seed-ledger'() { await put('ledger', seedData().ledger); render(); },
  'new-ledger'() { ledgerForm(null); },
  'edit-ledger'(id) { ledgerForm(db.ledger.find(x => x.id === id)); },
  'new-building'() { buildingForm(null); },
  'edit-building'(id) { buildingForm(db.buildings.find(x => x.id === id)); },

  order(id) {
    const s = db.services.find(x => x.id === id), g = game(), sale = s.kind === 'verkauf';
    const left = s.max_per_quarter ? s.max_per_quarter - plannedQty(s.id) : null;
    const [res] = Object.keys(s.input || {});
    modal(`${sale ? 'Verkauf' : 'Auftrag'}: ${s.name}`, `<p class="muted">${esc(s.provider)} · je Einheit ${mapText(s.input)} → ${mapText(s.output)}</p>
      <label>Menge</label><input name="q" type="number" min="1" ${left != null ? `max="${left}"` : ''} value="1">
      ${left != null ? `<p class="hint">Noch ${fmt(left)} in diesem Quartal möglich.</p>` : ''}
      ${sale ? `<p class="hint">Aktueller Vorrat: ${fmt(amounts()[res])} ${esc(resName(res))}. Was die Betriebe in diesem Quartal noch produzieren, kann mitverkauft werden.</p>` : ''}
      <p class="small" data-sum></p>`, {
      submitLabel: sale ? 'Verkauf einplanen' : 'Auftrag erteilen',
      onOpen: f => { const upd = () => { const q = Math.max(0, num(f, 'q')); f.querySelector('[data-sum]').textContent = `Gesamt: ${mapText(scale(s.input, q))} → ${mapText(scale(s.output, q))}`; }; f.elements.q.oninput = upd; upd(); },
      onSubmit: async f => {
        const q = Math.floor(num(f, 'q'));
        if (!(q > 0)) throw new Error('Menge muss größer als 0 sein.');
        if (left != null && q > left) throw new Error(`Höchstens ${left} möglich.`);
        await put('orders', { id: uid(), year: g.year, quarter: g.quarter, service_id: s.id, quantity: q, status: 'geplant', note: '', created_at: new Date().toISOString() });
        toast(sale ? 'Verkauf eingeplant – wird zum Quartalsende abgewickelt.' : 'Auftrag erteilt – wird zum Quartalsende ausgeführt.');
      } });
  },
  async 'cancel-order'(id) { await del('orders', id); render(); },
  async 'save-plans'() {
    const g = game(), adds = [], dels = [];
    const caps = planCaps(readPlans());
    for (const inp of document.querySelectorAll('[data-plan]')) {
      const sv = db.services.find(x => x.id === inp.dataset.plan);
      if (sv.id in caps && Number(inp.value) > caps[sv.id]) throw new Error(`${sv.name} (${sv.provider}): nur ${fmt(caps[sv.id])} vorrätig.`);
      const raw = String(inp.value).trim(), q = raw === '' ? 0 : Number(raw);
      if (!Number.isInteger(q) || q < 0) throw new Error(`${sv.provider}: bitte eine ganze Zahl ab 0 eintragen.`);
      if (sv.max_per_quarter && q > sv.max_per_quarter) throw new Error(`${sv.provider}: höchstens ${sv.max_per_quarter} pro Quartal.`);
      const old = plannedOrders().filter(o => o.service_id === sv.id);
      if (q === old.reduce((a, o) => a + o.quantity, 0)) continue;
      dels.push(...old.map(o => o.id));
      if (q) adds.push({ id: uid(), year: g.year, quarter: g.quarter, service_id: sv.id, quantity: q, status: 'geplant', note: '', created_at: old[0]?.created_at || new Date().toISOString() });
    }
    if (dels.length) await del('orders', dels);
    if (adds.length) await put('orders', adds);
    toast(dels.length || adds.length ? 'Handel für dieses Quartal geplant.' : 'Keine Änderungen.');
    render();
  },
  'new-trader'(_, el) { traderForm(null, el?.dataset.kind || 'einkauf', el?.dataset.res); },
  'edit-trader'(id) { const sv = db.services.find(x => x.id === id); traderForm(sv, sv.kind); },
  'new-service'() { serviceForm(null); },
  'edit-service'(id) { serviceForm(db.services.find(x => x.id === id)); },

  'open-report'(id) { openReportId = id; render(); },
  async 'discord-post'(id) { await discordPost(id); },
  'discord-setup'() { webhookForm(); },
  async 'discord-remove'() { if (!confirm('Discord-Verbindung entfernen?')) return; await setSetting(WEBHOOK_KEY, ''); toast('Discord-Verbindung entfernt.'); render(); },
  bfilter(id) { buildingFilter = id; render(); },

  'new-resource'() { resourceForm(null); },
  'edit-resource'(k) { resourceForm(db.resources.find(x => x.key === k)); },
  'new-category'() { categoryForm(null); },
  'edit-category'(k) { categoryForm(db.worker_categories.find(x => x.key === k)); },

  'edit-game'() {
    const g = game();
    modal('Spiel', `<label>Titel</label><input name="title" value="${esc(g.title)}">
      <div class="form-row"><div><label>Jahr (BF)</label><input name="year" type="number" value="${g.year}"></div>
      <div><label>Quartal</label><select name="quarter">${[1, 2, 3, 4].map(q => `<option value="${q}" ${q === g.quarter ? 'selected' : ''}>Q${q} – ${MONTHS[q - 1]}</option>`).join('')}</select></div></div>
      <p class="hint">Datum nur zur Korrektur ändern – normalerweise rückt es durch den Quartalsabschluss vor.</p>`, {
      onSubmit: async f => { await put('game', { ...g, title: val(f, 'title') || DEFAULT_TITLE, year: Math.floor(num(f, 'year', g.year)), quarter: Number(val(f, 'quarter')) }); } });
  },

  async 'undo-quarter'() {
    const last = [...db.reports].sort((a, b) => b.year - a.year || b.quarter - a.quarter)[0];
    if (!last?.data?.undo) return toast('Für diesen Bericht ist kein Rückgängig-Stand gespeichert.', true);
    if (!confirm(`Abschluss von ${qLabel(last.year, last.quarter)} rückgängig machen?\nAlle Änderungen seit dem Abschluss gehen verloren.`)) return;
    const u = last.data.undo;
    const after = { year: game().year, quarter: game().quarter };
    await put('resources', u.resources);
    await put('worker_categories', u.worker_categories);
    const keepIds = new Set(u.buildings.map(b => b.id));
    await del('buildings', db.buildings.filter(b => !keepIds.has(b.id)).map(b => b.id));
    await put('buildings', u.buildings);
    await del('orders', db.orders.filter(o => o.year === after.year && o.quarter === after.quarter).map(o => o.id));
    await put('orders', u.orders);
    await del('journal', db.journal.filter(j => j.year === after.year && j.quarter === after.quarter).map(j => j.id));
    await put('game', u.game);
    await del('reports', last.id);
    toast(`${qLabel(last.year, last.quarter)} ist wieder offen.`);
    render();
  },

  export() {
    const blob = new Blob([JSON.stringify({ exported_at: new Date().toISOString(), ...db }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = `kabash-sicherung-${game().year}-Q${game().quarter}.json`; a.click(); URL.revokeObjectURL(a.href);
  },
  import() {
    modal('Sicherung einspielen', `<p class="neg">Achtung: Alle aktuellen Daten werden durch die Sicherung ersetzt.</p><input name="file" type="file" accept=".json,application/json">`, {
      submitLabel: 'Einspielen', onSubmit: async f => {
        const file = f.elements.file.files[0]; if (!file) throw new Error('Bitte eine Datei wählen.');
        const data = JSON.parse(await file.text());
        if (!data.game?.length || !data.resources) throw new Error('Das sieht nicht nach einer Kabash-Sicherung aus.');
        const fresh = normalize(Object.fromEntries(TABLES.map(t => [t, data[t] || []])));
        fresh.buildings.forEach(b => { delete b.type_key; delete b.progress; });
        db = fresh; await store.replaceAll(fresh);
        toast('Sicherung eingespielt.');
      } });
  },
  async reset() {
    if (!confirm('Wirklich ALLE Daten löschen und mit den Startdaten neu beginnen?')) return;
    const fresh = seedData(); db = fresh; await store.replaceAll(fresh); render(); toast('Neu begonnen.');
  },
};

/* Bilder: verkleinert und direkt in der Datenbank gespeichert (kein extra Speicher nötig) */
function readImage(file, max = 720) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) return reject(new Error('Bitte eine Bilddatei wählen.'));
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const f = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * f); c.height = Math.round(img.height * f);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Das Bild konnte nicht gelesen werden.')); };
    img.src = url;
  });
}
/* Bildfeld für Formulare: Vorschau, Datei wählen, Adresse eintragen, entfernen */
function imageField(current, label = 'Bild') {
  return `<div class="img-field" data-img-field><label>${label}</label>
    <div class="img-field-row"><div class="img-preview">${current ? `<img src="${esc(current)}" alt="">` : '<span class="muted small">kein Bild</span>'}</div>
    <div class="img-field-ctrl"><input type="file" accept="image/*" data-img-file>
      <input name="image" value="${esc(current && !current.startsWith('data:') ? current : '')}" placeholder="…oder Bildadresse (https://… oder img/datei.jpg)">
      <input type="hidden" name="image_data" value="${esc(current?.startsWith('data:') ? current : '')}">
      <button type="button" class="linkish small" data-img-clear>Bild entfernen</button></div></div>
    <p class="hint">Hochgeladene Bilder werden verkleinert und mit gespeichert. Discord-Links laufen oft ab – lieber das Bild hochladen.</p></div>`;
}
function wireImageField(f) {
  const box = f.querySelector('[data-img-field]'); if (!box) return;
  const prev = box.querySelector('.img-preview'), data = f.elements.image_data, urlIn = f.elements.image;
  const show = src => prev.innerHTML = src ? `<img src="${esc(src)}" alt="">` : '<span class="muted small">kein Bild</span>';
  box.querySelector('[data-img-file]').onchange = async e => {
    const file = e.target.files[0]; if (!file) return;
    try { data.value = await readImage(file); urlIn.value = ''; show(data.value); } catch (ex) { toast(ex.message, true); }
  };
  urlIn.oninput = () => { data.value = ''; show(urlIn.value.trim()); };
  box.querySelector('[data-img-clear]').onclick = () => { data.value = ''; urlIn.value = ''; show(''); };
}
const imageValue = f => f.elements.image_data.value || f.elements.image.value.trim();

/* --- Formulare --- */
function buildingForm(b, asNew = false) {
  const isNew = !b || asNew;
  b = b || B('', '', 0, [L('Nicht gebaut', { kind: 'neu' }), L('Intakt')], { sort: (Math.max(0, ...db.buildings.map(x => x.sort || 0)) + 1) });
  const cats = [...new Set([...CATEGORIES, ...db.buildings.map(x => x.category).filter(Boolean)])];
  const R = db.resources, W = db.worker_categories;
  const z = b.levels[0] || {}, it = b.levels[1] || {};
  const state = b.level >= 1 ? 'intakt' : (z.kind === 'neu' ? 'neu' : 'ruine');
  const busy = b.status === 'im_bau';
  const field = (key, label, map, list, ph = 'leer = keine') => `<div><label>${label}</label><input name="${key}" value="${esc(mapToInput(map, list))}" placeholder="${ph}"></div>`;
  modal(isNew ? 'Gebäude hinzufügen' : `Bearbeiten: ${b.name}`, `
    <div class="form-row"><div><label>Name</label><input name="name" value="${esc(b.name)}" placeholder="z. B. Kornspeicher am Markt" required></div>
    <div><label>Kategorie</label><input name="category" list="cat-list" value="${esc(b.category)}" placeholder="z. B. Lager"><datalist id="cat-list">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist></div>
    <div><label>Zustand</label><select name="state" ${busy ? 'disabled' : ''}>
      <option value="intakt" ${state === 'intakt' ? 'selected' : ''}>Intakt</option>
      <option value="ruine" ${state === 'ruine' ? 'selected' : ''}>Ruine</option>
      <option value="neu" ${state === 'neu' ? 'selected' : ''}>Noch nicht gebaut</option></select></div></div>
    <fieldset><legend>Bild & Beschreibung</legend>
      ${imageField(b.image)}
      <label>Beschreibung</label><textarea name="description" rows="3" placeholder="Wie sieht das Gebäude aus, was gehört dazu?">${esc(b.description || '')}</textarea>
      <div class="form-row"><div><label>Voraussetzungen</label><textarea name="requirements" rows="2">${esc(b.requirements || '')}</textarea></div>
      <div><label>Nutzen</label><textarea name="benefit" rows="2">${esc(b.benefit || '')}</textarea></div></div>
    </fieldset>
    <p class="hint">Mengen als „Name: Zahl“, mehrere mit Komma. Ressourcen: ${R.map(r => esc(r.name)).join(', ')}. Bereiche: ${W.map(c => esc(c.name)).join(', ')}.</p>

    <fieldset><legend>Im intakten Zustand</legend>
      <div class="form-row">${field('i_workers', 'Arbeiter im Betrieb', it.workers, W)}${field('i_upkeep', 'Verbrauch pro Quartal', it.upkeep, R, 'leer = keiner')}${field('i_production', 'Ertrag pro Quartal', it.production, R, 'leer = keiner')}</div>
    </fieldset>

    <fieldset data-show="ruine neu"><legend data-build-title>Bau / Reparatur</legend>
      <div class="form-row">${field('i_cost', 'Kosten', it.cost, R, 'Dukaten: 60, Balken: 10')}${field('i_work', 'Benötigte Arbeiter', it.work, W, 'Handwerk und Bauwesen: 10')}</div>
    </fieldset>

    <fieldset data-show="ruine"><legend>Nutzung als Ruine</legend>
      <label class="check"><input type="checkbox" name="usable" ${z.usable || hasUse(z) ? 'checked' : ''}> Die Ruine ist schon nutzbar (z. B. als Lager)</label>
      <div class="form-row" data-usable>${field('r_workers', 'Arbeiter', z.workers, W)}${field('r_upkeep', 'Verbrauch pro Quartal', z.upkeep, R, 'leer = keiner')}${field('r_production', 'Ertrag pro Quartal', z.production, R, 'leer = keiner')}</div>
      <p class="hint" data-usable>Optional – z. B. ein halb verfallener Steinbruch, der schon etwas liefert. Leer lassen, wenn die Ruine nur so genutzt wird.</p>
    </fieldset>

    <div class="form-row"><div><label>Notizen</label><input name="notes" value="${esc(b.notes || '')}"></div>
    <div style="max-width:9rem"><label>Reihenfolge</label><input name="sort" type="number" value="${b.sort ?? 0}"></div></div>
    ${isNew ? '' : `<p class="row"><button type="button" class="btn" data-dup>Duplizieren</button><span class="spacer"></span><button type="button" class="btn danger" data-del>Gebäude entfernen</button></p>`}`, {
    wide: true,
    onOpen: f => {
      const upd = () => {
        const st = f.elements.state.value;
        f.querySelectorAll('[data-show]').forEach(el => el.hidden = !el.dataset.show.split(' ').includes(st));
        f.querySelector('[data-build-title]').textContent = st === 'neu' ? 'Bau' : 'Reparatur';
        f.querySelectorAll('[data-usable]').forEach(el => el.hidden = !f.elements.usable.checked);
      };
      f.elements.state.onchange = upd; f.elements.usable.onchange = upd; upd(); wireImageField(f);
      f.querySelector('[data-del]')?.addEventListener('click', async () => {
        if (!confirm(`„${b.name}“ endgültig entfernen?`)) return;
        await del('buildings', b.id); $('#modal').close(); render();
      });
      f.querySelector('[data-dup]')?.addEventListener('click', () => {
        const copy = { ...JSON.parse(JSON.stringify(b)), id: uid(), name: b.name + ' (Kopie)', status: 'normal', target_level: null, work_left: {}, assigned: {}, staff: {}, prod_override: null, paused: false, sort: (b.sort || 0) + 1 };
        $('#modal').close(); buildingForm(copy, true);
      });
    },
    onSubmit: async f => {
      const name = val(f, 'name'); if (!name) throw new Error('Bitte einen Namen angeben.');
      const st = busy ? state : val(f, 'state');
      const P = (k, list, what) => parseMap(val(f, k), list, what);
      const usable = st === 'ruine' && f.elements.usable.checked;
      const levels = [
        st === 'neu' ? L('Nicht gebaut', { kind: 'neu' })
          : L('Ruine', { kind: 'ruine', usable, ...(usable ? { workers: P('r_workers', W, 'Ruine, Arbeiter'), upkeep: P('r_upkeep', R, 'Ruine, Verbrauch'), production: P('r_production', R, 'Ruine, Ertrag') } : {}) }),
        L('Intakt', { cost: P('i_cost', R, 'Kosten'), work: P('i_work', W, 'Benötigte Arbeiter'),
          workers: P('i_workers', W, 'Arbeiter im Betrieb'), upkeep: P('i_upkeep', R, 'Verbrauch'), production: P('i_production', R, 'Ertrag') }),
      ];
      const row = { ...b, name, category: val(f, 'category'), notes: val(f, 'notes'), sort: Math.floor(num(f, 'sort', 0)), levels, level: st === 'intakt' ? 1 : 0,
        image: imageValue(f), description: val(f, 'description'), requirements: val(f, 'requirements'), benefit: val(f, 'benefit') };
      // Belegschaft an den (evtl. neuen) Bedarf anpassen
      const need = levelOf(row, row.level)?.workers || {};
      row.staff = operating(row) ? clean(Object.fromEntries(Object.entries(row.staff || {}).filter(([k]) => need[k]).map(([k, v]) => [k, Math.min(v, need[k])]))) : {};
      if (operating(row) && (isNew || row.level !== b.level)) row.staff = autoStaff(row);
      await put('buildings', row);
      if (isNew) await addJournal('notiz', `Gebäude erfasst: ${name} (${st === 'intakt' ? 'intakt' : st === 'ruine' ? 'Ruine' : 'noch nicht gebaut'})`);
    } });
}

function serviceForm(s) {
  const isNew = !s;
  s = s || { id: uid(), kind: 'dienst', provider: '', name: '', description: '', input: {}, output: {}, max_per_quarter: null, active: true, sort: db.services.length + 1 };
  modal(isNew ? 'Dienstleistung anlegen' : `Bearbeiten: ${s.name}`, `
    <div class="form-row"><div><label>Anbieter / Gebäude</label><input name="provider" value="${esc(s.provider)}" placeholder="z. B. Sägewerk am Fluss"></div>
    <div><label>Leistung</label><input name="name" value="${esc(s.name)}" placeholder="z. B. Stämme schneiden" required></div></div>
    <label>Beschreibung</label><input name="description" value="${esc(s.description || '')}">
    <label>Kosten je Einheit</label><input name="input" value="${esc(mapToInput(s.input, db.resources))}" placeholder="Dukaten: 2, Balken: 1">
    <label>Ertrag je Einheit</label><input name="output" value="${esc(mapToInput(s.output, db.resources))}" placeholder="Bretter: 3">
    <div class="form-row"><div><label>Höchstmenge pro Quartal</label><input name="max" type="number" min="0" value="${s.max_per_quarter ?? ''}" placeholder="leer = unbegrenzt"></div>
    <div><label>Reihenfolge</label><input name="sort" type="number" value="${s.sort ?? 0}"></div>
    <div><label>Aktiv</label><select name="active"><option value="1" ${s.active ? 'selected' : ''}>Ja</option><option value="0" ${s.active ? '' : 'selected'}>Nein</option></select></div></div>
    <p class="hint">Ressourcen: ${db.resources.map(r => esc(r.name)).join(', ')}</p>
    ${isNew ? '' : '<p class="row"><button type="button" class="btn danger" data-del>Dienstleistung löschen</button></p>'}`, {
    onOpen: f => f.querySelector('[data-del]')?.addEventListener('click', async () => {
      if (!confirm(`„${s.name}“ löschen?`)) return; await del('services', s.id); $('#modal').close(); render();
    }),
    onSubmit: async f => {
      const name = val(f, 'name'); if (!name) throw new Error('Bitte die Leistung benennen.');
      const max = val(f, 'max');
      await put('services', { ...s, kind: 'dienst', provider: val(f, 'provider'), name, description: val(f, 'description'),
        input: parseMap(val(f, 'input'), db.resources, 'Ressource'), output: parseMap(val(f, 'output'), db.resources, 'Ressource'),
        max_per_quarter: max === '' || Number(max) === 0 ? null : Math.floor(Number(max)), active: val(f, 'active') === '1', sort: Math.floor(num(f, 'sort', 0)) });
    } });
}

function traderForm(s, kind = 'einkauf', presetRes = null) {
  const isNew = !s, buy = kind === 'einkauf';
  const goods = [...db.resources].filter(r => r.key !== 'dukaten').sort(bySort);
  const who = buy ? 'Händler' : 'Abnehmer';
  s = s || { id: uid(), kind, provider: '', name: '', description: '', input: {}, output: {}, max_per_quarter: null, active: true, sort: (buy ? 0 : 100) + db.services.length };
  const res = s.id && !isNew ? goodOf(s) : (presetRes || goods[0]?.key);
  modal(isNew ? `${who} anlegen` : `${who}: ${s.provider}`, `
    <div class="form-row"><div><label>${who}</label><input name="provider" value="${esc(s.provider)}" placeholder="${buy ? 'z. B. Holzhändler aus Ferdok' : 'z. B. Kornhändler im Nachbarlehen'}" required></div>
    <div><label>Ware</label><select name="res">${goods.map(r => `<option value="${esc(r.key)}" ${r.key === res ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></div></div>
    <div class="form-row"><div><label>${buy ? 'Einkaufspreis' : 'Verkaufspreis'} je Stück (Dukaten)</label><input name="price" inputmode="decimal" value="${isNew ? '' : unitPrice(s)}" required></div>
    <div><label>Höchstmenge pro Quartal</label><input name="max" type="number" min="0" value="${s.max_per_quarter ?? ''}" placeholder="leer = unbegrenzt"></div>
    <div><label>Aktiv</label><select name="active"><option value="1" ${s.active ? 'selected' : ''}>Ja</option><option value="0" ${s.active ? '' : 'selected'}>Nein</option></select></div></div>
    <label>Notiz</label><input name="description" value="${esc(s.description || '')}" placeholder="${buy ? 'z. B. liefert nur im Sommer' : 'z. B. kauft nur im Frühjahr'}">
    <p class="hint">Preise kannst du jederzeit ändern, etwa bei Marktschwankungen. Für dieselbe Ware sind mehrere ${who} mit unterschiedlichen Preisen möglich. Inaktive ${who} verschwinden vom Markt.</p>
    ${isNew ? '' : `<p class="row"><button type="button" class="btn danger" data-del>${who} löschen</button></p>`}`, {
    onOpen: f => f.querySelector('[data-del]')?.addEventListener('click', async () => {
      if (!confirm(`„${s.provider}“ löschen?`)) return; await del('services', s.id); $('#modal').close(); render();
    }),
    onSubmit: async f => {
      const provider = val(f, 'provider'); if (!provider) throw new Error(`Bitte den ${who} angeben.`);
      const price = num(f, 'price', NaN); if (!(price > 0)) throw new Error('Bitte einen Preis größer als 0 angeben.');
      const r = val(f, 'res'), max = val(f, 'max');
      await put('services', { ...s, kind, provider, name: `${resName(r)} ${buy ? 'kaufen' : 'verkaufen'}`, description: val(f, 'description'),
        input: buy ? { dukaten: price } : { [r]: 1 }, output: buy ? { [r]: 1 } : { dukaten: price },
        max_per_quarter: max === '' || Number(max) === 0 ? null : Math.floor(Number(max)), active: val(f, 'active') === '1' });
    } });
}

const slug = s => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

function resourceForm(r) {
  const isNew = !r; r = r || { key: '', name: '', unit: '', amount: 0, sort: db.resources.length + 1 };
  modal(isNew ? 'Neue Ressource' : `Ressource: ${r.name}`, `
    <div class="form-row"><div><label>Name</label><input name="name" value="${esc(r.name)}" required></div>
    <div><label>Einheit (optional)</label><input name="unit" value="${esc(r.unit || '')}"></div>
    <div><label>Reihenfolge</label><input name="sort" type="number" value="${r.sort ?? 0}"></div></div>
    ${isNew ? '<label>Anfangsbestand</label><input name="amount" inputmode="decimal" value="0">' : ''}`, {
    onSubmit: async f => {
      const name = val(f, 'name'); if (!name) throw new Error('Name fehlt.');
      const key = isNew ? slug(name) : r.key;
      if (isNew && db.resources.some(x => x.key === key)) throw new Error('Diese Ressource gibt es schon.');
      await put('resources', { ...r, key, name, unit: val(f, 'unit'), sort: Math.floor(num(f, 'sort', 0)), amount: isNew ? num(f, 'amount', 0) : r.amount });
    } });
}

function categoryForm(c) {
  const isNew = !c; c = c || { key: '', name: '', total: 0, wage: 0, sort: db.worker_categories.length + 1 };
  modal(isNew ? 'Neuer Arbeitsbereich' : `Bereich: ${c.name}`, `
    <label>Name</label><input name="name" value="${esc(c.name)}" required>
    <div class="form-row"><div><label>Lohn je Kraft und Quartal (Dukaten)</label><input name="wage" inputmode="decimal" value="${c.wage}"></div>
    <div><label>Reihenfolge</label><input name="sort" type="number" value="${c.sort ?? 0}"></div>
    ${isNew ? '<div><label>Anfangsbestand</label><input name="total" type="number" min="0" value="0"></div>' : ''}</div>`, {
    onSubmit: async f => {
      const name = val(f, 'name'); if (!name) throw new Error('Name fehlt.');
      const key = isNew ? slug(name) : c.key;
      if (isNew && db.worker_categories.some(x => x.key === key)) throw new Error('Diesen Bereich gibt es schon.');
      await put('worker_categories', { ...c, key, name, wage: num(f, 'wage', 0), sort: Math.floor(num(f, 'sort', 0)), total: isNew ? Math.floor(num(f, 'total', 0)) : c.total });
    } });
}

/* ---------------------------------------------------------------------
   Quartalsabschluss
   Reihenfolge: 1 Dienstleistungen · 2 Produktion · 3 Verkäufe · 4 Löhne · 5 Bau
   --------------------------------------------------------------------- */
function futureQ(g, add) { let y = g.year, q = g.quarter + add; while (q > 4) { q -= 4; y++; } return [y, q]; }

function computeQuarterEnd(d) {
  const g = d.game[0], Y = g.year, Q = g.quarter;
  const R = Object.fromEntries(d.resources.map(r => [r.key, Number(r.amount)]));
  const rName = k => d.resources.find(r => r.key === k)?.name || k;
  const mt = m => isEmptyMap(m) ? '—' : Object.entries(m).filter(([, v]) => Number(v)).map(([k, v]) => `${fmt(v)} ${rName(k)}`).join(', ');
  const rep = { title: g.title, orders: [], sales: [], production: [], wages: [], construction: [], started: [], journal: [], warnings: [] };

  const orders = d.orders.map(o => ({ ...o }));
  const mine = orders.filter(o => o.year === Y && o.quarter === Q && o.status === 'geplant').sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  const settle = (o, list) => {
    const s = d.services.find(x => x.id === o.service_id);
    if (!s) { o.status = 'abgelehnt'; o.note = 'Partner existiert nicht mehr'; list.push({ name: '(gelöscht)', provider: '', quantity: o.quantity, done: 0, ok: false, reason: o.note }); return; }
    const n = Math.min(o.quantity, maxUnits(R, s.input));
    const input = scale(s.input, n), output = scale(s.output, n);
    addTo(R, input, -1); addTo(R, output, 1);
    const sale = s.kind === 'verkauf';
    const dk = Number(output.dukaten || 0) - Number(input.dukaten || 0);
    if (n && dk) fin.trade.push({ text: `${s.name} – ${s.provider} (${fmt(n)}×)`, amount: dk });
    const entry = { name: s.name, provider: s.provider, quantity: o.quantity, done: n, ok: n === o.quantity, input_text: mt(input), output_text: mt(output) };
    if (n < o.quantity) entry.reason = sale ? `nur ${fmt(n)} vorrätig` : (n ? `Mittel reichten nur für ${fmt(n)}` : `nicht genug Mittel (es fehlen ${Object.entries(s.input).filter(([k, v]) => (R[k] ?? 0) < v).map(([k]) => rName(k)).join(', ')})`);
    o.status = n ? 'ausgeführt' : 'abgelehnt'; o.note = entry.reason || '';
    list.push(entry);
  };

  const fin = { ledger: [], ops: [], trade: [], wages: [], booked: [] };

  // 1) Dienstleistungen & Einkauf
  for (const o of mine) if (d.services.find(x => x.id === o.service_id)?.kind !== 'verkauf') settle(o, rep.orders);

  // 2) Betriebe produzieren
  const al = allocation();
  for (const b of [...d.buildings].sort(bySort)) {
    const inf = al.info[b.id]; if (!inf || inf.role !== 'betrieb') continue;
    const lv = levelOf(b, b.level) || {};
    const f = inf.factor;
    const yieldNow = b.prod_override || Object.fromEntries(Object.entries(lv.production || {}).map(([k, v]) => [k, Math.floor(Number(v) * f)]));
    const upkeep = Object.fromEntries(Object.entries(lv.upkeep || {}).map(([k, v]) => [k, Math.ceil(Number(v) * (b.prod_override ? 1 : f))]));
    if (isEmptyMap(lv.production) && isEmptyMap(lv.upkeep) && !b.prod_override) continue;
    const entry = { name: b.name, level_name: b.level < 1 ? 'als Ruine' : '', ok: false, staffing: f < 1 ? `${Math.round(f * 100)} % besetzt` : '' };
    if (f === 0 && !b.prod_override) { entry.reason = 'Keine Einwohner zugeordnet – keine Produktion'; rep.warnings.push(`${b.name} war nicht besetzt.`); }
    else if (!affordable(R, upkeep)) { entry.reason = 'Verbrauch nicht gedeckt – es fehlen ' + Object.entries(upkeep).filter(([k, v]) => (R[k] ?? 0) < v).map(([k, v]) => `${fmt(v - (R[k] ?? 0))} ${rName(k)}`).join(', '); }
    else {
      addTo(R, upkeep, -1); addTo(R, yieldNow, 1);
      if (Number(upkeep.dukaten)) fin.ops.push({ text: `${b.name}: Betriebskosten`, amount: -Number(upkeep.dukaten) });
      if (Number(yieldNow.dukaten)) fin.ops.push({ text: `${b.name}: Ertrag`, amount: Number(yieldNow.dukaten) });
      Object.assign(entry, { ok: true, production_text: isEmptyMap(yieldNow) ? 'kein Ertrag' : mt(yieldNow), upkeep_text: mt(upkeep),
        standard_text: (b.prod_override || f < 1) ? mt(lv.production) : '' });
    }
    rep.production.push(entry);
  }

  // 3) Verkäufe
  for (const o of mine) if (d.services.find(x => x.id === o.service_id)?.kind === 'verkauf') settle(o, rep.sales);

  // 4) Löhne
  for (const c of [...d.worker_categories].sort(bySort)) {
    const amount = Number(c.wage) * Number(c.total);
    if (amount > 0) { R.dukaten = (R.dukaten ?? 0) - amount; rep.wages.push({ name: c.name, amount }); fin.wages.push({ text: c.name, amount: -amount }); }
  }
  // laufende Einnahmen und Ausgaben (Abgaben, Pacht, Sold …)
  for (const l of (d.ledger || []).filter(x => x.active).sort(bySort)) {
    const a = perQuarter(l); if (!a) continue;
    R.dukaten = (R.dukaten ?? 0) + a;
    fin.ledger.push({ text: l.name, note: l.note, amount: a });
  }
  if ((R.dukaten ?? 0) < 0) rep.warnings.push('Die Schatzkammer ist im Minus!');

  // 5) Bautrupps arbeiten
  const cName = k => d.worker_categories.find(c => c.key === k)?.name || k;
  const ct = m => isEmptyMap(m) ? 'nichts' : Object.entries(m).filter(([, v]) => Number(v)).map(([k, v]) => `${fmt(v)} ${cName(k)}`).join(', ');
  const buildings = d.buildings.map(b => ({ ...b, work_left: { ...b.work_left }, assigned: { ...b.assigned }, prod_override: null }));
  const completed = [];
  for (const b of buildings.filter(b => b.status === 'im_bau').sort(bySort)) {
    const tl = levelOf(b, b.target_level) || {};
    const worked = {};
    for (const [k, a] of Object.entries(b.assigned)) {
      const done = Math.min(Number(a), Number(b.work_left[k] || 0));
      if (done > 0) { worked[k] = done; b.work_left[k] -= done; }
    }
    b.work_left = clean(b.work_left);
    if (isEmptyMap(b.work_left)) {
      rep.construction.push({ name: b.name, done: true, repair: repairs(b) });
      Object.assign(b, { level: b.target_level, status: 'normal', target_level: null, work_left: {}, assigned: {}, staff: {} });
      completed.push(b);
    } else {
      // Bautrupp bleibt, aber nie mehr als noch nötig
      b.assigned = clean(Object.fromEntries(Object.entries(b.assigned).map(([k, a]) => [k, Math.min(a, b.work_left[k] || 0)])));
      rep.construction.push({ name: b.name, done: false, repair: repairs(b), idle: isEmptyMap(worked), worked_text: ct(worked), left_text: ct(b.work_left) });
    }
  }

  // fertige Gebäude mit freien Einwohnern besetzen
  for (const b of completed) {
    b.staff = autoStaff(b, buildings);
    const need = levelOf(b, b.level)?.workers || {};
    if (!isEmptyMap(need)) {
      const fct = staffFactor(need, b.staff);
      rep.construction.find(c => c.name === b.name && c.done).staff_text = fct >= 1 ? 'voll besetzt' : `${Math.round(fct * 100)} % besetzt – bitte Einwohner zuordnen`;
    }
  }

  // 6) Journal, Bestände, Bericht
  rep.journal = d.journal.filter(j => j.year === Y && j.quarter === Q).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
    .map(j => ({ kind: j.kind, text: j.text, changes_text: changesText(j.changes) }));
  rep.started = d.journal.filter(j => j.year === Y && j.quarter === Q && j.kind === 'bau' && /^(Baubeginn|Reparatur begonnen)/.test(j.text)).map(j => j.text.replace(/^(Baubeginn|Reparatur begonnen): /, ''));
  for (const j of d.journal.filter(j => j.year === Y && j.quarter === Q && Number(j.changes?.resources?.dukaten)))
    fin.booked.push({ text: j.text, amount: Number(j.changes.resources.dukaten) });
  rep.finance = [['Laufende Einnahmen und Ausgaben', fin.ledger], ['Herrschaftliche Betriebe', fin.ops], ['Handel', fin.trade], ['Löhne', fin.wages], ['Buchungen im Quartal', fin.booked]]
    .filter(([, l]) => l.length).map(([title, lines]) => ({ title, lines }));
  rep.start = g.start_snapshot && g.start_snapshot.resources ? g.start_snapshot : snapshotOf(d);
  const resources = d.resources.map(r => ({ ...r, amount: Math.round(R[r.key] * 100) / 100 }));
  rep.end = { resources: Object.fromEntries(resources.map(r => [r.key, r.amount])), workers: Object.fromEntries(d.worker_categories.map(c => [c.key, c.total])) };
  rep.bound = al.bound; rep.ops = al.ops; rep.sites = al.sites;
  rep.names = { resources: Object.fromEntries(d.resources.map(r => [r.key, r.name])), workers: Object.fromEntries(d.worker_categories.map(c => [c.key, c.name])) };
  rep.undo = JSON.parse(JSON.stringify({ game: g, resources: d.resources, worker_categories: d.worker_categories, buildings: d.buildings, orders: d.orders.filter(o => o.year === Y && o.quarter === Q) }));

  const [ny, nq] = futureQ(g, 1);
  const newGame = { ...g, year: ny, quarter: nq, start_snapshot: { resources: rep.end.resources, workers: rep.end.workers }, updated_at: new Date().toISOString() };
  const report = { id: uid(), year: Y, quarter: Q, data: rep, created_at: new Date().toISOString() };
  return { resources, buildings, orders: orders.filter(o => o.year === Y && o.quarter === Q), game: newGame, report };
}

async function endQuarter() {
  const out = computeQuarterEnd(db);
  try {
    await put('resources', out.resources);
    await put('buildings', out.buildings);
    await put('orders', out.orders);
    await put('reports', out.report);
    await put('game', out.game);
  } catch (e) { toast(e.message, true); await reload(); return; }
  openReportId = out.report.id; currentTab = 'chronicle'; currentStep = 'build'; history.pushState(null, '', '#' + SLUGS.chronicle);
  toast(`${qLabel(out.report.year, out.report.quarter)} abgeschlossen – willkommen in ${qLabel(out.game.year, out.game.quarter)}.`);
  render();
}

/* ---------------------------------------------------------------------
   Start
   --------------------------------------------------------------------- */
async function reload() {
  const loaded = await store.loadAll();
  if (loaded) { db = normalize(loaded); if (canEdit()) await migrateResources().catch(e => toast(e.message, true)); }
  else if (store.kind === 'local') { db = seedData(); store._save(); }
  else if (session) { const fresh = seedData(); await store.replaceAll(fresh); db = fresh; toast('Startdaten angelegt.'); }
  else {
    $('#main').innerHTML = `<div class="card"><h2>Noch keine Daten</h2><p>Die Datenbank ist leer. Bitte anmelden – beim ersten Anmelden werden die Startdaten angelegt.</p></div>`;
    $('#session').innerHTML = `<span class="mode">Nur Ansicht</span><button class="btn" data-action="login">Anmelden</button>`;
    return;
  }
  render();
}

document.addEventListener('focusin', e => { if (e.target.matches('main input[type=number]')) e.target.select(); });
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || e.target.closest('dialog')) return;
  const act = e.target.matches('[data-plan]') ? 'save-plans' : e.target.matches('[data-yield]') ? 'save-yields' : e.target.matches('[data-staff]') ? 'save-staff' : null;
  if (act) { e.preventDefault(); document.querySelector(`[data-action="${act}"]`)?.click(); }
});
document.addEventListener('input', e => {
  if (e.target.matches('[data-plan]')) {
    updateLedger();
    const inp = e.target, cap = inp.max === '' ? Infinity : Number(inp.max);
    if (Number(inp.value) > cap) { inp.value = cap || ''; toast(`Mehr ist nicht vorrätig – höchstens ${fmt(cap)}.`); updateLedger(); }
    const d = document.querySelector('[data-dirty]'); if (d) d.hidden = !plansDirty();
    e.target.closest('.offer')?.classList.toggle('has-plan', Number(e.target.value) > 0);
    return;
  }
  const inp = e.target.closest('[data-yield]'); if (!inp) return;
  const b = db.buildings.find(x => x.id === inp.dataset.yield);
  inp.classList.toggle('changed', Number(inp.value) !== Number(staffedYield(b)[inp.dataset.res] ?? 0));
});

/* Aktionen, die nur etwas anzeigen – auch ohne Anmeldung erlaubt */
const READ_ONLY_ACTIONS = ['login', 'open-report', 'hero', 'zoom', 'bfilter'];

document.addEventListener('click', async e => {
  const tab = e.target.closest('#tabs button, [data-goto]');
  if (tab) {
    e.preventDefault();
    if ($('#ledger') && plansDirty() && !confirm('Die Handelsmengen wurden noch nicht übernommen. Trotzdem wechseln?')) return;
    goTab(tab.dataset.tab || tab.dataset.goto, tab.dataset.step); return;
  }
  const el = e.target.closest('[data-action]');
  if (!el || !actions[el.dataset.action]) return;
  if (!READ_ONLY_ACTIONS.includes(el.dataset.action) && !canEdit()) return;
  try { await actions[el.dataset.action](el.dataset.id, el); }
  catch (ex) { console.error(ex); toast(ex.message, true); if (store.kind === 'supabase') await reload(); }
});

async function init() {
  { const [t, st] = routeFromHash(); currentTab = t; if (st) currentStep = st; if (location.hash && location.hash !== hashFor(t)) history.replaceState(null, '', hashFor(t)); }
  $('#theme-btn').onclick = cycleTheme; renderThemeBtn();
  try {
    if (CFG.supabaseUrl && CFG.supabaseAnonKey) {
      if (!window.supabase) throw new Error('Supabase-Bibliothek konnte nicht geladen werden.');
      store = new SupabaseStore(CFG.supabaseUrl, CFG.supabaseAnonKey);
      session = (await store.sb.auth.getSession()).data.session;
      store.sb.auth.onAuthStateChange((_ev, s) => {
        const changed = !!s !== !!session; session = s; privateSettings = null;
        if (changed) reload().catch(err => toast(err.message, true));
      });
    } else store = new LocalStore();
    await reload();
  } catch (e) {
    console.error(e);
    $('#main').innerHTML = `<div class="card"><h2>Fehler beim Laden</h2><p>${esc(e.message)}</p><p class="small muted">Stimmen URL und Key in config.js? Wurde schema.sql im Supabase SQL-Editor ausgeführt?</p></div>`;
  }
}

init();
})();
