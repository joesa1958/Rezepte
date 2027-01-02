// Rezeptvarianten im Browser prüfen: node tests/varianten.cjs [Ordner für Bildschirmfotos|-] [nur Tests mit diesem Text]
// Dropbox ist nachgestellt und für alle Geräte dieselbe. Mit echtem Code der anderen Apps (nur gelesen), wenn die Ordner da sind:
//   GUTESSEN=…/naehrwerte  GUTEINKAUFEN=…/einkaufsliste  ALTE_APP=…(GutKochen V79)  BESTAND=…/rezepte.json (echte Daten nie ins Repo)
const { chromium, devices } = require('playwright'), fs = require('fs'), path = require('path'), assert = require('assert/strict');
const ROOT = path.join(__dirname, '..'), BILDER = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', NUR = process.argv[3], E = process.env;
const PROD = 'https://joesa1958.github.io/', DIENST = 'https://rezepte-ki.blue-poetry-1592.workers.dev', TYP = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-expose-headers': '*' }, clon = o => JSON.parse(JSON.stringify(o));
const K = ['kcal', 'e', 'f', 'kh', 'z', 'b', 's', 'w'];
// Werte je 100 g. Die Sollwerte rechnet der Test selbst aus, unabhängig von der App.
const W = { '400 g gelbe Paprika': [400, [30, 1, .3, 6, 5, 2, .01, 91]], '20 g Olivenöl': [20, [884, 0, 100, 0, 0, 0, 0, 0]], '200 g laktosefreier Feta': [200, [270, 16, 22, 1, 1, 0, 2.5, 56]], '150 g Thunfisch': [150, [116, 26, 1, 0, 0, 0, 1, 72]], '100 g Thunfisch': [100, [116, 26, 1, 0, 0, 0, 1, 72]] };
const soll = (l, n) => K.map((_, i) => l.reduce((s, t) => s + W[t][0] * W[t][1][i] / 100, 0) / n);
const zeilen = l => l.map(t => ({ t, g: W[t][0], a: 'angabe', w: W[t][1] })), GEM = ['400 g gelbe Paprika', '20 g Olivenöl'], FETA = '200 g laktosefreier Feta', THUN = '150 g Thunfisch';
const nahe = (ist, sollw, wo) => K.forEach((k, i) => { const a = Array.isArray(ist) ? ist[i] : ist[k], s = sollw[i]; assert.ok(Number.isFinite(a) && Math.abs(a - s) <= Math.max(.6, s * .03) && (k !== 's' || Math.abs(a - s) < .03), `${wo} ${k}: ${a} statt ${s}`); });
const SALAT = { id: 'salat', name: 'Mediterraner Paprikasalat', cat: 'k', serves: 2, yieldUnit: 'Personen', ingredients: GEM, steps: ['Paprika schneiden.', 'Mit Öl mischen.'], notes: 'Bleibt genau so.', times: { arbeit: 15 }, created: '2026-12-01T10:00:00.000Z', nutritionBasis: { ingredients: GEM, serves: 2 }, nwBasis: { zeilen: zeilen(GEM), verlust: 0, ohne: [] },
  nutrition: { g100: { kcal: 71 }, port: Object.fromEntries(K.map((k, i) => [k, Math.round(soll(GEM, 2)[i] * 100) / 100])), src: { g100: {}, port: Object.fromEntries(K.map(k => [k, 'b'])) } } };
const SUPPE = { id: 'suppe', name: 'Suppe', cat: 'k', serves: 4, yieldUnit: 'Personen', ingredients: ['1 l Brühe', '2 Karotten'], steps: ['Kochen.'], notes: 'eigene Notiz', times: { garen: 20 }, nutrition: { port: { kcal: 50, e: 1, f: 2, kh: 6, z: 3, b: 1, s: 1.5, w: 240 } }, nutritionBasis: { ingredients: ['1 l Brühe', '2 Karotten'], serves: 4 }, photo: '/rezepte/suppe/foto.jpg' };
const STAND = { v: 1, cats: [{ id: 'k', name: 'Salate', color: 'gruen' }], recipes: { salat: SALAT, suppe: SUPPE } };
/** Fertiges Rezept mit zwei Varianten, ohne den Weg über die Oberfläche */
const MITVAR = () => { const d = clon(STAND), r = d.recipes.salat, v = (id, name, t) => { const l = [...GEM, `Zutaten Var. ${id.toUpperCase()}:`, t], p = soll([...GEM, t], 2); return { id, name, ingredients: [t], nutrition: { g100: { kcal: 100 }, port: Object.fromEntries(K.map((k, i) => [k, Math.round(p[i] * 100) / 100])), src: { g100: {}, port: Object.fromEntries(K.map(k => [k, 'b'])) } }, nutritionBasis: { ingredients: l, serves: 2 }, nwBasis: { zeilen: zeilen([...GEM, t]), verlust: 0, ohne: [] } }; };
  r.varianten = [v('a', 'Laktosefreier Feta', FETA), v('b', 'Thunfisch', THUN)]; r.nutrition = r.nutritionBasis = r.nwBasis = null; return d; };
