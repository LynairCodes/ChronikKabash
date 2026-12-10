/* =====================================================================
   Chroniken von Kabash – Aufbauspiel-Verwaltung (DSA)
   Reines JavaScript, keine Build-Schritte. Läuft auf GitHub Pages.
   ===================================================================== */
(() => {
'use strict';

const CFG = window.KABASH_CONFIG || {};
const DEFAULT_TITLE = 'Chroniken von Kabash';
const MONTHS = ['Praios, Rondra, Efferd', 'Travia, Boron, Hesinde', 'Firun, Tsa, Phex', 'Peraine, Ingerimm, Rahja'];
const CATEGORIES = ['Produktion', 'Lager', 'Wohnen', 'Verwaltung', 'Prestige', 'Infrastruktur', 'Wehr', 'Glaube'];
const TABLES = ['game', 'resources', 'worker_categories', 'buildings', 'services', 'orders', 'journal', 'reports'];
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
     workers     Arbeitskräfte im laufenden Betrieb
     upkeep      Verbrauch pro Quartal
     production  Ertrag pro Quartal
   --------------------------------------------------------------------- */
const L = (name, o = {}) => ({ name, cost: {}, work: {}, workers: {}, upkeep: {}, production: {}, ...o });
const B = (name, category, level, levels, o = {}) => ({ id: uid(), name, category, level, levels, status: 'normal', target_level: null,
  work_left: {}, assigned: {}, paused: false, notes: '', sort: 0, ...o });

function seedData() {
  const resources = [
    { key: 'dukaten', name: 'Dukaten', unit: 'D', amount: 1000, sort: 1 },
    { key: 'holzstaemme', name: 'Holzstämme', unit: '', amount: 40, sort: 2 },
    { key: 'bretter', name: 'Bretter', unit: '', amount: 20, sort: 3 },
    { key: 'bruchstein', name: 'Bruchstein', unit: '', amount: 30, sort: 4 },
    { key: 'ziegel', name: 'Ziegelsteine', unit: '', amount: 0, sort: 5 },
  ];
  const worker_categories = [
    { key: 'landwirtschaft', name: 'Landwirtschaft', total: 40, wage: 0, sort: 1 },
    { key: 'handwerk', name: 'Handwerk und Bauwesen', total: 10, wage: 0, sort: 2 },
    { key: 'wald', name: 'Waldwirtschaft', total: 8, wage: 0, sort: 3 },
    { key: 'transport', name: 'Transport und Handel', total: 5, wage: 0, sort: 4 },
    { key: 'versorgung', name: 'Versorgung und Dienste', total: 6, wage: 0, sort: 5 },
    { key: 'verwaltung', name: 'Verwaltung und Sicherheit', total: 4, wage: 0, sort: 6 },
    { key: 'hilfs', name: 'Allgemeine Hilfsarbeiter', total: 20, wage: 0, sort: 7 },
  ];
  const buildings = [
    B('Herrenhaus Kabash', 'Prestige', 0, [
      L('Ruine'),
      L('Notdürftig instand gesetzt', { cost: { dukaten: 120, holzstaemme: 10, bretter: 20, bruchstein: 30 }, work: { handwerk: 8, hilfs: 12 }, workers: { verwaltung: 2 }, production: { dukaten: 40 } }),
      L('Herrenhaus', { cost: { dukaten: 300, bretter: 40, bruchstein: 60, ziegel: 400 }, work: { handwerk: 18, hilfs: 24 }, workers: { verwaltung: 3, versorgung: 2 }, production: { dukaten: 80 } }),
    ], { sort: 1, notes: 'Sitz der Lehnsherrin. Die Verwaltung bringt Abgaben ein.' }),
    B('Gehöft am Bach', 'Produktion', 1, [
      L('Verlassen'),
      L('Kleines Gehöft', { cost: { dukaten: 40, holzstaemme: 10, bretter: 10 }, work: { handwerk: 2, hilfs: 3 }, workers: { landwirtschaft: 10 }, production: { dukaten: 25 } }),
      L('Gutshof', { cost: { dukaten: 120, bretter: 25, bruchstein: 20 }, work: { handwerk: 6, hilfs: 10 }, workers: { landwirtschaft: 18, transport: 1 }, production: { dukaten: 55 } }),
    ], { sort: 2 }),
    B('Alter Steinbruch', 'Produktion', 0, [
      L('Verfallen'),
      L('Steinbruch', { cost: { dukaten: 50, holzstaemme: 5, bretter: 5 }, work: { handwerk: 1, hilfs: 4 }, workers: { hilfs: 6, handwerk: 1 }, production: { bruchstein: 25 } }),
      L('Großer Steinbruch', { cost: { dukaten: 110, holzstaemme: 10, bretter: 10 }, work: { handwerk: 4, hilfs: 12 }, workers: { hilfs: 10, handwerk: 2, transport: 1 }, production: { bruchstein: 55 } }),
    ], { sort: 3 }),
    B('Kornspeicher', 'Lager', 0, [
      L('Nicht gebaut'),
      L('Kornspeicher', { cost: { dukaten: 60, bretter: 30, bruchstein: 20 }, work: { handwerk: 4, hilfs: 6 } }),
    ], { sort: 4 }),
  ];
  const S = (kind, provider, name, input, output, max, sort, description = '') => ({ id: uid(), kind, provider, name, description, input, output, max_per_quarter: max, active: true, sort });
  const services = [
    S('dienst', 'Sägewerk am Fluss', 'Stämme zu Brettern schneiden', { dukaten: 2, holzstaemme: 1 }, { bretter: 3 }, 60, 1, 'Je Stamm entstehen drei Bretter.'),
    S('dienst', 'Holzhändler', 'Holzstämme kaufen', { dukaten: 3 }, { holzstaemme: 1 }, 100, 2),
    S('dienst', 'Steinmetzhütte', 'Bruchstein kaufen', { dukaten: 2 }, { bruchstein: 1 }, 100, 3),
    S('dienst', 'Ziegelbrennerei im Nachbarlehen', 'Ziegel kaufen (je 10 Stück)', { dukaten: 1 }, { ziegel: 10 }, 80, 4),
    S('verkauf', 'Holzhändler', 'Holzstämme verkaufen', { holzstaemme: 1 }, { dukaten: 2 }, 100, 11),
    S('verkauf', 'Zimmerei im Umland', 'Bretter verkaufen', { bretter: 1 }, { dukaten: 1.5 }, 80, 12),
    S('verkauf', 'Bauherren im Umland', 'Bruchstein verkaufen', { bruchstein: 1 }, { dukaten: 1 }, 100, 13),
  ];
  const game = [{ id: 1, title: DEFAULT_TITLE, year: 1020, quarter: 1, start_snapshot: {} }];
  const db = { game, resources, worker_categories, buildings, services, orders: [], journal: [], reports: [] };
  db.game[0].start_snapshot = snapshotOf(db);
  return db;
}

/* ältere Datenstände auf das aktuelle Format bringen */
function normalize(d) {
  for (const t of TABLES) d[t] = d[t] || [];
  d.resources.forEach(r => r.amount = Number(r.amount));
  d.worker_categories.forEach(c => { c.wage = Number(c.wage); c.total = Number(c.total); });
  d.buildings.forEach(b => {
    if (!Array.isArray(b.levels) || !b.levels.length) b.levels = [L('Verfallen')];
    b.levels = b.levels.map(l => ({ ...L(l.name), ...l, work: l.work || mult(l.build_workers, l.quarters || 1) }));
    b.category = b.category || '';
    b.work_left = b.work_left || {};
    b.assigned = b.assigned || {};
  });
  d.services.forEach(s => { s.kind = s.kind || 'dienst'; });
  return d;
}
const mult = (m, f) => Object.fromEntries(Object.entries(m || {}).map(([k, v]) => [k, Number(v) * f]));

/* ---------------------------------------------------------------------
   Datenspeicher: lokal (localStorage) oder Supabase
   --------------------------------------------------------------------- */
class LocalStore {
  constructor() { this.key = 'kabash-lehen-v2'; this.kind = 'local'; }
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
      if (error) throw new Error(`Tabelle „${t}“: ${error.message}`);
      out[t] = data || [];
    }
    return out.game.length ? out : null;
  }
  async upsert(table, rows) {
    if (!rows.length) return;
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

/* Arbeitskräfte-Verteilung: Bautrupps zuerst, dann Betriebe in Sortierreihenfolge */
function allocation(excludeId = null) {
  const total = Object.fromEntries(db.worker_categories.map(c => [c.key, Number(c.total)]));
  const bound = Object.fromEntries(db.worker_categories.map(c => [c.key, 0]));
  const info = {};
  const sorted = [...db.buildings].sort(bySort);
  for (const b of sorted) {
    if (b.id === excludeId || b.status !== 'im_bau') continue;
    addTo(bound, b.assigned);
    info[b.id] = { role: 'bau', need: b.assigned, ok: true };
  }
  for (const b of sorted) {
    if (b.id === excludeId || b.status === 'im_bau' || b.paused || b.level < 1) continue;
    const need = levelOf(b, b.level)?.workers || {};
    const ok = Object.entries(need).every(([k, n]) => (total[k] ?? 0) - (bound[k] ?? 0) >= Number(n));
    if (ok) addTo(bound, need);
    info[b.id] = { role: 'betrieb', need, ok };
  }
  const free = Object.fromEntries(Object.keys(total).map(k => [k, total[k] - (bound[k] ?? 0)]));
  return { total, bound, free, info };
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
  const s = $('#session');
  if (store.kind === 'local') {
    s.innerHTML = `<span class="mode local" title="Daten liegen nur in diesem Browser. Supabase in config.js eintragen.">Lokaler Demo-Modus</span>`;
  } else if (session) {
    s.innerHTML = `<span class="mode">Angemeldet: ${esc(session.user.email)}</span><button class="btn ghost" data-action="logout">Abmelden</button>`;
  } else {
    s.innerHTML = `<span class="mode">Nur Ansicht</span><button class="btn" data-action="login">Anmelden</button>`;
  }
}

function render() {
  if (!db) return;
  renderHeader();
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === currentTab));
  const views = { overview: viewOverview, buildings: viewBuildings, trade: viewTrade, reports: viewReports, admin: viewAdmin };
  $('#main').innerHTML = (views[currentTab] || viewOverview)();
}

