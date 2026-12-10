/* =====================================================================
   Lehen Kabash – Aufbauspiel-Verwaltung (DSA)
   Reines JavaScript, keine Build-Schritte. Läuft auf GitHub Pages.
   ===================================================================== */
(() => {
'use strict';

const CFG = window.KABASH_CONFIG || {};
const MONTHS = ['Praios – Efferd', 'Travia – Hesinde', 'Firun – Phex', 'Peraine – Rahja'];
const TABLES = ['game', 'resources', 'worker_categories', 'building_types', 'buildings', 'services', 'orders', 'journal', 'reports'];
const PK = { game: 'id', resources: 'key', worker_categories: 'key', building_types: 'key' };
const pkOf = t => PK[t] || 'id';
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now() + '-' + Math.random().toString(16).slice(2));

/* ---------------------------------------------------------------------
   Startdaten (Platzhalter – alles in „Verwaltung“ anpassbar)
   --------------------------------------------------------------------- */
const L = (name, o = {}) => ({ name, cost: {}, build_workers: {}, quarters: 1, workers: {}, upkeep: {}, production: {}, description: '', ...o });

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
  const building_types = [
    { key: 'herrenhaus', name: 'Herrenhaus', sort: 1, description: 'Sitz der Lehnsherrin. Verwaltung bringt Abgaben ein.', levels: [
      L('Ruine'),
      L('Notdürftig instand gesetzt', { cost: { dukaten: 120, holzstaemme: 10, bretter: 20, bruchstein: 30 }, build_workers: { handwerk: 4, hilfs: 6 }, quarters: 2, workers: { verwaltung: 2 }, production: { dukaten: 40 } }),
      L('Herrenhaus', { cost: { dukaten: 300, bretter: 40, bruchstein: 60, ziegel: 400 }, build_workers: { handwerk: 6, hilfs: 8 }, quarters: 3, workers: { verwaltung: 3, versorgung: 2 }, production: { dukaten: 80 } }),
    ] },
    { key: 'gehoeft', name: 'Gehöft', sort: 2, description: 'Bauernhof; Ernteüberschüsse werden verkauft.', levels: [
      L('Verlassen'),
      L('Kleines Gehöft', { cost: { dukaten: 40, holzstaemme: 10, bretter: 10 }, build_workers: { handwerk: 2, hilfs: 3 }, quarters: 1, workers: { landwirtschaft: 10 }, production: { dukaten: 25 } }),
      L('Gutshof', { cost: { dukaten: 120, bretter: 25, bruchstein: 20 }, build_workers: { handwerk: 3, hilfs: 5 }, quarters: 2, workers: { landwirtschaft: 18, transport: 1 }, production: { dukaten: 55 } }),
    ] },
    { key: 'holzfaeller', name: 'Holzfällerlager', sort: 3, description: 'Schlägt Holzstämme im Forst.', levels: [
      L('Unbebaut'),
      L('Holzfällerlager', { cost: { dukaten: 30, bretter: 5 }, build_workers: { handwerk: 1, hilfs: 3 }, quarters: 1, workers: { wald: 4 }, production: { holzstaemme: 20 } }),
      L('Holzfällerei', { cost: { dukaten: 70, bretter: 15, bruchstein: 10 }, build_workers: { handwerk: 2, hilfs: 4 }, quarters: 2, workers: { wald: 6, transport: 1 }, production: { holzstaemme: 45 } }),
    ] },
    { key: 'steinbruch', name: 'Steinbruch', sort: 4, description: 'Bricht Stein für Fundamente und Mauern.', levels: [
      L('Verfallen'),
      L('Steinbruch', { cost: { dukaten: 50, holzstaemme: 5, bretter: 5 }, build_workers: { handwerk: 1, hilfs: 4 }, quarters: 1, workers: { hilfs: 6, handwerk: 1 }, production: { bruchstein: 25 } }),
      L('Großer Steinbruch', { cost: { dukaten: 110, holzstaemme: 10, bretter: 10 }, build_workers: { handwerk: 2, hilfs: 6 }, quarters: 2, workers: { hilfs: 10, handwerk: 2, transport: 1 }, production: { bruchstein: 55 } }),
    ] },
    { key: 'saegemuehle', name: 'Sägemühle', sort: 5, description: 'Eigene Sägemühle: macht aus Stämmen Bretter.', levels: [
      L('Unbebaut'),
      L('Sägemühle', { cost: { dukaten: 90, holzstaemme: 15, bruchstein: 15 }, build_workers: { handwerk: 3, hilfs: 3 }, quarters: 2, workers: { handwerk: 2, hilfs: 1 }, upkeep: { holzstaemme: 10 }, production: { bretter: 30 } }),
    ] },
    { key: 'ziegelei', name: 'Ziegelei', sort: 6, description: 'Brennt Ziegel; verbraucht Holz als Brennstoff.', levels: [
      L('Unbebaut'),
      L('Ziegelei', { cost: { dukaten: 80, bretter: 10, bruchstein: 20 }, build_workers: { handwerk: 3, hilfs: 3 }, quarters: 2, workers: { handwerk: 2, hilfs: 3 }, upkeep: { holzstaemme: 6 }, production: { ziegel: 250 } }),
    ] },
  ];
  const buildings = [
    { id: uid(), type_key: 'herrenhaus', name: 'Herrenhaus Kabash', level: 0, status: 'normal', target_level: null, progress: 0, paused: false, notes: '', sort: 1 },
    { id: uid(), type_key: 'gehoeft', name: 'Gehöft am Bach', level: 1, status: 'normal', target_level: null, progress: 0, paused: false, notes: '', sort: 2 },
    { id: uid(), type_key: 'steinbruch', name: 'Alter Steinbruch', level: 0, status: 'normal', target_level: null, progress: 0, paused: false, notes: '', sort: 3 },
  ];
  const services = [
    { id: uid(), provider: 'Sägewerk am Fluss', name: 'Stämme zu Brettern schneiden', description: 'Je Stamm entstehen drei Bretter.', input: { dukaten: 2, holzstaemme: 1 }, output: { bretter: 3 }, max_per_quarter: 60, active: true, sort: 1 },
    { id: uid(), provider: 'Holzhändler', name: 'Holzstämme kaufen', description: '', input: { dukaten: 3 }, output: { holzstaemme: 1 }, max_per_quarter: 100, active: true, sort: 2 },
    { id: uid(), provider: 'Steinmetzhütte', name: 'Bruchstein kaufen', description: '', input: { dukaten: 2 }, output: { bruchstein: 1 }, max_per_quarter: 100, active: true, sort: 3 },
    { id: uid(), provider: 'Ziegelbrennerei im Nachbarlehen', name: 'Ziegel kaufen (je 10 Stück)', description: '', input: { dukaten: 1 }, output: { ziegel: 10 }, max_per_quarter: 80, active: true, sort: 4 },
  ];
  const game = [{ id: 1, title: 'Lehen Kabash', year: 1020, quarter: 1, start_snapshot: {} }];
  const db = { game, resources, worker_categories, building_types, buildings, services, orders: [], journal: [], reports: [] };
  db.game[0].start_snapshot = snapshotOf(db);
  return db;
}

