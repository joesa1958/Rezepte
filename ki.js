/* KI-Import für Fotos und Handschrift. Wird vor app.js geladen und nutzt dessen Hilfen erst beim Aufruf.
   Ohne eingeschalteten KI-Import ändert sich an der App nichts. Fotos gehen nur nach „Mit KI auslesen“ hinaus. */
'use strict';
const KI = (() => {
  const DIENST = 'https://rezepte-ki.blue-poetry-1592.workers.dev';
  const GUTHABEN = 'https://platform.claude.com/spending/billing', CLOUDFLARE = 'https://dash.cloudflare.com/?to=/:account/workers/services/view/rezepte-ki/production/settings';
  const MAX_FOTOS = 4, STILLE = 90000;
  const WERTE = [['kcal', 'Energie', 'kcal'], ['e', 'Eiweiß', 'g'], ['f', 'Fett', 'g'], ['kh', 'Kohlenhydrate', 'g'], ['z', 'davon Zucker', 'g'], ['b', 'Ballaststoffe', 'g'], ['s', 'Salz', 'g'], ['w', 'Wasser', 'g']];
  const HERKUNFT = { o: 'aus der Vorlage', b: 'berechnet', s: 'geschätzt', h: 'von Hand' };
  const ZEITEN = ['arbeit', 'garen', 'ruhe', 'gesamt'];
  const S = { fotos: [], name: '', kat: '', lauf: null, fehler: null, p: null, orig: true, ort: null, weg: false, del: null, speichert: false, stand: null, standAt: 0, laedt: false, neuerCode: '', zeigCode: false, codeWeg: false };

  /* ---------- Einstellungen dieses Geräts ---------- */
  const an = () => lsGet('kiAn', false) === true;
  const code = () => lsGet('kiCode', '') || '';
  const inKi = () => route().v === 'ki';

  /* ---------- Entwurf: bleibt auf dem Gerät, bis er übernommen oder verworfen ist ---------- */
  const db = (modus, tu) => new Promise((ja, nein) => {
    const o = indexedDB.open('rezepte-ki', 1);
    o.onupgradeneeded = () => o.result.createObjectStore('e');
    o.onerror = () => nein(o.error);
    o.onsuccess = () => { const t = o.result.transaction('e', modus), r = tu(t.objectStore('e')); t.oncomplete = () => { o.result.close(); ja(r.result); }; t.onerror = t.onabort = () => { o.result.close(); nein(t.error); }; };
  });
  let merkUhr = null;
  const merken = () => { clearTimeout(merkUhr); merkUhr = setTimeout(() => S.p && sichern().catch(() => {}), 150); };
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && S.p && !S.speichert) sichern().catch(() => {}); });
  async function sichern() {
    clearTimeout(merkUhr);
    await db('readwrite', s => s.put({ p: clone(S.p), fotos: S.fotos.map(f => f.daten) }, 'entwurf'));
  }
  const entwurfWeg = () => { clearTimeout(merkUhr); return db('readwrite', s => s.delete('entwurf')).catch(() => {}); };
  const foto = daten => ({ daten, url: URL.createObjectURL(new Blob([daten], { type: 'image/jpeg' })) });
  async function laden() {
    try { const e = await db('readonly', s => s.get('entwurf')); if (e && e.p && !S.p && !S.lauf) { S.p = e.p; S.fotos = (e.fotos || []).map(foto); } } catch (e) {}
  }
  function leeren() { S.fotos.forEach(f => URL.revokeObjectURL(f.url)); Object.assign(S, { fotos: [], name: '', kat: '', p: null, fehler: null, ort: null, weg: false, del: null, orig: true }); }
  async function allesWeg() { S.lauf?.stop.abort(); S.lauf = null; leeren(); S.stand = null; S.neuerCode = ''; lsDel('kiCode'); lsDel('kiAn'); await entwurfWeg(); }

  /* ---------- Fotos ---------- */
  async function fotosDazu(dateien) {
    const frei = MAX_FOTOS - S.fotos.length, liste = [...dateien];
    if (liste.length > frei) toast(`Höchstens ${MAX_FOTOS} Fotos je Rezept`);
    for (const d of liste.slice(0, frei)) {
      try {
        // neu gezeichnet: richtig gedreht und ohne Aufnahmeort
        const b = new Blob([await d.arrayBuffer()], { type: d.type || 'image/jpeg' });
        let klein = null; for (const max of [2000, 1700, 1300]) { klein = await shrinkImage(b, max); if (klein && klein.size < 1.45e6) break; }
        if (!klein || klein.size >= 1.45e6) throw 0;
        S.fotos.push(foto(await klein.arrayBuffer()));
      } catch (e) { toast('Dieses Bild kann die App nicht lesen'); }
    }
    render();
  }
  const base64 = buf => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };

  /* ---------- Auftrag ---------- */
  const SCHRITTE = ['Fotos vorbereiten', 'Sicher senden', 'Zutaten und Schritte lesen'];
  function neuMerken() { const n = $('#n-name'), k = $('#n-cat'); if (n) S.name = n.value.trim(); if (k) S.kat = k.value; }
  async function starten() {
    if (S.lauf || S.p) return;
    neuMerken();
    if (!S.fotos.length) { toast('Bitte zuerst ein Foto wählen'); return; }
    S.fehler = null;
    const ende = f => { S.fehler = f; };
    if (!code()) ende({ code: 'codefehlt' }); else if (navigator.onLine === false) ende({ code: 'offline' });
    if (S.fehler) { zeige(); return; }
    const lauf = S.lauf = { schritt: 0, stop: new AbortController(), abbruch: false };
    zeige();
    let antwort = null, uhr = null;
    const wach = () => { clearTimeout(uhr); uhr = setTimeout(() => lauf.stop.abort(), STILLE); };
    try {
      const body = JSON.stringify({ id: crypto.randomUUID(), bilder: S.fotos.map(f => base64(f.daten)) });
      await new Promise(r => setTimeout(r, 50)); // erst zeichnen, „Abbrechen“ soll hier noch greifen
      if (lauf.abbruch) return;
      lauf.schritt = 1; if (inKi()) render(); wach();
      const r = await fetch(DIENST + '/v1/auslesen', { method: 'POST', signal: lauf.stop.signal, cache: 'no-store', referrerPolicy: 'no-referrer', headers: { Authorization: 'Bearer ' + code(), 'Content-Type': 'application/json' }, body });
      const zeile = t => { let j; try { j = JSON.parse(t); } catch (e) { return; } if (j.phase === 'ki' && lauf.schritt < 2) { lauf.schritt = 2; if (inKi()) render(); } if (j.ergebnis || j.fehler) antwort = j; };
      const leser = r.body.getReader(), dec = new TextDecoder(); let rest = '';
      for (;;) { const { done, value } = await leser.read(); wach(); rest += dec.decode(value, { stream: !done }); const t = rest.split('\n'); rest = t.pop(); t.forEach(zeile); if (done) break; }
      if (rest.trim()) zeile(rest);
    } catch (e) { if (navigator.onLine === false && lauf.schritt < 2) antwort = antwort || { fehler: 'offline_unterwegs', kostenMoeglich: true }; }
    finally { clearTimeout(uhr); if (S.lauf === lauf) S.lauf = null; }
    if (lauf.abbruch) return;
    S.stand = null; // Verbrauch beim nächsten Öffnen der Einstellungen neu holen
    const rez = antwort?.ergebnis?.rezept;
    if (rez && (rez.zutaten?.length || rez.schritte?.length)) {
      S.p = uebertragen(rez); S.orig = true; S.ort = null; S.weg = false; S.del = null;
      try { await sichern(); } catch (e) { toast('Bitte gleich prüfen: Der Entwurf konnte nicht zwischengespeichert werden'); }
    } else S.fehler = rez ? { code: 'kein_rezept', kosten: true } : { code: antwort?.fehler || 'abbruch', kosten: !antwort || antwort.kostenMoeglich === true };
    if (inKi()) { render(); window.scrollTo(0, 0); } else { if (!typing()) render(); toast(S.p ? 'Rezept gelesen. Bitte noch prüfen.' : 'Das Auslesen hat nicht geklappt'); }
  }
  function abbrechen() {
    const l = S.lauf; if (!l) return;
    l.abbruch = true; l.stop.abort(); S.lauf = null; zurueck();
    toast(l.schritt ? 'Abgebrochen. Der Auftrag kann trotzdem etwas gekostet haben.' : 'Abgebrochen. Es wurde nichts gesendet.');
  }
  const zeige = () => { if (inKi()) { render(); window.scrollTo(0, 0); } else location.hash = '#/ki'; };
  const zurueck = () => { S.fehler = null; newSrc = 'foto'; location.hash = '#/neu' + (S.kat ? '/' + encodeURIComponent(S.kat) : ''); };

  /* ---------- Ergebnis in die Prüfansicht übertragen ---------- */
  const EINHEIT = [[/^pers|^leute|^esser/i, 'Personen'], [/^portion/i, 'Portionen'], [/^st(ü|ue)ck|^stk/i, 'Stück'], [/^brötchen/i, 'Brötchen'], [/^brote?$/i, 'Brote'], [/^kuchen$/i, 'Kuchen'], [/^bleche?$/i, 'Bleche'], [/^gl(a|ä)s(er)?$/i, 'Gläser'], [/^flaschen?$/i, 'Flaschen']];
  const dp = (t, kopf) => kopf && !/:\s*$/.test(t) ? t + ':' : t;
  function uebertragen(r) {
    const zeile = (z, i) => ({ t: dp(z.text, z.kopf), alt: dp(z.text, z.kopf), nr: i + 1, grund: z.unsicher ? z.grund || 'Schlecht lesbar' : '', wahl: (z.vorschlaege || []).map(v => dp(v, z.kopf)).filter((v, j, a) => a.indexOf(v) === j), stelle: z.stelle || null });
    const roh = [r.menge, r.einheit].filter(Boolean).join(' '), eh = r.einheit ? (EINHEIT.find(([re]) => re.test(r.einheit)) || [])[1] : 'Personen', zahl = /^\d{1,2}$/.test(r.menge || '') && +r.menge > 0;
    const passt = zahl && !!eh;
    const zeiten = Object.fromEntries(ZEITEN.map(a => { const z = (r.zeiten || {})[a]; return [a, z ? { min: z.minuten, vorlage: z.text, orig: !z.unsicher, grund: z.unsicher ? z.grund || 'Bitte prüfen' : '', wahl: z.auswahl || [] } : { min: null, vorlage: '', orig: false, grund: '', wahl: [] }]; }));
    return { id: uid(), sprache: r.sprache || '', name: S.name || r.name || '', kat: S.kat, menge: passt ? r.menge : '', einheit: eh || 'Personen', mengeVorlage: passt ? '' : roh, quelle: r.quelle || '', zeiten,
      notizen: [...(r.hinweise || []), ...(roh && !passt ? ['Menge laut Vorlage: ' + roh] : [])].join('\n'), zutaten: r.zutaten.map(zeile), schritte: r.schritte.map(zeile), nw: r.naehrwerte || null, hand: { g100: {}, portion: {} }, hoch: [] };
  }
  const unklar = x => !!x.grund && !x.ok;
  const offen = () => S.p ? [...S.p.zutaten, ...S.p.schritte, ...ZEITEN.map(a => S.p.zeiten[a])].filter(unklar).length : 0;

  /* ---------- Nährwerte: gleiche Rechnung wie im Worker (src/naehrwerte.js), damit Korrekturen sofort stimmen ---------- */
  const GEWICHT = { g: 1, kg: 1000 }, RAUM = { ml: 1, l: 1000, cl: 10, dl: 100, TL: 5, EL: 15 };
  const mengeVon = q => { const t = ohneUngefaehr(q).split(/\s*[-–]\s*/).map(parseNum); return t.length && t.every(x => x > 0) ? t.reduce((a, b) => a + b, 0) / t.length : null; };
  const abstand = (a, b) => { let v = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(v[j] + 1, n[j - 1] + 1, v[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); v = n; } return v[b.length]; };
  const woerter = t => norm(t).split(/[^a-z0-9]+/).filter(w => w.length > 2);
  const gleicheZutat = (a, b) => { const x = woerter(a), y = woerter(b); return !x.length || !y.length ? x.length === y.length : abstand(norm(a), norm(b)) <= (Math.min(norm(a).length, norm(b).length) > 5 ? 2 : 1) || (x.length !== y.length && (x.every(w => y.includes(w)) || y.every(w => x.includes(w)))); };
  /** Gewicht einer Zeile nach einer Korrektur; null = unbekannt */
  function gewicht(alt, t, gramm) {
    if (alt === t) return gramm;
    const a = ingSplit(alt), b = ingSplit(t), ma = mengeVon(a.q), mb = mengeVon(b.q);
    if (!mb) return !ma && !mb ? gramm : null;
    if (gramm && ma && a.u === b.u) return gramm * mb / ma;
    if (gramm && ma) for (const f of [GEWICHT, RAUM]) if (f[a.u] && f[b.u]) return gramm * mb * f[b.u] / (ma * f[a.u]);
    return GEWICHT[b.u] ? mb * GEWICHT[b.u] : null;
  }
  const rund = (k, x, grob) => k === 'kcal' ? (grob && x >= 50 ? Math.round(x / 10) * 10 : Math.round(x)) : x >= 10 ? Math.round(x) : k === 's' ? Math.round(x * 100) / 100 : Math.round(x * 10) / 10;
  const jeStueck = e => ['Personen', 'Portionen', 'Stück', 'Brötchen'].includes(e);
  function rechne(p) {
    const nw = p.nw, je = { g100: {}, portion: {} }, luecken = [], K = WERTE.map(x => x[0]), port = /^\d{1,2}$/.test(p.menge) && +p.menge > 0 ? +p.menge : null;
    let gramm = null;
    if (nw) {
      const zeilen = [];
      p.zutaten.forEach((x, i) => {
        if (!x.t.trim() || x.egal || ingSplit(x.t).head) return;
        const z = nw.zeilen.find(y => y.zeile === x.nr), f = nw.fehlt.find(y => y.zeile === x.nr), quelle = z || f, war = quelle || nw.offen.includes(x.nr);
        const gleich = x.nr && (x.t === x.alt || gleicheZutat(ingSplit(x.alt).n || '', ingSplit(x.t).n || ''));
        if (x.nr && !war && gleich) return; // Gewürze und Ähnliches zählen nicht mit
        const g = quelle && gleich ? x.g || gewicht(x.alt, x.t, z ? z.gramm : null) : null;
        if (g > 0 && g <= 20000) zeilen.push({ gramm: g, art: z ? z.art : 'angabe', je100: quelle.je100 });
        else luecken.push({ i, name: ingSplit(x.t).n || x.t, frage: !!quelle && gleich });
      });
      if (zeilen.length && !luecken.length) {
        const roh = zeilen.reduce((s, z) => s + z.gramm, 0), weg = roh * nw.verlust / 100, sum = Object.fromEntries(K.map(k => [k, zeilen.reduce((s, z) => s + z.gramm * z.je100[k] / 100, 0)]));
        sum.w = Math.max(0, sum.w - weg); gramm = Math.round(roh - weg);
        const grob = !zeilen.every(z => z.art === 'angabe') || nw.verlust > 0;
        const satz = (ziel, teiler) => K.forEach(k => { if (!(k === 's' && nw.salzOffen)) je[ziel][k] = { wert: rund(k, sum[k] / teiler, grob), h: grob ? 's' : 'b' }; });
        satz('g100', (roh - weg) / 100); if (port) satz('portion', port);
      }
      const klar = nw.original.filter(o => o.wert !== null && o.bezug !== 'unklar' && !(o.bezug === 'portion' && !jeStueck(p.einheit))), KJ = 4.184;
      for (const o of klar) if (o.naehrwert === 'kj' && o.bezug !== 'gesamt') je[o.bezug].kcal = { wert: Math.round(o.wert / KJ), h: 'b' };
      if (port) for (const o of klar) if (o.bezug === 'gesamt') { const k = o.naehrwert === 'kj' ? 'kcal' : o.naehrwert; je.portion[k] = { wert: rund(o.naehrwert, o.wert / port / (o.naehrwert === 'kj' ? KJ : 1)), h: 'b' }; }
      for (const o of klar) if (o.naehrwert !== 'kj' && o.bezug !== 'gesamt') je[o.bezug][o.naehrwert] = { wert: o.wert, h: 'o' };
    }
    for (const b of ['g100', 'portion']) for (const k of K) if (k in p.hand[b]) { if (p.hand[b][k] === null) delete je[b][k]; else je[b][k] = { wert: p.hand[b][k], h: 'h' }; }
    return { je, luecken, gramm, port };
  }
  const komma = x => String(x).replace('.', ',');
  const portWort = e => 'je ' + (MENGE1[e] || e || 'Portion').replace(/^Person$/, 'Portion');
  const zelle = (e, b, k) => e.je[b][k];
  const lueckenHtml = e => e.luecken.length ? `<div class="kiluecken"><p>Keine berechneten Werte, solange bei ${e.luecken.length === 1 ? 'dieser Zutat' : 'diesen Zutaten'} das Gewicht fehlt:</p>${e.luecken.map(l => `<div class="kiluecke"><span>${esc(l.name)}</span>${l.frage ? `<input inputmode="decimal" data-kig="${l.i}" placeholder="Gramm" aria-label="Gewicht von ${esc(l.name)} in Gramm">` : ''}<button class="textbtn small" data-ki="egal" data-i="${l.i}">Nicht mitrechnen</button></div>`).join('')}</div>` : '';
  const hinweisNw = (p, e) => {
    const n = p.nw, x = [];
    if (n?.original.some(o => o.unsicher)) x.push('Nicht eindeutig in der Vorlage: ' + n.original.filter(o => o.unsicher).map(o => '„' + o.text + '“').join(', ') + '.');
    if (n?.salzOffen && !e.je.g100.s) x.push('Salz bleibt leer, weil die Menge nicht genau angegeben ist.');
    if (n && !e.port) x.push('Für Werte je Portion oben die Menge eintragen.');
    if (!n) x.push('Zu diesem Rezept gibt es keine Nährwerte. Du kannst eigene eintragen.');
    return x.map(esc).join('<br>');
  };
  function naehrPruef(p) {
    const e = rechne(p), feld = (b, k, lab) => { const c = zelle(e, b, k); return `<td><input data-kin="${b}.${k}" inputmode="decimal" value="${c ? komma(c.wert) : ''}" aria-label="${lab} ${b === 'g100' ? 'je 100 g' : portWort(p.einheit)}"><small>${c ? HERKUNFT[c.h] : ''}</small></td>`; };
    return `<div class="card naehr naehredit kinaehr"><table><thead><tr><th></th><th>je 100 g</th><th id="p-portwort">${esc(portWort(p.einheit))}</th></tr></thead><tbody>${WERTE.map(([k, l, u]) => `<tr><th>${l} <span class="hint">${u}</span></th>${feld('g100', k, l)}${feld('portion', k, l)}</tr>`).join('')}</tbody></table>
      <div id="p-luecken">${lueckenHtml(e)}</div><div class="hint" id="p-nwhint">${hinweisNw(p, e)}</div></div>`;
  }
  function naehrNeu() { // nur Zahlen austauschen, damit Tippen und Antippen nicht gestört werden
    const p = S.p, e = rechne(p); if (!$('#p-luecken')) return;
    document.querySelectorAll('[data-kin]').forEach(i => { const [b, k] = i.dataset.kin.split('.'), c = zelle(e, b, k); if (i !== document.activeElement) i.value = c ? komma(c.wert) : ''; i.nextElementSibling.textContent = c ? HERKUNFT[c.h] : ''; });
    $('#p-portwort').textContent = portWort(p.einheit); $('#p-nwhint').innerHTML = hinweisNw(p, e);
    const h = lueckenHtml(e), box = $('#p-luecken'); if (box.dataset.h !== h && !box.contains(document.activeElement)) { box.innerHTML = h; box.dataset.h = h; }
  }
  function naehrSpeichern(p) {
    const e = rechne(p), n = { src: {} };
    for (const [b, ziel] of [['g100', 'g100'], ['portion', 'port']]) { const l = Object.entries(e.je[b]); if (l.length) { n[ziel] = Object.fromEntries(l.map(([k, c]) => [k, c.wert])); n.src[ziel] = Object.fromEntries(l.map(([k, c]) => [k, c.h])); } }
    if (!n.g100 && !n.port) return null;
    if (n.port && e.gramm && e.port && ['Stück', 'Brötchen', 'Brote'].includes(p.einheit)) n.gPort = Math.round(e.gramm / e.port);
    return n;
  }

  /* ---------- Übernehmen und Verwerfen ---------- */
  function rezeptAus(p) {
    const text = l => l.map(x => x.t.trim()).filter(Boolean), menge = /^\d{1,2}$/.test(p.menge) && +p.menge > 0 ? +p.menge : null, times = { ohneSumme: true }, orig = {};
    for (const a of ZEITEN) { const z = p.zeiten[a]; if (z.min > 0) times[a] = z.min; if (z.orig && z.vorlage) orig[a] = z.vorlage; }
    if (Object.keys(orig).length) times.orig = orig;
    const fremd = !jeStueck(p.einheit) && p.nw ? p.nw.original.filter(o => o.bezug === 'portion').map(o => o.text) : [];
    const nutrition = naehrSpeichern(p), ingredients = text(p.zutaten);
    const r = { name: p.name.trim(), cat: p.kat, kind: '', serves: menge, ingredients, steps: text(p.schritte), source: p.quelle.trim(), notes: [p.notizen.trim(), ...(fremd.length ? ['Nährwerte je Portion laut Vorlage: ' + fremd.join(', ')] : [])].filter(Boolean).join('\n') };
    if (menge) r.yieldUnit = p.einheit;
    if (Object.keys(times).length > 1) r.times = times;
    if (nutrition) { r.nutrition = nutrition; if (nutrition.port) r.nutritionBasis = { ingredients, serves: menge }; }
    return r;
  }
  async function uebernehmen() {
    const p = S.p; if (!p || S.speichert) return;
    if (offen()) { naechste(); return; }
    if (!p.name.trim()) { toast('Bitte einen Namen eintragen'); $('#p-name').focus(); return; }
    if (![...p.zutaten, ...p.schritte].some(x => x.t.trim())) { toast('Es gibt keine Zutaten und keine Schritte'); return; }
    if (navigator.onLine === false) { toast('Kein Internet. Der Entwurf bleibt gespeichert, bitte später übernehmen.'); return; }
    S.speichert = true; render();
    try {
      for (let i = p.hoch.length; i < S.fotos.length; i++) { // erst die Originale, dann das Rezept
        const m = await dbxPutFile(`${PHOTO_DIR}/${p.id}/original-${i + 1}.jpg`, new Blob([S.fotos[i].daten], { type: 'image/jpeg' }));
        p.hoch.push(m.path_display || m.path_lower); await sichern().catch(() => {});
      }
    } catch (e) { S.speichert = false; render(); toast('Die Originalfotos konnten nicht gespeichert werden. Der Entwurf bleibt erhalten.'); return; }
    commit({ t: 'setRecipe', id: p.id, patch: { ...rezeptAus(p), ...(p.hoch.length ? { originals: p.hoch } : {}) } }, true);
    S.speichert = false; await entwurfWeg(); leeren(); newSrc = 'selbst';
    location.replace('#/rezept/' + encodeURIComponent(p.id)); toast('Rezept gespeichert');
  }
  async function verwerfen() {
    if (!S.p || S.speichert) return;
    if (!S.weg) { S.weg = true; render(); return; }
    const p = S.p; await entwurfWeg(); leeren(); newSrc = 'selbst'; location.replace('#/');
    if (p.hoch.length && !view.recipes[p.id]) dbxApi('files/delete_v2', { path: `${PHOTO_DIR}/${p.id}` }).catch(() => {});
    toast('Verworfen. Es wurde nichts gespeichert.');
  }

  /* ---------- Prüfansicht bedienen ---------- */
  const zeile = d => d.art === 'zeiten' ? S.p.zeiten[d.i] : S.p[d.art][+d.i];
  function zuStelle(x) {
    if (!x.stelle || !S.fotos[x.stelle.seite - 1]) return false;
    S.orig = true; S.ort = x.stelle; render();
    const v = $('#vorlage'), m = v?.querySelector('.marke'); if (m) v.scrollTop += m.getBoundingClientRect().top - v.getBoundingClientRect().top - v.clientHeight / 2;
    return true;
  }
  function naechste() {
    const x = [...S.p.zutaten, ...S.p.schritte].find(unklar); if (x) zuStelle(x);
    const e = $('[data-zweifel]'), kopf = $('.kipruef .top'); if (!e) return;
    window.scrollTo(0, window.scrollY + e.getBoundingClientRect().top - (kopf ? kopf.offsetHeight : 0) - 12);
  }
  function geklaert() { S.ort = null; render(); naehrNeu(); merken(); if (offen()) naechste(); else toast('Alle unsicheren Stellen geklärt'); }
  function knopfText() { const n = offen(), b = $('[data-ki="uebernehmen"]'); if (b) b.textContent = S.speichert ? 'Wird gespeichert …' : n ? `${n} Stelle${n > 1 ? 'n' : ''} klären` : 'Übernehmen'; }

  let zoom = 1, bilder = [];
  function lage() {
    let l = $('#lage'); if (!l) { l = document.createElement('div'); l.id = 'lage'; l.setAttribute('role', 'dialog'); l.setAttribute('aria-label', 'Original groß'); document.body.appendChild(l); }
    l.innerHTML = `<div class="leiste"><button data-ki="zoom" data-z="-1" aria-label="Kleiner">−</button><button data-ki="zoom" data-z="1" aria-label="Größer">+</button><button class="ende" data-ki="zu">Schließen</button></div><div class="blatt"><div style="width:${zoom * 100}%">${bilder.map((u, i) => u ? `<img src="${esc(u)}" alt="Originalseite ${i + 1}">` : '<p>Dieses Foto ist gerade nicht erreichbar.</p>').join('') || '<p>Wird geladen …</p>'}</div></div>`;
  }
  const zu = () => { $('#lage')?.remove(); zoom = 1; bilder = []; };
  async function originalZeigen(id) {
    const r = view.recipes[id]; bilder = []; lage();
    const l = await Promise.all((r.originals || []).map(p => { const m = photoMem.get(p); return m && m.exp > Date.now() ? m.url : dbxApi('files/get_temporary_link', { path: p }).then(j => { photoMem.set(p, { url: j.link, exp: Date.now() + 3.5 * 3600e3 }); return j.link; }).catch(() => ''); }));
    if ($('#lage')) { bilder = l; lage(); }
  }

  const A = {
    starten, abbrechen, zurueck, uebernehmen, verwerfen, zu,
    selbst: () => { leeren(); newSrc = 'selbst'; location.hash = '#/neu'; },
    einst: () => { S.fehler = null; location.hash = '#/einstellungen'; },
    fotoweg: d => { neuMerken(); const [f] = S.fotos.splice(+d.i, 1); URL.revokeObjectURL(f.url); render(); },
    orig: () => { S.orig = !S.orig; render(); },
    gross: () => { bilder = S.fotos.map(f => f.url); lage(); },
    zoom: d => { zoom = Math.min(3, Math.max(1, zoom + .5 * d.z)); lage(); },
    original: d => originalZeigen(d.id),
    waehle: d => { const x = zeile(d); x.ok = true; if (d.art === 'zeiten') { x.min = x.wahl[+d.w].minuten; x.orig = false; } else x.t = x.wahl[+d.w]; geklaert(); },
    stimmt: d => { const x = zeile(d); x.ok = true; if (d.art === 'zeiten') x.orig = true; geklaert(); },
    weglassen: d => { Object.assign(zeile(d), { ok: true, min: null, orig: false }); geklaert(); },
    zeig: d => { zuStelle(zeile(d)); },
    zeileweg: d => { S.del = { art: d.art, i: +d.i, x: S.p[d.art].splice(+d.i, 1)[0] }; render(); merken(); },
    zurueckholen: () => { S.p[S.del.art].splice(S.del.i, 0, S.del.x); S.del = null; render(); merken(); },
    plus: d => { S.p[d.art].push({ t: '', alt: '', nr: 0, grund: '', wahl: [], stelle: null }); render(); [...document.querySelectorAll(`textarea[data-kiz="${d.art}"]`)].at(-1).focus(); },
    egal: d => { S.p.zutaten[+d.i].egal = true; document.activeElement?.blur(); naehrNeu(); merken(); },
    schalter: () => { lsSet('kiAn', !an()); if (!an() && newSrc === 'foto') newSrc = 'selbst'; S.stand = null; render(); $('[role=switch]')?.focus(); },
    codeNeu: () => { const z = 'abcdefghjkmnpqrstuvwxyz23456789', u = crypto.getRandomValues(new Uint8Array(64)); S.neuerCode = [...u].filter(x => x < 240).slice(0, 28).map(x => z[x % 30]).join('').replace(/(.{7})(?!$)/g, '$1-'); render(); },
    codeEingeben: () => { S.neuerCode = ' '; render(); $('#ki-code')?.focus(); },
    codeAbbruch: () => { S.neuerCode = ''; render(); },
    codeKopieren: async () => { try { await navigator.clipboard.writeText(($('#ki-code')?.value || code()).trim()); toast('Zugangscode kopiert'); } catch (e) { toast('Kopieren ging nicht. Bitte den Code von Hand markieren.'); } },
    codeSpeichern: () => { const c = ($('#ki-code')?.value || '').trim(); if (!/^[\x21-\x7e]{20,200}$/.test(c)) { toast('Der Code braucht mindestens 20 Zeichen, ohne Leerzeichen'); return; } lsSet('kiCode', c); S.neuerCode = ''; S.stand = null; S.standAt = 0; render(); toast('Zugangscode auf diesem Gerät gespeichert'); },
    codeWeg: () => { if (!S.codeWeg) { S.codeWeg = true; render(); return; } lsDel('kiCode'); S.codeWeg = false; S.stand = null; render(); toast('Zugangscode von diesem Gerät entfernt'); },
    standNeu: () => { S.stand = null; S.standAt = 0; render(); }
  };
  document.addEventListener('click', e => { const b = e.target.closest('[data-ki]'); if (b && A[b.dataset.ki]) A[b.dataset.ki](b.dataset); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') zu(); });
  document.addEventListener('input', e => {
    const t = e.target, p = S.p; if (!p || !inKi()) return;
    if (t.dataset.kif) { p[t.dataset.kif] = t.value; if (t.dataset.kif === 'menge') p.menge = t.value.trim(); }
    else if (t.dataset.kiz) {
      const x = p[t.dataset.kiz][+t.dataset.i]; x.t = t.value;
      if (unklar(x) && x.wahl.length) { // eigener Wert getippt: Vorschläge weg, sonst überschreiben sie ihn
        x.wahl = []; const w = t.closest('.zweifel').querySelector('.wahl'); w.querySelectorAll('[data-ki=waehle]').forEach(b => b.remove());
        w.insertAdjacentHTML('afterbegin', `<button class="ok" data-ki="stimmt" data-art="${t.dataset.kiz}" data-i="${t.dataset.i}">Stimmt so</button>`);
      }
    } else if (t.dataset.kit) {
      const x = p.zeiten[t.dataset.kit], m = parseInt(t.value, 10); x.min = m > 0 ? Math.min(m, 20000) : null; x.orig = false; x.ok = true;
      const box = t.closest('.zweifel'); if (box) { box.classList.remove('zweifel'); box.removeAttribute('data-zweifel'); box.querySelectorAll('.wahl,p').forEach(y => y.remove()); }
      knopfText();
    } else return;
    if (S.weg) S.weg = false; merken();
  });
  document.addEventListener('change', e => {
    const t = e.target, p = S.p;
    if (t.id === 'n-foto') { if (t.files?.length) { neuMerken(); fotosDazu(t.files); } return; }
    if (!p || !inKi()) return;
    const zahl = v => { const x = parseFloat(v.replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); return x >= 0 && x < 100000 ? x : null; };
    if (t.dataset.kin) { const [b, k] = t.dataset.kin.split('.'), v = zahl(t.value), h = p.hand[b]; delete h[k]; const war = rechne(p).je[b][k]?.wert ?? null; if (v !== war) h[k] = v; t.value = v === null ? '' : komma(v); naehrNeu(); }
    else if (t.dataset.kig) { const v = zahl(t.value); p.zutaten[+t.dataset.kig].g = v > 0 ? v : null; setTimeout(naehrNeu, 0); }
    else if (t.dataset.kiz === 'zutaten' || ['menge', 'einheit'].includes(t.dataset.kif)) naehrNeu();
    else return;
    merken();
  });

  /* ---------- Ansichten ---------- */
  const gruppe = (t, inhalt) => `<section class="group"><div class="grouphead"><span class="grouptitle">${t}</span></div>${inhalt}</section>`;
  const KOSTET = 'Der Auftrag kann trotzdem etwas gekostet haben.', FREI = 'Es wurde nichts berechnet.', OHNE = 'Alle Importe ohne KI funktionieren wie gewohnt.';
  const NOCHMAL = ['starten', 'Noch einmal versuchen'], ZURUECK = ['zurueck', 'Zurück'], EINST = t => ['einst', t];
  const FEHLER = {
    offline: ['Kein Internet', 'Es wurde nichts gesendet und nichts berechnet.', 'Deine Fotos bleiben ausgewählt.', [NOCHMAL, ZURUECK]],
    abbruch: ['Verbindung unterbrochen', 'Es ist kein Ergebnis angekommen.', 'Ein neuer Versuch ist ein neuer Auftrag und kostet noch einmal.', [['starten', 'Neuer Versuch'], ZURUECK]],
    kein_rezept: ['Kein Rezept erkannt', 'Auf der Vorlage waren keine Zutaten oder Schritte zu lesen.', 'Oft hilft ein neues Foto bei Tageslicht, gerade von oben.', [['zurueck', 'Fotos ändern'], ['selbst', 'Selbst eintippen']]],
    kostengrenze: ['Kostengrenze erreicht', 'Das Restbudget bis zu deiner Kostengrenze reicht für diesen Auftrag nicht mehr. Es wurde nichts an die KI gesendet.', 'In den Einstellungen siehst du den Verbrauch und kannst die Grenze ändern. ' + OHNE, [EINST('Verbrauch ansehen'), ZURUECK]],
    guthaben: ['Guthaben aufgebraucht', 'Anthropic nimmt keine Aufträge mehr an.', 'Aufladen geht nur von Hand auf der Seite von Anthropic. ' + OHNE, [ZURUECK, [GUTHABEN, 'Guthaben bei Anthropic ansehen']]],
    zugangscode: ['Zugangscode stimmt nicht', 'Es wurde nichts an Anthropic gesendet.', 'Bitte den Code in den Einstellungen prüfen. Nach 10 falschen Versuchen macht der Dienst 15 Minuten Pause.', [EINST('Zugangscode prüfen'), ZURUECK]],
    codefehlt: ['Zugangscode fehlt', 'Auf diesem Gerät ist noch kein Zugangscode gespeichert. Es wurde nichts gesendet.', 'Du trägst ihn einmal in den Einstellungen ein.', [EINST('Zugangscode eintragen'), ZURUECK]],
    zu_viele_versuche: ['15 Minuten Pause', 'Der Zugangscode war zu oft falsch. Zum Schutz vor Fremden ist der Dienst für deinen Internetanschluss kurz gesperrt.', 'Die Sperre endet von selbst nach 15 Minuten. Bitte bis dahin den Code in den Einstellungen prüfen.', [EINST('Zugangscode prüfen'), ZURUECK]],
    sicherheitssperre: ['Sicherheitssperre aktiv', 'Bei einem früheren Auftrag passten die Kosten nicht zur Berechnung. Deshalb nimmt der Dienst keine KI-Aufträge mehr an. Jetzt wurde nichts gesendet.', 'Die Sperre endet nicht von selbst. In den Einstellungen steht, was zu tun ist. ' + OHNE, [EINST('Sperre ansehen'), ZURUECK]],
    ki_ausgeschaltet: ['KI ist ausgeschaltet', 'Der KI-Dienst ist bei Cloudflare ausgeschaltet. Es wurde nichts gesendet.', OHNE, [ZURUECK]],
    einrichtung: ['Dienst nicht fertig eingerichtet', 'Beim KI-Dienst fehlt eine Einstellung oder sie ist ungültig.', 'Bitte im Projekt „Rezepte-App“ Bescheid geben. ' + OHNE, [EINST('Einstellungen ansehen'), ZURUECK]],
    ki_ausgelastet: ['KI ist gerade ausgelastet', 'Anthropic hat den Auftrag nicht angenommen.', 'Bitte in ein paar Minuten noch einmal versuchen.', [NOCHMAL, ZURUECK]],
    ki_ablehnung: ['Nicht ausgelesen', 'Die KI hat diese Vorlage abgelehnt.', 'Das passiert selten. Du kannst das Rezept selbst eintippen.', [['selbst', 'Selbst eintippen'], ZURUECK]],
    rezept_zu_lang: ['Zu viel auf einmal', 'Die Vorlage ist zu lang für einen Auftrag.', 'Bitte nur ein Rezept auf einmal fotografieren.', [['zurueck', 'Fotos ändern']]],
    bild: ['Foto nicht lesbar', 'Mindestens ein Foto konnte nicht verarbeitet werden. Es wurde nichts an die KI gesendet.', 'Bitte das Foto neu aufnehmen.', [['zurueck', 'Fotos ändern']]],
    stoerung: ['Das hat nicht geklappt', 'Beim KI-Dienst ist etwas schiefgegangen.', 'Bitte später noch einmal versuchen. ' + OHNE, [NOCHMAL, ZURUECK]]
  };
  const GLEICH = { offline_unterwegs: 'abbruch', ki_verbindung: 'abbruch', abgebrochen: 'abbruch', zu_langsam: 'abbruch', kein_ergebnis: 'stoerung', nicht_eingerichtet: 'einrichtung', einstellung_fehlt: 'einrichtung', herkunft: 'einrichtung', ki_schluessel: 'einrichtung', bildformat: 'bild', zu_gross: 'bild', zu_viele_bilder: 'bild' };
  function vFehler() {
    const c = GLEICH[S.fehler.code] || S.fehler.code, f = FEHLER[c] || FEHLER.stoerung, geld = c === 'offline' ? '' : S.fehler.kosten ? KOSTET : ['kein_rezept'].includes(c) ? '' : FREI;
    return `<div class="screen ki"><header class="top">${topBar('#/neu', 'Neues Rezept')}<h1>${f[0]}</h1></header><main class="content"><div class="card"><div class="para" style="color:var(--ink);font-size:17px">${f[1]} ${geld}</div><div class="para" style="padding-top:0">${f[2]}</div></div>
      ${f[3].map(([a, t], i) => a.startsWith('http') ? `<a class="secondary kilink" href="${a}" target="_blank" rel="noopener">${t}</a>` : `<button class="${i ? 'secondary' : 'primary'}" data-ki="${a}">${t}</button>`).join('')}</main></div>`;
  }
  const vLauf = () => `<div class="screen ki"><main class="lauf"><h1>${S.lauf.schritt > 1 ? 'KI liest das Rezept' : 'Wird vorbereitet'}</h1>
      <ol class="card">${SCHRITTE.map((x, i) => `<li class="${i < S.lauf.schritt ? 'fertig' : i === S.lauf.schritt ? 'jetzt' : ''}"><i></i><span>${x}</span></li>`).join('')}</ol>
      <p class="sub mitte" style="margin:0">Das dauert meist 10 bis 20 Sekunden.<br>Bitte die App so lange offen lassen.</p><button class="secondary" data-ki="abbrechen">Abbrechen</button></main></div>`;
  function vPruef() {
    const p = S.p, n = offen(), d = (art, i) => `data-art="${art}" data-i="${i}"`;
    const zl = (x, art, i) => {
      const feld = `<div class="zeile">${art === 'schritte' ? `<span class="stepn nr">${i + 1}</span>` : ''}<textarea rows="1" data-kiz="${art}" data-i="${i}" class="${art === 'zutaten' && /:\s*$/.test(x.t) ? 'zwischen' : ''}" aria-label="${art === 'schritte' ? 'Schritt' : 'Zutat'} ${i + 1}">${esc(x.t)}</textarea><button class="weg" data-ki="zeileweg" ${d(art, i)} aria-label="Zeile löschen">×</button></div>`;
      if (!x.grund) return feld;
      if (x.ok) return `<div>${feld}<div class="geprueft">✓ von dir geprüft</div></div>`;
      return `<div class="zweifel" data-zweifel><p>${esc(x.grund)}</p>${feld}<div class="wahl">${x.wahl.length ? x.wahl.map((w, j) => `<button data-ki="waehle" ${d(art, i)} data-w="${j}">${esc(w)}</button>`).join('') : `<button class="ok" data-ki="stimmt" ${d(art, i)}>Stimmt so</button>`}${x.stelle && S.fotos[x.stelle.seite - 1] ? `<button class="zeig" data-ki="zeig" ${d(art, i)}>Im Original zeigen</button>` : ''}</div></div>`;
    };
    const zeit = (a, lab) => { const z = p.zeiten[a], u = unklar(z);
      return `<div class="field${u ? ' zweifel' : ''}"${u ? ' data-zweifel' : ''}>${u ? `<p>${esc(z.grund)}</p>` : ''}<label for="p-z-${a}">${lab} (Minuten)</label><input id="p-z-${a}" class="leer" data-kit="${a}" inputmode="numeric" value="${z.min || ''}" placeholder="${z.orig && z.vorlage ? esc(z.vorlage) : 'nicht angegeben'}">${z.vorlage ? `<span class="hint" style="padding:0">In der Vorlage: ${esc(z.vorlage)}</span>` : ''}
        ${u ? `<div class="wahl">${z.wahl.map((w, j) => `<button data-ki="waehle" ${d('zeiten', a)} data-w="${j}">${esc(w.text)}</button>`).join('') || (z.min ? `<button class="ok" data-ki="stimmt" ${d('zeiten', a)}>Stimmt so</button>` : '')}<button class="zeig" data-ki="weglassen" ${d('zeiten', a)}>Weglassen</button></div>` : ''}</div>`; };
    const unter = (art, w) => `<div><button class="textbtn" data-ki="plus" data-art="${art}">+ ${w}</button>${S.del?.art === art ? '<button class="textbtn" data-ki="zurueckholen">Gelöschte Zeile zurückholen</button>' : ''}</div>`;
    return `<div class="screen ki kipruef"><header class="top"><div class="pruefkopf"><a class="iconbtn backbtn" href="#/" aria-label="Später weiter prüfen">${I.back}</a><h1>Bitte prüfen</h1><span class="sub">Noch nicht gespeichert</span></div>
      ${S.orig ? `<div class="vorlage" id="vorlage" tabindex="0" aria-label="Originalvorlage">${S.fotos.map((f, i) => `<div class="seite"><img src="${f.url}" alt="Originalseite ${i + 1}">${S.ort && S.ort.seite === i + 1 ? `<span class="marke" style="top:${S.ort.oben}%"></span>` : ''}</div>`).join('')}</div>` : ''}
      <div class="streifen"><button class="textbtn" data-ki="orig">Original ${S.orig ? 'ausblenden' : 'einblenden'}</button><button class="textbtn" data-ki="gross">Groß ansehen</button></div></header>
      <main class="content">
      ${p.sprache ? `<p class="hint" id="p-sprache" style="margin:0">Übersetzt aus: ${esc(p.sprache)}. Bitte mit dem Original vergleichen. Umrechnungen in Klammern sind ungefähr.</p>` : ''}
      ${gruppe('Zutaten', `<div class="card">${p.zutaten.map((x, i) => zl(x, 'zutaten', i)).join('')}</div>${unter('zutaten', 'Zutat')}`)}
      ${gruppe('Zubereitung', `<div class="card">${p.schritte.map((x, i) => zl(x, 'schritte', i)).join('')}</div>${unter('schritte', 'Schritt')}`)}
      ${gruppe('Angaben', `<div class="card"><div class="field"><label for="p-name">Name</label><input id="p-name" data-kif="name" value="${esc(p.name)}"></div>
        <div class="field"><label for="p-kat">Kategorie</label><select id="p-kat" data-kif="kat"><option value="">Ohne Kategorie</option>${view.cats.map(c => `<option value="${esc(c.id)}"${c.id === p.kat ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
        <div class="field"><label for="p-menge">Menge (für wie viele?)</label><div class="mengerow"><input class="leer" id="p-menge" data-kif="menge" inputmode="numeric" maxlength="2" value="${esc(p.menge)}" placeholder="nicht angegeben"><select data-kif="einheit" aria-label="Einheit der Menge">${MENGE.map(u => `<option${u === p.einheit ? ' selected' : ''}>${u}</option>`).join('')}</select></div>${p.mengeVorlage ? `<span class="hint" style="padding:0">In der Vorlage: ${esc(p.mengeVorlage)}</span>` : ''}</div>
        <div class="field"><label for="p-quelle">Quelle (Link oder Buch)</label><input class="leer" id="p-quelle" data-kif="quelle" value="${esc(p.quelle)}" placeholder="nicht angegeben"></div>
        <div class="field"><label for="p-notizen">Notizen (Tipps und Hinweise)</label><textarea class="leer" id="p-notizen" data-kif="notizen" rows="2" placeholder="keine in der Vorlage">${esc(p.notizen)}</textarea></div></div>`)}
      ${gruppe('Zeiten', `<div class="card">${zeit('arbeit', 'Arbeitszeit')}${zeit('garen', 'Koch- oder Backzeit')}${zeit('ruhe', 'Ruhezeit')}${zeit('gesamt', 'Gesamt')}</div><p class="hint" style="margin:0">Die App zählt hier nichts zusammen, weil Zeiten auch gleichzeitig laufen können.</p>`)}
      ${gruppe('Nährwerte', naehrPruef(p))}</main>
      <div class="bottom">${S.weg ? '<span class="hint" style="color:var(--danger)">Ergebnis und Fotos werden gelöscht. Zum Bestätigen noch einmal „Verwerfen“ tippen.</span>' : ''}<div class="zufuss"><button class="secondary danger" data-ki="verwerfen"${S.speichert ? ' disabled' : ''}>Verwerfen</button><button class="primary" data-ki="uebernehmen"${S.speichert ? ' disabled' : ''}>${S.speichert ? 'Wird gespeichert …' : n ? `${n} Stelle${n > 1 ? 'n' : ''} klären` : 'Übernehmen'}</button></div></div></div>`;
  }
  const ansicht = () => S.lauf ? vLauf() : S.p ? vPruef() : S.fehler ? vFehler() : `<div class="screen ki"><header class="top">${topBar('#/', 'Rezepte')}<h1>Nichts zu prüfen</h1></header><main class="content"><a class="primary" href="#/neu">Neues Rezept</a></main></div>`;
  const karte = () => S.p || S.lauf ? `<a class="card kikarte" href="#/ki">${I.camera}<span class="listtext"><span class="listname">${S.lauf ? 'KI liest gerade ein Rezept' : esc(S.p.name || 'Ausgelesenes Rezept')}</span><span class="liststat">${S.lauf ? 'Bitte die App offen lassen' : 'noch nicht geprüft und nicht gespeichert'}</span></span><span class="chev">${I.chev}</span></a>` : '';
  const neuHtml = () => !an() ? '' : `<div class="field src-foto">${S.p || S.lauf ? '<span class="hint" style="padding:0">Bitte zuerst das ausgelesene Rezept prüfen.</span>' : `${S.fotos.length ? `<div class="fotos">${S.fotos.map((f, i) => `<div><img src="${f.url}" alt="Foto ${i + 1}"><button data-ki="fotoweg" data-i="${i}" aria-label="Foto ${i + 1} entfernen"><span>×</span></button></div>`).join('')}</div>` : ''}
      ${S.fotos.length < MAX_FOTOS ? `<label class="secondary filebtn">${I.camera} ${S.fotos.length ? 'Weitere Seite' : 'Foto aufnehmen oder wählen'}<input type="file" accept="image/*" multiple id="n-foto" hidden></label>` : ''}<span class="hint" style="padding:0">Bis zu ${MAX_FOTOS} Seiten eines Rezepts. Gerade und ohne Schatten fotografieren.</span>`}</div>`;
  const neuKnopf = () => !an() ? '' : `<div class="kistart">${S.p || S.lauf ? karte() : `<button class="primary bigbtn" data-ki="starten">Mit KI auslesen</button><p class="hint mitte" style="margin:4px 0 0">${S.fotos.length > 1 ? 'Die Fotos gehen' : 'Das Foto geht'} dafür an Anthropic. Gespeichert wird erst nach deiner Prüfung.</p>`}</div>`;
  const originale = r => (r.originals || []).length ? `<section class="group"><div class="grouphead"><span class="grouptitle">Original</span></div><div class="card"><button class="row kirow" data-ki="original" data-id="${esc(r.id)}">${I.camera}<span class="listtext"><span class="listname">Originalfoto${r.originals.length > 1 ? 's' : ''} ansehen</span><span class="liststat">${r.originals.length > 1 ? r.originals.length + ' Seiten, ' : ''}beim Rezept gespeichert</span></span><span class="chev">${I.chev}</span></button></div></section>` : '';

  /* ---------- Einstellungen ---------- */
  async function standHolen() {
    if (S.laedt || !an() || !code() || Date.now() - S.standAt < 60000 && S.stand) return;
    S.laedt = true; S.standAt = Date.now();
    const stop = new AbortController(), uhr = setTimeout(() => stop.abort(), 15000), c = code();
    let s; try { s = await (await fetch(DIENST + '/v1/stand', { signal: stop.signal, cache: 'no-store', referrerPolicy: 'no-referrer', headers: { Authorization: 'Bearer ' + c } })).json(); } catch (e) { s = { fehler: navigator.onLine === false ? 'offline' : 'verbindung' }; }
    clearTimeout(uhr); S.laedt = false; if (c !== code()) return; S.stand = s; if (route().v === 'settings' && !typing()) render();
  }
  const geld = n => n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' $';
  const SPERRE = { kosten_ueber_reservierung: 'Ein Auftrag war teurer als vorher berechnet.', kosten_unbekannt: 'Bei einem Auftrag kam keine brauchbare Kostenangabe zurück.', kasse_neu: 'Der bisherige Verbrauch ist dem Dienst nicht bekannt.' };
  const warnung = (t, x) => `<div class="card kiwarn"><div class="para"><b>${t}</b><br>${x}</div></div>`;
  function zustand() {
    const s = S.stand; if (!s) return '<div class="card"><div class="para">Verbrauch wird geholt …</div></div>';
    const t = { zugangscode: ['Zugangscode stimmt nicht', 'Der Code auf diesem Gerät passt nicht zu dem bei Cloudflare. Direkt nach dem Hinterlegen dauert es etwa eine Minute, bis er überall gilt.'], zu_viele_versuche: ['Sperre nach falschen Codes', 'Der Zugangscode war zu oft falsch. Der Dienst macht für deinen Internetanschluss 15 Minuten Pause. Danach geht es von selbst weiter.'], nicht_eingerichtet: ['Noch kein Zugangscode bei Cloudflare', 'Bitte den Code dort als ZUGANGSCODE hinterlegen.'], einstellung_fehlt: ['Einstellung ungültig', 'Bei Cloudflare fehlt ein gültiger Wert für GESAMTLIMIT_USD. Erlaubt sind höchstens zwei Nachkommastellen.'], offline: ['Kein Internet', 'Der Verbrauch kann gerade nicht geholt werden.'] }[s.fehler];
    const nochmal = '<button class="secondary" data-ki="standNeu">Noch einmal prüfen</button>';
    if (s.fehler) return warnung(...(t || ['Dienst nicht erreichbar', 'Der KI-Dienst antwortet gerade nicht. Bitte später noch einmal prüfen.'])) + nochmal;
    const sp = s.sperre, voll = s.gesamtUsd !== null && s.gesamtUsd >= s.gesamtlimitUsd;
    return `${sp ? warnung('Sicherheitssperre aktiv', `${SPERRE[sp.grund] || 'Bei einem Auftrag passten die Kosten nicht zur Berechnung.'} Bis das geklärt ist, nimmt der Dienst keine KI-Aufträge an. Bitte im Projekt „Rezepte-App“ Bescheid geben. ${sp.nummer ? `Aufheben erst nach der Klärung: bei Cloudflare SPERRE_FREIGABE auf ${Number(sp.nummer)} setzen.` : ''}`) + nochmal : !s.kiAktiv ? warnung('KI ist bei Cloudflare ausgeschaltet', 'Dort steht KI_AKTIV auf „nein“. Es werden keine Aufträge angenommen.') : voll ? warnung('Kostengrenze erreicht', 'Es werden keine KI-Aufträge mehr angenommen, bis du die Grenze erhöhst.') : ''}
      <div class="card"><div class="para"><div class="wert"><span>Bisher verbraucht</span><b>${s.gesamtUsd === null ? 'unbekannt' : geld(s.gesamtUsd)} von ${geld(s.gesamtlimitUsd)}</b></div><div class="balken"><i style="width:${Math.min(100, (s.gesamtUsd || 0) / (s.gesamtlimitUsd || 1) * 100)}%"></i></div></div>
      ${s.letzterUsd === null ? '' : `<div class="para" style="border-top:1px solid var(--line2)"><div class="wert"><span>Letzter Auftrag</span><b>${geld(s.letzterUsd)}</b></div></div>`}</div>`;
  }
  function einstellungen() {
    if (an() && code()) setTimeout(standHolen, 0);
    const c = code(), neu = S.neuerCode, link = (h, t) => `<a class="row" href="${h}" target="_blank" rel="noopener">${I.link}<span class="label">${t}</span><span class="chev">${I.chev}</span></a>`;
    const codeFeld = neu ? `<div class="field"><label for="ki-code">Zugangscode</label><input id="ki-code" value="${esc(neu.trim())}" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="Code einfügen">
        ${neu.trim() ? '<ol class="kischritte"><li>Hier „Kopieren“ tippen.</li><li>Unten „Cloudflare öffnen“. Bei „Variables and Secrets“ den Eintrag ZUGANGSCODE bearbeiten, Typ „Secret“, Code einfügen und „Deploy“ tippen.</li><li>Zurück in die App und „Speichern“ tippen.</li></ol>' : '<span class="hint" style="padding:0">Den Code vom anderen Gerät kopieren und hier einfügen.</span>'}
        <div class="kiknoepfe">${neu.trim() ? `<button class="secondary" data-ki="codeKopieren">Kopieren</button><a class="secondary kilink" href="${CLOUDFLARE}" target="_blank" rel="noopener">Cloudflare öffnen</a>` : ''}<button class="primary" data-ki="codeSpeichern">Speichern</button><button class="textbtn" data-ki="codeAbbruch">Abbrechen</button></div></div>`
      : c ? `<div class="field"><label>Zugangscode</label><span>•••• •••• •••• auf diesem Gerät gespeichert</span><div class="kiknoepfe"><button class="secondary" data-ki="codeKopieren">Kopieren</button><button class="secondary" data-ki="codeEingeben">Ändern</button><button class="textbtn danger" data-ki="codeWeg">${S.codeWeg ? 'Wirklich entfernen?' : 'Entfernen'}</button></div><span class="hint" style="padding:0">Zum zweiten iPhone: kopieren und dort einfügen. Bitte niemandem sonst geben und nicht in einen Chat schreiben.</span></div>`
      : '<div class="field"><label>Zugangscode</label><span class="hint" style="padding:0">Einmal je iPhone. Er schützt dein Guthaben vor Fremden und ist nicht der API-Schlüssel.</span><div class="kiknoepfe"><button class="primary" data-ki="codeEingeben">Vorhandenen Code eingeben</button><button class="secondary" data-ki="codeNeu">Neuen Code erzeugen</button></div></div>';
    return gruppe('KI-Import', `<div class="card"><div class="schalter"><span id="s-ki">Rezepte mit KI auslesen</span><button role="switch" aria-checked="${an()}" aria-labelledby="s-ki" data-ki="schalter"></button></div>${an() ? codeFeld : ''}</div>
      <p class="hint" style="margin:0">${an() ? 'Fotos gehen nur an Anthropic, wenn du „Mit KI auslesen“ antippst.' : 'Ausgeschaltet. „Neues Rezept“ sieht aus wie bisher.'}</p>`)
      + (an() && c && !neu ? gruppe('Kosten', `${zustand()}<div class="card">${link(CLOUDFLARE, 'Kostengrenze bei Cloudflare ändern')}${link(GUTHABEN, 'Guthaben bei Anthropic ansehen')}</div><p class="hint" style="margin:0">Das Restguthaben zeigt nur Anthropic an. Es wird nie automatisch aufgeladen.</p>`) : '');
  }
  const beschaeftigt = () => !!S.lauf || S.speichert || (route().v === 'new' && S.fotos.length > 0);
  return { WERTE, HERKUNFT, an, name: () => S.fotos.length ? S.name : '', entwurf: () => !!S.p, laden, allesWeg, ansicht, karte, neuHtml, neuKnopf, originale, einstellungen, beschaeftigt, laeuft: () => !!S.lauf, verlassen: () => { S.codeWeg = false; S.neuerCode = ''; S.weg = false; zu(); }, rechne, uebertragen, rezeptAus };
})();