let browser;
const welt = (stand = STAND, mehr = {}) => ({ box: new Map(Object.entries({ '/rezepte.json': JSON.stringify(stand), ...mehr })), rev: new Map(), n: 1, schreib: [], fehler: [], ki: [], antwort: null });
async function geraet(w, { wurzel = ROOT, ort = 'Rezepte/', ls = 'rezepte.', merk = {} } = {}) {
  const ctx = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block', deviceScaleFactor: BILDER ? 2 : 1 }), page = await ctx.newPage(), adr = PROD + ort; page.setDefaultTimeout(8000);
  page.on('pageerror', e => w.fehler.push(ort + ' Seite: ' + e.message));
  await ctx.route('**/*', async r => {
    const q = r.request(), u = new URL(q.url()), json = (o, status = 200, h = {}) => r.fulfill({ status, headers: { ...cors, ...h }, contentType: 'application/json', body: typeof o === 'string' ? o : JSON.stringify(o) }).catch(() => {});
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-methods': '*', 'access-control-allow-headers': 'authorization,content-type,dropbox-api-arg' } });
    if (q.url().startsWith(adr)) { const f = path.join(wurzel, decodeURIComponent(u.pathname).slice(new URL(adr).pathname.length) || 'index.html'); return fs.existsSync(f) ? r.fulfill({ body: fs.readFileSync(f), contentType: TYP[path.extname(f)] || 'application/octet-stream' }) : r.fulfill({ status: 404 }); }
    if (u.pathname === '/oauth2/token') return json({ access_token: 't', expires_in: 14400 });
    const kopf = q.headers()['dropbox-api-arg'], arg = kopf ? JSON.parse(kopf) : null, p = arg?.path?.toLowerCase(), rv = x => w.rev.get(x) || '0a1', api = u.pathname.replace('/2/files/', '');
    if (api === 'download') return w.box.has(p) ? json(w.box.get(p), 200, { 'Dropbox-API-Result': JSON.stringify({ rev: rv(p) }) }) : json({ error_summary: 'path/not_found/', error: { '.tag': 'path', path: { '.tag': 'not_found' } } }, 409);
    if (api === 'upload') { const m = arg.mode; if (m?.['.tag'] === 'update' && m.update !== rv(p) || m?.['.tag'] === 'add' && w.box.has(p)) return json({ error_summary: 'path/conflict/file/', error: { '.tag': 'path', reason: { '.tag': 'conflict' } } }, 409);
      w.box.set(p, q.postDataBuffer()?.toString('utf8') ?? ''); w.rev.set(p, '0b' + ++w.n); w.schreib.push(p); return json({ rev: rv(p), path_display: arg.path }); }
    if (api === 'list_folder/longpoll') { await new Promise(s => setTimeout(s, 3000)); return json({ changes: false }); }
    if (api === 'list_folder/get_latest_cursor') return json({ cursor: 'c' });
    if (api === 'list_folder/continue') return json({ entries: [], cursor: 'c', has_more: false });
    if (u.pathname.startsWith('/2/files/')) { const b = q.postDataJSON();
      if (api === 'list_folder') { const o = b.path.toLowerCase() + '/'; return json({ entries: [...w.box.keys()].filter(x => x.startsWith(o) && !x.slice(o.length).includes('/')).map(x => ({ '.tag': 'file', name: x.slice(o.length), path_lower: x, path_display: x })), cursor: 'c', has_more: false }); }
      if (api === 'move_v2') { const t = b.to_path.toLowerCase(); w.box.set(t, w.box.get(b.from_path)); w.box.delete(b.from_path); return json({ metadata: { path_lower: t, path_display: t } }); }
      if (api === 'delete_v2') { w.box.delete(b.path); return json({ metadata: {} }); }
      if (api === 'get_temporary_link') return json({ link: 'https://x.dl.dropboxusercontent.com/b.png' }); return json({ metadata: { path_display: b.path } }); }
    if (u.hostname.endsWith('dropboxusercontent.com')) return r.fulfill({ body: fs.readFileSync(path.join(ROOT, 'icon-192.png')), contentType: 'image/png', headers: cors });
    if (q.url() === DIENST + '/v1/stand') return json({ kiAktiv: true, gesamtUsd: 1, gesamtlimitUsd: 15, letzterUsd: .03, sperre: null });
    if (q.url() === DIENST + '/v1/auslesen') { w.ki.push(q.postDataJSON()); return json([{ phase: 'bereit' }, { phase: 'ki' }, { ergebnis: { ki: true, ...w.antwort } }].map(x => JSON.stringify(x)).join('\n') + '\n'); }
    if (u.pathname === '/2/users/get_current_account') return json({ account_id: 'dbid:test', name: { display_name: 'Test' }, email: 'test@example.org' });
    if (/^\/v1\//.test(u.pathname) || /openfoodfacts/.test(u.hostname)) return json({}, 503);
    w.fehler.push('Unerwartet: ' + q.url()); return r.abort();
  });
  await page.addInitScript(([ls, merk]) => { if (sessionStorage.da) return; sessionStorage.da = 1; localStorage[ls + 'refresh'] = '"r"'; for (const k in merk) localStorage[ls + k] = JSON.stringify(merk[k]); }, [ls, merk]);
  await page.goto(adr, { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => store.status === 'ok').catch(async e => { throw Error(ort + ' startet nicht: ' + await page.evaluate(() => [store.status, store.error, document.body.innerText.slice(0, 300)].join(' | ')) + w.fehler); });
  return { page, ctx, w, neu: async () => { for (let i = 0; i < 12; i++) { await page.evaluate(() => sync()); if (await page.evaluate(() => store.status === 'ok' && !store.pending.length)) break; await page.waitForTimeout(250); } await ruhe(page); } };
}
const ruhe = page => page.waitForFunction(() => !store.pending.length && store.status === 'ok');
const doc = w => JSON.parse(w.box.get('/rezepte.json')), nur = d => ({ ...d, recipes: Object.fromEntries(Object.entries(d.recipes).filter(([, r]) => !r.varVon)) });
const geh = (page, h) => page.evaluate(h => { location.hash = h; }, h), bild = async (page, n, voll) => BILDER && page.screenshot({ path: path.join(BILDER, n + '.png'), fullPage: !!voll });
const taste = (page, name, genau) => page.getByRole('button', { name, exact: genau !== false }).first().click();
const ende = async (w, ...g) => { assert.deepEqual(w.fehler, []); for (const x of g) await x.ctx.close(); };
const essen = w => geraet(w, { wurzel: E.GUTESSEN, ort: 'Naehrwerte/', ls: 'naehrwerte.', merk: { who: 'profil-a' } });
const feld = async (page, sel, t) => { await page.fill(sel, t); await page.locator(sel).blur(); };
const text = page => page.evaluate(() => { ingMode = 'text'; render(); });

const T = {
  async 'Anlegen, füllen, ansehen, später ändern und löschen; Rezept ohne Varianten bleibt gleich'() {
    const w = welt(), g = await geraet(w), { page } = g;
    await geh(page, '#/rezept/salat'); await page.locator('.rtitle').waitFor(); assert.equal(await page.locator('.varwahl').count(), 0); assert.equal(await page.getByText('Auf die Einkaufsliste').count(), 0);
    await geh(page, '#/rezept/salat/bearbeiten'); await page.getByText('Varianten (optional)').scrollIntoViewIfNeeded(); await bild(page, 'v1-anlegen'); await taste(page, /Varianten anlegen/); await text(page);
    await feld(page, '#v-name', 'Laktosefreier Feta'); await feld(page, '[data-varf="ingredients"]', FETA); await page.locator('.varedit [data-v="b"]').first().click(); await feld(page, '#v-name', 'Thunfisch'); await feld(page, '[data-varf="ingredients"]', THUN); await ruhe(page);
    let r = doc(w).recipes.salat; assert.deepEqual(r.ingredients, GEM); assert.deepEqual(r.varianten.map(v => [v.id, v.name, v.ingredients]), [['a', 'Laktosefreier Feta', [FETA]], ['b', 'Thunfisch', [THUN]]]); assert.equal(r.notes, SALAT.notes); assert.deepEqual(doc(w).recipes.suppe, SUPPE);
    // Die KI kennt Feta und Thunfisch noch nicht: Werte gelten nicht mehr und werden nicht übergeben
    assert.equal(doc(w).recipes['salat~a'].nutrition, undefined); await geh(page, '#/rezept/salat'); await page.getByText('passen nicht mehr zu den Zutaten').waitFor(); assert.equal(await page.getByText('Werte stimmen so').count(), 0, 'unvollständige Werte kann man nicht einfach bestätigen');
    // Eigene Schritte und Zeiten nur für Var. B
    await geh(page, '#/rezept/salat/bearbeiten'); await page.locator('.varedit [data-v="b"]').first().click(); await taste(page, 'Eigene Zubereitung'); await feld(page, '[data-varf="steps"]', 'Alles mischen.\n\nThunfisch bei 180 °C 10 Minuten garen.'); await taste(page, 'Eigene Zeiten'); await feld(page, '[data-zeit="garen"][data-v="b"]', '10'); await ruhe(page); await bild(page, 'v2-bearbeiten', true);
    r = doc(w).recipes.salat; assert.deepEqual(r.steps, SALAT.steps); assert.deepEqual(r.times, SALAT.times); assert.equal(r.varianten[1].steps.length, 2); assert.deepEqual(r.varianten[1].times, { arbeit: 15, garen: 10 }); assert.equal(r.varianten[0].steps, undefined);
    await geh(page, '#/rezept/salat'); await page.locator('.varwahl').waitFor(); assert.match(await page.innerText('main'), /180/); await page.locator('.varwahl [data-v="a"]').click(); assert.doesNotMatch(await page.innerText('main'), /180|150 g\s*Thunfisch/); await bild(page, 'v3-rezept', true);
    // Zutat verschieben: nur in eine Variante, in alle, zurück
    await geh(page, '#/rezept/salat/bearbeiten'); await page.locator('[data-varholen]').selectOption('a1'); await ruhe(page); r = doc(w).recipes.salat; assert.deepEqual(r.ingredients, [GEM[0]]); assert.deepEqual(r.varianten.map(v => v.ingredients), [[FETA, GEM[1]], [THUN, GEM[1]]]);
    await page.locator('[data-varholen]').selectOption('g1'); await ruhe(page); r = doc(w).recipes.salat; assert.deepEqual(r.ingredients, GEM); assert.deepEqual(r.varianten.map(v => v.ingredients), [[FETA], [THUN]]);
    // Dritte Variante dazu, mittlere löschen: Buchstaben bleiben fest
    await taste(page, /Weitere Variante/); await feld(page, '#v-name', 'Oliven'); await page.locator('.varedit [data-v="b"]').first().click(); await taste(page, 'Var. B löschen'); await taste(page, /wirklich löschen/, false); await ruhe(page); assert.deepEqual(doc(w).recipes.salat.varianten.map(v => v.id), ['a', 'c']); assert.equal(doc(w).recipes['salat~b'], undefined);
    for (const v of ['a', 'c']) { await page.locator(`.varedit [data-v="${v}"]`).first().click().catch(() => {}); await taste(page, `Var. ${v.toUpperCase()} löschen`); await taste(page, /wirklich löschen/, false); } await ruhe(page);
    r = doc(w).recipes.salat; for (const f of ['ingredients', 'steps', 'notes', 'times', 'serves', 'nutrition', 'nutritionBasis', 'nwBasis', 'created']) assert.deepEqual(r[f], SALAT[f], f); assert.ok(!r.varianten); assert.deepEqual(Object.keys(doc(w).recipes), ['salat', 'suppe']); await ende(w, g);
  },
  async 'Alle acht Nährwerte je Variante, Menge und Portionen ändern, nichts doppelt'() {
    const w = welt(MITVAR()), g = await geraet(w), { page } = g, port = v => doc(w).recipes.salat.varianten.find(x => x.id === v).nutrition.port;
    await geh(page, '#/rezept/salat'); await page.locator('.naehr').waitFor(); assert.equal(await page.locator('.naehr tbody tr').count(), 8); await geh(page, '#/rezept/salat/bearbeiten'); await page.locator('.varedit').waitFor(); await text(page);
    await page.locator('.varedit [data-v="b"]').first().click(); await feld(page, '[data-varf="ingredients"]', '100 g Thunfisch'); await ruhe(page); nahe(port('a'), soll([...GEM, FETA], 2), 'A unverändert'); nahe(port('b'), soll([...GEM, '100 g Thunfisch'], 2), 'B weniger Thunfisch');
    await feld(page, '#f-serves', '4'); await ruhe(page); nahe(port('a'), soll([...GEM, FETA], 4), 'A für 4'); nahe(port('b'), soll([...GEM, '100 g Thunfisch'], 4), 'B für 4'); assert.equal(doc(w).recipes.salat.nutrition, null);
    await feld(page, '[data-f="ingredients"]', GEM[0]); await ruhe(page); nahe(port('a'), soll([GEM[0], FETA], 4), 'A ohne Öl'); nahe(port('b'), soll([GEM[0], '100 g Thunfisch'], 4), 'B ohne Öl');
    for (const v of 'ab') { const x = doc(w).recipes['salat~' + v]; assert.deepEqual(x.nutritionBasis, { ingredients: x.ingredients, serves: 4 }); assert.deepEqual(x.nutrition.port, port(v)); }
    await ende(w, g);
  },
  async 'Kochen, Suche, PDF und Kopie mit Variante'() {
    const s = MITVAR(); s.recipes.salat.varianten[1].steps = ['Nur Thunfischschritt.']; const w = welt(s), g = await geraet(w), { page } = g;
    await geh(page, '#/rezept/salat'); await page.locator('.varwahl [data-v="b"]').click(); const pdf = await page.evaluate(async () => { const f = await recipePdf('salat'); return [f.name, (await readPdf(f)).text]; }); assert.match(pdf[0], /Var\. B/); assert.match(pdf[1], /Thunfischschritt/); assert.doesNotMatch(pdf[1], /Feta/);
    await page.getByText('Jetzt kochen').first().click(); await page.locator('.cooktitle').waitFor(); assert.match(await page.innerText('.cooktitle'), /Var\. B/); assert.match(await page.innerText('.run'), /Thunfisch/); assert.doesNotMatch(await page.innerText('.run'), /Feta/); await page.locator('[data-act="cookToggle"]').first().click(); await bild(page, 'v4-kochen');
    await geh(page, '#/'); await page.getByText(/Var\. B: Mediterraner/).waitFor(); assert.equal(await page.locator('.rcard').count(), 1); await bild(page, 'v5-start');
    assert.equal(await page.evaluate(() => { VAR.waehle('salat', 'a'); return !!runs[VAR.lauf('salat')]; }), false); await ende(w, g);
  },
  async 'Zwei Geräte gleichzeitig, Gerät ohne Netz, alte App V79 dazwischen: nichts geht verloren'() {
    const w = welt(MITVAR()), a = await geraet(w), b = await geraet(w); await a.neu(); await b.neu();
    const namen = async g => g.page.evaluate(() => Object.keys(view.recipes).sort()); assert.deepEqual(await namen(a), ['salat', 'suppe']);
    await a.page.evaluate(() => VAR.setze('salat', 'a', { name: 'Neuer Name' })); await ruhe(a.page); await b.page.evaluate(() => commit({ t: 'setRecipe', id: 'suppe', patch: { notes: 'von B' } })); await ruhe(b.page); await a.neu(); await b.neu();
    for (const g of [a, b]) assert.deepEqual(await g.page.evaluate(() => [view.recipes.salat.varianten[0].name, view.recipes.suppe.notes]), ['Neuer Name', 'von B']);
    // beide am selben Rezept, verschiedene Varianten
    await a.ctx.setOffline(true); await a.page.evaluate(() => VAR.setze('salat', 'a', { name: 'A offline' })); await b.page.evaluate(() => VAR.setze('salat', 'b', { name: 'B online' })); await ruhe(b.page); await a.ctx.setOffline(false); await a.neu(); await b.neu();
    assert.deepEqual(doc(w).recipes.salat.varianten.map(v => v.name), ['A offline', 'B online'], 'Änderungen an verschiedenen Varianten bleiben beide erhalten');
    if (E.ALTE_APP) {
      const alt = await geraet(w, { wurzel: E.ALTE_APP }); const vorher = nur(doc(w)); await alt.page.evaluate(() => commit({ t: 'setRecipe', id: 'suppe', patch: { notes: 'aus V79' } })); await ruhe(alt.page);
      const s = nur(doc(w)); assert.deepEqual(s.recipes.salat, vorher.recipes.salat, 'V79 lässt Varianten stehen'); assert.equal(s.recipes.suppe.notes, 'aus V79');
      await alt.page.evaluate(() => commit({ t: 'setRecipe', id: 'salat', patch: { ingredients: ['400 g gelbe Paprika'] } })); await ruhe(alt.page); await a.neu(); await a.page.waitForTimeout(300); await ruhe(a.page);
      const d = doc(w).recipes; assert.deepEqual(d.salat.ingredients, [GEM[0]]); assert.equal(d.salat.varianten.length, 2); assert.deepEqual(d['salat~a'].ingredients, [GEM[0], 'Zutaten Var. A:', FETA]); nahe(d['salat~a'].nutrition.port, soll([GEM[0], FETA], 2), 'nach V79 neu gerechnet');
      await alt.neu(); await alt.page.evaluate(() => commit({ t: 'setRecipe', id: 'salat~b', patch: { notes: 'in V79 an der Fassung geändert' } })); await ruhe(alt.page); await a.neu(); await a.page.waitForTimeout(300); await ruhe(a.page);
      const l = Object.values(doc(w).recipes).filter(r => !r.varVon); assert.equal(l.length, 3); assert.equal(l.find(r => /geändert\)$/.test(r.name)).notes, 'in V79 an der Fassung geändert'); await alt.ctx.close();
    } else console.log('   (ohne V79)');
    await ende(w, a, b);
  },
  async 'Einkaufsliste: Portionen je Variante, gemeinsame Zutaten nur einmal, echter Code von GutEinkaufen'() {
    const s = MITVAR(); s.recipes.salat.ingredients = [...GEM, '1/2 TL Salz', 'Pfeffer und Salz', '2 EL Essig']; const w = welt(s, { '/einkauf.json': JSON.stringify({ v: 1, lists: [{ id: 'einkauf', name: 'Einkauf', color: 'blau', main: true }], items: { alt: { id: 'alt', list: 'einkauf', name: 'Olivenöl', qty: '1 Flasche', area: 'sonst', added: '2027-01-01' } } }) }), g = await geraet(w), { page } = g;
    await geh(page, '#/rezept/salat'); await taste(page, 'Auf die Einkaufsliste'); await bild(page, 'v6-einkauf'); const liste = () => page.locator('.eklist .zrow').allInnerTexts().then(l => l.map(x => x.replace(/\s+/g, ' ').trim()));
    assert.deepEqual(await liste(), ['400 g gelbe Paprika', '20 g Olivenöl', '½ TL Salz', 'Pfeffer und Salz', '2 EL Essig', '100 g laktosefreier Feta', '75 g Thunfisch'].map(x => x.replace('½', '0,5')));
    await page.getByRole('button', { name: 'Mehr Var. B' }).click(); assert.deepEqual((await liste()).filter(x => /Paprika|Feta|Thun/.test(x)), ['600 g gelbe Paprika', '100 g laktosefreier Feta', '150 g Thunfisch']);
    await page.getByRole('button', { name: 'Weniger Var. B' }).click(); await page.locator('.ekblatt .primary').click(); await page.getByText('Zutaten übertragen. Sie stehen').waitFor(); assert.equal(w.schreib.filter(p => p.startsWith('/einkauf')).length, 1);
    if (E.GUTEINKAUFEN) { const k = await geraet(w, { wurzel: E.GUTEINKAUFEN, ort: 'Einkaufsliste/', ls: 'einkauf.', merk: { who: 'Jörg' } }); await k.page.waitForFunction(() => Object.keys(view.items).length >= 7); await ruhe(k.page); const l = await k.page.evaluate(() => Object.values(view.items).map(i => [i.name, i.qty])); console.log('   ', JSON.stringify(l));
      const m = new Map(l); assert.equal(m.get('Gelbe Paprika'), '400 g'); assert.equal(m.get('Laktosefreier Feta'), '100 g'); assert.equal(m.get('Thunfisch'), '75 g'); assert.equal(m.get('Olivenöl'), '1 Flasche', 'vorhandener Eintrag bleibt'); assert.ok(l.some(([n]) => /Olivenöl \(20 g\)/.test(n))); assert.equal(l.length, 8); await bild(k.page, 'v7-guteinkaufen'); await k.ctx.close(); } else console.log('   (ohne GutEinkaufen)');
    await ende(w, g);
  },
  async 'GutEssen: beide Varianten, mehrere Portionsgrößen, acht Werte, Tagesbilanz, alte Einträge unverändert'() {
    if (!E.GUTESSEN) return console.log('   (ohne GutEssen)');
    const w = welt(MITVAR(), { '/naehrwerte.json': JSON.stringify({ v: 2, people: [{ id: 'profil-a', name: 'Profil A', profile: { sex: 'm', born: 1965, cm: 178, kg: 80, pal: 1.4, deficit: 15, targetKg: 0 }, custom: {} }], log: { 'profil-a': {} }, foods: {}, pause: {} }) }), g = await geraet(w); await g.page.evaluate(() => VAR.setze('salat', 'a', { name: 'x' })); await g.page.evaluate(() => VAR.setze('salat', 'a', { name: 'Laktosefreier Feta' })); await ruhe(g.page);
    const e = await essen(w), { page } = e; const wer = await page.evaluate(() => who() || view.people[0].id); await page.evaluate(p => { if (!who()) chooseProfile(p); render(); }, wer);
    const heute = await page.evaluate(() => route().d || new Date().toLocaleDateString('sv-SE')), ALT = { id: 'alt1', meal: 'abend', g: null, food: null, est: true, name: 'Früher gegessen', n: [500, 20, 10, 60, 5, 6, 1, 200] };
    await page.evaluate(([p, d, ALT]) => commit({ t: 'add', p, day: d, e: ALT }), [wer, heute, ALT]); await ruhe(page); const log = () => JSON.parse(w.box.get('/naehrwerte.json')).log[wer][heute], alt0 = JSON.stringify(log()[0]); assert.equal(log().length, 1);
    const rein = async (v, name, n, menge) => { await geh(page, `#/rezepte/${heute}/abend`); await feld(page, '#rq', 'Paprikasalat'); await page.locator('.row.food', { hasText: 'Var. ' + v }).click(); await page.locator('#rzPortions').fill(menge); await page.locator('#rzPortions').dispatchEvent('input'); if (menge === '1') await bild(page, 'v8-gutessen-' + v); await taste(page, 'Übernehmen'); await ruhe(page); const x = log().at(-1); assert.equal(x.name, `Mediterraner Paprikasalat – Var. ${v} – ${name} · ${menge} Port.`); assert.equal(x.est, false);
      const q = doc(w).recipes['salat~' + v.toLowerCase()].nutrition.port; K.forEach((k, i) => assert.equal(x.n[i], q[k] * n, v + menge + k)); nahe(x.n, soll([...GEM, v === 'A' ? FETA : THUN], 2).map(y => y * n), v + menge); return x; };
    const alle = [await rein('A', 'Laktosefreier Feta', 1, '1'), await rein('B', 'Thunfisch', 1, '1'), await rein('A', 'Laktosefreier Feta', 1.5, '1,5'), await rein('B', 'Thunfisch', .5, '0,5')]; assert.equal(JSON.stringify(log()[0]), alt0);
    const summe = K.map((_, i) => ALT.n[i] + alle.reduce((s, x) => s + x.n[i], 0)), app = await page.evaluate(([, d]) => dayVals(d), [wer, heute]); K.forEach((k, i) => assert.ok(Math.abs(app[['kcal', 'p', 'f', 'c', 'sugar', 'fiber', 'salt', 'foodWater'][i]] - summe[i]) < 1e-6, 'Tagesbilanz ' + K[i] + ' ' + JSON.stringify(app) + ' ' + summe[i]));
    await geh(page, '#/'); await page.waitForTimeout(200); await bild(page, 'v9-gutessen-tag', true); assert.match((await page.innerText('body')).replace(/\./g, ''), new RegExp(String(Math.round(summe[0]))));
    // Rezept in GutKochen nachträglich ändern: eingetragene Mahlzeiten bleiben; Rezept ohne Varianten wie bisher
    const vor = JSON.stringify(log()); await g.neu(); await g.page.evaluate(() => VAR.setze('salat', 'a', { ingredients: [] })); await ruhe(g.page); await e.neu(); assert.equal(JSON.stringify(log()), vor);
    await geh(page, `#/rezepte/${heute}/abend`); await feld(page, '#rq', 'Suppe'); await page.locator('.row.food', { hasText: 'Suppe' }).click(); await taste(page, 'Übernehmen'); await ruhe(page); assert.deepEqual(log().at(-1).n, K.map(k => SUPPE.nutrition.port[k])); assert.equal(w.ki.length, 0, 'keine KI bei der Übergabe'); await ende(w, g, e);
  },
  async 'KI-Import: Varianten werden vor dem Speichern gezeigt und richtig gespeichert'() {
    const z = (t, v) => ({ text: t, unsicher: false, grund: null, vorschlaege: [], ...(v ? { variante: v } : {}) }), rote = '400 g rote Paprika'; W[rote] = W[GEM[0]]; const l = [rote, GEM[1], FETA, THUN];
    const w = welt(), g = await geraet(w, { merk: { kiAn: true, kiCode: 'nur-ein-testcode-1234567890' } }), { page } = g;
    w.antwort = { rezept: { sprache: '', name: 'Paprikasalat neu', menge: '2', einheit: 'Personen', quelle: null, hinweise: [], entfallen: [], mengeVorher: '', zeiten: { arbeit: { minuten: 15, text: '15 Min.', unsicher: false, grund: null, auswahl: [] } }, zutaten: [z(rote), z(GEM[1]), z(FETA, 1), z(THUN, 2)], schritte: [z('Paprika mit Öl mischen.'), z('Thunfisch garen.', 2), z('Alles mischen.', 2)],
      varianten: ['Laktosefreier Feta', 'Thunfisch'], variantenZeiten: [null, { garen: { minuten: 10, text: '10 Min.', unsicher: false, grund: null, auswahl: [] } }], vorschlaege: [], wuensche: [{ wunsch: 'rote Paprika', status: 'umgesetzt', text: 'Ersetzt.' }, { wunsch: 'Varianten', status: 'umgesetzt', text: 'Zwei Varianten.' }],
      naehrwerte: { original: [], je: { g100: null, portion: null }, gramm: null, verlust: 0, offen: [], fehlt: [], salzOffen: false, salzGramm: 0, zeilen: l.map((t, i) => ({ zeile: i + 1, gramm: W[t][0], art: 'angabe', je100: Object.fromEntries(K.map((k, j) => [k, W[t][1][j]])) })) } } };
    await geh(page, '#/neu/k'); await page.getByRole('button', { name: 'Webseite', exact: true }).click(); await page.fill('#n-text', 'Paprikasalat\nZutaten\n400 g gelbe Paprika\nZubereitung\nMischen.'); await page.locator('#n-text').blur(); const wf = page.locator('textarea[placeholder*="z. B."], #n-wunsch').last(); await wf.fill('Rote statt gelber Paprika verwenden. Variante A mit laktosefreiem Feta, Variante B mit Thunfisch.'); await wf.blur();
    await page.getByRole('button', { name: /Mit KI/ }).first().click(); await page.getByRole('heading', { name: 'Bitte prüfen' }).waitFor(); assert.equal(w.ki[0].varianten, true); assert.match(w.ki[0].wuensche, /Variante B/); await bild(page, 'v10-pruefen', true);
    const t = await page.innerText('main'); assert.match(t, /Var\. A/); assert.match(t, /Var\. B/); assert.equal(Object.values(doc(w).recipes).length, 2, 'vor dem Übernehmen nichts gespeichert');
    await taste(page, 'Übernehmen', false); await page.locator('.rtitle').waitFor(); await ruhe(page); const r = Object.values(doc(w).recipes).find(x => x.name === 'Paprikasalat neu'); assert.deepEqual(r.ingredients, [rote, GEM[1]]); assert.deepEqual(r.steps, ['Paprika mit Öl mischen.']);
    assert.deepEqual(r.varianten.map(v => [v.name, v.ingredients, v.steps || null]), [['Laktosefreier Feta', [FETA], null], ['Thunfisch', [THUN], ['Thunfisch garen.', 'Alles mischen.']]]); assert.equal(r.varianten[1].times.garen, 10); nahe(r.varianten[0].nutrition.port, soll([rote, GEM[1], FETA], 2), 'KI A'); nahe(r.varianten[1].nutrition.port, soll([rote, GEM[1], THUN], 2), 'KI B'); assert.ok(!r.nutrition);
    for (const v of r.varianten) { const x = doc(w).recipes[r.id + '~' + v.id]; assert.deepEqual(x.nutrition.port, v.nutrition.port); assert.deepEqual(x.nutritionBasis.ingredients, x.ingredients); } await bild(page, 'v11-importiert', true); await ende(w, g);
  },
  async 'Nährwerte einer Variante mit KI berechnen: nur diese Variante wird geändert'() {
    const s = MITVAR(), v = s.recipes.salat.varianten[1]; delete v.nutrition; delete v.nutritionBasis; delete v.nwBasis; const w = welt(s), g = await geraet(w, { merk: { kiAn: true, kiCode: 'nur-ein-testcode-1234567890' } }), { page } = g, l = [...GEM, THUN];
    w.antwort = { pruefung: { vorschlaege: [], naehrwerte: { original: [], verlust: 0, offen: [], fehlt: [], salzOffen: false, zeilen: l.map((t, i) => ({ zeile: i < 2 ? i + 1 : 4, gramm: W[t][0], art: 'angabe', je100: Object.fromEntries(K.map((k, j) => [k, W[t][1][j]])) })) } } };
    await geh(page, '#/rezept/salat'); assert.equal(await page.getByRole('button', { name: 'Mit KI berechnen' }).count(), 0, 'Var. A ist vollständig'); await page.locator('.varwahl [data-v="b"]').click(); await page.getByText('noch keine Nährwerte').waitFor(); assert.equal(doc(w).recipes['salat~b']?.nutrition, undefined);
    await taste(page, 'Mit KI berechnen'); await page.getByRole('heading', { name: 'Nährwerte prüfen' }).waitFor(); assert.equal(w.ki.length, 1); w.zeilen = w.ki[0].rezept.zutaten; console.log('   ', JSON.stringify(w.zeilen)); await bild(page, 'v12-ki-naehrwerte', true);
    await page.locator('.ki .primary').last().click(); await page.locator('.rtitle').waitFor(); await ruhe(page); const r = doc(w).recipes.salat; nahe(r.varianten[1].nutrition.port, soll(l, 2), 'KI für B'); const { updated, ...rest } = r; assert.deepEqual({ ...rest, varianten: [rest.varianten[0]] }, { ...s.recipes.salat, varianten: [s.recipes.salat.varianten[0]] }); assert.deepEqual(doc(w).recipes['salat~b'].nutrition.port, r.varianten[1].nutrition.port); await ende(w, g);
  },
  async 'Echter Bestand: jede Angabe bleibt Zeichen für Zeichen gleich'() {
    if (!E.BESTAND) return console.log('   (ohne Bestand)');
    const s = JSON.parse(fs.readFileSync(E.BESTAND)), w = welt(s), g = await geraet(w), { page } = g; assert.equal(w.schreib.length, 0, 'Öffnen schreibt nichts');
    const id = Object.keys(s.recipes).find(k => s.recipes[k].nwBasis); await page.evaluate(() => commit({ t: 'addRecipe', r: { id: 'neu1', name: 'Neu', cat: view.cats[0].id, ingredients: [], steps: [] } })).catch(() => {}); await page.evaluate(id => VAR.leeren() || (location.hash = '#/rezept/' + id + '/bearbeiten'), id); await taste(page, /Varianten anlegen/); await ruhe(page);
    const n = doc(w); let anzahl = 0; for (const k in s.recipes) if (k !== id) { assert.equal(JSON.stringify(n.recipes[k]), JSON.stringify(s.recipes[k]), k); anzahl++; } assert.deepEqual(n.cats, s.cats);
    for (const v of 'ab') { await taste(page, new RegExp(`^Var\\. [AB] löschen`), false); await taste(page, /wirklich löschen/, false); } await ruhe(page); const r = doc(w).recipes[id]; for (const f of ['ingredients', 'steps', 'notes', 'times', 'serves', 'nutrition', 'nutritionBasis', 'nwBasis', 'photo', 'source']) assert.deepEqual(r[f] ?? null, s.recipes[id][f] ?? null, f); console.log('   ', anzahl + 1, 'Einträge verglichen'); await ende(w, g);
  }
};
(async () => {
  browser = await chromium.launch(); let schlecht = 0; const l = Object.entries(T).filter(([n]) => !NUR || n.includes(NUR));
  const eins = async ([n, f]) => { try { await f(); console.log('✔', n); } catch (e) { schlecht++; console.log('✖', n, '\n', String(e.stack).split('\n').slice(0, 14).join('\n').slice(0, 1800)); } };
  const warte = [...l]; await Promise.all(Array.from({ length: 3 }, async () => { while (warte.length) await eins(warte.shift()); }));
  await browser.close(); console.log(schlecht ? schlecht + ' fehlgeschlagen' : 'Rezeptvarianten OK'); process.exitCode = schlecht ? 1 : 0;
})();