/* ---------------------------------------------------------------------
   Datenspeicher: lokal (localStorage) oder Supabase
   --------------------------------------------------------------------- */
class LocalStore {
  constructor() { this.key = 'kabash-lehen-v1'; this.kind = 'local'; }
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
    if (!out.game.length) return null;
    // numerische Felder normalisieren
    out.resources.forEach(r => r.amount = Number(r.amount));
    out.worker_categories.forEach(c => c.wage = Number(c.wage));
    return out;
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
    // erst alles löschen (Reihenfolge egal, keine Fremdschlüssel), dann neu schreiben
    for (const t of TABLES) {
      const pk = pkOf(t);
      const { error } = await this.sb.from(t).delete().not(pk, 'is', null);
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
const typeOf = b => db.building_types.find(t => t.key === b.type_key);
const levelOf = (b, lvl) => typeOf(b)?.levels?.[lvl];
const amounts = () => Object.fromEntries(db.resources.map(r => [r.key, Number(r.amount)]));
const isEmptyMap = m => !m || !Object.values(m).some(v => Number(v));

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

function snapshotOf(d) {
  return {
    resources: Object.fromEntries(d.resources.map(r => [r.key, Number(r.amount)])),
    workers: Object.fromEntries(d.worker_categories.map(c => [c.key, Number(c.total)])),
  };
}

/* Arbeitskräfte-Verteilung: Baustellen zuerst, dann Betriebe in Sortierreihenfolge */
function allocation(excludeId = null) {
  const total = Object.fromEntries(db.worker_categories.map(c => [c.key, Number(c.total)]));
  const bound = Object.fromEntries(db.worker_categories.map(c => [c.key, 0]));
  const info = {};
  const sorted = [...db.buildings].sort(bySort);
  for (const b of sorted) {
    if (b.id === excludeId || b.status !== 'im_bau') continue;
    const need = levelOf(b, b.target_level)?.build_workers || {};
    addTo(bound, need);
    info[b.id] = { role: 'bau', need, ok: true };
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
  $('#title').textContent = g.title || 'Lehen Kabash';
  document.title = g.title || 'Lehen Kabash';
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
  const main = $('#main');
  const views = { overview: viewOverview, buildings: viewBuildings, services: viewServices, reports: viewReports, admin: viewAdmin };
  main.innerHTML = views[currentTab]();
}

/* ---------------------------------------------------------------------
   Übersicht
   --------------------------------------------------------------------- */
function viewOverview() {
  const g = game(), al = allocation(), E = canEdit();
  const res = [...db.resources].sort(bySort).map(r => `
    <div class="res"><div class="label">${esc(r.name)}</div>
    <div class="value ${r.amount < 0 ? 'neg' : ''}">${fmt(r.amount)}${r.unit ? ` <span class="small muted">${esc(r.unit)}</span>` : ''}</div></div>`).join('');

  const workers = [...db.worker_categories].sort(bySort).map(c => `
    <tr><td>${esc(c.name)}</td><td class="num">${fmt(c.total)}</td><td class="num">${fmt(al.bound[c.key])}</td>
    <td class="num ${al.free[c.key] < 0 ? 'neg' : ''}"><strong>${fmt(al.free[c.key])}</strong></td></tr>`).join('');

  const sites = db.buildings.filter(b => b.status === 'im_bau').sort(bySort).map(b => {
    const lv = levelOf(b, b.target_level) || {}; const q = lv.quarters || 1;
    return `<li><strong>${esc(b.name)}</strong> → ${esc(lv.name || 'Stufe ' + b.target_level)} <span class="muted small">(${b.progress}/${q} Quartale)</span></li>`;
  }).join('');

  const orders = db.orders.filter(o => o.year === g.year && o.quarter === g.quarter && o.status === 'geplant').map(o => {
    const s = db.services.find(x => x.id === o.service_id);
    return `<li>${fmt(o.quantity)} × ${esc(s?.name || '?')} <span class="muted small">(${esc(s?.provider || '')})</span></li>`;
  }).join('');

  const jr = db.journal.filter(j => j.year === g.year && j.quarter === g.quarter).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  const journal = jr.map(j => `<li><span class="badge paused">${esc(kindLabel(j.kind))}</span> ${esc(j.text)}${isEmptyMap(j.changes) ? '' : ` <span class="small muted">(${changesText(j.changes)})</span>`}</li>`).join('');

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
      <h3>Aufträge an Dienstleister</h3>${orders ? `<ul>${orders}</ul>` : '<p class="empty">Keine Aufträge geplant.</p>'}
      <h3>Journal</h3>${journal ? `<ul>${journal}</ul>` : '<p class="empty">Noch keine Einträge.</p>'}
    </div>
    ${E ? `<div class="card span row">
      <div><h2 style="margin:0">Quartal abschließen</h2>
      <p class="muted small" style="margin:.2rem 0 0">Führt Aufträge aus, lässt Betriebe produzieren, zahlt Löhne, treibt Baustellen voran und erstellt den Quartalsbericht für ${qLabel(g.year, g.quarter)}.</p></div>
      <span class="spacer"></span><button class="btn primary big" data-action="end-quarter">${qLabel(g.year, g.quarter)} abschließen</button>
    </div>` : ''}
  </div>`;
}
const kindLabel = k => ({ buchung: 'Buchung', bau: 'Bau', personal: 'Personal', notiz: 'Notiz' }[k] || k);
function changesText(ch) {
  const parts = [];
  if (!isEmptyMap(ch.resources)) parts.push(Object.entries(ch.resources).map(([k, v]) => `${signed(v)} ${resName(k)}`).join(', '));
  if (!isEmptyMap(ch.workers)) parts.push(Object.entries(ch.workers).map(([k, v]) => `${signed(v)} ${catName(k)}`).join(', '));
  return esc(parts.join('; '));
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

function viewBuildings() {
  const al = allocation(), E = canEdit(), R = amounts();
  const cards = [...db.buildings].sort(bySort).map(b => {
    const t = typeOf(b); const lvls = t?.levels || []; const cur = lvls[b.level] || {};
    const maxLvl = lvls.length - 1;
    let body = `<dl class="kv">
      <dt>Art</dt><dd>${esc(t?.name || b.type_key)}</dd>
      <dt>Stufe</dt><dd>${b.level} / ${maxLvl} – ${esc(cur.name || '')}</dd>`;
    if (b.level >= 1 && b.status !== 'im_bau') body += `
      <dt>Arbeiter</dt><dd>${mapText(cur.workers, catName)}</dd>
      <dt>Verbrauch</dt><dd>${mapText(cur.upkeep)} <span class="muted small">/ Quartal</span></dd>
      <dt>Ertrag</dt><dd>${mapText(cur.production)} <span class="muted small">/ Quartal</span></dd>`;
    body += `</dl>`;

    if (b.status === 'im_bau') {
      const tl = lvls[b.target_level] || {}; const q = tl.quarters || 1;
      body += `<div class="next"><strong>Ausbau zu: ${esc(tl.name || 'Stufe ' + b.target_level)}</strong>
        <div class="progress"><span style="width:${Math.min(100, b.progress / q * 100)}%"></span></div>
        <div class="small muted">${b.progress} von ${q} Quartal(en) · bindet ${mapText(tl.build_workers, catName)}</div></div>`;
    } else if (b.level < maxLvl) {
      const nl = lvls[b.level + 1];
      const freeHere = allocation(b.id).free;
      const workersOk = Object.entries(nl.build_workers || {}).every(([k, n]) => (freeHere[k] ?? 0) >= n);
      const costOk = affordable(R, nl.cost);
      body += `<div class="next"><strong>${b.level === 0 ? 'Wiederaufbau' : 'Nächste Stufe'}: ${esc(nl.name)}</strong>
        <dl class="kv small">
          <dt>Kosten</dt><dd class="${costOk ? '' : 'neg'}">${mapText(nl.cost)}</dd>
          <dt>Bautrupp</dt><dd class="${workersOk ? '' : 'neg'}">${mapText(nl.build_workers, catName)}</dd>
          <dt>Dauer</dt><dd>${nl.quarters || 1} Quartal(e)</dd>
          <dt>Danach</dt><dd>${mapText(nl.production)}${isEmptyMap(nl.upkeep) ? '' : ' · verbraucht ' + mapText(nl.upkeep)}</dd>
        </dl>
        ${E ? `<button class="btn primary" data-action="build" data-id="${b.id}" ${costOk && workersOk ? '' : 'disabled'}
          title="${costOk ? (workersOk ? '' : 'Nicht genug freie Arbeitskräfte') : 'Es fehlen: ' + esc(missing(R, nl.cost))}">${b.level === 0 ? 'Wiederaufbau beginnen' : 'Ausbau beginnen'}</button>` : ''}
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
  }).join('');
  return `<div class="row" style="margin-bottom:1rem"><h2 style="margin:0">Gebäude des Lehens</h2><span class="spacer"></span>
    ${E ? `<button class="btn primary" data-action="new-building">Gebäude hinzufügen</button>` : ''}</div>
    <p class="small muted" style="margin-top:-.5rem">Während eines Ausbaus ruht der Betrieb. Arbeitskräfte werden zuerst an Baustellen, dann an Betriebe in der angezeigten Reihenfolge verteilt.</p>
    ${cards ? `<div class="grid">${cards}</div>` : '<p class="empty">Noch keine Gebäude.</p>'}`;
}

/* ---------------------------------------------------------------------
   Dienstleistungen
   --------------------------------------------------------------------- */
function viewServices() {
  const g = game(), E = canEdit();
  const planned = sid => db.orders.filter(o => o.service_id === sid && o.year === g.year && o.quarter === g.quarter && o.status === 'geplant').reduce((s, o) => s + o.quantity, 0);
  const rows = [...db.services].sort(bySort).map(s => {
    const p = planned(s.id);
    return `<div class="card">
      <div class="card-head"><h3>${esc(s.name)}</h3>${s.active ? '' : '<span class="badge paused">Inaktiv</span>'}</div>
      <div class="muted small">${esc(s.provider)}</div>
      ${s.description ? `<p class="small">${esc(s.description)}</p>` : ''}
      <dl class="kv small">
        <dt>Je Einheit</dt><dd>${mapText(s.input)} → <strong>${mapText(s.output)}</strong></dd>
        <dt>Höchstens</dt><dd>${s.max_per_quarter ? fmt(s.max_per_quarter) + ' pro Quartal' : 'unbegrenzt'}</dd>
        <dt>Geplant</dt><dd>${fmt(p)} in ${qLabel(g.year, g.quarter)}</dd>
      </dl>
      ${E ? `<div class="actions">${s.active ? `<button class="btn primary" data-action="order" data-id="${s.id}">Auftrag erteilen</button>` : ''}
        <button class="btn ghost" data-action="edit-service" data-id="${s.id}">Bearbeiten</button></div>` : ''}
    </div>`;
  }).join('');
  const orders = db.orders.filter(o => o.year === g.year && o.quarter === g.quarter).map(o => {
    const s = db.services.find(x => x.id === o.service_id);
    return `<tr><td>${esc(s?.provider || '')}</td><td>${esc(s?.name || '(gelöscht)')}</td><td class="num">${fmt(o.quantity)}</td>
      <td>${s ? mapText(scale(s.input, o.quantity)) : ''}</td><td>${s ? mapText(scale(s.output, o.quantity)) : ''}</td>
      <td>${E ? `<button class="linkish" data-action="cancel-order" data-id="${o.id}">streichen</button>` : ''}</td></tr>`;
  }).join('');
  return `<div class="row" style="margin-bottom:1rem"><h2 style="margin:0">Dienstleistungen & Handel</h2><span class="spacer"></span>
    ${E ? `<button class="btn primary" data-action="new-service">Dienstleistung anlegen</button>` : ''}</div>
    <p class="small muted" style="margin-top:-.5rem">Aufträge werden beim Quartalsabschluss ausgeführt und bezahlt – in der Reihenfolge, in der sie erteilt wurden. Reichen die Mittel nicht, wird der Auftrag abgelehnt.</p>
    <section class="card" style="margin-bottom:1rem"><h2>Aufträge für ${qLabel(g.year, g.quarter)}</h2>
      ${orders ? `<table><thead><tr><th>Anbieter</th><th>Leistung</th><th class="num">Menge</th><th>Kosten</th><th>Ertrag</th><th></th></tr></thead><tbody>${orders}</tbody></table>` : '<p class="empty">Keine Aufträge.</p>'}
    </section>
    ${rows ? `<div class="grid">${rows}</div>` : '<p class="empty">Noch keine Dienstleistungen.</p>'}`;
}

/* ---------------------------------------------------------------------
   Quartalsberichte
   --------------------------------------------------------------------- */
function viewReports() {
  const reps = [...db.reports].sort((a, b) => b.year - a.year || b.quarter - a.quarter);
  if (!reps.length) return `<h2>Quartalsberichte</h2><p class="empty">Noch keine Berichte. Der erste entsteht, wenn ${qLabel(game().year, game().quarter)} abgeschlossen wird.</p>`;
  const sel = reps.find(r => r.id === openReportId) || reps[0];
  const list = reps.map(r => `<button class="btn ${r.id === sel.id ? 'primary' : 'ghost'}" data-action="open-report" data-id="${r.id}">${qLabel(r.year, r.quarter)}</button>`).join('');
  return `<div class="grid" style="grid-template-columns: 180px 1fr; align-items:start">
    <div class="report-list no-print" style="display:flex;flex-direction:column;gap:.35rem">${list}</div>
    <div>${renderReport(sel)}<div class="actions no-print"><button class="btn" onclick="window.print()">Drucken / als PDF</button></div></div></div>`;
}

function renderReport(r) {
  const d = r.data || {};
  const keys = [...new Set([...Object.keys(d.start?.resources || {}), ...Object.keys(d.end?.resources || {})])];
  const resRows = keys.map(k => {
    const a = d.start?.resources?.[k] ?? 0, b = d.end?.resources?.[k] ?? 0, diff = b - a;
    return `<tr><td>${esc(d.names?.resources?.[k] || resName(k))}</td><td class="num">${fmt(a)}</td><td class="num">${fmt(b)}</td>
      <td class="num ${diff > 0 ? 'pos' : diff < 0 ? 'neg' : ''}">${diff ? signed(diff) : '±0'}</td></tr>`;
  }).join('');
  const wk = Object.keys(d.end?.workers || {});
  const wRows = wk.map(k => {
    const a = d.start?.workers?.[k] ?? 0, b = d.end?.workers?.[k] ?? 0, diff = b - a;
    return `<tr><td>${esc(d.names?.workers?.[k] || catName(k))}</td><td class="num">${fmt(b)}</td><td class="num ${diff > 0 ? 'pos' : diff < 0 ? 'neg' : ''}">${diff ? signed(diff) : '±0'}</td>
      <td class="num">${fmt(d.bound?.[k] ?? 0)}</td><td class="num">${fmt((b) - (d.bound?.[k] ?? 0))}</td></tr>`;
  }).join('');
  const li = (arr, f) => arr?.length ? `<ul>${arr.map(f).join('')}</ul>` : '<p class="empty">—</p>';
  return `<article class="report">
    <h2>Quartalsbericht ${qLabel(r.year, r.quarter)}</h2>
    <div class="sub">${esc(d.title || 'Lehen Kabash')} · ${MONTHS[r.quarter - 1]}</div>
    <h3>Bauwesen</h3>
    ${li(d.construction, c => `<li><strong>${esc(c.name)}</strong>: ${c.done ? `fertiggestellt – jetzt <em>${esc(c.level_name)}</em>` : `Bau an „${esc(c.level_name)}“ geht voran (${c.progress}/${c.quarters} Quartale)`}</li>`)}
    ${d.started?.length ? `<p class="small">Neu begonnen: ${d.started.map(esc).join(', ')}</p>` : ''}
    <h3>Erträge der Betriebe</h3>
    ${li(d.production, p => `<li><strong>${esc(p.name)}</strong> (${esc(p.level_name)}): ${p.ok ? `${esc(p.production_text)}${p.upkeep_text && p.upkeep_text !== '—' ? ` <span class="muted">bei Verbrauch von ${esc(p.upkeep_text)}</span>` : ''}` : `<span class="neg">${esc(p.reason)}</span>`}</li>`)}
    <h3>Aufträge an Dienstleister</h3>
    ${li(d.orders, o => `<li>${fmt(o.quantity)} × ${esc(o.name)} (${esc(o.provider)}): ${o.ok ? `${esc(o.output_text)} für ${esc(o.input_text)}` : `<span class="neg">abgelehnt – ${esc(o.reason)}</span>`}</li>`)}
    ${d.wages?.length ? `<h3>Löhne</h3>${li(d.wages, w => `<li>${esc(w.name)}: ${fmt(w.amount)} Dukaten</li>`)}` : ''}
    <h3>Buchungen & Ereignisse</h3>
    ${li(d.journal, j => `<li><span class="badge paused">${esc(kindLabel(j.kind))}</span> ${esc(j.text)}${j.changes_text ? ` <span class="small muted">(${esc(j.changes_text)})</span>` : ''}</li>`)}
    ${d.warnings?.length ? `<h3>Hinweise</h3><ul>${d.warnings.map(w => `<li class="neg">${esc(w)}</li>`).join('')}</ul>` : ''}
    <h3>Ressourcen</h3>
    <table><thead><tr><th>Ressource</th><th class="num">Quartalsbeginn</th><th class="num">Quartalsende</th><th class="num">Veränderung</th></tr></thead><tbody>${resRows}</tbody></table>
    <h3>Arbeitskräfte</h3>
    <table><thead><tr><th>Bereich</th><th class="num">Bestand</th><th class="num">Veränderung</th><th class="num">Gebunden</th><th class="num">Frei</th></tr></thead><tbody>${wRows}</tbody></table>
  </article>`;
}

/* ---------------------------------------------------------------------
   Verwaltung (Stammdaten)
   --------------------------------------------------------------------- */
function viewAdmin() {
  const E = canEdit(), g = game();
  if (!E) return `<h2>Verwaltung</h2><p class="empty">Bitte anmelden, um Stammdaten zu bearbeiten.</p>`;
  const res = [...db.resources].sort(bySort).map(r => `<tr><td>${esc(r.name)}</td><td class="muted small">${esc(r.key)}</td><td>${esc(r.unit || '')}</td><td class="num">${fmt(r.amount)}</td>
    <td><button class="linkish" data-action="edit-resource" data-id="${esc(r.key)}">bearbeiten</button></td></tr>`).join('');
  const cats = [...db.worker_categories].sort(bySort).map(c => `<tr><td>${esc(c.name)}</td><td class="muted small">${esc(c.key)}</td><td class="num">${fmt(c.total)}</td><td class="num">${fmt(c.wage)}</td>
    <td><button class="linkish" data-action="edit-category" data-id="${esc(c.key)}">bearbeiten</button></td></tr>`).join('');
  const types = [...db.building_types].sort(bySort).map(t => `<tr><td>${esc(t.name)}</td><td class="muted small">${esc(t.key)}</td>
    <td>${(t.levels || []).map((l, i) => `${i}: ${esc(l.name)}`).join(' · ')}</td>
    <td><button class="linkish" data-action="edit-type" data-id="${esc(t.key)}">bearbeiten</button></td></tr>`).join('');
  return `<div class="grid two">
    <section class="card"><div class="card-head"><h2>Ressourcen</h2><button class="btn" data-action="new-resource">Neu</button></div>
      <table><thead><tr><th>Name</th><th>Schlüssel</th><th>Einheit</th><th class="num">Bestand</th><th></th></tr></thead><tbody>${res}</tbody></table>
      <p class="hint">Bestände ändern sich über Buchungen (Übersicht), damit alles im Quartalsbericht auftaucht.</p></section>
    <section class="card"><div class="card-head"><h2>Arbeitskräfte-Bereiche</h2><button class="btn" data-action="new-category">Neu</button></div>
      <table><thead><tr><th>Bereich</th><th>Schlüssel</th><th class="num">Anzahl</th><th class="num">Lohn/Qu.</th><th></th></tr></thead><tbody>${cats}</tbody></table>
      <p class="hint">Lohn = Dukaten je Arbeitskraft und Quartal (0 = keine Lohnkosten). Anzahl ändern über „Personal ändern“.</p></section>
    <section class="card span"><div class="card-head"><h2>Gebäudearten & Ausbaustufen</h2><button class="btn" data-action="new-type">Neue Gebäudeart</button></div>
      <table><thead><tr><th>Gebäudeart</th><th>Schlüssel</th><th>Stufen</th><th></th></tr></thead><tbody>${types}</tbody></table></section>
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
      onOpen: f => { const upd = () => f.querySelector('[data-to]').hidden = f.elements.mode.value !== 'move'; f.elements.mode.onchange = upd; f.elements.from.value = 'hilfs'; upd(); },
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
    if (!confirm(`${qLabel(g.year, g.quarter)} wirklich abschließen?\n\nAufträge werden ausgeführt, Betriebe produzieren, Baustellen schreiten voran und der Quartalsbericht wird erstellt.`)) return;
    await endQuarter();
  },

  build(id) {
    const b = db.buildings.find(x => x.id === id), nl = levelOf(b, b.level + 1);
    if (!nl) return;
    const R = amounts();
    if (!affordable(R, nl.cost)) return toast('Es fehlen: ' + missing(R, nl.cost), true);
    const free = allocation(b.id).free;
    const short = Object.entries(nl.build_workers || {}).filter(([k, n]) => (free[k] ?? 0) < n);
    if (short.length) return toast('Nicht genug freie Arbeitskräfte: ' + short.map(([k, n]) => `${n - (free[k] ?? 0)} ${catName(k)}`).join(', '), true);
    modal(`${b.level === 0 ? 'Wiederaufbau' : 'Ausbau'}: ${b.name}`, `
      <p>Ziel: <strong>${esc(nl.name)}</strong> (Stufe ${b.level + 1})</p>
      <dl class="kv"><dt>Kosten (sofort)</dt><dd>${mapText(nl.cost)}</dd><dt>Bautrupp</dt><dd>${mapText(nl.build_workers, catName)}</dd>
      <dt>Dauer</dt><dd>${nl.quarters || 1} Quartal(e) – fertig zum Abschluss von ${qLabel(...futureQ(game(), (nl.quarters || 1) - 1))}</dd></dl>
      ${b.level >= 1 ? '<p class="small muted">Während des Ausbaus ruht der Betrieb.</p>' : ''}`, {
      submitLabel: 'Bau beginnen', onSubmit: async () => {
        await changeResources(scale(nl.cost, -1));
        await put('buildings', { ...b, status: 'im_bau', target_level: b.level + 1, progress: 0 });
        await addJournal('bau', `Baubeginn: ${b.name} → ${nl.name}`, { resources: scale(nl.cost, -1) });
        toast('Bau begonnen.');
      } });
  },

  async 'cancel-build'(id) {
    const b = db.buildings.find(x => x.id === id), tl = levelOf(b, b.target_level);
    if (!confirm(`Bau an „${b.name}“ abbrechen?\nDie Hälfte der Baukosten wird zurückerstattet (abgerundet).`)) return;
    const refund = Object.fromEntries(Object.entries(tl?.cost || {}).map(([k, v]) => [k, Math.floor(v / 2)]));
    await changeResources(refund);
    await put('buildings', { ...b, status: 'normal', target_level: null, progress: 0 });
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
    const s = db.services.find(x => x.id === id), g = game();
    const already = db.orders.filter(o => o.service_id === id && o.year === g.year && o.quarter === g.quarter && o.status === 'geplant').reduce((a, o) => a + o.quantity, 0);
    const left = s.max_per_quarter ? s.max_per_quarter - already : null;
    modal(`Auftrag: ${s.name}`, `<p class="muted">${esc(s.provider)} · je Einheit ${mapText(s.input)} → ${mapText(s.output)}</p>
      <label>Menge</label><input name="q" type="number" min="1" ${left != null ? `max="${left}"` : ''} value="1">
      ${left != null ? `<p class="hint">Noch ${fmt(left)} in diesem Quartal möglich.</p>` : ''}
      <p class="small" data-sum></p>`, {
      submitLabel: 'Auftrag erteilen',
      onOpen: f => { const upd = () => { const q = Math.max(0, num(f, 'q')); f.querySelector('[data-sum]').textContent = `Gesamt: ${mapText(scale(s.input, q))} → ${mapText(scale(s.output, q))}`; }; f.elements.q.oninput = upd; upd(); },
      onSubmit: async f => {
        const q = Math.floor(num(f, 'q'));
        if (!(q > 0)) throw new Error('Menge muss größer als 0 sein.');
        if (left != null && q > left) throw new Error(`Höchstens ${left} möglich.`);
        await put('orders', { id: uid(), year: g.year, quarter: g.quarter, service_id: s.id, quantity: q, status: 'geplant', note: '', created_at: new Date().toISOString() });
        toast('Auftrag erteilt – wird zum Quartalsende ausgeführt.');
      } });
  },
  async 'cancel-order'(id) { await del('orders', id); render(); },
  'new-service'() { serviceForm(null); },
  'edit-service'(id) { serviceForm(db.services.find(x => x.id === id)); },

  'open-report'(id) { openReportId = id; render(); },

  'new-resource'() { resourceForm(null); },
  'edit-resource'(k) { resourceForm(db.resources.find(x => x.key === k)); },
  'new-category'() { categoryForm(null); },
  'edit-category'(k) { categoryForm(db.worker_categories.find(x => x.key === k)); },
  'new-type'() { typeForm(null); },
  'edit-type'(k) { typeForm(db.building_types.find(x => x.key === k)); },

  'edit-game'() {
    const g = game();
    modal('Spiel', `<label>Titel</label><input name="title" value="${esc(g.title)}">
      <div class="form-row"><div><label>Jahr (BF)</label><input name="year" type="number" value="${g.year}"></div>
      <div><label>Quartal</label><select name="quarter">${[1, 2, 3, 4].map(q => `<option ${q === g.quarter ? 'selected' : ''}>${q}</option>`).join('')}</select></div></div>
      <p class="hint">Datum nur zur Korrektur ändern – normalerweise rückt es durch den Quartalsabschluss vor.</p>`, {
      onSubmit: async f => { await put('game', { ...g, title: val(f, 'title') || 'Lehen Kabash', year: Math.floor(num(f, 'year', g.year)), quarter: Number(val(f, 'quarter')) }); } });
  },

  async 'undo-quarter'() {
    const last = [...db.reports].sort((a, b) => b.year - a.year || b.quarter - a.quarter)[0];
    if (!last?.data?.undo) return toast('Für diesen Bericht ist kein Rückgängig-Stand gespeichert.', true);
    if (!confirm(`Abschluss von ${qLabel(last.year, last.quarter)} rückgängig machen?\nAlle Änderungen seit dem Abschluss gehen verloren.`)) return;
    const u = last.data.undo;
    // Zustand vor dem Abschluss wiederherstellen
    const after = { year: game().year, quarter: game().quarter };
    await put('resources', u.resources);
    await put('worker_categories', u.worker_categories);
    const keepIds = new Set(u.buildings.map(b => b.id));
    await del('buildings', db.buildings.filter(b => !keepIds.has(b.id)).map(b => b.id));
    await put('buildings', u.buildings);
    await put('orders', u.orders);
    await del('orders', db.orders.filter(o => o.year === after.year && o.quarter === after.quarter).map(o => o.id));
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
        const clean = Object.fromEntries(TABLES.map(t => [t, data[t] || []]));
        await store.replaceAll(clean); db = clean; if (store.kind === 'local') store._save();
        toast('Sicherung eingespielt.');
      } });
  },
  async reset() {
    if (!confirm('Wirklich ALLE Daten löschen und mit den Startdaten neu beginnen?')) return;
    const fresh = seedData(); db = fresh; await store.replaceAll(fresh); render(); toast('Neu begonnen.');
  },
};

function futureQ(g, add) { let y = g.year, q = g.quarter + add; while (q > 4) { q -= 4; y++; } return [y, q]; }

/* --- Formulare für Stammdaten --- */
function buildingForm(b) {
  const types = [...db.building_types].sort(bySort);
  const isNew = !b;
  b = b || { id: uid(), type_key: types[0]?.key, name: '', level: 0, status: 'normal', target_level: null, progress: 0, paused: false, notes: '', sort: db.buildings.length + 1 };
  const levelOpts = tk => (db.building_types.find(t => t.key === tk)?.levels || []).map((l, i) => `<option value="${i}" ${i === b.level ? 'selected' : ''}>${i}: ${esc(l.name)}</option>`).join('');
  modal(isNew ? 'Gebäude hinzufügen' : `Bearbeiten: ${b.name}`, `
    <label>Name</label><input name="name" value="${esc(b.name)}" placeholder="z. B. Mühle am Kabashbach" required>
    <div class="form-row"><div><label>Gebäudeart</label><select name="type" ${b.status === 'im_bau' ? 'disabled' : ''}>${types.map(t => `<option value="${esc(t.key)}" ${t.key === b.type_key ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></div>
    <div><label>Aktueller Zustand (Stufe)</label><select name="level" ${b.status === 'im_bau' ? 'disabled' : ''}>${levelOpts(b.type_key)}</select></div>
    <div><label>Reihenfolge</label><input name="sort" type="number" value="${b.sort ?? 0}"></div></div>
    ${isNew ? '<p class="hint">Stufe 0 = verfallen bzw. unbebaut. Ein bereits bestehendes, (teilweise) intaktes Gebäude direkt mit der passenden Stufe anlegen.</p>' : ''}
    ${b.status === 'im_bau' ? `<label>Bauquartale bereits erledigt</label><input name="progress" type="number" min="0" value="${b.progress}">` : ''}
    <label>Notizen</label><textarea name="notes">${esc(b.notes || '')}</textarea>
    ${isNew ? '' : '<p class="row"><button type="button" class="btn danger" data-del>Gebäude entfernen</button></p>'}`, {
    onOpen: f => {
      f.elements.type.onchange = () => { b.level = 0; f.elements.level.innerHTML = levelOpts(f.elements.type.value); };
      f.querySelector('[data-del]')?.addEventListener('click', async () => {
        if (!confirm(`„${b.name}“ endgültig entfernen?`)) return;
        await del('buildings', b.id); $('#modal').close(); render();
      });
    },
    onSubmit: async f => {
      const name = val(f, 'name'); if (!name) throw new Error('Bitte einen Namen angeben.');
      const row = { ...b, name, notes: val(f, 'notes'), sort: Math.floor(num(f, 'sort', 0)) };
      if (b.status !== 'im_bau') { row.type_key = val(f, 'type'); row.level = Number(val(f, 'level')); }
      else row.progress = Math.max(0, Math.floor(num(f, 'progress', b.progress)));
      await put('buildings', row);
      if (isNew) await addJournal('notiz', `Gebäude erfasst: ${name}`);
    } });
}

function serviceForm(s) {
  const isNew = !s;
  s = s || { id: uid(), provider: '', name: '', description: '', input: {}, output: {}, max_per_quarter: null, active: true, sort: db.services.length + 1 };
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
      await put('services', { ...s, provider: val(f, 'provider'), name, description: val(f, 'description'),
        input: parseMap(val(f, 'input'), db.resources, 'Ressource'), output: parseMap(val(f, 'output'), db.resources, 'Ressource'),
        max_per_quarter: max === '' || Number(max) === 0 ? null : Math.floor(Number(max)), active: val(f, 'active') === '1', sort: Math.floor(num(f, 'sort', 0)) });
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

function levelFieldset(l, i) {
  const R = db.resources, W = db.worker_categories;
  return `<fieldset data-level><legend>Stufe <span data-idx>${i}</span></legend>
    <div class="form-row"><div><label>Bezeichnung</label><input data-f="name" value="${esc(l.name)}" placeholder="${i === 0 ? 'z. B. Ruine' : 'z. B. Kleine Mühle'}"></div>
    <div data-build><label>Bauzeit (Quartale)</label><input data-f="quarters" type="number" min="1" value="${l.quarters || 1}"></div></div>
    <div data-build><label>Baukosten</label><input data-f="cost" value="${esc(mapToInput(l.cost, R))}" placeholder="Dukaten: 50, Bretter: 10"></div>
    <div data-build><label>Bautrupp (gebunden während des Baus)</label><input data-f="build_workers" value="${esc(mapToInput(l.build_workers, W))}" placeholder="Handwerk und Bauwesen: 2, Allgemeine Hilfsarbeiter: 3"></div>
    <div data-build><label>Arbeitskräfte im Betrieb</label><input data-f="workers" value="${esc(mapToInput(l.workers, W))}"></div>
    <div class="form-row" data-build><div><label>Verbrauch pro Quartal</label><input data-f="upkeep" value="${esc(mapToInput(l.upkeep, R))}"></div>
    <div><label>Ertrag pro Quartal</label><input data-f="production" value="${esc(mapToInput(l.production, R))}"></div></div>
    <p class="row"><button type="button" class="linkish" data-remove-level>Stufe entfernen</button></p>
  </fieldset>`;
}

function typeForm(t) {
  const isNew = !t;
  t = t || { key: '', name: '', description: '', levels: [L('Unbebaut'), L('Stufe 1')], sort: db.building_types.length + 1 };
  const used = !isNew && db.buildings.some(b => b.type_key === t.key);
  modal(isNew ? 'Neue Gebäudeart' : `Gebäudeart: ${t.name}`, `
    <div class="form-row"><div><label>Name</label><input name="name" value="${esc(t.name)}" required></div>
    <div><label>Reihenfolge</label><input name="sort" type="number" value="${t.sort ?? 0}"></div></div>
    <label>Beschreibung</label><input name="description" value="${esc(t.description || '')}">
    <p class="hint">Mengenangaben als „Name: Zahl“, mehrere mit Komma getrennt. Ressourcen: ${db.resources.map(r => esc(r.name)).join(', ')}. Arbeitsbereiche: ${db.worker_categories.map(c => esc(c.name)).join(', ')}.</p>
    <div data-levels>${t.levels.map(levelFieldset).join('')}</div>
    <p class="row"><button type="button" class="btn" data-add-level>Ausbaustufe hinzufügen</button><span class="spacer"></span>
    ${isNew ? '' : `<button type="button" class="btn danger" data-del ${used ? 'disabled title="Wird noch von Gebäuden verwendet"' : ''}>Gebäudeart löschen</button>`}</p>`, {
    wide: true,
    onOpen: f => {
      const box = f.querySelector('[data-levels]');
      const renumber = () => box.querySelectorAll('[data-level]').forEach((fs, i) => {
        fs.querySelector('[data-idx]').textContent = i + (i === 0 ? ' (Ausgangszustand: verfallen / unbebaut)' : '');
        fs.querySelectorAll('[data-build]').forEach(el => el.hidden = i === 0);
      });
      f.querySelector('[data-add-level]').onclick = () => { box.insertAdjacentHTML('beforeend', levelFieldset(L(''), box.children.length)); renumber(); };
      box.addEventListener('click', e => {
        if (!e.target.matches('[data-remove-level]')) return;
        if (box.children.length <= 2) return toast('Mindestens Stufe 0 und eine Ausbaustufe nötig.', true);
        e.target.closest('[data-level]').remove(); renumber();
      });
      f.querySelector('[data-del]')?.addEventListener('click', async () => {
        if (!confirm(`Gebäudeart „${t.name}“ löschen?`)) return; await del('building_types', t.key); $('#modal').close(); render();
      });
      renumber();
    },
    onSubmit: async f => {
      const name = val(f, 'name'); if (!name) throw new Error('Name fehlt.');
      const key = isNew ? slug(name) : t.key;
      if (isNew && db.building_types.some(x => x.key === key)) throw new Error('Diese Gebäudeart gibt es schon.');
      const levels = [...f.querySelectorAll('[data-level]')].map((fs, i) => {
        const g = n => fs.querySelector(`[data-f="${n}"]`).value;
        const lname = g('name').trim() || (i === 0 ? 'Verfallen' : `Stufe ${i}`);
        if (i === 0) return L(lname);
        return L(lname, {
          quarters: Math.max(1, Math.floor(Number(g('quarters')) || 1)),
          cost: parseMap(g('cost'), db.resources, `Stufe ${i}, Baukosten`),
          build_workers: parseMap(g('build_workers'), db.worker_categories, `Stufe ${i}, Bautrupp`),
          workers: parseMap(g('workers'), db.worker_categories, `Stufe ${i}, Betrieb`),
          upkeep: parseMap(g('upkeep'), db.resources, `Stufe ${i}, Verbrauch`),
          production: parseMap(g('production'), db.resources, `Stufe ${i}, Ertrag`),
        });
      });
      if (!isNew) {
        const tooHigh = db.buildings.filter(b => b.type_key === key && Math.max(b.level, b.target_level ?? 0) >= levels.length);
        if (tooHigh.length) throw new Error(`Diese Gebäude stehen schon auf einer höheren Stufe: ${tooHigh.map(b => b.name).join(', ')}`);
      }
      await put('building_types', { ...t, key, name, description: val(f, 'description'), sort: Math.floor(num(f, 'sort', 0)), levels });
    } });
}

/* ---------------------------------------------------------------------
   Quartalsabschluss
   --------------------------------------------------------------------- */
function computeQuarterEnd(d) {
  // arbeitet auf einer Kopie und liefert neue Zeilen + Bericht zurück
  const g = d.game[0], Y = g.year, Q = g.quarter;
  const R = Object.fromEntries(d.resources.map(r => [r.key, Number(r.amount)]));
  const rName = k => d.resources.find(r => r.key === k)?.name || k;
  const mt = m => isEmptyMap(m) ? '—' : Object.entries(m).filter(([, v]) => Number(v)).map(([k, v]) => `${fmt(v)} ${rName(k)}`).join(', ');
  const rep = { title: g.title, orders: [], production: [], wages: [], construction: [], started: [], journal: [], warnings: [] };

  // 1) Aufträge an Dienstleister
  const orders = d.orders.map(o => ({ ...o }));
  for (const o of orders.filter(o => o.year === Y && o.quarter === Q && o.status === 'geplant').sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))) {
    const s = d.services.find(x => x.id === o.service_id);
    if (!s) { o.status = 'abgelehnt'; o.note = 'Dienstleistung existiert nicht mehr'; rep.orders.push({ name: '(gelöscht)', provider: '', quantity: o.quantity, ok: false, reason: o.note }); continue; }
    const input = scale(s.input, o.quantity), output = scale(s.output, o.quantity);
    if (affordable(R, input)) {
      addTo(R, input, -1); addTo(R, output, 1); o.status = 'ausgeführt';
      rep.orders.push({ name: s.name, provider: s.provider, quantity: o.quantity, ok: true, input_text: mt(input), output_text: mt(output) });
    } else {
      o.status = 'abgelehnt'; o.note = 'Nicht genug Mittel: es fehlen ' + Object.entries(input).filter(([k, v]) => (R[k] ?? 0) < v).map(([k, v]) => `${fmt(v - (R[k] ?? 0))} ${rName(k)}`).join(', ');
      rep.orders.push({ name: s.name, provider: s.provider, quantity: o.quantity, ok: false, reason: o.note });
    }
  }

  // 2) Betriebe produzieren
  const al = allocation();
  const sorted = [...d.buildings].sort(bySort);
  for (const b of sorted) {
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

  // 3) Löhne
  for (const c of [...d.worker_categories].sort(bySort)) {
    const amount = Number(c.wage) * Number(c.total);
    if (amount > 0) { R.dukaten = (R.dukaten ?? 0) - amount; rep.wages.push({ name: c.name, amount }); }
  }
  if ((R.dukaten ?? 0) < 0) rep.warnings.push('Die Schatzkammer ist im Minus!');

  // 4) Baustellen
  const buildings = d.buildings.map(b => ({ ...b }));
  for (const b of buildings.filter(b => b.status === 'im_bau').sort(bySort)) {
    const tl = levelOf(b, b.target_level) || {}; const q = tl.quarters || 1;
    b.progress += 1;
    if (b.progress >= q) {
      rep.construction.push({ name: b.name, done: true, level_name: tl.name || 'Stufe ' + b.target_level });
      Object.assign(b, { level: b.target_level, status: 'normal', target_level: null, progress: 0 });
    } else rep.construction.push({ name: b.name, done: false, level_name: tl.name || '', progress: b.progress, quarters: q });
  }

  // 5) Journal & Bestände
  rep.journal = d.journal.filter(j => j.year === Y && j.quarter === Q).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
    .map(j => ({ kind: j.kind, text: j.text, changes_text: isEmptyMap(j.changes?.resources) && isEmptyMap(j.changes?.workers) ? '' : changesText(j.changes).replace(/&amp;/g, '&') }));
  rep.started = d.journal.filter(j => j.year === Y && j.quarter === Q && j.kind === 'bau' && j.text.startsWith('Baubeginn')).map(j => j.text.replace('Baubeginn: ', ''));
  rep.start = g.start_snapshot && g.start_snapshot.resources ? g.start_snapshot : snapshotOf(d);
  const resources = d.resources.map(r => ({ ...r, amount: Math.round(R[r.key] * 100) / 100 }));
  rep.end = { resources: Object.fromEntries(resources.map(r => [r.key, r.amount])), workers: Object.fromEntries(d.worker_categories.map(c => [c.key, c.total])) };
  rep.bound = al.bound;
  rep.names = { resources: Object.fromEntries(d.resources.map(r => [r.key, r.name])), workers: Object.fromEntries(d.worker_categories.map(c => [c.key, c.name])) };
  // Stand vor dem Abschluss für „Rückgängig“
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
  db = await store.loadAll();
  if (!db) {
    if (store.kind === 'local') { db = seedData(); store._save(); }
    else if (session) { const fresh = seedData(); await store.replaceAll(fresh); db = fresh; toast('Startdaten angelegt.'); }
    else { $('#main').innerHTML = `<div class="card"><h2>Noch keine Daten</h2><p>Die Datenbank ist leer. Bitte anmelden – beim ersten Anmelden werden die Startdaten angelegt.</p></div>`; renderHeaderMinimal(); return; }
  }
  render();
}
function renderHeaderMinimal() {
  $('#session').innerHTML = `<span class="mode">Nur Ansicht</span><button class="btn" data-action="login">Anmelden</button>`;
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