/* ---------------------------------------------------------------------
   Übersicht
   --------------------------------------------------------------------- */
const kindLabel = k => ({ buchung: 'Buchung', bau: 'Bau', personal: 'Personal', notiz: 'Notiz' }[k] || k);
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

function viewOverview() {
  const g = game(), al = allocation(), E = canEdit();
  const res = [...db.resources].sort(bySort).map(r => `
    <div class="res"><div class="label">${esc(r.name)}</div>
    <div class="value ${r.amount < 0 ? 'neg' : ''}">${fmt(r.amount)}${r.unit ? ` <span class="small muted">${esc(r.unit)}</span>` : ''}</div></div>`).join('');

  const workers = [...db.worker_categories].sort(bySort).map(c => `
    <tr><td>${esc(c.name)}</td><td class="num">${fmt(c.total)}</td><td class="num">${fmt(al.bound[c.key])}</td>
    <td class="num ${al.free[c.key] < 0 ? 'neg' : ''}"><strong>${fmt(al.free[c.key])}</strong></td></tr>`).join('');

  const sites = db.buildings.filter(b => b.status === 'im_bau').sort(bySort).map(b => {
    const lv = levelOf(b, b.target_level) || {};
    return `<li><strong>${esc(b.name)}</strong> → ${esc(lv.name || 'Stufe ' + b.target_level)}
      <div class="small muted">Noch offen: ${mapText(b.work_left, catName)} · eingeteilt: ${isEmptyMap(b.assigned) ? '<span class="neg">niemand</span>' : mapText(b.assigned, catName)}</div></li>`;
  }).join('');

  const orders = plannedOrders().map(o => {
    const s = db.services.find(x => x.id === o.service_id);
    return `<li>${s?.kind === 'verkauf' ? 'Verkauf' : 'Auftrag'}: ${fmt(o.quantity)} × ${esc(s?.name || '?')} <span class="muted small">(${esc(s?.provider || '')})</span></li>`;
  }).join('');

  const jr = db.journal.filter(j => j.year === g.year && j.quarter === g.quarter).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  const journal = jr.map(j => `<li><span class="badge paused">${esc(kindLabel(j.kind))}</span> ${esc(j.text)}${changesText(j.changes) ? ` <span class="small muted">(${esc(changesText(j.changes))})</span>` : ''}</li>`).join('');

  const problems = Object.entries(al.info).filter(([, i]) => !i.ok).map(([id]) => db.buildings.find(b => b.id === id)?.name);

  return `
  ${store.kind === 'local' ? `<div class="notice small">Demo-Modus: Alles wird nur in diesem Browser gespeichert. Für die gemeinsame Datenbank Supabase in <code>config.js</code> eintragen (siehe Anleitung).</div>` : ''}
  <div class="grid two">
    <div class="card span">
      <div class="card-head"><h2>Schatzkammer & Lager</h2>
        ${E ? `<button class="btn" data-action="booking">Buchung / Ereignis</button>` : ''}</div>
      <div class="res-list">${res}</div>
    </div>
    <div class="card">
      <div class="card-head"><h2>Arbeitskräfte</h2>${E ? `<button class="btn" data-action="personnel">Personal ändern</button>` : ''}</div>
      <table><thead><tr><th>Bereich</th><th class="num">Gesamt</th><th class="num">Gebunden</th><th class="num">Frei</th></tr></thead><tbody>${workers}</tbody></table>
      ${problems.length ? `<p class="small neg">Unterbesetzt: ${problems.map(esc).join(', ')}</p>` : ''}
    </div>
    <div class="card">
      <h2>Dieses Quartal</h2>
      <h3>Baustellen</h3>${sites ? `<ul>${sites}</ul>` : '<p class="empty">Keine Baustellen.</p>'}
      <h3>Handel & Aufträge</h3>${orders ? `<ul>${orders}</ul>` : '<p class="empty">Nichts geplant.</p>'}
      <h3>Journal</h3>${journal ? `<ul>${journal}</ul>` : '<p class="empty">Noch keine Einträge.</p>'}
    </div>
    ${E ? `<div class="card span row">
      <div><h2 style="margin:0">Quartal abschließen</h2>
      <p class="muted small" style="margin:.2rem 0 0">Führt Aufträge aus, lässt Betriebe produzieren, verkauft Waren, zahlt Löhne, lässt die Bautrupps arbeiten und erstellt den Quartalsbericht für ${qLabel(g.year, g.quarter)}.</p></div>
      <span class="spacer"></span><button class="btn primary big" data-action="end-quarter">${qLabel(g.year, g.quarter)} abschließen</button>
    </div>` : ''}
  </div>`;
}

