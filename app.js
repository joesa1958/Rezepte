/* Rezepte – Daten in Dropbox (App-Ordner der Wohnmobil-Checkliste), Seite auf GitHub Pages.
   Aufbau wie die Reisen-App „Unterwegs“ (Repo Urlaubspackliste). */
'use strict';

const DROPBOX_APP_KEY = '9wwhq5jwa3tjcf4';
/* Testversion (eigene Adresse „rezepte-test…“): arbeitet nur mit einer Kopie. Die echte Datei wird einmal gelesen, nie geschrieben. */
const TEST = /^rezepte-test\./.test(location.hostname);
const ECHT_PATH = '/rezepte.json';
const DATA_PATH = TEST ? '/rezepte-test.json' : ECHT_PATH;
const PHOTO_DIR = TEST ? '/rezepte-test' : '/rezepte';
const LS = 'rezepte.';
const APP_VERSION = 80;

/* ---------- Hilfen ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const clone = o => JSON.parse(JSON.stringify(o));
function lsGet(k, d) { try { const v = localStorage.getItem(LS + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
function lsSet(k, v) { try { localStorage.setItem(LS + k, JSON.stringify(v)); } catch (e) {} }
function lsDel(k) { try { localStorage.removeItem(LS + k); } catch (e) {} }
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600);
}
const MONTHS = ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sep.', 'Okt.', 'Nov.', 'Dez.'];
const fmtDate = iso => { const d = new Date(iso); return `${d.getDate()}. ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
const fmtTime = ts => new Date(ts).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const URL_RE = /\b((?:https?:\/\/|www\.)[^\s<>"']+[^\s<>"'.,;:!?)\]])/gi;
const linkHref = u => /^https?:/i.test(u) ? u : 'https://' + u;
const linkShort = u => u.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/[/?#].*$/, '');
const linkify = t => esc(t).replace(URL_RE, m => { const raw = m.replace(/&amp;/g, '&'); return `<a href="${esc(linkHref(raw))}" target="_blank" rel="noopener">${esc(linkShort(raw))}</a>`; });
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss');

/* ---------- Symbole ---------- */
const I = {
  share: '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M6 11H5v10h14V11h-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  back: '<svg width="12" height="20" viewBox="0 0 12 20" aria-hidden="true"><path d="M10 2 2 10l8 8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  chev: '<svg width="8" height="14" viewBox="0 0 8 14" aria-hidden="true"><path d="M1.5 1.5 6.5 7l-5 5.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  pen: '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  plus: '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  search: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M16 16l4 4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  refresh: '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.34-5.66M20 4v5h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  heart: '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  heartOn: '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" fill="#e0242f" stroke="#e0242f" stroke-width="2" stroke-linejoin="round"/></svg>',
  pot: '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 11h14v6a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3zM3.5 8.5h17M2.5 13H5M19 13h2.5M10.5 8.5V7h3v1.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  doc: '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  camera: '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-2.5h6L17 8h3v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  link: '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  grip: '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14M5 12h14M5 16h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  up: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  down: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  arrow: '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  tick: (s = 22, c = '#fff', w = 2) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/></svg>`
};

/* Symbole für Kategorien (Linien, 24er Raster) */
const KAT_SYMBOLE = {
  streuer: ['Gewürze', '<path d="M8 9h8l1 11H7zM9 9V6.5a3 3 0 0 1 6 0V9"/><path d="M11 5.2h.01M13 5.2h.01M12 3.9h.01" stroke-width="2.4"/>'],
  besen: ['Schneebesen', '<path d="M12 14v7M12 14c-3 0-4-3.5-4-6.5S10 3 12 3s4 1.5 4 4.5-1 6.5-4 6.5zM12 14c-1.2 0-1.6-4-1.6-6.5S11 3 12 3s1.6 2 1.6 4.5S13.2 14 12 14z"/>'],
  teller: ['Teller', '<circle cx="12.5" cy="12" r="5.5"/><path d="M3 4v4.5a1.5 1.5 0 0 0 3 0V4M4.5 10v10M21 20V4c-1.7.8-2.5 2.8-2.5 5v4H21"/>'],
  topf: ['Topf', '<path d="M5 11h14v6a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3zM3.5 8.5h17M2.5 13H5M19 13h2.5M10.5 8.5V7h3v1.5"/>'],
  blatt: ['Blatt', '<path d="M5 19c0-8 5-14 15-14 0 10-6 15-14 15"/><path d="M5 19c3-4 6-7 10-9"/>'],
  karotte: ['Karotte', '<path d="M14.6 9.4a3 3 0 0 0-4.2 0L4.2 19.3c-.3.3 0 .8.4.6l9.9-6.3a3 3 0 0 0 .1-4.2z"/><path d="M15 9l2.5-2.5M15.5 8.5c1-1.8 3-2.3 5-2M15.5 8.5c1.8-1 2.3-3 2-5M8.5 13.5l1.3 1.3M6.5 16.3l1 1"/>'],
  muffin: ['Muffin', '<path d="M6 12h12l-1.5 8h-9zM10 12l.4 8M14 12l-.4 8"/><path d="M5 12a3 3 0 0 1 1.2-5A4 4 0 0 1 12 4.3 4 4 0 0 1 17.8 7 3 3 0 0 1 19 12"/>'],
  aehre: ['Ähre', '<path d="M12 21V9"/><path d="M12 9c-1.3-1-1.6-3 0-5.5 1.6 2.5 1.3 4.5 0 5.5zM12 13.5c-2.6 0-4.2-1.5-4.6-3.6 2.6 0 4.2 1.5 4.6 3.6zM12 13.5c2.6 0 4.2-1.5 4.6-3.6-2.6 0-4.2 1.5-4.6 3.6zM12 18c-2.6 0-4.2-1.5-4.6-3.6 2.6 0 4.2 1.5 4.6 3.6zM12 18c2.6 0 4.2-1.5 4.6-3.6-2.6 0-4.2 1.5-4.6 3.6z"/>'],
  brot: ['Brot', '<path d="M5.5 20v-8.6A3.6 3.6 0 0 1 4 8.5C4 6 7.5 4 12 4s8 2 8 4.5a3.6 3.6 0 0 1-1.5 2.9V20z"/><path d="M9 8.5l1.5 1.5M13.5 8l1.5 1.5"/>'],
  glas: ['Einmachglas', '<path d="M7 3h10v3H7zM7.5 6C6 7 5 8 5 10v8a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3v-8c0-2-1-3-2.5-4M5 12h14"/><circle cx="12" cy="16.5" r="1.8"/>'],
  nudeln: ['Nudeln', '<path d="M3 12h18a9 9 0 0 1-18 0zM8 12V8.5c0-2 1.5-2 1.5-4.5M12 12V7.5c0-2 1.5-2 1.5-4.5M16 12V9"/>'],
  eis: ['Eis', '<path d="M7.5 11 12 21l4.5-10M6.5 11a5.5 5.5 0 0 1 11 0z"/>'],
  suppe: ['Suppe', '<path d="M3 11h18a9 9 0 0 1-18 0zM9 7.5c0-1 1-1.5 1-2.8M14 7.5c0-1 1-1.5 1-2.8"/>'],
  fisch: ['Fisch', '<path d="M3 12c3-5 9-6 13-2l4-3v10l-4-3c-4 4-10 3-13-2z"/><path d="M7.5 11h.01" stroke-width="2.6"/>'],
  pizza: ['Pizza', '<path d="M12 21 3.5 6.5c5-3 12-3 17 0z"/><path d="M4.8 8.7c4.6-2.4 9.8-2.4 14.4 0"/><circle cx="11" cy="11.5" r="1.1"/><circle cx="14.2" cy="14" r="1.1"/>'],
  apfel: ['Apfel', '<path d="M12 7.5c-2-1.5-7-1-7 4.5S8.5 21 10 21c1 0 1.2-.5 2-.5s1 .5 2 .5c1.5 0 5-4 5-9S14 6 12 7.5z"/><path d="M12 7.5c0-2 1-3.5 3-4.2"/>'],
  tasse: ['Tasse', '<path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 11h1.5a2.5 2.5 0 0 1 0 5H17M8 3.5c-.6 1 .6 2 0 3M12 3.5c-.6 1 .6 2 0 3"/>'],
  herz: ['Herz', '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>'],
  kartoffel: ['Kartoffel', '<path d="M6 8.5c2-4 9-5 12-2s2 9-2 11.5S5 20 4.5 15.5 5 10 6 8.5z"/><path d="M9.5 10h.01M14 9.5h.01M12.5 14h.01M16 13.5h.01" stroke-width="2.4"/>'],
  keule: ['Geflügel', '<path d="M14.5 13.5c-2.5 2.5-7 2.3-8.8.5S3.7 7.7 6.2 5.2 13 2.7 14.8 4.5s2.2 6.5-.3 9zM14.2 13.2l3 3"/><circle cx="18.9" cy="16.4" r="1.4"/><circle cx="16.4" cy="18.9" r="1.4"/>'],
  steak: ['Fleisch', '<path d="M5 9c1-4 7-6 11-4s5 7 2 10-4 5-8 5-7-2-6-5c.5-1.5 2-2 1-6z"/><circle cx="14" cy="10" r="2"/>'],
  kelle: ['Soße', '<path d="M19 3l-7 10"/><path d="M3.5 13h12a6 6 0 0 1-12 0z"/>'],
  buch: ['Buch', '<path d="M4 5.5C6.5 4 9.5 4 12 6c2.5-2 5.5-2 8-.5V19c-2.5-1.5-5.5-1.5-8 .5-2.5-2-5.5-2-8-.5zM12 6v13.5"/>'],
  salat: ['Salat', '<path d="M3 12h18a9 9 0 0 1-18 0z"/><path d="M8 12c-1-3 1-6 4-6.5M12.5 12c0-3 2-5.5 5-5.5-.5 3-2 5-3.5 5.5M7 9.5C5 9 4 7.5 4 6c2 0 3.5 1 4 2.5"/>'],
  ei: ['Ei', '<path d="M12 3c3.5 0 6.5 5.5 6.5 10a6.5 6.5 0 0 1-13 0C5.5 8.5 8.5 3 12 3z"/>'],
  kaese: ['Käse', '<path d="M3 11.5 16 5l5 4v9H3zM3 11.5h18"/><circle cx="9" cy="15" r="1.3"/><circle cx="15" cy="15.2" r="1"/>'],
  pfanne: ['Pfanne', '<circle cx="9.5" cy="13" r="6.5"/><path d="M16 13h6"/>'],
  grill: ['Grill', '<path d="M4 9h16a8 8 0 0 1-16 0zM7.5 21l2-4.2M16.5 21l-2-4.2"/><path d="M9 6c0-1 1-1.5 1-2.5M14 6c0-1 1-1.5 1-2.5"/>'],
  reis: ['Reisschale', '<path d="M3 12h18a9 9 0 0 1-18 0zM7.5 12c0-2 2-3.5 4.5-3.5s4.5 1.5 4.5 3.5M14 3l5 6M17.5 2l3.5 5"/>'],
  torte: ['Torte', '<path d="M4 12h16v8H4zM4 15.5c2 1 4 1 5.3 0s2.7-1 4 0 3.7 1 5.3 0M12 12V9"/><path d="M12 8.5c-.8-.5-1-1.6 0-3 1 1.4.8 2.5 0 3z"/>'],
  keks: ['Plätzchen', '<circle cx="12" cy="12" r="8.5"/><path d="M9 9h.01M14.5 8.5h.01M15.5 14h.01M10 15h.01M12.5 11.8h.01" stroke-width="2.6"/>'],
  zitrone: ['Zitrone', '<ellipse cx="12" cy="12" rx="8" ry="5.8" transform="rotate(-35 12 12)"/><path d="M17.8 5.8 19.5 4M6.2 18.2 4.5 20"/>'],
  pilz: ['Pilz', '<path d="M3.5 12a8.5 8.5 0 0 1 17 0zM9.5 12v6a2.5 2.5 0 0 0 5 0v-6"/>'],
  chili: ['Chili', '<path d="M7 20c6 0 12-5 12-12-2 0-2.5 2-4 4s-4 3.5-8 4.5c-1.5.4-1.5 3.5 0 3.5z"/><path d="M19 8c0-2-1-3.5-2.5-4"/>'],
  wein: ['Weinglas', '<path d="M7 3h10c0 5-2 8.5-5 8.5S7 8 7 3zM12 11.5V20M8 20h8M7.3 6.5h9.4"/>'],
  wohnmobil: ['Wohnmobil', '<path d="M4 17H2V6a1 1 0 0 1 1-1h13q3 0 3 3h-5v9H9m5-9h4l4 5v4h-1.8M14 13h8M5 8h6v4H5z"/><circle cx="6.5" cy="17" r="2.2"/><circle cx="18" cy="17" r="2.2"/>'],
  zelt: ['Zelt', '<path d="M3 20 14 3M21 20 10 3M2 20h20M8 20l4-7 4 7"/>'],
  feuer: ['Lagerfeuer', '<path d="M5 22l14-4M5 18l14 4M12 16c-6 0-7-5-5-9l2 3c3-2 4-5 3-8 7 5 8 14 0 14z"/>'],
  berg: ['Berge', '<path d="M2 19l8-15 8 15H2zM7 10l3 2 3-2M14 11l3-4 5 12h-4"/>'],
  sonne: ['Sonne', '<path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/><circle cx="12" cy="12" r="4.3"/>'],
  picknick: ['Picknick', '<path d="M3 10h18l-3 10H6L3 10zM6 10l5-7m7 7-5-7M9 13l1 4m5-4-1 4"/>'],
  brotdose: ['Brotdose', '<path d="M5 6h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM3 11h18M10 11v3h4v-3"/>'],
  flasche: ['Trinkflasche', '<path d="M9 3h6v4l2.5 3v9a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-9L9 7zM9 7h6M7 12h10M7 17h10"/>'],
  kompass: ['Kompass', '<path d="M16 8l-2.5 5.5L8 16l2.5-5.5z"/><circle cx="12" cy="12" r="9"/>'],
  schonkost: ['Schonkost', '<path d="M3 13h18a9.5 9.5 0 0 1-18 0zM9 21h6M12 10.5 8.5 7A2.5 2.5 0 0 1 12 3.5 2.5 2.5 0 0 1 15.5 7z"/>'],
  tee: ['Tee', '<path d="M3 8h14v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4zM17 9h1a3 3 0 0 1 0 6h-1M8 8v4m-2 0h4v4H6zM12 5l1-2"/>'],
  wasser: ['Wasser', '<path d="M12 2c-2 4-7 9-7 12a7 7 0 0 0 14 0c0-3-5-8-7-12zM9 14q0 2 2 3"/>'],
  smoothie: ['Smoothie', '<path d="M5 7h14l-2 14H7zM6 11h12M13 11l2-8 5-1"/>'],
  honig: ['Honig', '<path d="M8 3h8v4H8zM8 7q-3 1-3 6v5q0 3 3 3h8q3 0 3-3v-5q0-5-3-6M9 13l3-2 3 2v3l-3 2-3-2z"/>'],
  schoko: ['Schokolade', '<path d="M5 3h14v18H5zM5 9h14M5 15h14M12 3v18"/>'],
  bohne: ['Kaffee', '<path d="M6 19C0 13 9 2 15 3c9 1 6 13-2 17q-4 2-7-1zM17 4c-9 4-2 12-11 15"/>'],
  messbecher: ['Messbecher', '<path d="M2 5h14v15H5V9zM16 8h3q2 0 2 2v4q0 2-2 2h-3M5 10h5m-5 4h3m-3 3h5"/>'],
  timer: ['Schnell', '<path d="M10 2h4M12 6V2m6 6 2-2M12 10v4l3 1"/><circle cx="12" cy="14" r="7.7"/>'],
  ofen: ['Backofen', '<path d="M3 3h18v18H3zM3 8h18M7 12h10v6H7zM7 5.5h.2M12 5.5h.2M17 5.5h.2"/>'],
  burger: ['Burger', '<path d="M3 10a9 7 0 0 1 18 0H3zM3 14h6l3 2 3-2h6M4 17q0 4 4 4h8q4 0 4-4M10 6.5h.1M14 6.5h.1"/>'],
  tomate: ['Tomate', '<path d="M9 7C1 5 1 18 9 20q3 1 6 0c8-2 8-15 0-13M7 5l5 2 5-2M9 10l3-3 3 3m-3-3V3"/>'],
  erdbeere: ['Erdbeere', '<path d="M12 21C9 21 3 12 5 9q2-4 7-2 5-2 7 2c2 3-4 12-7 12zM8 3l4 4 4-4M12 3v4M9 11h.1M15 11h.1M12 15h.1"/>'],
  brezel: ['Brezel', '<path d="M7 18C-2 17 2 3 8 5c4 1 4 9 9 13M17 18c9-1 5-15-1-13-4 1-4 9-9 13M4 13q8 9 16 0"/>'],
  rolle: ['Teigrolle', '<path d="M4 14 14 4l6 6-10 10zM7 17l-4 4M17 7l4-4"/>'],
  waffel: ['Waffel', '<path d="M5 3h14l2 2v14l-2 2H5l-2-2V5zM9 3v18M15 3v18M3 9h18M3 15h18"/>']
};
const SYMBOL_GRUPPEN = [
  ['Unterwegs', 'wohnmobil zelt grill feuer berg sonne picknick brotdose flasche kompass'],
  ['Genuss', 'schonkost herz tasse tee wasser smoothie wein bohne honig schoko'],
  ['Küche', 'besen teller topf pfanne kelle streuer buch messbecher timer ofen'],
  ['Gerichte', 'nudeln suppe pizza fisch keule steak reis ei kaese burger'],
  ['Garten', 'blatt karotte apfel kartoffel salat zitrone pilz chili tomate erdbeere'],
  ['Backen', 'muffin aehre brot glas eis torte keks brezel rolle waffel']
].map(([label, names]) => [label, names.split(' ')]);
const STANDARD_SYMBOL = { essentials: 'streuer', grundlagen: 'besen', hauptgerichte: 'teller', 'ohne-fleisch': 'blatt', beilagen: 'karotte', backen: 'muffin', brotbacken: 'aehre', brot: 'brot', einkochen: 'glas', nudeln: 'nudeln', nachtisch: 'eis' };
const SYMBOL_RATEN = [ // Symbol nach dem Kategorienamen, solange keins ausgewählt ist
  [/wohnmobil|womo|camper|camping/, 'wohnmobil'], [/schonkost|aufbaukost/, 'schonkost'],
  [/picknick/, 'picknick'], [/schnell|blitz/, 'timer'], [/smoothie/, 'smoothie'],
  [/backofen|ofengericht/, 'ofen'], [/waffel/, 'waffel'], [/burger/, 'burger'],
  [/ohne fleisch|vegetar|vegan/, 'blatt'], [/kartoffel/, 'kartoffel'], [/geflügel|hähnchen|huhn|ente|gans|pute/, 'keule'], [/fisch|meeres|lachs/, 'fisch'],
  [/soß|sauce|soss|dip/, 'kelle'], [/kurs|unterlag|wissen|tipp|anleitung|buch/, 'buch'], [/fleisch|steak|rind|schwein|braten|wild/, 'steak'],
  [/salat/, 'salat'], [/suppe|eintopf/, 'suppe'], [/pizza|flammkuchen/, 'pizza'], [/kuchen|torte/, 'torte'], [/plätzchen|keks|weihnacht/, 'keks'],
  [/getränk|drink|cocktail|wein|likör/, 'wein'], [/frühstück|\beier?\b/, 'ei'], [/grill|bbq/, 'grill'], [/käse/, 'kaese'], [/asia|reis|wok/, 'reis'],
  [/gemüse|beilage/, 'karotte'], [/dessert|nachtisch|eis/, 'eis'], [/brot/, 'brot'], [/back/, 'muffin'], [/obst|frucht/, 'apfel'], [/pilz/, 'pilz'],
  [/scharf|chili/, 'chili'], [/pfanne/, 'pfanne'], [/kaffee|tee/, 'tasse'], [/gewürz/, 'streuer'], [/nudel|pasta/, 'nudeln'], [/einkoch|marmelade/, 'glas']
];
function symName(c) {
  if (!c) return 'topf';
  // Bestehende Zuordnung aus der alten Auswahl. Erneute manuelle Auswahl hat Vorrang.
  if (!c.iconChosen && c.icon === 'brot' && c.name === 'Schonkost & Aufbaukost') return 'schonkost';
  if (Object.prototype.hasOwnProperty.call(KAT_SYMBOLE, c.icon)) return c.icon;
  return STANDARD_SYMBOL[c.id] || SYMBOL_RATEN.find(([re]) => re.test((c.name || '').toLowerCase()))?.[1] || 'topf';
}
const katSvg = (name, size = 22) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${(KAT_SYMBOLE[name] || KAT_SYMBOLE.topf)[1]}</svg>`;

/* Farben wie in der Reisen-App: [heller Hintergrund, Farbe, dunkel] */
const FARBEN = {
  grau: ['#ECEBE7', '#6B6A65', '#45443F'], gruen: ['#E4F2D8', '#3F8A1F', '#2B6413'], petrol: ['#DBF2EF', '#0E8C82', '#086159'],
  blau: ['#E1ECFB', '#1F6FD1', '#134E99'], violett: ['#ECE8FD', '#6B52D6', '#4A35A8'], rosa: ['#FCE5EE', '#D23F7E', '#9C2A5C'],
  rot: ['#FCE4E1', '#D63A2F', '#9E2419'], orange: ['#FDEBDB', '#E07415', '#A65208'], gelb: ['#FBF1CF', '#C29200', '#8A6700']
};
const FARB_NAMEN = Object.keys(FARBEN);
const DEFAULT_CATS = [
  ['essentials', 'Essentials', 'gruen'], ['grundlagen', 'Grundlagen', 'rot'], ['hauptgerichte', 'Hauptgerichte', 'blau'],
  ['ohne-fleisch', 'Gerichte ohne Fleisch', 'gruen'], ['beilagen', 'Beilagen Gemüse', 'petrol'], ['backen', 'Backen', 'gelb'],
  ['brotbacken', 'Grundlagen Brotbacken', 'grau'], ['brot', 'Brot', 'orange'], ['einkochen', 'Einkochen', 'violett'],
  ['nudeln', 'Nudeln', 'petrol'], ['nachtisch', 'Nachtisch', 'rosa']
].map(([id, name, color]) => ({ id, name, color }));
const EXAMPLE = {
  id: 'beispiel-bolognese', name: 'Ragù alla Bolognese', cat: 'hauptgerichte', serves: 4,
  ingredients: ['300 g gehacktes Rindfleisch', '200 g gehacktes Schweinefleisch', '100 g Pancetta (Speck)', '500 ml Vollmilch', '1 weiße Zwiebel', '1 Selleriestange', '2 gelbe Karotten', '30 g Tomatenmark', '2 EL neutrales Öl', 'grobes Meersalz', 'gemahlener schwarzer Pfeffer', 'warmes Wasser'],
  steps: ['Das Öl mit einer Prise Salz in einem ausreichend großen Topf erhitzen.\nDie Pancetta kleinschneiden und glasig andünsten, bis das Fett schön ausgelassen ist.',
    'Zwiebeln, Sellerie und Karotten möglichst klein schneiden.\nZunächst die Zwiebeln und den Sellerie zur Pancetta zugeben und mitdünsten, nach einigen Minuten die Karotten zugeben.',
    'Das Schweinefleisch anbraten.', 'Das Rindfleisch zugeben und anbraten.\nAm besten mit einem Holzlöffel verrühren.',
    'Tomatenmark, Wasser und etwa die Hälfte der Milch zugeben.\nBei sehr kleiner Flamme mindestens zwei Stunden köcheln lassen.\nGelegentlich umrühren und etwas Milch zugeben.',
    'Wenn sich das Öl oberhalb der Soße absetzt, ist diese fertig.\nEs sollten aber schon mindestens zwei Stunden, besser drei ins Land gegangen sein.'],
  notes: 'Beispiel aus OneNote (Dezember 2015).', source: '', photo: ''
};

/* ---------- Daten ---------- */
function ensureDoc(doc) {
  doc = doc && typeof doc === 'object' ? doc : {};
  doc.v = 1;
  if (!doc.recipes || typeof doc.recipes !== 'object') doc.recipes = {};
  if (!Array.isArray(doc.cats)) { // neue Datei: Kategorien aus OneNote und ein Beispiel
    doc.cats = clone(DEFAULT_CATS);
    if (!Object.keys(doc.recipes).length) doc.recipes[EXAMPLE.id] = { ...clone(EXAMPLE), created: new Date().toISOString() };
  }
  Object.values(doc.recipes).forEach(r => {
    if (!Array.isArray(r.ingredients)) r.ingredients = [];
    if (!Array.isArray(r.steps)) r.steps = [];
  });
  return VAR.herein(doc);
}
const emptyDoc = () => ensureDoc({});
const cat = id => view.cats.find(c => c.id === id);
const catColor = id => FARBEN[(cat(id) || {}).color] || FARBEN.grau;
const recipesIn = cid => Object.values(view.recipes).filter(r => (cat(r.cat) ? r.cat : '') === cid).sort((a, b) => (a.pos ?? 1e9) - (b.pos ?? 1e9) || a.name.localeCompare(b.name, 'de')); // eigene Reihenfolge, sonst nach Name

function applyOp(doc, op) {
  switch (op.t) {
    case 'setRecipe': { if (op.vars && !doc.recipes[op.id]) break; const r = doc.recipes[op.id] || (doc.recipes[op.id] = { id: op.id, name: '', cat: '', ingredients: [], steps: [], created: op.at }); Object.assign(r, op.patch, { updated: op.at }); if (op.vars) VAR.anwenden(r, op.vars); break; } // vars = Änderungen je Variante, damit zwei Geräte sich nicht überschreiben
    case 'delRecipe': delete doc.recipes[op.id]; break;
    case 'cooked': { const r = doc.recipes[op.id]; if (r) { r.cooked = op.at; delete r.planned; } break; }
    case 'plan': { const r = doc.recipes[op.id]; if (r) { if (op.on) r.planned = op.at; else delete r.planned; } break; }
    case 'setCooked': { const r = doc.recipes[op.id]; if (r) { if (op.date) r.cooked = op.date; else delete r.cooked; } break; }
    case 'addCat': if (!doc.cats.some(c => c.id === op.id)) doc.cats.push({ id: op.id, name: op.name, color: op.color }); break;
    case 'setCat': { const c = doc.cats.find(x => x.id === op.id); if (c) Object.assign(c, op.patch); break; }
    case 'delCat': doc.cats = doc.cats.filter(c => c.id !== op.id); break;
    case 'orderRecipes': op.ids.forEach((x, i) => { if (doc.recipes[x]) doc.recipes[x].pos = i; }); break;
    case 'orderCats': { const pos = new Map(op.ids.map((x, i) => [x, i])); doc.cats.sort((a, b) => (pos.has(a.id) ? pos.get(a.id) : 999) - (pos.has(b.id) ? pos.get(b.id) : 999)); break; }
    case 'moveCat': {
      const i = doc.cats.findIndex(c => c.id === op.id), j = i + op.dir;
      if (i < 0 || j < 0 || j >= doc.cats.length) break;
      const [c] = doc.cats.splice(i, 1); doc.cats.splice(j, 0, c); break;
    }
    case 'replaceAll': { const d = ensureDoc(clone(op.doc)); Object.keys(doc).forEach(k => delete doc[k]); Object.assign(doc, d); break; }
  }
}

const store = {
  base: ensureDoc(lsGet('base', null) || emptyDoc()),
  rev: lsGet('rev', null),
  pending: lsGet('pending', []),
  lastSync: lsGet('lastSync', 0),
  status: 'idle', error: ''
};
let view = computeView();
function computeView() { const d = ensureDoc(clone(store.base)); store.pending.forEach(op => applyOp(d, op)); return d; }
function persist() { lsSet('base', store.base); lsSet('rev', store.rev); lsSet('pending', store.pending); lsSet('lastSync', store.lastSync); }
function commit(op, noRender) {
  op.at = op.at || new Date().toISOString();
  const mit = op.t === 'setRecipe' && view.recipes[op.id] ? KI.nachziehen(view.recipes[op.id], op.patch) : {}; if (Object.keys(mit).length) op.patch = { ...op.patch, ...mit };
  const vars = op.t === 'setRecipe' && view.recipes[op.id] ? VAR.nachziehen(view.recipes[op.id], op) : null; if (vars) op.vars = vars;
  store.pending.push(op); persist(); view = computeView(); if (!noRender) render(); else if (mit.nutrition || op.vars) nutFelder(op.id); scheduleSync();
}

/* ---------- Dropbox ---------- */
const auth = { refresh: lsGet('refresh', null), access: null, exp: 0 };
const connected = () => !!auth.refresh;
const redirectUri = () => location.origin + location.pathname;
// Rückleitung nur an der bei Dropbox eingetragenen Adresse, sonst Anmeldung mit Code
const mitRueckweg = () => !isStandalone() && location.origin === 'https://joesa1958.github.io';
const isStandalone = () => window.navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
function b64url(buf) { return btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
async function pkce() {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  return { verifier, challenge };
}
// PKCE vorab erzeugen; der Anmelde-Knopf ist ein echter Link, weil iOS (Home-Bildschirm) per Script geöffnete Fenster blockiert
let prepared = null;
function preparePkce() {
  prepared = null;
  pkce().then(x => { prepared = x; if (route().v === 'settings' || !connected()) render(); }).catch(err => toast('Anmeldung nicht möglich: ' + err.message));
}
preparePkce();
function loginHref(withRedirect) {
  if (!prepared) return '';
  const p = new URLSearchParams({ client_id: DROPBOX_APP_KEY, response_type: 'code', code_challenge: prepared.challenge, code_challenge_method: 'S256', token_access_type: 'offline' });
  if (withRedirect) p.set('redirect_uri', redirectUri());
  return 'https://www.dropbox.com/oauth2/authorize?' + p;
}
function rememberLogin(withRedirect) {
  if (!prepared) return false;
  lsSet('verifier', prepared.verifier); lsSet('withRedirect', withRedirect);
  return true;
}
async function tokenRequest(params) {
  const r = await fetch('https://api.dropboxapi.com/oauth2/token', { method: 'POST', body: new URLSearchParams({ client_id: DROPBOX_APP_KEY, ...params }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error_description || j.error || ('HTTP ' + r.status)); e.code = j.error; throw e; }
  return j;
}
async function finishLogin(code) {
  const verifier = lsGet('verifier', null);
  if (!verifier) throw new Error('Anmeldung bitte neu starten.');
  const params = { grant_type: 'authorization_code', code: code.trim(), code_verifier: verifier };
  if (lsGet('withRedirect', false)) params.redirect_uri = redirectUri();
  const j = await tokenRequest(params);
  auth.refresh = j.refresh_token; auth.access = j.access_token; auth.exp = Date.now() + (j.expires_in - 60) * 1000;
  lsSet('refresh', auth.refresh); lsDel('verifier'); lsDel('withRedirect');
}
function logout() {
  auth.refresh = null; auth.access = null; lsDel('refresh'); store.status = 'off';
  ['base', 'rev', 'pending', 'lastSync', 'runs'].forEach(lsDel); // nichts von euren Rezepten auf dem Gerät zurücklassen
  VAR.leeren(); store.base = emptyDoc(); store.rev = null; store.pending = []; Object.keys(runs).forEach(k => delete runs[k]);
  view = computeView(); render();
}
async function accessToken() {
  if (auth.access && Date.now() < auth.exp) return auth.access;
  try {
    const j = await tokenRequest({ grant_type: 'refresh_token', refresh_token: auth.refresh });
    auth.access = j.access_token; auth.exp = Date.now() + (j.expires_in - 60) * 1000; return auth.access;
  } catch (e) {
    if (e.code === 'invalid_grant') { logout(); throw new Error('Dropbox-Anmeldung abgelaufen – bitte neu verbinden.'); }
    throw e;
  }
}
const dbxArg = o => JSON.stringify(o).replace(/[\u007f-￿]/g, c => '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4));
async function dbxDownload(path = DATA_PATH) {
  const r = await fetch('https://content.dropboxapi.com/2/files/download', {
    method: 'POST', headers: { Authorization: 'Bearer ' + await accessToken(), 'Dropbox-API-Arg': dbxArg({ path }) }
  });
  if (r.status === 409) { const t = await r.text(); if (t.includes('not_found')) return null; throw new Error('Dropbox: ' + t.slice(0, 120)); }
  if (!r.ok) throw new Error('Dropbox HTTP ' + r.status);
  const metaHdr = r.headers.get('Dropbox-API-Result');
  const data = await r.json();
  let rev = metaHdr ? JSON.parse(metaHdr).rev : null;
  if (!rev && path === DATA_PATH) throw new Error('Dropbox-Revision fehlt. Erneut abrufen.');
  return { data, rev };
}
/* Testversion: Ändern und Löschen nur im eigenen Testordner */
function nurTest(path) { if (TEST && path !== DATA_PATH && !String(path).toLowerCase().startsWith(PHOTO_DIR + '/') && !String(path).startsWith('/einkauf-test-eingang/')) throw new Error('Testversion: echte Daten bleiben unverändert'); }
async function dbxApi(ep, body) {
  if (!/get_temporary_link$/.test(ep)) nurTest(body.to_path || body.path);
  const r = await fetch('https://api.dropboxapi.com/2/' + ep, { method: 'POST', headers: { Authorization: 'Bearer ' + await accessToken(), 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error('Dropbox (' + r.status + ')'); return r.json();
}
async function dbxPutFile(path, blob) {
  nurTest(path);
  const r = await fetch('https://content.dropboxapi.com/2/files/upload', { method: 'POST',
    headers: { Authorization: 'Bearer ' + await accessToken(), 'Content-Type': 'application/octet-stream', 'Dropbox-API-Arg': dbxArg({ path, mode: 'add', autorename: true, mute: true }) }, body: blob });
  if (!r.ok) throw new Error('Hochladen fehlgeschlagen (' + r.status + ')'); return r.json();
}
async function dbxUpload(doc, rev) {
  const mode = rev ? { '.tag': 'update', update: rev } : { '.tag': 'add' };
  const r = await fetch('https://content.dropboxapi.com/2/files/upload', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + await accessToken(), 'Content-Type': 'application/octet-stream',
      'Dropbox-API-Arg': dbxArg({ path: DATA_PATH, mode, autorename: false, mute: true, strict_conflict: true }) },
    body: new Blob([JSON.stringify(VAR.hinaus(doc), null, 1)], { type: 'application/octet-stream' }) // mit je einem fertigen Rezept pro Variante für GutEssen
  });
  if (r.status === 409) return { conflict: true };
  if (!r.ok) throw new Error('Dropbox HTTP ' + r.status);
  const j = await r.json(); return { rev: j.rev };
}

let syncTimer = null, syncing = null, syncAgain = false;
function scheduleSync() { if (!connected()) return; clearTimeout(syncTimer); syncTimer = setTimeout(() => sync(), 900); }
async function sync(manual) {
  if (!connected()) { if (manual) { toast('Noch nicht mit Dropbox verbunden'); location.hash = '#/einstellungen'; } return; }
  if (syncing) { syncAgain = true; return syncing; }
  store.status = 'busy'; renderStatus();
  syncing = (async () => {
    try {
      for (let attempt = 0; attempt < 4; attempt++) {
        const sent = store.pending.length;
        if (!sent) {
          const remote = await dbxDownload();
          if (remote) { if (remote.rev !== store.rev) {
            const stimmt = VAR.stimmt(remote.data); store.base = ensureDoc(remote.data); store.rev = remote.rev;
            if (!stimmt) { const up = await dbxUpload(store.base, store.rev); if (up.conflict) continue; store.rev = up.rev; } // eine ältere App hat ein Rezept mit Varianten geändert: Fassungen für GutEssen erneuern
          } }
          else { if (store.rev && !TEST) throw new Error('Datenbank vorübergehend nicht verfügbar.');
            if (TEST) { const echt = await dbxDownload(ECHT_PATH); if (echt) { store.base = ensureDoc(echt.data); view = computeView(); } }
            const up = await dbxUpload(computeView(), null); if (up.conflict) continue; store.base = computeView(); store.rev = up.rev; }
          break;
        }
        if (TEST && !store.rev && !await dbxDownload()) { // vor dem Verbinden schon etwas angelegt: trotzdem erst die Kopie der echten Rezepte holen
          const echt = await dbxDownload(ECHT_PATH); if (echt) { store.base = ensureDoc(echt.data); view = computeView(); }
        }
        const up = await dbxUpload(computeView(), store.rev);
        if (up.conflict) { // jemand anderes hat gespeichert: neu laden, eigene Änderungen darauf anwenden
          const remote = await dbxDownload();
          if (!remote && TEST) { store.rev = null; continue; } // Testkopie wurde gelöscht: neu anlegen
          if (!remote) throw new Error('Datenbank fehlt. Lokale Änderungen bleiben erhalten.');
          // Einen parallelen Eingriff am gleichen Feld niemals still überschreiben.
          for (const op of store.pending) {
            if (op.t !== 'setRecipe') continue;
            const old = store.base.recipes[op.id], next = remote.data.recipes[op.id];
            if (old && !next || !old && next || old && next && Object.keys(op.patch).some(k =>
              JSON.stringify(old[k]) !== JSON.stringify(next[k]) && JSON.stringify(op.patch[k]) !== JSON.stringify(next[k]))) {
              throw new Error('Konflikt bei „' + (next?.name || old?.name || op.id) + '“. Lokale Änderungen bleiben erhalten. Bitte vor dem Abgleich exportieren.');
            }
          }
          store.base = ensureDoc(remote.data); store.rev = remote.rev;
          continue;
        }
        store.base = clone(store.base); store.pending.slice(0, sent).forEach(op => applyOp(store.base, op));
        store.pending = store.pending.slice(sent); store.rev = up.rev;
        if (!store.pending.length) break;
      }
      if (store.pending.length) throw new Error('Abgleich noch offen. Bitte erneut versuchen.');
      store.lastSync = Date.now(); store.status = 'ok'; store.error = '';
    } catch (e) {
      store.status = navigator.onLine === false ? 'offline' : 'err';
      store.error = e.message || String(e);
      if (manual) toast(store.status === 'offline' ? 'Offline – Änderungen bleiben gespeichert' : store.error);
    } finally {
      persist(); view = computeView(); syncing = null; VAR.pflege();
      if (!typing() && route().v !== 'ki') render(); else renderStatus(); // in der Prüfansicht nichts unter den Fingern neu zeichnen
      if (syncAgain) { syncAgain = false; scheduleSync(); }
    }
  })();
  return syncing;
}
const typing = () => !!document.querySelector('input:focus,textarea:focus,select:focus');
function statusInfo() {
  if (!connected()) return { cls: '', text: 'Nicht mit Dropbox verbunden – hier einrichten' };
  if (store.status === 'busy') return { cls: 'busy', text: 'Wird abgeglichen …' };
  if (store.status === 'offline') return { cls: 'busy', text: 'Offline – Änderungen werden später gespeichert' };
  if (store.status === 'err') return { cls: 'err', text: 'Abgleich fehlgeschlagen – erneut versuchen' };
  if (store.pending.length) return { cls: 'busy', text: 'Änderungen noch nicht gespeichert' };
  return { cls: 'ok', text: 'Dropbox synchron' + (store.lastSync ? ' · ' + fmtTime(store.lastSync) : '') };
}
function renderStatus() {
  document.querySelectorAll('[data-status]').forEach(el => { const s = statusInfo(); el.innerHTML = `<span class="dot ${s.cls}"></span>${esc(s.text)}`; });
  document.querySelectorAll('[data-act="refresh"]').forEach(b => b.classList.toggle('spin', store.status === 'busy'));
}

/* ---------- Fotos: liegen in der Dropbox, angezeigt über kurzlebige Links ---------- */
const photoMem = new Map(), photoBusy = new Set();
function photoSrc(path) {
  if (!path) return '';
  const m = photoMem.get(path); if (m && m.exp > Date.now()) return m.url;
  if (!photoBusy.has(path) && connected()) {
    photoBusy.add(path);
    dbxApi('files/get_temporary_link', { path })
      .then(j => { photoMem.set(path, { url: j.link, exp: Date.now() + 3.5 * 3600e3 }); photoBusy.delete(path); if (!typing() && route().v !== 'ki') render(); })
      .catch(() => { setTimeout(() => photoBusy.delete(path), 60000); });
  }
  return '';
}
async function shrinkImage(file, max = 1400) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return await new Promise(res => c.toBlob(res, 'image/jpeg', 0.82));
  } finally { URL.revokeObjectURL(url); }
}
/* Bild verkleinern und in die Dropbox legen → Pfad (oder '' bei Fehler, mit Meldung) */
async function uploadImage(id, file0, prefix = 'foto', max = 1400) {
  toast('Foto wird geladen …');
  let file; try { file = new Blob([await file0.arrayBuffer()], { type: file0.type || 'image/jpeg' }); }
  catch (e) { toast('Foto konnte nicht gelesen werden – bitte noch einmal versuchen'); return ''; }
  let blob; try { blob = await shrinkImage(file, max); } catch (e) { toast('Dieses Bildformat kann die App nicht lesen'); return ''; }
  if (!blob) { toast('Foto konnte nicht verkleinert werden'); return ''; }
  toast('Foto wird hochgeladen …');
  try {
    const meta = await dbxPutFile(`${PHOTO_DIR}/${id}/${prefix}-${Date.now().toString(36)}.jpg`, blob);
    const path = meta.path_display || meta.path_lower;
    photoMem.set(path, { url: URL.createObjectURL(blob), exp: Date.now() + 3.5 * 3600e3 });
    return path;
  } catch (e) { toast(e.message || 'Foto konnte nicht gespeichert werden'); return ''; }
}
async function clipImage() { // Bild aus der Zwischenablage oder null
  if (!navigator.clipboard || !navigator.clipboard.read) { toast('Einfügen geht in diesem Browser nicht – bitte „Foto“ nutzen'); return null; }
  try { for (const item of await navigator.clipboard.read()) { const type = item.types.find(t => t.startsWith('image/')); if (type) { const blob = await item.getType(type); return new File([blob], 'foto.' + (type.split('/')[1] || 'png').replace('jpeg', 'jpg'), { type }); } }
    toast('In der Zwischenablage ist kein Bild – erst ein Bild kopieren'); } catch (e) { toast('Kein Bild eingefügt'); }
  return null;
}
/* Zutaten aus dem Internet: recipe.shop = [{ name, url, photo }] – eigener Abschnitt mit Foto und Link */
async function setShopPhoto(id, i, file) {
  const path = await uploadImage(id, file, 'zutat', 600); if (!path) return;
  const list = clone(view.recipes[id].shop || []); if (!list[i]) return; list[i].photo = path;
  commit({ t: 'setRecipe', id, patch: { shop: list } }); toast('Foto gespeichert');
}
function shopHtml(r) {
  const list = (r.shop || []).filter(x => x.name || x.url); if (!list.length) return '';
  return `<section class="group"><div class="grouphead"><span class="grouptitle">Zutaten aus dem Internet</span></div><div class="card">${list.map(x => {
    const src = photoSrc(x.photo), inner = `${x.photo ? `<span class="thumb shopthumb" style="${src ? `background-image:url('${esc(src)}')` : ''}"></span>` : I.link}<span class="listtext"><span class="listname">${esc(x.name || linkShort(x.url))}</span>${x.url ? `<span class="liststat">${esc(linkShort(x.url))}</span>` : ''}</span>`;
    return x.url ? `<a class="row shoprow" href="${esc(linkHref(x.url))}" target="_blank" rel="noopener">${inner}<span class="chev">${I.chev}</span></a>` : `<div class="row shoprow">${inner}</div>`; }).join('')}</div></section>`;
}
function shopEdit(r) {
  const list = r.shop || [];
  return `<section class="group"><div class="grouphead"><span class="grouptitle">Zutaten aus dem Internet</span></div>
    ${list.map((x, i) => { const src = photoSrc(x.photo); return `<div class="card shopedit">
      <div class="field"><label>Zutat</label><input data-shop="${i}.name" value="${esc(x.name || '')}" placeholder="z. B. Tonkabohnen"></div>
      <div class="field"><label>Link</label><input data-shop="${i}.url" type="url" value="${esc(x.url || '')}" placeholder="https://…" autocapitalize="off" autocomplete="off"></div>
      <div class="field"><label>Foto</label><div class="photorow">${x.photo ? `<span class="thumb big" style="${src ? `background-image:url('${esc(src)}')` : ''}"></span>` : ''}
        <label class="secondary filebtn">${I.camera} Foto<input type="file" accept="image/*" data-act="shopPhoto" data-i="${i}" hidden></label>
        <button class="secondary" data-act="shopPaste" data-i="${i}">Kopiertes Bild einfügen</button></div></div>
      <div class="field"><button class="textbtn danger" data-act="shopDel" data-i="${i}">Diese Zutat entfernen</button></div></div>`; }).join('')}
    <button class="secondary" data-act="shopAdd">${I.plus} Zutat aus dem Internet hinzufügen</button>
    <div class="hint">Für besondere Zutaten, die du online kaufst: mit Link zum Shop und Foto.</div></section>`;
}
async function setPhoto(id, file0) {
  const path = await uploadImage(id, file0); if (!path) return;
  try {
    const old = (view.recipes[id] || {}).photo;
    commit({ t: 'setRecipe', id, patch: { photo: path } });
    if (old && old !== path) dbxApi('files/delete_v2', { path: old }).catch(() => {});
    toast('Foto gespeichert');
  } catch (e) { toast(e.message || 'Foto konnte nicht gespeichert werden'); }
}
const thumb = (r, cls = 'thumb') => {
  const src = photoSrc(r.photo), [bg, fg] = catColor(r.cat);
  return src ? `<span class="${cls}" style="background-image:url('${esc(src)}')"></span>`
    : `<span class="${cls} nophoto" style="background:${bg};color:${fg}">${katSvg(symName(cat(r.cat)))}</span>`;
};

/* ---------- Mengen umrechnen ---------- */
const UNIT = '(?:Pakete?|Pkt\\.?|Flaschen?|Köpfe|Kopf|Knollen?|Schalen?|Stiele?|Stängel|Rollen?|Riegel|Tafeln?|Spritzer|Schuss|Tropfen|Kugeln?|cm|kg|g|mg|l|ml|cl|dl|EL|TL|El|Tl|Msp\\.?|Prise[n]?|Stk\\.?|Stück|Bund|Dose[n]?|Pck\\.?|Päckchen|Packung(?:en)?|Tasse[n]?|Becher|Glas|Gläser|Zehe[n]?|Scheibe[n]?|Zweig(?:e)?|Handvoll|Tüte[n]?|Würfel|Blatt|Blätter|Stange[n]?|Liter|Ltr|L|Gramm|Kilo|cups?|sticks?|fl oz|oz|lbs?|pints?|quarts?)';
const FREMDMASS = /^(cups?|sticks?|fl oz|oz|lbs?|pints?|quarts?)$/;
const FRAC = { '½': .5, '¼': .25, '¾': .75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': .125 };
const NUM = '(?:\\d+\\s+\\d+/\\d+|\\d+/\\d+|\\d+(?:[.,]\\d+)?\\s*[½¼¾⅓⅔⅛]?|[½¼¾⅓⅔⅛])';
/* Wörter vor der Menge („knapp ¼ l“) bleiben stehen und stören das Umrechnen nicht */
const UNGEFAEHR = '(?:ca\\.\\s*|(?:[Cc]a|[Cc]irca|[Kk]napp|[Gg]ut|[Ee]twa|[Uu]ngefähr|[Rr]und)\\s+)';
const ohneUngefaehr = q => String(q || '').replace(new RegExp('^' + UNGEFAEHR), '');
const QTY_RE = new RegExp(`^(${UNGEFAEHR})?(${NUM})(\\s*[-–]\\s*(${NUM}))?(\\s*${UNIT}\\b\\.?)?\\s*`);
function parseNum(s) {
  s = s.trim();
  let m;
  if ((m = s.match(/^(\d+)\s+(\d+)\/(\d+)$/))) return +m[1] + m[2] / m[3];
  if ((m = s.match(/^(\d+)\/(\d+)$/))) return m[1] / m[2];
  if ((m = s.match(/^(\d+(?:[.,]\d+)?)?\s*([½¼¾⅓⅔⅛])?$/))) return (m[1] ? parseFloat(m[1].replace(',', '.')) : 0) + (m[2] ? FRAC[m[2]] : 0);
  return NaN;
}
function fmtNum(x) {
  if (x >= 20) return String(Math.round(x));
  if (x >= 10) return String(Math.round(x * 2) / 2).replace('.5', ',5');
  const whole = Math.floor(x), rest = x - whole;
  const fr = [[0, ''], [.25, '¼'], [1 / 3, '⅓'], [.5, '½'], [2 / 3, '⅔'], [.75, '¾'], [1, '']].reduce((a, b) => Math.abs(b[0] - rest) < Math.abs(a[0] - rest) ? b : a);
  const w = fr[0] === 1 ? whole + 1 : whole;
  if (!fr[1]) return String(w || (x > 0 ? '¼' : '0'));
  return (w ? w : '') + fr[1];
}
/* Zutat zerlegen: Menge (umgerechnet), Einheit, Rest. Zeilen mit Doppelpunkt am Ende sind Zwischenüberschriften. */
const FREMD_KLAMMER = new RegExp(`\\((${NUM})(?:\\s*[-–]\\s*(${NUM}))? (cups?|sticks?|fl oz|oz|ounces?|lbs?|pounds?|pints?|quarts?)\\)`);
function ingParts(text, k = 1) { // „etwa 150 g Zucker (¾ cup)“: das Originalmaß in der Klammer wächst mit
  const p = ingTeile(text, k);
  if (k !== 1 && p.rest) p.rest = p.rest.replace(FREMD_KLAMMER, (x, a, b, u) => `(${fmtNum(parseNum(a) * k)}${b ? '–' + fmtNum(parseNum(b) * k) : ''} ${u})`);
  if (p.rest) p.rest = inLiter(p.rest);
  return p;
}
function ingTeile(text, k) {
  const t = String(text || '').trim();
  if (/:\s*$/.test(t) && t.length < 60) return { head: t.replace(/:\s*$/, '') };
  const m = t.match(QTY_RE);
  if (!m || !m[2]) return { qty: '', rest: t };
  const a = parseNum(m[2]), b = m[4] ? parseNum(m[4]) : NaN;
  if (isNaN(a)) return { qty: '', rest: t };
  const u = m[5] ? m[5].trim() : '';
  const mu0 = METRISCH[u.replace(/\.$/, '')];
  if (mu0 && mu0[0] === 'ml') {
    /* Flüssigkeiten (Jörg, 1.1.2027: „1000 ml sind 1 L“): unter 1.000 ml in ml, ab da in L. Nur umgerechnete Mengen werden auf 50 ml gerundet. */
    const f = mu0[2], va = a * f * k, vb = m[4] ? b * f * k : NaN, gross = +metrKlein(isNaN(vb) ? va : vb) >= 1000;
    const fm = v => gross ? literZahl(k === 1 && v >= 1000 ? v : Math.round(v / 50) * 50) : metrKlein(v);
    return { qty: (m[1] || '') + fm(va) + (m[4] ? '–' + fm(vb) : '') + (gross ? ' L' : ' ml'), rest: t.slice(m[0].length) };
  }
  const mu = k !== 1 && mu0;
  if (mu) {
    /* Gewicht/Volumen: in g bzw. ml rechnen, dann passende Einheit wählen (unter 1 kg → g, ganze Zahlen) */
    const [base, big, f] = mu, va = a * f * k, vb = m[4] ? b * f * k : NaN;
    const gross = (isNaN(vb) ? va : vb) >= 1000;
    const fm = v => gross ? metrGross(v) : metrKlein(v);
    const q = (m[1] || '') + fm(va) + (m[4] ? '–' + fm(vb) : '') + ' ' + (gross ? big : base);
    return { qty: q, rest: t.slice(m[0].length) };
  }
  const loeffel = k !== 1 && /^(EL|TL)$/i.test(u) && { EL: 3, TL: 1 }[u.toUpperCase()];
  if (loeffel) {
    /* Löffel: auf ½ runden, unter 1 EL in TL, mindestens 1 TL */
    const va = a * loeffel * k, vb = m[4] ? b * loeffel * k : NaN, top = isNaN(vb) ? va : vb;
    /* Jörg: kleiner als 1 TL macht keinen Sinn → mindestens 1 TL */
    const half = v => fmtNum(Math.max(1, Math.round(v * 2) / 2));
    const inEL = loeffel === 3 && top >= 3, d = inEL ? 3 : 1;
    return { qty: (m[1] || '') + half(va / d) + (m[4] ? '–' + half(vb / d) : '') + (inEL ? ' EL' : ' TL'), rest: t.slice(m[0].length) };
  }
  if (k !== 1 && /^Prisen?$/.test(u)) {
    /* Prisen: ganze Zahl, mindestens 1 */
    const n = Math.max(1, Math.round(a * k));
    return { qty: (m[1] || '') + n + (n > 1 ? ' Prisen' : ' Prise'), rest: t.slice(m[0].length) };
  }
  let q = (m[1] || '') + (k === 1 ? m[2].trim() : fmtNum(a * k)) + (m[4] ? '–' + (k === 1 ? m[4].trim() : fmtNum(b * k)) : '');
  q += u ? ' ' + u : '';
  let rest = t.slice(m[0].length);
  // „¾ cup Zucker (etwa 150 g)“: die Umrechnung in der Klammer wächst mit
  if (k !== 1 && FREMDMASS.test(u)) rest = rest.replace(/\(etwa (\d+) (g|ml)\)/, (x, n, e) => { const v = n * k; return `(etwa ${(v >= 1000 ? Math.round(v / 50) * 50 : v >= 100 ? Math.round(v / 5) * 5 : Math.round(v)).toLocaleString('de-DE')} ${e})`; });
  return { qty: q, rest };
}
const METRISCH = { kg: ['g', 'kg', 1000], Kilo: ['g', 'kg', 1000], g: ['g', 'kg', 1], Gramm: ['g', 'kg', 1], mg: ['g', 'kg', 0.001], l: ['ml', 'l', 1000], L: ['ml', 'l', 1000], Ltr: ['ml', 'l', 1000], Liter: ['ml', 'l', 1000], ml: ['ml', 'l', 1], cl: ['ml', 'l', 10], dl: ['ml', 'l', 100] };
const literZahl = ml => (Math.round(ml) / 1000).toLocaleString('de-DE', { maximumFractionDigits: 3 });
/* Dasselbe für Texte (Schritte, Notizen, Klammern): nur die Anzeige, gespeichert bleibt der Wortlaut */
const inLiter = t => String(t ?? '').replace(/(?<![\w/=&.,-])(\d+(?:[.,]\d+)*)(?:(\s*[-–]\s*)(\d+(?:[.,]\d+)*))?\s?(ml|l|L|Liter|Ltr\.?)(?![\wäöüß])/g, (x, a, s, b, u) => {
  const f = u === 'ml' ? 1 : 1000, zahl = z => (/^\d{1,3}(\.\d{3})+$/.test(z) ? +z.replace(/\./g, '') : parseFloat(z.replace(',', '.'))) * f, v = zahl(b || a);
  return v >= 1000 ? literZahl(zahl(a)) + (b ? '–' + literZahl(v) : '') + ' L' : x;
});
/* unter 1000: ganze Zahl, ab 100 auf 5 gerundet, mindestens 1 */
function metrKlein(v) { return String(Math.max(1, v >= 100 ? Math.round(v / 5) * 5 : Math.round(v))); }
/* ab 1000: in kg/l, auf 50 g bzw. 50 ml gerundet, mit Komma */
function metrGross(v) { return String(Math.round(v / 50) * 50 / 1000).replace('.', ','); }
/* Zutaten-Editor als Liste: Menge | Einheit | Lebensmittel (gespeichert wird weiter als Textzeile) */
const EINHEITEN = ['g', 'kg', 'ml', 'l', 'EL', 'TL', 'Prise', 'Msp.', 'Stück', 'Bund', 'Zehe', 'Scheibe', 'Stange', 'Zweig', 'Blatt', 'Kopf', 'Knolle', 'Dose', 'Glas', 'Becher', 'Flasche', 'Päckchen', 'Packung', 'Paket', 'Tüte', 'Tafel', 'Würfel', 'Handvoll', 'Tasse', 'cm'];
const PLURAL = { Prise: 'Prisen', Zehe: 'Zehen', Scheibe: 'Scheiben', Stange: 'Stangen', Zweig: 'Zweige', Blatt: 'Blätter', Kopf: 'Köpfe', Knolle: 'Knollen', Dose: 'Dosen', Glas: 'Gläser', Flasche: 'Flaschen', Packung: 'Packungen', Paket: 'Pakete', Tüte: 'Tüten', Tafel: 'Tafeln', Tasse: 'Tassen', cup: 'cups', stick: 'sticks' };
const SINGULAR = Object.fromEntries(Object.entries(PLURAL).map(([a, b]) => [b, a]));
const unitNorm = u => { u = (u || '').trim(); const low = { gramm: 'g', liter: 'l', ltr: 'l', 'ltr.': 'l', kilo: 'kg', el: 'EL', tl: 'TL', 'stk': 'Stück', 'stk.': 'Stück', 'pck': 'Päckchen', 'pck.': 'Päckchen', 'pkt': 'Paket', 'pkt.': 'Paket', 'msp': 'Msp.' }[u.toLowerCase()]; return low || SINGULAR[u] || u; };
function ingSplit(text) { // Textzeile → { head } oder { q, u, n }
  const t = String(text || '').trim();
  if (/:\s*$/.test(t) && t.length < 60) return { head: t.replace(/:\s*$/, '') };
  const m = t.match(QTY_RE);
  if (!m || !m[2] || isNaN(parseNum(m[2]))) return { q: '', u: '', n: t };
  return { q: ((m[1] || '') + m[2].trim() + (m[4] ? '–' + m[4].trim() : '')).trim(), u: unitNorm(m[5]), n: t.slice(m[0].length).trim() };
}
function ingJoin({ head, q, u, n }) {
  if (head != null) return head.trim() ? head.trim() + ':' : '';
  q = (q || '').trim(); u = (u || '').trim(); n = (n || '').trim();
  if (u && PLURAL[u]) { const v = parseNum(ohneUngefaehr(q.split(/[–-]/).pop())); if (!isNaN(v) && v > 1) u = PLURAL[u]; }
  return [q, u, n].filter(Boolean).join(' ');
}
let ingMode = lsGet('ingMode', 'liste');
function ingEditor(r, vid = '') { // vid = Zutaten nur dieser Variante
  const rows = r.ingredients.map(ingSplit);
  const opts = cur => { const list = EINHEITEN.includes(cur) || !cur ? EINHEITEN : [cur, ...EINHEITEN]; return `<option value=""${cur ? '' : ' selected'}>–</option>` + list.map(u => `<option${u === cur ? ' selected' : ''}>${esc(u)}</option>`).join(''); };
  return `<div class="ingrows" data-order="ings" data-v="${esc(vid)}">${rows.map((x, i) => x.head != null
    ? `<div class="catitem ingrow ishead" data-id="${i}"><input class="ing-h" data-i="${i}" value="${esc(x.head)}" placeholder="Zwischenüberschrift" aria-label="Zwischenüberschrift"><button class="iconbtn small" data-act="ingDel" data-i="${i}" aria-label="Zeile löschen">${I.x || '×'}</button><span class="draghandle" aria-label="Verschieben">${I.grip}</span></div>`
    : `<div class="catitem ingrow" data-id="${i}"><input class="ing-q" data-i="${i}" value="${esc(x.q)}" inputmode="decimal" placeholder="0" aria-label="Menge"><select class="ing-u" data-i="${i}" aria-label="Einheit">${opts(x.u)}</select><span class="ingsp"></span><textarea class="ing-n" data-i="${i}" rows="1" placeholder="Lebensmittel, z. B. Mehl Type 405" aria-label="Lebensmittel">${esc(x.n)}</textarea><button class="iconbtn small" data-act="ingDel" data-i="${i}" aria-label="Zeile löschen">${I.x || '×'}</button><span class="draghandle" aria-label="Verschieben">${I.grip}</span></div>`).join('')}</div>
    <div class="ingadd"><button class="secondary" data-act="ingAdd">${I.plus} Zutat</button><button class="secondary" data-act="ingAddHead">${I.plus} Zwischenüberschrift</button></div>`;
}
function ingCollect(box = $('.ingrows')) { // alle Zeilen aus dem Editor lesen
  return [...box.querySelectorAll('.ingrow')].map(row => row.classList.contains('ishead')
    ? ingJoin({ head: row.querySelector('.ing-h').value })
    : ingJoin({ q: row.querySelector('.ing-q').value, u: row.querySelector('.ing-u').value, n: row.querySelector('.ing-n').value }));
}
const ingBox = el => el.closest('.ingcard').querySelector('.ingrows');
const ingSave = (id, box, list, still) => box.dataset.v ? VAR.setze(id, box.dataset.v, { ingredients: list.filter(Boolean) }, still) : commit({ t: 'setRecipe', id, patch: { ingredients: list.filter(Boolean) } }, still);
const ingAlt = (id, box) => (box.dataset.v ? view.recipes[id].varianten.find(v => v.id === box.dataset.v) : view.recipes[id]).ingredients || [];
const servings = {}; // gewählte Personenzahl je Rezept (nur auf diesem Gerät, solange die App offen ist)
const factor = r => r.serves && servings[r.id] ? servings[r.id] / r.serves : 1;
/* Wofür gilt die Menge? Personen bei Gerichten, sonst Stück, Brote, Gläser … */
const MENGE = ['Personen', 'Portionen', 'Stück', 'Brote', 'Brötchen', 'Kuchen', 'Bleche', 'Gläser', 'Flaschen'];
const MENGE1 = { Personen: 'Person', Portionen: 'Portion', Brote: 'Brot', Bleche: 'Blech', Gläser: 'Glas', Flaschen: 'Flasche' };
const mengeWort = (r, n) => { const u = r.yieldUnit || 'Personen'; return n === 1 ? (MENGE1[u] || u) : u; };
const ingHtml = (text, k) => {
  const p = ingParts(text, k);
  if (p.head) return `<li class="inghead">${esc(p.head)}</li>`;
  const ziel = verweis(p.rest);
  return `<li class="ing"><span class="qty">${esc(p.qty)}</span><span class="ingtext">${ziel ? `<a class="reflink" href="#/rezept/${encodeURIComponent(ziel)}">${esc(p.rest)}</a>` : esc(p.rest)}</span></li>`;
};
/* Verweis auf ein anderes Rezept: „Hefeteig (siehe Rezept)“, „1 x Hefeteig (siehe Hefeteig süß)“ → Link zu „Hefeteig (süß)“ */
function verweis(t) {
  const m = /^\s*(?:[\d.,–-]+\s*(?:TL|EL)?\s*)?(?:x\s+)?([A-Za-zÄÖÜäöüß-]+)[^(]*\(siehe\s+([^)]*)\)/i.exec(String(t || ''));
  if (!m) return '';
  const worte = s => NORM(s).replace(/[()]/g, ' ').split(/\s+/).filter(w => w.length > 1);
  const finde = q => { const ws = worte(q); return ws.length ? Object.entries(view.recipes).filter(([i, r]) => { const n = worte(r.name || ''); return ws.every(w => n.some(x => x.startsWith(w))); }) : []; };
  let treffer = /^rezept$/i.test(m[2].trim()) ? [] : finde(m[2]);
  if (!treffer.length) treffer = finde(m[1]); // „siehe Gewürzmischungen“ → Rezept „Lebkuchengewürz“
  if (!treffer.length) return '';
  treffer.sort((a, b) => (a[1].name || '').length - (b[1].name || '').length); // kürzester Name = Grundrezept
  return treffer[0][0];
}

/* ---------- Garschritte: Backofen, Temperatur und Zeit aus dem Text erkennen ---------- */
const DEV_RE = /(holz\s*backofen|holzofen|elektro-?\s*stein\s*backofen|elektro-?\s*steinofen|stein\s*backofen|steinofen|haushalts\s*backofen|auf dem herd|im ofen|backofen)/gi;
// Kochfeldangaben dürfen weder einen Ofen erben noch selbst eine Geräteanzeige auslösen.
const KOCHFELD_RE = /\bherd\b|kochfeld|pfanne|\btopf\b|(?:mittlerer|starker|schwacher|kleiner|hoher|niedriger|großer)\s+hitze|köchel|kochen lassen|aufkochen|simmern|schmoren/i;
const ohneFahrenheit = s => String(s).replace(/\d{2,3}(\s*[-–]\s*\d{2,3})?\s*(°\s*F|Grad Fahrenheit)(?![a-zäöü])/g, ''); // angezeigt wird nur °C
function garOne(s, devHint, prevDev) {
  s = ohneFahrenheit(s);
  let dev = devHint || '';
  if (!dev) {
    if (/holz\s*backofen|holzofen/i.test(s)) dev = 'Holzbackofen';
    else if (/stein\s*backofen|steinofen/i.test(s)) dev = 'Steinbackofen';
    else if (/backofen|\bofen\b|umluft|ober-?\s*\/?\s*(und\s*)?unterhitze|\bgrill|niedertemperatur|backstein|intervall|schwadomat|\bbacken\b|einschießen/i.test(s)) dev = 'Backofen';
    else if (KOCHFELD_RE.test(s)) return null;
  }
  let mode = '';
  if (/umluft/i.test(s)) mode = 'Umluft';
  else if (/ober-?\s*\/?\s*(und\s*)?unterhitze/i.test(s) && !/oberhitze\s*\d/i.test(s)) mode = 'Ober-/Unterhitze';
  else if (/niedertemperatur/i.test(s)) mode = 'Niedertemperatur';
  else if (/intervall[- ]?plus/i.test(s)) mode = 'Intervall Plus';
  else if (/intervall/i.test(s)) mode = 'Intervall-Dampf';
  else if (/schwadomat|mit dampf/i.test(s)) mode = 'mit Dampf';
  else if (/\bgrill\b|unter dem grill|grill des/i.test(s)) mode = 'Grill';
  const prog = (s.match(/programm\s+(P\d+)/i) || [])[1]; if (prog) mode = 'Programm ' + prog;
  const ou = s.match(/oberhitze\s*(\d{2,3})\s*(?:°|grad)?\s*c?,?\s*(?:und\s*)?unterhitze\s*(\d{2,3})/i);
  const t = s.replace(/(\d{2,3})\s*(?:°|grad)\s*(?:c\b)?\s*(drehen|wenden)/gi, '').replace(/kerntemperatur\s*(?:von\s*)?\d{2,3}\s*(?:°|grad)?\s*c?/gi, '');
  const rng = t.match(/(\d{2,3})\s*[-–]\s*(\d{2,3})\s*(?:°|grad)/i);
  const temps = [...t.matchAll(/(\d{2,3})\s*(?:°|grad)/gi)].map(m => +m[1]).filter(x => x >= 30 && x <= 500);
  if (!dev && temps.some(x => x >= 100) && /(brat|gar|back|röst|schmor)/i.test(s)) dev = 'Backofen';
  if (!dev && prevDev && /\d\s*(minuten|min|std|stunden?)/i.test(s) && /(bräun|brat|back|gar|schmor|köchel|weiter)/i.test(s)) dev = prevDev; // Fortsetzung des vorigen Garschritts
  if (!dev) return null;
  const kern = (s.match(/kerntemperatur\s*(?:von\s*)?(\d{2,3})/i) || [])[1];
  const tm = s.match(/(\d+(?:[,.]\d+)?(?:\s*(?:[-–]|bis)\s*\d+(?:[,.]\d+)?)?)\s*(minuten|min\.?|std\.?|stunden?|h)(?![a-zäöü])/i);
  const time = tm ? tm[1].replace(/\s*(?:-|–|bis)\s*/, '–') + (/^(std|stunde|h)/i.test(tm[2]) ? ' Std.' : ' Min.') : '';
  let temp = '';
  if (ou) temp = 'oben ' + ou[1] + ' °C · unten ' + ou[2] + ' °C';
  else if (rng) temp = rng[1] + '–' + rng[2] + ' °C';
  else if (temps.length > 1 && temps[0] !== temps[1]) temp = temps[0] + ' → ' + temps[1] + ' °C';
  else if (temps.length) temp = temps[0] + ' °C';
  if (!temp && !time && !mode) return null;
  return { dev, mode, temp, time, kern: kern ? kern + ' °C' : '' };
}
function garInfo(text, prevDev) {
  const s = String(text || '');
  if (/\d+\s*(sek|min)\.?\s*\/|varoma|teigstufe|linkslauf/i.test(s)) return null; // Thermomix-Schritte bleiben normale Schritte
  const hits = [...s.matchAll(DEV_RE)];
  const norm = w => /holz/i.test(w) ? 'Holzbackofen' : /stein/i.test(w) ? 'Steinbackofen' : /herd/i.test(w) ? null : 'Backofen';
  if (new Set(hits.map(h => norm(h[0]))).size > 1) { // mehrere Geräte zur Wahl, z. B. Holzbackofen oder Steinbackofen
    const out = [];
    hits.forEach((h, i) => { if (!norm(h[0])) return; const g = garOne(s.slice(i ? h.index : 0, hits[i + 1] ? hits[i + 1].index : s.length), norm(h[0])); if (g && !out.some(o => o.dev === g.dev && o.temp === g.temp)) out.push(g); });
    return out.length ? out : null;
  }
  const g = garOne(s, '', prevDev); return g ? [g] : null;
}
function garList(steps) { // Garinfos für alle Schritte; ein Schritt ohne Gerät erbt es vom direkt vorigen Garschritt
  let prev = '', ofenGeh = '';
  return steps.map(t => { let g = garInfo(t, prev);
    // ging der Teig schon im Ofen, läuft eine spätere Gehzeit ohne Gerät („erneut 30 Min. gehen lassen“) auch dort
    if (!g && ofenGeh && istGehen(t)) g = [{ dev: ofenGeh, mode: '', temp: '', time: waitTime(t), kern: '' }];
    if (g) { const geh = istGehen(t, g), o = g[0]; ofenGeh = geh ? o.dev : ''; }
    prev = g ? g[g.length - 1].dev : ''; return g; });
}
const GAR_ICON = {
  oven: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><rect x="7" y="10" width="10" height="7" rx="1.2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M7.5 7h.01M11 7h.01M14.5 7h2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  tm: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h12l-1.4 11.2A2 2 0 0 1 13.6 20H8.4a2 2 0 0 1-2-1.8L5 7z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M16.6 9.5h1.9a1.5 1.5 0 0 1 1.5 1.5v3a1.5 1.5 0 0 1-1.5 1.5h-2.4M4 7h14M9 4h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M8.5 14.5l2.5-2 2.5 2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  geh: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 14h17l-1.6 5.2A2 2 0 0 1 17 20.6H7a2 2 0 0 1-1.9-1.4L3.5 14z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M6 14c0-3.4 2.7-5.6 6-5.6s6 2.2 6 5.6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2.5v4M10 4.3l2-1.8 2 1.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};
/* Gehzeit: Teig „gehen lassen“, Stock-/Stückgare – auch im Ofen bei wenig Hitze (bis 60 °C) */
const GEH_RE = /\bgehen\b|\bgehzeit|gare\b|gärzeit|\bgären/i;
const istGehen = (text, g) => GEH_RE.test(String(text || '')) && !(g || []).some(x => { const n = parseInt(String(x.temp || '').replace(/[^\d].*$/, ''), 10); return n > 60; });
const garHtml = (list, text) => { const geh = istGehen(text, list); return `<div class="gar">${list.map(g => `<div class="garrow">${geh ? `<span class="gardev gehdev">${GAR_ICON.geh}Gehzeit · ${esc(g.dev)}</span>` : `<span class="gardev">${GAR_ICON.oven}${esc(g.dev)}${g.mode ? ` · ${esc(g.mode)}` : ''}</span>`}
  ${g.temp ? `<span class="garchip temp">${esc(g.temp)}</span>` : ''}${g.time ? `<span class="garchip time">⏱ ${esc(g.time)}</span>` : ''}${g.kern ? `<span class="garchip">Kern ${esc(g.kern)}</span>` : ''}</div>`).join('')}</div>`; };
/* Zeit in einem Schritt ohne Gerät (z. B. „30 Minuten kalt stellen“, „über Nacht ruhen“): nur als Hinweis mit Wecker-Symbol */
function waitTime(text) {
  const s = String(text || '');
  const tm = s.match(/((?:\d+(?:[,.]\d+)?\s*[¼½¾]?|[¼½¾])(?:\s*(?:[-–]|bis)\s*(?:\d+(?:[,.]\d+)?\s*[¼½¾]?|[¼½¾]))?)\s*(sekunden?|sek\.?|minuten?|min\.?|std\.?|stunden?|h|tage?n?)(?![a-zäöü])/i);
  if (tm) return tm[1].trim().replace(/\s*(?:-|–|bis)\s*/, '–') + (/^(std|stunde|h)/i.test(tm[2]) ? ' Std.' : /^sek/i.test(tm[2]) ? ' Sek.' : /^tag/i.test(tm[2]) ? (/^1$/.test(tm[1]) ? ' Tag' : ' Tage') : ' Min.');
  if (/über\s*nacht/i.test(s)) return 'über Nacht';
  return '';
}
/* Thermomix-Schritte („3 min/Stufe 4“, „10 Sek./37 °C/Stufe 2“, Linkslauf, Varoma, Teigstufe): Marker für Zeit, Temperatur, Stufe */
function tmInfo(text) {
  const s = String(text || '');
  if (/(?:\bherd\b|kochfeld|gas|platte|induktion)/i.test(s) && !/thermomix|\bTM\b|varoma|linkslauf|teigstufe/i.test(s)) return null;
  if (!/stufe|varoma|linkslauf|\bTM\b|thermomix/i.test(s)) return null;
  const out = [];
  const tm = s.match(/(\d+(?:[,.]\d+)?(?:\s*[-–]\s*\d+(?:[,.]\d+)?)?)\s*(sek(?:unden)?|sec|min(?:uten)?|std|stunden?)\.?(?![a-zäöü])/i);
  if (tm) out.push('⏱ ' + tm[1].replace(/\s*[-–]\s*/, '–') + (/^s/i.test(tm[2]) ? ' Sek.' : /^(std|stunde)/i.test(tm[2]) ? ' Std.' : ' Min.'));
  if (/varoma/i.test(s)) out.push('Varoma');
  else { const t = ohneFahrenheit(s).match(/(\d{2,3})\s*(?:°|grad)/i); if (t) out.push(t[1] + ' °C'); }
  const st = s.match(/(?<!teig)stufe\s*(\d+(?:[,.]\d+)?(?:\s*[-–]\s*\d+(?:[,.]\d+)?)?)/i);
  if (/teigstufe|teigknet/i.test(s)) out.push('Teigstufe');
  else if (st) out.push('Stufe ' + st[1].replace(/\s*[-–]\s*/, '–'));
  else if (/sanftrührstufe/i.test(s)) out.push('Sanftrührstufe');
  if (/linkslauf/i.test(s)) out.push('↺ Linkslauf');
  return out.length ? out : null;
}
/* mehrere Einstellungen in einem Schritt: je Satz eine Zeile */
function tmRows(text) {
  const s = String(text || ''); if (!/stufe|varoma|linkslauf|\bTM\b|thermomix/i.test(s)) return null;
  const rows = s.split(/(?<=[.;!])\s+|\s+(?=dann\s)/i).map(tmInfo).filter(x => x && x.some(c => /^⏱|^Stufe|^Teig|^Varoma|°C|^Sanft/.test(c)));
  return rows.length ? rows : null;
}
const tmHtml = rows => `<div class="gar">${rows.map(list => `<div class="garrow"><span class="gardev tmdev">${GAR_ICON.tm}Thermomix</span>${list.map(c => `<span class="garchip ${/^⏱/.test(c) ? 'time' : ''}">${esc(c)}</span>`).join('')}</div>`).join('')}</div>`;
function stepMarks(g, text) {
  if (g) {
    // Bei zwei Zubereitungsarten die Zeit am Kochfeld vom Ofen getrennt halten.
    const extra = [...String(text).matchAll(DEV_RE)].filter(m => /herd/i.test(m[0]))
      .map(m => waitHtml(text.slice(m.index + m[0].length).split(DEV_RE)[0])).join('');
    return garHtml(g, text) + extra;
  }
  const t = tmRows(text);
  return t ? tmHtml(t) : waitHtml(text);
}
const waitHtml = text => { const t = waitTime(text), geh = istGehen(text); return t || geh ? `<div class="gar"><div class="garrow">${geh ? `<span class="gardev gehdev">${GAR_ICON.geh}Gehzeit</span>` : ''}${t ? `<span class="garchip time">⏱ ${esc(t)}</span>` : ''}</div></div>` : ''; };
function preheat(steps) { // erster Ofen-Schritt mit Temperatur, als Hinweis zum Vorheizen (o.at = Nummer des Schritts)
  for (let i = 0; i < steps.length; i++) { const g = garInfo(steps[i]); const o = g && !istGehen(steps[i], g) && g.find(x => /\d/.test(x.temp)); if (o) { // geht der Teig vorher im selben Ofen, wird erst danach vorgeheizt (o.ab = erster Schritt danach)
      // spätere Gehzeiten ohne eigenes Gerät („erneut 30 Min. gehen lassen“) laufen dann ebenfalls im Ofen
      let ab = 0, imOfen = false; for (let j = 0; j < i; j++) { const h = garInfo(steps[j]);
        if (h && istGehen(steps[j], h) && h.some(x => x.dev === o.dev)) { imOfen = true; ab = j + 1; }
        else if (imOfen && !h && istGehen(steps[j])) ab = j + 1; }
      return { ...o, at: i, ab }; } }
  return null;
}
const phWhen = o => o ? ` <span class="phwhen">(${o.ab ? `erst nach Schritt ${o.ab}, ` : ''}für Schritt ${o.at + 1})</span>` : '';
const preheatHtml = (steps, extra = '') => { const o = preheat(steps); return o ? `<div class="preheat">${GAR_ICON.oven}<span><b>Vorheizen:</b> ${esc(o.dev)}${o.mode ? ', ' + esc(o.mode) : ''}, ${esc(o.temp)}${extra}</span></div>` : ''; };

/* ---------- Kochen: Fortschritt nur auf diesem Gerät ---------- */
const runs = lsGet('runs', {});
const saveRuns = () => lsSet('runs', runs);
const runKey = (i, t) => i + ':' + t;
const istCookidoo = u => /cookidoo\./i.test(String(u || ''));
const linkNur = r => !isNote(r) && /^(https?:|www\.)/i.test(r.source || '') && !r.ingredients.length && !(r.steps || []).length;
const linkKnopf = r => !isNote(r) && /^(https?:|www\.)/i.test(r.source || '') && istCookidoo(r.source);
const linkKarte = r => `<a class="linkkarte" href="${esc(linkHref(r.source))}" target="_blank" rel="noopener">${I.link}<span><b>${istCookidoo(r.source) ? 'In Cookidoo öffnen' : 'Rezept öffnen'}</b><small>${esc(/^(https?:|www\.)/i.test(r.source) ? linkShort(r.source) : r.source)}</small></span><span class="chev">${I.chev}</span></a>`;
function cookSeq(r, tab) { // abzuhakende Punkte: Zutaten ohne Zwischenüberschriften, Schritte
  if (tab === 'z') { let head = ''; return r.ingredients.map((t, i) => { const p = ingParts(t); if (p.head) { head = p.head; return null; } return { key: runKey(i, t), i, text: t, head }; }).filter(Boolean); }
  return r.steps.map((t, i) => ({ key: runKey(i, t), i, text: t, n: i + 1 }));
}
/* Welche Zutaten gehören zu welchem Schritt? Erkannt an den Hauptwörtern (groß geschrieben) des Zutatennamens.
   Jede Zutat steht beim ersten Schritt, der sie nennt. Zusammengesetzte Wörter zählen auch über ihr Ende
   („Haselnüsse“ passt zu „Nüsse“, „Lebkuchengewürz“ zu „Gewürz“). Ohne Treffer: bei keinem Schritt. */
const ZUTAT_AUCH = { kuvertur: ['schokolad', 'glasur', 'guss'], ei: ['eier', 'eiweiß', 'eigelb'], eigelb: ['eier', 'eigelb'], eiweiß: ['eiweiß', 'eischne', 'schne'] };
const passt = (k, w) => w === k || (w[0] === '-' && k.startsWith(w.slice(1))) || (k.length >= 4 && w.startsWith(k)) || (ZUTAT_AUCH[k] || []).some(a => w.startsWith(a));
// Grundwort am Ende zählt zuerst („Lebkuchengewürz“ → „Gewürz“), dann Wortanfang („Hackfleisch“ → „Hack“)
const passtEnde = (k, w) => w[0] !== '-' && (w.length >= 3 || w === 'ol') && (k.endsWith(w) || (k.length >= 5 && w.endsWith(k)));
const passtStart = (k, w) => w[0] !== '-' && w.length >= 4 && w !== 'back' && k.startsWith(w); // „backen“ ist kein Backmalz
/* gleicher Wortanfang von mindestens 7 Buchstaben („Vanillestange“ – „Vanilleschote“, „Hähnchenunterschenkel“ – „Hähnchenschenkel“) */
const passtAnfang = (k, w) => { if (w[0] === '-' || k.length < 7 || w.length < 7) return false; let i = 0; while (i < k.length && k[i] === w[i]) i++; return i >= 7; };
const NORM = w => w.toLowerCase().replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/[éèê]/g, 'e').replace(/[îï]/g, 'i').replace(/[âà]/g, 'a');
const STAMM = w => NORM(w).replace(/(en|er|n|e|s)$/, '');
const KEINE_ZUTAT = new Set(['fur', 'zum', 'etwa', 'ca', 'stuck', 'pris', 'teig', 'fullung', 'guss', 'glasur', 'soß', 'sauc', 'deko', 'den', 'di', 'da']);
/* Sammelwörter im Schritt („Gewürze“, „Gemüse“, „Kräuter“, „Früchte“) stehen für passende Zutaten */
const SAMMEL = {
  gewurz: /gewurz|thymian|rosmarin|petersili|dill|beifu|salbei|oregano|knoblauch|korner|salz|pfeff|zimt|nelk|wacholder|lorbeer|piment|kardamom|muskat|anis|koriand|kummel|cumin|paprika|chili|curry|majoran|vanill|ingw|macis|senfkorn|pfefferkorn|cayenn/,
  kraut: /thymian|rosmarin|petersili|dill|schnittlauch|majoran|beifu|basilikum|salbei|oregano|kerbel|estragon|minz/,
  gemus: /suppengrun|zwiebel|karott|mohr|sellerie|lauch|porree|knoblauch|paprika|zucchini|auberg|petersilienwurz|pastinak|tomat|schalott|kartoff/,
  frucht: /frucht|apfel|birn|orang|quitt|mandarin|pflaum|aprikos|pfirsich|kirsch|beer|zitron/,
  obst: /frucht|apfel|birn|orang|quitt|mandarin|pflaum|aprikos|pfirsich|kirsch|beer/,
  mehl: /mehl|griess|grieß/,
};
/* Schritte wie „Alle übrigen Zutaten zugeben“ bekommen alles, was sonst keinem Schritt zugeordnet ist */
const ALLE_ZUTATEN = /(alle|übrigen?|restlichen?|sämtliche|andere[n]?)\s+(\S+\s+)?zutaten|alle packungen|rest der zutaten|restzutaten|zutaten\s+(mischen|vermischen|verrühren|vermengen|verkneten|kneten|in\b)|(vorteig|hauptteig|teig)zutaten|die zutaten\b/i;
function stepIngs(r) {
  const out = r.steps.map(() => []);
  if (!r.steps.length) return out;
  // „Orangen- und Zitronenschalen“: der Wortanfang vor dem Bindestrich zählt als Anfang einer Zutat
  const stepWords = r.steps.map(t => new Set([...(String(t).match(/[A-Za-zÄÖÜäöüßàâéèêîïôûç]{2,}/g) || []).filter(w => !/^ein$/i.test(w)).map(STAMM), // „ein“ ist kein Ei
    
    ...(String(t).match(/[A-Za-zÄÖÜäöüß]{3,}(?=-\s)/g) || []).map(w => '-' + STAMM(w + 'x').slice(0, -1))]));
  const wortKeys = txt => (txt.match(/[A-ZÄÖÜ][A-Za-zÄÖÜäöüßàâéèêîïôûç-]+/g) || []).flatMap(w => w.split('-')).map(STAMM).filter(w => w.length >= 2 && !KEINE_ZUTAT.has(w));
  // Zwischenüberschriften („Vorteig:“, „Für die Füllung:“)
  let head = '';
  const items = [];
  r.ingredients.forEach((t, n) => { const p = ingParts(t); if (p.head) { head = p.head; return; } items.push({ t, n, p, head }); });
  const gleich = (k, w) => w === k || (k.length >= 4 && w.startsWith(k));
  const titel = NORM(r.name || '');
  const headStep = {}, headLose = {};
  [...new Set(items.map(x => x.head).filter(Boolean))].forEach(h => {
    if (/^\s*(ergibt|reicht|zutaten|für\s+(\d|ca))/i.test(h)) return; // „Ergibt 2 Brote:“ ist keine Gruppe
    const hk = (h.replace(/\(.*?\)/g, ' ').match(/[A-Za-zÄÖÜäöüß]{3,}/g) || []).filter(w => !/^(für|den|die|das|der|dem|und|zum|zur|pro|mit)$/i.test(w)).map(STAMM);
    if (!hk.length) return;
    // fest: ein Schritt beginnt mit dem Hauptwort der Überschrift („Vorteig: …“) oder nennt „Vorteigzutaten“
    const i = r.steps.findIndex(t => {
      const m = /^\s*([A-Za-zÄÖÜäöüß -]{3,40}):/.exec(t);
      const pw = m ? (m[1].match(/[A-Za-zÄÖÜäöüß]{3,}/g) || []).map(STAMM) : [];
      return pw.some(w => gleich(hk[0], w)) || NORM(t).includes(hk[0] + 'zutat');
    });
    if (i >= 0) { headStep[h] = i; return; }
    // lose: ein Schritt nennt das Hauptwort („Streusel aufstreuen“, „Gemüse für die Sauce“) – nicht, wenn es im Rezeptnamen steht
    const k0 = hk[0];
    const j = r.steps.findIndex((t, n) => new RegExp('f(u|ü)r (den|die|das) ' + k0).test(NORM(t)) || ((!titel.includes(k0) || n < r.steps.length - 1) && [...stepWords[n]].some(w => gleich(k0, w))));
    if (j >= 0) headLose[h] = j;
  });
  // Aufbewahren/Lagern-Schritte bekommen keine Zutaten über Sammelwörter oder „die Zutaten“
  const lager = r.steps.map(t => /aufbewahr|lager[nt]?\b|haltbar/i.test(t));
  // „Alle Zutaten …“ (ohne „übrigen/restlichen/anderen“): alles aus dem Hauptteil, was nicht schon früher gebraucht wird
  const gAlle = r.steps.findIndex(t => /\balle\s+zutaten\b/i.test(t) && !/(übrig|restlich|ander)\S*\s+zutaten/i.test(t));
  const ersteGruppe = items.length ? items[0].head : '';
  const funde = items.map(({ p, head }) => {
    if (head in headStep) return { i: headStep[head], fest: true };
    const name = String(p.rest).replace(/\(.*?\)/g, ' ').split(/[,;]| oder | zum | für /)[0];
    let keys = wortKeys(name); if (!keys.length) keys = wortKeys(String(p.rest));
    const alle = wortKeys(String(p.rest)); // auch Alternativen („… oder Vanillezucker“, „alternativ: Gemüsebrühe“)
    const such = (from = 0, sammel = true) => {
      const f1 = (f, ks) => ks.length ? stepWords.findIndex((ws, j) => j >= from && ks.some(k => [...ws].some(w => f(k, w)))) : -1;
      let i = -1, direkt = false; for (const [f, ks] of [[passt, keys], [passtEnde, keys], [passtStart, keys], [passt, alle], [passtEnde, alle], [passtStart, alle], [passtAnfang, alle]]) { if (i < 0) { i = f1(f, ks); direkt = i >= 0 && ks === keys; } }
      if (i >= 0 || !sammel) return { i, direkt };
      const all = alle.join(' ') + ' ' + NORM(String(p.rest));
      return { i: stepWords.findIndex((ws, j) => j >= from && !lager[j] && [...ws].some(w => SAMMEL[w] && SAMMEL[w].test(all))), direkt: false };
    };
    return { ...such(), such, keys };
  });
  // Gleiche Zutat mehrmals („250 ml lauwarme Milch“, „30 ml kalte Milch“): das Eigenschaftswort entscheidet über den Schritt
  items.forEach((x, n) => {
    const f = funde[n]; if (!f.keys || !f.keys.length) return;
    const adjOf = t => (String(t).match(/(?:^|\s)([a-zäöüß]{4,})(?=\s)/g) || []).map(w => NORM(w.trim()).slice(0, 4));
    const dup = items.filter((y, m) => m !== n && funde[m].keys && funde[m].keys.some(k => f.keys.includes(k)));
    if (!dup.length) return;
    const fremdAdj = new Set(dup.flatMap(y => adjOf(y.p.rest)));
    const adj = adjOf(x.p.rest).filter(a => !fremdAdj.has(a));
    if (!adj.length) return;
    const j = r.steps.findIndex((t, i) => { const tn = NORM(t); return adj.some(a => new RegExp('\\b' + a).test(tn)) && f.keys.some(k => [...stepWords[i]].some(w => gleich(k, w))); });
    if (j >= 0) { f.i = j; f.fest = true; }
  });
  // Gruppen: Zutaten, die es auch in einer anderen Gruppe gibt (Zwiebeln für Brühe und Eintopf), Allerweltszutaten
  // (Wasser, Salz …) und solche ohne Treffer werden erst ab dem Schritt gesucht, in dem die Gruppe beginnt
  const ALLERWELT = /^(wass|salz|zuck|pfeff|ol|butt|mehl|milch)$/;
  [...new Set(items.map(x => x.head).filter(h => h && !(h in headStep)))].forEach(h => {
    const inGr = items.map((x, n) => n).filter(n => items[n].head === h);
    const fremd = new Set(items.flatMap((x, n) => x.head !== h && funde[n].keys ? funde[n].keys : []));
    const eigen = n => funde[n].direkt && !funde[n].keys.some(k => fremd.has(k) || ALLERWELT.test(k));
    const L = h in headLose ? headLose[h] : Infinity;
    const anker = Math.min(L, ...inGr.filter(eigen).map(n => funde[n].i));
    if (!isFinite(anker)) return;
    inGr.filter(n => !eigen(n) && !funde[n].fest).forEach(n => {
      const f = funde[n];
      if (isFinite(L)) { const j = f.such(anker, false).i; f.i = j >= 0 ? j : L; }
      else if (anker > 0 && f.i < anker) { const j = f.such(anker).i; if (j >= 0) f.i = j; }
    });
  });
  const rest = [], ga = r.steps.findIndex((t, j) => !lager[j] && ALLE_ZUTATEN.test(t));
  items.forEach(({ n, head }, x) => {
    let i = funde[x].i;
    // „die anderen Zutaten“ kneten, danach mit Eigelb bestreichen: das ganze Ei der Liste gehört in den Teig
    if (ga >= 0 && i > ga && !funde[x].fest && funde[x].keys.includes('ei') && !stepWords[i].has('ei') && /bestr(e?i)ch|bepinsel/i.test(r.steps[i])) i = ga;
    if (!funde[x].fest && head === ersteGruppe && gAlle >= 0 && (i < 0 || i > gAlle)) i = gAlle;
    if (i >= 0) out[i].push(n); else rest.push(n);
  });
  if (ga >= 0) out[ga].push(...rest);
  // Reihenfolge wie in der Zutatenliste
  return out.map(l => l.sort((x, y) => x - y).map(n => r.ingredients[n]));
}
function stepIngHtml(list, k) {
  if (!list || !list.length) return '';
  return `<span class="stepings">${list.map(t => { const p = ingParts(t, k); return `<span class="sting">${p.qty ? `<b>${esc(p.qty)}</b> ` : ''}${esc(p.rest)}</span>`; }).join('')}</span>`;
}
/* schon angefangen? → { tab, ci, n } zum Weitermachen, sonst null (ruft runOf nicht auf, ändert nichts) */
function laufend(r) {
  const run = runs[VAR.lauf(r)]; if (!run || Date.now() - (run.at || 0) > 48 * 3600e3) return null;
  if (!(run.done.z || []).length && !(run.done.s || []).length) return null;
  const seq = cookSeq(r, 's'), done = new Set(run.done.s || []), ci = seq.findIndex(x => !done.has(x.key));
  if (!(run.done.s || []).length) { const z = cookSeq(r, 'z'), dz = new Set(run.done.z || []); if (z.some(x => !dz.has(x.key))) return { tab: 'z', ci: 0, n: 0 }; }
  return { tab: 's', ci: ci < 0 ? seq.length - 1 : ci, n: ci < 0 ? 0 : seq[ci].n };
}
function runOf(id) {
  id = VAR.lauf(id);
  const run = runs[id] || (runs[id] = { tab: 'z', done: { z: [], s: [] }, cur: { z: 0, s: 0 }, at: Date.now() });
  if (Date.now() - (run.at || 0) > 48 * 3600e3) { run.done = { z: [], s: [] }; run.cur = { z: 0, s: 0 }; run.tab = 'z'; } // nach 2 Tagen frisch anfangen (Kochen mit Pausen, z. B. Kartoffeln abkühlen lassen)
  run.at = Date.now();
  return run;
}

/* ---------- Ansichten ---------- */
function route() {
  const h = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  if (h[0] === 'kategorie' && (cat(h[1]) || !h[1])) return { v: h[1] && h[2] === 'bearbeiten' ? 'catEdit' : 'cat', id: h[1] || '' }; // leer = „Ohne Kategorie“
  if (h[0] === 'rezept' && view.recipes[h[1]]) return { v: h[2] === 'bearbeiten' ? 'edit' : h[2] === 'kochen' ? 'cook' : 'recipe', id: h[1] };
  if (h[0] === 'kategorien') return { v: 'cats' };
  if (h[0] === 'neu') return { v: 'new', id: h[1] || '' };
  if (h[0] === 'ki') return { v: 'ki' };
  if (h[0] === 'einstellungen') return { v: 'settings' };
  return { v: 'home' };
}
const refreshBtn = () => `<button class="iconbtn" data-act="refresh" aria-label="Aktualisieren">${I.refresh}</button>`;
function topBar(backHref, backLabel, right = '') {
  return `<div class="bar">${backHref ? `<a class="iconbtn backbtn" href="${backHref}" aria-label="Zurück${backLabel ? ' zu ' + esc(backLabel) : ''}">${I.back}</a>` : backLabel === 'app' ? '<span class="name"><span class="appicon" aria-hidden="true"></span>GutKochen</span>' : '<span></span>'}<div class="icons">${right}</div></div>`; // Zurück nur als runder Pfeil wie in „Unterwegs“
}
const foot = () => `<a class="foot" href="#/einstellungen" data-status></a>`;

let search = '';
function recipeRow(r, sub) {
  return `<a class="row rrow" href="#/rezept/${encodeURIComponent(r.id)}">${thumb(r)}<span class="listtext"><span class="listname">${esc(r.name || 'Ohne Namen')}</span><span class="liststat">${esc(sub)}</span></span><span class="chev">${I.chev}</span></a>`;
}
const isNote = r => r && r.kind === 'notiz';
const recipeSub = r => {
  if (isNote(r)) { const first = (r.notes || '').split('\n').map(x => x.trim()).find(Boolean); return 'Notiz' + (first ? ' · ' + first.slice(0, 40) : ''); }
  if (!r.ingredients.length && !r.steps.length) return r.source ? (istCookidoo(r.source) ? 'Thermomix · Cookidoo' : 'nur Link · noch ergänzen') : 'noch leer';
  return [r.serves ? `für ${r.serves} ${mengeWort(r, r.serves)}` : '', r.ingredients.filter(t => !ingParts(t).head).length + ' Zutaten', VAR.hat(r) ? r.varianten.length + (r.varianten.length === 1 ? ' Variante' : ' Varianten') : ''].filter(Boolean).join(' · ');
};
function searchHtml() {
  const q = norm(search).trim(); if (!q) return '';
  const words = q.split(/\s+/);
  const hits = Object.values(view.recipes).map(r => {
    const name = norm(r.name), ing = norm([...r.ingredients, ...(r.varianten || []).flatMap(v => [v.name, ...(v.ingredients || [])])].join(' ') + ' ' + (r.notes || ''));
    if (!words.every(w => name.includes(w) || ing.includes(w))) return null;
    return { r, score: words.filter(w => name.includes(w)).length };
  }).filter(Boolean).sort((a, b) => b.score - a.score || a.r.name.localeCompare(b.r.name, 'de'));
  if (!hits.length) return `<div class="card"><div class="empty">Nichts gefunden für „${esc(search.trim())}“.</div></div>`;
  return `<div class="card">${hits.slice(0, 60).map(({ r }) => recipeRow(r, (cat(r.cat) || {}).name || 'Ohne Kategorie')).join('')}</div>`;
}
function homeBody() {
  if (search.trim()) return `<section class="group"><div class="grouphead"><span class="grouptitle">Suche</span></div>${searchHtml()}</section>`;
  const all = Object.values(view.recipes);
  const planned = all.filter(r => r.planned && !VAR.alle(r).some(laufend)).sort((a, b) => a.planned.localeCompare(b.planned)).slice(0, 4); // zuerst vorgemerkt zuerst
  const weiter = all.flatMap(VAR.alle).filter(r => laufend(r)).sort((a, b) => (runs[VAR.lauf(b)].at || 0) - (runs[VAR.lauf(a)].at || 0)).slice(0, 4);
  const loose = recipesIn('');
  // kleine Kacheln: „Zum Weiterkochen“ (angefangen, nur dieses Gerät) und „Demnächst geplant“
  const tiles = (title, list, act) => list.length ? `<section class="group"><div class="grouphead"><span class="grouptitle">${title}</span></div>
      <div class="recent">${list.map(r => `<a class="rcard" href="#/rezept/${encodeURIComponent(r.id)}${act ? '/kochen" data-act="' + act + '" data-id="' + esc(r.id) + (r.vid ? '" data-v="' + r.vid : '') : ''}">${thumb(r, 'rphoto')}<span class="rname">${esc((r.vid ? VAR.kurz({ id: r.vid }) + ': ' : '') + r.name)}</span></a>`).join('')}</div></section>` : '';
  return `${KI.karte()}${tiles('Zum Weiterkochen', weiter, 'cookResume')}${tiles('Demnächst geplant', planned)}
    <section class="group"><div class="grouphead"><span class="grouptitle">Kategorien</span></div>
      <div class="catgrid">${view.cats.map(c => { const [bg, fg] = FARBEN[c.color] || FARBEN.grau, n = recipesIn(c.id).length;
        return `<a class="cattile" href="#/kategorie/${encodeURIComponent(c.id)}"><span class="catdot" style="background:${bg};color:${fg}">${katSvg(symName(c))}</span><span class="catname">${esc(c.name).replace(/(Camper)(küche)|(Aufbau)(kost)/gi, word => word.slice(0,6) + '\u00ad' + word.slice(6))}</span><span class="catn">${n || ''}</span></a>`; }).join('')}
      ${loose.length ? `<a class="cattile" href="#/kategorie/"><span class="catdot" style="background:#ECEBE7;color:#6B6A65">${katSvg('topf')}</span><span class="catname">Ohne Kategorie</span><span class="catn">${loose.length}</span></a>` : ''}</div>
    </section>`;
}
function vHome() {
  return `<div class="screen">
    <header class="top">${topBar('', 'app', `${refreshBtn()}<a class="iconbtn" href="#/kategorien" aria-label="Kategorien bearbeiten">${I.pen}</a><a class="iconbtn" href="#/neu" aria-label="Neues Rezept">${I.plus}</a>`)}
      <h1>Kochen &amp; Backen</h1>
      <label class="searchbox">${I.search}<input type="search" data-act="search" placeholder="Rezept oder Zutat suchen" value="${esc(search)}" autocomplete="off" enterkeyhint="search"></label>
    </header>
    <main class="content" id="homebody">${homeBody()}</main>
    ${foot()}
  </div>`;
}
function vCat(id) {
  const c = cat(id) || { name: 'Ohne Kategorie' }, list = recipesIn(id);
  return `<div class="screen">
    <header class="top">${topBar('#/', 'Rezepte', `${list.length > 1 && cat(id) ? `<a class="iconbtn" href="#/kategorie/${encodeURIComponent(id)}/bearbeiten" aria-label="Reihenfolge ändern">${I.pen}</a>` : ''}<a class="iconbtn" href="#/neu/${encodeURIComponent(id)}" aria-label="Neues Rezept">${I.plus}</a>`)}
      <h1>${esc(c.name)}</h1></header>
    <main class="content">
      ${list.length ? `<div class="card">${list.map(r => recipeRow(r, recipeSub(r))).join('')}</div>`
        : `<div class="card"><div class="empty">Noch keine Rezepte. Mit + legst du eins an.</div></div>`}
    </main>
  </div>`;
}
function vCatEdit(id) { // Reihenfolge der Rezepte einer Kategorie per Griff
  const c = cat(id), list = recipesIn(id);
  return `<div class="screen">
    <header class="top">${topBar('#/kategorie/' + encodeURIComponent(id), c.name, `<a class="textbtn strong" href="#/kategorie/${encodeURIComponent(id)}">Fertig</a>`)}
      <h1>${esc(c.name)}</h1></header>
    <main class="content">
      <p class="hint">Am Griff rechts ziehen, um die Reihenfolge zu ändern.</p>
      <div class="card" data-order="recipes">${list.map(r => `<div class="catitem" data-id="${esc(r.id)}"><div class="row rrow">${thumb(r)}<span class="listtext"><span class="listname">${esc(r.name || 'Ohne Namen')}</span><span class="liststat">${esc(recipeSub(r))}</span></span><span class="draghandle" aria-label="Verschieben">${I.grip}</span></div></div>`).join('')}</div>
      ${list.some(r => r.pos != null) ? `<button class="later" data-act="orderAbc" data-id="${esc(id)}" style="margin-top:12px">Wieder nach Namen sortieren</button>` : ''}
    </main>
  </div>`;
}
function pdfName(p) {
  const name = String(p || '').split('/').pop().replace(/\.pdf$/i,'');
  try { return decodeURIComponent(name); } catch { return name; }
}
/* PDF-Vorschau nur auf Anforderung. Pro Ansicht bleibt eine Seite im Speicher. */
let docPreview = null;
function pdfCard(r) {
  const link = photoSrc(r.pdf), open = docPreview?.id === r.id && docPreview.path === r.pdf;
  return `<div class="card pdf-original">
    <button class="row pdf-toggle" data-act="pdfToggle" aria-expanded="${open}" aria-controls="pdf-inline">
      ${I.doc}<span class="listtext"><span class="listname">PDF ${open ? 'ausblenden' : 'einblenden'}</span><span class="liststat">${esc(pdfName(r.pdf))}</span></span><span class="chev">${I.chev}</span>
    </button>
    <div id="pdf-inline" hidden></div>
    ${link ? `<a class="pdf-external" href="${esc(link)}" target="_blank" rel="noopener noreferrer">PDF separat öffnen ↗</a>` : ''}
  </div>`;
}
function closeDocPreview() {
  const v = docPreview;
  if (!v) return;
  docPreview = null;
  v.controller.abort();
  v.task?.cancel();
  v.loading?.destroy().catch(() => {});
  v.box.remove();
}
function previewMessage(v, failed = false) {
  v.box.innerHTML = failed
    ? '<div class="pdf-msg" role="alert">Das PDF konnte nicht angezeigt werden.<br><button class="textbtn" data-act="pdfRetry">Erneut versuchen</button></div>'
    : '<div class="pdf-msg" role="status">PDF wird geladen …</div>';
}
async function openDocPreview(id) {
  const path = view.recipes[id]?.pdf;
  if (!path) return;
  closeDocPreview();
  const box = document.createElement('div');
  box.id = 'pdf-inline';
  const v = docPreview = {id, path, box, page:1, zoom:100, seq:0, controller:new AbortController()};
  previewMessage(v);
  render();
  if (docPreview !== v) return;
  $('.pdf-toggle')?.scrollIntoView({block:'start'});
  try {
    const lib = await loadPdfJs();
    if (docPreview !== v) return;
    const token = await accessToken();
    if (docPreview !== v) return;
    const response = await fetch('https://content.dropboxapi.com/2/files/download', {
      method:'POST', signal:v.controller.signal,
      headers:{Authorization:'Bearer '+token,'Dropbox-API-Arg':dbxArg({path})}
    });
    if (!response.ok) throw Error('PDF-Download');
    const data = new Uint8Array(await response.arrayBuffer());
    if (docPreview !== v) return;
    v.loading = lib.getDocument({data, isEvalSupported:false});
    v.pdf = await v.loading.promise;
    if (docPreview !== v) return;
    box.innerHTML = `<div class="pdf-tools" role="group" aria-label="PDF-Ansicht">
      <button data-act="pdfPrev" aria-label="Vorherige Seite">‹</button>
      <span class="pdf-counter" aria-live="polite"></span>
      <button data-act="pdfNext" aria-label="Nächste Seite">›</button>
      <button data-act="pdfMinus" aria-label="Verkleinern">−</button>
      <button data-act="pdfFit" aria-label="Auf Seitenbreite zurücksetzen"></button>
      <button data-act="pdfPlus" aria-label="Vergrößern">+</button>
    </div><div class="pdf-sheet" tabindex="0" role="region" aria-label="PDF-Seite"></div>`;
    drawDocPage(v);
  } catch (e) { if (docPreview === v) previewMessage(v,true); }
}
async function drawDocPage(v) {
  const seq = ++v.seq, box = v.box, sheet = box.querySelector('.pdf-sheet');
  v.task?.cancel();
  const btn = name => box.querySelector('[data-act="pdf'+name+'"]');
  btn('Prev').disabled = v.page === 1;
  btn('Next').disabled = v.page === v.pdf.numPages;
  btn('Minus').disabled = v.zoom === 100;
  btn('Plus').disabled = v.zoom === 300;
  btn('Fit').textContent = v.zoom+' %';
  box.querySelector('.pdf-counter').textContent = v.page+' / '+v.pdf.numPages;
  sheet.setAttribute('aria-busy','true');
  sheet.scrollTo(0,0);
  sheet.replaceChildren();
  try {
    const page = await v.pdf.getPage(v.page);
    if (v !== docPreview || seq !== v.seq) return;
    const base = page.getViewport({scale:1});
    const width = Math.min(2800, Math.max(1300,sheet.clientWidth * devicePixelRatio * v.zoom/100));
    const scale = Math.min(width/base.width, Math.sqrt(5000000/(base.width*base.height)), 4000/base.height);
    const viewport = page.getViewport({scale});
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    canvas.style.width = v.zoom+'%';
    canvas.setAttribute('role','img');
    canvas.setAttribute('aria-label','Seite '+v.page+' von '+v.pdf.numPages);
    sheet.append(canvas);
    v.task = page.render({canvasContext:canvas.getContext('2d'),viewport});
    await v.task.promise;
    page.cleanup();
    if (v === docPreview && seq === v.seq) sheet.setAttribute('aria-busy','false');
  } catch(e) { if (docPreview === v && seq === v.seq) previewMessage(v,true); }
}

/* Foto aus der Zwischenablage (z. B. auf einer Webseite kopiert); das iPhone fragt mit „Einsetzen“ nach */
async function pastePhoto(id) {
  if (!navigator.clipboard || !navigator.clipboard.read) { toast('Einfügen geht in diesem Browser nicht – bitte „Foto hinzufügen“ nutzen'); return; }
  try {
    for (const item of await navigator.clipboard.read()) {
      const type = item.types.find(t => t.startsWith('image/'));
      if (type) { const blob = await item.getType(type); await setPhoto(id, new File([blob], 'foto.' + (type.split('/')[1] || 'png').replace('jpeg', 'jpg'), { type })); return; }
    }
    toast('In der Zwischenablage ist kein Bild – erst ein Bild kopieren');
  } catch (e) { toast('Kein Bild eingefügt'); }
}
/* Rezept duplizieren; Foto und PDF werden in der Dropbox mitkopiert, damit beide Rezepte unabhängig bleiben */
/* ISO-Zeit → JJJJ-MM-TT in Ortszeit (für das Datumsfeld) */
function isoDay(iso) { const d = new Date(iso); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
async function copyRecipe(id) {
  const r = view.recipes[id]; if (!r) return;
  const nid = uid(), { cooked, created, updated, pos, photo, pdf, originals, ...rest } = clone(r);
  commit({ t: 'setRecipe', id: nid, patch: { ...rest, id: nid, name: (r.name || 'Rezept') + ' (Kopie)' } }, true);
  lastEdit = nid; location.hash = '#/rezept/' + encodeURIComponent(nid) + '/bearbeiten';
  toast('Kopie angelegt');
  for (const [f, path] of [['photo', photo], ['pdf', pdf]]) {
    if (!path) continue;
    try { const res = await dbxApi('files/copy_v2', { from_path: path, to_path: `${PHOTO_DIR}/${nid}/${path.split('/').pop()}`, autorename: true });
      const m = res.metadata || res, np = m.path_display || m.path_lower; if (np) { commit({ t: 'setRecipe', id: nid, patch: { [f]: np } }, true); render(); }
    } catch (e) { toast((f === 'photo' ? 'Foto' : 'PDF') + ' konnte nicht mitkopiert werden'); }
  }
  const neu = [];
  for (const path of originals || []) {
    try { const res = await dbxApi('files/copy_v2', { from_path: path, to_path: `${PHOTO_DIR}/${nid}/${path.split('/').pop()}`, autorename: true }), m = res.metadata || res; neu.push(m.path_display || m.path_lower); }
    catch (e) { toast('Ein Originalfoto konnte nicht mitkopiert werden'); }
  }
  if (neu.length) { commit({ t: 'setRecipe', id: nid, patch: { originals: neu } }, true); if (!typing()) render(); }
}
async function attachPdf(id, file) { // PDF unverändert ablegen, nichts auslesen
  const old = (view.recipes[id] || {}).pdf;
  toast('PDF wird gespeichert …');
  try {
    const meta = await dbxPutFile(`${PHOTO_DIR}/${id}/${safeName(clean1(file.name.replace(/\.pdf$/i, '')) || 'Dokument')}.pdf`, new Blob([await file.arrayBuffer()], { type: 'application/pdf' }));
    const path = meta.path_display || meta.path_lower;
    commit({ t: 'setRecipe', id, patch: { pdf: path } }, true);
    if (old && old.toLowerCase() !== path.toLowerCase()) dbxApi('files/delete_v2', { path: old }).catch(() => {});
    toast('PDF gespeichert'); render();
  } catch (e) { toast('PDF konnte nicht gespeichert werden: ' + (e.message || '')); }
}
function noteHtml(text) { // Notiz: Zeilen „Name: Wert“ (ab 3 hintereinander) als Tabelle, Rest als Text
  const KV = /^(.{2,90}?):\s+(\S.{0,24})$/, lines = String(text).split('\n'), out = [];
  let buf = [], tab = [];
  const flushText = () => { if (buf.length) { const t = buf.join('\n').replace(/^\n+|\n+$/g, ''); if (t) out.push(`<div class="para notes notetext">${linkify(t)}</div>`); buf = []; } };
  const flushTab = () => { if (tab.length >= 3) { flushText(); out.push(`<div class="ntable">${tab.map(([k, v]) => `<div class="nrow"><span class="nk">${esc(k)}</span><span class="nv">${esc(v)}</span></div>`).join('')}</div>`); } else buf.push(...tab.map(x => x[2])); tab = []; };
  for (const l of lines) { const m = l.trim().match(KV); if (m && !/^(https?|www)/i.test(m[2])) tab.push([m[1], m[2], l]); else { flushTab(); buf.push(l); } }
  flushTab(); flushText();
  return out.join('');
}
/* Nährwerte: r.nutrition = { g100: {kcal,e,f,kh,z,b,s,w}, port: {…}, gPort, src: { g100: {kcal:'o'|'b'|'s'|'h'}, port }, sg }
   sg = Salz ist nur geschätzt, weil keine Menge dasteht: Anzeige „~ 1,5 g“, gespeichert bleibt die reine Zahl (GutEssen liest mit)
   src = Herkunft (Original, berechnet, geschätzt, von Hand); fehlt bei älteren Rezepten */
const nutZahl = (o, k) => !o ? '' : o[k] == null ? (k === 's' ? 'unbekannt' : '') : k === 'kcal' ? Math.round(o[k]).toLocaleString('de-DE') + ' kcal' : String(k === 's' ? Math.round(o[k] * 100) / 100 : Math.round(o[k] * 10) / 10).replace('.', ',') + ' g';
const nutCa = (n, g, k) => k === 's' && !!n.sg && n.src?.[g]?.s === 's' && n[g]?.s != null, nutText = (n, g, k) => (nutCa(n, g, k) ? '~ ' : '') + nutZahl(n[g], k);
const nutZeilen = n => KI.WERTE.filter(([k]) => ['kcal', 'e', 'f', 'kh'].includes(k) || n.g100?.[k] != null || n.port?.[k] != null || (k === 's' && n.src && (n.g100?.w != null || n.port?.w != null))); // Salz ohne genaue Menge: „unbekannt“ statt stillschweigend weg
function nutHerkunft(n, g) { // häufigste Herkunft steht im Kopf, Abweichungen an der Zahl
  const l = Object.values(n.src?.[g] || {}), haupt = l.sort((a, b) => l.filter(x => x === b).length - l.filter(x => x === a).length)[0] || '';
  return { haupt: KI.HERKUNFT[haupt] || '', bei: k => { const h = n.src?.[g]?.[k]; return h && h !== haupt && !nutCa(n, g, k) ? KI.HERKUNFT[h] || '' : ''; } };
}
/* n.ohne = Zutaten, die nur in der Zubereitung stehen und deshalb nicht mitgerechnet sind. Gilt nur, solange noch gerechnete Werte da sind */
const zuWenigText = l => `Die Werte sind möglicherweise zu niedrig. Nicht mitgerechnet: ${l.join(', ')}.`;
const ohneWerte = n => n?.ohne?.length && ['g100', 'port'].some(g => Object.entries(n.src?.[g] || {}).some(([k, h]) => (h === 'b' || h === 's') && n[g]?.[k] != null)) ? zuWenigText(n.ohne) : '';
const zuWenig = n => { const t = ohneWerte(n); return t ? `<span class="zuwenig">${esc(t)}</span>` : ''; };
function naehrHtml(r) {
  const n = r.nutrition; if (!n || !(n.g100 || n.port)) return '';
  const pw = n.port ? ('je ' + (MENGE1[r.yieldUnit || 'Personen'] || r.yieldUnit || 'Portion').replace(/^Person$/, 'Portion') + (n.gPort ? ` (${n.gPort.toLocaleString('de-DE')} g)` : '')) : '';
  const sp = [['g100', 'je 100 g'], ['port', pw]].filter(([g]) => n[g]).map(([g, t]) => [g, t, nutHerkunft(n, g)]);
  return `<section class="group"><div class="grouphead"><span class="grouptitle">Nährwerte${r.vid ? ' ' + VAR.kurz({ id: r.vid }) : ''}</span></div><div class="card naehr"><table><thead><tr><th></th>${sp.map(([, t, h]) => `<th>${esc(t)}${h.haupt ? `<small>${h.haupt}</small>` : ''}</th>`).join('')}</tr></thead><tbody>${nutZeilen(n).map(([k, lab]) => `<tr><th>${lab}</th>${sp.map(([g, , h]) => `<td>${nutText(n, g, k)}${h.bei(k) && n[g][k] != null ? `<small>${h.bei(k)}</small>` : ''}</td>`).join('')}</tr>`).join('')}</tbody></table><div class="hint">${n.src ? '' : 'Ungefähre Werte. '}${zuWenig(n)}Ändern oder löschen im Bearbeiten (Stift).</div></div></section>`;
}
/* Nährwerte im Bearbeiten: selbst eintragen/ändern (z. B. aus FDDB) oder löschen */
function naehrEdit(r, vid = '') {
  const n = r.nutrition || {}, pw = MENGE1[r.yieldUnit || 'Personen'] || r.yieldUnit || 'Portion';
  const v = (o, k) => o && o[k] != null ? String(o[k]).replace('.', ',') : '';
  const row = (lab, k, unit) => `<tr><th>${lab} <span class="hint">${unit}</span></th>${['g100', 'port'].map(g => `<td><input data-nut="${g}.${k}" inputmode="decimal" value="${esc(v(n[g], k))}" aria-label="${lab} ${g === 'g100' ? 'je 100 g' : 'je ' + pw}"></td>`).join('')}</tr>`;
  return `<section class="group"><div class="grouphead"><span class="grouptitle">Nährwerte${vid ? ' ' + VAR.kurz({ id: vid }) : ''}</span></div>
    <div class="card naehr naehredit"><table><thead><tr><th></th><th>je 100 g</th><th>je ${esc(pw.replace(/^Person$/, 'Portion'))}</th></tr></thead><tbody>${KI.WERTE.map(([k, lab, u]) => row(lab, k, u)).join('')}</tbody></table>
    ${r.nutrition ? '<button class="textbtn danger" data-act="nutDel">Nährwerte löschen</button>' : '<div class="hint">Leer lassen, wenn du keine Werte willst.</div>'}</div></section>`;
}
/* Neu gerechnete Werte gleich in den offenen Feldern zeigen, sonst gälten die alten dort als von Hand eingetragen */
function nutFelder(id) { if (route().v === 'edit' && route().id === id) for (const inp of document.querySelectorAll('[data-nut]')) { const [g, k] = inp.dataset.nut.split('.'), x = VAR.zeig(view.recipes[id]).nutrition?.[g]?.[k]; inp.value = x == null ? '' : String(x).replace('.', ','); } }
/* Rezept als PDF: mit jsPDF (lib/) im Browser erzeugen und über das Teilen-Menü weitergeben
   (window.print() tut in der Home-Bildschirm-App auf dem iPhone nichts) */
let jspdfLoad = null, pdfReady = null, pdfJsStarted = false;
function loadJsPdf() {
  if (!jspdfLoad) jspdfLoad = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'lib/jspdf.umd.min.js'; s.onload = () => ok(window.jspdf.jsPDF); s.onerror = no; document.head.appendChild(s); });
  return jspdfLoad;
}
const pdfTxt = t => String(t || '').replace(/⅓/g, '1/3').replace(/⅔/g, '2/3').replace(/[‐‑]/g, '-').replace(/[   ]/g, ' ').replace(/[^\x20-\x7e\xa0-\xff€–—„“”‚‘’…•\n]/g, '');
async function pdfFoto(r) {
  const src = r.photo && photoSrc(r.photo); if (!src) return null;
  try {
    const bmp = await createImageBitmap(await (await fetch(src)).blob());
    const w = Math.min(1200, bmp.width), h = Math.round(bmp.height * w / bmp.width);
    const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(bmp, 0, 0, w, h);
    return { url: c.toDataURL('image/jpeg', .82), w, h };
  } catch (e) { return null; }
}
async function recipePdf(id) {
  const r = isNote(view.recipes[id]) ? view.recipes[id] : VAR.zeig(view.recipes[id]), k = factor(r), n = servings[id] || r.serves, note = isNote(r);
  const [JsPDF, foto] = await Promise.all([loadJsPdf(), pdfFoto(r)]);
  const doc = new JsPDF({ unit: 'mm', format: 'a4' }), L = 18, W = 174, B = 280;
  let y = 18;
  const platz = h => { if (y + h > B) { doc.addPage(); y = 18; } };
  const text = (t, x, w, size, style = 'normal', color = [28, 36, 33], lh = .45) => {
    doc.setFont('helvetica', style); doc.setFontSize(size); doc.setTextColor(...color);
    const lines = doc.splitTextToSize(pdfTxt(t), w); const h = size * lh;
    lines.forEach(l => { platz(h); doc.text(l, x, y + h * .8); y += h; }); return lines.length;
  };
  const kopf = t => { y += 4; platz(14); text(t.toUpperCase(), L, W, 9, 'bold', [110, 110, 100]); y += 1.5; doc.setDrawColor(220, 216, 205); doc.line(L, y, L + W, y); y += 2.5; };
  if (foto) { let h = W * foto.h / foto.w, w = W; if (h > 80) { h = 80; w = h * foto.w / foto.h; } doc.addImage(foto.url, 'JPEG', L, y, w, h); y += h + 6; }
  text(r.name || 'Rezept', L, W, 20, 'bold', [28, 36, 33], .5); y += 1;
  if (r.vid) { text(r.vlabel, L, W, 13, 'bold', [37, 90, 125]); y += 1; }
  if (!note && zeitenListe(r).length) text(zeitenListe(r).map(([a, b, t]) => a + ': ' + (t || fmtDauer(b))).join('   ·   '), L, W, 10, 'normal', [90, 90, 85]);
  if (!note && r.serves) text(`Für ${n} ${mengeWort(r, n)}`, L, W, 11, 'normal', [90, 90, 85]);
  if (!note && r.ingredients.length) {
    kopf('Zutaten');
    r.ingredients.forEach(t => {
      const p = ingParts(t, k);
      if (p.head) { y += 1.5; text(p.head, L, W, 10, 'bold', [90, 90, 85]); return; }
      const y0 = y; if (p.qty) text(p.qty, L, 30, 11, 'bold', [37, 90, 125]); const y1 = y; y = y0;
      text(p.rest, L + 32, W - 32, 11); y = Math.max(y, y1) + 1;
    });
  }
  const steps = r.steps.filter(s => s.trim());
  if (!note && steps.length) {
    kopf('Zubereitung');
    steps.forEach((s, i) => { platz(10); const y0 = y; text(String(i + 1) + '.', L, 8, 11, 'bold', [37, 90, 125]); y = y0; text(inLiter(s), L + 8, W - 8, 11); y += 2; });
  }
  const nw = r.nutrition;
  if (!note && nw && (nw.g100 || nw.port)) {
    kopf('Nährwerte (ca.)');
    const sp = [L + 60, L + 110];
    const pw = 'je ' + (MENGE1[r.yieldUnit || 'Personen'] || r.yieldUnit || 'Portion').replace(/^Person$/, 'Portion');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(110, 110, 100); platz(6);
    if (nw.g100) doc.text('je 100 g', sp[0], y + 4, { align: 'right' }); if (nw.port) doc.text(pdfTxt(pw), sp[1], y + 4, { align: 'right' }); y += 6;
    const hk = { g100: nutHerkunft(nw, 'g100'), port: nutHerkunft(nw, 'port') }, z = (g, key) => nutText(nw, g, key) + (hk[g].bei(key) && nw[g]?.[key] != null ? ' *' : '');
    nutZeilen(nw).forEach(([key, lab]) => {
      platz(6); doc.setFont('helvetica', 'normal'); doc.setFontSize(11); doc.setTextColor(28, 36, 33); doc.text(pdfTxt(lab), L, y + 4);
      doc.setFont('helvetica', 'bold'); if (nw.g100) doc.text(z('g100', key), sp[0], y + 4, { align: 'right' }); if (nw.port) doc.text(z('port', key), sp[1], y + 4, { align: 'right' }); y += 6;
    });
    const quellen = [['je 100 g', 'g100'], [pw, 'port']].filter(([, g]) => nw[g] && hk[g].haupt).map(([t, g]) => { const ab = nutZeilen(nw).filter(([k]) => hk[g].bei(k) && nw[g][k] != null).map(([k, lab]) => lab + ' ' + hk[g].bei(k)); return `${t}: ${hk[g].haupt}${ab.length ? ' (* ' + ab.join(', ') + ')' : ''}`; });
    if (quellen.length) text(quellen.join('. ') + '.', L, W, 8.5, 'normal', [110, 110, 100]);
    if (ohneWerte(nw)) text(ohneWerte(nw), L, W, 8.5, 'normal', [110, 110, 100]);
  }
  if (r.notes) { kopf(note ? 'Notiz' : 'Notizen'); text(inLiter(r.notes), L, W, 10.5); }
  const name = ((r.name || 'Rezept') + (r.vid ? ' – ' + r.vlabel : '')).replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.pdf';
  return new File([doc.output('blob')], name, { type: 'application/pdf' });
}
async function sharePdf(file) {
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: file.name.replace(/\.pdf$/, '') }); return true; }
    catch (e) { if (e && e.name === 'AbortError') return true; return false; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; document.body.appendChild(a); a.click(); a.remove(); return true;
}
async function pdfStart(id) {
  toast('PDF wird erstellt …');
  let file; try { file = await recipePdf(id); } catch (e) { toast('PDF konnte nicht erstellt werden'); return; }
  if (await sharePdf(file)) return;
  pdfReady = file; render(); // iPhone braucht für „Teilen“ einen neuen Tipp
}
/* Zeiten: r.times = { arbeit, garen, ruhe, gesamt } in Minuten; ohne gesamt zählt die App zusammen.
   Aus dem KI-Import dazu: ohneSumme (nichts zusammenzählen, Zeiten können gleichzeitig laufen) und orig (Wortlaut der Vorlage) */
const fmtDauer = m => { m = Math.round(m); if (m >= 1440) { const d = Math.round(m / 720) / 2; return String(d).replace('.', ',') + (d === 1 ? ' Tag' : ' Tage'); } const h = Math.floor(m / 60), mi = m % 60; return h ? h + ' Std.' + (mi ? ' ' + mi + ' Min.' : '') : mi + ' Min.'; };
function zeitenListe(r) {
  const z = r.times; if (!z) return [];
  const l = [];
  const o = z.orig || {}, wort = k => String(o[k] || '').replace(/^[a-zäöüß]*zeit\s*:?\s*/i, '').slice(0, 40);
  if (z.arbeit || o.arbeit) l.push(['Arbeitszeit', z.arbeit, wort('arbeit')]);
  if (z.garen || o.garen) l.push([istBacken(r) ? 'Backzeit' : 'Kochzeit', z.garen, wort('garen')]);
  if (z.ruhe || o.ruhe) l.push(['Ruhezeit', z.ruhe, wort('ruhe')]);
  if (z.ohneSumme) { if (z.gesamt || o.gesamt) l.push(['Gesamt', z.gesamt, wort('gesamt')]); return l; }
  const g = (z.arbeit || 0) + (z.garen || 0) + (z.ruhe || 0);
  if (z.gesamt || l.length > 1) l.push(['Gesamt', z.gesamt || g]);
  return l;
}
function zeitenHtml(r) {
  const l = zeitenListe(r); if (!l.length) return '';
  return `<div class="zeiten">${l.map(([k, v, t]) => `<span class="zeit${k === 'Gesamt' ? ' ges' : ''}"><small>${k}</small><b>${t ? esc(t) : fmtDauer(v)}</b></span>`).join('')}</div>`;
}
function zeitenEdit(r, vid = '') {
  const z = r.times || {}, f = (k, lab) => `<div class="field"><label>${lab} (Minuten)</label><input data-zeit="${k}" data-v="${vid}" inputmode="numeric" value="${z[k] || ''}" placeholder="${esc(z.orig?.[k] || '–')}"></div>`;
  return `<section class="group"><div class="grouphead"><span class="grouptitle">${vid ? 'Zeiten ' + VAR.kurz({ id: vid }) : VAR.hat(r) ? 'Gemeinsame Zeiten' : 'Zeiten'}</span></div><div class="card zeitedit">${f('arbeit', 'Arbeitszeit')}${f('garen', istBacken(r) ? 'Backzeit' : 'Kochzeit')}${f('ruhe', 'Ruhezeit')}${f('gesamt', 'Gesamt')}<div class="hint" style="padding:0 16px 12px">${z.ohneSumme ? 'Hier zählt die App nichts zusammen, weil Zeiten gleichzeitig laufen können.' : 'Ohne Gesamtangabe summiert die App mehrere Teilzeiten.'} Leer lassen, wenn es nicht passt.</div></div></section>`;
}
function vRecipe(id) {
  const roh = view.recipes[id], r = isNote(roh) ? roh : VAR.zeig(roh), c = cat(r.cat), k = factor(r), n = servings[id] || r.serves;
  const src = photoSrc(r.photo), [bg, fg] = catColor(r.cat);
  const steps = r.steps.filter(s => s.trim()), note = isNote(r);
  if (!pdfJsStarted) { pdfJsStarted = true; setTimeout(() => loadJsPdf().catch(() => { jspdfLoad = null; }), 1500); }
  return `<div class="screen">
    ${pdfReady ? `<div class="notesheet" data-act="pdfClose"><div class="card pdfsheet"><b>PDF ist fertig</b><button class="primary" data-act="pdfShare">${I.share} Teilen / Sichern</button></div></div>` : ''}
    ${src && bigPhoto === id ? `<div class="bigphoto" data-act="photoClose"><img src="${esc(src)}" alt=""><span class="bigclose">Schließen</span></div>` : ''}
    <div class="rhero ${src ? 'zoomable' : 'nophoto'}" ${src ? 'data-act="photoBig"' : ''} style="${src ? `background-image:url('${esc(src)}')` : `background:${bg};color:${fg}`}">
      ${src ? '' : `<span class="rheroicon">${katSvg(symName(cat(r.cat)), 44)}</span>`}
      <div class="rherobar"><a class="pill round back1" href="#/kategorie/${encodeURIComponent(c ? c.id : '')}" aria-label="Zurück zu ${esc(c ? c.name : 'Rezepte')}">${I.back}</a>
        <span class="herori"><button class="pill round" data-act="print" aria-label="Als PDF teilen">${I.share}</button>${!note ? `<button class="pill round heart${r.planned ? ' on' : ''}" data-act="plan" aria-pressed="${r.planned ? 'true' : 'false'}" aria-label="${r.planned ? 'Nicht mehr für demnächst planen' : 'Für demnächst planen'}">${r.planned ? I.heartOn : I.heart}</button>` : ''}<a class="pill round" href="#/rezept/${encodeURIComponent(id)}/bearbeiten" aria-label="${note ? 'Notiz' : 'Rezept'} bearbeiten">${I.pen}</a></span></div>
    </div>
    <main class="content">
      <h1 class="rtitle">${esc(r.name || 'Ohne Namen')}</h1>
      ${!note ? VAR.wahlHtml(roh) : ''}${!isNote(r) ? zeitenHtml(r) : ''}${linkKnopf(r) ? linkKarte(r) : ''}
      ${note && r.pdf ? pdfCard(r) : ''}
      ${note ? `${r.notes ? `<div class="card">${noteHtml(inLiter(r.notes))}</div>` : r.pdf ? '' : `<div class="card"><div class="empty">Diese Notiz ist noch leer. Über den Stift oben schreibst du den Text.</div></div>`}` : ''}
      ${!note && r.serves ? `<div class="stepper"><span>${(r.yieldUnit || 'Personen')}</span><div class="stepbtns">
        <button data-act="serves" data-d="-1" aria-label="Weniger" ${n <= 1 ? 'disabled' : ''}>−</button><b>${n}</b><button data-act="serves" data-d="1" aria-label="Mehr">+</button></div></div>
        ${k !== 1 ? `<div class="hint" style="margin-top:-8px">Mengen für ${n} statt ${r.serves} ${mengeWort(r, r.serves)} umgerechnet · <button class="textbtn small" data-act="servesReset">zurück auf ${r.serves}</button></div>` : ''}` : ''}
      ${!note && (r.ingredients.length || steps.length) ? ((lf, w) => lf
        ? `<a class="primary" href="#/rezept/${encodeURIComponent(id)}/kochen" data-act="cookResume">${I.pot} ${w.weiter}${lf.n ? ` · ab Schritt ${lf.n}` : ''}</a><div class="runlinks"><button class="later" data-act="cookRestart">Neu beginnen</button></div>`
        : `<a class="primary" href="#/rezept/${encodeURIComponent(id)}/kochen" data-act="cookStart">${I.pot} ${w.jetzt}</a>`)(laufend(r), wortKochen(r)) : ''}
      ${r.ingredients.length ? `<section class="group"><div class="grouphead"><span class="grouptitle">Zutaten</span></div>
        <ul class="card inglist">${r.vid ? VAR.listenHtml(roh, k) : r.ingredients.map(t => ingHtml(t, k)).join('')}</ul></section>` : ''}${r.vid ? VAR.einkaufKnopf(roh) + VAR.einkaufHtml(roh) : ''}
      ${!note ? shopHtml(r) : ''}
      ${steps.length ? `<section class="group"><div class="grouphead"><span class="grouptitle">Zubereitung</span></div>
        ${preheatHtml(steps, phWhen(preheat(steps)))}<ol class="card steplist">${((gl, si) => steps.map((s, i) => { const g = gl[i]; return `<li class="${g ? 'garstep' : ''}"><span class="stepn">${i + 1}</span><span class="stepbody">${stepMarks(g, s)}${stepIngHtml(si[i], k)}<span class="steptext">${linkify(inLiter(s))}</span></span></li>`; }).join(''))(garList(steps), stepIngs(r))}</ol></section>` : ''}
      ${!note ? naehrHtml(r) + (r.vid ? VAR.nwStand(roh) : '') + KI.amRezept(r) : ''}
      ${!note && r.notes ? `<section class="group"><div class="grouphead"><span class="grouptitle">Notizen</span></div><div class="card"><div class="para notes">${linkify(inLiter(r.notes))}</div></div></section>` : ''}
      ${KI.originale(r)}
      ${r.pdf && !note ? `<section class="group"><div class="grouphead"><span class="grouptitle">Original</span></div>${pdfCard(r)}</section>` : ''}
      ${r.source && !linkKnopf(r) ? `<section class="group"><div class="grouphead"><span class="grouptitle">Quelle</span></div><div class="card"><a class="row" href="${esc(linkHref(r.source))}" target="_blank" rel="noopener">${I.link}<span class="label">${esc(/^(https?:|www\.)/i.test(r.source) ? linkShort(r.source) : r.source)}</span><span class="chev">${I.chev}</span></a></div></section>` : ''}
      ${!note && !r.ingredients.length && !steps.length && !linkKnopf(r) ? `<div class="card"><div class="empty">Dieses Rezept ist noch leer. Über den Stift oben trägst du Zutaten und Zubereitung ein.</div></div>` : ''}
      ${r.cooked ? `<p class="hint">${wortKochen(r).zuletzt} am ${fmtDate(r.cooked)}</p>` : ''}
    </main>
  </div>`;
}
let delAsk = null, bigPhoto = null;
function vEdit(id) {
  const r = view.recipes[id];
  const opts = view.cats.map(c => `<option value="${esc(c.id)}" ${c.id === r.cat ? 'selected' : ''}>${esc(c.name)}</option>`).join('') + (cat(r.cat) ? '' : '<option value="" selected>Ohne Kategorie</option>');
  const src = photoSrc(r.photo);
  return `<div class="screen">
    <header class="top">${topBar('', '', `<a class="textbtn strong" href="#/rezept/${encodeURIComponent(id)}">Fertig</a>`)}<h1>${isNote(r) ? 'Notiz' : 'Rezept'} bearbeiten</h1></header>
    <main class="content">
      ${importHint === id ? `<div class="card importhint"><div class="para">Bitte kurz prüfen: Stehen Zutaten und Schritte an der richtigen Stelle? Du kannst hier alles ändern. Mit „Fertig“ ist das Rezept gespeichert.</div></div>` : ''}
      <div class="card">
        <div class="field"><label for="f-name">Name</label><input id="f-name" data-f="name" value="${esc(r.name)}" placeholder="z. B. Ofenfrikadellen"></div>
        <div class="field"><label for="f-cat">Kategorie</label><select id="f-cat" data-f="cat">${opts}</select></div>
        ${isNote(r) ? '' : `<div class="field"><label for="f-serves">Menge (für wie viele?)</label><div class="mengerow"><input id="f-serves" data-f="serves" type="number" inputmode="numeric" min="1" max="99" value="${esc(r.serves || '')}" placeholder="leer lassen, wenn es nicht passt"><select data-f="yieldUnit" aria-label="Einheit der Menge">${MENGE.map(u => `<option${(r.yieldUnit || 'Personen') === u ? ' selected' : ''}>${u}</option>`).join('')}</select></div></div>`}
        <div class="field"><label>Foto</label>
          <div class="photorow">${src ? `<span class="thumb big" style="background-image:url('${esc(src)}')"></span>` : ''}
          <label class="secondary filebtn">${I.camera} ${r.photo ? 'Foto ändern' : 'Foto hinzufügen'}<input type="file" accept="image/*" data-act="photo" hidden></label>
          <button class="secondary" data-act="photoPaste">Kopiertes Bild einfügen</button>
          ${r.photo ? `<button class="textbtn small" data-act="photoDel" style="color:var(--danger)">Entfernen</button>` : ''}</div></div>
        <div class="field"><label>Dokument (PDF, beliebig viele Seiten)</label>
          ${r.pdf ? `<span class="hint" style="padding:0 0 6px">${I.doc} ${esc(pdfName(r.pdf))}</span>` : ''}
          <div class="photorow"><label class="secondary filebtn">${I.doc} ${r.pdf ? 'PDF ersetzen' : 'PDF anhängen'}<input type="file" accept="application/pdf,.pdf" data-act="pdfAttach" hidden></label>
          ${r.pdf ? `<button class="textbtn small" data-act="pdfDel" style="color:var(--danger)">Entfernen</button>` : ''}</div>
          <span class="hint" style="padding:0">Das PDF wird nur abgelegt, nichts wird daraus übernommen.</span></div>
      </div>
      ${isNote(r) ? `<section class="group"><div class="grouphead"><span class="grouptitle">Text</span></div>
        <div class="card"><div class="field"><textarea data-f="notes" rows="14" placeholder="Text, Liste oder Tabelle – jede Zeile bleibt, wie du sie schreibst">${esc(r.notes || '')}</textarea></div>
        <div class="field"><label for="f-source">Quelle (Link oder Buch)</label><input id="f-source" data-f="source" value="${esc(r.source || '')}" placeholder="https://…" autocapitalize="off"></div></div></section>
      <button class="secondary" data-act="toggleKind">In ein Rezept umwandeln</button>
      <section class="group"><div class="grouphead"><span class="grouptitle">Aus PDF oder Text ergänzen</span></div>
        <div class="card">
          ${r.pdf ? `<div class="field"><button class="secondary" data-act="fillPdf">${I.doc} Aus dem angehängten PDF auslesen</button></div>` : ''}
          <div class="field"><label class="secondary filebtn">${I.doc} Aus einer PDF-Datei auslesen<input type="file" accept="application/pdf,.pdf" data-act="fillFile" hidden></label></div>
          <div class="field"><textarea id="fill-text" rows="4" placeholder="Rezepttext von einer Webseite kopieren und hier einfügen"></textarea>
          <button class="secondary" data-act="fillText" style="margin-top:6px">Aus dem Text übernehmen</button></div>
          ${String(fillAsk || '').startsWith(id) ? `<div class="field"><span class="hint" style="padding:0;color:var(--danger)">Die vorhandenen Zutaten und Schritte werden dabei ersetzt. Zum Bestätigen noch einmal tippen.</span></div>` : `<span class="hint">${(r.ingredients.length || r.steps.length) ? 'Ersetzt die vorhandenen Zutaten und Schritte. Name, Foto und Notizen bleiben.' : 'Name, Foto und Notizen bleiben erhalten.'} Webseiten selbst kann die App nicht abrufen, deshalb den Text kopieren.</span>`}
        </div></section>
` : `
      <section class="group"><div class="grouphead"><span class="grouptitle">Aus PDF oder Text ergänzen</span></div>
        <div class="card">
          ${r.pdf ? `<div class="field"><button class="secondary" data-act="fillPdf">${I.doc} Aus dem angehängten PDF auslesen</button></div>` : ''}
          <div class="field"><label class="secondary filebtn">${I.doc} Aus einer PDF-Datei auslesen<input type="file" accept="application/pdf,.pdf" data-act="fillFile" hidden></label></div>
          <div class="field"><textarea id="fill-text" rows="4" placeholder="Rezepttext von einer Webseite kopieren und hier einfügen"></textarea>
          <button class="secondary" data-act="fillText" style="margin-top:6px">Aus dem Text übernehmen</button></div>
          ${String(fillAsk || '').startsWith(id) ? `<div class="field"><span class="hint" style="padding:0;color:var(--danger)">Die vorhandenen Zutaten und Schritte werden dabei ersetzt. Zum Bestätigen noch einmal tippen.</span></div>` : `<span class="hint">${(r.ingredients.length || r.steps.length) ? 'Ersetzt die vorhandenen Zutaten und Schritte. Name, Foto und Notizen bleiben.' : 'Name, Foto und Notizen bleiben erhalten.'} Webseiten selbst kann die App nicht abrufen, deshalb den Text kopieren.</span>`}
        </div></section>
      <section class="group"><div class="grouphead"><span class="grouptitle">${VAR.hat(r) ? 'Gemeinsame Zutaten' : 'Zutaten'}</span></div>
        <div class="modeswitch"><button class="${ingMode === 'liste' ? 'on' : ''}" data-act="ingMode" data-m="liste">Liste</button><button class="${ingMode === 'text' ? 'on' : ''}" data-act="ingMode" data-m="text">Text</button></div>
        ${ingMode === 'liste' ? `<div class="card ingcard">${ingEditor(r)}</div><p class="hint">„(siehe Rezept)“ hinter einer Zutat verlinkt auf das Rezept mit diesem Namen (z. B. „Hefeteig (siehe Rezept)“).</p>` : `<div class="card"><div class="field"><textarea data-f="ingredients" rows="8" placeholder="Eine Zutat pro Zeile, z. B.&#10;300 g gehacktes Rindfleisch&#10;1 weiße Zwiebel">${esc(r.ingredients.join('\n'))}</textarea>
        <span class="hint" style="padding:0">Eine Zutat pro Zeile, Menge vorne. Eine Zeile mit Doppelpunkt am Ende wird Zwischenüberschrift (z. B. „Für die Soße:“). „(siehe Rezept)“ hinter einer Zutat verlinkt auf das Rezept mit diesem Namen (z. B. „Hefeteig (siehe Rezept)“).</span></div></div>`}</section>
      <section class="group"><div class="grouphead"><span class="grouptitle">${VAR.hat(r) ? 'Gemeinsame Zubereitung' : 'Zubereitung'}</span></div>
        <div class="card"><div class="field"><textarea data-f="steps" rows="10" placeholder="Schritte durch eine Leerzeile trennen">${esc(r.steps.join('\n\n'))}</textarea>
        <span class="hint" style="padding:0">Zwischen zwei Schritten eine Leerzeile lassen. Die Nummern macht die App. Die App hebt Backofeneinstellungen, Zeiten und Thermomix-Angaben hervor.</span></div></div></section>
      ${VAR.editHtml(r)}
      <section class="group"><div class="grouphead"><span class="grouptitle">Notizen und Quelle</span></div>
        <div class="card"><div class="field"><label for="f-notes">Notizen</label><textarea id="f-notes" data-f="notes" rows="3" placeholder="Tipps, Varianten, was beim letzten Mal anders war">${esc(r.notes || '')}</textarea></div>
        <div class="field"><label for="f-source">Quelle (Link oder Buch)</label><input id="f-source" data-f="source" value="${esc(r.source || '')}" placeholder="https://… oder „Kochbuch S. 42“" autocapitalize="off"></div></div></section>
      ${!isNote(r) ? shopEdit(r) : ''}
      ${zeitenEdit(r)}
      ${VAR.hat(r) ? '' : naehrEdit(r)}
      <section class="group"><div class="grouphead"><span class="grouptitle">${wortKochen(r).zuletzt}</span></div>
        <div class="card"><div class="field"><label for="f-cooked">Datum</label><input id="f-cooked" type="date" data-act="cookedDate" value="${r.cooked ? isoDay(r.cooked) : ''}"></div>
        ${r.cooked ? `<button class="secondary" data-act="cookedDel" style="margin:0 14px 14px;width:calc(100% - 28px)">Datum löschen</button>` : ''}</div></section>
      <button class="secondary" data-act="toggleKind">In eine Notiz umwandeln (ohne Zutaten und Schritte)</button>`}
      <button class="secondary" data-act="copyRecipe">${I.plus} Kopie anlegen</button>
      <button class="secondary danger" data-act="delRecipe">${delAsk === id ? 'Wirklich löschen? Noch einmal tippen' : (isNote(r) ? 'Notiz löschen' : 'Rezept löschen')}</button>
    </main>
  </div>`;
}
let catDel = null, catPick = null, symbolGroup = null;
function catPicker(c) {
  const [bg, fg] = FARBEN[c.color] || FARBEN.grau, akt = symName(c);
  const group = symbolGroup ?? Math.max(0, SYMBOL_GRUPPEN.findIndex(([, names]) => names.includes(akt)));
  return `<div class="catpicker">
    <div class="pickhead"><strong>Symbole</strong><button class="textbtn" data-act="catPick" data-c="${esc(c.id)}">Schließen</button></div>
    <div class="pickgroups" role="group" aria-label="Symbolgruppen">${SYMBOL_GRUPPEN.map(([label],i) =>
      `<button data-act="catGroup" data-i="${i}" aria-pressed="${group === i}">${label}</button>`).join('')}</div>
    <div class="pickgrid" role="group" aria-label="${SYMBOL_GRUPPEN[group][0]}">${SYMBOL_GRUPPEN[group][1].map(n =>
      `<button class="pickicon ${n === akt ? 'on' : ''}" data-act="catIcon" data-c="${esc(c.id)}" data-i="${n}" aria-pressed="${n === akt}" style="${n === akt ? `background:${bg};color:${fg}` : ''}" aria-label="${esc(KAT_SYMBOLE[n][0])}">${katSvg(n,25)}</button>`).join('')}</div>
    <div class="pickcaption">Ausgewählt · <strong>${esc(KAT_SYMBOLE[akt][0])}</strong></div>
    <div class="pickcolors" role="group" aria-label="Farbe">${FARB_NAMEN.map(f => `<button class="swatch ${f === c.color ? 'on' : ''}" data-act="catColorSet" data-c="${esc(c.id)}" data-f="${f}" style="background:${FARBEN[f][0]};border-color:${FARBEN[f][1]}" aria-pressed="${f === c.color}" aria-label="Farbe ${f}"><span style="background:${FARBEN[f][1]}"></span></button>`).join('')}</div>
  </div>`;
}
function vCats() {
  return `<div class="screen">
    <header class="top">${topBar('', '', `<a class="textbtn strong" href="#/">Fertig</a>`)}<h1>Kategorien</h1></header>
    <main class="content">
      <div class="card">${view.cats.map((c, i) => { const [bg, fg] = FARBEN[c.color] || FARBEN.grau, n = recipesIn(c.id).length;
        return `<div class="catitem" data-id="${esc(c.id)}"><div class="erow catrow"><button class="catdot catbtn ${catPick === c.id ? 'open' : ''}" data-act="catPick" data-c="${esc(c.id)}" style="background:${bg};color:${fg}" aria-expanded="${catPick === c.id}" aria-label="Symbol und Farbe für ${esc(c.name)} wählen">${katSvg(symName(c))}</button>
          <input class="catinput" data-cat="${esc(c.id)}" value="${esc(c.name)}" aria-label="Name der Kategorie">
          <button class="minus" data-act="catDel" data-c="${esc(c.id)}" aria-label="Kategorie löschen"><span></span></button>
          <span class="draghandle" aria-label="Zum Verschieben ziehen">${I.grip}</span></div>
          ${catPick === c.id ? catPicker(c) : ''}
          ${catDel === c.id ? `<div class="para" style="color:var(--danger)">${n ? `Erst die ${n} Rezept${n === 1 ? '' : 'e'} verschieben, dann löschen.` : 'Leere Kategorie löschen? Noch einmal auf das rote Minus tippen.'}</div>` : ''}</div>`; }).join('')}
        <div class="addrow"><span class="plus">+</span><input data-act="catAdd" placeholder="Neue Kategorie" enterkeyhint="done"></div>
      </div>
      <p class="hint">Tippe links auf das Symbol. Wähle eine Gruppe, ein Symbol und eine Farbe. Am Griff rechts ziehen, um die Reihenfolge zu ändern. Löschen geht nur bei leeren Kategorien.</p>
    </main>
  </div>`;
}

/* Backrezepte (Backen, Brot …) sagen „backen“ statt „kochen“ */
const istBacken = r => { const c = cat(r.cat); if (!c) return /(zopf|zöpfe|brote?|brötchen|kuchen|torten?|gebäck|plätzchen|kekse?|muffins?|stollen)(?![a-zäöüß])/i.test(r.name || ''); return /^(backen|brot|brotbacken)$/.test(r.cat || '') || !!(c && /back|brot|kuchen|gebäck|plätzchen|torte|keks/i.test(c.name || '')); };
const wortKochen = r => istBacken(r) ? { jetzt: 'Jetzt backen', weiter: 'Weiterbacken', fertig: 'Fertig gebacken', zuletzt: 'Zuletzt gebacken' } : { jetzt: 'Jetzt kochen', weiter: 'Weiterkochen', fertig: 'Fertig gekocht', zuletzt: 'Zuletzt gekocht' };
/* Kochen: Zutaten-Karte zum Abhaken, Zubereitung als Karteikarten (wischen links/rechts) */
function vCook(id) {
  const r = VAR.zeig(view.recipes[id]), run = runOf(id), tab = run.tab, k = factor(r), titel = `<div class="cooktitle">${esc(r.name)}${r.vid ? `<small>${esc(r.vlabel)}</small>` : ''}</div>`;
  const seq = cookSeq(r, tab), done = new Set(run.done[tab]);
  const head = `<div class="bar"><a class="iconbtn backbtn" href="#/rezept/${encodeURIComponent(id)}" aria-label="Zurück zum Rezept">${I.back}</a><div class="icons"><span class="count" style="padding:0 6px">${seq.filter(x => done.has(x.key)).length} / ${seq.length}</span></div></div>`;
  const tabs = `<div class="cooktabs"><button class="${tab === 'z' ? 'on' : ''}" data-act="cookTab" data-tab="z">Zutaten</button><button class="${tab === 's' ? 'on' : ''}" data-act="cookTab" data-tab="s">Zubereitung</button></div>`;
  const label = x => tab === 'z' ? (() => { const p = ingParts(x.text, k); return (p.qty ? p.qty + ' ' : '') + p.rest; })() : x.text;
  if (!seq.length) return `<div class="screen"><div class="run">${head}${titel}${tabs}
    <div class="finished"><div class="sub">${tab === 'z' ? 'Keine Zutaten eingetragen.' : 'Keine Schritte eingetragen.'}</div></div></div></div>`;
  const allDone = seq.every(x => done.has(x.key));
  if (allDone && !run.review && tab === 's') {
    const other = tab === 'z' ? cookSeq(r, 's') : [];
    return `<div class="screen"><div class="run">${head}${titel}${tabs}
      <div class="finished"><div class="badge">${I.tick(44, '#fff', 1.8)}</div>
        <h2>${tab === 'z' ? 'Alles bereit!' : 'Guten Appetit!'}</h2>
        <div class="sub">${tab === 'z' ? `Alle ${seq.length} Zutaten sind da.` : 'Alle Schritte erledigt.'}</div></div>
      ${tab === 'z' && other.length ? `<button class="primary" data-act="cookTab" data-tab="s">Zur Zubereitung ${I.arrow}</button>`
        : `<button class="primary" data-act="cookFinish">${wortKochen(r).fertig}</button>`}
      <div class="runlinks"><button class="later" data-act="cookReset">${tab === 'z' ? 'Zutaten neu abhaken' : 'Noch einmal von vorn'}</button></div>
    </div></div>`;
  }
  const count = `<span class="count" style="padding:0 6px">`;
  if (tab === 'z') {
    let lastHead = '';
    const rows = seq.map((x, i) => { const p = ingParts(x.text, k); let h = '';
      if (x.head && x.head !== lastHead) { lastHead = x.head; h = `<div class="zhead">${esc(x.head)}</div>`; }
      return `${h}<button class="zrow ${done.has(x.key) ? 'isdone' : ''}" data-act="cookToggle" data-i="${i}"><span class="zbox">${I.tick(16, '#fff', 2.6)}</span>${p.qty ? `<span class="zqty">${esc(p.qty)}</span>` : ''}<span class="ztext">${esc(p.rest)}</span></button>`; }).join('');
    const other = cookSeq(r, 's');
    return `<div class="screen"><div class="run">${head}${titel}${tabs}
      ${preheatHtml(r.steps, phWhen(preheat(r.steps)))}
      <div class="current zcard"><div class="card zlist">${rows}</div></div>
      ${other.length ? `<button class="done-btn" data-act="cookTab" data-tab="s">Zur Zubereitung ${I.arrow}</button>` : `<button class="done-btn" data-act="cookFinish">${wortKochen(r).fertig}</button>`}
      <div class="runlinks"><button class="later" data-act="cookReset">Alle Haken entfernen</button></div>
    </div></div>`;
  }
  const ci = Math.max(0, Math.min(seq.length - 1, run.cur[tab] || 0)), x = seq[ci], d = done.has(x.key);
  const g = garList(r.steps)[x.i], slide = cardSlide; cardSlide = '';
  const dots = seq.length <= 24 ? `<div class="kdots">${seq.map((y, i) => `<button class="kdot ${i === ci ? 'on' : ''} ${done.has(y.key) ? 'isdone' : ''}" data-act="cookJump" data-i="${i}" aria-label="Schritt ${i + 1}"></button>`).join('')}</div>` : '';
  return `<div class="screen"><div class="run">${head}
    ${titel}${tabs}
    ${(o => o && x.i >= o.ab && x.i < o.at ? preheatHtml(r.steps, phWhen(o)) : '')(preheat(r.steps))}
    <div class="current kwrap"><div class="kcard step ${g ? 'garstep' : ''} ${x.text.length > 220 ? 'long' : ''} ${d ? 'isdone' : ''} ${slide}">
      <span class="whead">Schritt ${ci + 1} von ${seq.length}${d ? ' · erledigt' : ''}</span>${stepMarks(g, x.text)}${stepIngHtml(stepIngs(r)[x.i], k)}<div class="ktext">${esc(inLiter(x.text))}</div>
    </div></div>
    ${dots}
    ${d ? `<button class="done-btn undo" data-act="cookUndo">Wieder offen</button>`
      : `<button class="done-btn" data-act="cookDone">${I.tick(22, '#fff', 2)} Erledigt</button>`}
    <div class="runlinks"><button class="later" data-act="cookStep" data-d="-1" ${ci ? '' : 'disabled style="opacity:.4"'}>${I.back} Zurück</button>
      <button class="later" data-act="cookStep" data-d="1" ${ci < seq.length - 1 ? '' : 'disabled style="opacity:.4"'}>Weiter ›</button></div>
  </div></div>`;
}
let cardSlide = '';
const wheelPos = {};

function vLogin() {
  const code = !mitRueckweg() || (lsGet('verifier', null) && !lsGet('withRedirect', false));
  return `<div class="screen"><div class="run" style="justify-content:center;text-align:center;align-items:center;gap:16px">
    <img src="apple-touch-icon.png?v=gut20270101" alt="" style="width:96px;height:96px;border-radius:22px">
    <h2 style="margin:0;font-size:26px">GutKochen</h2>
    <p class="sub" style="max-width:320px">Die Rezepte liegen in eurer Dropbox. Ohne Verbindung wird nichts angezeigt.</p>
    <a class="primary" data-act="login" href="${esc(loginHref(mitRueckweg()))}" ${!mitRueckweg() ? 'target="_blank" rel="noopener"' : ''} style="max-width:340px">Verbindung zur Dropbox herstellen</a>
    ${code ? `<form class="field" data-act="code" style="width:100%;max-width:340px;border:0;padding:0"><label for="code">Nach der Anmeldung zeigt Dropbox einen Code. Kopieren und hier einfügen:</label>
      <input id="code" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Code einfügen"><button class="secondary" style="margin-top:6px">Code bestätigen</button></form>` : ''}
    <p class="hint" style="max-width:320px">Tipp: In Safari über Teilen › Zum Home-Bildschirm ablegen, dann über das Symbol öffnen und dort verbinden.</p>
  </div></div>`;
}
function vSettings() {
  const pendingCode = lsGet('verifier', null) && !lsGet('withRedirect', false), conn = connected();
  const n = Object.keys(view.recipes).length;
  return `<div class="screen">
    <header class="top">${topBar('#/', 'Rezepte', refreshBtn())}<h1>Einstellungen</h1></header>
    <main class="content">
      <section class="group"><div class="grouphead"><span class="grouptitle">Dropbox</span></div>
        <div class="card">
          <div class="para">${conn ? `<b>Verbunden.</b> ${n} Rezept${n === 1 ? '' : 'e'} liegen in eurer Dropbox unter <b>Apps › Wohnmobil-Checkliste › ${DATA_PATH.slice(1)}</b>, die Fotos im Ordner <b>${PHOTO_DIR.slice(1)}</b>.`
            : 'Meldet euch auf jedem iPhone einmal mit eurem <b>gemeinsamen Dropbox-Konto</b> an. Danach werden die Rezepte automatisch abgeglichen.'}</div>
          <div class="para" data-status style="display:flex;align-items:center;gap:8px;padding-top:0"></div>
          ${conn ? `<div class="btnrow"><button class="secondary" data-act="refresh">Jetzt abgleichen</button><button class="secondary danger" data-act="logout">Abmelden</button></div>`
          : `<div class="btnrow"><a class="primary" data-act="login" href="${esc(loginHref(mitRueckweg()))}" ${!mitRueckweg() ? 'target="_blank" rel="noopener"' : ''}>Mit Dropbox anmelden</a></div>
            ${pendingCode || !mitRueckweg() ? `<form class="field" data-act="code"><label for="code">Code von Dropbox:</label>
              <input id="code" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Code einfügen"><button class="secondary" style="margin-top:6px">Code bestätigen</button></form>` : ''}`}
        </div>
        ${store.error && conn ? `<p class="hint">Letzter Fehler: ${esc(store.error)}</p>` : ''}
      </section>
      ${conn ? KI.einstellungen() : ''}
      <section class="group"><div class="grouphead"><span class="grouptitle">Sicherung</span></div>
        <div class="card"><div class="para">Alle Rezepte als Datei sichern oder eine Sicherung zurückspielen (ersetzt alle Rezepte). Fotos bleiben in der Dropbox.</div>
          <div class="btnrow"><button class="secondary" data-act="export">Exportieren</button><button class="secondary" data-act="import">Importieren</button></div>
          <input type="file" id="importfile" accept=".json,application/json" hidden></div>
      </section>
      <section class="group"><div class="grouphead"><span class="grouptitle">Tipp</span></div>
        <div class="card"><div class="para">In Safari über <b>Teilen › Zum Home-Bildschirm</b> ablegen – dann startet GutKochen wie eine App und bleibt angemeldet.</div></div>
      </section>
      <p class="hint" style="text-align:center">Version ${APP_VERSION}</p>
    </main>
  </div>`;
}

/* ---------- Rendern ---------- */
let lastRouteKey = '';
function autosize(root = document) { root.querySelectorAll('textarea').forEach(t => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; }); }
function render() {
  const r = route(), key = r.v + (r.id || '');
  const sy = key === lastRouteKey ? window.scrollY : 0;
  const html = !connected() ? vLogin() : r.v === 'cat' ? vCat(r.id) : r.v === 'catEdit' ? vCatEdit(r.id) : r.v === 'recipe' ? vRecipe(r.id) : r.v === 'edit' ? vEdit(r.id)
    : r.v === 'cook' ? vCook(r.id) : r.v === 'cats' ? vCats() : r.v === 'settings' ? vSettings() : r.v === 'new' ? vNew(r.id) : r.v === 'ki' ? KI.ansicht() : vHome();
  // Neues Rezept: Getipptes behalten, wenn der Abgleich im Hintergrund neu zeichnet
  const getippt = r.v === 'new' && key === lastRouteKey ? [...document.querySelectorAll('[id^="n-"]')] : [], vorlage = $('#vorlage')?.scrollTop;
  const sheet = docPreview?.box.querySelector('.pdf-sheet');
  const left = sheet?.scrollLeft, top = sheet?.scrollTop;
  $('#app').innerHTML = (TEST ? '<div class="testband">Testversion. Deine echten Rezepte bleiben unverändert.</div>' : '') + html;
  getippt.forEach(a => { const n = document.getElementById(a.id); if (!n || a.id === 'n-foto') return; if (a.type === 'file') n.replaceWith(a); else if (a.type === 'checkbox') n.checked = a.checked; else if (a.id === 'n-filename') n.textContent = a.textContent; else if ('value' in a) n.value = a.value; });
  if (vorlage && key === lastRouteKey && $('#vorlage')) $('#vorlage').scrollTop = vorlage;
  if (docPreview) {
    const slot = $('#pdf-inline');
    if (slot && r.v === 'recipe' && r.id === docPreview.id && view.recipes[r.id]?.pdf === docPreview.path) {
      slot.replaceWith(docPreview.box);
      sheet?.scrollTo(left,top);
    } else closeDocPreview();
  }
  renderStatus(); autosize();
  window.scrollTo(0, sy);
  lastRouteKey = key;
  wakeLock(r.v === 'cook' || KI.laeuft());
}
/* Beim Kochen bleibt der Bildschirm an */
let lock = null;
async function wakeLock(on) {
  try {
    if (on && !lock && navigator.wakeLock && document.visibilityState === 'visible') { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); }
    if (!on && lock) { const l = lock; lock = null; await l.release(); }
  } catch (e) { lock = null; }
}

/* ---------- Aktionen ---------- */
/* ---------- Neues Rezept und Import ---------- */
let importBusy = '', importHint = null;
let newSrc = 'selbst';
const NEW_SRC = [['selbst', 'Selbst eintippen'], ['cookidoo', 'Cookidoo'], ['pdf', 'PDF'], ['web', 'Webseite']];
function vNew(catId) {
  const opts = view.cats.map(c => `<option value="${esc(c.id)}" ${c.id === catId ? 'selected' : ''}>${esc(c.name)}</option>`).join('') + `<option value="" ${cat(catId) ? '' : 'selected'}>Ohne Kategorie</option>`;
  if (newSrc === 'foto' && !KI.an()) newSrc = 'selbst';
  const ki = KI.an(), quellen = ki ? [...NEW_SRC, ['foto', 'Foto oder Handschrift']] : NEW_SRC;
  const back = cat(catId) ? '#/kategorie/' + encodeURIComponent(catId) : '#/';
  return `<div class="screen">
    <header class="top">${topBar(back, cat(catId) ? cat(catId).name : 'Rezepte', '')}<h1>Neues Rezept</h1></header>
    <main class="content">
      ${importBusy ? `<div class="card"><div class="empty">${esc(importBusy)}</div></div>` : `
      <div class="card">
        <div class="field"><label for="n-name">Name</label><input id="n-name" placeholder="z. B. Apfelkuchen" autocomplete="off" value="${esc(KI.name())}"></div>
        <div class="field"><label for="n-cat">Kategorie</label><select id="n-cat">${opts}</select></div>
      </div>
      <section class="group newsrc${ki ? ' mitki' : ''}" data-src="${newSrc}"><div class="grouphead"><span class="grouptitle">Woher kommt das Rezept?</span></div>
        <div class="card">
          <div class="field"><div class="srcpick">${quellen.map(([k, t]) => `<button class="${k === newSrc ? 'on' : ''}${k === 'foto' ? ' breit' : ''}" data-act="newSrc" data-src="${k}">${t}</button>`).join('')}</div></div>
          <div class="field src-selbst"><span class="hint" style="padding:0">Nach „Anlegen“ trägst du Zutaten und Schritte selbst ein.</span></div>
          <div class="field src-cookidoo"><label for="n-cook">Cookidoo-Link</label><input id="n-cook" type="url" placeholder="https://cookidoo.de/recipes/…" autocapitalize="off" autocomplete="off">
            <span class="hint" style="padding:0">In Cookidoo beim Rezept auf Teilen › Kopieren, dann hier einfügen. Den Namen übernimmt die App, wenn das Feld oben leer ist.</span></div>
          <div class="field src-pdf"><label class="secondary filebtn">${I.doc} <span id="n-filename">PDF auswählen</span><input type="file" accept="application/pdf,.pdf" id="n-file" hidden></label>
            <label class="chk"><input type="checkbox" id="n-raw"> Nur ablegen, nicht auslesen (z. B. Kursunterlagen)</label></div>
          ${(l => ki ? l.reverse() : l)([`<div class="field src-web">${ki ? '<label for="n-text">Oder: kopierter Rezepttext</label>' : ''}<textarea id="n-text" rows="${ki ? 3 : 6}" placeholder="Auf der Webseite das Rezept markieren, kopieren und hier einfügen">${ki ? esc(KI.text()) : ''}</textarea></div>`,
            `<div class="field src-web"><label for="n-link">${ki ? 'Internetadresse des Rezepts' : 'Link zur Seite (wenn vorhanden)'}</label><input id="n-link" type="url" placeholder="https://…" autocapitalize="off" autocomplete="off" value="${ki ? esc(KI.link()) : ''}"></div>`]).join('')}
          ${KI.neuHtml()}
        </div></section>
      ${KI.neuKnopf()}
      <button class="primary bigbtn" data-act="newCreate">Anlegen</button>${ki ? '<button class="secondary ohneki" data-act="newCreate">Ohne KI anlegen</button>' : ''}
      <div class="runlinks"><button class="later" data-act="newNote">Stattdessen Notiz oder Liste anlegen</button></div>`}
    </main>
  </div>`;
}

/* Text in Name, Zutaten, Schritte aufteilen */
const QS_RE = /^(ca\.?\s*|etwa\s*)?([\d½¼¾⅓⅔⅛]|n\.\s?B\.|etwas\s|eine?\s|einige\s|prise\s|msp\.?\s|handvoll\s)/i;
const VERB_RE = /\b(kochen|einweichen|lassen|trennen|herstellen|mischen|vermischen|verrühren|schneiden|geben|backen|kneten|formen|braten|rühren|zugeben|servieren|hacken|vorheizen|schälen|würzen|abschmecken)\)?[.,!]?$/i;
const QTYONLY_RE = /^[\d.,\/½¼¾⅓⅔\s–-]+\s*(g|kg|ml|l|cl|EL|TL|Stk\.?|Stück|Pck\.?|Prise|Bund|Dose|Becher)?$/i;
const JUNK_RE = /^(rezept drucken|drucken|pinnen|merken|teilen|speichern|bewerten|bewertung|\d+([.,]\d)? ?(von 5|sterne)|\d+ (bewertungen|kommentare)|kommentar|kommentare|werbung|anzeige|zum rezept( springen)?|jump to recipe|print|share|portionen anpassen|einkaufsliste|auf die einkaufsliste|newsletter|weiterlesen|foto:|bild:|©|daumen hoch|\d+ ?% hilfreich|rezept für)/i;
function parseRecipeText(text, title = '') {
  const lines = String(text || '').normalize('NFC').replace(/\r\n?/g, '\n').split('\n')
    .map(s => s.replace(/[\s\u200b]+/g, ' ').trim().replace(/^[•○▪·▢☐□◻✓✔–*~-]\s*/, '')).filter(Boolean);
  const links = [], notes = [], ingredients = [], steps = [], times = {}, nutrition = {};
  let name = title.trim(), serves = 0, mode = 'pre', numbered = false, basis = '', columns = [];
  if (lines.some(l => /^Heilfasten mit Leinsamenschleim$/i.test(l)) && /Durchführung Schleimfasten|Fastentag/i.test(text))
    return { kind: 'notiz', name: 'Heilfasten mit Leinsamenschleim', notes: text, ingredients, steps, links };
  function addIng(l) {
    if (ingredients.length && QTYONLY_RE.test(ingredients.at(-1)) && !QS_RE.test(l)) ingredients[ingredients.length - 1] += ' ' + l;
    else ingredients.push(l);
  }
  const labels = /Eiwei[ßs]s?|Protein(?:e)?|Fett|Kohlenhydrate?|KH|Ballaststoffe?|Energie|Brennwert|Kalorien/i;
  const key = s => /eiwei|protein/i.test(s) ? 'e' : /^f/i.test(s) ? 'f' : /^ball/i.test(s) ? 'b' : /kohlen|^kh/i.test(s) ? 'kh' : 'kcal';
  const put = (b,k,v) => { (nutrition[b] ||= {})[k] = Number(v.replace(',', '.')); };
  function nutrients(l) {
    const bases = [...l.matchAll(/(?:je|pro|per|\/)\s*(100\s*g|Portion|Person)/gi)].map(m => /^100/.test(m[1]) ? 'g100' : 'port');
    if (bases.length) { columns = bases; basis = bases.length === 1 ? bases[0] : ''; }
    if (columns.length === 2 && labels.test(l) && !bases.length) {
      const nums = l.match(/\d+(?:[.,]\d+)?/g);
      if (nums?.length === 2 && !/kJ/i.test(l)) { nums.forEach((v,i) => put(columns[i], key(l.match(labels)[0]), v)); return; }
    }
    const s = l.replace(/(?:je|pro|per|\/)\s*(100\s*g|Portion|Person)/gi,'');
    if (!basis || /\d\s*[–-]\s*\d/.test(s)) { notes.push(l); return; }
    let found = false;
    for (const m of s.matchAll(/(\d+(?:[.,]\d+)?)\s*kcal|(\d+(?:[.,]\d+)?)\s*g\s*(Eiwei[ßs]s?|Protein(?:e)?|Fett|Kohlenhydrate?|KH|Ballaststoffe?)|(Eiwei[ßs]s?|Protein(?:e)?|Fett|Kohlenhydrate?|KH|Ballaststoffe?)\s*:?\s*(\d+(?:[.,]\d+)?)\s*g/gi)) {
      put(basis, m[1] ? 'kcal' : key(m[3] || m[4]), m[1] || m[2] || m[5]); found = true;
    }
    if (!found && !bases.length) notes.push(l);
  }
  for (let i = 0; i < lines.length; i++) {
    let l = lines[i].replace(/https?:\/\/\S+/g, url => { if (!links.includes(url)) links.push(url); return ''; }).trim();
    if (!l || /^(wohnmobil\s*\/?\s*camperküche|womo camperküche|schonkost & aufbaukost|rezept[e]?|seite \d+( von \d+)?)$/i.test(l)) continue;
    if (/^(notizen|quelle[n]?|hinweis[e]?|tipps?|info|anmerkungen?|camperküche|laktosefreie variante|eigene Kurzfassung)\b/i.test(l)) mode = 'notes';
    if (/^(zutaten|ingredients)\b/i.test(l)) mode = 'ing';
    else if (/^(zubereitung|anleitungen?|so wird.s gemacht|so geht.s|arbeitsschritte|directions|instructions)\s*:?$/i.test(l)) { mode = 'step'; numbered = false; continue; }
    else if (mode === 'notes') { notes.push(l); continue; }
    if (/^nährwerte?\b|^(?:je|pro|per)\s*(?:100\s*g|Portion)|\d\s*kcal\b/i.test(l) || (mode === 'nut' && labels.test(l))) {
      mode = 'nut'; nutrients(l); continue;
    }
    if (mode === 'nut') { notes.push(l); continue; }
    if (/^(portionen|personen|servings):?$/i.test(l) && /^\d+$/.test(lines[i+1])) l += ' ' + lines[++i];
    const portion = l.match(/(\d+)\s*(?:personen|portion(?:en)?|pers\.|stück$)(?=\s|$|[|:)])/i) || l.match(/^(?:portionen|personen|servings)\s*:?\s*(\d+)/i);
    if (/^(zutaten|ingredients)\b/i.test(l) || (portion && mode !== 'step') || /^(?:(?:arbeits|vorbereitungs|zubereitungs|koch|gar|back|ruhe|warte|gesamt)zeit|gesamt)\b|^(?:ca\.? )?\d+ (?:min|std|stunden)/i.test(l) && (mode !== 'step' || /zeit:/i.test(l))) {
      if (portion && !/\d\s*[-–]\s*\d/.test(portion.input.split('|')[0])) serves = +portion[1];
      if (/zeit\s*:?$/i.test(l) && /^\d/.test(lines[i+1])) l += ' ' + lines[++i];
      for (const part of l.split(/\s*[|;·]\s*|,\s*(?=\w+zeit)/i)) {
        const d = part.match(/(?:(\d+)\s*(?:std\.?|stunden?|h)\s*)?(?:(\d+)\s*(?:min(?:uten?)?\.?|m\b))/i) || part.match(/(\d+)\s*(?:std\.?|stunden?|h)\b/i);
        if (d && !/\d\s*[-–]\s*\d/.test(part)) {
          const k = /arbeit|vorbereit/i.test(part) ? 'arbeit' : /koch|back|garzeit/i.test(part) ? 'garen' : /ruhe|warte/i.test(part) ? 'ruhe' : 'gesamt';
          times[k] = 60 * (+d[1] || 0) + (+d[2] || 0);
          if (/ca\.|etwa/i.test(part)) notes.push(part);
        } else if (!/^(zutaten|ingredients|(?:für )?\d+ (personen|portion(en)?)$|leicht$)/i.test(part) || /\d\s*[-–]\s*\d/.test(part)) notes.push(part);
      }
      continue;
    }
    if (JUNK_RE.test(l) || /^\d{1,2}:\d{2}( uhr)?$/i.test(l)) continue;
    if (/^(gerät|kochgeschirr|utensilien|schwierigkeit|gerichtidee|equipment|(?:\d+ |ein[e]? )?(?:topf|pfanne|töpfe|stabmixer))\b/i.test(l)) { notes.push(l); continue; }
    if (mode === 'pre' && !name && /^[A-ZÄÖÜ &/–-]{5,}$/.test(l) && lines[i+1] && /[a-zäöü]/.test(lines[i+1]) && !/^(?:zutaten|zubereitung|für|portionen|\d)/i.test(lines[i+1])) continue;
    if (!name && mode === 'pre') { name = l; continue; }
    if (l === name) continue;
    const mark = /^(?:schritt\s*\d{1,2}[.):]?\s+|\d{1,2}[.):](?!\d)\s*)/i;
    if (mark.test(l)) { mode = 'step'; numbered = true; steps.push(l.replace(mark,'').trim()); continue; }
    if (mode === 'pre' && !QS_RE.test(l) && lines.slice(i+1).some(x => /^zutaten\b/i.test(x))) { notes.push(l); continue; }
    if (mode !== 'step' && !VERB_RE.test(l) && (!/[.!]$/.test(l) || QTYONLY_RE.test(l))) { mode = 'ing'; addIng(l); continue; }
    if (mode === 'step' && /^\d+(?:[.,/]\d+)?\s*(?:g|kg|ml|l|el|tl)\s+\S+/i.test(l) && !VERB_RE.test(l) && !/[.!]$/.test(l) && (!steps.length || /[.!]$/.test(steps.at(-1)))) { addIng(l); continue; }
    mode = 'step';
    if (steps.length && (numbered || !/[.!?]$/.test(steps.at(-1)))) {
      const prev = steps.at(-1);
      steps[steps.length - 1] = /[a-zäöü]-$/.test(prev) && /^[a-zäöü]/.test(l) ? prev.slice(0,-1) + l : prev + ' ' + l;
    }
    else steps.push(l);
  }
  return { name: name.slice(0,120), serves, ingredients, steps, notes: notes.join('\n'), links,
    ...(Object.keys(times).length ? { times } : {}), ...(Object.keys(nutrition).length ? { nutrition } : {}) };
}

/* PDF lesen (pdf.js liegt im Ordner lib) */
let pdfjsLib = null;
async function loadPdfJs() {
  if (pdfjsLib) return pdfjsLib;
  pdfjsLib = await import('./lib/pdf.min.mjs');
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('lib/pdf.worker.min.mjs', location.href).href;
  return pdfjsLib;
}
async function readPdf(file) {
  const lib = await loadPdfJs();
  const pdf = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const out = [], links = []; let title = '';
  try { const meta = await pdf.getMetadata(); title = (meta && meta.info && meta.info.Title) || ''; } catch (e) {}
  for (let n = 1; n <= Math.min(pdf.numPages, 12); n++) {
    const page = await pdf.getPage(n), tc = await page.getTextContent(), rows = [];
    for (const it of tc.items) {
      if (!it.str || !it.str.trim()) continue;
      const y = it.transform[5], x = it.transform[4];
      let row = rows.find(r => Math.abs(r.y - y) < Math.max(2, (it.height || 10) * 0.4));
      if (!row) rows.push(row = { y, parts: [] });
      row.parts.push({ x, s: it.str });
    }
    rows.sort((a, b) => b.y - a.y);
    let lastY = null;
    for (const r of rows) {
      if (lastY !== null && lastY - r.y > 22) out.push('');
      out.push(r.parts.sort((a, b) => a.x - b.x).map(p => p.s).join(' ').replace(/\s{2,}/g, ' ').trim());
      lastY = r.y;
    }
    out.push('');
    try { (await page.getAnnotations()).forEach(a => { if (a.url && !links.includes(a.url)) links.push(a.url); }); } catch (e) {}
  }
  let cover = null;
  const text = out.join('\n');
  if (text.replace(/\s/g, '').length < 80) {
    const page = await pdf.getPage(1), vp0 = page.getViewport({ scale: 1 }), scale = Math.min(2, 1400 / Math.max(vp0.width, vp0.height));
    const vp = page.getViewport({ scale }), cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height;
    await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
    cover = await new Promise(res => cv.toBlob(res, 'image/jpeg', 0.85));
  }
  return { text, links, title, cover };
}
const safeName = s => String(s || 'Rezept').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Rezept';
const clean1 = t => (t || '').replace(/\.pdf$/i, '').replace(/[_]+/g, ' ').trim();

/* Bestehendes Rezept aus PDF oder kopiertem Text ergänzen */
let fillAsk = null;
async function fillRecipe(id, { text, file, usePdf }) {
  const r = view.recipes[id]; if (!r) return;
  let parsed, links = [];
  try {
    if (usePdf || file) {
      toast('PDF wird gelesen …');
      let f = file;
      if (!f) { const l = await dbxApi('files/get_temporary_link', { path: r.pdf }); f = new File([await (await fetch(l.link)).arrayBuffer()], 'rezept.pdf', { type: 'application/pdf' }); }
      const res = await readPdf(f); parsed = parseRecipeText(res.text, ''); links = res.links || [];
    } else parsed = parseRecipeText(text || '', '');
  } catch (e) { toast('Text im PDF nicht lesbar'); return; }
  links = [...(parsed.links || []), ...links].filter((x, i, a) => x && a.indexOf(x) === i);
  if (parsed.kind === 'notiz' || isNote(r) && /^Heilfasten mit Leinsamenschleim$/i.test(r.name)) { toast('Anleitung als Dokument ablegen'); return; }
  if (!parsed.ingredients.length && !parsed.steps.length) { toast('Keine Zutaten oder Schritte erkannt'); return; }
  const patch = { ingredients: parsed.ingredients, steps: parsed.steps, kind: '' };
  for (const k of ['times','nutrition']) if (parsed[k]) {
    patch[k] = { ...parsed[k], ...r[k] };
    if (k === 'nutrition') for (const b of ['g100','port']) if (parsed[k][b]) patch[k][b] = { ...parsed[k][b], ...r[k]?.[b] };
  }
  if (!parsed.ingredients.length) delete patch.ingredients;
  if (!parsed.steps.length) delete patch.steps;
  if (VAR.hat(r)) delete patch.nutrition; // Nährwerte stehen dort je Variante
  if (importMeta(parsed).nutritionMethod) patch.nutritionMethod = 'filtrate';
  if (!r.name && parsed.name) patch.name = parsed.name;
  if (!r.serves && parsed.serves) patch.serves = parsed.serves;
  if (!r.source && links[0]) patch.source = links[0];
  const extra = [parsed.notes, ...links.filter(l => l !== (r.source || patch.source)).map(l => 'Link: ' + l)].filter(Boolean).join('\n');
  if (extra) patch.notes = [r.notes, extra].filter(Boolean).join('\n');
  commit({ t: 'setRecipe', id, patch }, true);
  if (file && !r.pdf) await attachPdf(id, file);
  fillAsk = null; importHint = id; render(); toast('Zutaten und Schritte übernommen – bitte kurz prüfen');
  window.scrollTo(0, 0);
}
function importMeta(parsed) {
  const fields = {};
  for (const k of ['kind','times','nutrition']) if (parsed[k]) fields[k] = parsed[k];
  if (parsed.nutrition?.port) fields.nutritionBasis = { ingredients: parsed.ingredients, serves: parsed.serves || null };
  if (/abseihen|absieben/i.test(parsed.steps.join(' ')) && /^(Leinsamenschleim|Klare Gemüsebrühe)$/i.test(parsed.name)) fields.nutritionMethod = 'filtrate';
  return fields;
}
async function importRecipe({ text, file, link, catId, name }) {
  const id = uid();
  let parsed, cover = null, pdfLinks = [];
  if (file) {
    importBusy = 'PDF wird gelesen …'; render();
    try { const r = await readPdf(file); parsed = parseRecipeText(r.text, ''); cover = r.cover; pdfLinks = r.links;
      if (!parsed.name || parsed.name.length < 3) parsed.name = clean1(r.title) || clean1(file.name);
    } catch (e) { parsed = { name: clean1(file.name), serves: 0, ingredients: [], steps: [], notes: '', links: [] }; cover = null; toast('Text im PDF nicht lesbar – das PDF wird trotzdem abgelegt'); }
  } else parsed = parseRecipeText(text, '');
  const links = [...(link ? [link.trim()] : []), ...parsed.links, ...pdfLinks].filter((x, i, a) => x && a.indexOf(x) === i);
  const empty = !parsed.ingredients.length && !parsed.steps.length;
  const notes = [parsed.notes, ...links.slice(1).map(l => 'Link: ' + l), empty && !parsed.kind ? 'Noch ergänzen: Die App konnte keine Zutaten und Schritte erkennen' + (file ? ' (siehe Original-PDF).' : '.') : ''].filter(Boolean).join('\n');
  if (name) parsed.name = name;
  commit({ t: 'setRecipe', id, patch: { ...importMeta(parsed), name: parsed.name || 'Neues Rezept', cat: catId || '', serves: parsed.serves || null, ingredients: parsed.ingredients, steps: parsed.steps, notes, source: links[0] || '' } }, true);
  importHint = id; importBusy = '';
  location.hash = '#/rezept/' + encodeURIComponent(id) + '/bearbeiten';
  if (file) {
    try {
      const meta = await dbxPutFile(`${PHOTO_DIR}/${id}/${safeName(parsed.name)}.pdf`, new Blob([await file.arrayBuffer()], { type: 'application/pdf' }));
      commit({ t: 'setRecipe', id, patch: { pdf: meta.path_display || meta.path_lower } }, true);
      if (cover) await setPhoto(id, cover); else render();
    } catch (e) { toast('PDF konnte nicht gespeichert werden: ' + (e.message || '')); }
  }
}

/* geteilter Text („Schau dir dieses köstliche Rezept an …: Apfelmus https://cookidoo.de/…“) → nur Link, Name davor */
function teilText(t) {
  t = String(t || '').trim(); const m = t.match(/https?:\/\/\S+/i); if (!m) return { link: '', name: '' };
  const vor = t.slice(0, m.index).trim(), i = vor.lastIndexOf(':');
  return { link: m[0].replace(/[).,;]+$/, ''), name: m[0] === t ? '' : clean1((i >= 0 ? vor.slice(i + 1) : vor).trim()) };
}
async function newCreate() {
  const name = (($('#n-name') || {}).value || '').trim(), catId = ($('#n-cat') || {}).value || '';
  if (newSrc === 'selbst') { if (!name) { toast('Bitte zuerst einen Namen eintragen'); $('#n-name').focus(); return; } newRecipe(catId, name); return; }
  if (newSrc === 'cookidoo') {
    const tt = teilText(($('#n-cook') || {}).value), link = tt.link, nm = name || tt.name;
    if (!link) { toast('Bitte den Cookidoo-Link einfügen'); $('#n-cook').focus(); return; }
    if (!nm) { toast('Bitte zuerst einen Namen eintragen'); $('#n-name').focus(); return; }
    const id = uid(); commit({ t: 'setRecipe', id, patch: { name: nm, cat: catId, serves: null, ingredients: [], steps: [], source: link } }, true);
    location.hash = '#/rezept/' + encodeURIComponent(id); return;
  }
  if (newSrc === 'pdf') {
    const f = $('#n-file')?.files?.[0] || KI.pdfDatei();
    if (!f) { toast('Bitte zuerst ein PDF auswählen'); return; }
    if ($('#n-raw') && $('#n-raw').checked) { const nid = uid();
      commit({ t: 'setRecipe', id: nid, patch: { kind: 'notiz', name: name || clean1(f.name.replace(/\.pdf$/i, '')) || 'Dokument', cat: catId, ingredients: [], steps: [] } }, true);
      location.hash = '#/rezept/' + encodeURIComponent(nid); await attachPdf(nid, f); return; }
    importRecipe({ file: f, catId, name }); return;
  }
  const text = ($('#n-text') || {}).value || '', link = ($('#n-link') || {}).value || '';
  if (!text.trim()) { toast('Bitte zuerst den Rezepttext einfügen'); return; }
  importRecipe({ text, link, catId, name });
}
function newRecipe(catId, name = '') {
  const id = uid();
  commit({ t: 'setRecipe', id, patch: { name, cat: catId || '', serves: 4, ingredients: [], steps: [] } }, true);
  location.hash = '#/rezept/' + id + '/bearbeiten';
  if (!name) setTimeout(() => { const n = $('#f-name'); if (n) n.focus(); }, 80);
}
function cookMove(id, to) { const run = runOf(id); const from = run.cur[run.tab] || 0; if (to !== from) cardSlide = to > from ? 'from-right' : 'from-left'; run.cur[run.tab] = to; run.review = false; saveRuns(); render(); }
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const r = route(), id = r.id, act = el.dataset.act;
  if (el.tagName === 'INPUT' || el.tagName === 'FORM' || el.tagName === 'SELECT') return;
  switch (act) {
    case 'login': if (!rememberLogin(mitRueckweg())) { e.preventDefault(); toast('Einen Moment …'); } break;
    case 'refresh': e.preventDefault(); sync(true); checkUpdate(); break;
    case 'logout': if (el.dataset.ask) KI.allesWeg().then(logout); else { el.dataset.ask = '1'; el.textContent = 'Wirklich abmelden?'; } break;
    case 'newRecipe': newRecipe(el.dataset.cat); break;
    case 'newNote': { const nid = uid(); commit({ t: 'setRecipe', id: nid, patch: { kind: 'notiz', name: '', cat: ($('#n-cat') || {}).value || '', ingredients: [], steps: [] } }, true); lastEdit = nid; location.hash = '#/rezept/' + nid + '/bearbeiten'; setTimeout(() => { const n = $('#f-name'); if (n) n.focus(); }, 80); break; }
    case 'orderAbc': { recipesIn(el.dataset.id).forEach(x => { if (x.pos != null) commit({ t: 'setRecipe', id: x.id, patch: { pos: null } }); }); render(); break; }
    case 'toggleKind': { const rec = view.recipes[id]; commit({ t: 'setRecipe', id, patch: { kind: isNote(rec) ? '' : 'notiz' } }); break; }
    case 'pdfToggle':
      if (docPreview) { closeDocPreview(); render(); }
      else openDocPreview(id);
      break;
    case 'pdfRetry': openDocPreview(id); break;
    case 'pdfPrev': case 'pdfNext': case 'pdfPlus': case 'pdfMinus': case 'pdfFit': {
      const v = docPreview;
      if (!v?.pdf) break;
      if (act === 'pdfPrev') v.page = Math.max(1,v.page-1);
      if (act === 'pdfNext') v.page = Math.min(v.pdf.numPages,v.page+1);
      if (act === 'pdfPlus') v.zoom = Math.min(300,v.zoom+50);
      if (act === 'pdfMinus') v.zoom = Math.max(100,v.zoom-50);
      if (act === 'pdfFit') v.zoom = 100;
      drawDocPage(v);
      break;
    }
    case 'photoBig': if (e.target.closest('.pill')) break; bigPhoto = id; render(); break;
    case 'photoClose': bigPhoto = null; render(); break;
    case 'newEmpty': newRecipe(($('#n-cat') || {}).value || ''); break;
    case 'newSrc': { newSrc = el.dataset.src; const box = $('.newsrc'); if (box) box.dataset.src = newSrc; document.querySelectorAll('[data-act="newSrc"]').forEach(b => b.classList.toggle('on', b === el)); break; }
    case 'newCreate': newCreate(); break;
    case 'importText': {
      const text = ($('#n-text') || {}).value || '', link = ($('#n-link') || {}).value || '';
      if (!text.trim() && !link.trim()) { toast('Bitte zuerst den Rezepttext einfügen'); break; }
      importRecipe({ text, link, catId: ($('#n-cat') || {}).value || '' }); break;
    }
    case 'serves': { const rec = view.recipes[id]; servings[id] = Math.max(1, Math.min(99, (servings[id] || rec.serves) + +el.dataset.d)); if (servings[id] === rec.serves) delete servings[id]; render(); break; }
    case 'servesReset': delete servings[id]; render(); break;
    case 'print': pdfStart(id); break;
    case 'pdfShare': { const f = pdfReady; pdfReady = null; render(); if (f) sharePdf(f); break; }
    case 'pdfClose': pdfReady = null; render(); break;
    case 'nutDel': { const x = VAR.zeig(view.recipes[id]); if (x.vid) VAR.setze(id, x.vid, { nutrition: undefined, nutritionBasis: undefined, nwBasis: undefined }); else commit({ t: 'setRecipe', id, patch: { nutrition: null } }); } toast('Nährwerte gelöscht'); break;
    case 'copyRecipe': copyRecipe(id); break;
    case 'cookedDel': commit({ t: 'setCooked', id, date: null }, true); render(); toast('Datum gelöscht'); break;
    case 'delRecipe': {
      if (delAsk !== id) { delAsk = id; render(); break; }
      const rec = view.recipes[id], back = '#/kategorie/' + encodeURIComponent(rec.cat || '');
      delAsk = null; commit({ t: 'delRecipe', id }, true);
      if (rec.photo || rec.pdf || (rec.originals || []).length) dbxApi('files/delete_v2', { path: `${PHOTO_DIR}/${id}` }).catch(() => {});
      location.hash = back; toast('Rezept gelöscht'); break;
    }
    case 'fillPdf': case 'fillText': {
      const rec = view.recipes[id], has = rec.ingredients.length || rec.steps.length, text = ($('#fill-text') || {}).value || '';
      if (act === 'fillText' && !text.trim()) { toast('Erst Text einfügen'); break; }
      if (has && fillAsk !== id + act) { fillAsk = id + act; toast('Ersetzt Zutaten und Schritte – zum Bestätigen noch einmal tippen'); break; }
      fillRecipe(id, act === 'fillPdf' ? { usePdf: true } : { text }); break; }
    case 'ingMode': ingMode = el.dataset.m; lsSet('ingMode', ingMode); render(); break;
    case 'ingAdd': case 'ingAddHead': { const alt = ingBox(el), vid = alt.dataset.v; ingSave(id, alt, ingCollect(alt), true); render();
      const box = $(`.ingrows[data-v="${vid}"]`); if (box) { const d = document.createElement('div'); d.innerHTML = act === 'ingAdd' ? ingEditor({ ingredients: ['§'] }) : ingEditor({ ingredients: ['§:'] }); const row = d.querySelector('.ingrow'); row.dataset.id = box.children.length; row.querySelectorAll('[data-i]').forEach(x => x.dataset.i = box.children.length); const nn = row.querySelector(act === 'ingAdd' ? '.ing-q' : '.ing-h'); row.querySelectorAll('.ing-n,.ing-h').forEach(x => x.value = ''); box.appendChild(row); nn.focus(); }
      break; }
    case 'ingDel': { const box = ingBox(el), list = ingCollect(box); list.splice(+el.dataset.i, 1); ingSave(id, box, list); break; }
    case 'photoPaste': pastePhoto(id); break;
    case 'pdfDel': { const old = view.recipes[id].pdf; commit({ t: 'setRecipe', id, patch: { pdf: '' } }); if (old) dbxApi('files/delete_v2', { path: old }).catch(() => {}); break; }
    case 'shopAdd': commit({ t: 'setRecipe', id, patch: { shop: [...clone(view.recipes[id].shop || []), { name: '', url: '', photo: '' }] } }); setTimeout(() => { const n = document.querySelectorAll('[data-shop$=".name"]'); if (n.length) n[n.length - 1].focus(); }, 60); break;
    case 'shopDel': { const list = clone(view.recipes[id].shop || []); list.splice(+el.dataset.i, 1); commit({ t: 'setRecipe', id, patch: { shop: list.length ? list : null } }); break; }
    case 'shopPaste': { const i = +el.dataset.i; clipImage().then(f => f && setShopPhoto(id, i, f)); break; }
    case 'photoDel': { const old = view.recipes[id].photo; commit({ t: 'setRecipe', id, patch: { photo: '' } }); if (old) dbxApi('files/delete_v2', { path: old }).catch(() => {}); break; }
    case 'catColor': { const c = cat(el.dataset.c), i = FARB_NAMEN.indexOf(c.color); commit({ t: 'setCat', id: c.id, patch: { color: FARB_NAMEN[(i + 1) % FARB_NAMEN.length] } }); break; }
    case 'catPick':
      catPick = catPick === el.dataset.c ? null : el.dataset.c;
      symbolGroup = null; render();
      if (catPick) requestAnimationFrame(() => $('.catpicker')?.closest('.catitem')?.scrollIntoView({block:'nearest'}));
      break;
    case 'catGroup': symbolGroup = Number(el.dataset.i); render(); break;
    case 'catIcon': commit({ t: 'setCat', id: el.dataset.c, patch: { icon: el.dataset.i, iconChosen: true } }); break;
    case 'catColorSet': commit({ t: 'setCat', id: el.dataset.c, patch: { color: el.dataset.f } }); break;
    case 'catMove': commit({ t: 'moveCat', id: el.dataset.c, dir: +el.dataset.d }); break;
    case 'catDel': {
      const c = el.dataset.c;
      if (catDel === c && !recipesIn(c).length) { catDel = null; commit({ t: 'delCat', id: c }); toast('Kategorie gelöscht'); }
      else { catDel = c; render(); }
      break;
    }
    case 'cookTab': { const run = runOf(id); run.tab = el.dataset.tab; run.review = false; saveRuns(); render(); break; }
    case 'cookStep': { const run = runOf(id), seq = cookSeq(VAR.zeig(view.recipes[id]), run.tab); cookMove(id, Math.max(0, Math.min(seq.length - 1, (run.cur[run.tab] || 0) + +el.dataset.d))); break; }
    case 'cookStart': { const run = runOf(id); run.tab = 'z'; run.review = false; saveRuns(); break; } // „Jetzt kochen“ beginnt immer mit den Zutaten
    case 'cookResume': { const id = el.dataset.id || r.id; if (el.dataset.v) VAR.waehle(id, el.dataset.v); const lf = laufend(VAR.zeig(view.recipes[id])), run = runOf(id); if (lf) { run.tab = lf.tab; run.cur[lf.tab] = lf.ci; } run.review = false; saveRuns(); break; }
    case 'cookRestart': { delete runs[VAR.lauf(id)]; saveRuns(); const run = runOf(id); saveRuns(); location.hash = '#/rezept/' + encodeURIComponent(id) + '/kochen'; break; }
    case 'cookJump': cookMove(id, +el.dataset.i); break;
    case 'cookToggle': { const run = runOf(id), seq = cookSeq(VAR.zeig(view.recipes[id]), 'z'), x = seq[+el.dataset.i]; if (!x) break;
      const on = !run.done.z.includes(x.key); run.done.z = on ? [...run.done.z, x.key] : run.done.z.filter(k => k !== x.key); saveRuns();
      el.classList.toggle('isdone', on); if (on && navigator.vibrate) navigator.vibrate(10);
      const c = document.querySelector('.run .count'); if (c) c.textContent = `${run.done.z.filter(k => seq.some(y => y.key === k)).length} / ${seq.length}`; break; }
    case 'cookDone': {
      const run = runOf(id), tab = run.tab, seq = cookSeq(VAR.zeig(view.recipes[id]), tab), ci = Math.min(run.cur[tab] || 0, seq.length - 1);
      if (!run.done[tab].includes(seq[ci].key)) run.done[tab].push(seq[ci].key);
      const done = new Set(run.done[tab]);
      let next = ci; for (let k = 1; k <= seq.length; k++) { const j = (ci + k) % seq.length; if (!done.has(seq[j].key)) { next = j; break; } }
      if (next !== ci) cardSlide = next > ci ? 'from-right' : 'from-left';
      run.cur[tab] = next; run.review = false; saveRuns();
      if (navigator.vibrate) navigator.vibrate(15);
      render(); break;
    }
    case 'cookUndo': { const run = runOf(id), tab = run.tab, seq = cookSeq(VAR.zeig(view.recipes[id]), tab), x = seq[run.cur[tab] || 0]; run.done[tab] = run.done[tab].filter(k => k !== x.key); saveRuns(); render(); break; }
    case 'cookReset': { const run = runOf(id); run.done[run.tab] = []; run.cur[run.tab] = 0; saveRuns(); render(); break; }
    case 'plan': { const on = !view.recipes[id].planned; commit({ t: 'plan', id, on }); toast(on ? '❤️ Für demnächst geplant' : 'Nicht mehr geplant'); break; }
    case 'cookFinish': { delete runs[VAR.lauf(id)]; saveRuns(); commit({ t: 'cooked', id }, true); location.hash = '#/rezept/' + encodeURIComponent(id); toast('Guten Appetit!'); break; }
    case 'export': {
      const blob = new Blob([JSON.stringify(computeView(), null, 1)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `rezepte-${new Date().toISOString().slice(0, 10)}.json`; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000); break;
    }
    case 'import': $('#importfile').click(); break;
  }
});
document.addEventListener('input', e => {
  if (e.target.id === 'n-cook') { const tt = teilText(e.target.value); if (tt.link && tt.link !== e.target.value.trim()) { e.target.value = tt.link; const n = $('#n-name'); if (n && !n.value.trim() && tt.name) n.value = tt.name; } }
  const t = e.target;
  if (t.matches('[data-act="search"]')) { search = t.value; const b = $('#homebody'); if (b) b.innerHTML = homeBody(); return; }
  if (t.matches('textarea')) { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; }
});
const splitSteps = v => v.replace(/\r/g, '').split(/\n\s*\n/).map(s => s.trim()).filter(Boolean);
const splitLines = v => v.replace(/\r/g, '').split('\n').map(s => s.trim()).filter(Boolean);
document.addEventListener('change', async e => {
  const t = e.target, r = route();
  if (t.matches('[data-zeit]') && r.v === 'edit') {
    const z = {}, vid = t.dataset.v, alt = (vid ? VAR.zeig(view.recipes[r.id]) : view.recipes[r.id]).times || {};
    for (const inp of document.querySelectorAll(`[data-zeit][data-v="${vid}"]`)) { const x = parseInt(inp.value, 10); if (x > 0) z[inp.dataset.zeit] = x; }
    if (alt.orig) { const o = Object.fromEntries(Object.entries(alt.orig).filter(([k]) => (z[k] || 0) === (alt[k] || 0))); if (Object.keys(o).length) z.orig = o; }
    if (alt.ohneSumme && Object.keys(z).length) z.ohneSumme = true;
    const times = Object.keys(z).length ? z : null; if (vid) VAR.setze(r.id, vid, { times: times || {} }, true); else commit({ t: 'setRecipe', id: r.id, patch: { times } }, true);
    return;
  }
  if (t.matches('[data-nut]') && r.v === 'edit') {
    const rec = VAR.zeig(view.recipes[r.id]), n = clone(rec.nutrition || {}); if (rec.vid && !n.src) n.src = {};
    for (const inp of document.querySelectorAll('[data-nut]')) {
      const [g, k] = inp.dataset.nut.split('.'), x = parseFloat(inp.value.replace(',', '.'));
      if (n.src && (isNaN(x) ? null : x) !== (n[g]?.[k] ?? null)) { n.src[g] = n.src[g] || {}; if (isNaN(x)) delete n.src[g][k]; else n.src[g][k] = 'h'; }
      n[g] = n[g] || {}; if (isNaN(x)) delete n[g][k]; else n[g][k] = x;
    }
    for (const g of ['g100', 'port']) if (n[g] && !Object.keys(n[g]).length) { delete n[g]; if (n.src) delete n.src[g]; }
    if (!n.port) delete n.gPort;
    const nutrition = (n.g100 || n.port) ? n : null;
    if (rec.vid) VAR.setze(r.id, rec.vid, { nutrition, nutritionBasis: nutrition && { ingredients: rec.ingredients, serves: rec.serves || null } }, true); // gilt damit für die heutigen Zutaten
    else commit({ t: 'setRecipe', id: r.id, patch: { nutrition } }, true);
    return;
  }
  if (t.matches('[data-f]') && r.v === 'edit') {
    const f = t.dataset.f, rec = view.recipes[r.id]; let v = t.value;
    if (f === 'ingredients') v = splitLines(v); else if (f === 'steps') v = splitSteps(v);
    else if (f === 'serves') v = parseInt(v, 10) > 0 ? Math.min(99, parseInt(v, 10)) : null;
    else v = v.trim();
    if (f === 'source' && /https?:\/\//i.test(v)) { const tt = teilText(v); if (tt.link) { v = tt.link; t.value = v; } }
    if (JSON.stringify(v) === JSON.stringify(rec[f] ?? (f === 'serves' ? null : ''))) return;
    commit({ t: 'setRecipe', id: r.id, patch: { [f]: v } }, true);
    if (f === 'serves' || f === 'yieldUnit') delete servings[r.id];
    if (f === 'cat' || f === 'serves' || f === 'yieldUnit') render();
    return;
  }
  // iPhone meldet jede Drehung am Datumsrad: nur speichern, nicht neu zeichnen (sonst schließt der Kalender).
  // Leeres Feld („Zurücksetzen“) löscht nichts – dafür gibt es „Datum löschen“.
  if (t.matches('[data-act="cookedDate"]') && r.v === 'edit') { if (t.value) commit({ t: 'setCooked', id: r.id, date: new Date(t.value + 'T12:00').toISOString() }, true); return; }
  if (t.matches('[data-act="photo"]') && t.files && t.files[0]) { await setPhoto(r.id, t.files[0]); return; }
  if (t.matches('[data-act="shopPhoto"]') && t.files && t.files[0]) { await setShopPhoto(r.id, +t.dataset.i, t.files[0]); return; }
  if (t.matches('[data-shop]') && r.v === 'edit') {
    const [i, k] = t.dataset.shop.split('.'), list = clone(view.recipes[r.id].shop || []); if (!list[+i]) return;
    let v = t.value.trim(); if (k === 'url' && /https?:\/\//i.test(v)) { const tt = teilText(v); v = tt.link; t.value = v; if (!list[+i].name && tt.name) list[+i].name = tt.name; }
    if (list[+i][k] === v) return; list[+i][k] = v; commit({ t: 'setRecipe', id: r.id, patch: { shop: list } }, true); return; }
  if (t.matches('.ing-q,.ing-u,.ing-n,.ing-h') && r.v === 'edit') { const box = ingBox(t), list = ingCollect(box).filter(Boolean); if (JSON.stringify(list) !== JSON.stringify(ingAlt(r.id, box))) ingSave(r.id, box, list, true); return; }
  if (t.matches('[data-act="fillFile"]') && t.files && t.files[0]) { await fillRecipe(r.id, { file: t.files[0] }); return; }
  if (t.matches('[data-act="pdfAttach"]') && t.files && t.files[0]) { await attachPdf(r.id, t.files[0]); return; }
  if (t.id === 'n-pdfraw' && t.files && t.files[0]) { const f = t.files[0], nid = uid();
    commit({ t: 'setRecipe', id: nid, patch: { kind: 'notiz', name: clean1(f.name.replace(/\.pdf$/i, '')) || 'Dokument', cat: ($('#n-cat') || {}).value || '', ingredients: [], steps: [] } }, true);
    location.hash = '#/rezept/' + encodeURIComponent(nid); await attachPdf(nid, f); return; }
  if (t.matches('.catinput')) {
    const v = t.value.trim(), c = cat(t.dataset.cat);
    if (v && c && v !== c.name) {
      const patch = { name: v };
      const icon = symName(c);
      if (icon !== c.icon && ['wohnmobil','schonkost'].includes(icon)) patch.icon = icon;
      commit({ t: 'setCat', id: c.id, patch }, true);
    }
    return;
  }
  if (t.matches('[data-act="catAdd"]')) {
    const v = t.value.trim(); if (!v) return;
    const used = new Set(view.cats.map(c => c.color));
    commit({ t: 'addCat', id: uid(), name: v, color: FARB_NAMEN.find(c => !used.has(c)) || 'grau' });
    setTimeout(() => { const n = $('[data-act="catAdd"]'); if (n) n.focus(); }, 30);
    return;
  }
  if (t.id === 'n-file' && t.files && t.files[0]) { const l = $('#n-filename'); if (l) l.textContent = t.files[0].name; return; }
  if (t.id === 'n-pdf' && t.files && t.files[0]) { importRecipe({ file: t.files[0], catId: ($('#n-cat') || {}).value || '' }); return; }
  if (t.id === 'importfile' && t.files && t.files[0]) {
    try {
      const doc = JSON.parse(await t.files[0].text());
      if (!doc || typeof doc.recipes !== 'object') throw new Error('Keine Rezepte-Sicherung');
      commit({ t: 'replaceAll', doc }); toast(`${Object.keys(doc.recipes).length} Rezepte eingespielt`);
    } catch (err) { toast('Import fehlgeschlagen: ' + err.message); }
  }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.matches('input.catinput, [data-act="catAdd"]')) { e.preventDefault(); e.target.blur(); }
  if (e.key === 'Enter' && e.target.matches('[data-act="search"]')) e.target.blur();
});
document.addEventListener('submit', async e => {
  if (!e.target.matches('[data-act="code"]')) return;
  e.preventDefault();
  const v = e.target.querySelector('input').value; if (!v.trim()) return;
  try { await finishLogin(v); toast('Mit Dropbox verbunden'); location.hash = '#/'; render(); sync(); } catch (err) { toast('Anmeldung fehlgeschlagen: ' + err.message); }
});

/* ---------- Start ---------- */
async function checkUpdate() {
  try {
    const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
    const j = await r.json();
    if (j.v > APP_VERSION && !typing() && !KI.beschaeftigt()) location.replace(location.pathname + '?u=' + j.v + location.hash);
  } catch (e) {}
}
async function boot() {
  const q = new URLSearchParams(location.search);
  if (q.get('code')) { // Rückkehr von Dropbox
    history.replaceState(null, '', location.pathname + '#/');
    try { await finishLogin(q.get('code')); toast('Mit Dropbox verbunden'); } catch (err) { toast('Anmeldung fehlgeschlagen: ' + err.message); }
  } else if (q.get('error')) {
    history.replaceState(null, '', location.pathname + '#/einstellungen'); toast('Anmeldung abgebrochen');
  } else if (q.get('u')) history.replaceState(null, '', location.pathname + location.hash);
  if (!connected()) store.status = 'off';
  persist(); view = computeView();
  if (connected()) KI.laden().then(() => { if (KI.entwurf() && !typing()) render(); });
  if (TEST) { document.title = 'Rezepte TEST'; $('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', 'Rezepte TEST'); }
  render();
  sync(); checkUpdate();
}
let lastEdit = null;
window.addEventListener('hashchange', () => {
  KI.verlassen();
  delAsk = null; catDel = null; catPick = null; bigPhoto = null; if (route().v !== 'edit') importHint = null; if (route().v !== 'new') importBusy = ''; if (route().v !== 'home') search = '';
  const r = route();
  if (lastEdit && !(r.v === 'edit' && r.id === lastEdit)) { // neues Rezept ohne Inhalt wieder verwerfen
    const x = view.recipes[lastEdit];
    if (x && !x.name && !x.ingredients.length && !x.steps.length && !x.photo && !x.notes && !x.source) commit({ t: 'delRecipe', id: lastEdit }, true);
  }
  lastEdit = r.v === 'edit' ? r.id : null;
  render();
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { sync(); checkUpdate(); if (route().v === 'cook' || KI.laeuft()) wakeLock(true); } });
window.addEventListener('online', () => sync());
setInterval(() => { if (document.visibilityState === 'visible' && connected() && !typing()) sync(); }, 20000);
boot();

/* Walze: hoch- und runterwischen blättert, ohne etwas abzuhaken */
const W_STEP = 58;
let wDrag = null, wSwallow = false, wCoast = null;
const wStep = dir => {
  const r = route(); if (r.v !== 'cook') return false;
  const run = runOf(r.id), seq = cookSeq(VAR.zeig(view.recipes[r.id]), run.tab), ci = run.cur[run.tab] || 0, j = ci + dir;
  if (j < 0 || j >= seq.length) return false;
  cookMove(r.id, j); return true;
};
const wEl = () => document.querySelector('.wheelwrap .wheel');
const wSet = (off, anim) => { const el = wEl(); if (!el) return; el.style.animation = 'none'; el.style.transition = anim ? 'transform .22s cubic-bezier(.2,.8,.3,1)' : 'none'; el.style.transform = off ? `translateY(${off}px)` : ''; };
function wMove(e) {
  const d = wDrag; if (!d) return;
  const y = e.touches[0].clientY, t = e.timeStamp;
  d.vy = (y - d.ly) / Math.max(1, t - d.lt); d.ly = y; d.lt = t;
  const dy = y - d.y; if (Math.abs(dy) > 6) d.moved = true;
  if (!d.moved) return;
  e.preventDefault();
  let off = dy - d.used;
  while (off <= -W_STEP / 2 && wStep(1)) { d.used -= W_STEP; off += W_STEP; }
  while (off >= W_STEP / 2 && wStep(-1)) { d.used += W_STEP; off -= W_STEP; }
  wSet(Math.max(-W_STEP, Math.min(W_STEP, off)) * 0.9, false);
}
function wEnd() {
  const d = wDrag; if (!d) return; wDrag = null;
  d.t.removeEventListener('touchmove', wMove); d.t.removeEventListener('touchend', wEnd); d.t.removeEventListener('touchcancel', wEnd);
  if (!d.moved) return;
  wSwallow = true; setTimeout(() => { wSwallow = false; }, 450);
  wSet(0, true);
  const v = d.vy;
  let extra = Math.abs(v) > 0.45 ? Math.min(12, Math.round((Math.abs(v) - 0.3) * 6)) : 0;
  if (!extra) return;
  const dir = v < 0 ? 1 : -1; let gap = 55;
  const tick = () => { if (!extra-- || !wStep(dir)) { wCoast = null; return; } gap *= 1.18; wCoast = setTimeout(tick, gap); };
  wCoast = setTimeout(tick, 40);
}
document.addEventListener('touchstart', e => {
  const w = e.target.closest && e.target.closest('.wheelwrap'); if (!w || e.touches.length !== 1) return;
  const card = e.target.closest('.w0'); if (card && card.scrollHeight > card.clientHeight + 2) return; // langer Schritt: Karte selbst scrollen
  if (wCoast) { clearTimeout(wCoast); wCoast = null; }
  const t = e.target, y = e.touches[0].clientY;
  wDrag = { t, y, ly: y, lt: e.timeStamp, vy: 0, used: 0, moved: false };
  t.addEventListener('touchmove', wMove, { passive: false });
  t.addEventListener('touchend', wEnd); t.addEventListener('touchcancel', wEnd);
}, { passive: true });
document.addEventListener('click', e => { if (wSwallow && e.target.closest && e.target.closest('.wheelwrap')) { e.stopPropagation(); e.preventDefault(); } }, true);

/* Karteikarten: nach links/rechts wischen = nächster/voriger Schritt; hoch/runter scrollt die Karte */
let kSwipe = null;
document.addEventListener('touchstart', e => {
  const c = e.target.closest && e.target.closest('.kwrap'); if (!c || e.touches.length !== 1) return;
  kSwipe = { x: e.touches[0].clientX, y: e.touches[0].clientY, dir: null, card: c.querySelector('.kcard') };
}, { passive: true });
document.addEventListener('touchmove', e => {
  const k = kSwipe; if (!k) return;
  const dx = e.touches[0].clientX - k.x, dy = e.touches[0].clientY - k.y;
  if (!k.dir && Math.hypot(dx, dy) > 10) k.dir = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v';
  if (k.dir === 'h' && k.card) { e.preventDefault(); k.card.style.transition = 'none'; k.card.style.transform = `translateX(${dx}px) rotate(${dx / 60}deg)`; k.dx = dx; }
}, { passive: false });
document.addEventListener('touchend', () => {
  const k = kSwipe; kSwipe = null; if (!k || k.dir !== 'h' || !k.card) return;
  const r = route(), run = runOf(r.id), seq = cookSeq(VAR.zeig(view.recipes[r.id]), 's'), ci = run.cur.s || 0;
  const to = k.dx < -60 ? ci + 1 : k.dx > 60 ? ci - 1 : ci;
  if (to !== ci && to >= 0 && to < seq.length) { cookMove(r.id, to); return; }
  k.card.style.transition = 'transform .2s ease'; k.card.style.transform = '';
});

/* Kategorien per Griff verschieben */
let catDrag = null;
document.addEventListener('pointerdown', e => {
  const h = e.target.closest('.draghandle'); if (!h) return;
  const item = h.closest('.catitem'), list = [...item.parentElement.querySelectorAll(':scope > .catitem')];
  e.preventDefault(); h.setPointerCapture(e.pointerId);
  catDrag = { item, list, h, y0: e.clientY, idx: list.indexOf(item), to: list.indexOf(item), hgt: item.getBoundingClientRect().height, tops: list.map(x => x.getBoundingClientRect().top), hs: list.map(x => x.getBoundingClientRect().height) };
  item.classList.add('dragging');
});
document.addEventListener('pointermove', e => {
  if (!catDrag) return; e.preventDefault();
  const d = catDrag, dy = e.clientY - d.y0, mid = d.tops[d.idx] + dy + d.hgt / 2;
  let to = 0; d.list.forEach((x, i) => { if (i !== d.idx && d.tops[i] + d.hs[i] / 2 < mid) to++; });
  d.to = to;
  d.item.style.transform = `translateY(${dy}px)`;
  d.list.forEach((x, i) => { if (x === d.item) return; x.style.transform = (d.idx < to && i > d.idx && i <= to) ? `translateY(${-d.hgt}px)` : (d.idx > to && i >= to && i < d.idx) ? `translateY(${d.hgt}px)` : ''; });
}, { passive: false });
function endCatDrag() {
  if (!catDrag) return; const d = catDrag; catDrag = null;
  d.list.forEach(x => { x.style.transform = ''; }); d.item.classList.remove('dragging');
  if (d.to !== d.idx) { const ids = d.list.map(x => x.dataset.id); ids.splice(d.to, 0, ids.splice(d.idx, 1)[0]); const ord = d.item.parentElement.dataset.order;
    if (ord === 'ings') { const box = d.item.parentElement, list = ingCollect(box); ingSave(route().id, box, ids.map(x => list[+x])); }
    else commit({ t: ord === 'recipes' ? 'orderRecipes' : 'orderCats', ids }); }
}
document.addEventListener('pointerup', endCatDrag); document.addEventListener('pointercancel', endCatDrag);

/* Mehrere kopierte Zeilen in eine Zutat-Zeile einfügen → werden zu einzelnen Zeilen aufgeteilt */
document.addEventListener('paste', e => {
  const t = e.target; if (!t.matches || !t.matches('.ingrow input, .ingrow textarea')) return;
  const txt = (e.clipboardData || window.clipboardData).getData('text') || '';
  if (!/\n/.test(txt.trim())) return;
  e.preventDefault();
  const r = route(); if (r.v !== 'edit') return;
  const box = ingBox(t), list = ingCollect(box), i = +t.dataset.i;
  const add = splitLines(txt);
  list.splice(i, list[i] ? 1 : 1, ...(list[i] && !t.value.trim() ? add : list[i] ? [list[i], ...add] : add));
  ingSave(r.id, box, list);
  toast(add.length + ' Zeilen übernommen');
});

/* Lebensmittel-Feld wächst mit dem Text; Enter springt zur nächsten Zeile statt Zeilenumbruch */
const growIng = el => { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; };
document.addEventListener('input', e => { if (e.target.matches && e.target.matches('.ing-n')) growIng(e.target); });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches && e.target.matches('.ing-n')) { e.preventDefault(); e.target.blur(); } });
new MutationObserver(() => document.querySelectorAll('.ing-n').forEach(x => { if (!x.dataset.g) { x.dataset.g = 1; growIng(x); } })).observe(document.body, { childList: true, subtree: true });
