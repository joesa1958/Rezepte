// KI-Import im Browser prüfen: node tests/ki.cjs [Ordner für Bildschirmfotos]. Dropbox und KI-Dienst sind nachgestellt, nichts geht ins Netz.
const { chromium, devices } = require('playwright'), fs = require('fs'), path = require('path'), assert = require('assert/strict');
const ROOT = path.join(__dirname, '..'), ERG = require('./ki-ergebnis.json'), BILDER = process.argv[2];
const TESTADR = 'https://rezepte-test.blue-poetry-1592.workers.dev/', PROD = 'https://joesa1958.github.io/Rezepte/', DIENST = 'https://rezepte-ki.blue-poetry-1592.workers.dev', CODE = 'nur-ein-testcode-1234567890';
const TYP = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const ALT = { v: 1, cats: [{ id: 'backen', name: 'Backen', color: 'gelb' }], recipes: { alt: { id: 'alt', name: 'Altes Rezept', cat: 'backen', serves: 4, ingredients: ['200 g Mehl'], steps: ['Backen.'], notes: 'bleibt', times: { arbeit: 10, garen: 20 }, nutrition: { g100: { kcal: 100, e: 1, f: 2, kh: 3 } }, photo: '/rezepte/alt/foto.jpg' } } };
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-expose-headers': '*' };
let browser;
async function app({ adr = TESTADR, ki = true, code = CODE, antwort, stand, dateien, basis } = {}) {
  const ctx = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block', deviceScaleFactor: BILDER ? 2 : 1 }), page = await ctx.newPage();
  const d = { box: new Map(Object.entries(dateien || { '/rezepte.json': JSON.stringify(ALT) })), schreib: [], ki: [], fehler: [], wartet: null, uploadKaputt: false };
  let rev = 1;
  page.on('pageerror', e => d.fehler.push('Seite: ' + e.message)); page.on('console', m => { if (/Content Security|Refused/.test(m.text())) d.fehler.push(m.text()); });
  await ctx.route('**/*', async r => {
    const q = r.request(), u = new URL(q.url());
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-methods': '*', 'access-control-allow-headers': 'authorization,content-type,dropbox-api-arg' } });
    if (q.url().startsWith(adr)) { const f = path.join(ROOT, u.pathname.slice(new URL(adr).pathname.length) || 'index.html'); return fs.existsSync(f) ? r.fulfill({ body: fs.readFileSync(f), contentType: TYP[path.extname(f)] || 'application/octet-stream' }) : r.fulfill({ status: 404 }); }
    const json = (o, status = 200, h = {}) => r.fulfill({ status, headers: { ...cors, ...h }, contentType: 'application/json', body: typeof o === 'string' ? o : JSON.stringify(o) });
    if (u.pathname === '/oauth2/token') return json({ access_token: 't', expires_in: 14400 });
    const arg = q.headers()['dropbox-api-arg'] ? JSON.parse(q.headers()['dropbox-api-arg']) : null;
    if (u.pathname === '/2/files/download') return d.box.has(arg.path) ? json(d.box.get(arg.path), 200, { 'Dropbox-API-Result': JSON.stringify({ rev: 'r' + rev }) }) : json('path/not_found', 409);
    if (u.pathname === '/2/files/upload' && arg.mode?.['.tag'] === 'update' && !d.box.has(arg.path)) return json('path/conflict', 409);
    if (u.pathname === '/2/files/upload') { if (d.uploadKaputt && /\.jpg$/.test(arg.path)) return json({}, 500); d.schreib.push(['upload', arg.path]); d.box.set(arg.path, /json$/.test(arg.path) ? q.postData() : 'bild'); return json({ rev: 'r' + ++rev, path_display: arg.path }); }
    if (u.pathname.startsWith('/2/files/')) { const b = q.postDataJSON(), was = u.pathname.split('/').pop(); if (was === 'get_temporary_link') return json({ link: 'https://x.dl.dropboxusercontent.com/b.png' }); d.schreib.push([was, b.to_path || b.path]); return json({ metadata: { path_display: b.to_path || b.path } }); }
    if (u.hostname.endsWith('dropboxusercontent.com')) return r.fulfill({ body: fs.readFileSync(path.join(ROOT, 'icon-192.png')), contentType: 'image/png', headers: cors });
    if (q.url() === DIENST + '/v1/stand') { d.ki.push('stand'); return stand ? json(stand[1], stand[0]) : json({ kiAktiv: true, gesamtUsd: 1.08, gesamtlimitUsd: 15, letzterUsd: .03, sperre: null }); }
    if (q.url() === DIENST + '/v1/zuruecksetzen') { assert.equal(q.method(), 'POST'); d.ki.push('null'); d.auth = q.headers().authorization; const a = d.null.shift(); return a === 'weg' ? r.abort('connectionreset').catch(() => {}) : json(a[1], a[0]); }
    if (q.url() === DIENST + '/v1/auslesen') { d.ki.push(q.postDataJSON()); d.auth = q.headers().authorization; if (d.wartet) await d.wartet; const a = (Array.isArray(antwort?.[0]) ? antwort.shift() : antwort) || [200, [{ phase: 'bereit' }, { phase: 'ki' }, { ergebnis: { ki: true, rezept: ERG.plaetzchen } }]]; if (a === 'weg') return r.abort('connectionreset').catch(() => {}); return json(a[1].map(x => JSON.stringify(x)).join('\n') + '\n', a[0]).catch(() => {}); }
    d.fehler.push('Unerwartet: ' + q.url()); return r.abort();
  });
  await page.addInitScript(([ki, code]) => { if (sessionStorage.da) return; sessionStorage.da = 1; localStorage['rezepte.refresh'] = '"r"'; if (ki) localStorage['rezepte.kiAn'] = 'true'; if (ki && code) localStorage['rezepte.kiCode'] = JSON.stringify(code); }, [ki, code]);
  await page.goto(adr); await page.getByText('Kategorien', { exact: true }).first().waitFor(); await page.waitForFunction(() => store.status === 'ok');
  return { page, d, ctx };
}
const bild = async (page, n) => BILDER && page.screenshot({ path: path.join(BILDER, n + '.png') });
const JPG = path.join(ROOT, 'icon-512.png');
async function fotos(page, n = 1) { await page.evaluate(() => { location.hash = '#/neu/backen'; }); await page.getByRole('button', { name: 'Foto oder Handschrift' }).click(); await page.setInputFiles('#n-foto', Array(n).fill(JPG)); await page.waitForFunction(n => document.querySelectorAll('.fotos img').length === n, n); }
const { jsPDF } = require('../lib/jspdf.umd.min.js');
/** Kleines PDF: je Eintrag eine Seite mit Text, null = gescannte Seite (nur Bild) */
function pdf(seiten) { const p = new jsPDF({ unit: 'mm', format: 'a4' }); seiten.forEach((t, i) => { if (i) p.addPage(); if (t) p.text(t, 20, 30); else p.addImage(new Uint8Array(fs.readFileSync(JPG)), 'PNG', 10, 10, 100, 100); }); return Buffer.from(p.output('arraybuffer')); }
async function pdfRein(page, buffer) { await page.evaluate(() => { if (!location.hash.startsWith('#/neu')) location.hash = '#/neu/backen'; }); await page.getByRole('button', { name: 'PDF', exact: true }).click(); await page.setInputFiles('#n-file', { name: 'Oma Hefte.pdf', mimeType: 'application/pdf', buffer }); }
const los = page => page.getByRole('button', { name: 'Mit KI auslesen' }).click();
const pruef = page => page.getByRole('heading', { name: 'Bitte prüfen' }).waitFor();
const doc = d => JSON.parse(d.box.get('/rezepte-test.json'));
const gespeichert = (page) => page.waitForFunction(() => !store.pending.length && store.status === 'ok');
const klaeren = async page => { await page.getByRole('button', { name: '175 g Butter' }).click(); await page.getByRole('button', { name: 'Stimmt so' }).click(); await page.getByRole('button', { name: /Gleichzeitig/ }).click(); };
const ruhig = async (x, muster = /^\/rezepte-test/) => { assert.deepEqual(x.d.fehler, []); for (const [w, p] of x.d.schreib) assert.match(p, muster, w + ' ' + p); await x.ctx.close(); };

const clon = o => JSON.parse(JSON.stringify(o)), NW0 = { kcal: 0, e: 0, f: 0, kh: 0, z: 0, b: 0, s: 0, w: 0 }, nwz = (zeile, gramm, je, art = 'umrechnung') => ({ zeile, gramm, art, je100: { ...NW0, ...je } });
const V = (stelle, titel, text, mehr) => ({ stelle, zeile: 0, titel, grund: 'Begründung mit Bezug auf den Schritt.', text, herkunft: 'schaetzung', gramm: 0, je100: null, ...mehr }), zt = text => ({ text, unsicher: false, grund: null, vorschlaege: [], stelle: null });
const MEHL = { kcal: 345, e: 12, f: 2, kh: 67, z: 1, b: 6, w: 12 }, SALZ = { s: 100 };
const PIE = { sprache: 'Englisch', name: 'Apfelkuchen (Apple Pie)', menge: null, einheit: null, quelle: null, hinweise: [], zeiten: {},
  zutaten: ['etwa 700 g Äpfel, in Scheiben (6 cups)', 'etwa 150 g Zucker (¾ cup)', 'etwa 55 g brauner Zucker (¼ cup)', '2 EL Mehl', '1 TL Zimt', '¼ TL Muskatnuss', '1 EL Zitronensaft', '2 EL Butter'].map(zt),
  schritte: ['Eine Form mit Teig auslegen.', 'Äpfel mit Zucker, Mehl, Gewürzen und Zitronensaft mischen und einfüllen. Butter darauf verteilen.', 'Mit dem Teigdeckel abdecken. Bei 425 °F (etwa 220 °C) 15 Minuten, dann bei 350 °F (etwa 175 °C) 35–40 Minuten backen.'].map(zt),
  naehrwerte: { original: [], verlust: 10, offen: [], fehlt: [], salzOffen: false, zeilen: [nwz(1, 700, { kcal: 52, e: .3, f: .2, kh: 12, z: 10, b: 2, w: 85 }), nwz(2, 150, { kcal: 400, kh: 100, z: 100 }), nwz(3, 55, { kcal: 390, kh: 97, z: 96, w: 2 }), nwz(4, 20, MEHL), nwz(7, 15, { kcal: 25, kh: 7, z: 2, w: 92 }), nwz(8, 28, { kcal: 740, e: .7, f: 82, kh: .7, z: .7, w: 16 })] },
  vorschlaege: [V('zutat_neu', 'Zutat fehlt: Teig', '400 g Mürbeteig (Boden und Deckel)', { gramm: 400, je100: { kcal: 480, e: 6, f: 28, kh: 52, z: 1, b: 2, s: 1, w: 9 } }), V('menge', 'Menge fehlt', '8 Stück'), V('zeit', 'Backzeit fehlt bei den Zeiten', '50–55 Min.', { herkunft: 'berechnet', zeitart: 'garen', minuten: 55 }), V('schritt', 'Dampf kann nicht entweichen', 'Mit dem Teigdeckel abdecken und einschneiden. Bei 425 °F (etwa 220 °C) 15 Minuten, dann bei 350 °F (etwa 175 °C) 35–40 Minuten backen.', { zeile: 3 })] };
const BROT = { id: 'brot', name: 'Landbrot', cat: 'backen', ingredients: ['1 kg Weizenmehl', '700 ml Wasser', '100 g Salz', '10 g Hefe'], steps: ['Mehl, Wasser, Hefe, Salz und 1 EL Brotgewürz kneten.', 'Bei 230 °C backen.'], notes: 'geheim', times: { arbeit: 20 }, photo: '/rezepte/brot/foto.jpg', nutrition: { g100: { kcal: 219, e: 7.6, f: 1.1, kh: 43 } } };
const BROTP = { vorschlaege: [V('zutat', 'Salz wirkt zu viel', '20 g Salz', { zeile: 3, gramm: 20, je100: { ...NW0, ...SALZ } }), V('zutat_neu', 'Zutat fehlt: Brotgewürz', '1 EL Brotgewürz', { herkunft: 'zubereitung' }), V('schritt', 'Backzeit fehlt', 'Bei 230 °C etwa 50 Minuten backen.', { zeile: 2 })],
  naehrwerte: { original: [], verlust: 13, offen: [], fehlt: [], salzOffen: false, zeilen: [nwz(1, 1000, MEHL, 'angabe'), nwz(2, 700, { w: 100 }, 'angabe'), nwz(3, 100, SALZ, 'angabe'), nwz(4, 10, { kcal: 105, e: 13, f: 1, kh: 9, b: 7, w: 70 }, 'angabe')] } };