/* ---------------------------------------------------------------------
   Gebäude
   --------------------------------------------------------------------- */
function buildingState(b, al) {
  if (b.status === 'im_bau') return `<span class="badge build">Im Bau</span>`;
  if (b.level < 1) return `<span class="badge ruin">${esc(levelOf(b, 0)?.name || 'Verfallen')}</span>`;
  if (b.paused) return `<span class="badge paused">Stillgelegt</span>`;
  if (al.info[b.id] && !al.info[b.id].ok) return `<span class="badge warn">Unterbesetzt</span>`;
  return `<span class="badge active">In Betrieb</span>`;
}

function buildingCard(b, al, R, E) {
  const lvls = b.levels || []; const cur = lvls[b.level] || {};
  const maxLvl = lvls.length - 1;
  let body = `<dl class="kv">
    <dt>Stufe</dt><dd>${b.level} / ${maxLvl} – ${esc(cur.name || '')}</dd>`;
  if (b.level >= 1 && b.status !== 'im_bau') body += `
    ${isEmptyMap(cur.workers) ? '' : `<dt>Arbeiter</dt><dd>${mapText(cur.workers, catName)}</dd>`}
    ${isEmptyMap(cur.upkeep) ? '' : `<dt>Verbrauch</dt><dd>${mapText(cur.upkeep)} <span class="muted small">/ Quartal</span></dd>`}
    ${isEmptyMap(cur.production) ? '' : `<dt>Ertrag</dt><dd>${mapText(cur.production)} <span class="muted small">/ Quartal</span></dd>`}`;
  body += `</dl>`;

  if (b.status === 'im_bau') {
    const tl = lvls[b.target_level] || {};
    const total = sumMap(tl.work), left = sumMap(b.work_left);
    const pct = total ? Math.round((total - left) / total * 100) : 0;
    body += `<div class="next"><strong>Ausbau zu: ${esc(tl.name || 'Stufe ' + b.target_level)}</strong>
      <div class="progress"><span style="width:${pct}%"></span></div>
      <dl class="kv small">
        <dt>Noch offen</dt><dd>${mapText(b.work_left, catName)}</dd>
        <dt>Eingeteilt</dt><dd>${isEmptyMap(b.assigned) ? '<span class="neg">niemand – die Baustelle ruht</span>' : mapText(b.assigned, catName)}</dd>
        <dt>Fertig in</dt><dd>${etaText(b)}</dd>
      </dl>
      ${E ? `<button class="btn" data-action="assign" data-id="${b.id}">Bautrupp einteilen</button>` : ''}</div>`;
  } else if (b.level < maxLvl) {
    const nl = lvls[b.level + 1];
    const costOk = affordable(R, nl.cost);
    body += `<div class="next"><strong>${b.level === 0 ? 'Bau' : 'Nächste Stufe'}: ${esc(nl.name)}</strong>
      <dl class="kv small">
        <dt>Kosten</dt><dd class="${costOk ? '' : 'neg'}">${mapText(nl.cost)}</dd>
        <dt>Arbeiter</dt><dd>${mapText(nl.work, catName)}</dd>
        ${afterText(nl) ? `<dt>Danach</dt><dd>${afterText(nl)}</dd>` : ''}
      </dl>
      ${E ? `<button class="btn primary" data-action="build" data-id="${b.id}" ${costOk ? '' : 'disabled'}
        title="${costOk ? '' : 'Es fehlen: ' + esc(missing(R, nl.cost))}">${b.level === 0 ? 'Bau beginnen' : 'Ausbau beginnen'}</button>` : ''}
    </div>`;
  } else {
    body += `<div class="next small muted">Höchste Ausbaustufe erreicht.</div>`;
  }
  if (b.notes) body += `<p class="small muted"><em>${esc(b.notes)}</em></p>`;
  const actions = E ? `<div class="actions">
    ${b.level >= 1 && b.status !== 'im_bau' ? `<button class="btn" data-action="toggle-pause" data-id="${b.id}">${b.paused ? 'Wieder in Betrieb' : 'Stilllegen'}</button>` : ''}
    ${b.status === 'im_bau' ? `<button class="btn danger" data-action="cancel-build" data-id="${b.id}">Bau abbrechen</button>` : ''}
    <button class="btn ghost" data-action="edit-building" data-id="${b.id}">Bearbeiten</button></div>` : '';
  return `<div class="card"><div class="card-head"><h3>${esc(b.name)}</h3>${buildingState(b, al)}</div>${body}${actions}</div>`;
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

function viewBuildings() {
  const al = allocation(), E = canEdit(), R = amounts();
  const groups = {};
  for (const b of [...db.buildings].sort(bySort)) (groups[b.category || 'Ohne Kategorie'] ||= []).push(b);
  const order = Object.keys(groups).sort((a, b) => {
    const ia = CATEGORIES.indexOf(a), ib = CATEGORIES.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
  });
  const html = order.map(cat => `<section><h2 class="cat-head">${esc(cat)}</h2>
    <div class="grid">${groups[cat].map(b => buildingCard(b, al, R, E)).join('')}</div></section>`).join('');
  return `<div class="row" style="margin-bottom:1rem"><h2 style="margin:0">Gebäude des Lehens</h2><span class="spacer"></span>
    ${E ? `<button class="btn primary" data-action="new-building">Gebäude hinzufügen</button>` : ''}</div>
    <p class="small muted" style="margin-top:-.5rem">Bauarbeiten werden in Arbeitern gerechnet: Braucht ein Bau 10 Handwerker und du teilst 8 ein, bleiben nach dem Quartal 2 offen. Während eines Ausbaus ruht der Betrieb.</p>
    ${html || '<p class="empty">Noch keine Gebäude.</p>'}`;
}

/* ---------------------------------------------------------------------
   Handel: Verkauf & Dienstleistungen
   --------------------------------------------------------------------- */
function plannedQty(sid) { return plannedOrders().filter(o => o.service_id === sid).reduce((s, o) => s + o.quantity, 0); }

function serviceCard(s, E) {
  const g = game(), p = plannedQty(s.id), sale = s.kind === 'verkauf';
  const [res] = Object.keys(s.input || {});
  const per = sale
    ? `<dt>Preis</dt><dd><strong>${fmt(s.output?.dukaten)} Dukaten</strong> je ${esc(resName(res))}</dd><dt>Vorrat</dt><dd>${fmt(amounts()[res])}</dd>`
    : `<dt>Je Einheit</dt><dd>${mapText(s.input)} → <strong>${mapText(s.output)}</strong></dd>`;
  return `<div class="card">
    <div class="card-head"><h3>${esc(s.name)}</h3>${s.active ? '' : '<span class="badge paused">Inaktiv</span>'}</div>
    <div class="muted small">${esc(s.provider)}</div>
    ${s.description ? `<p class="small">${esc(s.description)}</p>` : ''}
    <dl class="kv small">${per}
      <dt>Höchstens</dt><dd>${s.max_per_quarter ? fmt(s.max_per_quarter) + ' pro Quartal' : 'unbegrenzt'}</dd>
      <dt>Geplant</dt><dd>${fmt(p)} in ${qLabel(g.year, g.quarter)}</dd>
    </dl>
    ${E ? `<div class="actions">${s.active ? `<button class="btn primary" data-action="order" data-id="${s.id}">${sale ? 'Verkaufen' : 'Auftrag erteilen'}</button>` : ''}
      <button class="btn ghost" data-action="${sale ? 'edit-sale' : 'edit-service'}" data-id="${s.id}">Bearbeiten</button></div>` : ''}
  </div>`;
}

function viewTrade() {
  const g = game(), E = canEdit();
  const sales = db.services.filter(s => s.kind === 'verkauf').sort(bySort).map(s => serviceCard(s, E)).join('');
  const services = db.services.filter(s => s.kind !== 'verkauf').sort(bySort).map(s => serviceCard(s, E)).join('');
  const orders = db.orders.filter(o => o.year === g.year && o.quarter === g.quarter).map(o => {
    const s = db.services.find(x => x.id === o.service_id);
    return `<tr><td>${s?.kind === 'verkauf' ? 'Verkauf' : 'Auftrag'}</td><td>${esc(s?.provider || '')}</td><td>${esc(s?.name || '(gelöscht)')}</td><td class="num">${fmt(o.quantity)}</td>
      <td>${s ? mapText(scale(s.input, o.quantity)) : ''}</td><td>${s ? mapText(scale(s.output, o.quantity)) : ''}</td>
      <td>${E ? `<button class="linkish" data-action="cancel-order" data-id="${o.id}">streichen</button>` : ''}</td></tr>`;
  }).join('');
  return `<h2>Handel</h2>
    <p class="small muted" style="margin-top:-.3rem">Alles wird beim Quartalsabschluss abgewickelt: erst Aufträge an Dienstleister, dann produzieren die Betriebe, danach wird verkauft – so lässt sich auch die Ernte des laufenden Quartals verkaufen. Reicht der Vorrat oder das Geld nicht, wird nur so viel abgewickelt wie möglich.</p>
    <section class="card"><h2>Geplant für ${qLabel(g.year, g.quarter)}</h2>
      ${orders ? `<table><thead><tr><th>Art</th><th>Partner</th><th>Leistung</th><th class="num">Menge</th><th>Gibst du</th><th>Bekommst du</th><th></th></tr></thead><tbody>${orders}</tbody></table>` : '<p class="empty">Nichts geplant.</p>'}
    </section>
    <section><div class="row"><h2 class="cat-head" style="margin:0">Verkauf von Gütern</h2><span class="spacer"></span>
      ${E ? `<button class="btn" data-action="new-sale">Abnehmer anlegen</button>` : ''}</div>
      ${sales ? `<div class="grid" style="margin-top:.6rem">${sales}</div>` : '<p class="empty">Noch keine Abnehmer.</p>'}</section>
    <section><div class="row"><h2 class="cat-head" style="margin:0">Dienstleistungen & Einkauf</h2><span class="spacer"></span>
      ${E ? `<button class="btn" data-action="new-service">Dienstleistung anlegen</button>` : ''}</div>
      ${services ? `<div class="grid" style="margin-top:.6rem">${services}</div>` : '<p class="empty">Noch keine Dienstleistungen.</p>'}</section>`;
}

/* ---------------------------------------------------------------------
   Quartalsberichte
   --------------------------------------------------------------------- */
function viewReports() {
  const reps = [...db.reports].sort((a, b) => b.year - a.year || b.quarter - a.quarter);
  if (!reps.length) return `<h2>Quartalsberichte</h2><p class="empty">Noch keine Berichte. Der erste entsteht, wenn ${qLabel(game().year, game().quarter)} abgeschlossen wird.</p>`;
  const sel = reps.find(r => r.id === openReportId) || reps[0];
  const list = reps.map(r => `<button class="btn ${r.id === sel.id ? 'primary' : 'ghost'}" data-action="open-report" data-id="${r.id}">${qLabel(r.year, r.quarter)}</button>`).join('');
  return `<div class="report-layout">
    <div class="report-list no-print">${list}</div>
    <div>${renderReport(sel)}<div class="actions no-print"><button class="btn" onclick="window.print()">Drucken / als PDF</button></div></div></div>`;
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
    <h3>Bauwesen</h3>
    ${li(d.construction, c => `<li><strong>${esc(c.name)}</strong>: ${c.done ? `fertiggestellt – jetzt <em>${esc(c.level_name)}</em>` : c.idle ? `<span class="neg">Baustelle ruhte – kein Bautrupp eingeteilt</span> (offen: ${esc(c.left_text)})` : `Bau an „${esc(c.level_name)}“ – gearbeitet haben ${esc(c.worked_text)}, noch offen: ${esc(c.left_text)}`}</li>`)}
    ${d.started?.length ? `<p class="small">Neu begonnen: ${d.started.map(esc).join(', ')}</p>` : ''}
    <h3>Erträge der Betriebe</h3>
    ${li(d.production, p => `<li><strong>${esc(p.name)}</strong> (${esc(p.level_name)}): ${p.ok ? `${esc(p.production_text)}${p.upkeep_text && p.upkeep_text !== '—' ? ` <span class="muted">bei Verbrauch von ${esc(p.upkeep_text)}</span>` : ''}` : `<span class="neg">${esc(p.reason)}</span>`}</li>`)}
    <h3>Verkäufe</h3>
    ${li(d.sales, tradeLine)}
    <h3>Aufträge an Dienstleister</h3>
    ${li(d.orders, tradeLine)}
    ${d.wages?.length ? `<h3>Löhne</h3>${li(d.wages, w => `<li>${esc(w.name)}: ${fmt(w.amount)} Dukaten</li>`)}` : ''}
    <h3>Buchungen & Ereignisse</h3>
    ${li(d.journal, j => `<li><span class="badge paused">${esc(kindLabel(j.kind))}</span> ${esc(j.text)}${j.changes_text ? ` <span class="small muted">(${esc(j.changes_text)})</span>` : ''}</li>`)}
    ${d.warnings?.length ? `<h3>Hinweise</h3><ul>${d.warnings.map(w => `<li class="neg">${esc(w)}</li>`).join('')}</ul>` : ''}
    <h3>Ressourcen</h3>
    <table><thead><tr><th>Ressource</th><th class="num">Quartalsbeginn</th><th class="num">Quartalsende</th><th class="num">Veränderung</th></tr></thead><tbody>${resRows}</tbody></table>
    <h3>Arbeitskräfte</h3>
    <table><thead><tr><th>Bereich</th><th class="num">Bestand</th><th class="num">Veränderung</th><th class="num">Eingesetzt</th><th class="num">Frei</th></tr></thead><tbody>${wRows}</tbody></table>
  </article>`;
}

/* ---------------------------------------------------------------------
   Verwaltung (Stammdaten)
   --------------------------------------------------------------------- */
function viewAdmin() {
  const E = canEdit(), g = game();
  if (!E) return `<h2>Verwaltung</h2><p class="empty">Bitte anmelden, um Stammdaten zu bearbeiten.</p>`;
  const res = [...db.resources].sort(bySort).map(r => `<tr><td>${esc(r.name)}</td><td>${esc(r.unit || '')}</td><td class="num">${fmt(r.amount)}</td>
    <td><button class="linkish" data-action="edit-resource" data-id="${esc(r.key)}">bearbeiten</button></td></tr>`).join('');
  const cats = [...db.worker_categories].sort(bySort).map(c => `<tr><td>${esc(c.name)}</td><td class="num">${fmt(c.total)}</td><td class="num">${fmt(c.wage)}</td>
    <td><button class="linkish" data-action="edit-category" data-id="${esc(c.key)}">bearbeiten</button></td></tr>`).join('');
  return `<div class="grid two">
    <section class="card"><div class="card-head"><h2>Ressourcen</h2><button class="btn" data-action="new-resource">Neu</button></div>
      <table><thead><tr><th>Name</th><th>Einheit</th><th class="num">Bestand</th><th></th></tr></thead><tbody>${res}</tbody></table>
      <p class="hint">Bestände ändern sich über Buchungen (Übersicht), damit alles im Quartalsbericht auftaucht.</p></section>
    <section class="card"><div class="card-head"><h2>Arbeitskräfte-Bereiche</h2><button class="btn" data-action="new-category">Neu</button></div>
      <table><thead><tr><th>Bereich</th><th class="num">Anzahl</th><th class="num">Lohn/Qu.</th><th></th></tr></thead><tbody>${cats}</tbody></table>
      <p class="hint">Lohn = Dukaten je Arbeitskraft und Quartal (0 = keine Lohnkosten). Die Anzahl änderst du über „Personal ändern“.</p></section>
    <section class="card"><h2>Spiel</h2>
      <dl class="kv"><dt>Titel</dt><dd>${esc(g.title)}</dd><dt>Aktuell</dt><dd>${qLabel(g.year, g.quarter)}</dd></dl>
      <div class="actions"><button class="btn" data-action="edit-game">Titel / Datum ändern</button>
      <button class="btn danger" data-action="undo-quarter" ${db.reports.length ? '' : 'disabled'}>Letzten Abschluss rückgängig</button></div></section>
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

  booking() {
    const opts = [...db.resources].sort(bySort);
    modal('Buchung / Ereignis', `
      <label>Beschreibung</label><input name="text" placeholder="z. B. Steuern der Bauern, Geschenk des Grafen, Unwetter …" required>
      <div class="form-row">${opts.map(r => `<div><label>${esc(r.name)}</label><input name="r_${esc(r.key)}" inputmode="decimal" placeholder="±0"></div>`).join('')}</div>
      <p class="hint">Positive Zahlen = Zugang, negative = Abgang. Ohne Zahlen wird nur eine Notiz ins Journal geschrieben.</p>`, {
      submitLabel: 'Verbuchen', onSubmit: async f => {
        const text = val(f, 'text'); if (!text) throw new Error('Bitte eine Beschreibung angeben.');
        const delta = {};
        for (const r of opts) { const v = num(f, 'r_' + r.key, 0); if (isNaN(v)) throw new Error(`Ungültige Zahl bei ${r.name}`); if (v) delta[r.key] = v; }
        await changeResources(delta);
        await addJournal(isEmptyMap(delta) ? 'notiz' : 'buchung', text, { resources: delta });
        toast('Verbucht.');
      } });
  },

  personnel() {
    const cats = [...db.worker_categories].sort(bySort);
    const opt = cats.map(c => `<option value="${esc(c.key)}">${esc(c.name)} (${c.total})</option>`).join('');
    modal('Personal ändern', `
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
          if (C(from).total < n) throw new Error(`${C(from).name} hat nur ${C(from).total} Arbeitskräfte.`);
          w[from] = -n; w[to] = n;
        } else if (mode === 'add') w[from] = n;
        else { if (C(from).total < n) throw new Error(`${C(from).name} hat nur ${C(from).total} Arbeitskräfte.`); w[from] = -n; }
        await put('worker_categories', Object.entries(w).map(([k, v]) => ({ ...C(k), total: C(k).total + v })));
        const res = cost ? { dukaten: -cost } : {};
        if (cost) await changeResources(res);
        const label = { move: `${n} von ${C(from).name} nach ${C(to).name} umgesetzt`, add: `${n} neue Arbeitskräfte (${C(from).name})`, remove: `${n} Arbeitskräfte verloren (${C(from).name})` }[mode];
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
    const b = db.buildings.find(x => x.id === id), nl = levelOf(b, b.level + 1);
    if (!nl) return;
    const R = amounts();
    if (!affordable(R, nl.cost)) return toast('Es fehlen: ' + missing(R, nl.cost), true);
    const free = allocation(b.id).free;
    const left = clean(nl.work);
    modal(`${b.level === 0 ? 'Bau' : 'Ausbau'}: ${b.name}`, `
      <p>Ziel: <strong>${esc(nl.name)}</strong> (Stufe ${b.level + 1})</p>
      <dl class="kv"><dt>Kosten (sofort)</dt><dd>${mapText(nl.cost)}</dd><dt>Benötigte Arbeiter</dt><dd>${mapText(nl.work, catName)}</dd></dl>
      ${isEmptyMap(left) ? '<p class="small">Keine Arbeiter nötig – wird zum Quartalsende fertig.</p>' : `<h3>Bautrupp für dieses Quartal</h3>${crewFields({}, left, free)}`}
      ${b.level >= 1 ? '<p class="small muted">Während des Ausbaus ruht der Betrieb.</p>' : ''}`, {
      submitLabel: 'Bau beginnen', onSubmit: async f => {
        const assigned = readCrew(f, left, free);
        await changeResources(scale(nl.cost, -1));
        await put('buildings', { ...b, status: 'im_bau', target_level: b.level + 1, work_left: left, assigned });
        await addJournal('bau', `Baubeginn: ${b.name} → ${nl.name}`, { resources: scale(nl.cost, -1) });
        toast('Bau begonnen.');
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
    if (!confirm(`Bau an „${b.name}“ abbrechen?\nDie Hälfte der Baukosten wird zurückerstattet (abgerundet), die geleistete Arbeit ist verloren.`)) return;
    const refund = Object.fromEntries(Object.entries(tl?.cost || {}).map(([k, v]) => [k, Math.floor(v / 2)]));
    await changeResources(refund);
    await put('buildings', { ...b, status: 'normal', target_level: null, work_left: {}, assigned: {} });
    await addJournal('bau', `Bau abgebrochen: ${b.name}`, { resources: refund });
    render();
  },

  async 'toggle-pause'(id) {
    const b = db.buildings.find(x => x.id === id);
    await put('buildings', { ...b, paused: !b.paused });
    await addJournal('notiz', `${b.name} ${b.paused ? 'wieder in Betrieb genommen' : 'stillgelegt'}`);
    render();
  },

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
  'new-service'() { serviceForm(null); },
  'edit-service'(id) { serviceForm(db.services.find(x => x.id === id)); },
  'new-sale'() { saleForm(null); },
  'edit-sale'(id) { saleForm(db.services.find(x => x.id === id)); },

  'open-report'(id) { openReportId = id; render(); },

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

/* --- Formulare --- */
function levelFieldset(l, i) {
  const R = db.resources, W = db.worker_categories;
  return `<fieldset data-level><legend data-idx></legend>
    <label>Bezeichnung</label><input data-f="name" value="${esc(l.name)}" placeholder="${i === 0 ? 'z. B. Ruine, Nicht gebaut' : 'z. B. Kornspeicher'}">
    <div data-build>
      <div class="form-row"><div><label>Baukosten</label><input data-f="cost" value="${esc(mapToInput(l.cost, R))}" placeholder="Dukaten: 60, Bretter: 30"></div>
      <div><label>Benötigte Arbeiter zum Bauen</label><input data-f="work" value="${esc(mapToInput(l.work, W))}" placeholder="Handwerk und Bauwesen: 10"></div></div>
      <div class="form-row"><div><label>Arbeiter im Betrieb</label><input data-f="workers" value="${esc(mapToInput(l.workers, W))}" placeholder="leer = keine"></div>
      <div><label>Verbrauch pro Quartal</label><input data-f="upkeep" value="${esc(mapToInput(l.upkeep, R))}" placeholder="leer = keiner"></div>
      <div><label>Ertrag pro Quartal</label><input data-f="production" value="${esc(mapToInput(l.production, R))}" placeholder="leer = keiner"></div></div>
      <p class="row" style="margin:.4rem 0 0"><button type="button" class="linkish" data-remove-level>Diese Stufe entfernen</button></p>
    </div>
  </fieldset>`;
}

function buildingForm(b) {
  const isNew = !b;
  b = b || B('', '', 0, [L('Nicht gebaut'), L('')], { sort: (Math.max(0, ...db.buildings.map(x => x.sort || 0)) + 1) });
  const cats = [...new Set([...CATEGORIES, ...db.buildings.map(x => x.category).filter(Boolean)])];
  const building = b.status === 'im_bau';
  modal(isNew ? 'Gebäude hinzufügen' : `Bearbeiten: ${b.name}`, `
    <div class="form-row"><div><label>Name</label><input name="name" value="${esc(b.name)}" placeholder="z. B. Kornspeicher am Markt" required></div>
    <div><label>Kategorie</label><input name="category" list="cat-list" value="${esc(b.category)}" placeholder="z. B. Lager"><datalist id="cat-list">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist></div>
    <div><label>Aktueller Zustand</label><select name="level" ${building ? 'disabled' : ''}></select></div></div>
    <p class="hint">Kategorie frei wählbar – Vorschläge: ${CATEGORIES.join(', ')}. Mengen als „Name: Zahl“, mehrere mit Komma. Ressourcen: ${db.resources.map(r => esc(r.name)).join(', ')}. Arbeitsbereiche: ${db.worker_categories.map(c => esc(c.name)).join(', ')}.</p>
    <div data-levels>${b.levels.map(levelFieldset).join('')}</div>
    <p class="row"><button type="button" class="btn" data-add-level>Weitere Ausbaustufe</button></p>
    <div class="form-row"><div><label>Notizen</label><input name="notes" value="${esc(b.notes || '')}"></div>
    <div style="max-width:9rem"><label>Reihenfolge</label><input name="sort" type="number" value="${b.sort ?? 0}"></div></div>
    ${isNew ? '' : `<p class="row"><button type="button" class="btn" data-dup>Duplizieren</button><span class="spacer"></span><button type="button" class="btn danger" data-del>Gebäude entfernen</button></p>`}`, {
    wide: true,
    onOpen: f => {
      const box = f.querySelector('[data-levels]');
      const sel = f.elements.level;
      const refresh = () => {
        const sets = [...box.querySelectorAll('[data-level]')];
        const prev = sel.value === '' ? b.level : Number(sel.value);
        sets.forEach((fs, i) => {
          fs.querySelector('[data-idx]').textContent = i === 0 ? 'Stufe 0 – Ausgangszustand (verfallen / nicht gebaut)' : `Stufe ${i}`;
          fs.querySelector('[data-build]').hidden = i === 0;
        });
        sel.innerHTML = sets.map((fs, i) => `<option value="${i}">${i}: ${esc(fs.querySelector('[data-f=name]').value || (i ? 'Stufe ' + i : 'Ausgangszustand'))}</option>`).join('');
        sel.value = String(Math.min(prev, sets.length - 1));
      };
      box.addEventListener('input', e => { if (e.target.matches('[data-f=name]')) refresh(); });
      f.querySelector('[data-add-level]').onclick = () => { box.insertAdjacentHTML('beforeend', levelFieldset(L(''), box.children.length)); refresh(); };
      box.addEventListener('click', e => {
        if (!e.target.matches('[data-remove-level]')) return;
        if (box.children.length <= 2) return toast('Mindestens Ausgangszustand und eine Stufe nötig.', true);
        e.target.closest('[data-level]').remove(); refresh();
      });
      f.querySelector('[data-del]')?.addEventListener('click', async () => {
        if (!confirm(`„${b.name}“ endgültig entfernen?`)) return;
        await del('buildings', b.id); $('#modal').close(); render();
      });
      f.querySelector('[data-dup]')?.addEventListener('click', () => {
        const copy = { ...JSON.parse(JSON.stringify(b)), id: uid(), name: b.name + ' (Kopie)', level: 0, status: 'normal', target_level: null, work_left: {}, assigned: {}, paused: false, sort: (b.sort || 0) + 1 };
        $('#modal').close(); buildingForm(null); fillCopy(copy);
      });
      refresh(); sel.value = String(b.level);
    },
    onSubmit: async f => {
      const name = val(f, 'name'); if (!name) throw new Error('Bitte einen Namen angeben.');
      const levels = [...f.querySelectorAll('[data-level]')].map((fs, i) => {
        const g = n => fs.querySelector(`[data-f="${n}"]`).value;
        const lname = g('name').trim() || (i === 0 ? 'Nicht gebaut' : `Stufe ${i}`);
        if (i === 0) return L(lname);
        return L(lname, {
          cost: parseMap(g('cost'), db.resources, `Stufe ${i}, Baukosten`),
          work: parseMap(g('work'), db.worker_categories, `Stufe ${i}, Arbeiter zum Bauen`),
          workers: parseMap(g('workers'), db.worker_categories, `Stufe ${i}, Arbeiter im Betrieb`),
          upkeep: parseMap(g('upkeep'), db.resources, `Stufe ${i}, Verbrauch`),
          production: parseMap(g('production'), db.resources, `Stufe ${i}, Ertrag`),
        });
      });
      if (building && b.target_level >= levels.length) throw new Error('Die Stufe, die gerade gebaut wird, kann nicht entfernt werden.');
      const row = { ...b, name, category: val(f, 'category'), notes: val(f, 'notes'), sort: Math.floor(num(f, 'sort', 0)), levels };
      if (!building) row.level = Math.min(Number(val(f, 'level')), levels.length - 1);
      await put('buildings', row);
      if (isNew) await addJournal('notiz', `Gebäude erfasst: ${name}`);
    } });
}
/* Duplikat: neues Formular mit den Werten der Vorlage befüllen */
function fillCopy(copy) {
  const f = $('#modal form');
  f.elements.name.value = copy.name; f.elements.category.value = copy.category; f.elements.notes.value = copy.notes || '';
  f.elements.sort.value = copy.sort;
  const box = f.querySelector('[data-levels]');
  box.innerHTML = copy.levels.map(levelFieldset).join('');
  box.dispatchEvent(new Event('input', { bubbles: true }));
  box.querySelector('[data-f=name]').dispatchEvent(new Event('input', { bubbles: true }));
}

function serviceForm(s) {
  const isNew = !s;
  s = s || { id: uid(), kind: 'dienst', provider: '', name: '', description: '', input: {}, output: {}, max_per_quarter: null, active: true, sort: db.services.length + 1 };
  modal(isNew ? 'Dienstleistung anlegen' : `Bearbeiten: ${s.name}`, `
    <div class="form-row"><div><label>Anbieter / Gebäude</label><input name="provider" value="${esc(s.provider)}" placeholder="z. B. Sägewerk am Fluss"></div>
    <div><label>Leistung</label><input name="name" value="${esc(s.name)}" placeholder="z. B. Stämme schneiden" required></div></div>
    <label>Beschreibung</label><input name="description" value="${esc(s.description || '')}">
    <label>Kosten je Einheit</label><input name="input" value="${esc(mapToInput(s.input, db.resources))}" placeholder="Dukaten: 2, Holzstämme: 1">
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

function saleForm(s) {
  const isNew = !s;
  const goods = [...db.resources].filter(r => r.key !== 'dukaten').sort(bySort);
  s = s || { id: uid(), kind: 'verkauf', provider: '', name: '', description: '', input: { [goods[0]?.key]: 1 }, output: { dukaten: 1 }, max_per_quarter: null, active: true, sort: 100 + db.services.length };
  const [res] = Object.keys(s.input || {});
  modal(isNew ? 'Abnehmer anlegen' : `Bearbeiten: ${s.name}`, `
    <div class="form-row"><div><label>Abnehmer</label><input name="provider" value="${esc(s.provider)}" placeholder="z. B. Händler aus Ferdok" required></div>
    <div><label>Ware</label><select name="res">${goods.map(r => `<option value="${esc(r.key)}" ${r.key === res ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></div></div>
    <div class="form-row"><div><label>Preis je Einheit (Dukaten)</label><input name="price" inputmode="decimal" value="${s.output?.dukaten ?? ''}" required></div>
    <div><label>Höchstmenge pro Quartal</label><input name="max" type="number" min="0" value="${s.max_per_quarter ?? ''}" placeholder="leer = unbegrenzt"></div>
    <div><label>Aktiv</label><select name="active"><option value="1" ${s.active ? 'selected' : ''}>Ja</option><option value="0" ${s.active ? '' : 'selected'}>Nein</option></select></div></div>
    <div class="form-row"><div><label>Bezeichnung (optional)</label><input name="name" value="${esc(s.name)}" placeholder="wird sonst automatisch gesetzt"></div>
    <div><label>Reihenfolge</label><input name="sort" type="number" value="${s.sort ?? 0}"></div></div>
    <label>Notiz</label><input name="description" value="${esc(s.description || '')}" placeholder="z. B. kauft nur im Frühjahr">
    <p class="hint">Preise kannst du jederzeit ändern, etwa bei Marktschwankungen. Für dieselbe Ware sind mehrere Abnehmer mit unterschiedlichen Preisen möglich.</p>
    ${isNew ? '' : '<p class="row"><button type="button" class="btn danger" data-del>Abnehmer löschen</button></p>'}`, {
    onOpen: f => f.querySelector('[data-del]')?.addEventListener('click', async () => {
      if (!confirm(`„${s.name}“ löschen?`)) return; await del('services', s.id); $('#modal').close(); render();
    }),
    onSubmit: async f => {
      const provider = val(f, 'provider'); if (!provider) throw new Error('Bitte den Abnehmer angeben.');
      const price = num(f, 'price', NaN); if (!(price > 0)) throw new Error('Bitte einen Preis größer als 0 angeben.');
      const r = val(f, 'res'), max = val(f, 'max');
      await put('services', { ...s, kind: 'verkauf', provider, name: val(f, 'name') || `${resName(r)} verkaufen`, description: val(f, 'description'),
        input: { [r]: 1 }, output: { dukaten: price }, max_per_quarter: max === '' || Number(max) === 0 ? null : Math.floor(Number(max)),
        active: val(f, 'active') === '1', sort: Math.floor(num(f, 'sort', 0)) });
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
    const entry = { name: s.name, provider: s.provider, quantity: o.quantity, done: n, ok: n === o.quantity, input_text: mt(input), output_text: mt(output) };
    if (n < o.quantity) entry.reason = sale ? `nur ${fmt(n)} vorrätig` : (n ? `Mittel reichten nur für ${fmt(n)}` : `nicht genug Mittel (es fehlen ${Object.entries(s.input).filter(([k, v]) => (R[k] ?? 0) < v).map(([k]) => rName(k)).join(', ')})`);
    o.status = n ? 'ausgeführt' : 'abgelehnt'; o.note = entry.reason || '';
    list.push(entry);
  };

  // 1) Dienstleistungen & Einkauf
  for (const o of mine) if (d.services.find(x => x.id === o.service_id)?.kind !== 'verkauf') settle(o, rep.orders);

  // 2) Betriebe produzieren
  const al = allocation();
  for (const b of [...d.buildings].sort(bySort)) {
    const inf = al.info[b.id]; if (!inf || inf.role !== 'betrieb') continue;
    const lv = levelOf(b, b.level) || {};
    if (isEmptyMap(lv.production) && isEmptyMap(lv.upkeep)) continue;
    const entry = { name: b.name, level_name: lv.name || '', ok: false };
    if (!inf.ok) { entry.reason = 'Unterbesetzt – keine Produktion (fehlende Arbeitskräfte)'; rep.warnings.push(`${b.name} war unterbesetzt.`); }
    else if (!affordable(R, lv.upkeep)) { entry.reason = 'Verbrauch nicht gedeckt – es fehlen ' + Object.entries(lv.upkeep).filter(([k, v]) => (R[k] ?? 0) < v).map(([k, v]) => `${fmt(v - (R[k] ?? 0))} ${rName(k)}`).join(', '); }
    else {
      addTo(R, lv.upkeep, -1); addTo(R, lv.production, 1);
      Object.assign(entry, { ok: true, production_text: mt(lv.production), upkeep_text: mt(lv.upkeep) });
    }
    rep.production.push(entry);
  }

  // 3) Verkäufe
  for (const o of mine) if (d.services.find(x => x.id === o.service_id)?.kind === 'verkauf') settle(o, rep.sales);

  // 4) Löhne
  for (const c of [...d.worker_categories].sort(bySort)) {
    const amount = Number(c.wage) * Number(c.total);
    if (amount > 0) { R.dukaten = (R.dukaten ?? 0) - amount; rep.wages.push({ name: c.name, amount }); }
  }
  if ((R.dukaten ?? 0) < 0) rep.warnings.push('Die Schatzkammer ist im Minus!');

  // 5) Bautrupps arbeiten
  const cName = k => d.worker_categories.find(c => c.key === k)?.name || k;
  const ct = m => isEmptyMap(m) ? 'nichts' : Object.entries(m).filter(([, v]) => Number(v)).map(([k, v]) => `${fmt(v)} ${cName(k)}`).join(', ');
  const buildings = d.buildings.map(b => ({ ...b, work_left: { ...b.work_left }, assigned: { ...b.assigned } }));
  for (const b of buildings.filter(b => b.status === 'im_bau').sort(bySort)) {
    const tl = levelOf(b, b.target_level) || {};
    const worked = {};
    for (const [k, a] of Object.entries(b.assigned)) {
      const done = Math.min(Number(a), Number(b.work_left[k] || 0));
      if (done > 0) { worked[k] = done; b.work_left[k] -= done; }
    }
    b.work_left = clean(b.work_left);
    if (isEmptyMap(b.work_left)) {
      rep.construction.push({ name: b.name, done: true, level_name: tl.name || 'Stufe ' + b.target_level });
      Object.assign(b, { level: b.target_level, status: 'normal', target_level: null, work_left: {}, assigned: {} });
    } else {
      // Bautrupp bleibt, aber nie mehr als noch nötig
      b.assigned = clean(Object.fromEntries(Object.entries(b.assigned).map(([k, a]) => [k, Math.min(a, b.work_left[k] || 0)])));
      rep.construction.push({ name: b.name, done: false, idle: isEmptyMap(worked), level_name: tl.name || '', worked_text: ct(worked), left_text: ct(b.work_left) });
    }
  }

  // 6) Journal, Bestände, Bericht
  rep.journal = d.journal.filter(j => j.year === Y && j.quarter === Q).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
    .map(j => ({ kind: j.kind, text: j.text, changes_text: changesText(j.changes) }));
  rep.started = d.journal.filter(j => j.year === Y && j.quarter === Q && j.kind === 'bau' && j.text.startsWith('Baubeginn')).map(j => j.text.replace('Baubeginn: ', ''));
  rep.start = g.start_snapshot && g.start_snapshot.resources ? g.start_snapshot : snapshotOf(d);
  const resources = d.resources.map(r => ({ ...r, amount: Math.round(R[r.key] * 100) / 100 }));
  rep.end = { resources: Object.fromEntries(resources.map(r => [r.key, r.amount])), workers: Object.fromEntries(d.worker_categories.map(c => [c.key, c.total])) };
  rep.bound = al.bound;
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
  openReportId = out.report.id; currentTab = 'reports';
  toast(`${qLabel(out.report.year, out.report.quarter)} abgeschlossen – willkommen in ${qLabel(out.game.year, out.game.quarter)}.`);
  render();
}

/* ---------------------------------------------------------------------
   Start
   --------------------------------------------------------------------- */
async function reload() {
  const loaded = await store.loadAll();
  if (loaded) db = normalize(loaded);
  else if (store.kind === 'local') { db = seedData(); store._save(); }
  else if (session) { const fresh = seedData(); await store.replaceAll(fresh); db = fresh; toast('Startdaten angelegt.'); }
  else {
    $('#main').innerHTML = `<div class="card"><h2>Noch keine Daten</h2><p>Die Datenbank ist leer. Bitte anmelden – beim ersten Anmelden werden die Startdaten angelegt.</p></div>`;
    $('#session').innerHTML = `<span class="mode">Nur Ansicht</span><button class="btn" data-action="login">Anmelden</button>`;
    return;
  }
  render();
}

document.addEventListener('click', async e => {
  const tab = e.target.closest('#tabs button');
  if (tab) { currentTab = tab.dataset.tab; render(); return; }
  const el = e.target.closest('[data-action]');
  if (!el || !actions[el.dataset.action]) return;
  if (el.dataset.action !== 'login' && el.dataset.action !== 'open-report' && !canEdit()) return;
  try { await actions[el.dataset.action](el.dataset.id); }
  catch (ex) { console.error(ex); toast(ex.message, true); if (store.kind === 'supabase') await reload(); }
});

async function init() {
  try {
    if (CFG.supabaseUrl && CFG.supabaseAnonKey) {
      if (!window.supabase) throw new Error('Supabase-Bibliothek konnte nicht geladen werden.');
      store = new SupabaseStore(CFG.supabaseUrl, CFG.supabaseAnonKey);
      session = (await store.sb.auth.getSession()).data.session;
      store.sb.auth.onAuthStateChange((_ev, s) => {
        const changed = !!s !== !!session; session = s;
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
