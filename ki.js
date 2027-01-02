/* KI-Import für Fotos, Handschrift, PDF-Dateien, Webseiten und kopierten Text, auf Wunsch gleich angepasst. Wird vor app.js geladen und nutzt dessen Hilfen erst beim Aufruf.
   Ohne eingeschalteten KI-Import ändert sich an der App nichts. Fotos, PDF-Seiten und Adressen gehen nur nach „Mit KI auslesen“ hinaus. */
'use strict';
const KI = (() => {
  const DIENST = 'https://rezepte-ki.blue-poetry-1592.workers.dev';
  const GUTHABEN = 'https://platform.claude.com/spending/billing', CLOUDFLARE = 'https://dash.cloudflare.com/?to=/:account/workers/services/view/rezepte-ki/production/settings';
  const MAX_FOTOS = 4, STILLE = 90000, MAX_SEITEN = 12, MAX_PDF = 30 * 1024 * 1024, MAX_WUNSCH = 1000;
  const WERTE = [['kcal', 'Energie', 'kcal'], ['e', 'Eiweiß', 'g'], ['f', 'Fett', 'g'], ['kh', 'Kohlenhydrate', 'g'], ['z', 'davon Zucker', 'g'], ['b', 'Ballaststoffe', 'g'], ['s', 'Salz', 'g'], ['w', 'Wasser', 'g']];
  const HERKUNFT = { o: 'aus der Vorlage', b: 'berechnet', s: 'geschätzt', h: 'von Hand' };
  const ZEITEN = ['arbeit', 'garen', 'ruhe', 'gesamt'];
  const S = { art: 'foto', link: '', text: '', wunsch: '', pdf: null, pdfFehler: '', auswahl: null, wahl: 0, bild: null, fotos: [], name: '', kat: '', lauf: null, fehler: null, p: null, orig: true, ort: null, weg: false, del: null, speichert: false, stand: null, standAt: 0, laedt: false, neuerCode: '', zeigCode: false, codeWeg: false, nullen: '', pruefId: null };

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
    await db('readwrite', s => s.put({ p: S.p && clone(S.p), fotos: S.fotos.map(f => f.daten), auswahl: S.auswahl, wunsch: S.wunsch, bild: S.bild && { typ: S.bild.typ, daten: S.bild.daten } }, 'entwurf'));
  }
  // Das PDF ist groß und ändert sich nicht: eigener Eintrag, damit nicht jeder Tastendruck es neu schreibt
  const pdfSichern = () => db('readwrite', s => s.put({ name: S.pdf.name, daten: S.pdf.daten, seiten: S.pdf.seiten, von: S.pdf.von, bis: S.pdf.bis }, 'pdf'));
  const entwurfWeg = () => { clearTimeout(merkUhr); return db('readwrite', s => { s.delete('pdf'); return s.delete('entwurf'); }).catch(() => {}); };
  /** Etwas Ausgelesenes wartet noch oder entsteht gerade */
  const belegt = () => !!(S.p || S.lauf || S.auswahl);
  const bildAus = b => { const roh = atob(b.daten), u = new Uint8Array(roh.length); for (let i = 0; i < roh.length; i++) u[i] = roh.charCodeAt(i); return { ...b, url: URL.createObjectURL(new Blob([u], { type: b.typ })) }; };
  const foto = daten => ({ daten, url: URL.createObjectURL(new Blob([daten], { type: 'image/jpeg' })) });
  async function laden() {
    try { const e = await db('readonly', s => s.get('entwurf')); if (e && (e.p || e.auswahl) && !belegt()) { const pdf = await db('readonly', s => s.get('pdf')); if (belegt()) return; S.p = e.p; S.fotos = (e.fotos || []).map(foto); S.auswahl = pdf && e.auswahl || null; S.wunsch = e.wunsch || ''; S.pdf = pdf || null; S.bild = e.bild ? bildAus(e.bild) : null; if (S.p?.art) S.art = S.p.art; else if (S.auswahl) S.art = 'pdf'; } } catch (e) {}
  }
  const bildWeg = () => { if (S.bild) URL.revokeObjectURL(S.bild.url); S.bild = null; };
  function leeren() { S.fotos.forEach(f => URL.revokeObjectURL(f.url)); bildWeg(); pdfZu(); Object.assign(S, { art: 'foto', link: '', text: '', wunsch: '', pdf: null, pdfFehler: '', auswahl: null, wahl: 0, bild: null, fotos: [], name: '', kat: '', p: null, fehler: null, ort: null, weg: false, del: null, orig: true, pruefId: null }); }
  async function allesWeg() { S.lauf?.stop.abort(); S.lauf = null; leeren(); S.stand = null; S.neuerCode = ''; lsDel('kiSaldo'); lsDel('kiCode'); lsDel('kiAn'); await entwurfWeg(); }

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

  /* ---------- PDF-Datei ---------- */
  let pdfOffen = null;
  const pdfZu = () => { const o = pdfOffen; pdfOffen = null; o?.then(d => d.destroy()).catch(() => {}); };
  const pdfDoc = () => pdfOffen ||= loadPdfJs().then(lib => lib.getDocument({ data: new Uint8Array(S.pdf.daten.slice(0)) }).promise);
  async function pdfWaehlen(datei) {
    pdfZu(); S.pdf = null; S.pdfFehler = '';
    const nein = t => { pdfZu(); S.pdf = null; S.pdfFehler = t; pdfFeld(); };
    if (datei.size > MAX_PDF) return nein('Diese PDF-Datei ist größer als 30 MB. Das ist für die KI zu viel.');
    const meins = S.pdf = { name: datei.name, daten: null, seiten: 0, von: 1, bis: 1 };
    pdfFeld();
    try { meins.daten = await datei.arrayBuffer(); if (S.pdf !== meins) return; await loadPdfJs().catch(() => { throw Object.assign(new Error(), { name: 'Laden' }); }); const n = (await pdfDoc()).numPages; if (S.pdf !== meins) return; Object.assign(meins, { seiten: n, bis: Math.min(n, MAX_SEITEN) }); pdfFeld(); }
    catch (e) { if (S.pdf === meins) nein(e?.name === 'PasswordException' ? 'Diese PDF-Datei ist mit einem Passwort geschützt. Die App kann sie nicht öffnen.' : e?.name === 'Laden' ? 'Die PDF-Funktion konnte nicht geladen werden. Bitte die Internetverbindung prüfen, die App neu laden und das PDF noch einmal wählen.' : 'Diese PDF-Datei kann die App nicht lesen.'); }
  }
  const pdfInfo = () => { const d = S.pdf; return S.pdfFehler ? `<span class="hint" role="alert" style="padding:0;color:var(--danger)">${S.pdfFehler}</span>` : !d ? '' : !d.seiten ? '<span class="hint" style="padding:0">PDF wird geöffnet …</span>' : d.seiten <= MAX_SEITEN ? `<span class="hint" style="padding:0">${d.seiten === 1 ? '1 Seite' : d.seiten + ' Seiten'}</span>` : `<span class="hint" style="padding:0">${d.seiten} Seiten. Die KI liest höchstens ${MAX_SEITEN} auf einmal. Auf welchen Seiten steht das Rezept?</span><div class="seiten"><label>von <input data-kis="von" inputmode="numeric" maxlength="4" value="${d.von}"></label><label>bis <input data-kis="bis" inputmode="numeric" maxlength="4" value="${d.bis}"></label></div>`; };
  const pdfFeld = () => { const e = $('#ki-pdf'); if (e) e.innerHTML = pdfInfo(); };
  /** Größtes Foto einer Seite suchen: {f: Anteil der Seite, x, y, w, h in Punkten} oder null. Logos sind zu klein, ganzseitige Bilder sind Scans. */
  async function fotoStelle(s) {
    const { OPS } = await loadPdfJs(), { fnArray, argsArray } = await s.getOperatorList(), v = s.getViewport({ scale: 1 }), ganz = v.width * v.height;
    const mal = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
    const feld = (m, x0, y0, x1, y1) => { const e = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]), X = e.map(q => q[0]), Y = e.map(q => q[1]); return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]; };
    const schnitt = (a, b) => [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])];
    let m = v.transform, rand = [0, 0, v.width, v.height], pfad = null, summe = 0, bestes = null; const stapel = [];
    fnArray.forEach((fn, i) => {
      const a = argsArray[i];
      if (fn === OPS.save || fn === OPS.paintFormXObjectBegin) stapel.push([m, rand]);
      if (fn === OPS.restore || fn === OPS.paintFormXObjectEnd) [m, rand] = stapel.pop() || [m, rand];
      else if (fn === OPS.transform) m = mal(m, a);
      else if (fn === OPS.paintFormXObjectBegin) { if (a[0]) m = mal(m, a[0]); if (a[1]) rand = schnitt(rand, feld(m, ...a[1])); }
      else if (fn === OPS.constructPath) { const q = a[2]; pfad = q && q.every(Number.isFinite) ? feld(m, ...q) : null; }
      else if ((fn === OPS.clip || fn === OPS.eoClip) && pfad) rand = schnitt(rand, pfad);
      else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject) {
        const [x, y, x1, y1] = schnitt(rand, feld(m, 0, 0, 1, 1)), w = x1 - x, h = y1 - y, px = a[1] || a[0]?.width, py = a[2] || a[0]?.height; if (!(w > 0 && h > 0)) return;
        const f = w * h / ganz; summe += f;
        if (px >= 300 && py >= 200 && f > .04 && f < .7 && w / h > .4 && w / h < 2.8 && (!bestes || f > bestes.f)) bestes = { f, x, y, w, h };
      }
    });
    return summe < .85 ? bestes : null;
  }
  /** Diesen Ausschnitt der Seite in guter Größe zeichnen, ohne KI */
  async function fotoAus(s, o) {
    const k = Math.min(1400 / Math.max(o.w, o.h), 6), c = document.createElement('canvas'); c.width = Math.floor(o.w * k); c.height = Math.floor(o.h * k);
    await s.render({ canvasContext: c.getContext('2d'), viewport: s.getViewport({ scale: k, offsetX: -o.x * k, offsetY: -o.y * k }) }).promise;
    const b = await new Promise(f => c.toBlob(f, 'image/jpeg', .85)); c.width = c.height = 0;
    return b ? { typ: 'image/jpeg', daten: base64(await b.arrayBuffer()) } : null;
  }
  /** Seiten als Bilder, damit auch Scans und Handschrift mitkommen. Je mehr Seiten, desto kleiner, zusammen höchstens etwa 4 MB. */
  async function pdfSeiten(von, bis, halt) {
    const d = await pdfDoc(), n = bis - von + 1, grenze = Math.min(1.4e6, 4e6 / n), aus = []; let text = '', bild = null, wert = 0;
    for (let nr = von; nr <= bis; nr++) {
      if (halt()) return null;
      const s = await d.getPage(nr), g = s.getViewport({ scale: 1 }); let b = null;
      for (const max of n > 4 ? [1600, 1300, 1000] : [2000, 1600, 1200]) {
        const vp = s.getViewport({ scale: max / Math.max(g.width, g.height) }), c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
        await s.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
        b = await new Promise(f => c.toBlob(f, 'image/jpeg', .8)); c.width = c.height = 0; // Speicher auf dem iPhone gleich freigeben
        if (b && b.size <= grenze) break;
      }
      if (!b || b.size > 1.45e6) throw new Error('Seite');
      aus.push(await b.arrayBuffer());
      const t = (await s.getTextContent().catch(() => ({ items: [] }))).items.map(i => (i.str || '') + (i.hasEOL ? '\n' : '')).join('').trim();
      if (t) text += `Seite ${nr - von + 1}:\n${t}\n\n`;
      try { const o = await fotoStelle(s), w = o ? o.f * (nr === von ? 1 : .7) : 0; if (w > wert) { const b = await fotoAus(s, o); if (b) { bild = b; wert = w; } } } catch (e) {} // ohne Rezeptbild geht es genauso weiter
      s.cleanup();
    }
    return { bilder: aus, bild, text: new TextEncoder().encode(text).length <= 19000 ? text.trim() : '' };
  }

  /* ---------- Webseite ---------- */
  /** Eingefügtes in eine saubere Adresse verwandeln: auch geteilter Text, ohne Werbekennungen. '' = keine Adresse */
  function adresse(t) {
    t = String(t || '').trim(); const m = t.match(/https?:\/\/\S+/i), roh = m ? m[0].replace(/[).,;]+$/, '') : /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(t) ? 'https://' + t : '';
    try { const u = new URL(roh); for (const k of [...u.searchParams.keys()]) if (/^(utm_.*|fbclid|gclid|mc_cid|mc_eid|igshid)$/i.test(k)) u.searchParams.delete(k); u.hash = ''; return u.hostname.includes('.') ? u.href : ''; } catch (e) { return ''; }
  }
  const seitenname = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };

  /* ---------- Auftrag ---------- */
  const SCHRITTE = { foto: ['Fotos vorbereiten', 'Sicher senden', 'Lesen und auf Lücken prüfen'], pdf: ['PDF-Seiten vorbereiten', 'Sicher senden', 'Lesen und auf Lücken prüfen'], link: ['Adresse vorbereiten', 'Webseite abrufen', 'Lesen und auf Lücken prüfen'], text: ['Text vorbereiten', 'Sicher senden', 'Lesen und auf Lücken prüfen'] };
  function neuMerken() { const n = $('#n-name'), k = $('#n-cat'), w = $('#n-wunsch'); if (w) S.wunsch = w.value; if (n) S.name = n.value.trim(); if (k) S.kat = k.value; }
  /* Gespeichertes Rezept prüfen: hinaus gehen nur diese Angaben, keine Fotos und keine Notizen */
  const pruefDaten = r => {
    const l = a => (a || []).map(t => String(t).trim()).filter(Boolean), z = r.times || {}, n = r.nutrition || {}, W = Object.fromEntries(WERTE.map(([k, lab, u]) => [k, [lab, u]]));
    const nw = (g, t) => n[g] ? t + ': ' + Object.entries(n[g]).filter(([k, v]) => W[k] && v != null).map(([k, v]) => `${W[k][0]} ${komma(v)} ${W[k][1]}`).join(', ') : '';
    return { name: r.name || '', menge: r.serves ? r.serves + ' ' + (r.yieldUnit || 'Personen') : '', zutaten: l(r.ingredients), schritte: l(r.steps),
      zeiten: [['arbeit', 'Arbeitszeit'], ['garen', 'Koch- oder Backzeit'], ['ruhe', 'Ruhezeit']].filter(([k]) => z[k] > 0).map(([k, t]) => `${t} ${z[k]} Minuten`).join(', '), naehrwerte: [nw('g100', 'je 100 g'), nw('port', portWort(r.yieldUnit || 'Personen'))].filter(Boolean).join('; ') };
  };
  const stand = r => JSON.stringify([r.ingredients || [], r.steps || [], r.serves || null, r.yieldUnit || '', r.times || null, r.nutrition || null]);
  const pruefbar = r => an() && (r.ingredients || []).some(t => t.trim()) && (r.steps || []).some(t => t.trim());
  /** „rezept~a“ meint eine Variante: Sie geht als vollständiges Rezept hinaus, zurück kommen nur Nährwerte für sie */
  const rezVon = id => { const [rid, v] = String(id).split('~'), r = view.recipes[rid], x = v && r?.varianten?.find(y => y.id === v); return v ? x ? VAR.mit(r, x) : null : r; };
  const rezAdr = id => '#/rezept/' + encodeURIComponent(String(id).split('~')[0]), ganzId = r => r.vid ? r.id + '~' + r.vid : r.id;
  async function pruefen(id) {
    if (S.lauf || S.speichert) return;
    if (belegt()) { toast(S.p ? 'Bitte zuerst das offene Rezept fertig prüfen' : 'Bitte zuerst die Rezepte aus dem PDF fertig übernehmen'); location.hash = '#/ki'; return; }
    leeren(); // ein angefangener Import wird dafür verworfen
    S.pruefId = id; starten();
  }
  async function starten() {
    if (S.lauf || S.p) return;
    const alt = S.pruefId ? rezVon(S.pruefId) : null;
    if (S.pruefId && !alt) { S.pruefId = null; location.hash = '#/'; return; }
    if (!alt) {
      if (route().v === 'new') { neuMerken(); S.art = { pdf: 'pdf', web: 'link' }[newSrc] || 'foto'; if (S.art === 'link') { S.text = ($('#n-text')?.value || '').trim(); if (S.text) { S.art = 'text'; S.link = adresse($('#n-link')?.value); } } }
      if (S.art === 'foto' && !S.fotos.length) { toast('Bitte zuerst ein Foto wählen'); return; }
      if (S.art === 'link') {
        const e = $('#n-link'); if (e) S.link = adresse(e.value);
        if (!S.link) { toast('Bitte zuerst die Internetadresse oder den Rezepttext einfügen'); e?.focus(); return; }
        if (istCookidoo(S.link)) { toast('Cookidoo-Rezepte bitte oben über „Cookidoo“ anlegen'); return; }
      }
      if (S.art === 'pdf') {
        if (!S.pdf?.seiten) { toast(S.pdf ? 'Das PDF wird noch geöffnet' : 'Bitte zuerst ein PDF auswählen'); return; }
        if ($('#n-raw')?.checked) { toast('Bitte „Nur ablegen“ abwählen oder unten „Ohne KI anlegen“ tippen'); return; }
        const { von, bis, seiten } = S.pdf; if (!(von >= 1 && bis >= von && bis <= seiten)) { toast(`Bitte Seiten zwischen 1 und ${seiten} eintragen`); return; }
        if (bis - von >= MAX_SEITEN) { toast(`Bitte höchstens ${MAX_SEITEN} Seiten auf einmal`); return; }
      }
    }
    const wunsch = alt ? '' : S.wunsch.trim().slice(0, MAX_WUNSCH); // geht im selben Auftrag mit
    const nur = !alt && S.art === 'pdf' && S.auswahl ? S.auswahl[S.wahl] : null; // eines von mehreren Rezepten im PDF
    S.fehler = null;
    const ende = f => { S.fehler = f; };
    if (!code()) ende({ code: 'codefehlt' }); else if (navigator.onLine === false) ende({ code: 'offline' });
    if (S.fehler) { zeige(); return; }
    const lauf = S.lauf = { schritt: 0, stop: new AbortController(), abbruch: false, pruef: !!alt };
    zeige();
    let antwort = null, uhr = null;
    const wach = () => { clearTimeout(uhr); uhr = setTimeout(() => lauf.stop.abort(), STILLE); };
    try {
      let seiten = null, was;
      if (alt) was = { modus: 'gespeichert', rezept: pruefDaten(alt) };
      else if (S.art === 'link') was = { modus: 'import', link: S.link };
      else if (S.art === 'text') was = { modus: 'import', text: S.text };
      else if (S.art === 'pdf') {
        try { seiten = await pdfSeiten(S.pdf.von + (nur ? nur.von - 1 : 0), nur ? S.pdf.von + nur.bis - 1 : S.pdf.bis, () => lauf.abbruch); } catch (e) { antwort = { fehler: 'pdf_seite' }; throw e; }
        if (!seiten) return;
        was = { modus: 'import', art: 'pdf', bilder: seiten.bilder.map(base64), ...(seiten.text ? { text: seiten.text } : {}), ...(nur ? { nur: nur.name } : {}) };
      } else was = { modus: 'import', bilder: S.fotos.map(f => base64(f.daten)) };
      const body = JSON.stringify({ id: crypto.randomUUID(), ...was, ...(wunsch ? { wuensche: wunsch, varianten: true } : {}) });
      lauf.seiten = seiten?.bilder; lauf.bild = seiten?.bild;
      const vorher = alt && stand(alt);
      if (alt) lauf.stand = vorher;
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
    const rez = antwort?.ergebnis?.rezept, pr = antwort?.ergebnis?.pruefung;
    if (alt && pr) {
      const jetzt = rezVon(ganzId(alt)); if (!jetzt || stand(jetzt) !== lauf.stand) S.fehler = { code: 'geaendert', kosten: true };
      else { S.p = jetzt.vid ? nurNaehr(jetzt, pr, lauf.stand) : ausGespeichert(jetzt, pr, lauf.stand); S.orig = false; S.weg = false; S.pruefId = null; await sichern().catch(() => {}); }
    } else if (!alt && antwort?.ergebnis?.auswahl?.length) {
      S.auswahl = antwort.ergebnis.auswahl; S.wahl = 0;
      try { await pdfSichern(); await sichern(); } catch (e) { toast('Die Auswahl konnte nicht zwischengespeichert werden. Bitte die App offen lassen.'); }
    } else if (!alt && rez && (rez.zutaten?.length || rez.schritte?.length)) {
      if (lauf.seiten) { S.fotos.forEach(f => URL.revokeObjectURL(f.url)); S.fotos = lauf.seiten.map(foto); }
      S.p = uebertragen(rez); S.p.art = S.art;
      if (S.art === 'text') { S.p.text = S.text; if (S.link) S.p.quelle = S.link; }
      if (S.art === 'link') { S.p.quelle = adresse(antwort.ergebnis.adresse) || S.link; if (antwort.ergebnis.bild) try { S.bild = bildAus(antwort.ergebnis.bild); } catch (e) { S.bild = null; } }
      if (S.art === 'pdf') { bildWeg(); if (lauf.bild) S.bild = bildAus(lauf.bild); if (nur) { S.p.ausPdf = S.wahl; if (!S.p.name) S.p.name = nur.name; } await pdfSichern().catch(() => {}); }
      S.orig = true; S.ort = null; S.weg = false; S.del = null;
      try { await sichern(); } catch (e) { toast('Bitte gleich prüfen: Der Entwurf konnte nicht zwischengespeichert werden'); }
    } else S.fehler = rez ? { code: 'kein_rezept', kosten: true } : { code: antwort?.fehler || 'abbruch', kosten: !antwort || antwort.kostenMoeglich === true };
    if (inKi()) { render(); window.scrollTo(0, 0); } else { if (!typing()) render(); toast(S.auswahl && !S.p && !S.fehler ? 'Im PDF stehen mehrere Rezepte. Bitte eines wählen.' : S.p ? (alt ? 'Prüfung fertig' : 'Rezept gelesen. Bitte noch prüfen.') : alt ? 'Die Prüfung hat nicht geklappt' : 'Das Auslesen hat nicht geklappt'); }
  }
  function abbrechen() {
    const l = S.lauf; if (!l) return;
    l.abbruch = true; l.stop.abort(); S.lauf = null; zurueck();
    toast(l.schritt ? 'Abgebrochen. Der Auftrag kann trotzdem etwas gekostet haben.' : 'Abgebrochen. Es wurde nichts gesendet.');
  }
  const zeige = () => { if (inKi()) { render(); window.scrollTo(0, 0); } else location.hash = '#/ki'; };
  const zurueck = () => { S.fehler = null; if (S.pruefId) { const id = S.pruefId; S.pruefId = null; location.hash = rezAdr(id); return; } if (S.auswahl) { zeige(); return; } newSrc = { pdf: 'pdf', link: 'web', text: 'web' }[S.art] || 'foto'; location.hash = '#/neu' + (S.kat ? '/' + encodeURIComponent(S.kat) : ''); };

  /* ---------- Ergebnis in die Prüfansicht übertragen ---------- */
  const EINHEIT = [[/^pers|^leute|^esser/i, 'Personen'], [/^portion/i, 'Portionen'], [/^st(ü|ue)ck|^stk/i, 'Stück'], [/^brötchen/i, 'Brötchen'], [/^brote?$/i, 'Brote'], [/^kuchen$/i, 'Kuchen'], [/^bleche?$/i, 'Bleche'], [/^gl(a|ä)s(er)?$/i, 'Gläser'], [/^flaschen?$/i, 'Flaschen']];
  const dp = (t, kopf) => kopf && !/:\s*$/.test(t) ? t + ':' : t;
  /* „1 gestr. TL Salz“ wird „1 TL Salz (gestrichen)“: So erkennen App und GutEssen die Einheit. Nichts geht verloren. */
  const loeffel = t => t.replace(/^((?:\D{0,12}\s)?[\d½¼¾⅓⅔⅛][\d\s.,/½¼¾⅓⅔⅛–-]*)\s*(gestr|geh)(?:\.|ichene[rn]?|äufte[rn]?)\s*(EL|TL|Esslöffel|Teelöffel)\s+(.+)$/i, (_, q, art, u, n) => `${q.trim()} ${/^(EL|ess)/i.test(u) ? 'EL' : 'TL'} ${n} (${/^gestr/i.test(art) ? 'gestrichen' : 'gehäuft'})`);
  /* „1 stick (113 g) Butter“ wird „113 g Butter (1 stick)“: metrische Angabe der Vorlage nach vorn, wie bei den umgerechneten Mengen */
  let fremd; const FREMD = () => fremd ||= new RegExp(`^(${NUM}(?:\\s*[-–]\\s*${NUM})?\\s*(?:cups?|sticks?|fl\\.? ?oz|oz|ounces?|lbs?|pounds?|pints?|quarts?))\\.?\\s*(?:\\(\\s*|/\\s*)((?:etwa |ca\\.? ?)?\\d+(?:[.,]\\d+)?\\s?(?:g|kg|ml|l))\\b\\s*\\)?\\s*(\\S.*)$`, 'i');
  const zoll = t => /\d\s?cm\b/.test(t) ? t : t.replace(/(\d+(?:[.,]\d+)?(?:\s*[x×]\s*\d+(?:[.,]\d+)?){0,2})[\s-]*(?:Zoll|inch(?:es)?)\b/gi, (x, m) => `${x}, etwa ${m.replace(/\d+(?:[.,]\d+)?/g, z => Math.round(z.replace(',', '.') * 2.54))} cm`);
  const zutatText = t => zoll(loeffel(t).replace(FREMD(), '$2 $3 ($1)'));
  function uebertragen(r) {
    r = { ...r, zutaten: r.zutaten.map(z => ({ ...z, text: zutatText(z.text), vorschlaege: (z.vorschlaege || []).map(zutatText) })), schritte: r.schritte.map(z => ({ ...z, text: zoll(z.text), vorschlaege: (z.vorschlaege || []).map(zoll) })), vorschlaege: r.vorschlaege && r.vorschlaege.map(v => !v.text ? v : /^zutat/.test(v.stelle) ? { ...v, text: zutatText(v.text) } : v.stelle === 'schritt' ? { ...v, text: zoll(v.text) } : v) };
    const zeile = (z, i) => ({ t: dp(z.text, z.kopf), alt: dp(z.text, z.kopf), nr: i + 1, grund: z.unsicher ? z.grund || 'Schlecht lesbar' : '', wahl: (z.vorschlaege || []).map(v => dp(v, z.kopf)).filter((v, j, a) => a.indexOf(v) === j), stelle: z.stelle || null, ...(z.angepasst ? { angepasst: true, vorher: z.vorher || '' } : {}) });
    const roh = [r.menge, r.einheit].filter(Boolean).join(' '), eh = r.einheit ? (EINHEIT.find(([re]) => re.test(r.einheit)) || [])[1] : 'Personen', zahl = /^\d{1,2}$/.test(r.menge || '') && +r.menge > 0;
    const passt = zahl && !!eh;
    const zeitenAus = roh => Object.fromEntries(ZEITEN.map(a => { const z = (roh || {})[a]; return [a, z ? { min: z.minuten, vorlage: z.text, orig: !z.unsicher && !z.angepasst, ...(z.angepasst ? { angepasst: true } : {}), grund: z.unsicher ? z.grund || 'Bitte prüfen' : '', wahl: z.auswahl || [] } : { min: null, vorlage: '', orig: false, grund: '', wahl: [] }]; }));
    const zeiten = zeitenAus(r.zeiten), va = (l, nr) => l.map((z, i) => [z, i]).filter(([z]) => (z.variante || 0) === nr).map(([z, i]) => zeile(z, i)), namen = (r.varianten || []).slice(0, 26);
    const varianten = namen.map((name, i) => { const s = va(r.schritte, i + 1), z = r.variantenZeiten?.[i]; return { id: 'abcdefghijklmnopqrstuvwxyz'[i], name: String(name).replace(/^var(iante|\.)?\s*[a-z]\b\s*[:–-]*\s*/i, '').trim(), zutaten: va(r.zutaten, i + 1), schritte: s.length ? s : null, zeiten: z ? zeitenAus(z) : null }; });
    return { id: uid(), sprache: r.sprache || '', name: S.name || r.name || '', kat: S.kat, menge: passt ? r.menge : '', einheit: eh || 'Personen', mengeVorlage: passt ? '' : roh, quelle: r.quelle || '', zeiten,
      notizen: [...(r.hinweise || []), ...(roh && !passt ? ['Menge laut Vorlage: ' + roh] : [])].join('\n'), zutaten: va(r.zutaten, 0), schritte: va(r.schritte, 0), ...(varianten.length ? { varianten } : {}), nw: r.naehrwerte || null, vor: r.vorschlaege ? vorAus(r.vorschlaege) : null, ...(r.wuensche ? { wuensche: r.wuensche, entfallen: r.entfallen || [], mengeVorher: r.mengeVorher || '' } : {}), st: {}, hand: { g100: {}, portion: {} }, hoch: [] };
  }
  const ZEITWORT = { arbeit: 'Arbeitszeit', garen: 'Koch- oder Backzeit', ruhe: 'Ruhezeit' };
  const vorAus = l => (l || []).map((v, i) => ({ ...v, id: 'v' + i, st: '' }));
  /** Gespeichertes Rezept als Prüfentwurf. Die Zeilen bleiben Zeichen für Zeichen, wie sie sind. */
  function ausGespeichert(r, e, st) {
    let nr = 0; const zeilen = l => { nr = 0; return (l || []).map(t => ({ t, alt: t, nr: t.trim() ? ++nr : 0, grund: '', wahl: [], stelle: null })); }, z = r.times || {};
    return { id: r.id, gesp: st, name: r.name || '', menge: r.serves ? String(r.serves) : '', einheit: r.yieldUnit || 'Personen', zutaten: zeilen(r.ingredients), schritte: zeilen(r.steps),
      zeiten: Object.fromEntries(ZEITEN.map(a => [a, { min: z[a] || null, vorlage: '', orig: false, grund: '', wahl: [] }])), nw: e.naehrwerte || null, altNw: r.nutrition ? clone(r.nutrition) : null, vor: vorAus(e.vorschlaege), st: {}, hand: { g100: {}, portion: {} }, hoch: [] };
  }
  /** Variante: nur die Nährwerte, keine Vorschläge zu Zutaten und Schritten. Werte, die nicht mehr passen, zählen nicht als Bestand. */
  function nurNaehr(m, e, st) {
    const v = view.recipes[m.id].varianten.find(x => x.id === m.vid), p = ausGespeichert(m, { ...e, vorschlaege: [] }, st);
    p.vid = m.vid; p.name = m.name + ' – ' + m.vlabel; if (!VAR.gilt(view.recipes[m.id], v)) p.altNw = null; else if (p.altNw) delete p.altNw.src;
    p.st.nw = 'ja'; return p;
  }
  const unklar = x => !!x.grund && !x.ok;
  /** Gesamtzeit der Vorlage kürzer als eine einzelne Zeit: nachfragen statt stillschweigend speichern. Kostet nichts. */
  function zeitenAbgleich(p) {
    const g = p.zeiten.gesamt, [a, lang] = ['arbeit', 'garen', 'ruhe'].filter(x => !unklar(p.zeiten[x])).map(x => [x, p.zeiten[x].min || 0]).sort((x, y) => y[1] - x[1])[0] || ['', 0], k = g.min && lang > g.min ? a + lang + '/' + g.min : '';
    if (k === (g.konflikt || '')) return;
    Object.assign(g, k ? { konflikt: k, ok: false, wahl: [], grund: `Passt nicht zusammen: ${ZEITWORT[a]} ${lang} Minuten, Gesamt aber nur ${g.min} Minuten.` } : { konflikt: '', grund: '' });
  }
  /* Import mit Varianten: p.varianten = [{ id, name, zutaten, schritte|null, zeiten|null }]. Zeilennummern laufen über alle Zutaten durch, deshalb passen die Nährwerte der KI ohne Umrechnen. */
  const vl = p => p.varianten || [];
  const alleZeilen = (p, art) => [...p[art], ...vl(p).flatMap(v => v[art] || [])];
  /** Diese Variante als vollständiges Rezept. Die Zeilen sind dieselben Objekte, Änderungen wirken überall. */
  const teil = (p, v) => ({ ...p, varianten: undefined, zutaten: [...p.zutaten, ...v.zutaten], schritte: v.schritte || p.schritte, zeiten: v.zeiten || p.zeiten, hand: { g100: {}, portion: {} } });
  const wo = (d, p = S.p) => d.v ? vl(p).find(v => v.id === d.v) : p;
  const offen = () => { if (!S.p) return 0; if (!S.p.gesp) zeitenAbgleich(S.p); return [...alleZeilen(S.p, 'zutaten'), ...alleZeilen(S.p, 'schritte'), ...[S.p, ...vl(S.p)].flatMap(x => x.zeiten ? ZEITEN.map(a => x.zeiten[a]) : [])].filter(unklar).length; };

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
    let gramm = null, zeile = null;
    if (nw) {
      const zeilen = [];
      p.zutaten.forEach((x, i) => {
        if (!x.t.trim() || x.egal || ingSplit(x.t).head) return;
        if (x.neu) { // übernommener Vorschlag: Gewicht und Werte kamen schon mit
          const n = x.neu, gl = x.t === n.t || gleicheZutat(ingSplit(n.t).n || '', ingSplit(x.t).n || '');
          if (!n.gramm && gl) return;
          const g = gl && n.je100 ? x.g || gewicht(n.t, x.t, n.gramm) : null;
          if (g > 0 && g <= 20000) zeilen.push({ gramm: g, art: 'schaetzung', je100: n.je100 }); else luecken.push({ i, name: ingSplit(x.t).n || x.t, frage: gl && !!n.je100 });
          return;
        }
        const z = nw.zeilen.find(y => y.zeile === x.nr), f = nw.fehlt.find(y => y.zeile === x.nr), quelle = z || f, war = quelle || nw.offen.includes(x.nr);
        const gleich = x.nr && (x.t === x.alt || gleicheZutat(ingSplit(x.alt).n || '', ingSplit(x.t).n || ''));
        if (x.nr && !war && gleich) return; // Gewürze und Ähnliches zählen nicht mit
        const g = quelle && gleich ? x.g || gewicht(x.alt, x.t, z ? z.gramm : null) : null;
        if (g > 0 && g <= 20000) zeilen.push({ gramm: g, art: z ? z.art : 'angabe', je100: quelle.je100 });
        else luecken.push({ i, name: ingSplit(x.t).n || x.t, frage: !!quelle && gleich });
      });
      zeile = zeilen[0] || null;
      if (zeilen.length && !luecken.length) {
        const roh = zeilen.reduce((s, z) => s + z.gramm, 0), weg = roh * nw.verlust / 100, sum = Object.fromEntries(K.map(k => [k, zeilen.reduce((s, z) => s + z.gramm * z.je100[k] / 100, 0)]));
        const salz = p.einzeln ? { fest: 0, rest: 0 } : salzTeile(p); sum.s += salz.fest + salz.rest; sum.w = Math.max(0, sum.w - weg); gramm = Math.round(roh - weg);
        const grob = !zeilen.every(z => z.art === 'angabe') || nw.verlust > 0;
        const satz = (ziel, teiler) => K.forEach(k => { if (k !== 's' || !salz.unklar) je[ziel][k] = k === 's' && salz.ca ? { wert: salzRund(sum.s / teiler), h: 's', ca: 1 } : { wert: rund(k, sum[k] / teiler, grob), h: grob ? 's' : 'b' }; });
        satz('g100', (roh - weg) / 100); if (port) satz('portion', port);
      }
      const klar = p.st?.konf === 'ja' ? [] : nw.original.filter(o => o.wert !== null && o.bezug !== 'unklar' && !(o.bezug === 'portion' && !jeStueck(p.einheit))), KJ = 4.184;
      for (const o of klar) if (o.naehrwert === 'kj' && o.bezug !== 'gesamt') je[o.bezug].kcal = { wert: Math.round(o.wert / KJ), h: 'b' };
      if (port) for (const o of klar) if (o.bezug === 'gesamt') { const k = o.naehrwert === 'kj' ? 'kcal' : o.naehrwert; je.portion[k] = { wert: rund(o.naehrwert, o.wert / port / (o.naehrwert === 'kj' ? KJ : 1)), h: 'b' }; }
      for (const o of klar) if (o.naehrwert !== 'kj' && o.bezug !== 'gesamt') je[o.bezug][o.naehrwert] = { wert: o.wert, h: 'o' };
    }
    for (const b of ['g100', 'portion']) for (const k of K) if (k in p.hand[b]) { if (p.hand[b][k] === null) delete je[b][k]; else je[b][k] = { wert: p.hand[b][k], h: 'h' }; }
    return p.gesp ? mitBisher(p, { je, luecken, gramm, port }) : { je, luecken, gramm, port, ...(p.einzeln ? { zeile } : {}) };
  }
  /* Salz ohne Menge: Der KI-Dienst nennt eine übliche Menge für das ganze Rezept (nw.salzGramm). Steht inzwischen eine Menge da, gilt diese. ca = nur ungefähr, Anzeige mit „~“ */
  const SALZIG = /salz|brühe|sojaso|fond/i, NURSALZ = /salz( |,|\(|$)/i, salzRund = x => x >= 10 ? Math.round(x) : x >= 0.1 ? Math.round(x * 10) / 10 : Math.round(x * 100) / 100;
  const SALZMASS = { TL: 6, EL: 18, Prise: 0.4, Prisen: 0.4 };
  /** „1 TL Salz“ in Gramm, 0 bei allem anderen, auch bei Salz fürs Kochwasser */
  function salzMenge(t) {
    const a = ingSplit(t), m = mengeVon(a.q || ''), n = a.n || '';
    return m > 0 && /^(\S+ )?\S*salz( |,|\(|$)/i.test(n) && !/ und |pfeffer|hirschhorn|wasser|lake/i.test(n) ? m * (GEWICHT[a.u] || SALZMASS[a.u] || 0) : 0;
  }
  /** Salz, das in den gezählten Zutaten noch fehlt: fest = steht als Menge da, rest = geschätzt, offen = Zeilen ohne Menge */
  function salzTeile(p) {
    const nw = p.nw, x = { fest: 0, rest: 0, ca: false, offen: false }; let da = 0;
    for (const z of p.zutaten) {
      if (!z.t.trim() || z.egal || !SALZIG.test(z.t)) continue;
      if (z.neu ? z.neu.gramm > 0 : nw.zeilen.some(y => y.zeile === z.nr)) { if (z.neu && NURSALZ.test(z.t)) da += z.neu.gramm; continue; }
      const g = salzMenge(z.t); if (g) { x.fest += g; if (!GEWICHT[ingSplit(z.t).u]) x.ca = true; } else x.offen = true;
    }
    da += x.fest; x.unklar = !!nw.salzOffen && x.offen && !da && !(nw.salzGramm > 0);
    if (nw.salzGramm > 0 && (x.offen || (!nw.salzOffen && !da))) x.rest = Math.max(0, nw.salzGramm - da);
    if (x.rest) x.ca = true;
    return x;
  }
  const salzOffen = p => !!p.nw && salzTeile(p).unklar;
  /* Gespeichertes Rezept: Bisherige Werte gelten weiter, bis sich etwas ändert. Originale und eigene Werte bleiben immer stehen. */
  const nwGeaendert = p => p.vor.some(v => v.st === 'ja' && (v.stelle.startsWith('zutat') || v.stelle === 'menge'));
  const nwAktiv = p => p.st.nw === 'ja' || p.st.konf === 'ja' || (!!p.altNw?.src && nwGeaendert(p));
  function mitBisher(p, e) {
    const a = p.altNw || {}, je = { g100: {}, portion: {} }, neu = nwAktiv(p) && Object.values(e.je).some(b => Object.keys(b).length);
    for (const [b, z] of [['g100', 'g100'], ['portion', 'port']]) for (const [k] of WERTE) {
      const leer = !Object.keys(e.je[b]).length; // nichts Neues berechenbar: Bisheriges nicht verlieren
      const v = a[z]?.[k], h = a.src?.[z]?.[k] || (p.altNw?.src ? '' : 'x'), fest = h === 'h' || h === 'o' && p.st.konf !== 'ja';
      if (v != null && (!neu || fest || leer)) je[b][k] = { wert: v, h, ...(k === 's' && h === 's' && a.sg ? { ca: 1 } : {}) }; else if (neu && e.je[b][k]) je[b][k] = e.je[b][k];
    }
    const salz = !neu && p.st.salz === 'ja' ? fehltSalz(p, e.je) : []; for (const [b] of salz) je[b].s = e.je[b].s;
    return { ...e, je, roh: e.je, neu, salz };
  }
  /** Schon berechnete Nährwerte, denen nur das Salz fehlt: [Bezug in der Rechnung, Bezug im Rezept] */
  const fehltSalz = (p, je) => p.altNw?.src ? [['g100', 'g100'], ['portion', 'port']].filter(([b, z]) => p.altNw[z]?.kcal != null && p.altNw[z].s == null && je[b].s) : [];
  const mitCa = c => (c.ca ? '~ ' : '') + komma(c.wert);
  const wieViele = n => { const z = WERTE.filter(([k]) => n.g100?.[k] != null || n.port?.[k] != null).length; return z < 8 ? 'nur ' + (['', 'ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben'][z]) : 'acht'; };
  /** Bisher und neu nebeneinander, schon vor dem Übernehmen */
  function vergleich(p) {
    const a = p.altNw, e = rechne({ ...p, gesp: false }), [b, q, kopf] = a?.port && Object.keys(e.je.portion).length ? ['port', 'portion', portWort(p.einheit)] : ['g100', 'g100', 'je 100 g'];
    return a ? `<table class="vgl"><thead><tr><th>${esc(kopf)}</th><th>bisher</th><th>neu</th></tr></thead><tbody>${WERTE.map(([k, l, u]) => [l, a[b]?.[k] == null ? null : mitCa({ wert: a[b][k], ca: k === 's' && a.sg && a.src?.[b]?.s === 's' }), e.je[q][k] ? mitCa(e.je[q][k]) : k === 's' ? 'unbekannt' : null, u]).filter(x => x[1] != null || x[2] != null).map(([l, x, y, u]) => `<tr><th>${l}</th>${[x, y].map(z => `<td>${z == null ? '–' : z === 'unbekannt' ? z : z + ' ' + u}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '';
  }
  /* Vorschläge, die die App selbst ausrechnet, ohne KI */
  function eigene(p) {
    if (vl(p).length) return []; // gerechnet wird dort je Variante
    const l = [], e = p.gesp ? mitBisher(p, rechne({ ...p, gesp: false })) : null, roh = e ? e.roh : rechne({ ...p, st: { konf: 'ja' }, hand: { g100: {}, portion: {} } }).je, da = Object.keys(roh.g100).length > 0;
    if (da) for (const [b, z] of [['portion', 'port'], ['g100', 'g100']]) { // Originalwert weit weg von den Zutaten?
      const ist = p.gesp ? (p.altNw?.src?.[z]?.kcal === 'o' ? p.altNw[z].kcal : null) : p.nw?.original.filter(o => o.bezug === b && o.wert > 0 && ['kcal', 'kj'].includes(o.naehrwert)).map(o => o.naehrwert === 'kj' ? Math.round(o.wert / 4.184) : o.wert)[0], soll = roh[b].kcal?.wert;
      if (ist > 0 && soll > 0 && (ist > soll * 1.4 || ist < soll / 1.4)) { l.push({ id: 'konf', stelle: 'nw', titel: 'Nährwerte passen nicht zu den Zutaten', grund: `In der Vorlage stehen ${komma(ist)} kcal ${b === 'g100' ? 'je 100 g' : portWort(p.einheit)}. Aus den Zutaten ergeben sich etwa ${komma(soll)} kcal.`, text: 'Werte aus den Zutaten nehmen', herkunft: roh[b].kcal.h === 'b' ? 'berechnet' : 'schaetzung', st: p.st.konf || '' }); break; }
    }
    if (p.gesp && da && !p.altNw?.src) l.push({ id: 'nw', stelle: 'nw', titel: p.altNw ? 'Nährwerte neu berechnen?' : 'Nährwerte fehlen', grund: p.altNw ? `Bisher stehen im Rezept ${wieViele(p.altNw)} ungefähre Werte. Hier sind sie mit allen fehlenden neu aus den Zutaten geschätzt. Hast du die bisherigen selbst eingetragen, wähle „Weglassen“.` : 'Aus Zutaten und Mengen lassen sie sich schätzen.', text: 'Nährwerte aus den Zutaten', herkunft: Object.values(roh.g100).some(c => c.h === 's') ? 'schaetzung' : 'berechnet', st: p.st.nw || '' });
    const fs = p.gesp && !nwAktiv(p) ? fehltSalz(p, roh) : [];
    if (fs.length) { const [b] = fs.at(-1), c = roh[b].s; l.push({ id: 'salz', stelle: 'nw', titel: 'Salz fehlt bei den Nährwerten', grund: (c.ca ? 'Im Rezept steht keine genaue Menge. Das ist ein üblicher Wert für so ein Gericht.' : 'Es lässt sich aus den Zutaten berechnen.') + ' Die anderen Nährwerte und deine Zutaten bleiben, wie sie sind.', text: `Salz ${mitCa(c)} g ${b === 'g100' ? 'je 100 g' : portWort(p.einheit)}`, herkunft: c.h === 's' ? 'schaetzung' : 'berechnet', st: p.st.salz || '' }); }
    return l;
  }
  const alleVor = p => [...(p.vor || []), ...(p.vor ? eigene(p) : [])];
  const nichtGerechnet = (p, e) => Object.values(e.je).some(b => Object.values(b).some(c => c.h === 'b' || c.h === 's')) ? (p.vor || []).filter(v => v.stelle === 'zutat_neu' && v.gramm > 0 && v.st !== 'ja').map(v => ingSplit(v.text).n || v.text) : [];

  function vorJa(v) {
    const p = S.p, t = v.text.trim();
    if (v.stelle === 'nw') { p.st[v.id] = 'ja'; return true; }
    if (v.stelle === 'zeit') { const x = p.zeiten[v.zeitart]; if (!(v.minuten > 0)) { toast('Bitte die Minuten als Zahl eintragen'); return false; } v.vorher = clone(x); Object.assign(x, { min: Math.min(v.minuten, 20000), orig: false, grund: '', ok: true }); }
    else if (v.stelle === 'menge') {
      const m = t.match(/^(\d{1,2})\s+(\S+)$/), eh = m && +m[1] > 0 && (MENGE.find(u => u.toLowerCase() === m[2].toLowerCase()) || (EINHEIT.find(([re]) => re.test(m[2])) || [])[1]);
      if (!eh) { toast('Bitte so schreiben: 8 Stück'); return false; }
      v.vorher = { menge: p.menge, einheit: p.einheit }; p.menge = m[1]; p.einheit = eh; v.text = m[1] + ' ' + eh;
    } else {
      if (!t) { toast('Das Feld ist leer'); return false; }
      const art = v.stelle === 'schritt' ? 'schritte' : 'zutaten', l = [p, ...vl(p)].map(x => x[art]).find(l => l && v.zeile && l.some(y => y.nr === v.zeile)) || p[art], neu = v.stelle === 'schritt' ? undefined : { t: v.orig || t, gramm: v.gramm, je100: v.je100 };
      let x = v.stelle === 'zutat_neu' ? null : l.find(y => y.nr === v.zeile);
      if (x) { v.vorher = { t: x.t, grund: x.grund, ok: x.ok, neu: x.neu, g: x.g, egal: x.egal }; Object.assign(x, { t, ok: true, grund: '', neu, vid: v.id }); delete x.g; delete x.egal; }
      else { const i = l.findIndex(y => y.nr === v.zeile && v.zeile); v.vorher = null; x = { t, alt: t, nr: 0, grund: '', wahl: [], stelle: null, neu, vid: v.id }; if (i >= 0) { let j = i + 1; while (l[j]?.vid && !l[j].nr) j++; l.splice(j, 0, x); } else l.push(x); }
    }
    v.st = 'ja'; return true;
  }
  function vorZurueck(v) {
    const p = S.p;
    if (v.stelle === 'nw') { delete p.st[v.id]; return; }
    if (v.st === 'ja') {
      if (v.stelle === 'zeit') p.zeiten[v.zeitart] = v.vorher;
      else if (v.stelle === 'menge') Object.assign(p, v.vorher);
      else { const art = v.stelle === 'schritt' ? 'schritte' : 'zutaten', l = [p, ...vl(p)].map(x => x[art]).find(l => l && l.some(y => y.vid === v.id)) || [], i = l.findIndex(y => y.vid === v.id); if (i >= 0) { if (v.vorher) { delete l[i].vid; Object.assign(l[i], v.vorher); } else l.splice(i, 1); } }
    }
    v.st = ''; delete v.vorher;
  }
  /** Was übernommen wurde, mit Herkunft: steht später klein beim Rezept */
  const protokoll = p => alleVor(p).filter(v => v.st === 'ja' && (v.stelle === 'nw' || (v.stelle === 'zeit' ? p.zeiten[v.zeitart].min === v.minuten : v.stelle === 'menge' ? p.menge + ' ' + p.einheit === v.text : alleZeilen(p, v.stelle === 'schritt' ? 'schritte' : 'zutaten').some(x => x.vid === v.id && x.t.trim())))).map(v => ({ t: v.stelle === 'schritt' ? 'Schritt ' + v.zeile + ' geändert' : v.stelle === 'zeit' ? `${ZEITWORT[v.zeitart]}: ${v.minuten} Minuten` : v.stelle === 'nw' ? v.text : v.stelle === 'menge' ? 'Menge: ' + v.text : (alleZeilen(p, 'zutaten').find(x => x.vid === v.id)?.t || v.text).trim(), h: v.herkunft, ...(vonDir(p, v) ? { g: 1 } : {}), ...(v.bisher ? { vor: v.bisher } : {}) }));
  /** Umgesetzte Wünsche: nur der Wunsch selbst, keine Rezeptangaben, die später veralten */
  const wunschListe = p => (p.wuensche || []).filter(w => w.status !== 'nicht').map(w => ({ t: 'Wunsch: ' + w.wunsch + (w.status === 'teilweise' ? ' (nur teilweise umgesetzt)' : ''), h: 'wunsch' }));
  const vonDir = (p, v) => v.g || (v.stelle !== 'nw' && v.stelle !== 'zeit' && (v.orig || v.text).trim() !== (v.stelle.startsWith('zutat') ? alleZeilen(p, 'zutaten').find(x => x.vid === v.id)?.t || '' : v.text).trim());
  const komma = x => String(x).replace('.', ',');
  const portWort = e => 'je ' + (MENGE1[e] || e || 'Portion').replace(/^Person$/, 'Portion');
  const zelle = (e, b, k) => e.je[b][k];
  const lueckenHtml = (e, v = '') => e.luecken.length ? `<div class="kiluecken"><p>Keine berechneten Werte, solange bei ${e.luecken.length === 1 ? 'dieser Zutat' : 'diesen Zutaten'} das Gewicht fehlt:</p>${e.luecken.map(l => `<div class="kiluecke"><span>${esc(l.name)}</span>${l.frage ? `<input inputmode="decimal" data-kig="${l.i}" data-v="${v}" placeholder="Gramm" aria-label="Gewicht von ${esc(l.name)} in Gramm">` : ''}<button class="textbtn small" data-ki="egal" data-i="${l.i}" data-v="${v}">Nicht mitrechnen</button></div>`).join('')}</div>` : '';
  const hinweisNw = (p, e) => {
    const n = p.nw, x = [];
    if (n?.originalWeg) x.push('Die Nährwerte der Vorlage gelten nach deinen Wünschen nicht mehr. Hier zählt nur, was jetzt in den Zutaten steht.');
    if (n?.original.some(o => o.unsicher)) x.push('Nicht eindeutig in der Vorlage: ' + n.original.filter(o => o.unsicher).map(o => '„' + o.text + '“').join(', ') + '.');
    if (n && salzOffen(p) && !e.je.g100.s) x.push('Salz bleibt leer, weil die Menge nicht genau angegeben ist.');
    if (Object.values(e.je).some(b => b.s?.ca)) x.push('Salz ist nur geschätzt, weil keine genaue Menge dasteht.');
    if (n && !e.port && !p.gesp) x.push('Für Werte je Portion oben die Menge eintragen.');
    if (!n) x.push('Zu diesem Rezept gibt es keine Nährwerte. Du kannst eigene eintragen.');
    const zw = nichtGerechnet(p, e);
    if (p.gesp && !e.neu && nwGeaendert(p) && p.altNw) x.push('Die bisherigen Nährwerte bleiben stehen und passen vielleicht nicht mehr ganz.');
    if (p.gesp && e.neu && Object.values(e.je.portion).some(c => c.h === 'o' || c.h === 'h') && p.vor.some(v => v.stelle === 'menge' && v.st === 'ja')) x.push('Die Menge wurde geändert. Bitte die Originalwerte und eigenen Werte je Portion prüfen.');
    return (zw.length ? `<span class="zuwenig">${esc(zuWenigText(zw))}</span>` : '') + x.map(esc).join('<br>');
  };
  const zelleFest = (p, e, b, k) => { const c = zelle(e, b, k), a = p.altNw?.[b === 'g100' ? 'g100' : 'port']?.[k]; return `<td>${c ? mitCa(c) : '–'}<small>${[c && HERKUNFT[c.h], e.neu && a != null && c?.wert !== a ? 'bisher ' + komma(a) : ''].filter(Boolean).join(', ')}</small></td>`; };
  /** Nährwerte einer Variante in der Prüfansicht: nur ansehen, ändern geht danach im Bearbeiten */
  function naehrVar(p, v) {
    const q = teil(p, v), e = rechne(q), z = b => k => { const c = zelle(e, b, k); return `<td>${c ? mitCa(c) : '–'}<small>${c ? HERKUNFT[c.h] : ''}</small></td>`; }, g = z('g100'), po = z('portion');
    return `<div class="card naehr kinaehr fest"><table><thead><tr><th></th><th>je 100 g</th><th>${esc(portWort(p.einheit))}</th></tr></thead><tbody>${WERTE.map(([k, l, u]) => `<tr><th>${l} <span class="hint">${u}</span></th>${g(k)}${po(k)}</tr>`).join('')}</tbody></table>${lueckenHtml(e, v.id)}<div class="hint">${hinweisNw(q, e)}</div></div>`;
  }
  function naehrPruef(p) {
    if (p.gesp) { const e = rechne(p); if (!Object.values(e.je).some(b => Object.keys(b).length) && !e.luecken.length) return '<div class="card"><div class="empty">Keine Nährwerte</div></div>';
      return `<div class="card naehr kinaehr fest"><table><thead><tr><th></th><th>je 100 g</th><th>${esc(portWort(p.einheit))}</th></tr></thead><tbody>${WERTE.map(([k, l, u]) => `<tr><th>${l} <span class="hint">${u}</span></th>${zelleFest(p, e, 'g100', k)}${zelleFest(p, e, 'portion', k)}</tr>`).join('')}</tbody></table><div id="p-luecken">${nwAktiv(p) || !p.altNw ? lueckenHtml(e) : ''}</div><div class="hint" id="p-nwhint">${hinweisNw(p, e)}</div></div>`; }
    const e = rechne(p), feld = (b, k, lab) => { const c = zelle(e, b, k); return `<td><input data-kin="${b}.${k}" inputmode="decimal" value="${c ? komma(c.wert) : ''}" aria-label="${lab} ${b === 'g100' ? 'je 100 g' : portWort(p.einheit)}"><small>${c ? HERKUNFT[c.h] : ''}</small></td>`; };
    return `<div class="card naehr naehredit kinaehr"><table><thead><tr><th></th><th>je 100 g</th><th id="p-portwort">${esc(portWort(p.einheit))}</th></tr></thead><tbody>${WERTE.map(([k, l, u]) => `<tr><th>${l} <span class="hint">${u}</span></th>${feld('g100', k, l)}${feld('portion', k, l)}</tr>`).join('')}</tbody></table>
      <div id="p-luecken">${lueckenHtml(e)}</div><div class="hint" id="p-nwhint">${hinweisNw(p, e)}</div></div>`;
  }
  function naehrNeu() { // nur Zahlen austauschen, damit Tippen und Antippen nicht gestört werden
    const p = S.p; if (vl(p).length) { document.querySelectorAll('[data-vnw]').forEach(b => { if (!b.contains(document.activeElement)) b.innerHTML = naehrVar(p, wo({ v: b.dataset.vnw })); }); return; }
    if (!$('#p-luecken')) return;
    if (p.gesp) { const s = $('.kinaehr'); if (s) s.outerHTML = naehrPruef(p); const v = $('#p-vor'); if (v) { v.innerHTML = vorHtml(p); autosize(v); } return; }
    const e = rechne(p); if (eigene(p).map(v => v.id + v.grund).join() !== S.eig) { const v = $('#p-vor'); if (v && !v.contains(document.activeElement)) { v.innerHTML = vorHtml(p); autosize(v); } }
    document.querySelectorAll('[data-kin]').forEach(i => { const [b, k] = i.dataset.kin.split('.'), c = zelle(e, b, k); if (i !== document.activeElement) i.value = c ? komma(c.wert) : ''; i.nextElementSibling.textContent = c ? HERKUNFT[c.h] : ''; });
    $('#p-portwort').textContent = portWort(p.einheit); $('#p-nwhint').innerHTML = hinweisNw(p, e);
    const h = lueckenHtml(e), box = $('#p-luecken'); if (box.dataset.h !== h && !box.contains(document.activeElement)) { box.innerHTML = h; box.dataset.h = h; }
  }
  function naehrSpeichern(p) {
    const e = rechne(p), n = { src: {} };
    for (const [b, ziel] of [['g100', 'g100'], ['portion', 'port']]) { const l = Object.entries(e.je[b]); if (l.length) { n[ziel] = Object.fromEntries(l.map(([k, c]) => [k, c.wert])); n.src[ziel] = Object.fromEntries(l.filter(([, c]) => HERKUNFT[c.h]).map(([k, c]) => [k, c.h])); } }
    if (!n.g100 && !n.port) return null;
    if (Object.values(e.je).some(b => b.s?.ca)) n.sg = 1;
    const zw = nichtGerechnet(p, e); if (zw.length) n.ohne = zw;
    if (n.port && e.gramm && e.port && ['Stück', 'Brötchen', 'Brote'].includes(p.einheit)) n.gPort = Math.round(e.gramm / e.port);
    return n;
  }

  /* ---------- Nach dem Speichern: Nährwerte und „Mit KI ergänzt“ ziehen bei Änderungen mit, ohne KI ---------- */
  /** Gewicht und Werte je Zutatenzeile, wie sie beim Speichern galten. null = nichts Gerechnetes da */
  function basisAus(p, n) {
    if (!p.nw || !gerechnet(n)) return null;
    const zeilen = []; let ok = true;
    p.zutaten.forEach(x => {
      const t = x.t.trim(); if (!t || ingSplit(t).head) return;
      const e = rechne({ ...p, gesp: false, zutaten: [x], einzeln: true }); if (e.luecken.length) ok = false;
      zeilen.push(e.zeile ? { t, g: Math.round(e.zeile.gramm * 10) / 10, a: e.zeile.art, w: WERTE.map(([k]) => e.zeile.je100[k]) } : { t });
    });
    if (!ok || !zeilen.some(z => z.w)) return null;
    const orig = p.st.konf === 'ja' ? [] : p.nw.original.map(({ naehrwert, wert, bezug }) => ({ naehrwert, wert, bezug }));
    const sz = salzTeile(p);
    return { zeilen, verlust: p.nw.verlust, ...(sz.rest ? { salz: Math.round((sz.rest + sz.fest) * 100) / 100, ...(sz.offen && p.nw.salzOffen ? { salzOffen: 1 } : {}) } : {}), ...(orig.length ? { original: orig } : {}), ...(n.ohne ? { ohne: n.ohne } : {}) };
  }
  const gerechnet = n => ['g100', 'port'].some(b => Object.entries(n?.src?.[b] || {}).some(([k, h]) => (h === 'b' || h === 's') && n[b]?.[k] != null));
  /** Neue Zeilen den alten zuordnen: erst gleicher Text, dann gleicher Name, dann ähnlicher Name. Ergebnis je neuer Zeile: Nummer der alten oder -1 */
  function zuordnen(alt, neu) {
    const z = neu.map(() => -1), frei = new Set(alt.keys()), name = t => norm(ingSplit(t).n || t);
    for (const passt of [(a, b) => a === b, (a, b) => name(a) === name(b), (a, b) => gleicheZutat(name(a), name(b))]) neu.forEach((t, i) => { if (z[i] >= 0) return; for (const j of frei) if (passt(alt[j], t)) { z[i] = j; frei.delete(j); break; } });
    return z;
  }
  /** Zusätzliche Felder zu einer Änderung im Bearbeiten. Originale und eigene Werte bleiben stehen. */
  function nachziehen(r, patch) {
    const neu = {}, da = f => f in patch, wert = f => da(f) ? patch[f] : r[f], zutaten = (wert('ingredients') || []).filter(t => t.trim());
    if (!r || da('ki') || da('nutrition') || !['ingredients', 'serves', 'yieldUnit', 'times'].some(da)) return neu;
    const nb = r.nwBasis;
    if (nb && gerechnet(r.nutrition) && (da('ingredients') || da('serves') || da('yieldUnit'))) {
      const l = zutaten.filter(t => !ingSplit(t).head), zu = zuordnen(nb.zeilen.map(z => z.t), l), fremd = [];
      const zeilen = [], zs = [];
      l.forEach((t, i) => { const b = nb.zeilen[zu[i]]; if (b ? !b.w : salzMenge(t)) { zs.push({ t, alt: t, nr: zs.length + 1 }); return; } if (!b) { fremd.push(ingSplit(t).n || t); return; } const g = gewicht(b.t, t, b.g); if (!(g > 0 && g <= 20000)) { fremd.push(ingSplit(t).n || t); return; } zeilen.push({ zeile: zs.length + 1, gramm: g, art: b.a, je100: Object.fromEntries(WERTE.map(([k], j) => [k, b.w[j]])) }); zs.push({ t, alt: t, nr: zs.length + 1 }); });
      const serves = wert('serves'), p = { nw: { zeilen, fehlt: [], offen: [], original: nb.original || [], verlust: nb.verlust, ...(nb.salz ? { salzGramm: nb.salz * zeilen.reduce((s, z) => s + z.gramm, 0) / nb.zeilen.reduce((s, z) => s + (z.g || 0), 0), salzOffen: !!nb.salzOffen } : {}) }, zutaten: zs, menge: String(serves || ''), einheit: wert('yieldUnit') || 'Personen', st: {}, hand: { g100: {}, portion: {} }, vor: [] };
      const e = zeilen.length ? rechne(p) : null, salzNeu = l.some(t => salzMenge(t) && !(r.ingredients || []).includes(t)); // jetzt mit Menge: Salz ist nicht mehr unbekannt
      if (e) {
        const n = clone(r.nutrition);
        for (const [b, q] of [['g100', 'g100'], ['port', 'portion']]) {
          if (b === 'port' && !n.port && serves && !r.serves) { n.port = {}; n.src.port = {}; for (const k in e.je[q]) if (k !== 's' || n.g100?.s != null) { n.port[k] = e.je[q][k].wert; n.src.port[k] = e.je[q][k].h; } }
          else for (const k of Object.keys(n[b] || {})) if (['b', 's'].includes(n.src[b]?.[k])) { const c = e.je[q][k]; if (c) { n[b][k] = c.wert; n.src[b][k] = c.h; } else { delete n[b][k]; delete n.src[b][k]; } }
          if (salzNeu && n[b] && n[b].s == null && e.je[q].s && Object.values(n.src[b] || {}).some(h => h === 'b' || h === 's')) { n[b].s = e.je[q].s.wert; n.src[b].s = e.je[q].s.h; }
          if (n[b] && !Object.keys(n[b]).length) { delete n[b]; delete n.src[b]; }
        }
        if (Object.values(e.je).some(c => c.s?.ca)) n.sg = 1; else delete n.sg;
        delete n.gPort; if (n.port && e.gramm && e.port && ['Stück', 'Brötchen', 'Brote'].includes(p.einheit)) n.gPort = Math.round(e.gramm / e.port);
        const ohne = [...new Set([...(nb.ohne || []).filter(x => !l.some(t => gleicheZutat(norm(ingSplit(t).n || t), norm(x)))), ...fremd])]; if (ohne.length) n.ohne = ohne; else delete n.ohne;
        if (n.g100 || n.port) { neu.nutrition = n; if (n.port) neu.nutritionBasis = { ingredients: zutaten, serves: serves || null }; }
      }
    }
    if (r.ki?.liste?.length) {
      const alt = (r.ingredients || []).filter(t => t.trim()), zu = da('ingredients') ? zuordnen(alt, zutaten) : [], um = (x, t) => t ? t === x.t ? x : { ...x, t, g: 1 } : null;
      if (da('ingredients') && alt.length === zutaten.length) zu.forEach((j, i) => { if (j < 0 && !zu.includes(i)) zu[i] = i; }); // an derselben Stelle umbenannt
      const liste = r.ki.liste.map(x => {
        if (da('ingredients') && alt.includes(x.t)) return um(x, zutaten[zu.indexOf(alt.indexOf(x.t))]);
        if ((da('serves') || da('yieldUnit')) && x.t === `Menge: ${r.serves} ${r.yieldUnit || 'Personen'}`) return um(x, wert('serves') ? `Menge: ${wert('serves')} ${wert('yieldUnit') || 'Personen'}` : '');
        if (da('times')) for (const a of ZEITEN) if (x.t === `${ZEITWORT[a]}: ${r.times?.[a]} Minuten`) return um(x, patch.times?.[a] ? `${ZEITWORT[a]}: ${patch.times[a]} Minuten` : '');
        return x;
      }).filter(Boolean);
      if (JSON.stringify(liste) !== JSON.stringify(r.ki.liste)) neu.ki = { ...r.ki, liste };
    }
    return neu;
  }

  /* ---------- Übernehmen und Verwerfen ---------- */
  function rezeptAus(p) {
    const text = l => l.map(x => x.t.trim()).filter(Boolean), menge = /^\d{1,2}$/.test(p.menge) && +p.menge > 0 ? +p.menge : null;
    const zeitenAus = l => { const times = { ohneSumme: true }, orig = {}; for (const a of ZEITEN) { const z = l[a]; if (z.min > 0) times[a] = z.min; if (z.orig && z.vorlage) orig[a] = z.vorlage; } if (Object.keys(orig).length) times.orig = orig; return Object.keys(times).length > 1 ? times : null; }, times = zeitenAus(p.zeiten);
    const fremd = !jeStueck(p.einheit) && p.nw ? p.nw.original.filter(o => o.bezug === 'portion').map(o => o.text) : [];
    const nutrition = vl(p).length ? null : naehrSpeichern(p), ingredients = text(p.zutaten);
    const r = { name: p.name.trim(), cat: p.kat, kind: '', serves: menge, ingredients, steps: text(p.schritte), source: p.quelle.trim(), notes: [p.notizen.trim(), ...(fremd.length ? ['Nährwerte je Portion laut Vorlage: ' + fremd.join(', ')] : [])].filter(Boolean).join('\n') };
    if (menge) r.yieldUnit = p.einheit;
    if (times) r.times = times;
    if (vl(p).length) r.varianten = p.varianten.map(v => {
      const q = teil(p, v), n = naehrSpeichern(q), x = { id: v.id, name: v.name.trim(), ingredients: text(v.zutaten) };
      if (v.schritte) x.steps = text(v.schritte); if (v.zeiten) x.times = zeitenAus(v.zeiten);
      if (n) { x.nutrition = n; x.nutritionBasis = { ingredients: VAR.zutaten(r, x), serves: menge }; const b = basisAus(q, n); if (b) x.nwBasis = b; } return x;
    });
    if (nutrition) { r.nutrition = nutrition; if (nutrition.port) r.nutritionBasis = { ingredients, serves: menge }; const b = basisAus(p, nutrition); if (b) r.nwBasis = b; }
    const pl = [...wunschListe(p), ...(p.vor ? protokoll(p) : [])]; if (pl.length) r.ki = { am: heute(), liste: pl };
    return r;
  }
  const heute = () => new Date().toLocaleDateString('sv-SE');
  const FELDER = ['serves', 'yieldUnit', 'ingredients', 'steps', 'times', 'nutrition', 'nutritionBasis', 'nwBasis'];
  /** Nur was sich wirklich geändert hat. Alles andere am Rezept bleibt unberührt, der alte Stand liegt in ki.vorher. */
  function aenderung(p, r) {
    const pl = protokoll(p), patch = {}, ja = s => p.vor.some(v => v.st === 'ja' && s.includes(v.stelle)); if (!pl.length) return null;
    if (ja(['zutat', 'zutat_neu'])) patch.ingredients = p.zutaten.map(x => x.t);
    if (ja(['schritt'])) patch.steps = p.schritte.map(x => x.t);
    if (ja(['menge'])) { patch.serves = +p.menge; patch.yieldUnit = p.einheit; }
    if (ja(['zeit'])) { const t = patch.times = clone(r.times || {}); for (const v of p.vor) if (v.st === 'ja' && v.stelle === 'zeit') { t[v.zeitart] = p.zeiten[v.zeitart].min; if (t.orig) { delete t.orig[v.zeitart]; if (!Object.keys(t.orig).length) delete t.orig; } } }
    if (rechne(p).neu) { const n = naehrSpeichern(p); if (n) { patch.nutrition = n; if (n.port) patch.nutritionBasis = { ingredients: patch.ingredients || r.ingredients, serves: patch.serves || r.serves || null }; } }
    else if (rechne(p).salz.length) { const e = rechne(p), n = patch.nutrition = clone(r.nutrition); for (const [b, z] of e.salz) { n[z].s = e.je[b].s.wert; n.src[z] = { ...n.src[z], s: e.je[b].s.h }; if (e.je[b].s.ca) n.sg = 1; } } // nur ergänzt, nutritionBasis bleibt: Die übrigen Werte sind nicht neu gerechnet
    const nb = basisAus(p, patch.nutrition || r.nutrition); if (nb) patch.nwBasis = nb;
    const vorher = Object.fromEntries(FELDER.filter(f => f in patch).map(f => [f, r[f] === undefined ? null : clone(r[f])]));
    patch.ki = { am: heute(), liste: [...pl, ...(r.ki?.liste || [])].slice(0, 40), vorher: { ...vorher, ki: r.ki ? { am: r.ki.am, liste: r.ki.liste } : null } };
    return patch;
  }
  async function uebernehmen() {
    const p = S.p; if (!p || S.speichert) return;
    if (p.gesp && p.vid) {
      const r = rezVon(p.id + '~' + p.vid), ziel = r ? '#/rezept/' + encodeURIComponent(p.id) : '#/', e = rechne(p), n = r && e.neu ? naehrSpeichern(p) : null;
      if (r && stand(r) !== p.gesp) { toast('Das Rezept wurde inzwischen geändert. Bitte neu berechnen, es wurde nichts gespeichert.'); return; }
      if (n) VAR.setze(p.id, p.vid, { nutrition: n, nutritionBasis: { ingredients: r.ingredients, serves: r.serves || null }, nwBasis: basisAus(p, n) || undefined }, true);
      await entwurfWeg(); leeren(); location.replace(ziel); toast(n ? 'Nährwerte gespeichert' : 'Nichts geändert'); return;
    }
    if (p.gesp) {
      const r = view.recipes[p.id], patch = r && aenderung(p, r), ziel = r ? '#/rezept/' + encodeURIComponent(p.id) : '#/';
      if (patch && stand(r) !== p.gesp) { toast('Das Rezept wurde inzwischen geändert. Bitte neu prüfen, es wurde nichts gespeichert.'); return; }
      if (patch) commit({ t: 'setRecipe', id: p.id, patch }, true);
      await entwurfWeg(); leeren(); location.replace(ziel); toast(patch ? 'Änderungen gespeichert' : 'Nichts geändert'); return;
    }
    if (offen()) { naechste(); return; }
    if (!p.name.trim()) { toast('Bitte einen Namen eintragen'); $('#p-name').focus(); return; }
    if (![...alleZeilen(p, 'zutaten'), ...alleZeilen(p, 'schritte')].some(x => x.t.trim())) { toast('Es gibt keine Zutaten und keine Schritte'); return; }
    if (navigator.onLine === false) { toast('Kein Internet. Der Entwurf bleibt gespeichert, bitte später übernehmen.'); return; }
    S.speichert = true; render();
    try {
      if (p.art !== 'pdf') for (let i = p.hoch.length; i < S.fotos.length; i++) { // erst die Originale, dann das Rezept
        const m = await dbxPutFile(`${PHOTO_DIR}/${p.id}/original-${i + 1}.jpg`, new Blob([S.fotos[i].daten], { type: 'image/jpeg' }));
        p.hoch.push(m.path_display || m.path_lower); await sichern().catch(() => {});
      }
      if (p.art === 'pdf' && !p.pdf) { const m = await dbxPutFile(`${PHOTO_DIR}/${p.id}/${safeName(clean1(S.pdf.name) || p.name)}.pdf`, new Blob([S.pdf.daten], { type: 'application/pdf' })); p.pdf = m.path_display || m.path_lower; await sichern().catch(() => {}); }
      if (S.bild && !p.ohneBild && !p.photo) { const b = await shrinkImage(await (await fetch(S.bild.url)).blob()).catch(() => null); if (b) { const m = await dbxPutFile(`${PHOTO_DIR}/${p.id}/foto-${p.art === 'pdf' ? 'pdf' : 'web'}.jpg`, b); p.photo = m.path_display || m.path_lower; await sichern().catch(() => {}); } }
    } catch (e) { S.speichert = false; render(); toast(p.art === 'pdf' ? 'Original-PDF oder Bild konnten nicht gespeichert werden. Der Entwurf bleibt erhalten.' : p.art === 'link' ? 'Das Bild konnte nicht gespeichert werden. Der Entwurf bleibt erhalten.' : 'Die Originalfotos konnten nicht gespeichert werden. Der Entwurf bleibt erhalten.'); return; }
    const r = rezeptAus(p), photo = p.ohneBild ? '' : p.photo; if (photo && /^https?:/i.test(p.quelle)) r.notes = [r.notes, 'Foto: ' + seitenname(p.quelle)].filter(Boolean).join('\n');
    commit({ t: 'setRecipe', id: p.id, patch: { ...r, ...(p.hoch.length ? { originals: p.hoch } : {}), ...(p.pdf ? { pdf: p.pdf } : {}), ...(photo ? { photo } : {}) } }, true);
    S.speichert = false;
    if (await weiterImPdf(p, true)) { toast('Rezept gespeichert'); return; }
    await entwurfWeg(); leeren(); newSrc = 'selbst';
    location.replace('#/rezept/' + encodeURIComponent(p.id)); toast('Rezept gespeichert');
  }
  /** Mehrere Rezepte im PDF: zurück zur Liste, solange noch eines offen ist */
  async function weiterImPdf(p, fertig) {
    if (!S.auswahl || p.ausPdf === undefined) return false;
    if (fertig) S.auswahl[p.ausPdf].id = p.id;
    const offen = S.auswahl.findIndex(x => !x.id); if (offen < 0) return false;
    bildWeg(); S.fotos.forEach(f => URL.revokeObjectURL(f.url)); Object.assign(S, { p: null, fotos: [], name: '', ort: null, weg: false, del: null, orig: true, wahl: offen });
    await sichern().catch(() => {}); render(); window.scrollTo(0, 0); return true;
  }
  async function auswahlEnde() { await entwurfWeg(); leeren(); newSrc = 'selbst'; location.replace('#/'); }
  async function verwerfen() {
    if (!S.p || S.speichert) return;
    if (!S.weg && !(S.p.gesp && !protokoll(S.p).length)) { S.weg = true; render(); return; }
    const p = S.p, hoch = !p.gesp && (p.hoch.length || p.pdf || p.photo) && !view.recipes[p.id];
    if (hoch) dbxApi('files/delete_v2', { path: `${PHOTO_DIR}/${p.id}` }).catch(() => {});
    if (await weiterImPdf(p, false)) { toast('Verworfen. Es wurde nichts gespeichert.'); return; }
    await entwurfWeg(); leeren(); newSrc = 'selbst'; location.replace(p.gesp && view.recipes[p.id] ? '#/rezept/' + encodeURIComponent(p.id) : '#/');
    if (p.gesp) { toast('Es wurde nichts geändert'); return; }
    toast('Verworfen. Es wurde nichts gespeichert.');
  }

  /* ---------- Prüfansicht bedienen ---------- */
  const zeile = d => d.art === 'zeiten' ? wo(d).zeiten[d.i] : wo(d)[d.art][+d.i];
  function zuStelle(x) {
    if (!x.stelle || !S.fotos[x.stelle.seite - 1]) return false;
    S.orig = true; S.ort = x.stelle; render();
    const v = $('#vorlage'), m = v?.querySelector('.marke'); if (m) v.scrollTop += m.getBoundingClientRect().top - v.getBoundingClientRect().top - v.clientHeight / 2;
    return true;
  }
  function naechste() {
    if (!$('[data-zweifel]')) render();
    const x = [...alleZeilen(S.p, 'zutaten'), ...alleZeilen(S.p, 'schritte')].find(unklar); if (x) zuStelle(x);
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

  /** Zutat zwischen gemeinsam und Variante verschieben, samt ihrem Gewicht und ihren Nährwerten */
  function umziehen(p, v, was) {
    const i = +was.slice(1); if (was[0] === 'g') { const [x] = v.zutaten.splice(i, 1); p.zutaten.push(x); for (const y of vl(p)) y.zutaten = y.zutaten.filter(z => z.t !== x.t); return; }
    const [x] = p.zutaten.splice(i, 1); if (was[0] === 'n') v.zutaten.push(x); else for (const y of vl(p)) y.zutaten.push(clone(x));
  }
  function nachVor() { document.activeElement?.blur(); S.weg = false; render(); merken(); }

  const A = {
    pruefen: d => pruefen(d.id),
    vorja: d => { const v = alleVor(S.p).find(x => x.id === d.v); if (v && vorJa(v)) nachVor(); },
    vornein: d => { const v = alleVor(S.p).find(x => x.id === d.v); if (!v) return; if (v.stelle === 'nw') S.p.st[v.id] = 'nein'; else v.st = 'nein'; nachVor(); },
    vorweg: d => { const v = alleVor(S.p).find(x => x.id === d.v); if (v) { vorZurueck(v); nachVor(); } },
    wieder: d => {
      const r = view.recipes[d.id]; if (!r?.ki?.vorher) return;
      if (S.wieder !== d.id) { S.wieder = d.id; render(); return; }
      S.wieder = null; commit({ t: 'setRecipe', id: d.id, patch: clone(r.ki.vorher) }, true); render(); toast('Der Stand vor der Prüfung ist wieder da');
    },
    hinweise: d => { S.hinweis = S.hinweis === d.id ? null : d.id; S.hinweisWeg = false; S.wieder = null; document.activeElement?.blur(); render(); },
    hinweisWeg: d => {
      const k = view.recipes[d.id]?.ki, l = k?.liste || []; if (!l[+d.i]) return;
      if (l.length === 1 && k.vorher && !S.hinweisWeg) { S.hinweisWeg = true; render(); return; }
      const liste = l.filter((x, i) => i !== +d.i); S.hinweisWeg = false; if (!liste.length) S.hinweis = null;
      commit({ t: 'setRecipe', id: d.id, patch: { ki: { ...clone(k), liste, ...(liste.length ? {} : { aus: 1 }) } } }, true); document.activeElement?.blur(); render(); toast('Hinweis gelöscht');
    },
    starten, abbrechen, zurueck, auswahlEnde,
    pdfwahl: d => { S.wahl = +d.i; render(); },
    anders: d => { const k = S.kat; S.fehler = null; if (d.zu !== 'web') { const n = S.name, w = S.wunsch; leeren(); S.name = n; S.kat = k; S.wunsch = w; } newSrc = d.zu; location.hash = '#/neu' + (k ? '/' + encodeURIComponent(k) : ''); if (d.zu === 'web') setTimeout(() => $('#n-text')?.focus(), 80); },
    bildweg: () => { S.p.ohneBild = !S.p.ohneBild; render(); merken(); }, uebernehmen, verwerfen, zu,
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
    zeileweg: d => { const x = wo(d)[d.art][+d.i]; if (x.vid && !x.nr) { const v = S.p.vor.find(y => y.id === x.vid); vorZurueck(v); v.st = 'nein'; nachVor(); return; } S.del = { art: d.art, v: d.v || '', i: +d.i, x: wo(d)[d.art].splice(+d.i, 1)[0] }; render(); merken(); },
    zurueckholen: () => { wo(S.del)[S.del.art].splice(S.del.i, 0, S.del.x); S.del = null; render(); merken(); },
    plus: d => { wo(d)[d.art].push({ t: '', alt: '', nr: 0, grund: '', wahl: [], stelle: null }); render(); [...document.querySelectorAll(`textarea[data-kiz="${d.art}"][data-v="${d.v || ''}"]`)].at(-1).focus(); },
    varweg: d => { if (S.varweg !== d.v) { S.varweg = d.v; render(); return; } S.varweg = null; S.del = null; S.p.varianten = vl(S.p).filter(v => v.id !== d.v); if (!S.p.varianten.length) delete S.p.varianten; render(); merken(); },
    egal: d => { (d.v ? teil(S.p, wo(d)) : S.p).zutaten[+d.i].egal = true; document.activeElement?.blur(); naehrNeu(); merken(); },
    schalter: () => { lsSet('kiAn', !an()); if (!an() && newSrc === 'foto') newSrc = 'selbst'; S.stand = null; render(); $('[role=switch]')?.focus(); },
    codeNeu: () => { const z = 'abcdefghjkmnpqrstuvwxyz23456789', u = crypto.getRandomValues(new Uint8Array(64)); S.neuerCode = [...u].filter(x => x < 240).slice(0, 28).map(x => z[x % 30]).join('').replace(/(.{7})(?!$)/g, '$1-'); render(); },
    codeEingeben: () => { S.neuerCode = ' '; render(); $('#ki-code')?.focus(); },
    codeAbbruch: () => { S.neuerCode = ''; render(); },
    codeKopieren: async () => { try { await navigator.clipboard.writeText(($('#ki-code')?.value || code()).trim()); toast('Zugangscode kopiert'); } catch (e) { toast('Kopieren ging nicht. Bitte den Code von Hand markieren.'); } },
    codeSpeichern: () => { const c = ($('#ki-code')?.value || '').trim(); if (!/^[\x21-\x7e]{20,200}$/.test(c)) { toast('Der Code braucht mindestens 20 Zeichen, ohne Leerzeichen'); return; } if (c !== code()) lsDel('kiSaldo'); lsSet('kiCode', c); S.neuerCode = ''; S.stand = null; S.standAt = 0; render(); toast('Zugangscode auf diesem Gerät gespeichert'); },
    nullen: () => { S.nullen = 'frage'; render(); },
    nullNein: () => { S.nullen = ''; render(); },
    nullJa: zuruecksetzen,
    codeWeg: () => { if (!S.codeWeg) { S.codeWeg = true; render(); return; } lsDel('kiSaldo'); lsDel('kiCode'); S.codeWeg = false; S.stand = null; render(); toast('Zugangscode von diesem Gerät entfernt'); },
    saldoSet: kiSaldoSpeichern,
    saldoDel: () => { lsDel('kiSaldo'); render(); },
    standNeu: () => { S.stand = null; S.standAt = 0; render(); }
  };
  document.addEventListener('click', e => { const b = e.target.closest('[data-ki]'); if (b && A[b.dataset.ki]) A[b.dataset.ki](b.dataset); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') zu(); });
  window.addEventListener('hashchange', () => { S.hinweis = S.wieder = null; S.hinweisWeg = false; }); // läuft vor dem Zeichnen in app.js
  document.addEventListener('input', e => {
    const t = e.target, p = S.p; if (t.id === 'n-wunsch') { S.wunsch = t.value; return; } if (t.dataset.kis && S.pdf) { S.pdf[t.dataset.kis] = /^\d+$/.test(t.value.trim()) ? +t.value : 0; return; } if (!p || !inKi()) return;
    if (t.dataset.kif) { p[t.dataset.kif] = t.value; if (t.dataset.kif === 'menge') p.menge = t.value.trim(); }
    else if (t.dataset.kiz) {
      const x = wo(t.dataset)[t.dataset.kiz][+t.dataset.i]; x.t = t.value;
      if (unklar(x) && x.wahl.length) { // eigener Wert getippt: Vorschläge weg, sonst überschreiben sie ihn
        x.wahl = []; const w = t.closest('.zweifel').querySelector('.wahl'); w.querySelectorAll('[data-ki=waehle]').forEach(b => b.remove());
        w.insertAdjacentHTML('afterbegin', `<button class="ok" data-ki="stimmt" data-art="${t.dataset.kiz}" data-v="${t.dataset.v || ''}" data-i="${t.dataset.i}">Stimmt so</button>`);
      }
    } else if (t.dataset.kit) {
      const x = wo(t.dataset).zeiten[t.dataset.kit], m = parseInt(t.value, 10); x.min = m > 0 ? Math.min(m, 20000) : null; x.orig = false; x.ok = true;
      const box = t.closest('.zweifel'); if (box) { box.classList.remove('zweifel'); box.removeAttribute('data-zweifel'); box.querySelectorAll('.wahl,p').forEach(y => y.remove()); }
      knopfText();
    } else if (t.dataset.kivn) wo({ v: t.dataset.kivn }).name = t.value;
    else if (t.dataset.kiv) { const v = p.vor.find(x => x.id === t.dataset.kiv); if (v.stelle === 'zeit') { const m = parseInt(t.value, 10); v.minuten = m > 0 ? m : 0; v.g = 1; } else { v.orig = v.orig || v.text; v.text = t.value; } }
    else return;
    if (S.weg) S.weg = false; merken();
  });
  document.addEventListener('change', e => {
    const t = e.target, p = S.p;
    if (t.id === 'n-foto') { if (t.files?.length) { neuMerken(); fotosDazu(t.files); } return; }
    if (t.dataset.kihinweis) {
      const k = clone(view.recipes[t.dataset.id]?.ki || null), x = k?.liste?.[+t.dataset.kihinweis], v = t.value.trim(); if (!x) return;
      if (!v) { t.value = x.t; return; } // leer gilt nicht als Löschen, dafür gibt es die Taste
      if (v !== x.t) { x.t = v; x.g = 1; commit({ t: 'setRecipe', id: t.dataset.id, patch: { ki: k } }, true); }
      return;
    }
    if (t.id === 'n-file') { if (an() && t.files?.[0] && !belegt()) pdfWaehlen(t.files[0]); return; }
    if (!p || !inKi()) return;
    const zahl = v => { const x = parseFloat(v.replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); return x >= 0 && x < 100000 ? x : null; };
    if (t.dataset.kiholen !== undefined) { if (t.value) { umziehen(p, wo({ v: t.dataset.kiholen }), t.value); S.del = null; render(); merken(); } return; }
    if (t.dataset.kin) { const [b, k] = t.dataset.kin.split('.'), v = zahl(t.value), h = p.hand[b]; delete h[k]; const war = rechne(p).je[b][k]?.wert ?? null; if (v !== war) h[k] = v; t.value = v === null ? '' : komma(v); naehrNeu(); }
    else if (t.dataset.kig) { const v = zahl(t.value); (t.dataset.v ? teil(p, wo(t.dataset)) : p).zutaten[+t.dataset.kig].g = v > 0 ? v : null; setTimeout(naehrNeu, 0); }
    else if (t.dataset.kiz === 'zutaten' || ['menge', 'einheit'].includes(t.dataset.kif)) naehrNeu();
    else return;
    merken();
  });

  /* ---------- Ansichten ---------- */
  const gruppe = (t, inhalt) => `<section class="group"><div class="grouphead"><span class="grouptitle">${t}</span></div>${inhalt}</section>`;
  const KOSTET = 'Der Auftrag kann trotzdem etwas gekostet haben.', FREI = 'Es wurde nichts berechnet.', OHNE = 'Alle Importe ohne KI funktionieren wie gewohnt.';
  const NOCHMAL = ['starten', 'Noch einmal versuchen'], ZURUECK = ['zurueck', 'Zurück'], EINST = t => ['einst', t];
  const ANDERS = 'Du kannst das Rezept anders holen: auf der Seite „Drucken“ und als PDF sichern, den Text kopieren oder ein Foto machen.', WEGE = [['pdf', 'PDF-Datei nehmen'], ['web', 'Text einfügen'], ['foto', 'Foto nehmen']];
  const FEHLER = {
    offline: ['Kein Internet', 'Es wurde nichts gesendet und nichts berechnet.', 'Deine Fotos bleiben ausgewählt.', [NOCHMAL, ZURUECK]],
    abbruch: ['Verbindung unterbrochen', 'Es ist kein Ergebnis angekommen.', 'Ein neuer Versuch ist ein neuer Auftrag und kostet noch einmal.', [['starten', 'Neuer Versuch'], ZURUECK]],
    kein_rezept: ['Kein Rezept erkannt', 'Auf der Vorlage waren keine Zutaten oder Schritte zu lesen.', 'Oft hilft ein neues Foto bei Tageslicht, gerade von oben.', [['zurueck', 'Fotos ändern'], ['selbst', 'Selbst eintippen']]],
    seite_gesperrt: ['Webseite gesperrt', 'Diese Seite lässt sich nicht automatisch abrufen oder verlangt eine Anmeldung. Das umgeht die App nicht.', ANDERS, WEGE],
    bezahlschranke: ['Nur für zahlende Leser', 'Die Webseite gibt dieses Rezept nur gegen Bezahlung frei. Das umgeht die App nicht.', 'Hast du dort ein Abo? ' + ANDERS, WEGE],
    seite_fehlt: ['Seite nicht gefunden', 'Unter dieser Adresse gibt es keine Seite (mehr).', 'Bitte die Adresse prüfen. ' + ANDERS, [['zurueck', 'Adresse ändern'], ...WEGE]],
    seite_nicht_erreichbar: ['Webseite nicht erreichbar', 'Die Seite antwortet gerade nicht oder die Adresse stimmt nicht.', ANDERS, [['zurueck', 'Adresse ändern'], ...WEGE]],
    seite_ohne_text: ['Kein Text gefunden', 'Auf dieser Seite konnte der Dienst keinen Text lesen. Manche Seiten laden ihren Inhalt erst im Browser.', ANDERS, WEGE],
    keine_webseite: ['Das ist keine Webseite', 'Hinter der Adresse steckt eine Datei, zum Beispiel ein Bild oder ein PDF.', 'Ein PDF kannst du laden und als Datei auswählen.', WEGE],
    link_gesperrt: ['Adresse nicht erlaubt', 'Diese Adresse ruft der Dienst aus Sicherheitsgründen nicht ab.', 'Bitte die Adresse prüfen.', [['zurueck', 'Adresse ändern'], ...WEGE]],
    cookidoo: ['Cookidoo bitte als Link', 'Rezepte von Cookidoo werden nicht ausgelesen.', 'Lege es unter „Neues Rezept“ über „Cookidoo“ an.', [ZURUECK]],
    weblimit: ['Genug Webseiten für heute', 'Zum Schutz vor Missbrauch ruft der Dienst höchstens 60 Webseiten am Tag ab.', 'Morgen geht es weiter. ' + ANDERS, WEGE],
    pdf_seite: ['PDF nicht lesbar', 'Mindestens eine Seite konnte die App nicht darstellen. Es wurde nichts gesendet.', 'Du kannst die Seiten auch fotografieren.', [['zurueck', 'PDF ändern'], ['foto', 'Foto aufnehmen']]],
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
    geaendert: ['Rezept inzwischen geändert', 'Während der Prüfung wurde das Rezept geändert, vielleicht auf einem anderen Gerät. Deshalb passen die Vorschläge nicht mehr.', 'Es wurde nichts gespeichert.', [['starten', 'Noch einmal prüfen'], ZURUECK]],
    bild: ['Foto nicht lesbar', 'Mindestens ein Foto konnte nicht verarbeitet werden. Es wurde nichts an die KI gesendet.', 'Bitte das Foto neu aufnehmen.', [['zurueck', 'Fotos ändern']]],
    stoerung: ['Das hat nicht geklappt', 'Beim KI-Dienst ist etwas schiefgegangen.', 'Bitte später noch einmal versuchen. ' + OHNE, [NOCHMAL, ZURUECK]]
  };
  // Wo die Meldung für Fotos nicht passt: [Satz 1, Satz 2, Knöpfe]
  const ANDERE = {
    link: { offline: [, 'Deine Adresse bleibt eingetragen.'], kein_rezept: ['Auf dieser Seite waren keine Zutaten oder Schritte zu finden.', ANDERS, WEGE], ki_ablehnung: [, 'Das passiert selten. ' + ANDERS, WEGE], rezept_zu_lang: ['Das Rezept ist zu lang für einen Auftrag.', ANDERS, WEGE] },
    text: { offline: [, 'Dein Text bleibt eingetragen.'], kein_rezept: ['In diesem Text waren keine Zutaten oder Schritte zu finden.', 'Bitte prüfen, ob das ganze Rezept kopiert ist.', [['zurueck', 'Text ändern'], ['selbst', 'Selbst eintippen']]], rezept_zu_lang: ['Der Text ist zu lang für einen Auftrag.', 'Bitte nur das Rezept selbst einfügen, ohne den Rest der Seite.', [['zurueck', 'Text ändern']]] },
    pdf: { offline: [, 'Dein PDF bleibt ausgewählt.'], kein_rezept: ['In diesem PDF waren keine Zutaten oder Schritte zu lesen.', 'Bitte prüfen, ob es die richtigen Seiten sind.', [['zurueck', 'PDF ändern'], ['selbst', 'Selbst eintippen']]], rezept_zu_lang: [, 'Bitte weniger Seiten auf einmal auslesen.', [['zurueck', 'Seiten ändern']]], bild: ['Mindestens eine Seite konnte nicht verarbeitet werden. Es wurde nichts an die KI gesendet.', 'Du kannst die Seiten auch fotografieren.', [['zurueck', 'PDF ändern'], ['foto', 'Foto aufnehmen']]] }
  };
  const GLEICH = { link_ungueltig: 'seite_nicht_erreichbar', seite_zu_gross: 'seite_ohne_text', zu_viele_weiterleitungen: 'seite_nicht_erreichbar', offline_unterwegs: 'abbruch', ki_verbindung: 'abbruch', abgebrochen: 'abbruch', zu_langsam: 'abbruch', kein_ergebnis: 'stoerung', nicht_eingerichtet: 'einrichtung', einstellung_fehlt: 'einrichtung', herkunft: 'einrichtung', ki_schluessel: 'einrichtung', text_zu_lang: 'rezept_zu_lang', bildformat: 'bild', zu_gross: 'bild', zu_viele_bilder: 'bild' };
  function vFehler() {
    const c = GLEICH[S.fehler.code] || S.fehler.code, f = [...(FEHLER[c] || FEHLER.stoerung)], eig = S.pruefId ? null : ANDERE[S.art]?.[c]; eig?.forEach((x, i) => { f[i + 1] = x; });
    const  geld = c === 'offline' ? '' : S.fehler.kosten ? KOSTET : ['kein_rezept'].includes(c) ? '' : FREI;
    const pr = S.pruefId, dazu = !pr ? f[2] : c === 'offline' ? 'Dein Rezept bleibt, wie es ist.' : c === 'ki_ablehnung' ? 'Das passiert selten. Dein Rezept bleibt, wie es ist.' : c === 'rezept_zu_lang' ? 'Dieses Rezept ist für eine Prüfung zu lang.' : f[2];
    const kn = pr ? f[3].filter(([a, t]) => a !== 'selbst' && t !== 'Fotos ändern') : f[3], knoepfe = kn.length ? kn : [ZURUECK];
    return `<div class="screen ki"><header class="top">${pr ? topBar(rezAdr(pr), 'Rezept') : topBar('#/neu', 'Neues Rezept')}<h1>${f[0]}</h1></header><main class="content"><div class="card"><div class="para" style="color:var(--ink);font-size:17px">${f[1]} ${geld}</div><div class="para" style="padding-top:0">${dazu}</div></div>
      ${knoepfe.map(([a, t], i) => a.startsWith('http') ? `<a class="secondary kilink" href="${a}" target="_blank" rel="noopener">${t}</a>` : `<button class="${i ? 'secondary' : 'primary'}" ${['pdf', 'web', 'foto'].includes(a) ? `data-ki="anders" data-zu="${a}"` : `data-ki="${a}"`}>${t}</button>`).join('')}</main></div>`;
  }
  /* PDF mit mehreren Rezepten: eines nach dem anderen, jedes wird einzeln gelesen und geprüft */
  function vAuswahl() {
    const l = S.auswahl, w = l[S.wahl], da = l.some(x => x.id);
    return `<div class="screen ki"><header class="top">${topBar('#/', 'Rezepte')}<h1>${da ? 'Noch ein Rezept?' : 'Welches Rezept?'}</h1></header><main class="content"><p class="hint" style="margin:0">In „${esc(clean1(S.pdf.name))}“ ${l.length === 1 ? 'steht dieses Rezept' : `stehen ${l.length} Rezepte`}. ${l.length === 1 ? '' : 'Du kannst sie nacheinander übernehmen.'}</p>
      <div class="card" role="radiogroup" aria-label="Rezept wählen">${l.map((x, i) => x.id ? `<div class="pdfwahl fertig"><i></i><span class="listtext"><span class="listname">${esc(x.name)}</span><span class="liststat">gespeichert</span></span></div>` : `<button class="pdfwahl" role="radio" aria-checked="${i === S.wahl}" data-ki="pdfwahl" data-i="${i}"><i></i><span class="listtext"><span class="listname">${esc(x.name)}</span><span class="liststat">Seite ${S.pdf.von + x.von - 1}${x.bis > x.von ? '–' + (S.pdf.von + x.bis - 1) : ''}</span></span></button>`).join('')}</div>
      <div class="card">${wunschFeld('')}</div>
      <button class="primary bigbtn" data-ki="starten">Mit KI auslesen</button><p class="hint mitte" style="margin:4px 0 0">Die Seiten von „${esc(w.name)}“ gehen dafür an Anthropic. Gespeichert wird erst nach deiner Prüfung.</p>
      <button class="secondary" data-ki="auswahlEnde">${da ? 'Fertig' : 'Abbrechen'}</button></main></div>`;
  }
  const wunschFeld = k => `<div class="field ${k}"><label for="n-wunsch">Zusätzliche Wünsche (optional)</label><textarea id="n-wunsch" rows="3" maxlength="${MAX_WUNSCH}" placeholder="z. B. rote statt gelbe Paprika, laktosefreier Feta, für zwei Personen">${esc(S.wunsch)}</textarea><span class="hint" style="padding:0">Mehrere Wünsche sind möglich, auch Varianten: „Variante A mit laktosefreiem Feta, Variante B mit Thunfisch“. Sie gelten nur bei „Mit KI auslesen“.</span></div>`;
  const WUNSCHWORT = { umgesetzt: 'Umgesetzt', teilweise: 'Nur teilweise', nicht: 'Nicht umgesetzt' };
  /* Was aus den Wünschen wurde. Nicht Umgesetztes steht oben. */
  const wunschHtml = p => !p.wuensche ? '' : gruppe('Deine Wünsche', `<div class="card wuensche">${['nicht', 'teilweise', 'umgesetzt'].flatMap(s => p.wuensche.filter(w => w.status === s)).map(w => `<div class="wunsch ${w.status}"><div class="vorkopf"><b>${esc(w.wunsch)}</b><span class="art">${WUNSCHWORT[w.status]}</span></div>${w.text ? `<p>${esc(w.text)}</p>` : ''}</div>`).join('')}${p.entfallen.length || p.mengeVorher ? `<div class="wunsch">${p.mengeVorher ? `<p>Menge in der Vorlage: ${esc(p.mengeVorher)}</p>` : ''}${p.entfallen.length ? `<p>Weggelassen: ${p.entfallen.map(esc).join('; ')}</p>` : ''}</div>` : ''}</div>`);
  const wunschOffen = p => { const n = (p.wuensche || []).filter(w => w.status !== 'umgesetzt').length; return n ? `<span class="hint mitte">${n === 1 ? 'Ein Wunsch ist' : n + ' Wünsche sind'} nicht oder nur teilweise umgesetzt, siehe oben.</span>` : ''; };
  const vLauf = () => `<div class="screen ki"><main class="lauf"><h1>${S.lauf.schritt > 1 ? S.lauf.pruef ? 'KI prüft das Rezept' : 'KI liest das Rezept' : 'Wird vorbereitet'}</h1>
      <ol class="card">${(S.lauf.pruef ? ['Rezept vorbereiten', 'Sicher senden', 'Lücken und Widersprüche suchen'] : SCHRITTE[S.art]).map((x, i) => `<li class="${i < S.lauf.schritt ? 'fertig' : i === S.lauf.schritt ? 'jetzt' : ''}"><i></i><span>${x}</span></li>`).join('')}</ol>
      <p class="sub mitte" style="margin:0">Das dauert meist 20 bis 40 Sekunden.<br>Bitte die App so lange offen lassen.</p><button class="secondary" data-ki="abbrechen">Abbrechen</button></main></div>`;
  const VART = { wunsch: 'Beim Import angepasst', zubereitung: 'Aus der Zubereitung', berechnet: 'Berechnet', schaetzung: 'KI-Schätzung' };
  function vorHtml(p) {
    if (!p.vor) return '';
    const l = alleVor(p), n = l.filter(v => !v.st).length; S.eig = eigene(p).map(v => v.id + v.grund).join();
    if (!l.length) return gruppe('Prüfung durch die KI', '<div class="card"><div class="para" style="color:var(--ink)">' + (!p.gesp && offen() ? 'Die KI hat keine Vorschläge. Bitte klär nur noch die gelb markierten Stellen.' : 'Der KI ist nichts aufgefallen. Zutaten, Mengen, Zeiten und Zubereitung passen zusammen.') + '</div></div>');
    const karte = v => {
      const alt = v.st ? v.bisher : v.bisher = v.stelle === 'zutat' ? alleZeilen(p, 'zutaten').find(x => x.nr === v.zeile)?.t : v.stelle === 'schritt' ? alleZeilen(p, 'schritte').find(x => x.nr === v.zeile)?.t : v.stelle === 'menge' && p.menge ? p.menge + ' ' + p.einheit : v.stelle === 'zeit' && p.zeiten[v.zeitart].min ? p.zeiten[v.zeitart].min + ' Minuten' : '';
      const nurInfo = v.stelle === 'hinweis', wert = v.stelle === 'zeit' ? v.minuten + ' Minuten' : v.text;
      if (v.st) return `<div class="card vorfertig ${v.st}"><span>${v.st === 'ja' ? '✓ Übernommen: ' + esc(wert) : (nurInfo ? 'Gelesen: ' : 'Weggelassen: ') + esc(v.titel)}</span><button class="textbtn" data-ki="vorweg" data-v="${v.id}">Rückgängig</button></div>`;
      return `<div class="card vor" data-vor="${v.id}"><div class="vorkopf"><b>${esc(v.titel)}</b>${nurInfo ? '' : `<span class="art ${v.herkunft}">${VART[v.herkunft]}</span>`}</div><p>${esc(v.grund)}</p>${alt ? `<p class="alt">Bisher: ${esc(alt)}</p>` : ''}
        ${nurInfo ? '' : v.stelle === 'nw' ? `<p><b>${esc(v.text)}</b></p>${v.id === 'nw' ? vergleich(p) : ''}` : v.stelle === 'zeit' ? `<label class="min"><input data-kiv="${v.id}" inputmode="numeric" value="${v.minuten || ''}" aria-label="${esc(v.titel)}"> Minuten</label>` : `<textarea rows="1" data-kiv="${v.id}" aria-label="${esc(v.titel)}">${esc(v.text)}</textarea>`}
        <div class="vorwahl">${nurInfo ? '' : `<button class="primary" data-ki="vorja" data-v="${v.id}">Übernehmen</button>`}<button class="secondary" data-ki="vornein" data-v="${v.id}">${nurInfo ? 'Gelesen' : 'Weglassen'}</button></div></div>`;
    };
    return gruppe(`Vorschläge der KI · ${n ? n + ' offen' : 'alle erledigt'}`, `${p.vor.length ? '' : '<p class="hint" style="margin:0">Zutaten, Mengen, Zeiten und Zubereitung passen zusammen. Es geht nur um die Nährwerte.</p>'}${n ? '<p class="hint" style="margin:0">Nichts davon steht im Rezept, solange du es nicht übernimmst. Den Text im Feld kannst du vorher ändern.</p>' : ''}${l.map(karte).join('')}`);
  }
  const vorOffen = p => p.vor ? alleVor(p).filter(v => !v.st && v.stelle !== 'hinweis').length : 0;
  function vPruefGesp() {
    const p = S.p, n = protokoll(p).length, chip = x => x.vid ? `<span class="art neu">${x.nr ? 'geändert' : 'ergänzt'}</span>` : '', an = a => p.vor.some(v => v.st === 'ja' && v.stelle === a);
    const ang = [an('menge') ? 'Menge: ' + p.menge + ' ' + p.einheit : '', ...p.vor.filter(v => v.st === 'ja' && v.stelle === 'zeit').map(v => `${ZEITWORT[v.zeitart]}: ${p.zeiten[v.zeitart].min} Minuten`)].filter(Boolean);
    return `<div class="screen ki kipruef"><header class="top"><div class="pruefkopf"><a class="iconbtn backbtn" href="#/" aria-label="Später weiter prüfen">${I.back}</a><h1>${p.vid ? 'Nährwerte prüfen' : 'Rezept prüfen'}</h1><span class="sub">Noch nichts geändert</span></div></header>
      <main class="content"><h2 class="rtitle" style="margin:4px 4px 0">${esc(p.name)}</h2><div id="p-vor">${vorHtml(p)}</div>
      ${ang.length ? gruppe('Angaben', `<div class="card">${ang.map(t => `<div class="festzeile"><span>${esc(t)}</span><span class="art neu">ergänzt</span></div>`).join('')}</div>`) : ''}
      ${gruppe('Zutaten', `<div class="card">${p.zutaten.filter(x => x.t.trim()).map(x => `<div class="festzeile${ingSplit(x.t).head ? ' zwischen' : ''}"><span>${esc(x.t)}</span>${chip(x)}</div>`).join('')}</div>`)}
      ${gruppe('Zubereitung', `<div class="card">${p.schritte.filter(x => x.t.trim()).map((x, i) => `<div class="festzeile"><span class="stepn">${i + 1}</span><span>${esc(x.t)}</span>${chip(x)}</div>`).join('')}</div>`)}
      ${gruppe('Nährwerte', naehrPruef(p))}</main>
      <div class="bottom">${S.weg ? '<span class="hint" style="color:var(--danger)">Alle Vorschläge gehen verloren. Zum Bestätigen noch einmal „Abbrechen“ tippen.</span>' : vorOffen(p) ? '<span class="hint mitte">Offene Vorschläge werden nicht gespeichert.</span>' : ''}<div class="zufuss"><button class="secondary" data-ki="verwerfen">Abbrechen</button><button class="primary" data-ki="uebernehmen">${n ? `${n} Änderung${n > 1 ? 'en' : ''} speichern` : 'Schließen'}</button></div></div></div>`;
  }
  /* Am gespeicherten Rezept: Knopf zum Prüfen und was früher ergänzt wurde */
  const FELDWORT = { serves: 'Menge', yieldUnit: 'Menge', ingredients: 'Zutaten', steps: 'Zubereitung', times: 'Zeiten', nutrition: 'Nährwerte' };
  const amRezept = r => {
    const k = r.vid && r.ki ? { ...r.ki, vorher: undefined } : r.ki, l = k?.liste || [], edit = S.hinweis === r.id && l.length > 0, aus = k?.aus && !l.length;
    const zeile = (x, i) => edit
      ? `<div class="hinwzeile"><textarea rows="3" data-kihinweis="${i}" data-id="${esc(r.id)}" aria-label="Hinweis ${i + 1}">${esc(x.t)}</textarea><button class="textbtn" data-ki="hinweisWeg" data-id="${esc(r.id)}" data-i="${i}" style="color:var(--danger)">${S.hinweisWeg ? 'Wirklich löschen' : 'Löschen'}</button>${S.hinweisWeg ? '<span class="hint" style="color:var(--danger)">Damit verschwindet auch „Stand vor der Prüfung zurückholen“.</span>' : ''}</div>`
      : `<div><span>${esc(x.t)}</span><small>${VART[x.h] || ''}${x.g ? ', von dir geändert' : ''}${x.vor ? ', vorher: ' + esc(x.vor) : ''}</small></div>`;
    const zurueck = k?.vorher && !edit ? `${S.wieder === r.id ? `<span class="hint" style="color:var(--danger)">Zurückgesetzt: ${[...new Set(Object.keys(k.vorher).map(f => FELDWORT[f]).filter(Boolean))].join(', ')}. Was du seitdem daran geändert hast, geht verloren. Zum Bestätigen noch einmal tippen.</span>` : ''}<button class="textbtn" data-ki="wieder" data-id="${esc(r.id)}">${S.wieder === r.id ? 'Ja, zurückholen' : 'Stand vor der Prüfung zurückholen'}</button>` : '';
    const liste = (l.length || k?.vorher) && !aus ? gruppe('Mit KI ergänzt', `<div class="card kierg">${l.length && k.am && !edit ? `<small>Stand ${fmtDate(k.am)}. Es gilt immer das Rezept oben.</small>` : ''}${l.map(zeile).join('')}${l.length ? `<button class="textbtn" data-ki="hinweise" data-id="${esc(r.id)}">${edit ? 'Fertig' : 'Hinweise ändern oder löschen'}</button>` : ''}${zurueck}</div>`) : '';
    if (r.vid) { // bei Varianten nur die Nährwerte, und nur solange sie fehlen oder nicht mehr passen
      const roh = view.recipes[r.id], v = VAR.aktiv(roh), kurz = VAR.kurz(v); if (!an() || !(r.ingredients || []).some(t => t.trim()) || VAR.gilt(roh, v) && !VAR.fehlend(v.nutrition).length) return liste;
      return liste + gruppe('Nährwerte ' + kurz + ' berechnen', `<div class="card kiprf"><button class="secondary" data-ki="pruefen" data-id="${esc(ganzId(r))}">Mit KI berechnen</button><p class="hint">Zutaten und Schritte von ${kurz} gehen dafür an Anthropic, ohne Fotos und ohne deine Notizen. Gespeichert wird erst nach deiner Prüfung.</p></div>`);
    }
    return liste + (pruefbar(r) ? gruppe('Rezept prüfen', `<div class="card kiprf"><button class="secondary" data-ki="pruefen" data-id="${esc(r.id)}">Mit KI prüfen und ergänzen</button><p class="hint">Das Rezept geht dafür an Anthropic, ohne Fotos und ohne deine Notizen. Geändert wird nur, was du danach übernimmst.</p></div>`) : '');
  };
  function vPruef() {
    if (S.p.gesp) return vPruefGesp();
    const p = S.p, n = offen(), d = (art, i, v = '') => `data-art="${art}" data-v="${v}" data-i="${i}"`;
    const zl = (x, art, i, v = '') => {
      const anp = x.angepasst ? `<div class="geprueft angepasst">${x.vorher ? 'Angepasst. Vorlage: ' + esc(x.vorher) : 'Neu durch deine Wünsche'}</div>` : '';
      const feld = `<div class="zeile">${art === 'schritte' ? `<span class="stepn nr">${i + 1}</span>` : ''}<textarea rows="1" data-kiz="${art}" data-v="${v}" data-i="${i}" class="${art === 'zutaten' && /:\s*$/.test(x.t) ? 'zwischen' : ''}" aria-label="${art === 'schritte' ? 'Schritt' : 'Zutat'} ${i + 1}">${esc(x.t)}</textarea><button class="weg" data-ki="zeileweg" ${d(art, i, v)} aria-label="Zeile löschen">×</button></div>${anp}`;
      if (x.vid) return `<div>${feld}<div class="geprueft">${x.nr ? 'geändert' : 'ergänzt'} · ${VART[p.vor.find(y => y.id === x.vid)?.herkunft] || ''}</div></div>`;
      if (!x.grund) return anp ? `<div>${feld}</div>` : feld;
      if (x.ok) return `<div>${feld}<div class="geprueft">✓ von dir geprüft</div></div>`;
      return `<div class="zweifel" data-zweifel><p>${esc(x.grund)}</p>${feld}<div class="wahl">${x.wahl.length ? x.wahl.map((w, j) => `<button data-ki="waehle" ${d(art, i, v)} data-w="${j}">${esc(w)}</button>`).join('') : `<button class="ok" data-ki="stimmt" ${d(art, i, v)}>Stimmt so</button>`}${x.stelle && S.fotos[x.stelle.seite - 1] ? `<button class="zeig" data-ki="zeig" ${d(art, i, v)}>Im Original zeigen</button>` : ''}</div></div>`;
    };
    const zeit = (a, lab, v = '') => { const z = wo({ v }, p).zeiten[a], u = unklar(z);
      return `<div class="field${u ? ' zweifel' : ''}"${u ? ' data-zweifel' : ''}>${u ? `<p>${esc(z.grund)}</p>` : ''}<label for="p-z-${v}${a}">${lab} (Minuten)</label><input id="p-z-${v}${a}" class="leer" data-kit="${a}" data-v="${v}" inputmode="numeric" value="${z.min || ''}" placeholder="${z.orig && z.vorlage ? esc(z.vorlage) : 'nicht angegeben'}">${z.vorlage ? `<span class="hint" style="padding:0">${z.angepasst ? 'An deine Wünsche angepasst' : 'In der Vorlage'}: ${esc(z.vorlage)}</span>` : ''}
        ${u ? `<div class="wahl">${z.wahl.map((w, j) => `<button data-ki="waehle" ${d('zeiten', a, v)} data-w="${j}">${esc(w.text)}</button>`).join('') || (z.min ? `<button class="ok" data-ki="stimmt" ${d('zeiten', a, v)}>Stimmt so</button>` : '')}<button class="zeig" data-ki="weglassen" ${d('zeiten', a, v)}>Weglassen</button></div>` : ''}</div>`; };
    const unter = (art, w, v = '') => `<div><button class="textbtn" data-ki="plus" data-art="${art}" data-v="${v}">+ ${w}</button>${S.del?.art === art && (S.del.v || '') === v ? '<button class="textbtn" data-ki="zurueckholen">Gelöschte Zeile zurückholen</button>' : ''}</div>`;
    const zeiten4 = v => zeit('arbeit', 'Arbeitszeit', v) + zeit('garen', 'Koch- oder Backzeit', v) + zeit('ruhe', 'Ruhezeit', v) + zeit('gesamt', 'Gesamt', v);
    const varHtml = v => `<div class="kivar" data-kivar="${v.id}"><div class="grouphead"><span class="grouptitle">${VAR.kurz(v)}</span></div><div class="card"><div class="field"><label for="p-vn-${v.id}">Name der Variante</label><input id="p-vn-${v.id}" data-kivn="${v.id}" value="${esc(v.name)}"></div>${v.zutaten.map((x, i) => zl(x, 'zutaten', i, v.id)).join('')}</div>${unter('zutaten', 'Zutat', v.id)}
      <div class="card">${VAR.holen(p.zutaten.map(x => x.t), v.zutaten.map(x => x.t), `data-kiholen="${v.id}"`)}</div>
      ${v.schritte ? gruppe('Eigene Zubereitung', `<div class="card">${v.schritte.map((x, i) => zl(x, 'schritte', i, v.id)).join('')}</div>${unter('schritte', 'Schritt', v.id)}`) : '<p class="hint" style="margin:0">Zubereitung wie oben.</p>'}
      ${v.zeiten ? gruppe('Eigene Zeiten', `<div class="card">${zeiten4(v.id)}</div>`) : ''}
      ${gruppe('Nährwerte ' + VAR.kurz(v), `<div data-vnw="${v.id}">${naehrVar(p, v)}</div>`)}
      <button class="textbtn danger" data-ki="varweg" data-v="${v.id}">${S.varweg === v.id ? VAR.kurz(v) + ' wirklich weglassen?' : VAR.kurz(v) + ' weglassen'}</button></div>`, mv = vl(p).length > 0;
    return `<div class="screen ki kipruef"><header class="top"><div class="pruefkopf"><a class="iconbtn backbtn" href="#/" aria-label="Später weiter prüfen">${I.back}</a><h1>Bitte prüfen</h1><span class="sub">Noch nicht gespeichert</span></div>
      ${S.orig && S.fotos.length ? `<div class="vorlage" id="vorlage" tabindex="0" aria-label="Originalvorlage">${S.fotos.map((f, i) => `<div class="seite"><img src="${f.url}" alt="Originalseite ${i + 1}">${S.ort && S.ort.seite === i + 1 ? `<span class="marke" style="top:${S.ort.oben}%"></span>` : ''}</div>`).join('')}</div>` : ''}
      ${p.art === 'link' ? `<div class="streifen"><a class="textbtn kilink" href="${esc(p.quelle && /^https?:/i.test(p.quelle) ? p.quelle : S.link || '#')}" target="_blank" rel="noopener">Originalseite öffnen</a></div>` : p.art === 'text' ? `<details class="streifen quelltext"><summary class="textbtn">Kopierten Text ansehen</summary><div>${esc(p.text || '')}</div></details>` : `<div class="streifen"><button class="textbtn" data-ki="orig">Original ${S.orig ? 'ausblenden' : 'einblenden'}</button><button class="textbtn" data-ki="gross">Groß ansehen</button></div>`}</header>
      <main class="content">
      ${p.sprache ? `<p class="hint" id="p-sprache" style="margin:0">Übersetzt aus: ${esc(p.sprache)}. Bitte mit dem Original vergleichen. Umrechnungen in Klammern sind ungefähr.</p>` : ''}
      ${wunschHtml(p)}
      <div id="p-vor">${vorHtml(p)}</div>
      ${gruppe(mv ? 'Gemeinsame Zutaten' : 'Zutaten', `<div class="card">${p.zutaten.map((x, i) => zl(x, 'zutaten', i)).join('')}</div>${unter('zutaten', 'Zutat')}`)}
      ${gruppe(mv ? 'Gemeinsame Zubereitung' : 'Zubereitung', `<div class="card">${p.schritte.map((x, i) => zl(x, 'schritte', i)).join('')}</div>${unter('schritte', 'Schritt')}`)}
      ${mv ? gruppe('Varianten', `<p class="hint" style="margin:0">Jede Variante gilt zusammen mit den gemeinsamen Zutaten für die ganze Menge.</p>${p.varianten.map(varHtml).join('')}`) : ''}
      ${gruppe('Angaben', `<div class="card"><div class="field"><label for="p-name">Name</label><input id="p-name" data-kif="name" value="${esc(p.name)}"></div>
        <div class="field"><label for="p-kat">Kategorie</label><select id="p-kat" data-kif="kat"><option value="">Ohne Kategorie</option>${view.cats.map(c => `<option value="${esc(c.id)}"${c.id === p.kat ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
        <div class="field"><label for="p-menge">Menge (für wie viele?)</label><div class="mengerow"><input class="leer" id="p-menge" data-kif="menge" inputmode="numeric" maxlength="2" value="${esc(p.menge)}" placeholder="nicht angegeben"><select data-kif="einheit" aria-label="Einheit der Menge">${MENGE.map(u => `<option${u === p.einheit ? ' selected' : ''}>${u}</option>`).join('')}</select></div>${p.mengeVorlage ? `<span class="hint" style="padding:0">In der Vorlage: ${esc(p.mengeVorlage)}</span>` : ''}</div>
        <div class="field"><label for="p-quelle">Quelle (Link oder Buch)</label><input class="leer" id="p-quelle" data-kif="quelle" value="${esc(p.quelle)}" placeholder="nicht angegeben"></div>
        <div class="field"><label for="p-notizen">Notizen (Tipps und Hinweise)</label><textarea class="leer" id="p-notizen" data-kif="notizen" rows="2" placeholder="keine in der Vorlage">${esc(p.notizen)}</textarea></div></div>`)}
      ${S.bild ? gruppe(p.art === 'pdf' ? 'Bild aus dem PDF' : 'Bild der Webseite', `<div class="card webbild"><img src="${S.bild.url}" alt="Rezeptbild"${p.ohneBild ? ' class="aus"' : ''}><button class="secondary" data-ki="bildweg">${p.ohneBild ? 'Doch übernehmen' : 'Bild weglassen'}</button><p class="hint">${p.ohneBild ? 'Das Rezept wird ohne Bild gespeichert.' : p.art === 'pdf' ? 'Wird als Rezeptbild gespeichert. Das Original-PDF bleibt am Rezept.' : 'Nur für euren privaten Gebrauch. Die Herkunft steht danach in den Notizen.'}</p></div>`) : ''}
      ${gruppe('Zeiten', `<div class="card">${zeiten4('')}</div><p class="hint" style="margin:0">Die App zählt hier nichts zusammen, weil Zeiten auch gleichzeitig laufen können.</p>`)}
      ${mv ? '' : gruppe('Nährwerte', naehrPruef(p))}</main>
      <div class="bottom">${S.weg ? '' : wunschOffen(p)}${S.weg ? `<span class="hint" style="color:var(--danger)">${p.art === 'foto' || !p.art ? 'Ergebnis und Fotos werden' : 'Das Ergebnis wird'} gelöscht. Zum Bestätigen noch einmal „Verwerfen“ tippen.</span>` : vorOffen(p) && !n ? '<span class="hint mitte">Offene Vorschläge werden nicht gespeichert.</span>' : ''}<div class="zufuss"><button class="secondary danger" data-ki="verwerfen"${S.speichert ? ' disabled' : ''}>Verwerfen</button><button class="primary" data-ki="uebernehmen"${S.speichert ? ' disabled' : ''}>${S.speichert ? 'Wird gespeichert …' : n ? `${n} Stelle${n > 1 ? 'n' : ''} klären` : 'Übernehmen'}</button></div></div></div>`;
  }
  const ansicht = () => S.lauf ? vLauf() : S.p ? vPruef() : S.fehler ? vFehler() : S.auswahl ? vAuswahl() : `<div class="screen ki"><header class="top">${topBar('#/', 'Rezepte')}<h1>Nichts zu prüfen</h1></header><main class="content"><a class="primary" href="#/neu">Neues Rezept</a></main></div>`;
  const karte = () => S.auswahl && !S.p && !S.lauf ? `<a class="card kikarte" href="#/ki">${I.doc}<span class="listtext"><span class="listname">${esc(clean1(S.pdf.name))}</span><span class="liststat">${(n => n === 1 ? 'Noch 1 Rezept' : `Noch ${n} Rezepte`)(S.auswahl.filter(x => !x.id).length)} im PDF</span></span><span class="chev">${I.chev}</span></a>` : S.p || S.lauf ? `<a class="card kikarte" href="#/ki">${I.camera}<span class="listtext"><span class="listname">${S.lauf ? S.lauf.pruef ? 'KI prüft gerade ein Rezept' : 'KI liest gerade ein Rezept' : esc(S.p.name || 'Ausgelesenes Rezept')}</span><span class="liststat">${S.lauf ? 'Bitte die App offen lassen' : S.p.gesp ? 'Vorschläge der KI ansehen, noch nichts geändert' : 'noch nicht geprüft und nicht gespeichert'}</span></span><span class="chev">${I.chev}</span></a>` : '';
  const neuHtml = () => !an() ? '' : `${belegt() ? '' : `<div class="field src-pdf" id="ki-pdf" aria-live="polite">${pdfInfo()}</div>`}<div class="field src-foto">${belegt() ? '<span class="hint" style="padding:0">Bitte zuerst das ausgelesene Rezept prüfen.</span>' : `${S.fotos.length ? `<div class="fotos">${S.fotos.map((f, i) => `<div><img src="${f.url}" alt="Foto ${i + 1}"><button data-ki="fotoweg" data-i="${i}" aria-label="Foto ${i + 1} entfernen"><span>×</span></button></div>`).join('')}</div>` : ''}
      ${S.fotos.length < MAX_FOTOS ? `<label class="secondary filebtn">${I.camera} ${S.fotos.length ? 'Weitere Seite' : 'Foto aufnehmen oder wählen'}<input type="file" accept="image/*" multiple id="n-foto" hidden></label>` : ''}<span class="hint" style="padding:0">Bis zu ${MAX_FOTOS} Seiten eines Rezepts. Gerade und ohne Schatten fotografieren.</span>`}</div>${belegt() ? '' : wunschFeld('src-foto src-pdf src-web')}`;
  const neuKnopf = () => !an() ? '' : `<div class="kistart">${belegt() ? karte() : `<button class="primary bigbtn" data-ki="starten">Mit KI auslesen</button><p class="hint mitte" style="margin:4px 0 0"><span class="src-foto">${S.fotos.length > 1 ? 'Die Fotos gehen' : 'Das Foto geht'}</span><span class="src-pdf">Die Seiten des PDF gehen</span><span class="src-web">Der Text geht</span> dafür an Anthropic. Gespeichert wird erst nach deiner Prüfung.</p>`}</div>`;
  const originale = r => (r.originals || []).length ? `<section class="group"><div class="grouphead"><span class="grouptitle">Original</span></div><div class="card"><button class="row kirow" data-ki="original" data-id="${esc(r.id)}">${I.camera}<span class="listtext"><span class="listname">Originalfoto${r.originals.length > 1 ? 's' : ''} ansehen</span><span class="liststat">${r.originals.length > 1 ? r.originals.length + ' Seiten, ' : ''}beim Rezept gespeichert</span></span><span class="chev">${I.chev}</span></button></div></section>` : '';

  /* ---------- Einstellungen ---------- */
  async function standHolen() {
    if (S.laedt || !an() || !code() || Date.now() - S.standAt < 60000 && S.stand) return;
    S.laedt = true; S.standAt = Date.now();
    const stop = new AbortController(), uhr = setTimeout(() => stop.abort(), 15000), c = code();
    let s; try { s = await (await fetch(DIENST + '/v1/stand', { signal: stop.signal, cache: 'no-store', referrerPolicy: 'no-referrer', headers: { Authorization: 'Bearer ' + c } })).json(); } catch (e) { s = { fehler: navigator.onLine === false ? 'offline' : 'verbindung' }; }
    clearTimeout(uhr); S.laedt = false; if (c !== code()) return; S.stand = s; if (route().v === 'settings' && !typing()) render();
  }
  /** Verbrauch wieder ab 0 zählen. Die Zahl kommt immer vom Dienst, nie aus der App. */
  async function zuruecksetzen() {
    if (S.nullen === 'laeuft') return;
    if (navigator.onLine === false) { toast('Kein Internet. Es wurde nichts zurückgesetzt.'); return; }
    S.nullen = 'laeuft'; render();
    const c = code(), stop = new AbortController(), uhr = setTimeout(() => stop.abort(), 15000); let s;
    try { s = await (await fetch(DIENST + '/v1/zuruecksetzen', { method: 'POST', signal: stop.signal, cache: 'no-store', referrerPolicy: 'no-referrer', headers: { Authorization: 'Bearer ' + c } })).json(); } catch (e) { s = { fehler: 'verbindung' }; }
    clearTimeout(uhr); S.nullen = ''; if (c !== code()) return;
    const ok = typeof s.gesamtUsd === 'number'; S.stand = ok ? s : null; S.standAt = ok ? Date.now() : 0; // sonst den wahren Stand neu holen
    toast(ok ? 'Verbrauch zurückgesetzt' : s.fehler === 'laeuft' ? 'Gerade läuft noch ein KI-Auftrag. Bitte in ein paar Minuten noch einmal.' : 'Das hat nicht geklappt. Bitte den angezeigten Verbrauch prüfen.');
    if (route().v === 'settings') render();
  }
  const geld = n => n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' $';
  const SPERRE = { kosten_ueber_reservierung: 'Ein Auftrag war teurer als vorher berechnet.', kosten_unbekannt: 'Bei einem Auftrag kam keine brauchbare Kostenangabe zurück.', kasse_neu: 'Der bisherige Verbrauch ist dem Dienst nicht bekannt.' };
  const warnung = (t, x) => `<div class="card kiwarn"><div class="para"><b>${t}</b><br>${x}</div></div>`;
  function kiSaldoLesen(raw) {
  const x = raw.trim().replace(',', '.');
  return /^\d{1,7}(?:\.\d{1,2})?$/.test(x) ? Math.round(Number(x)*100) : null;
}
function kiSaldoStand(s) {
  return s && !s.fehler && Number.isFinite(s.gesamtUsd) && s.gesamtUsd >= 0 &&
    Number.isFinite(s.gesamtlimitUsd) && s.gesamtlimitUsd >= 0;
}
function kiSaldoSpeichern() {
  const s = S.stand, cents = kiSaldoLesen($('#ki-saldo')?.value || '');
  if (cents === null) return toast('Bitte einen Betrag wie 12,50 eingeben.');
  if (!kiSaldoStand(s)) return toast('Bitte zuerst den Verbrauch aktualisieren.');
  const at = Date.now();
  lsSet('kiSaldo', { cents, at, verbrauch: s.gesamtUsd, seit: s.seit || '' });
  if (lsGet('kiSaldo', null)?.at !== at) return toast('Speichern auf diesem Gerät fehlgeschlagen.');
  render();
}
function kiSaldoVergleich(s, b) {
  if (!b || !Number.isSafeInteger(b.cents) || b.cents < 0 || !Number.isFinite(b.verbrauch) || !Number.isFinite(b.at)) return '';
  if (!kiSaldoStand(s)) return 'Vergleich erst möglich, wenn Verbrauch und Grenze vorliegen.';
  if ((s.seit || '') !== b.seit || s.gesamtUsd < b.verbrauch) return 'Zähler wurde zurückgesetzt. Bitte das aktuelle Guthaben neu eintragen.';
  const rest = Math.max(0, b.cents - Math.round((s.gesamtUsd - b.verbrauch)*100));
  const limit = Math.round(s.gesamtlimitUsd*100);
  const offen = Math.max(0, Math.round((s.gesamtlimitUsd - s.gesamtUsd)*100));
  const hinweis = limit > rest ? warnung('Kostengrenze höher als das geschätzte Guthaben',
    offen > rest ? 'Für das verbleibende Budget fehlen voraussichtlich ' + geld((offen-rest)/100) + '.' :
    'Das noch verfügbare Budget ist voraussichtlich gedeckt.') : '';
  return hinweis + '<div class="card"><div class="para">Geschätztes Guthaben <b>' + geld(rest/100) +
    '</b><br>Bis zur Kostengrenze übrig <b>' + geld(offen/100) + '</b><br><span class="hint">Eingetragen am ' +
    new Date(b.at).toLocaleDateString('de-DE') + ' · ' + geld(b.cents/100) + '</span></div></div>';
}
function kiSaldoFeld(s) {
  const b = lsGet('kiSaldo', null);
  return `<div aria-live="polite">${kiSaldoVergleich(s,b)}</div>
    <div class="card"><div class="field"><label for="ki-saldo">Guthaben bei Anthropic in US-Dollar</label>
    <span class="hint">Aktuellen Betrag beim Anbieter ablesen und hier eintragen. Nur auf diesem Gerät gespeichert. Die Schätzung zieht den weiteren Verbrauch dieser App ab. Nach Aufladungen oder anderen Ausgaben bitte neu eintragen.</span>
    ${kiSaldoStand(s) ? '<input id="ki-saldo" inputmode="decimal" autocomplete="off" placeholder="z. B. 12,50" maxlength="10">' : ''}
    <div class="kiknoepfe">${kiSaldoStand(s) ? '<button type="button" class="secondary" data-ki="saldoSet">Speichern und prüfen</button>' : ''}
    ${b ? '<button type="button" class="textbtn" data-ki="saldoDel">Eintrag entfernen</button>' : ''}</div></div></div>`;
}
function zustand() {
    const s = S.stand; if (!s) return '<div class="card"><div class="para">Verbrauch wird geholt …</div></div>';
    const t = { zugangscode: ['Zugangscode stimmt nicht', 'Der Code auf diesem Gerät passt nicht zu dem bei Cloudflare. Direkt nach dem Hinterlegen dauert es etwa eine Minute, bis er überall gilt.'], zu_viele_versuche: ['Sperre nach falschen Codes', 'Der Zugangscode war zu oft falsch. Der Dienst macht für deinen Internetanschluss 15 Minuten Pause. Danach geht es von selbst weiter.'], nicht_eingerichtet: ['Noch kein Zugangscode bei Cloudflare', 'Bitte den Code dort als ZUGANGSCODE hinterlegen.'], einstellung_fehlt: ['Einstellung ungültig', 'Bei Cloudflare fehlt ein gültiger Wert für GESAMTLIMIT_USD. Erlaubt sind höchstens zwei Nachkommastellen.'], offline: ['Kein Internet', 'Der Verbrauch kann gerade nicht geholt werden.'] }[s.fehler];
    const nochmal = '<button class="secondary" data-ki="standNeu">Noch einmal prüfen</button>';
    if (s.fehler) return warnung(...(t || ['Dienst nicht erreichbar', 'Der KI-Dienst antwortet gerade nicht. Bitte später noch einmal prüfen.'])) + nochmal;
    const sp = s.sperre, voll = s.gesamtUsd !== null && s.gesamtUsd >= s.gesamtlimitUsd;
    return `${sp ? warnung('Sicherheitssperre aktiv', `${SPERRE[sp.grund] || 'Bei einem Auftrag passten die Kosten nicht zur Berechnung.'} Bis das geklärt ist, nimmt der Dienst keine KI-Aufträge an. Bitte im Projekt „Rezepte-App“ Bescheid geben. ${sp.nummer ? `Aufheben erst nach der Klärung: bei Cloudflare SPERRE_FREIGABE auf ${Number(sp.nummer)} setzen.` : ''}`) + nochmal : !s.kiAktiv ? warnung('KI ist bei Cloudflare ausgeschaltet', 'Dort steht KI_AKTIV auf „nein“. Es werden keine Aufträge angenommen.') : voll ? warnung('Kostengrenze erreicht', 'Es werden keine KI-Aufträge mehr angenommen, bis du die Grenze erhöhst.') : ''}
      <div class="card"><div class="para"><div class="wert"><span>Bisher verbraucht</span><b>${s.gesamtUsd === null ? 'unbekannt' : geld(s.gesamtUsd)} von ${geld(s.gesamtlimitUsd)}</b></div><div class="balken"><i style="width:${Math.min(100, (s.gesamtUsd || 0) / (s.gesamtlimitUsd || 1) * 100)}%"></i></div></div>
      ${s.letzterUsd === null ? '' : `<div class="para" style="border-top:1px solid var(--line2)"><div class="wert"><span>Letzter Auftrag</span><b>${geld(s.letzterUsd)}</b></div></div>`}
      ${!s.seit || !(s.gesamtUsd > 0) ? '' : S.nullen ? `<div class="field"><span>Verbrauch auf 0,00 $ zurücksetzen?</span><span class="hint" style="padding:0">Gilt für beide iPhones. Das Budget bis zur Kostengrenze beginnt von vorn. Dein Guthaben bei Anthropic ändert sich nicht.</span><div class="kiknoepfe"><button class="secondary danger" data-ki="nullJa"${S.nullen === 'laeuft' ? ' disabled' : ''}>${S.nullen === 'laeuft' ? 'Wird zurückgesetzt …' : 'Ja, zurücksetzen'}</button><button class="secondary" data-ki="nullNein"${S.nullen === 'laeuft' ? ' disabled' : ''}>Abbrechen</button></div></div>` : '<div class="kinull"><button class="textbtn danger" data-ki="nullen">Zurücksetzen</button></div>'}</div>`;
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
      <p class="hint" style="margin:0">${an() ? 'Fotos, PDF-Seiten und Webseiten gehen nur an Anthropic, wenn du „Mit KI auslesen“ antippst.' : 'Ausgeschaltet. „Neues Rezept“ sieht aus wie bisher.'}</p>`)
      + (an() && c && !neu ? gruppe('Kosten', `${zustand()}<div class="card">${link(CLOUDFLARE, 'Kostengrenze bei Cloudflare ändern')}<div class="para" style="overflow-wrap:anywhere">In Cloudflare den Worker <b>rezepte-ki</b> wählen. Unter <b>Settings → Runtime variables and secrets → Production</b> bei <b>GESAMTLIMIT_USD</b> auf den Stift tippen. Betrag in US-Dollar ohne $-Zeichen eingeben, z. B. 15.50, und mit <b>Deploy</b> bestätigen. Fehlt der Eintrag, über „Add variable“ als Text anlegen.</div>${link(GUTHABEN, 'Guthaben bei Anthropic ansehen')}</div>${kiSaldoFeld(S.stand)}<p class="hint" style="margin:0">${S.stand?.seit ? `Erfasst seit ${S.stand.seit.split('-').map(Number).reverse().join('.')}. ` : ''}Den aktuellen Kontostand siehst du bei Anthropic.</p>`) : '');
  }
  const beschaeftigt = () => !!S.lauf || S.speichert || (route().v === 'new' && (S.fotos.length > 0 || !!S.pdf));
  return { WERTE, HERKUNFT, an, name: () => S.fotos.length || S.link || S.text || S.pdf ? S.name : '', link: () => S.link, text: () => S.text, entwurf: () => !!(S.p || S.auswahl), adresse, pdfDatei: () => S.pdf?.daten ? new File([S.pdf.daten], S.pdf.name, { type: 'application/pdf' }) : null, laden, allesWeg, nachziehen, amRezept, ansicht, karte, neuHtml, neuKnopf, originale, einstellungen, beschaeftigt, laeuft: () => !!S.lauf, verlassen: () => { if (!['new', 'ki', 'settings'].includes(route().v) && !belegt()) S.wunsch = ''; S.wieder = null; S.codeWeg = false; if (S.nullen === 'frage') S.nullen = ''; S.neuerCode = ''; S.weg = false; zu(); }, rechne, uebertragen, rezeptAus };
})();