const NUR = process.argv[3];
const T = {
  async 'Ausgeschaltet: „Neues Rezept“ wie bisher, keine Verbindung zum KI-Dienst, Getipptes bleibt beim Abgleich'() {
    const x = await app({ adr: PROD, ki: false }); const { page, d } = x;
    await page.evaluate(() => { location.hash = '#/neu'; }); assert.equal(await page.locator('.srcpick button').count(), 4); assert.equal(await page.locator('.kistart, .src-foto').count(), 0);
    await page.fill('#n-name', 'Halb getippt'); await page.locator('#n-name').blur(); await page.evaluate(() => sync()); assert.equal(await page.inputValue('#n-name'), 'Halb getippt');
    await page.getByRole('button', { name: 'Webseite', exact: true }).click(); await page.fill('#n-text', 'Suppe\nZutaten\n1 Zwiebel\nZubereitung\nKochen.'); await page.locator('#n-text').blur(); await page.getByRole('button', { name: 'Anlegen', exact: true }).click();
    await page.getByText('Bitte kurz prüfen').waitFor(); await gespeichert(page);
    const r = JSON.parse(d.box.get('/rezepte.json')).recipes; assert.deepEqual(r.alt, ALT.recipes.alt); assert.deepEqual(Object.values(r).find(y => y.id !== 'alt').ingredients, ['1 Zwiebel']);
    await page.evaluate(() => { location.hash = '#/rezept/alt'; }); await page.getByText('30 Min.').waitFor(); assert.match(await page.locator('.naehr').innerText(), /Ungefähre Werte/); assert.equal(await page.locator('.naehr tbody tr').count(), 4);
    const pdf = await page.evaluate(async () => { const f = await recipePdf('alt'); return (await readPdf(f)).text; }); assert.match(pdf, /200 g/); assert.match(pdf, /Mehl/); // PDF schreiben und lesen, auch mit der neuen Schutzregel der Seite
    assert.deepEqual(d.ki, []); await ruhig(x, /^\/rezepte\.json$/);
  },
  async 'Ganzer Weg: Foto, prüfen, übernehmen, ansehen, PDF, kopieren, löschen'() {
    const x = await app(); const { page, d } = x;
    assert.deepEqual(doc(d).recipes, ALT.recipes); assert.equal(d.box.get('/rezepte.json'), JSON.stringify(ALT));
    await fotos(page, 2); await bild(page, '1-neu'); assert.deepEqual(d.ki, [], 'vor dem Antippen geht nichts hinaus'); assert.doesNotMatch(await page.innerText('body'), /\$/);
    await los(page); await pruef(page); assert.equal(d.auth, 'Bearer ' + CODE); assert.equal(d.ki.length, 1); assert.equal(d.ki[0].bilder.length, 2); assert.match(d.ki[0].bilder[0], /^\/9j\//); assert.deepEqual(Object.keys(d.ki[0]).sort(), ['bilder', 'id', 'modus']);
    assert.doesNotMatch(await page.innerText('body'), /\d \$/); assert.equal(await page.locator('.zweifel').count(), 3); assert.equal(await page.locator('#app b:text("Oma")').count(), 0, 'Text wird maskiert'); await bild(page, '2-pruefen');
    await page.getByRole('button', { name: '3 Stellen klären' }).click(); await page.locator('.marke').waitFor(); await bild(page, '3-stelle');
    await klaeren(page); await page.locator('.kinaehr').scrollIntoViewIfNeeded(); await bild(page, '4-naehrwerte');
    const soll = ERG.butter175; for (const [b, z] of [['g100', 'g100'], ['portion', 'portion']]) for (const k of Object.keys(soll[z]).filter(k => k !== 's')) assert.equal(await page.inputValue(`[data-kin="${b}.${k}"]`), soll[z][k] ? String(soll[z][k].wert).replace('.', ',') : '', b + k);
    await page.fill('[data-kin="g100.e"]', '6,5'); await page.locator('[data-kin="g100.e"]').blur(); await page.fill('#p-name', 'Zimtplätzchen');
    await page.waitForTimeout(400); await page.reload(); await page.waitForFunction(() => KI.entwurf()); await page.evaluate(() => { location.hash = '#/'; }); await page.getByText('noch nicht geprüft').waitFor(); await bild(page, '5-start'); assert.equal(Object.keys(doc(d).recipes).length, 1, 'vor dem Übernehmen nichts gespeichert');
    await page.locator('.kikarte').click(); await pruef(page); assert.equal(await page.inputValue('#p-name'), 'Zimtplätzchen'); await page.getByRole('button', { name: 'Übernehmen' }).click(); await page.locator('.rtitle').waitFor(); await gespeichert(page);
    const r = Object.values(doc(d).recipes).find(y => y.id !== 'alt'); assert.deepEqual(doc(d).recipes.alt, ALT.recipes.alt);
    assert.deepEqual(r.ingredients, ['Für den Teig:', '250 g Mehl', '175 g Butter', '100 g Zucker', '1 TL Zimt', '1 Prise Salz']); assert.equal(r.notes, 'Schmecken nach einer Woche besser.\nIn der Dose lagern.'); assert.equal(r.source, 'Heft von Oma'); assert.equal(r.serves, 40); assert.equal(r.yieldUnit, 'Stück');
    assert.deepEqual(r.times, { ohneSumme: true, arbeit: 20, garen: 12, ruhe: 60, orig: { garen: '10–12 Min.', ruhe: '1 Stunde' } }); assert.deepEqual(r.originals, [1, 2].map(i => `/rezepte-test/${r.id}/original-${i}.jpg`));
    assert.equal(r.nutrition.port.kcal, 55); assert.equal(r.nutrition.src.port.kcal, 'o'); assert.equal(r.nutrition.g100.e, 6.5); assert.equal(r.nutrition.src.g100.e, 'h'); assert.equal(r.nutrition.src.g100.kh, 's'); assert.equal(r.nutrition.g100.s, 0.08, '1 Prise Salz zählt als etwa 0,4 g'); assert.equal(r.nutrition.sg, 1);
    const t = await page.innerText('.zeiten'); assert.match(t, /10–12 Min\./); assert.doesNotMatch(t, /Gesamt/i); assert.match(await page.innerText('.naehr'), /aus der Vorlage/); await bild(page, '6-rezept'); await page.locator('.naehr').scrollIntoViewIfNeeded(); await bild(page, '7-rezept-naehrwerte');
    await page.getByText('Originalfotos ansehen').click(); await page.locator('#lage img').first().waitFor(); await page.getByRole('button', { name: 'Schließen' }).click();
    assert.ok(await page.evaluate(async id => (await recipePdf(id)).size > 2000, r.id));
    await page.evaluate(() => { location.hash += '/bearbeiten'; }); await page.fill('[data-zeit="garen"]', '14'); await page.locator('[data-zeit="garen"]').blur(); await page.fill('[data-nut="g100.f"]', '20'); await page.locator('[data-nut="g100.f"]').blur(); await gespeichert(page);
    const r2 = doc(d).recipes[r.id]; assert.deepEqual(r2.times, { arbeit: 20, garen: 14, ruhe: 60, orig: { ruhe: '1 Stunde' }, ohneSumme: true }); assert.equal(r2.nutrition.src.g100.f, 'h'); assert.equal(r2.nutrition.src.g100.kh, 's');
    await page.getByRole('button', { name: 'Kopie anlegen' }).click(); await page.waitForFunction(() => Object.values(view.recipes).some(y => /Kopie/.test(y.name) && y.originals?.length === 2)); await gespeichert(page);
    const k = Object.values(doc(d).recipes).find(y => /Kopie/.test(y.name)); assert.ok(k.originals.every(p => p.includes(k.id)));
    await page.getByRole('button', { name: 'Rezept löschen' }).click(); await page.getByRole('button', { name: /Wirklich löschen/ }).click(); await gespeichert(page); assert.ok(d.schreib.some(([w, p]) => w === 'delete_v2' && p === '/rezepte-test/' + k.id));
    assert.equal(d.ki.length, 1); await ruhig(x);
  },
  async 'Zusätzliche Wünsche: Feld bei allen Importwegen, ein Auftrag, Ergebnis mit Vorlage vergleichbar, Nicht-Umgesetztes steht oben'() {
    const W = 'Rote statt gelber Paprika\nLaktosefreier Feta\nFür zwei Personen\nOhne <b>Garnelen</b>', an = (text, vorher, mehr) => ({ ...zt(text), angepasst: true, vorher, ...mehr });
    const PAP = { kcal: 37, e: 1, f: .5, kh: 6, z: 6, b: 2, w: 89 }, FETA = { kcal: 270, e: 16, f: 22, kh: 1, z: 1, s: 2.5, w: 56 };
    const rezept = { sprache: null, name: 'Feta-Paprika', menge: '2', mengeVorher: '4 Personen', einheit: 'Personen', quelle: null, hinweise: [], zeiten: { garen: { minuten: 25, text: '25 Minuten', unsicher: false, grund: null, auswahl: [], angepasst: true } },
      zutaten: [an('200 g rote Paprika', '400 g gelbe Paprika'), an('200 g laktosefreier Feta', '400 g Feta'), an('1 EL Zitronensaft', null)], schritte: [an('Gelbe Paprika schneiden.', 'Gelbe Paprika würfeln.', { unsicher: true, grund: 'Hier steht noch „Gelbe“' }), an('25 Minuten bei 200 °C backen.', '30 Minuten bei 200 °C backen.')], entfallen: ['200 g Sahne'],
      naehrwerte: { original: [], originalWeg: true, verlust: 0, offen: [], fehlt: [], salzOffen: false, zeilen: [nwz(1, 200, PAP, 'angabe'), nwz(2, 200, FETA, 'angabe')] }, vorschlaege: [],
      wuensche: [{ wunsch: 'Rote Paprika', status: 'umgesetzt', text: 'Ersetzt.' }, { wunsch: 'Laktosefreier Feta', status: 'teilweise', text: 'Der Rest war schon so.' }, { wunsch: 'Ohne <b>Garnelen</b>', status: 'nicht', text: 'Es sind keine drin.' }] };
    const x = await app({ antwort: [200, [{ phase: 'ki' }, { ergebnis: { ki: true, rezept, adresse: 'https://a.example/r', bild: null } }]] }); const { page, d } = x, sichtbar = () => page.locator('#n-wunsch').isVisible();
    await page.evaluate(() => { location.hash = '#/neu/backen'; }); assert.equal(await sichtbar(), false, 'Selbst eintippen ohne Wunschfeld'); await page.getByRole('button', { name: 'Cookidoo', exact: true }).click(); assert.equal(await sichtbar(), false);
    const weg = { PDF: () => page.setInputFiles('#n-file', { name: 'a.pdf', mimeType: 'application/pdf', buffer: pdf(['Rezept']) }).then(() => page.getByText('1 Seite', { exact: true }).waitFor()), Webseite: () => page.fill('#n-link', 'https://a.example/r'), Text: () => page.fill('#n-text', 'Feta-Paprika\n400 g Feta'), 'Foto oder Handschrift': () => page.setInputFiles('#n-foto', JPG).then(() => page.locator('.fotos img').waitFor()) };
    for (const [name, fuelle] of Object.entries(weg)) for (const mit of [true, false]) {
      await page.evaluate(() => { location.hash = '#/neu/backen'; }); await page.getByRole('button', { name: name === 'Text' ? 'Webseite' : name, exact: true }).click(); assert.equal(await sichtbar(), true, name); assert.equal(await page.inputValue('#n-wunsch'), '', name + ': alter Wunsch darf nicht stehen bleiben');
      if (mit) await page.fill('#n-wunsch', W); await fuelle(); assert.equal(await page.inputValue('#n-wunsch'), mit ? W : '', name + ': Wunsch überlebt die Auswahl'); if (mit && name === 'Webseite') await bild(page, '40-wunsch');
      const n = d.ki.length; await los(page); await pruef(page); assert.equal(d.ki.length, n + 1); const a = d.ki.at(-1); assert.equal(a.wuensche, mit ? W : undefined); assert.equal(a.modus, 'import'); assert.deepEqual(['bilder', 'link', 'text'].filter(k => k in a), { PDF: ['bilder', 'text'], Webseite: ['link'], Text: ['text'], 'Foto oder Handschrift': ['bilder'] }[name]);
      if (name === 'Foto oder Handschrift' && mit) break; await page.getByRole('button', { name: 'Verwerfen' }).click(); await page.getByRole('button', { name: 'Verwerfen' }).click(); await page.waitForFunction(() => location.hash === '#/');
    }
    assert.deepEqual(await page.locator('.wunsch .art').allInnerTexts(), ['Nicht umgesetzt', 'Nur teilweise', 'Umgesetzt']); const t = await page.innerText('body'); for (const s of ['2 Wünsche sind nicht oder nur teilweise umgesetzt', 'Weggelassen: 200 g Sahne', 'Menge in der Vorlage: 4 Personen', 'Vorlage: 400 g gelbe Paprika', 'Neu durch deine Wünsche', 'An deine Wünsche angepasst: 25 Minuten', 'Die Nährwerte der Vorlage gelten', 'Ohne <b>Garnelen</b>']) assert.ok(t.includes(s), s); await bild(page, '41-wunsch-pruefen');
    for (const [k, v] of Object.entries({ kcal: 307, e: 17, f: 23, kh: 7, z: 7, b: 2, s: 2.5, w: 145 })) assert.equal(await page.inputValue(`[data-kin="portion.${k}"]`), String(v).replace('.', ','), k);
    await page.waitForTimeout(400); await page.reload(); await page.waitForFunction(() => KI.entwurf()); await pruef(page); assert.equal(await page.locator('.wunsch').count(), 4, 'Entwurf bleibt nach Neustart');
    assert.equal(Object.keys(doc(d).recipes).length, 1); await page.getByRole('button', { name: 'Stimmt so' }).click(); await page.getByRole('button', { name: 'Übernehmen' }).click(); await page.locator('.rtitle').waitFor(); await gespeichert(page);
    const r = Object.values(doc(d).recipes).find(y => y.id !== 'alt'); assert.deepEqual(doc(d).recipes.alt, ALT.recipes.alt); assert.deepEqual(r.ingredients, rezept.zutaten.map(z => z.text)); assert.equal(r.serves, 2); assert.deepEqual(r.nutritionBasis, { ingredients: r.ingredients, serves: 2 }); assert.equal(r.nutrition.port.kcal, 307); assert.equal(r.times.garen, 25); assert.equal(r.times.orig, undefined);
    assert.deepEqual(r.ki.liste, [{ t: 'Wunsch: Rote Paprika', h: 'wunsch' }, { t: 'Wunsch: Laktosefreier Feta (nur teilweise umgesetzt)', h: 'wunsch' }]); assert.match(await page.innerText('.kierg'), /Beim Import angepasst/); await page.locator('.kierg').scrollIntoViewIfNeeded(); await bild(page, '42-wunsch-rezept'); await ruhig(x);
  },
  async 'Kopierter Text mit KI: Link wird Quelle, Text ansehen, ohne KI geht es weiter; Wunsch bei mehreren Rezepten im PDF'() {
    const rezept = { ...clon(PIE), vorschlaege: [] }, aus = [200, [{ phase: 'ki' }, { ergebnis: { ki: true, auswahl: [{ name: 'A', von: 1, bis: 1 }, { name: 'B', von: 2, bis: 2 }] } }]], x = await app({ antwort: [[200, [{ fehler: 'ki_ausgelastet' }]], [200, [{ phase: 'ki' }, { ergebnis: { ki: true, rezept } }]], aus, [200, [{ phase: 'ki' }, { ergebnis: { ki: true, rezept } }]]] }); const { page, d } = x;
    await page.evaluate(() => { location.hash = '#/neu/backen'; }); await page.getByRole('button', { name: 'Webseite', exact: true }).click(); await page.fill('#n-link', 'https://a.example/r'); await page.fill('#n-text', 'Apple Pie <i>x</i>'); await page.fill('#n-wunsch', 'vegan'); await los(page);
    await page.getByRole('button', { name: 'Zurück' }).click(); assert.equal(await page.inputValue('#n-text'), 'Apple Pie <i>x</i>'); assert.equal(await page.inputValue('#n-wunsch'), 'vegan', 'nach einem Fehler bleibt alles stehen'); await los(page); await pruef(page);
    assert.equal(d.ki[1].text, 'Apple Pie <i>x</i>'); assert.equal('link' in d.ki[1], false); assert.equal(await page.inputValue('#p-quelle'), 'https://a.example/r'); await page.getByText('Kopierten Text ansehen').click(); await page.getByText('Apple Pie <i>x</i>').waitFor(); await bild(page, '43-text');
    await page.getByRole('button', { name: 'Verwerfen' }).click(); await page.getByRole('button', { name: 'Verwerfen' }).click(); await page.getByText('Verworfen.').waitFor();
    await pdfRein(page, pdf(['A', 'B'])); await page.getByText('2 Seiten', { exact: true }).waitFor(); await page.fill('#n-wunsch', 'für zwei'); await los(page); await page.getByRole('heading', { name: 'Welches Rezept?' }).waitFor(); assert.equal(await page.inputValue('#n-wunsch'), 'für zwei'); await bild(page, '44-auswahl');
    await page.fill('#n-wunsch', 'für drei'); await los(page); await pruef(page); assert.equal(d.ki[2].wuensche, 'für zwei'); assert.equal(d.ki[3].wuensche, 'für drei'); assert.equal(d.ki[3].nur, 'A'); await ruhig(x);
  },
  async 'Testversion ändert und löscht keine echten Dateien'() {
    const x = await app(); const { page, d } = x;
    await page.evaluate(() => { location.hash = '#/rezept/alt/bearbeiten'; }); await page.getByRole('button', { name: 'Entfernen' }).first().click(); await page.getByRole('button', { name: 'Rezept löschen' }).click(); await page.getByRole('button', { name: /Wirklich löschen/ }).click(); await gespeichert(page);
    assert.equal(d.box.get('/rezepte.json'), JSON.stringify(ALT)); assert.ok(!doc(d).recipes.alt); await ruhig(x);
  },
  async 'Fehlende Menge: keine Summe, Gewicht nachtragen, Menge „4–6“ bleibt in den Notizen'() {
    const x = await app({ antwort: [200, [{ phase: 'ki' }, { ergebnis: { rezept: ERG.luecke } }]] }); const { page } = x;
    await fotos(page); await los(page); await pruef(page); assert.equal(await page.inputValue('#p-menge'), ''); assert.match(await page.inputValue('#p-notizen'), /Menge laut Vorlage: 4–6 Personen/); assert.equal(await page.inputValue('[data-kin="g100.kcal"]'), '');
    await page.locator('#p-luecken').scrollIntoViewIfNeeded(); await bild(page, '8-luecke'); await page.fill('[data-kig]', '125'); await page.locator('[data-kig]').blur(); await page.waitForFunction(() => document.querySelector('[data-kin="g100.kcal"]').value !== ''); assert.equal(await page.inputValue('[data-kin="g100.kcal"]'), String(ERG.plaetzchen.naehrwerte.je.g100.kcal.wert));
    await page.getByRole('button', { name: '+ Zutat' }).click(); await page.keyboard.type('50 g Nüsse'); await page.locator('#p-name').focus(); assert.equal(await page.inputValue('[data-kin="g100.kcal"]'), '', 'unbekannte neue Zutat: keine Summe'); await page.getByRole('button', { name: 'Nicht mitrechnen' }).click(); assert.notEqual(await page.inputValue('[data-kin="g100.kcal"]'), '');
    await page.fill('[data-kiz="zutaten"][data-i="1"]', '0,5 kg Mehl'); await page.locator('#p-name').focus(); assert.ok(+(await page.inputValue('[data-kin="g100.kh"]')).replace(',', '.') > ERG.plaetzchen.naehrwerte.je.g100.kh.wert); await ruhig(x);
  },
  async 'Abbrechen und Verwerfen speichern nichts'() {
    const x = await app(); const { page, d } = x; let frei; d.wartet = new Promise(r => { frei = r; });
    await fotos(page); await los(page); await page.getByText('Sicher senden').waitFor(); await page.waitForFunction(() => document.querySelectorAll('.lauf .fertig').length >= 1); await bild(page, '9-lauf'); await page.getByRole('button', { name: 'Abbrechen' }).click(); await page.getByText('Abgebrochen.').waitFor(); frei(); d.wartet = null;
    await page.waitForFunction(() => document.querySelectorAll('.fotos img').length === 1); assert.equal(await page.evaluate(() => KI.entwurf()), false);
    await los(page); await pruef(page); await page.getByRole('button', { name: 'Verwerfen' }).click(); await page.getByText('Zum Bestätigen').waitFor(); await page.getByRole('button', { name: 'Verwerfen' }).click(); await page.getByText('Verworfen.').waitFor();
    await page.reload(); await page.waitForFunction(() => store.status === 'ok'); assert.equal(await page.locator('.kikarte').count(), 0); assert.equal(Object.keys(doc(d).recipes).length, 1); assert.ok(!d.schreib.some(([, p]) => /jpg/.test(p))); await ruhig(x);
  },
  async 'Aus dem Gerätetest: „knapp ¼ l“, Ei im Teig, Backzeit ohne Kategorie, Salz unbekannt'() {
    const x = await app(); const { page } = x;
    const e = await page.evaluate(() => {
      const r = { id: 'z', name: 'Hefezopf', cat: '', ingredients: ['500 g Mehl', 'knapp ¼ l Milch', '1 Ei', 'etwas Butter'], steps: ['Mehl und Milch mischen.', 'Jetzt die anderen Zutaten dazu geben und kneten.', 'Wie ein Zopf flechten und mit Eigelb bestreichen.'], nutrition: { g100: { kcal: 340, w: 27 }, src: { g100: { kcal: 's', w: 's' } } } };
      const t = x => ingParts(x, 2);
      return { milch: t('knapp ¼ l Milch'), butter: t('etwas Butter'), rund: ingJoin(ingSplit('knapp ¼ l Milch')), schritte: stepIngs(r), back: [r, { name: 'Brotsuppe' }, { name: 'Gulasch' }].map(istBacken), nw: naehrHtml(r) };
    });
    assert.deepEqual(e.milch, { qty: 'knapp 500 ml', rest: 'Milch' }); assert.equal(e.butter.qty, ''); assert.equal(e.rund, 'knapp ¼ l Milch');
    assert.deepEqual(e.schritte, [['500 g Mehl', 'knapp ¼ l Milch'], ['1 Ei', 'etwas Butter'], []]); assert.deepEqual(e.back, [true, false, false]); assert.match(e.nw, /Salz<\/th><td>unbekannt/); await ruhig(x);
  },
  async 'Übersetztes Rezept: Hinweis, Umrechnung wächst mit, Fahrenheit stört die Anzeige nicht'() {
    const z = text => ({ text, unsicher: false, grund: null, vorschlaege: [], stelle: null });
    const rezept = { sprache: 'Englisch', name: 'Apfelkuchen (Apple Pie)', menge: null, einheit: null, quelle: null, hinweise: [], zeiten: {}, zutaten: [z('6 cups Äpfel, in Scheiben (etwa 700 g)'), z('2 EL Mehl')], schritte: [z('Äpfel und Mehl mischen.'), z('Bei 425 °F (etwa 220 °C) 15 Minuten backen. Auf 350 °F (etwa 175 °C) herunterschalten und 35–40 Minuten backen.')], naehrwerte: null };
    const x = await app({ antwort: [200, [{ phase: 'ki' }, { ergebnis: { rezept } }]] }); const { page, d } = x;
    await fotos(page); await los(page); await pruef(page); assert.match(await page.innerText('#p-sprache'), /Übersetzt aus: Englisch/); await bild(page, '13-uebersetzt');
    await page.getByRole('button', { name: 'Übernehmen' }).click(); await page.locator('.rtitle').waitFor(); await gespeichert(page); assert.equal(await page.innerText('.rtitle'), 'Apfelkuchen (Apple Pie)'); await bild(page, '14-uebersetzt');
    const e = await page.evaluate(() => { const t = '6 cups Äpfel, in Scheiben (etwa 700 g)', r = Object.values(view.recipes).find(y => /Apple/.test(y.name)); return { a: ingParts(t), b: ingParts(t, 2), c: ingParts('¾ cup Zucker (etwa 150 g)', 2), alt: ingParts('2 Dosen Tomaten (etwa 400 g)', 2).rest, rund: ingJoin(ingSplit(t)), gar: garList(r.steps)[1], heiz: JSON.stringify(preheat(r.steps)) }; });
    assert.deepEqual(e.a, { qty: '6 cups', rest: 'Äpfel, in Scheiben (etwa 700 g)' }); assert.deepEqual(e.b, { qty: '12 cups', rest: 'Äpfel, in Scheiben (etwa 1.400 g)' }); assert.deepEqual(e.c, { qty: '1½ cup', rest: 'Zucker (etwa 300 g)' }); assert.equal(e.alt, 'Tomaten (etwa 400 g)');
    assert.equal(e.rund, '6 cups Äpfel, in Scheiben (etwa 700 g)'); assert.equal(e.gar[0].temp, '220 → 175 °C'); assert.doesNotMatch(e.heiz, /425|350/); await ruhig(x);
  },
  async 'Teigvorschlag von 500 auf 450 g geändert, vor oder nach dem Übernehmen: alle Nährwerte folgen'() {
    const P = clon(PIE); P.naehrwerte.verlust = 15; Object.assign(P.vorschlaege[0], { text: '500 g Mürbeteig (Boden und Deckel)', gramm: 500 });
    const lauf = async (vor, nach) => {
      const x = await app({ antwort: [200, [{ phase: 'ki' }, { ergebnis: { rezept: P } }]] }), { page, d } = x, karte = t => page.locator('.vor', { hasText: t }), ja = async t => karte(t).getByRole('button', { name: 'Übernehmen' }).click();
      await fotos(page); await los(page); await pruef(page); await ja('Menge fehlt');
      if (vor) await karte('Zutat fehlt: Teig').locator('textarea').fill(vor + ' g Mürbeteig (Boden und Deckel)'); await ja('Zutat fehlt: Teig');
      if (nach) { const f = page.locator('textarea[data-kiz="zutaten"]').last(); await f.fill(nach + ' g Mürbeteig (Boden und Deckel)'); await f.blur(); }
      await page.getByRole('button', { name: 'Übernehmen' }).last().click(); await page.locator('.rtitle').waitFor(); await gespeichert(page);
      const r = Object.values(doc(d).recipes).find(y => y.id !== 'alt'); await ruhig(x); return { t: r.ki.liste[0].t === r.ingredients.at(-1) ? r.ingredients.at(-1) : '', n: r.nutrition };
    };
    const [a, b, c] = await Promise.all([lauf(), lauf(450), lauf(0, 450)]); if (process.env.ZEIG) console.log(JSON.stringify([a, b], null, 1));
    assert.match(a.t, /^500 g/); assert.match(b.t, /^450 g/); assert.deepEqual(c, b); assert.ok(b.n.gPort < a.n.gPort && b.n.port.kcal < a.n.port.kcal && b.n.port.f < a.n.port.f && b.n.port.kh < a.n.port.kh);
  },
  async 'Nach dem Speichern geändert: Nährwerte und „Mit KI ergänzt“ ziehen mit, Originale und eigene Werte bleiben'() {
    const P = clon(PIE); P.naehrwerte.verlust = 15; P.naehrwerte.original = [{ naehrwert: 'e', wert: 9.9, bezug: 'g100', text: '9,9 g Eiweiß' }]; Object.assign(P.vorschlaege[0], { text: '500 g Mürbeteig (Boden und Deckel)', gramm: 500 });
    const neu = async teig => { const x = await app({ antwort: [200, [{ phase: 'ki' }, { ergebnis: { rezept: P } }]] }), { page } = x, karte = t => page.locator('.vor', { hasText: t }), ja = async t => karte(t).getByRole('button', { name: 'Übernehmen' }).click();
      await fotos(page); await los(page); await pruef(page); if (teig) await karte('Zutat fehlt: Teig').locator('textarea').fill(teig + ' g Mürbeteig (Boden und Deckel)'); for (const t of ['Menge fehlt', 'Zutat fehlt: Teig', 'Backzeit']) await ja(t);
      await page.getByRole('button', { name: 'Übernehmen' }).last().click(); await page.locator('.rtitle').waitFor(); await gespeichert(page); return x; };
    const rez = x => Object.values(doc(x.d).recipes).find(y => y.id !== 'alt');
    const [x, y] = await Promise.all([neu(), neu(450)]), { page } = x, ziel = rez(y), feld = (s, v) => page.locator(s).fill(v).then(() => page.locator(s).blur()), stand = async () => { await gespeichert(page); return rez(x); };
    let r = rez(x); assert.equal(r.nwBasis.zeilen.length, 9); assert.equal(r.nutrition.src.g100.e, 'o'); assert.notDeepEqual(r.nutrition, ziel.nutrition); assert.equal(ziel.ki.liste[0].g, 1); assert.equal(r.ki.liste[0].g, undefined);
    await page.evaluate(id => { location.hash = '#/rezept/' + id + '/bearbeiten'; }, r.id); const q = page.locator('.ing-q').last(); await q.fill('450'); await q.blur(); r = await stand();
    assert.equal(r.ingredients.at(-1), '450 g Mürbeteig (Boden und Deckel)'); assert.deepEqual(r.nutrition, ziel.nutrition); assert.equal(r.nutrition.gPort, 151); assert.deepEqual(r.ki.liste, ziel.ki.liste); assert.deepEqual(r.nutritionBasis, ziel.nutritionBasis);
    assert.equal(await page.inputValue('[data-nut="port.kcal"]'), String(r.nutrition.port.kcal), 'offene Felder zeigen gleich die neuen Werte');
    await feld('[data-nut="g100.f"]', '7,7'); r = await stand(); assert.deepEqual(Object.values(r.nutrition.src.g100).filter(h => h === 'h').length, 1);
    await q.fill('300'); await q.blur(); r = await stand(); assert.equal(r.nutrition.g100.f, 7.7); assert.equal(r.nutrition.g100.e, 9.9); assert.ok(r.nutrition.port.f < ziel.nutrition.port.f); const vor = r.nutrition;
    await page.locator('.ing-n').first().fill('Drachenfrucht'); await page.locator('.ing-n').first().blur(); r = await stand(); assert.deepEqual(r.nutrition.ohne, ['Drachenfrucht']); assert.equal(r.ki.liste.length, 3);
    await page.locator('.ing-n').first().fill('Äpfel, in Scheiben (6 cups)'); await page.locator('.ing-n').first().blur(); assert.deepEqual((await stand()).nutrition, vor, 'zurückgenommen: wieder wie vorher');
    await feld('#f-serves', '10'); r = await stand(); assert.ok(r.nutrition.port.kcal < vor.port.kcal); assert.deepEqual(r.nutrition.g100, vor.g100); assert.equal(r.ki.liste[1].t, 'Menge: 10 Stück');
    await feld('[data-zeit="garen"]', '45'); r = await stand(); assert.equal(r.ki.liste[2].t, 'Koch- oder Backzeit: 45 Minuten');
    await page.evaluate(id => { location.hash = '#/rezept/' + id; }, r.id); await page.locator('.kierg').scrollIntoViewIfNeeded(); assert.match(await page.innerText('.kierg'), /300 g Mürbeteig[\s\S]*von dir geändert/); await bild(page, '26-nachgezogen');
    await page.evaluate(id => { location.hash = '#/rezept/' + id + '/bearbeiten'; }, r.id); await page.locator('[data-act="ingDel"]').last().click(); r = await stand(); assert.equal(r.ingredients.length, 8); assert.ok(!r.ki.liste.some(z => /Mürbeteig/.test(z.t))); assert.ok(r.nutrition.port.kcal < 300);
    await page.getByRole('button', { name: 'Nährwerte löschen' }).click(); await page.locator('.ing-q').first().fill('800'); await page.locator('.ing-q').first().blur(); assert.equal((await stand()).nutrition, null, 'gelöscht bleibt gelöscht');
    assert.equal(x.d.ki.length, 1, 'kein weiterer KI-Auftrag'); await ruhig(x); await ruhig(y);
  },
  async 'Salz ohne Menge: „~ 1,5 g“, Zutaten bleiben, Menge eintragen gilt, Übergabe an GutEssen unverändert'() {
    /* So liest GutEssen (V71, app.js) die Portionswerte */
    function recipePortion(x, count) {
      const p = x?.nutrition?.port, basis = x?.nutritionBasis;
      if (!p || x.nutritionMethod === 'filtrate' || !Number.isFinite(count) || count <= 0) return null;
      if (basis && (x.serves !== basis.serves || JSON.stringify(x.ingredients) !== JSON.stringify(basis.ingredients))) return null;
      const keys = ['kcal','e','f','kh'];
      if (!keys.every(k => Number.isFinite(p[k]) && p[k] >= 0)) return null;
      const n = [p.kcal,p.e,p.f,p.kh,null,p.b ?? null,null,null].map(v=>v === null ? null : v*count);
      return n.every(v=>v===null || Number.isFinite(v) && v>=0) ? n : null;
    }
    const S4 = { id: 'topf', name: 'Eintopf', cat: 'backen', serves: 4, yieldUnit: 'Personen', ingredients: ['1 kg Linsen', 'Gemüsebrühe', 'Salz'], steps: ['Kochen.'] }, NW = { original: [], verlust: 0, offen: [], fehlt: [], salzOffen: true, salzGramm: 6, zeilen: [nwz(1, 1000, MEHL, 'angabe')] };
    const start = async (rez, mehr = {}) => { const b = clon(ALT); b.recipes.topf = { ...clon(S4), ...rez }; const x = await app({ dateien: { '/rezepte.json': JSON.stringify(b) }, antwort: [200, [{ phase: 'ki' }, { ergebnis: { pruefung: { vorschlaege: [], naehrwerte: { ...NW, ...mehr } } } }]] }); await x.page.evaluate(() => { location.hash = '#/rezept/topf'; }); await x.page.getByRole('button', { name: 'Mit KI prüfen und ergänzen' }).click(); await x.page.locator('.vor').first().waitFor(); return x; };
    const sichern = async x => { await x.page.locator('.vor').first().getByRole('button', { name: 'Übernehmen' }).click(); await x.page.getByRole('button', { name: /Änderung(en)? speichern/ }).click(); await x.page.locator('.rtitle').waitFor(); await gespeichert(x.page); return doc(x.d).recipes.topf; };
    // Rezept ohne Nährwerte
    const x = await start({}), { page } = x; assert.match(await page.locator('.vor').innerText(), /Nährwerte fehlen/); let r = await sichern(x);
    assert.deepEqual(r.ingredients, S4.ingredients); assert.equal(r.nutrition.port.s, 1.5); assert.equal(r.nutrition.src.port.s, 's'); assert.equal(r.nutrition.src.port.kcal, 'b'); assert.equal(r.nutrition.sg, 1); assert.deepEqual([r.nwBasis.salz, r.nwBasis.salzOffen], [6, 1]);
    const t = await page.innerText('.naehr'); assert.match(t, /Salz\s+~ 0,6 g\s+~ 1,5 g/); assert.doesNotMatch(t, /geschätzt/); await page.locator('.naehr').scrollIntoViewIfNeeded(); await bild(page, '30-salz');
    assert.match(await page.evaluate(async () => (await readPdf(await recipePdf('topf'))).text), /~ 1,5 g/);
    assert.deepEqual(recipePortion(r, 2), [1726, 60, 10, 336, null, 30, null, null]); for (const g of ['g100', 'port']) for (const v of Object.values(r.nutrition[g])) assert.equal(typeof v, 'number');
    // im Bearbeiten: andere Menge, Salz mit Menge, Salz von Hand
    const q = await page.evaluate(async S0 => { const o = [], z = patch => { commit({ t: 'setRecipe', id: 'topf', patch }, true); const r = JSON.parse(JSON.stringify(view.recipes.topf)); o.push(r); };
      z({ ingredients: ['2 kg Linsen', 'Gemüsebrühe', 'Salz'] }); z({ ingredients: ['1 kg Linsen', 'Gemüsebrühe', '4 g Salz'] }); z({ ingredients: ['1 kg Linsen', '2 TL Salz'] }); z({ ingredients: ['1 kg Linsen', '8 g Salz'] }); z({ ingredients: ['1 kg Linsen'] }); z({ ingredients: S0 }); return o; }, S4.ingredients);
    assert.deepEqual(q.map(y => [y.nutrition.port.s, y.nutrition.src.port.s, y.nutrition.sg]), [[3, 's', 1], [1.5, 's', 1], [3, 's', 1], [2, 'b', undefined], [0, 'b', undefined], [1.5, 's', 1]]); for (const y of q) assert.ok(recipePortion(y, 1), 'GutEssen kann jeden Stand lesen');
    await page.evaluate(() => { location.hash = '#/rezept/topf/bearbeiten'; }); await page.fill('[data-nut="port.s"]', '1,1'); await page.locator('[data-nut="port.s"]').blur(); await page.locator('.ing-q').first().fill('2'); await page.locator('.ing-q').first().blur(); await gespeichert(page); r = doc(x.d).recipes.topf; assert.equal(r.nutrition.port.s, 1.1); assert.equal(r.nutrition.src.port.s, 'h'); assert.match(await page.evaluate(() => naehrHtml(view.recipes.topf)), /<td>1,1 g/); await ruhig(x);
    // schon mit V72 geprüft: nur das Salz kommt dazu
    const ALTNW = { port: { kcal: 800, e: 30, f: 5, kh: 160, b: 9, w: 30 }, src: { port: { kcal: 'o', e: 'h', f: 's', kh: 's', b: 's', w: 's' } }, ohne: ['Öl'] }, BAS = { ingredients: S4.ingredients, serves: 4 };
    const y = await start({ nutrition: ALTNW, nutritionBasis: BAS }), karte = await y.page.locator('.vor').first().innerText(); assert.match(karte, /Salz fehlt bei den Nährwerten[\s\S]*Salz ~ 1,5 g je Portion/); await bild(y.page, '31-salz-fehlt'); r = await sichern(y);
    assert.deepEqual(r.nutrition, { ...ALTNW, port: { ...ALTNW.port, s: 1.5 }, src: { port: { ...ALTNW.src.port, s: 's' } }, sg: 1 }); assert.deepEqual(r.nutritionBasis, BAS); assert.deepEqual(r.ingredients, S4.ingredients); assert.deepEqual(recipePortion(r, 1), recipePortion({ ...S4, nutrition: ALTNW, nutritionBasis: BAS }, 1)); assert.match(r.ki.liste[0].t, /^Salz ~ 1,5 g/); await ruhig(y);
    // Dienst nennt nichts: weiter unbekannt
    const vier = { nutrition: { port: { kcal: 800, e: 30, f: 5, kh: 160 } } }, w = await start(vier); assert.match(await w.page.locator('.vor').innerText(), /Salz\s+–\s+~ 1,5 g/); await ruhig(w);
    const z = await start(vier, { salzGramm: undefined }); assert.match(await z.page.locator('.vor').innerText(), /Salz\s+–\s+unbekannt/); await ruhig(z);
  },
  async 'Testversion: vor dem Verbinden angelegt, danach sind die echten Rezepte trotzdem als Kopie da'() {
    const x = await app(), { page, d } = x; d.box.delete('/rezepte-test.json');
    await page.evaluate(async () => { store.base = emptyDoc(); store.rev = null; store.pending = []; view = computeView(); commit({ t: 'setRecipe', id: 'neu1', patch: { name: 'Vorher angelegt', cat: 'backen' } }); await sync(); }); await gespeichert(page);
    assert.deepEqual(Object.keys(doc(d).recipes).sort(), ['alt', 'neu1']); assert.equal(d.box.get('/rezepte.json'), JSON.stringify(ALT)); await ruhig(x);
  },
  async 'Testversion: Testkopie wurde gelöscht, das Gerät kennt noch die alte; Neues bleibt, Kopie entsteht neu'() {
    const x = await app(), { page, d } = x;
    for (const neu of [true, false]) {
      d.box.delete('/rezepte-test.json');
      await page.evaluate(async neu => { store.rev = 'alt'; if (neu) commit({ t: 'setRecipe', id: 'neu1', patch: { name: 'Neu', cat: 'backen' } }); await sync(); }, neu); await gespeichert(page);
      assert.ok(doc(d).recipes.alt); if (neu) assert.ok(doc(d).recipes.neu1); assert.equal(d.box.get('/rezepte.json'), JSON.stringify(ALT));
    } await ruhig(x);
  },
  async 'Import mit Vorschlägen: Apple Pie, einzeln übernehmen, ändern, weglassen, rückgängig; Nährwerte rechnen ohne KI mit'() {
    const x = await app({ antwort: [200, [{ phase: 'ki' }, { ergebnis: { rezept: PIE } }]] }), { page, d } = x, karte = t => page.locator('.vor', { hasText: t }), kcal = b => page.inputValue(`[data-kin="${b}.kcal"]`);
    await fotos(page); await los(page); await pruef(page); assert.equal(d.ki[0].modus, 'import'); assert.match(await page.innerText('#p-vor'), /4 offen/i); await bild(page, '20-vorschlaege');
    const vorher = await kcal('g100'); assert.ok(+vorher > 100); assert.equal(await kcal('portion'), ''); assert.match(await page.innerText('#p-nwhint'), /möglicherweise zu niedrig. Nicht mitgerechnet: Mürbeteig/); await page.locator('.kinaehr').scrollIntoViewIfNeeded(); await bild(page, '21-zu-niedrig');
    assert.equal(await page.locator('textarea[data-kiz="zutaten"]').count(), 8, 'die Zutatenliste bleibt unberührt');
    await karte('Zutat fehlt: Teig').getByRole('button', { name: 'Übernehmen' }).click(); assert.equal(await page.locator('textarea[data-kiz="zutaten"]').count(), 9); assert.match(await page.innerText('.kipruef'), /ergänzt · KI-Schätzung/); assert.doesNotMatch(await page.innerText('#p-nwhint'), /zu niedrig/); const mit = await kcal('g100'); assert.ok(+mit > +vorher + 50, vorher + ' ' + mit);
    await page.locator('.vorfertig.ja').getByRole('button').click(); assert.equal(await page.locator('textarea[data-kiz="zutaten"]').count(), 8); assert.equal(await kcal('g100'), vorher);
    await page.fill('.vor textarea >> nth=0', '200 g Mürbeteig (Boden und Deckel)'); await karte('Zutat fehlt: Teig').getByRole('button', { name: 'Übernehmen' }).click(); const halb = await kcal('g100'); assert.ok(+halb > +vorher && +halb < +mit);
    await page.locator('[data-vor]', { hasText: 'Menge fehlt' }).locator('textarea').fill('viele'); await karte('Menge fehlt').getByRole('button', { name: 'Übernehmen' }).click(); await page.getByText('Bitte so schreiben').waitFor();
    await karte('Menge fehlt').locator('textarea').fill('10 stück'); await karte('Menge fehlt').getByRole('button', { name: 'Übernehmen' }).click(); assert.equal(await page.inputValue('#p-menge'), '10'); assert.ok(+(await kcal('portion')) > 0);
    await karte('Backzeit').locator('input').fill('50'); await karte('Backzeit').getByRole('button', { name: 'Übernehmen' }).click(); assert.equal(await page.inputValue('#p-z-garen'), '50'); assert.match(await page.innerText('.bottom'), /Offene Vorschläge werden nicht gespeichert/);
    await page.waitForTimeout(300); await page.reload(); await page.waitForFunction(() => KI.entwurf()); await page.evaluate(() => { location.hash = '#/ki'; }); await pruef(page); assert.match(await page.innerText('#p-vor'), /1 offen/i); await bild(page, '22-uebernommen');
    await page.getByRole('button', { name: 'Übernehmen' }).last().click(); await page.locator('.rtitle').waitFor(); await gespeichert(page); const r = Object.values(doc(d).recipes).find(y => y.id !== 'alt');
    assert.equal(r.ingredients.at(-1), '200 g Mürbeteig (Boden und Deckel)'); assert.equal(r.serves, 10); assert.equal(r.yieldUnit, 'Stück'); assert.equal(r.times.garen, 50); assert.equal(r.steps[2], PIE.schritte[2].text, 'offener Vorschlag wird nicht gespeichert');
    assert.deepEqual(r.ki.liste.map(y => [y.t, y.h]), [['200 g Mürbeteig (Boden und Deckel)', 'schaetzung'], ['Menge: 10 Stück', 'schaetzung'], ['Koch- oder Backzeit: 50 Minuten', 'berechnet']]); assert.equal(r.ki.vorher, undefined); assert.equal(r.nutrition.ohne, undefined); assert.equal(Object.keys(r.nutrition.g100).length, 8); assert.equal(d.ki.length, 1);
    assert.match(await page.innerText('.content'), /Mit KI ergänzt/i); await page.locator('.kierg').scrollIntoViewIfNeeded(); await bild(page, '23-danach');
    const e = await page.evaluate(() => ({ a: ingParts('etwa 700 g Äpfel, in Scheiben (6 cups)'), b: ingParts('etwa 700 g Äpfel, in Scheiben (6 cups)', 2), c: ingParts('etwa 240 ml Milch (1 cup)', .5), d: ingParts('etwa 150 g Zucker (¾ cup)', 2).rest, e: ingParts('400 g Tomaten (2 Dosen)', 2).rest, s: stepIngs(Object.values(view.recipes).find(y => /Pie/.test(y.name))) }));
    assert.deepEqual(e.a, { qty: 'etwa 700 g', rest: 'Äpfel, in Scheiben (6 cups)' }); assert.deepEqual(e.b, { qty: 'etwa 1,4 kg', rest: 'Äpfel, in Scheiben (12 cups)' }); assert.deepEqual(e.c, { qty: 'etwa 120 ml', rest: 'Milch (½ cup)' }); assert.equal(e.d, 'Zucker (1½ cup)'); assert.equal(e.e, 'Tomaten (2 Dosen)'); assert.ok(e.s[1].some(t => /Äpfel/.test(t)), JSON.stringify(e.s)); await ruhig(x);
  },
  async 'Vorschläge weggelassen: Rezept wie in der Vorlage, Hinweis auf zu niedrige Werte bleibt beim Rezept'() {
    const x = await app({ antwort: [200, [{ phase: 'ki' }, { ergebnis: { rezept: PIE } }]] }), { page, d } = x; await fotos(page); await los(page); await pruef(page);
    await page.locator('.vor').first().getByRole('button', { name: 'Weglassen' }).click(); await page.getByRole('button', { name: 'Übernehmen' }).last().click(); await page.locator('.rtitle').waitFor(); await gespeichert(page);
    const r = Object.values(doc(d).recipes).find(y => y.id !== 'alt'); assert.deepEqual(r.ingredients, PIE.zutaten.map(z => z.text)); assert.deepEqual(r.steps, PIE.schritte.map(z => z.text)); assert.equal(r.ki, undefined); assert.equal(r.serves, null); assert.deepEqual(r.nutrition.ohne, ['Mürbeteig (Boden und Deckel)']);
    assert.match(await page.innerText('.naehr'), /möglicherweise zu niedrig/); assert.match(await page.evaluate(async id => (await readPdf(await recipePdf(id))).text, r.id), /möglicherweise zu niedrig/); await ruhig(x);
  },
  async 'Gespeichertes Rezept prüfen: nur nach Bestätigung, alter Stand zurückholbar, Notizen und Fotos bleiben hier'() {
    const basis = clon(ALT); basis.recipes.brot = clon(BROT); const x = await app({ dateien: { '/rezepte.json': JSON.stringify(basis) }, antwort: [200, [{ phase: 'ki' }, { ergebnis: { pruefung: BROTP } }]] }), { page, d } = x, auf = () => page.evaluate(() => { location.hash = '#/rezept/brot'; }), start = () => page.getByRole('button', { name: 'Mit KI prüfen und ergänzen' }).click(), da = () => page.getByRole('heading', { name: 'Rezept prüfen' }).waitFor();
    await auf(); await page.waitForTimeout(400); await page.locator('.kiprf').evaluate(e => e.scrollIntoView({ block: 'end' })); await bild(page, '24-knopf'); assert.deepEqual(d.ki, []); await start(); await da();
    assert.deepEqual(d.ki[0].rezept, { name: 'Landbrot', menge: '', zutaten: BROT.ingredients, schritte: BROT.steps, zeiten: 'Arbeitszeit 20 Minuten', naehrwerte: 'je 100 g: Energie 219 kcal, Eiweiß 7,6 g, Fett 1,1 g, Kohlenhydrate 43 g' }); assert.doesNotMatch(JSON.stringify(d.ki[0]), /geheim|foto/); await bild(page, '25-brot');
    assert.match(await page.innerText('.kinaehr'), /219/); await page.getByRole('button', { name: 'Schließen' }).click(); await page.locator('.rtitle').waitFor(); assert.deepEqual(doc(d).recipes.brot, BROT, 'ohne Übernahme bleibt alles gleich');
    await start(); await da(); const k = t => page.locator('.vor', { hasText: t });
    await k('Salz wirkt').getByRole('button', { name: 'Übernehmen' }).click(); assert.match(await page.innerText('#p-nwhint'), /bisherigen Nährwerte bleiben stehen/); await k('Brotgewürz').getByRole('button', { name: 'Übernehmen' }).click(); await k('Backzeit').getByRole('button', { name: 'Übernehmen' }).click();
    const vg = await k('Nährwerte neu berechnen').innerText(); assert.match(vg, /nur vier ungefähre Werte/); assert.match(vg, /je 100 g\s+bisher\s+neu\s+Energie\s+219 kcal\s+\d+ kcal/); assert.match(vg, /Wasser\s+–\s+\d+ g/); await k('Nährwerte neu berechnen').scrollIntoViewIfNeeded(); await bild(page, '25-vergleich');
    await k('Nährwerte neu berechnen').getByRole('button', { name: 'Übernehmen' }).click(); assert.match(await page.innerText('.kinaehr'), /bisher 219/); assert.deepEqual(doc(d).recipes.brot, BROT, 'vor dem Speichern nichts geändert'); await page.locator('.kinaehr').scrollIntoViewIfNeeded(); await bild(page, '26-brot-neu');
    await page.getByRole('button', { name: '4 Änderungen speichern' }).click(); await page.locator('.rtitle').waitFor(); await gespeichert(page); let r = doc(d).recipes.brot;
    assert.deepEqual(r.ingredients, ['1 kg Weizenmehl', '700 ml Wasser', '20 g Salz', '10 g Hefe', '1 EL Brotgewürz']); assert.equal(r.steps[1], 'Bei 230 °C etwa 50 Minuten backen.'); assert.equal(r.steps[0], BROT.steps[0]); for (const f of ['notes', 'photo', 'times', 'name', 'source']) assert.deepEqual(r[f], BROT[f]);
    assert.ok(r.nutrition.g100.s > 1 && r.nutrition.g100.s < 2, JSON.stringify(r.nutrition)); assert.equal(Object.keys(r.nutrition.g100).length, 8); assert.deepEqual(r.ki.liste.map(y => [y.t, y.h, y.vor]), [['20 g Salz', 'schaetzung', '100 g Salz'], ['1 EL Brotgewürz', 'zubereitung', undefined], ['Schritt 2 geändert', 'schaetzung', 'Bei 230 °C backen.'], ['Nährwerte aus den Zutaten', 'schaetzung', undefined]]);
    await page.locator('.kierg').scrollIntoViewIfNeeded(); await bild(page, '27-brot-danach'); await page.getByRole('button', { name: 'Stand vor der Prüfung' }).click(); await page.getByRole('button', { name: 'Ja, zurückholen' }).click(); await gespeichert(page); r = doc(d).recipes.brot;
    for (const f of ['ingredients', 'steps', 'nutrition', 'times', 'notes']) assert.deepEqual(r[f], BROT[f]); assert.ok(!r.ki); assert.deepEqual(doc(d).recipes.alt, ALT.recipes.alt); await ruhig(x);
  },
  async 'Hinweise „Mit KI ergänzt“: dezent, ändern, löschen, Rezept und alter Stand bleiben'() {
    const basis = clon(ALT), b = basis.recipes.brot = clon(BROT); b.ki = { am: '2027-01-01', liste: [{ t: '15 Minuten bei 125 °C.', h: 'schaetzung' }, { t: 'Zweiter Hinweis', h: 'schaetzung' }], vorher: { steps: ['Alt'], ki: null } };
    const x = await app({ dateien: { '/rezepte.json': JSON.stringify(basis) } }), { page, d } = x, k = page.locator('.kierg'), knopf = n => k.getByRole('button', { name: n, exact: true }); await page.evaluate(() => { location.hash = '#/rezept/brot'; });
    await page.waitForTimeout(400); assert.match(await k.innerText(), /Stand 1\. Jan\.? 2027\. Es gilt immer das Rezept oben/); assert.equal(await k.locator('b').count(), 0); assert.ok(await k.locator('span').first().evaluate(e => +getComputedStyle(e).fontWeight <= 400)); await k.evaluate(e => e.scrollIntoView({ block: 'center' })); await bild(page, '40-hinweise');
    await knopf('Stand vor der Prüfung zurückholen').click(); assert.match(await k.innerText(), /Zurückgesetzt: Zubereitung\./);
    await knopf('Hinweise ändern oder löschen').click(); await bild(page, '41-hinweise-aendern'); const t = k.locator('textarea'); await t.first().fill(''); await t.first().blur(); assert.equal(await t.first().inputValue(), '15 Minuten bei 125 °C.');
    await t.first().fill('15–20 Minuten bei 150 °C.'); await knopf('Fertig').click(); assert.match(await k.innerText(), /15–20 Minuten bei 150 °C\.[\s\S]*von dir geändert/); await gespeichert(page); assert.deepEqual(doc(d).recipes.brot.ki.liste[0], { t: '15–20 Minuten bei 150 °C.', h: 'schaetzung', g: 1 });
    await knopf('Hinweise ändern oder löschen').click(); await t.first().fill('Getippt und gleich gelöscht'); await knopf('Löschen').first().click(); assert.equal(await t.count(), 1); assert.equal(await t.inputValue(), 'Zweiter Hinweis'); await knopf('Löschen').click(); assert.match(await k.innerText(), /verschwindet auch/); await knopf('Wirklich löschen').click(); assert.equal(await k.count(), 0); await gespeichert(page);
    const r = doc(d).recipes.brot; assert.deepEqual(r.ki, { ...b.ki, liste: [], aus: 1 }); for (const f of ['ingredients', 'steps', 'nutrition', 'notes']) assert.deepEqual(r[f], BROT[f]); assert.deepEqual(d.ki, []); await ruhig(x);
  },
  async 'Prüfung: Originale und eigene Nährwerte bleiben, unpassende Originale nur auf Wunsch ersetzen, inzwischen geändertes Rezept wird nicht überschrieben, nichts gefunden'() {
    const basis = clon(ALT), b = basis.recipes.brot = clon(BROT); b.serves = 2; b.yieldUnit = 'Brote'; b.nutrition = { g100: { kcal: 900, e: 9.9, f: 1.1, kh: 43 }, src: { g100: { kcal: 'o', e: 'h', f: 's', kh: 's' } } };
    const x = await app({ dateien: { '/rezepte.json': JSON.stringify(basis) }, antwort: [200, [{ phase: 'ki' }, { ergebnis: { pruefung: BROTP } }]] }), { page, d } = x, los2 = async () => { await page.evaluate(() => { location.hash = '#/rezept/brot'; }); await page.getByRole('button', { name: 'Mit KI prüfen und ergänzen' }).click(); await page.getByRole('heading', { name: 'Rezept prüfen' }).waitFor(); }, k = t => page.locator('.vor', { hasText: t });
    await los2(); assert.equal(await k('Nährwerte neu berechnen').count(), 0); assert.equal(await k('passen nicht zu den Zutaten').count(), 1); await k('Salz wirkt').getByRole('button', { name: 'Übernehmen' }).click();
    let t = await page.innerText('.kinaehr'); assert.match(t, /900/); assert.match(t, /9,9/); await k('passen nicht').getByRole('button', { name: 'Übernehmen' }).click(); t = await page.innerText('.kinaehr'); assert.match(t, /bisher 900/); assert.match(t, /9,9\s*von Hand/);
    await page.evaluate(() => commit({ t: 'setRecipe', id: 'brot', patch: { ingredients: ['anders'] } })); await page.getByRole('button', { name: /Änderungen speichern/ }).click(); await page.getByText('inzwischen geändert').waitFor(); await gespeichert(page); assert.deepEqual(doc(d).recipes.brot.ingredients, ['anders']); assert.ok(!doc(d).recipes.brot.ki);
    await page.getByRole('button', { name: 'Abbrechen' }).click(); await page.getByRole('button', { name: 'Abbrechen' }).click(); await page.locator('.rtitle').waitFor(); await ruhig(x);
    const y = await app({ dateien: { '/rezepte.json': JSON.stringify(basis) }, antwort: [200, [{ phase: 'ki' }, { ergebnis: { pruefung: { vorschlaege: [], naehrwerte: null } } }]] }); await y.page.evaluate(() => { location.hash = '#/rezept/brot'; }); await y.page.getByRole('button', { name: 'Mit KI prüfen und ergänzen' }).click(); await y.page.getByText('Der KI ist nichts aufgefallen').waitFor(); await y.page.getByRole('button', { name: 'Schließen' }).click(); await y.page.locator('.rtitle').waitFor(); await ruhig(y);
    const z = await app({ antwort: [200, [{ fehler: 'kostengrenze' }]] }); await z.page.evaluate(() => { location.hash = '#/rezept/alt'; }); await z.page.getByRole('button', { name: 'Mit KI prüfen und ergänzen' }).click(); await z.page.getByRole('heading', { name: 'Kostengrenze erreicht' }).waitFor(); await z.page.getByRole('button', { name: 'Zurück', exact: true }).click(); await z.page.locator('.rtitle').waitFor(); await ruhig(z);
    const w = await app({ ki: false }); await w.page.evaluate(() => { location.hash = '#/rezept/alt'; }); await w.page.locator('.rtitle').waitFor(); assert.equal(await w.page.getByText('Mit KI prüfen').count(), 0); await ruhig(w);
  },
  async 'Einstellungen: Verbrauch zurücksetzen mit Nachfrage, während eines Auftrags und ohne Antwort nicht'() {
    const S0 = { kiAktiv: true, gesamtUsd: 1.08, gesamtlimitUsd: 15, letzterUsd: .03, sperre: null, seit: '2026-12-31' }, x = await app({ stand: [200, S0] }), { page, d, ctx } = x, knopf = n => page.getByRole('button', { name: n, exact: true });
    await page.evaluate(() => { location.hash = '#/einstellungen'; }); await page.getByText('Erfasst seit 31.12.2026').waitFor(); await knopf('Zurücksetzen').scrollIntoViewIfNeeded(); await bild(page, '40-null'); await knopf('Zurücksetzen').click(); await page.getByText('beide iPhones').waitFor(); await bild(page, '41-nachfrage'); await knopf('Abbrechen').click(); assert.ok(!d.ki.includes('null'));
    d.null = [[409, { fehler: 'laeuft' }], 'weg', [200, { ...S0, gesamtUsd: 0, letzterUsd: null, seit: '2027-01-02' }]]; const los0 = async () => { await knopf('Zurücksetzen').click(); await knopf('Ja, zurücksetzen').click(); };
    await ctx.setOffline(true); await los0(); await page.getByText('Es wurde nichts zurückgesetzt').waitFor(); await ctx.setOffline(false); await knopf('Abbrechen').click(); assert.equal(d.null.length, 3);
    await los0(); await page.getByText('läuft noch ein KI-Auftrag').waitFor(); await page.getByText('1,08 $ von 15,00 $').waitFor(); await los0(); await page.getByText('nicht geklappt').waitFor(); await page.getByText('1,08 $ von 15,00 $').waitFor();
    await los0(); await page.getByText('0,00 $ von 15,00 $').waitFor(); await page.getByText('Erfasst seit 2.1.2027').waitFor(); assert.equal(await knopf('Zurücksetzen').count(), 0); assert.equal(d.auth, 'Bearer ' + CODE); await ruhig(x);
    const y = await app(); await y.page.evaluate(() => { location.hash = '#/einstellungen'; }); await y.page.getByText('1,08 $ von').waitFor(); assert.equal(await y.page.getByRole('button', { name: 'Zurücksetzen', exact: true }).count(), 0, 'alter Dienst: keine Taste'); await ruhig(y);
  },
  async 'Offline: nichts senden, Entwurf bleibt, später übernehmen; Hochladefehler legt kein halbes Rezept an'() {
    const x = await app(); const { page, d, ctx } = x;
    await fotos(page); await ctx.setOffline(true); await los(page); await page.getByRole('heading', { name: 'Kein Internet' }).waitFor(); assert.deepEqual(d.ki, []); await ctx.setOffline(false);
    await page.getByRole('button', { name: 'Noch einmal versuchen' }).click(); await pruef(page); await klaeren(page); await ctx.setOffline(true); await page.getByRole('button', { name: 'Übernehmen' }).click(); await page.getByText('Der Entwurf bleibt gespeichert').waitFor(); assert.equal(Object.keys(await page.evaluate(() => view.recipes)).length, 1); await ctx.setOffline(false);
    d.uploadKaputt = true; await page.getByRole('button', { name: 'Übernehmen' }).click(); await page.getByText('konnten nicht gespeichert werden').waitFor(); assert.equal(Object.keys(await page.evaluate(() => view.recipes)).length, 1); d.uploadKaputt = false;
    await page.getByRole('button', { name: 'Übernehmen' }).click(); await page.locator('.rtitle').waitFor(); await gespeichert(page); assert.equal(Object.keys(doc(d).recipes).length, 2); assert.equal(d.ki.length, 1); await ruhig(x);
  },
  async 'Webseite: Adresse, Bild, Quelle bleibt, Text ohne KI weiter möglich'() {
    const PNG = fs.readFileSync(path.join(ROOT, 'icon-192.png')).toString('base64'), rezept = { ...clon(PIE), vorschlaege: [] };
    const x = await app({ antwort: [200, [{ phase: 'webseite' }, { phase: 'ki' }, { ergebnis: { ki: true, rezept, adresse: 'https://www.kochen.example/pie?id=7&utm_source=x', bild: { typ: 'image/png', daten: PNG } } }]] }); const { page, d } = x;
    await page.evaluate(() => { location.hash = '#/neu/backen'; }); await page.getByRole('button', { name: 'Webseite', exact: true }).click(); await bild(page, '20-webseite');
    assert.equal(await page.getByRole('button', { name: 'Anlegen', exact: true }).count(), 0); await los(page); await page.getByText('Bitte zuerst die Internetadresse oder den Rezepttext einfügen').waitFor(); assert.deepEqual(d.ki, []);
    await page.fill('#n-link', 'https://cookidoo.de/recipes/1'); await los(page); await page.getByText('Cookidoo-Rezepte bitte oben').waitFor(); assert.deepEqual(d.ki, []);
    await page.fill('#n-link', 'Schau mal: https://kurz.example/p?fbclid=abc&id=7#top'); await los(page); await pruef(page); await bild(page, '21-webseite-pruefen');
    assert.deepEqual(Object.keys(d.ki[0]).sort(), ['id', 'link', 'modus']); assert.equal(d.ki[0].link, 'https://kurz.example/p?id=7'); assert.equal(await page.inputValue('#p-quelle'), 'https://www.kochen.example/pie?id=7'); assert.equal(await page.getByRole('link', { name: 'Originalseite öffnen' }).getAttribute('href'), 'https://www.kochen.example/pie?id=7');
    assert.deepEqual(d.schreib.filter(s => /jpg|pdf/.test(s[1])), []); await page.reload(); await page.evaluate(() => { location.hash = '#/ki'; }); await pruef(page); await page.locator('.webbild img').scrollIntoViewIfNeeded(); await bild(page, '22-webseite-bild');
    await page.getByRole('button', { name: 'Übernehmen', exact: true }).last().click(); await page.locator('.rtitle').waitFor(); await gespeichert(page);
    const r = Object.values(doc(d).recipes).find(y => y.id !== 'alt'); assert.equal(r.source, 'https://www.kochen.example/pie?id=7'); assert.match(r.photo, /^\/rezepte-test\/.+\/foto-web\.jpg$/); assert.match(r.notes, /Foto: kochen\.example/); assert.ok(!r.originals && !r.pdf && r.nutrition.g100.kcal > 0); assert.equal(d.ki.length, 1);
    await page.evaluate(() => { location.hash = '#/neu'; }); await page.getByRole('button', { name: 'Webseite', exact: true }).click(); await page.fill('#n-text', 'Suppe\nZutaten\n1 Zwiebel\nZubereitung\nKochen.'); await page.getByRole('button', { name: 'Ohne KI anlegen' }).click(); await page.getByText('Bitte kurz prüfen').waitFor(); assert.equal(d.ki.length, 1); await ruhig(x);
  },
  async 'Webseite: Bild weglassen, gesperrte Seite bietet andere Wege'() {
    const x = await app({ antwort: [200, [{ phase: 'ki' }, { ergebnis: { rezept: { ...clon(PIE), vorschlaege: [] }, adresse: 'https://a.example/', bild: { typ: 'image/png', daten: fs.readFileSync(path.join(ROOT, 'icon-192.png')).toString('base64') } } }]] });
    const hin = async p => { await p.evaluate(() => { location.hash = '#/neu'; }); await p.getByRole('button', { name: 'Webseite', exact: true }).click(); await p.fill('#n-link', 'a.example'); await los(p); };
    await hin(x.page); await pruef(x.page); await x.page.getByRole('button', { name: 'Bild weglassen' }).click(); await x.page.getByText('ohne Bild gespeichert').waitFor(); await x.page.getByRole('button', { name: 'Übernehmen', exact: true }).last().click(); await x.page.locator('.rtitle').waitFor(); await gespeichert(x.page); const r = Object.values(doc(x.d).recipes).find(y => y.id !== 'alt'); assert.ok(!r.photo && !/Foto:/.test(r.notes)); await ruhig(x);
    for (const [code, titel] of [['seite_gesperrt', 'Webseite gesperrt'], ['bezahlschranke', 'Nur für zahlende Leser'], ['seite_fehlt', 'Seite nicht gefunden'], ['seite_nicht_erreichbar', 'Webseite nicht erreichbar'], ['link_ungueltig', 'Webseite nicht erreichbar']]) {
      const y = await app({ antwort: [200, [{ phase: 'webseite' }, { fehler: code }]] }); await hin(y.page); await y.page.getByRole('heading', { name: titel }).waitFor(); assert.match(await y.page.innerText('.content'), /nichts berechnet/); if (code === 'seite_gesperrt') await bild(y.page, '23-gesperrt');
      await y.page.getByRole('button', { name: code === 'seite_gesperrt' ? 'PDF-Datei nehmen' : 'Text einfügen' }).click(); await y.page.locator(code === 'seite_gesperrt' ? '#n-filename' : '#n-text').waitFor(); if (code !== 'seite_gesperrt') assert.equal(await y.page.inputValue('#n-link'), 'https://a.example/'); await ruhig(y);
    }
  },
  async 'PDF: ein Rezept über zwei Seiten, Original-PDF bleibt, Textebene geht mit'() {
    const x = await app(); const { page, d } = x; await pdfRein(page, pdf(['Seite eins: 500 g Mehl', 'Seite zwei: backen'])); await page.locator('#ki-pdf').getByText('2 Seiten').waitFor(); await bild(page, '30-pdf');
    await los(page); await pruef(page); const a = d.ki[0]; assert.equal(a.art, 'pdf'); assert.equal(a.modus, 'import'); assert.equal(a.bilder.length, 2); assert.ok(a.bilder.every(b => b.startsWith('/9j/'))); assert.match(a.text, /Seite 1:\nSeite eins: 500 g Mehl[\s\S]*Seite 2:\nSeite zwei/); assert.ok(!('nur' in a));
    assert.equal(await page.locator('.vorlage img').count(), 2); await bild(page, '31-pdf-pruefen'); await page.reload(); await page.evaluate(() => { location.hash = '#/ki'; }); await pruef(page); await klaeren(page); await page.getByRole('button', { name: 'Übernehmen', exact: true }).last().click(); await page.locator('.rtitle').waitFor(); await gespeichert(page);
    const r = Object.values(doc(d).recipes).find(y => y.id !== 'alt'); assert.match(r.pdf, /^\/rezepte-test\/.+\/Oma Hefte\.pdf$/); assert.ok(!r.originals); assert.deepEqual(d.schreib.filter(s => /\.(pdf|jpg)$/.test(s[1])), [['upload', r.pdf]]); assert.equal(d.ki.length, 1);
    await page.evaluate(() => { location.hash = '#/neu'; }); await pdfRein(page, pdf(['Suppe', 'x'])); await page.getByRole('button', { name: 'Ohne KI anlegen' }).click(); await page.getByText('Bitte kurz prüfen').waitFor(); await gespeichert(page); assert.equal(d.ki.length, 1); await ruhig(x);
  },
  async 'PDF mit mehreren Rezepten: wählen, nacheinander übernehmen, Auswahl bleibt nach Neustart'() {
    const antworten = [[200, [{ phase: 'ki' }, { ergebnis: { auswahl: [{ name: 'Suppe', von: 1, bis: 2 }, { name: 'Brot', von: 3, bis: 3 }] } }]], [200, [{ phase: 'ki' }, { ergebnis: { rezept: { ...clon(PIE), name: 'Brot', vorschlaege: [] } } }]], [200, [{ phase: 'ki' }, { ergebnis: { rezept: { ...clon(PIE), name: 'Suppe', vorschlaege: [] } } }]]];
    const x = await app({ antwort: antworten }); const { page, d } = x; await pdfRein(page, pdf(['A', 'B', 'C'])); await page.locator('#ki-pdf').getByText('3 Seiten').waitFor(); await los(page); await page.getByRole('heading', { name: 'Welches Rezept?' }).waitFor(); await bild(page, '32-pdf-auswahl'); assert.equal(d.ki.length, 1);
    await page.getByRole('radio', { name: /Brot/ }).click(); await page.reload(); await page.evaluate(() => { location.hash = '#/'; }); await page.getByText('Noch 2 Rezepte im PDF').click(); await page.getByRole('radio', { name: /Brot/ }).click(); await los(page); await pruef(page); assert.equal(d.ki[1].nur, 'Brot'); assert.equal(d.ki[1].bilder.length, 1); assert.match(d.ki[1].text, /C/);
    await page.getByRole('button', { name: 'Übernehmen', exact: true }).last().click(); await page.getByRole('heading', { name: 'Noch ein Rezept?' }).waitFor(); await gespeichert(page); await bild(page, '33-pdf-weiter'); await los(page); await pruef(page); assert.equal(d.ki[2].nur, 'Suppe'); assert.equal(d.ki[2].bilder.length, 2);
    await page.getByRole('button', { name: 'Übernehmen', exact: true }).last().click(); await page.locator('.rtitle').waitFor(); await gespeichert(page); const l = Object.values(doc(d).recipes).filter(y => y.id !== 'alt'); assert.deepEqual(l.map(r => r.name).sort(), ['Brot', 'Suppe']); assert.ok(l.every(r => r.pdf.includes(r.id))); assert.equal(await page.evaluate(() => KI.entwurf()), false); assert.equal(d.ki.length, 3); await ruhig(x);
  },
  async 'PDF: Gerichtfoto wird Rezeptbild, weglassen geht, Logo und Scan zählen nicht'() {
    for (const [art, weg] of [['foto', false], ['foto', true], ['logo'], ['scan']]) {
      const x = await app(); const { page, d } = x; const p = new jsPDF({ unit: 'mm', format: 'a4' }), b = new Uint8Array(fs.readFileSync(JPG)); p.text('Eintopf', 20, 30); p.addImage(b, 'PNG', ...({ foto: [110, 20, 80, 60], logo: [90, 5, 20, 20], scan: [0, 0, 210, 297] })[art]);
      await pdfRein(page, Buffer.from(p.output('arraybuffer'))); await page.locator('#ki-pdf').getByText('1 Seite').waitFor(); await los(page); await pruef(page); const g = page.getByText('Bild aus dem PDF'); assert.equal(await g.count(), art === 'foto' ? 1 : 0);
      if (art !== 'foto') continue; assert.ok(await page.locator('.webbild img').evaluate(async i => { await i.decode(); return Math.abs(i.naturalWidth / i.naturalHeight - 4 / 3) < .03 && i.naturalWidth > 1000; }));
      if (weg) await page.getByRole('button', { name: 'Bild weglassen' }).click(); else { await page.reload(); await page.evaluate(() => { location.hash = '#/ki'; }); await g.waitFor(); }
      await klaeren(page); await page.getByRole('button', { name: 'Übernehmen', exact: true }).last().click(); await page.locator('.rtitle').waitFor(); await gespeichert(page); const r = Object.values(doc(d).recipes).find(y => y.id !== 'alt');
      assert.ok(r.pdf); assert.equal(!!r.photo, !weg); if (!weg) assert.match(r.photo, /^\/rezepte-test\/.+\/foto-pdf\.jpg$/); assert.equal(d.ki.length, 1); assert.equal(d.ki[0].bilder.length, 1); await ruhig(x);
    }
  },
  async 'Aus dem Gerätetest V75: Gesamtzeit kürzer als Kochzeit wird gefragt, „gestr. TL“ wird als Einheit erkannt'() {
    const zt = (m, text) => ({ minuten: m, text, unsicher: false, grund: '', auswahl: [] }), rezept = { ...clon(PIE), name: 'Eintopf', sprache: null, vorschlaege: [], schritte: [{ text: 'Form (9 x 5 Zoll) fetten.', unsicher: false, grund: '', vorschlaege: [], stelle: null }], zeiten: { garen: zt(50, '50 min'), gesamt: zt(30, '30 min') }, zutaten: ['1 gestr. TL Salz', '2 gehäufte EL Mehl', '1 1/2 TL Zucker', '1 große Tomate', '1 stick (113 g) Butter, weich', '1/2 cup / 120 ml Milch', 'etwa 250 g Mehl (2 cups)', '1 Dose (400 g) Tomaten'].map(text => ({ text, unsicher: false, grund: '', vorschlaege: [], stelle: null })) };
    const x = await app({ antwort: [200, [{ phase: 'ki' }, { ergebnis: { rezept } }]] }); const { page, d } = x; await fotos(page); await los(page); await pruef(page);
    assert.match(await page.innerText('.content'), /Passt nicht zusammen: Koch- oder Backzeit 50 Minuten, Gesamt aber nur 30 Minuten/); assert.doesNotMatch(await page.innerText('#p-vor'), /passen zusammen/);
    await page.selectOption('#p-kat', '');await page.fill('#p-z-garen', '25'); await page.getByRole('button', { name: 'Übernehmen', exact: true }).last().waitFor(); await page.fill('#p-z-garen', '50'); await page.getByRole('button', { name: '1 Stelle klären' }).click(); await page.locator('.field.zweifel').getByRole('button', { name: 'Weglassen' }).click();
    await page.getByRole('button', { name: 'Übernehmen', exact: true }).last().click(); await page.locator('.rtitle').waitFor(); await gespeichert(page); const r = Object.values(doc(d).recipes).find(y => y.id !== 'alt');
    assert.deepEqual(r.ingredients, ['1 TL Salz (gestrichen)', '2 EL Mehl (gehäuft)', '1 1/2 TL Zucker', '1 große Tomate', '113 g Butter, weich (1 stick)', '120 ml Milch (1/2 cup)', 'etwa 250 g Mehl (2 cups)', '1 Dose (400 g) Tomaten']); assert.equal(r.steps[0], 'Form (9 x 5 Zoll, etwa 23 x 13 cm) fetten.');
    await page.evaluate(() => { location.hash = '#/'; }); await page.locator('a.cattile', { hasText: 'Ohne Kategorie' }).click(); await page.getByRole('heading', { name: 'Ohne Kategorie' }).waitFor(); await page.getByText('Eintopf').first().click(); await page.locator('.rtitle').waitFor(); assert.equal(r.times.garen, 50); assert.ok(!r.times.gesamt && !r.times.orig?.gesamt); await ruhig(x);
  },
  async 'Ab 1.000 ml steht überall L, gespeichert bleibt der Wortlaut'() {
    const x = await app(); const { page, d } = x;
    const a = await page.evaluate(() => [['1 l Brühe'], ['999 ml Milch'], ['1000 ml Milch'], ['1.25 l Wasser'], ['900–1100 ml Brühe'], ['500 ml Milch'], ['½ l Milch', 3], ['1 l Milch', .5], ['900 ml Milch', 1.5]].map(([t, k]) => ingParts(t, k || 1).qty));
    assert.deepEqual(a, ['1 L', '1 L', '1 L', '1,25 L', '0,9–1,1 L', '500 ml', '1,5 L', '500 ml', '1,35 L']);
    assert.equal(await page.evaluate(() => inLiter('Mit 1.000 ml Brühe, 4 Liter Wasser, 1.250 ml und 500 ml, ½ l, https://x.de/?m=1000ml')), 'Mit 1 L Brühe, 4 L Wasser, 1,25 L und 500 ml, ½ l, https://x.de/?m=1000ml');
    await page.evaluate(() => { commit({ t: 'setRecipe', id: 'alt', patch: { ingredients: ['1000 ml Brühe'], steps: ['1.000 ml Brühe aufkochen.'] } }, true); location.hash = '#/rezept/alt'; }); await page.locator('.steptext').getByText('1 L Brühe aufkochen.').waitFor(); await gespeichert(page);
    assert.deepEqual([doc(d).recipes.alt.ingredients, doc(d).recipes.alt.steps], [['1000 ml Brühe'], ['1.000 ml Brühe aufkochen.']]); await page.evaluate(() => { location.hash = '#/rezept/alt/kochen'; }); await page.locator('.zqty').getByText('1 L', { exact: true }).waitFor(); await page.getByRole('button', { name: 'Zubereitung', exact: true }).click(); await page.locator('.ktext').getByText('1 L Brühe').waitFor(); await ruhig(x);
  },
  async 'PDF-Funktion lädt nicht: eigene Meldung, kein KI-Aufruf'() {
    const x = await app(); const { page, d } = x; await page.route('**/lib/pdf.min.mjs', r => r.fulfill({ status: 404, body: '' }));
    await pdfRein(page, pdf(['Brot'])); await page.getByText('PDF-Funktion konnte nicht geladen werden').waitFor(); await los(page); assert.deepEqual(d.ki, []);
  },
  async 'PDF: lange Datei mit Seitenwahl, kaputte Datei, gescannt ohne Text, verwerfen'() {
    const x = await app(); const { page, d } = x; await pdfRein(page, Buffer.from('kein pdf')); await page.getByText('kann die App nicht lesen').waitFor(); await los(page); assert.deepEqual(d.ki, []);
    await pdfRein(page, pdf(Array.from({ length: 15 }, (_, i) => 'Nr ' + (i + 1)))); await page.getByText('höchstens 12 auf einmal').waitFor(); await bild(page, '34-pdf-seiten'); const s = page.locator('[data-kis]'); await s.nth(0).fill('2'); await s.nth(1).fill('15'); await los(page); await page.getByText('Bitte höchstens 12 Seiten').waitFor(); assert.deepEqual(d.ki, []);
    await s.nth(0).fill('14'); await los(page); await pruef(page); assert.equal(d.ki[0].bilder.length, 2); assert.match(d.ki[0].text, /Seite 1:\nNr 14/); await page.getByRole('button', { name: 'Verwerfen' }).click(); await page.getByText('Das Ergebnis wird gelöscht').waitFor(); await page.getByRole('button', { name: 'Verwerfen' }).click(); await page.waitForFunction(() => !KI.entwurf()); assert.equal(Object.keys(doc(d).recipes).length, 1); assert.ok(!d.schreib.some(y => /\.pdf$/.test(y[1])));
    await page.evaluate(() => { location.hash = '#/neu'; }); await pdfRein(page, pdf([null])); await page.locator('#ki-pdf').getByText('1 Seite').waitFor(); await los(page); await pruef(page); assert.ok(!('text' in d.ki[1])); assert.equal(d.ki[1].bilder.length, 1); await ruhig(x);
  },
  async 'Fehlermeldungen: Kostengrenze, beide Sperren, falscher Code, Abriss'() {
    for (const [antwort, titel, dazu] of [[[200, [{ phase: 'bereit' }, { fehler: 'kostengrenze' }]], 'Kostengrenze erreicht', /nichts an die KI gesendet/], [[200, [{ fehler: 'sicherheitssperre' }]], 'Sicherheitssperre aktiv', /endet nicht von selbst/], [[429, [{ fehler: 'zu_viele_versuche' }]], '15 Minuten Pause', /endet von selbst/], [[401, [{ fehler: 'zugangscode' }]], 'Zugangscode stimmt nicht', /nichts berechnet/], ['weg', 'Verbindung unterbrochen', /kann trotzdem etwas gekostet/], [[200, [{ ergebnis: { rezept: { zutaten: [], schritte: [] } } }]], 'Kein Rezept erkannt', /kann trotzdem etwas gekostet/]]) {
      const x = await app({ antwort }); await fotos(x.page); await los(x.page); await x.page.getByRole('heading', { name: titel }).waitFor(); assert.match(await x.page.innerText('.content'), dazu); assert.doesNotMatch(await x.page.innerText('body'), /\$/); if (titel[0] === 'K' && /grenze/.test(titel)) await bild(x.page, '10-kostengrenze'); assert.equal(await x.page.evaluate(() => KI.entwurf()), false); await ruhig(x);
    }
  },
  async 'Einstellungen: Schalter, Code erzeugen, Verbrauch, Sperren, nichts im Export'() {
    const x = await app({ ki: false }); const { page, d } = x; await page.evaluate(() => { location.hash = '#/einstellungen'; });
    await page.getByRole('switch').click(); await page.getByRole('button', { name: 'Neuen Code erzeugen' }).click(); const c = await page.inputValue('#ki-code'); assert.match(c, /^[a-z2-9]{7}(-[a-z2-9]{7}){3}$/); await bild(page, '11-code'); assert.deepEqual(d.ki, []);
    await page.getByRole('button', { name: 'Speichern', exact: true }).click(); await page.getByText('1,08 $ von 15,00 $').waitFor(); assert.ok(!(await page.innerText('body')).includes(c)); await bild(page, '12-einstellungen');
    assert.ok(!(await page.evaluate(() => JSON.stringify(computeView()))).includes(c)); await page.getByRole('button', { name: 'Abmelden' }).click(); await page.getByRole('button', { name: 'Wirklich abmelden?' }).click(); await page.waitForFunction(() => !localStorage['rezepte.kiCode']); await ruhig(x);
    for (const [stand, t] of [[[200, { kiAktiv: true, gesamtUsd: 2, gesamtlimitUsd: 15, letzterUsd: .5, sperre: { grund: 'kosten_ueber_reservierung', nummer: 2 } }], /Sicherheitssperre aktiv[\s\S]*SPERRE_FREIGABE auf 2/], [[429, { fehler: 'zu_viele_versuche' }], /15 Minuten Pause/], [[200, { kiAktiv: false, gesamtUsd: 1, gesamtlimitUsd: 15, letzterUsd: null, sperre: null }], /ausgeschaltet/]]) {
      const y = await app({ stand }); await y.page.evaluate(() => { location.hash = '#/einstellungen'; }); await y.page.locator('.kiwarn').waitFor(); assert.match(await y.page.innerText('.content'), t); if (stand[1].sperre) { await y.page.locator('.kiwarn').scrollIntoViewIfNeeded(); await bild(y.page, '13-sperre'); } await ruhig(y);
    }
  }
};
(async () => {
  browser = await chromium.launch(); let schlecht = 0;
  await Promise.all(Object.entries(T).filter(([n]) => !NUR || n.includes(NUR)).map(async ([n, f]) => { try { await f(); console.log('ok     ' + n); } catch (e) { schlecht++; console.log('FEHLER ' + n + '\n' + String(e.stack).slice(0, 1100)); } }));
  await browser.close(); console.log(schlecht ? schlecht + ' fehlgeschlagen' : 'Alle Prüfungen OK'); process.exit(schlecht ? 1 : 0);
})();
