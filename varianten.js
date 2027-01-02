/* Rezeptvarianten (ab V80): ein Rezept mit gemeinsamen Zutaten und beliebig vielen Varianten „Var. A“, „Var. B“ …
   Gespeichert in recipe.varianten = [{ id:'a', name, ingredients, steps?, times?, nutrition?, nutritionBasis?, nwBasis? }]. Die gemeinsamen Zutaten stehen nur in recipe.ingredients.
   Wird vor app.js geladen und nutzt dessen Hilfen erst beim Aufruf. Rezepte ohne Varianten werden hier nie verändert. */
'use strict';
const VAR = (() => {
  const ABC = 'abcdefghijklmnopqrstuvwxyz', FORM = 1;
  const hat = r => Array.isArray(r?.varianten) && r.varianten.length > 0;
  const kurz = v => 'Var. ' + String(v.id).toUpperCase();
  const label = v => kurz(v) + (v.name ? ' – ' + v.name : '');
  const kopf = v => 'Zutaten ' + kurz(v) + ':';
  const istKopf = t => /:\s*$/.test(t) && String(t).trim().length < 60;
  const echte = l => (l || []).map(t => String(t).trim()).filter(t => t && !istKopf(t));
  /** Alle Zutaten einer Variante: die gemeinsamen, danach die eigenen unter einer Zwischenüberschrift */
  const zutaten = (r, v) => [...(r.ingredients || []), ...((v.ingredients || []).length ? [kopf(v), ...v.ingredients] : [])];
  /** Die Variante als vollständiges Rezept. So arbeiten Ansicht, Kochen, PDF und Nährwertrechnung ohne Sonderwege. */
  function mit(r, v) {
    const { varianten, vorVarianten, nutrition, nutritionBasis, nwBasis, ...rest } = r;
    return { ...rest, ingredients: zutaten(r, v), steps: v.steps || r.steps || [], times: v.times !== undefined ? v.times : r.times, nutrition: v.nutrition || null, nutritionBasis: v.nutritionBasis || null, nwBasis: v.nwBasis || null, vid: v.id, vlabel: label(v) };
  }
  const gleich = (a, b) => JSON.stringify(echte(a).sort()) === JSON.stringify(echte(b).sort());
  /** Gelten die gespeicherten Nährwerte genau für die heutigen Zutaten und die heutige Menge? */
  const gilt = (r, v) => !!(v.nutrition && v.nutritionBasis && (v.nutritionBasis.serves || null) === (r.serves || null) && gleich(v.nutritionBasis.ingredients, zutaten(r, v)));
  const fehlend = n => KI.WERTE.filter(([k]) => n?.port?.[k] == null).map(x => x[1].replace('davon ', ''));

  /* ---------- Auswahl auf diesem Gerät ---------- */
  let wahl = null;
  const wahlen = () => wahl ||= lsGet('varWahl', {});
  const waehle = (id, vid) => { wahlen()[id] = vid; lsSet('varWahl', wahl); };
  const aktiv = r => r.varianten.find(v => v.id === wahlen()[r.id]) || r.varianten[0];
  const zeig = r => hat(r) ? mit(r, aktiv(r)) : r;
  const alle = r => hat(r) ? r.varianten.map(v => mit(r, v)) : [r];
  /** Schlüssel für den Kochfortschritt: je Variante ein eigener */
  const lauf = x => typeof x === 'string' ? (hat(view.recipes[x]) ? x + '~' + aktiv(view.recipes[x]).id : x) : x.vid ? x.id + '~' + x.vid : x.id;

  /* ---------- Nährwerte nachrechnen, ohne KI ---------- */
  function frisch(r, v, zwang) {
    if (!v.nutrition || !v.nwBasis || (!zwang && gilt(r, v))) return v;
    const l = zutaten(r, v), nb = clone(v.nwBasis), b = v.nutritionBasis || {};
    for (const t of echte(l)) if (!nb.zeilen.some(z => z.t === t)) { // in einer anderen Variante schon bekannt?
      const z = (r.varianten || []).filter(x => x.id !== v.id).flatMap(x => x.nwBasis?.zeilen || []).find(z => z.t === t); if (z) nb.zeilen.push(clone(z));
    }
    const neu = KI.nachziehen({ ...mit(r, v), ki: null, nwBasis: nb, ingredients: b.ingredients || [], serves: b.serves || null }, { ingredients: l, serves: r.serves || null, yieldUnit: r.yieldUnit });
    const n = neu.nutrition; if (!n) return v;
    const fremd = (n.ohne || []).some(x => !(nb.ohne || []).includes(x)), fest = ['g100', 'port'].some(g => Object.entries(n.src?.[g] || {}).some(([k, h]) => (h === 'h' || h === 'o') && n[g]?.[k] != null));
    const aus = { ...v, nutrition: n, nwBasis: nb };
    if (!fremd && !fest) aus.nutritionBasis = { ingredients: l, serves: r.serves || null }; // sonst gelten sie erst nach einer Bestätigung oder neuen Berechnung
    return aus;
  }
  /** Änderungen je Variante eintragen: { a: { name:'…' }, b: null (löschen), c: { neu:true, … } }. null bei einem Feld löscht es. So bleiben gleichzeitige Änderungen an anderen Varianten erhalten. */
  function anwenden(r, vars) {
    if (!hat(r)) return; // auf einem anderen Gerät schon aufgelöst
    let l = r.varianten.map(v => ({ ...v }));
    for (const [vid, p] of Object.entries(vars)) {
      let v = l.find(x => x.id === vid); if (!p) { l = l.filter(x => x !== v); continue; }
      const { neu, ...felder } = clone(p); if (neu) { const id = v ? frei(l) : vid; if (!id) continue; l.push(v = { id }); }
      if (v) { Object.assign(v, felder); for (const k in v) if (v[k] === null) delete v[k]; }
    }
    r.varianten = l.sort((a, b) => a.id < b.id ? -1 : 1); if (!l.length) zurueck(r);
  }
  /** Letzte Variante gelöscht: wieder das Rezept von vorher, mit dessen Nährwerten, wenn die Zutaten noch dieselben sind */
  function zurueck(r) {
    const a = r.vorVarianten, wie = a && gleich(a.ingredients, r.ingredients) && (a.serves || null) === (r.serves || null);
    Object.assign(r, { varianten: null, vorVarianten: null, nutrition: wie ? a.nutrition : null, nutritionBasis: wie ? a.nutritionBasis : null, nwBasis: wie ? a.nwBasis : null });
  }
  const unterschied = (a, b) => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map(k => [k, b[k] ?? null]));
  /** Zu einer Änderung am Rezept (gemeinsame Zutaten, Menge, Varianten) die nachgerechneten Nährwerte je Variante ergänzen */
  function nachziehen(r, op) {
    const patch = op.patch || {}; if (!op.vars && !['ingredients', 'serves', 'yieldUnit', 'varianten'].some(f => f in patch)) return null;
    const neu = { ...clone(r), ...clone(patch) }, vars = { ...op.vars }; if (op.vars) anwenden(neu, op.vars); if (!hat(neu)) return op.vars || null;
    for (const v of neu.varianten) { const d = unterschied(v, frisch(neu, v, 'yieldUnit' in patch && patch.yieldUnit !== r.yieldUnit)); if (Object.keys(d).length) vars[v.id] = { ...vars[v.id], ...d }; }
    return Object.keys(vars).length ? vars : null;
  }
  /** Nach einem Abgleich: Hat ein anderes Gerät gemeinsame Zutaten geändert, werden die Nährwerte hier nachgerechnet */
  function pflege() {
    for (const r of Object.values(view.recipes)) if (hat(r)) { const vars = {}; for (const v of r.varianten) { const d = unterschied(v, frisch(r, v)); if (Object.keys(d).length) vars[v.id] = d; } if (Object.keys(vars).length) commit({ t: 'setRecipe', id: r.id, patch: {}, vars }, true); }
  }

  /* ---------- Übergabe an GutEssen: jede Variante zusätzlich als fertiges Rezept in der Datei ----------
     GutEssen liest nur ganze Rezepte. Die abgeleiteten Einträge entstehen beim Hochladen und werden beim Laden wieder entfernt; in GutKochen sieht man sie nie. */
  function ableiten(r, v) {
    const m = mit(r, v), ok = gilt(r, v);
    return { id: r.id + '~' + v.id, varVon: r.id, varF: FORM, name: (r.name || 'Ohne Namen') + ' – ' + label(v), kind: '', cat: r.cat || '', serves: r.serves || null, yieldUnit: r.yieldUnit || 'Personen', ingredients: m.ingredients, steps: m.steps, ...(m.times ? { times: m.times } : {}),
      ...(ok ? { nutrition: v.nutrition, nutritionBasis: { ingredients: m.ingredients, serves: r.serves || null } } : {}), ...(r.nutritionMethod ? { nutritionMethod: r.nutritionMethod } : {}), created: r.created || '' };
  }
  const istAbgeleitet = (id, x) => !!x && typeof x === 'object' && typeof x.varVon === 'string' && id.startsWith(x.varVon + '~');
  function erwartet(doc) {
    const o = {}; for (const r of Object.values(doc.recipes)) if (hat(r) && r.kind !== 'notiz') for (const v of r.varianten) { const a = ableiten(r, v); o[a.id] = a; } return o;
  }
  /** Fertig zum Hochladen */
  const hinaus = doc => ({ ...doc, recipes: { ...doc.recipes, ...erwartet(doc) } });
  /** Beim Laden: Abgeleitetes entfernen. Hat eine ältere App so einen Eintrag bearbeitet, wird daraus ein eigenes Rezept, damit nichts verloren geht. */
  function herein(doc) {
    for (const [id, x] of Object.entries(doc.recipes)) {
      if (!x || x.varVon === undefined) continue;
      if (!istAbgeleitet(id, x)) { delete x.varVon; delete x.varF; continue; } // in einer älteren App kopiert: ganz normales Rezept
      delete doc.recipes[id];
      const r = doc.recipes[x.varVon];
      if (x.updated) { const { varVon, varF, ...rest } = x, nid = id.replace('~', '-') + '-' + (Date.parse(x.updated) || 0).toString(36); doc.recipes[nid] = { ...rest, id: nid, name: x.name + ' (geändert)' }; }
      if (r && (x.cooked || '') > (r.cooked || '')) r.cooked = x.cooked;
      if (r && x.planned && !r.planned) r.planned = x.planned;
    }
    return doc;
  }
  /** Stehen in der geladenen Datei genau die richtigen abgeleiteten Einträge? */
  function stimmt(roh) {
    const da = Object.entries(roh?.recipes || {}).filter(([id, x]) => istAbgeleitet(id, x)); if (da.some(([, x]) => x.varF > FORM)) return true; // neuere App ist zuständig
    const soll = erwartet(ensureDoc(clone(roh))), ids = Object.keys(soll), flach = x => JSON.stringify(Object.entries(x).sort(([a], [b]) => a < b ? -1 : 1));
    return da.length === ids.length && da.every(([id, x]) => soll[id] && flach(x) === flach(soll[id]));
  }

  /* ---------- Anlegen, ändern, löschen ---------- */
  const rez = () => view.recipes[route().id];
  const frei = l => [...ABC].find(x => !l.some(v => v.id === x));
  const aendere = (id, vars, patch = {}, still) => commit({ t: 'setRecipe', id, patch, vars }, still);
  const setze = (id, vid, patch, still) => aendere(id, { [vid]: Object.fromEntries(Object.entries(patch).map(([k, x]) => [k, x ?? null])) }, {}, still);
  function anlegen(id) {
    const r = view.recipes[id];
    if (!hat(r)) { // die bisherigen Nährwerte gelten zu Beginn für beide Varianten, denn die Zutaten sind noch dieselben
      const nb = r.nutritionBasis, nw = r.nutrition ? { nutrition: r.nutrition, nutritionBasis: nb || { ingredients: r.ingredients, serves: r.serves || null }, ...(r.nwBasis ? { nwBasis: r.nwBasis } : {}) } : {};
      const vor = Object.fromEntries(['ingredients', 'serves', 'nutrition', 'nutritionBasis', 'nwBasis'].map(f => [f, r[f] ?? null]));
      waehle(id, 'a'); commit({ t: 'setRecipe', id, patch: clone({ varianten: ['a', 'b'].map(x => ({ id: x, name: '', ingredients: [], ...nw })), nutrition: null, nutritionBasis: null, nwBasis: null, vorVarianten: vor }) }); return;
    }
    const nid = frei(r.varianten); if (!nid) { toast('Mehr Varianten gehen nicht'); return; }
    const q = r.varianten.find(v => v.nwBasis && gilt(r, v) && !['g100', 'port'].some(g => Object.values(v.nutrition.src?.[g] || {}).some(h => h === 'h' || h === 'o')));
    waehle(id, nid); aendere(id, { [nid]: clone({ neu: true, name: '', ingredients: [], ...(q ? { nutrition: q.nutrition, nutritionBasis: q.nutritionBasis, nwBasis: q.nwBasis } : {}) }) });
  }
  function loeschen(id, vid) { frage = null; aendere(id, { [vid]: null }); toast('Variante gelöscht'); }
  /** Nur noch eine Variante übrig: daraus wieder ein normales Rezept machen, ohne etwas zu verlieren */
  function aufloesen(id) {
    const r = view.recipes[id], v = r.varianten[0], ingredients = [...r.ingredients, ...(v.ingredients || [])], ok = gilt(r, v); frage = null;
    commit({ t: 'setRecipe', id, patch: clone({ varianten: null, vorVarianten: null, ingredients, steps: v.steps || r.steps, ...(v.times !== undefined ? { times: v.times } : {}), nutrition: v.nutrition || null, nutritionBasis: ok ? { ingredients, serves: r.serves || null } : v.nutritionBasis || null, nwBasis: v.nwBasis || null }) }); toast('Jetzt wieder ein Rezept ohne Varianten');
  }
  /** Zutat verschieben: „n“ nur hierher, „a“ in alle Varianten (zum Ändern der Menge), „g“ zu den gemeinsamen */
  function verschieben(id, vid, was) {
    const r = view.recipes[id], i = +was.slice(1), gem = [...r.ingredients], vars = {}, eig = x => [...(x.ingredients || [])];
    if (was[0] === 'g') { const t = eig(r.varianten.find(x => x.id === vid))[i]; gem.push(t); for (const x of r.varianten) { const l = eig(x), j = x.id === vid ? i : l.indexOf(t); if (j >= 0) { l.splice(j, 1); vars[x.id] = { ingredients: l }; } } }
    else { const [t] = gem.splice(i, 1); for (const x of r.varianten) if (was[0] === 'a' || x.id === vid) vars[x.id] = { ingredients: [...eig(x), t] }; }
    aendere(id, vars, { ingredients: gem });
  }

  /* ---------- Ansichten ---------- */
  const tabs = (r, akt, act) => `<div class="varwahl" role="group" aria-label="Variante wählen">${r.varianten.map(v => `<button class="${v.id === akt ? 'on' : ''}" aria-pressed="${v.id === akt}" data-var="${act}" data-v="${v.id}"><small>${kurz(v)}</small><b>${esc(v.name || 'ohne Namen')}</b></button>`).join('')}</div>`;
  const wahlHtml = r => hat(r) ? tabs(r, aktiv(r).id, 'wahl') : '';
  const listenHtml = (r, k) => { const v = aktiv(r); return r.ingredients.map(t => ingHtml(t, k)).join('') + ((v.ingredients || []).length ? `<li class="inghead varkopf">${esc(label(v))}</li>` + v.ingredients.map(t => ingHtml(t, k)).join('') : ''); };
  const einkaufKnopf = r => hat(r) && r.ingredients.length + r.varianten.flatMap(v => v.ingredients || []).length ? '<button class="secondary" data-var="einkauf">Auf die Einkaufsliste</button>' : '';
  /** Zustand der Nährwerte dieser Variante und was noch zu tun ist */
  function nwStand(r) {
    if (!hat(r)) return '';
    const v = aktiv(r), n = v.nutrition, fehlt = fehlend(n), name = esc((r.name || '') + ' – ' + label(v));
    if (!n) return `<div class="card"><div class="para">Für ${esc(kurz(v))} gibt es noch keine Nährwerte. Deshalb kann GutEssen sie noch nicht übernehmen. Du kannst sie ${KI.an() ? 'unten mit KI berechnen lassen oder ' : ''}im Bearbeiten (Stift) eintragen.</div></div>`;
    if (!gilt(r, v)) return `<div class="card varwarn"><div class="para"><b>Die Nährwerte passen nicht mehr zu den Zutaten.</b><br>GutEssen übernimmt sie erst wieder, wenn sie neu berechnet${n.ohne?.length ? ' oder von Hand eingetragen' : ', geändert oder bestätigt'} sind.</div>${n.ohne?.length ? '' : '<div class="btnrow"><button class="secondary" data-var="nwOk">Werte stimmen so</button></div>'}</div>`;
    return `<p class="hint" style="margin:0">${n.port && fehlt.length ? `Ohne Wert: ${fehlt.join(', ')}. ` : ''}${n.port && fehlt.length < 5 || n.g100 ? `In GutEssen heißt diese Variante „${name}“.` : ''}</p>`;
  }
  let frage = null, ek = null;
  const holen = (gem, eig, attr) => { const o = (l, x) => l.map((t, i) => String(t).trim() && !istKopf(t) ? `<option value="${x}${i}">${esc(t)}</option>` : '').join(''), g = (t, i) => i ? `<optgroup label="${t}">${i}</optgroup>` : '';
    return `<div class="field"><label>Zutat verschieben</label><select ${attr} aria-label="Zutat verschieben"><option value="">Zutat wählen …</option>${g('Nur noch in dieser Variante', o(gem, 'n'))}${g('In jede Variante, mit eigener Menge', o(gem, 'a'))}${g('Zurück zu den gemeinsamen', o(eig, 'g'))}</select></div>`; };
  /** Abschnitt „Varianten“ im Bearbeiten */
  function editHtml(r) {
    if (!hat(r)) return `<section class="group"><div class="grouphead"><span class="grouptitle">Varianten (optional)</span></div><div class="card"><div class="para">Zum Beispiel Var. A mit laktosefreiem Feta und Var. B mit Thunfisch. Die gemeinsamen Zutaten stehen nur einmal da.</div><div class="btnrow"><button class="secondary" data-var="anlegen">${I.plus} Varianten anlegen</button></div></div></section>`;
    const v = aktiv(r), m = mit(r, v), q = frage === r.id + v.id;
    return `<section class="group varedit" id="varianten"><div class="grouphead"><span class="grouptitle">Varianten</span></div>${tabs(r, v.id, 'tab')}
      <div class="card"><div class="field"><label for="v-name">Name von ${kurz(v)}</label><input id="v-name" data-varf="name" value="${esc(v.name)}" placeholder="z. B. mit laktosefreiem Feta"></div></div>
      <div class="grouphead"><span class="grouptitle">Zutaten nur in ${kurz(v)}</span></div>
      ${ingMode === 'liste' ? `<div class="card ingcard">${ingEditor({ ingredients: v.ingredients || [] }, v.id)}</div>` : `<div class="card"><div class="field"><textarea data-varf="ingredients" rows="3" placeholder="Eine Zutat pro Zeile">${esc((v.ingredients || []).join('\n'))}</textarea></div></div>`}
      <div class="card">${holen(r.ingredients, v.ingredients || [], 'data-varholen')}<p class="hint">Jede Variante gilt zusammen mit den gemeinsamen Zutaten für ${r.serves ? r.serves + ' ' + esc(mengeWort(r, r.serves)) : 'die ganze Menge'}.</p></div>
      <div class="card">${v.steps ? `<div class="field"><label>Eigene Zubereitung von ${kurz(v)}</label><textarea data-varf="steps" rows="6" placeholder="Schritte durch eine Leerzeile trennen">${esc(v.steps.join('\n\n'))}</textarea></div>` : ''}
        <div class="btnrow">${v.steps ? `<button class="textbtn" data-var="schritteWeg">${frage === 's' + r.id + v.id ? 'Eigene Schritte wirklich löschen?' : 'Wieder die gemeinsame Zubereitung'}</button>` : '<button class="secondary" data-var="schritte">Eigene Zubereitung</button>'}${v.times === undefined ? '<button class="secondary" data-var="zeiten">Eigene Zeiten</button>' : '<button class="textbtn" data-var="zeitenWeg">Wieder die gemeinsamen Zeiten</button>'}</div></div>
      ${v.times !== undefined ? zeitenEdit(m, v.id) : ''}${naehrEdit(m, v.id)}${gilt(r, v) || !v.nutrition ? '' : nwStand(r)}
      <div class="btnrow varende"><button class="secondary" data-var="anlegen">${I.plus} Weitere Variante</button>${r.varianten.length === 1 ? '<button class="secondary" data-var="aufloesen">Als normales Rezept weiterführen</button>' : ''}<button class="textbtn danger" data-var="loeschen">${q ? `${kurz(v)} mit ihren Zutaten wirklich löschen?` : kurz(v) + ' löschen'}</button></div></section>`;
  }

  /* ---------- Einkaufsliste: schreibt eine Textdatei in den Eingang von GutEinkaufen ---------- */
  const ZAHL = { g: ['g', 1], kg: ['g', 1000], ml: ['ml', 1], cl: ['ml', 10], dl: ['ml', 100], l: ['ml', 1000], TL: ['TL', 1], EL: ['TL', 3] };
  const VORN = ['g', 'kg', 'ml', 'l', 'Stück', 'Päckchen', 'Packung', 'Dose', 'Flasche', 'Glas', 'Becher', 'Bund', 'Tüte', 'Tafel', '']; // diese Einheiten versteht GutEinkaufen vor dem Namen
  const z3 = x => String(Math.round(x * 100) / 100);
  /** Gemeinsame Zutaten für alle Portionen zusammen, eigene nur für ihre Variante. Gleiche Zutaten stehen nur einmal da. */
  function einkaufsliste(r, anzahl) {
    const je = r.serves || 1, summe = r.varianten.reduce((s, v) => s + (anzahl[v.id] || 0), 0), map = new Map();
    const dazu = (l, k) => { if (k > 0) for (const t of echte(l)) {
      const x = ingSplit(t), teile = ohneUngefaehr(x.q || '').split(/\s*[-–]\s*/).map(parseNum), m = teile.length && teile.every(y => y > 0) ? Math.max(...teile) : 0, [u, f] = ZAHL[x.u] || [x.u || '', 1], key = norm(x.n) + '|' + (m ? u : ''), e = map.get(key);
      if (e) e.m += m * f * k; else map.set(key, { n: x.n || t, u, m: m * f * k, ca: /^(ca|etwa|circa)/i.test(x.q || '') });
    } };
    dazu(r.ingredients, summe / je); for (const v of r.varianten) dazu(v.ingredients, (anzahl[v.id] || 0) / je);
    return [...map.values()].map(e => {
      let { u, m } = e; if (u === 'g' && m >= 1000) { u = 'kg'; m /= 1000; } else if (u === 'ml' && m >= 1000) { u = 'l'; m /= 1000; } else if (u === 'TL' && m >= 3) { u = 'EL'; m /= 3; }
      if (u === 'kg' || u === 'l') m = Math.round(m * 1000) / 1000; else if (u === 'g' || u === 'ml') m = Math.round(m * 10) / 10; else m = Math.round(m * 100) / 100;
      const wort = m > 1 && PLURAL[u] || u; return { name: e.n, menge: m ? [String(m).replace('.', ','), wort].filter(Boolean).join(' ') : '', zahl: m, einheit: u, wort };
    });
  }
  /** Zeile so schreiben, dass GutEinkaufen Menge und Namen richtig trennt. offen = Namen, die dort schon mit einer Menge offen stehen */
  function zeile(x, offen = new Set()) {
    const n = x.name.replace(/(\d),(\d)/g, '$1.$2').replace(/\s*[,;]\s*/g, ' ').replace(/\s+(und|sowie|plus)\s+/gi, ' & ').replace(/\s+/g, ' ').replace(/[.!]+$/, '').trim(), m = x.zahl ? [String(x.zahl), x.wort].filter(Boolean).join(' ') : '';
    const sicher = m ? n : n.replace(/(\S+ \d\S*( \S{1,3})?)$/, '($1)');
    return !m ? sicher : VORN.includes(x.einheit) && !offen.has(norm(n)) ? m + ' ' + n : `${n} (${m})`;
  }
  const offeneListe = async () => { const d = await dbxDownload(TEST ? '/einkauf-test.json' : '/einkauf.json'), l = d?.data, main = (l?.lists || []).find(x => x.main) || l?.lists?.[0]; return new Set(Object.values(l?.items || {}).filter(i => i.list === main?.id && !i.done && i.qty).map(i => norm(i.name))); };
  function einkaufHtml(r) {
    if (!ek || ek.id !== r.id || !hat(r)) return '';
    const l = einkaufsliste(r, ek.n), wort = r.yieldUnit && r.yieldUnit !== 'Personen' ? r.yieldUnit : 'Portionen', an = l.filter(x => !ek.aus.has(x.name + x.einheit));
    return `<div class="notesheet"><div class="notecard ekblatt" role="dialog" aria-label="Auf die Einkaufsliste"><div class="notehead"><b>Auf die Einkaufsliste</b><button class="textbtn" data-var="ekZu">Schließen</button></div>
      <p class="hint" style="margin:0 0 8px">${r.serves ? `Wie viele ${esc(wort)} von jeder Variante?` : 'Wie oft das ganze Rezept je Variante?'}</p>
      ${r.varianten.map(v => `<div class="stepper"><span>${esc(label(v))}</span><div class="stepbtns"><button data-var="ekN" data-v="${v.id}" data-d="-1" aria-label="Weniger ${kurz(v)}" ${ek.n[v.id] ? '' : 'disabled'}>−</button><b>${ek.n[v.id] || 0}</b><button data-var="ekN" data-v="${v.id}" data-d="1" aria-label="Mehr ${kurz(v)}">+</button></div></div>`).join('')}
      <div class="eklist">${l.map(x => { const k = x.name + x.einheit, aus = ek.aus.has(k); return `<button class="zrow ${aus ? '' : 'isdone'}" data-var="ekAus" data-k="${esc(k)}" aria-pressed="${!aus}"><span class="zbox">${I.tick(16, '#fff', 2.6)}</span>${x.menge ? `<span class="zqty">${esc(x.menge)}</span>` : ''}<span class="ztext">${esc(x.name)}</span></button>`; }).join('') || '<div class="empty">Bitte mindestens eine Portion wählen.</div>'}</div>
      <p class="hint" style="margin:8px 0">Antippen lässt eine Zutat weg.</p>
      <button class="primary" data-var="ekSenden" ${an.length && !ek.laeuft ? '' : 'disabled'}>${ek.laeuft ? 'Wird übertragen …' : an.length === 1 ? '1 Zutat übertragen' : an.length + ' Zutaten übertragen'}</button></div></div>`;
  }
  async function senden() {
    const r = rez(), l = einkaufsliste(r, ek.n).filter(x => !ek.aus.has(x.name + x.einheit)); if (!l.length || ek.laeuft) return;
    if (navigator.onLine === false) { toast('Kein Internet. Es wurde nichts übertragen.'); return; }
    ek.laeuft = true; render();
    try {
      const offen = await offeneListe();
      await dbxPutFile(`${TEST ? '/einkauf-test-eingang' : '/einkauf-eingang'}/gutkochen-${uid()}.txt`, new Blob([l.map(x => zeile(x, offen)).join('\n')], { type: 'application/octet-stream' }));
      ek = null; render(); toast(`${l.length} Zutaten übertragen. Sie stehen beim nächsten Öffnen in GutEinkaufen.`);
    } catch (e) { if (ek) ek.laeuft = false; render(); toast('Das hat nicht geklappt. Bitte später noch einmal.'); }
  }

  /* ---------- Bedienung ---------- */
  const A = {
    wahl: (r, d) => { waehle(r.id, d.v); render(); }, tab: (r, d) => { frage = null; waehle(r.id, d.v); render(); }, anlegen: r => { frage = null; anlegen(r.id); },
    loeschen: r => { const v = aktiv(r).id; if (frage !== r.id + v) { frage = r.id + v; render(); return; } loeschen(r.id, v); },
    aufloesen: r => aufloesen(r.id),
    schritte: r => setze(r.id, aktiv(r).id, { steps: clone(r.steps) }),
    schritteWeg: r => { const v = aktiv(r), f = 's' + r.id + v.id; if (v.steps.length && JSON.stringify(v.steps) !== JSON.stringify(r.steps) && frage !== f) { frage = f; render(); return; } frage = null; setze(r.id, v.id, { steps: undefined }); },
    zeiten: r => setze(r.id, aktiv(r).id, { times: clone(r.times || {}) }), zeitenWeg: r => setze(r.id, aktiv(r).id, { times: undefined }),
    nwOk: r => { const v = aktiv(r); setze(r.id, v.id, { nutritionBasis: { ingredients: zutaten(r, v), serves: r.serves || null } }); toast('Die Nährwerte gelten jetzt für diese Variante'); },
    einkauf: r => { ek = { id: r.id, n: Object.fromEntries(r.varianten.map(v => [v.id, 1])), aus: new Set() }; render(); }, ekZu: () => { ek = null; render(); },
    ekN: (r, d) => { ek.n[d.v] = Math.max(0, Math.min(99, (ek.n[d.v] || 0) + +d.d)); render(); }, ekAus: (r, d) => { ek.aus.has(d.k) ? ek.aus.delete(d.k) : ek.aus.add(d.k); render(); }, ekSenden: senden
  };
  document.addEventListener('click', e => { const b = e.target.closest('[data-var]'), r = b && rez(); if (r && A[b.dataset.var]) A[b.dataset.var](r, b.dataset); });
  document.addEventListener('change', e => {
    const t = e.target, r = route().v === 'edit' && rez(); if (!hat(r)) return;
    if (t.matches('[data-varholen]')) { if (t.value) verschieben(r.id, aktiv(r).id, t.value); return; }
    if (!t.dataset.varf) return;
    const f = t.dataset.varf, v = f === 'ingredients' ? splitLines(t.value) : f === 'steps' ? splitSteps(t.value) : t.value.trim(), a = aktiv(r);
    if (JSON.stringify(v) === JSON.stringify(a[f])) return;
    setze(r.id, a.id, { [f]: v }, true); if (f === 'name') document.querySelector(`.varedit [data-v="${a.id}"] b`)?.replaceChildren(v || 'ohne Namen');
  });
  window.addEventListener('hashchange', () => { frage = null; ek = null; });
  return { hat, mit, zeig, alle, lauf, aktiv, waehle, label, kurz, zutaten, gilt, fehlend, istKopf, nachziehen, anwenden, pflege, hinaus, herein, stimmt, setze, wahlHtml, listenHtml, nwStand, editHtml, einkaufHtml, einkaufKnopf, einkaufsliste, zeile, holen, leeren: () => { wahl = {}; lsDel('varWahl'); } };
})();
