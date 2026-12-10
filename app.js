/* Finanze – app/sito. Dati: Apps Script (foglio DB_Operazioni + BigQuery). */
'use strict';

/* ======================= Utilità ======================= */
const $ = id => document.getElementById(id);
const MESI = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic'];
const MESI_LUNGHI = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];
// 09/12/2026: nell'app Tauri i dati non stanno in localStorage ma nell'archivio cifrato, aperto da archivio.js
// prima di questo file; qui restano in memoria e ogni modifica viene risalvata (cifrata) poco dopo.
// Solo tema e palette restano in localStorage: servono prima dello sblocco per non avere il lampo di colore.
const NELL_APP = !!window.__TAURI__;
const invoke = NELL_APP ? window.__TAURI__.core.invoke : null;
const memoria = window.archivioDati || {};
let salvaTimer = null;
function salvaArchivio(subito) {
  if (!window.archivioAperto) return Promise.resolve(); // prima della password l'archivio non esiste ancora
  clearTimeout(salvaTimer);
  const salva = () => invoke('archivio_salva', { dati: JSON.stringify(memoria) }).catch(e => toast('Dati non salvati sul dispositivo: ' + e, true));
  if (subito) return salva();
  salvaTimer = setTimeout(salva, 300);
  return Promise.resolve();
}
const inArchivio = k => NELL_APP && k !== 'theme' && k !== 'palette';
const store = {
  get(k, def) {
    if (inArchivio(k)) { try { return memoria[k] === undefined ? def : JSON.parse(memoria[k]); } catch (e) { return def; } }
    try { const v = localStorage.getItem('fin_' + k); return v === null ? def : JSON.parse(v); } catch (e) { return def; }
  },
  // 08/12/2026: se la memoria è piena libero le copie che si possono riscaricare e riprovo; se perfino la
  // coda offline o l'accesso non si salvano, lo dico invece di perdere i dati in silenzio
  set(k, v) {
    const testo = JSON.stringify(v);
    if (inArchivio(k)) { memoria[k] = testo; salvaArchivio(); return true; }
    try { localStorage.setItem('fin_' + k, testo); return true; } catch (e) { /* memoria piena */ }
    ['an', 'rend', 'st1', 'st2', 'stats', 'cat', 'cc', 'gc'].forEach(c => { if (c !== k) try { localStorage.removeItem('fin_' + c); } catch (e) {} });
    try { localStorage.setItem('fin_' + k, testo); return true; } catch (e) {
      if (['queue', 'auth', 'tok', 'cfg', 'impDraft'].indexOf(k) >= 0 && typeof toast === 'function')
        toast('Memoria del telefono piena: non riesco a salvare ' + (k === 'queue' ? 'le operazioni in attesa' : 'i dati') + '. Libera spazio o invia subito con la rete.', true);
      return false;
    }
  },
  del(k) {
    if (inArchivio(k)) { delete memoria[k]; salvaArchivio(); return; }
    try { localStorage.removeItem('fin_' + k); } catch (e) {}
  }
};
const fmtEur = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' });
const fmtEur0 = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const eur = n => fmtEur.format(n || 0);
const eur0 = n => fmtEur0.format(Math.round(n || 0));
const eurShort = n => {
  const a = Math.abs(n);
  if (a >= 1e6) return (n / 1e6).toLocaleString('it-IT', { maximumFractionDigits: 1 }) + ' M€';
  if (a >= 1e3) return (n / 1e3).toLocaleString('it-IT', { maximumFractionDigits: 1 }) + ' k€';
  return Math.round(n) + ' €';
};
const pct = (n, d = 0) => (n > 0 ? '+' : '') + n.toLocaleString('it-IT', { maximumFractionDigits: d, minimumFractionDigits: d }) + '%';
const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '') + fmtEur0.format(Math.abs(Math.round(n)));
function iso(d) { const z = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()); }
function parseAmount(s) {
  s = String(s).replace(/[\s€+-]/g, '');
  if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
  if (!s) return NaN;
  const n = Number(s);
  return isFinite(n) ? Math.round(Math.abs(n) * 100) / 100 : NaN;
}
function el(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const k in attrs || {}) {
    if (k === 'class') e.className = attrs[k];
    else if (k === 'style') e.style.cssText = attrs[k];
    else if (k.startsWith('on')) e[k] = attrs[k];
    else if (attrs[k] !== undefined && attrs[k] !== null) e.setAttribute(k, attrs[k]);
  }
  kids.flat().forEach(c => { if (c !== null && c !== undefined && c !== false) e.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c); });
  return e;
}
function fill(node, kids) { node.replaceChildren(...kids.filter(Boolean)); animaDopo(node); }
function chip(text, on, onclick, cls) { return el('button', { type: 'button', class: 'chip' + (cls ? ' ' + cls : '') + (on ? ' on' : ''), onclick }, text); }
function toast(msg, err) {
  const t = $('toast');
  t.textContent = msg;
  t.className = 'toast show' + (err ? ' err' : '');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { t.className = 'toast' + (err ? ' err' : ''); }, err ? 5000 : 2600);
}
const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/* ======================= MOVIMENTO (10/12/2026) =======================
   Animazioni del documento "Animazioni per Finanze": numeri che contano quando cambiano, barre e grafici che si
   riempiono la prima volta che compaiono, ingresso delle schermate. Il resto è CSS (ds/moto.css).
   Con "Riduci movimento" i numeri compaiono già al valore finale e restano solo dissolvenze brevi. */
const rmq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
const moto = () => !(rmq && rmq.matches) && !document.hidden;
const numeriVisti = {}, entrateViste = new Map(); // chiave → quando è comparsa la prima volta
// un numero grande (Home, Patrimonio, Finanziamenti…): se cambia davvero conta dal valore di prima al nuovo in 600 ms
function numeroConta(chiave, valore, formato) {
  const s = el('span', { 'data-conta': chiave }, formato(valore));
  s._conta = { valore, formato };
  return s;
}
function contaNumero(n, da, a, formato) {
  const t0 = performance.now(), dur = 600, curva = x => 1 - Math.pow(1 - x, 3);
  n.textContent = formato(da);
  const passo = t => {
    if (!n.isConnected) return;
    const x = Math.min(1, (t - t0) / dur);
    n.textContent = formato(x < 1 ? da + (a - da) * curva(x) : a);
    if (x < 1) requestAnimationFrame(passo);
  };
  requestAnimationFrame(passo);
}
// riempimento di una barra in percentuale; oltre il tetto la parte in più è rossa e arriva per ultima
function barraSpan(pct) {
  const s = el('span', { style: 'width:' + Math.min(100, Math.max(0, pct)).toFixed(1) + '%' });
  if (pct > 100) { s.className = 'oltre'; s.style.setProperty('--tetto', (10000 / pct).toFixed(1) + '%'); }
  return s;
}
// dopo ogni fill() della pagina visibile: numeri cambiati, barre e grafici alla prima apparizione nella visita
function animaDopo(node) {
  const vista = node.closest && node.closest('.view');
  if (!vista || vista.classList.contains('hidden')) return;
  etichettaChiudi(vista);
  node.querySelectorAll('[data-conta]').forEach(n => {
    const c = n._conta; if (!c) return;
    const prima = numeriVisti[n.dataset.conta]; numeriVisti[n.dataset.conta] = c.valore;
    if (prima !== undefined && Math.abs(prima - c.valore) >= 0.5 && moto()) contaNumero(n, prima, c.valore, c.formato);
  });
  // ridisegnata mentre l'animazione è ancora in corso (i dati arrivano subito dopo), la riprende da dov'era
  const nuovo = (n, sel) => {
    const k = vista.id + ':' + sel + ':' + Array.prototype.indexOf.call(vista.querySelectorAll(sel), n), ora = performance.now();
    if (!entrateViste.has(k)) entrateViste.set(k, ora);
    const passato = ora - entrateViste.get(k);
    if (passato > 450 || !moto()) return false;
    if (passato > 0) n.style.animationDelay = -Math.round(passato) + 'ms';
    return true;
  };
  const nuova = node.querySelector('[data-nuova]');
  if (nuova && S.voceNuova) { // ridisegnata durante l'animazione, la riprende da dov'era
    const n = S.voceNuova, ora = performance.now(); if (!n.mostrata) n.mostrata = ora;
    if (ora - n.mostrata > 0) nuova.style.animationDelay = -Math.round(ora - n.mostrata) + 'ms';
    nuova.classList.add('voce--entra');
  }
  node.querySelectorAll('.barra>span').forEach(n => { if (nuovo(n, '.barra>span')) n.classList.add('barra-entra'); });
  node.querySelectorAll('.grafico').forEach(g => {
    if (!nuovo(g, '.grafico')) return;
    g.classList.add('grafico--entra');
    if (g.style.animationDelay) g.querySelectorAll('*').forEach(x => { x.style.animationDelay = g.style.animationDelay; });
    g.querySelectorAll('polyline[fill="none"]:not([stroke-dasharray])').forEach(p => { p.setAttribute('pathLength', '1'); p.classList.add('disegna'); });
  });
}
// nel primo popup il tasto in alto a sinistra chiude (la X la disegna ds/moto.css): lo dico anche a chi usa il lettore di schermo
function etichettaChiudi(vista) {
  const b = vista.querySelector('.intestazione>.tasto-tondo:first-child, .foglio-testa>.tasto-tondo:first-child');
  if (b && b.getAttribute('aria-label') === (vista.dataset.primo ? 'Indietro' : 'Chiudi')) b.setAttribute('aria-label', vista.dataset.primo ? 'Chiudi' : 'Indietro');
}
// entrando in una vista se ne dimentica la visita precedente: barre e grafici si animano di nuovo
function nuovaVisita(sezione) { const p = 'v-' + sezione + ':'; entrateViste.forEach((_, k) => { if (k.indexOf(p) === 0) entrateViste.delete(k); }); }
// ingresso di una schermata: 'avanti' da destra, 'indietro' da sinistra, 'scheda' in dissolvenza, 'sale' dal basso
function entraVista(sez, tipo) {
  if (!tipo || document.hidden) return;
  if (!moto()) tipo = 'scheda'; // con "Riduci movimento" solo una breve dissolvenza
  sez.classList.remove('entra-avanti', 'entra-indietro', 'entra-scheda', 'entra-sale'); void sez.offsetWidth;
  sez.classList.add('entra-' + tipo);
  const via = e => { if (e.target !== sez) return; sez.classList.remove('entra-' + tipo); sez.removeEventListener('animationend', via); };
  sez.addEventListener('animationend', via);
}
// chiudendo un popup (o il pannello) su schermo largo: una copia resta un attimo e sfuma, insieme al velo
function esceFoglio() {
  const f = document.querySelector('section.view.foglio:not(.hidden)'), velo = $('foglioVelo');
  if (!f || !moto()) return;
  const copia = f.cloneNode(true), cv = velo.cloneNode(false), alto = f.scrollTop;
  copia.classList.remove('foglio--resta'); copia.classList.add('foglio--esce'); copia.setAttribute('aria-hidden', 'true'); copia.removeAttribute('role'); copia.inert = true;
  cv.className = 'foglio-velo foglio--esce'; cv.removeAttribute('id');
  f.parentNode.appendChild(cv); f.parentNode.appendChild(copia); copia.scrollTop = alto; // in fondo: gli id restano quelli dell'originale
  setTimeout(() => { copia.remove(); cv.remove(); }, 260);
}
// salvataggio riuscito: il pulsante diventa una spunta verde per un momento
function spuntaSalvato(b, ms) {
  if (!b) return Promise.resolve();
  b.classList.add('bottone--fatto'); b.setAttribute('aria-label', 'Salvata');
  b.replaceChildren(svgIco('<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" pathLength="24"/></svg>'));
  return new Promise(ok => setTimeout(ok, moto() ? ms : 0));
}
// la riga appena salvata (o ripristinata con Annulla) apre lo spazio in cima alla lista
// (la riga viene solo segnata: l'animazione parte, una volta, quando la lista è davvero sullo schermo, vedi animaDopo)
function voceNuova(r) {
  const n = S.voceNuova;
  if (!n || Date.now() - n.t > 4000 || (n.mostrata && performance.now() - n.mostrata > 240) || !moto()) return false;
  return n.chiave ? chiaveOp(r) === n.chiave : (r.desc || '') === (n.desc || '') && Math.abs(r.importo - n.importo) < 0.001;
}
// silhouette delle tessere al posto dello spinner mentre i dati arrivano
function sagome(n) {
  return el('div', { class: 'sagome', role: 'status', 'aria-busy': 'true', 'aria-label': 'Caricamento' }, Array.from({ length: n || 3 }, () => el('div', { class: 'sagoma' }, el('i'), el('i'), el('i'))));
}

/* ======================= API ======================= */
class NetError extends Error {}
async function api(action, extra) {
  const s = store.get('cfg', null);
  if (!s) throw new Error('App non collegata');
  if (s.url === 'demo' && window.DEMO) { const r = await DEMO.risposta(action, extra); setNet(true, true); return r; } // 10/12/2026: modalità prova (demo.js)
  if (!navigator.onLine) { setNet(false); throw new NetError('Nessuna connessione'); } // inutile aspettare
  // tempo massimo: oltre, la rete viene considerata assente (le operazioni finiscono nella coda offline)
  const ms = /^import/.test(action) ? 150000 : 60000;
  const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), ms);
  let res, j;
  try {
    try {
      res = await fetch(s.url, {
        method: 'POST', signal: ctrl.signal,
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(Object.assign({ key: s.key, token: store.get('tok', null), action }, extra || {}))
      });
    } catch (e) { setNet(false); throw new NetError(e.name === 'AbortError' ? 'La rete non risponde' : 'Nessuna connessione'); }
    if (!res.ok) throw new Error('Errore server (' + res.status + ')');
    try { j = await res.json(); } catch (e) {
      if (e.name === 'AbortError') { setNet(false); throw new NetError('La rete non risponde'); }
      throw new Error('Risposta non valida: controlla l\'URL e che l\'App web sia pubblicata con accesso "Chiunque"');
    }
  } finally { clearTimeout(timer); }
  setNet(true, !!j.ok); // il server ha risposto: online; sync riuscita solo se la risposta è valida
  if (!j.ok && /^SESSIONE/.test(j.error || '')) { sessioneScaduta(j.error); throw new Error(j.error.replace(/^SESSIONE:\s*/, '')); } // accesso (08/12/2026)
  if (!j.ok) throw new Error(j.error || 'Errore');
  return j;
}

/* Stato connessione (menu laterale, sotto Impostazioni) */
let netOnline = navigator.onLine;
function setNet(online, sync) {
  netOnline = online;
  if (sync) store.set('lastSync', Date.now());
  renderNet();
}
function fmtDataOra(ts) {
  const d = new Date(ts), z = n => String(n).padStart(2, '0');
  return z(d.getDate()) + '/' + z(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + z(d.getHours()) + ':' + z(d.getMinutes());
}
// 10/12/2026: "aggiornato 2 min fa" accanto al tasto Aggiorna, in tutte le pagine
function quandoFa(ts) {
  const m = Math.floor((Date.now() - ts) / 60e3);
  if (m < 1) return 'adesso'; if (m < 60) return m + ' min fa';
  const h = Math.floor(m / 60); if (h < 24) return h + (h === 1 ? ' ora fa' : ' ore fa');
  const g = Math.floor(h / 24); return g === 1 ? 'ieri' : g + ' giorni fa';
}
function renderAggiornato() {
  const x = document.getElementById('aggiornato'); if (!x) return;
  const on = netOnline && navigator.onLine, last = store.get('lastSync', null), carica = $('btnRefresh') && $('btnRefresh').classList.contains('spin');
  x.textContent = carica ? 'aggiorno…' : (on ? '' : 'offline · ') + (last ? quandoFa(last) : 'mai aggiornato');
  x.classList.toggle('aggiornato--off', !on);
  x.title = last ? 'Ultimo aggiornamento: ' + fmtDataOra(last) : '';
}
{ const t = setInterval(renderAggiornato, 30e3); if (t && t.unref) t.unref(); } // unref: nelle prove (node) non tiene vivo il processo
function renderNet() {
  renderAggiornato();
  const box = document.getElementById('netStatus');
  if (!box) return;
  const on = netOnline && navigator.onLine, last = store.get('lastSync', null);
  fill(box, [
    el('span', { class: 'st ' + (on ? 'on' : 'off') }, el('i'), on ? 'ONLINE' : 'OFFLINE'),
    el('div', null, 'Ultima sync: ' + (last ? fmtDataOra(last) : 'mai'))
  ]);
}
window.addEventListener('online', () => { netOnline = true; renderNet(); api('ping').catch(() => {}); });
window.addEventListener('offline', () => setNet(false));

/* ======================= Stato ======================= */
const S = {
  cfg: store.get('init', null),       // conti, categorie, frequenti, suggestions, recent
  stats: store.get('stats', null),    // aggregati, patrimonio, fonte, avvisi
  view: 'home', // 09/12/2026: l'app si apre sulla Home del design scuro caldo
  meseK: null,  // capitolo (mese) mostrato in Il mese; null = l'ultimo mese concluso
  form: { sign: -1, signTouched: false, conto: null, cat: null, padre: null, busy: false },
  excl: store.get('excl', ['Investimenti', 'FIX', 'Trasferimenti']),
  andPeriod: store.get('andPeriod', 'last12'),
  andCat: null,
  cmp: store.get('cmp', null),
  cmpType: 'uscite', cmpLevel: 'padre',
  patRange: store.get('patRange', 24),
  charts: {}
};
let padreOf = {};
// 07/12/2026: i giroconti (Trasferimenti) sono esclusi dai totali anche sui dispositivi che avevano già salvato le esclusioni
if (!store.get('exclTrasf', false)) {
  if (S.excl.indexOf('Trasferimenti') < 0) { S.excl = S.excl.concat('Trasferimenti'); store.set('excl', S.excl); }
  store.set('exclTrasf', true);
}

/* ======================= Avvio & setup ======================= */
function showSetup(editing) {
  if ($('pwdForm').parentNode !== $('accBox')) $('accBox').appendChild($('pwdForm'));
  $('app').classList.add('hidden');
  $('setup').classList.remove('hidden');
  const c = store.get('cfg', null);
  $('cfgUrl').value = c ? c.url : '';
  $('cfgKey').value = c ? c.key : '';
  $('cfgCancel').classList.toggle('hidden', !editing);
  $('setupTitle').textContent = editing ? 'Impostazioni' : 'Collega il tuo foglio';
  // 09/12/2026: primo avvio guidato in 4 passi (collega, password, impronta, aspetto)
  if (!editing) S.onb = true;
  $('setupOnb').classList.toggle('hidden', editing);
  $('setup').classList.toggle('setup--onb', !editing);
  if (!editing && window.Icone) $('setupIcona').innerHTML = Icone.strumento('foglio', 56);
  document.querySelectorAll('#setup .setup-theme:not(#accBox):not(#bkBox)').forEach(x => x.classList.toggle('hidden', !editing));
  $('cfgSave').textContent = editing ? 'Collega' : 'Avanti';
  $('setupBack').classList.toggle('hidden', !editing);
  $('cfgProva').classList.toggle('hidden', !!editing || !window.DEMO);
  if (editing && !setupInStoria) { history.pushState({ impostazioni: true }, ''); setupInStoria = true; }
  $('cfgMsg').textContent = editing ? 'Puoi cambiare indirizzo o chiave. Per scollegare questo dispositivo, svuota i campi e premi Collega.' : '';
  $('bkBox').classList.toggle('hidden', !editing);
  $('accBox').classList.toggle('hidden', !editing);
  if (editing) renderAccesso();
  if (editing) caricaBackup();
}

/* ---- Backup (07/12/2026) ---- */
const GIORNI_IT = { MONDAY: 'lunedì', TUESDAY: 'martedì', WEDNESDAY: 'mercoledì', THURSDAY: 'giovedì', FRIDAY: 'venerdì', SATURDAY: 'sabato', SUNDAY: 'domenica' };
function renderBackup(b, msg) {
  const box = $('bkStato');
  if (!b) { fill(box, [el('div', { class: 'note' }, msg || 'Caricamento…')]); return; }
  const u = b.ultimo;
  const riga = (k, ...v) => el('div', { class: 'riga' }, el('span', { class: 'k' }, k), el('span', null, ...v));
  fill(box, [
    riga('Automatico', b.automatico ? el('span', { class: 'ok' }, 'attivo') : el('span', { class: 'no' }, 'non attivo'),
      b.automatico ? ' · ogni ' + (GIORNI_IT[b.giorno] || b.giorno) + ' alle ' + b.ora + ':00' : ' · eseguire attivaBackupSettimanale() nell\'editor dello script'),
    riga('Ultimo backup', u ? fmtDataOra(Date.parse(u.quando)) + ' · ' + u.salvati.length + ' file · ' + u.origine : 'mai'),
    b.daTenere ? riga('Conservati', 'gli ultimi ' + b.daTenere + ' (i più vecchi vanno nel cestino di Drive)') : null,
    u && u.errori && u.errori.length ? el('div', { class: 'err' }, '⚠ Non salvati: ' + u.errori.join(' · ')) : null
  ]);
  $('bkCartella').href = b.cartella;
}
async function caricaBackup() {
  renderBackup(null);
  try { renderBackup(await api('backupInfo')); }
  catch (e) {
    renderBackup(null, e instanceof NetError ? 'Sei offline: lo stato del backup non è disponibile.' :
      /sconosciuta|unknown|non valida/i.test(e.message) ? 'Aggiorna Code.gs per usare il backup.' : 'Errore: ' + e.message);
  }
}
$('bkOra').onclick = async () => {
  const b = $('bkOra'); b.disabled = true; b.textContent = 'Backup in corso…';
  try {
    const r = await api('backupOra'); renderBackup(r);
    toast(r.appena.errori.length ? 'Backup fatto, ma con ' + r.appena.errori.length + ' file non salvati' : 'Backup fatto: ' + r.appena.salvati.length + ' file in ' + r.appena.nomeCartella, !!r.appena.errori.length);
  } catch (e) { toast((e instanceof NetError ? 'Sei offline: ' : 'Errore: ') + e.message, true); }
  finally { b.disabled = false; b.textContent = 'Fai un backup ora'; }
};
// Chiudere Impostazioni: freccia Indietro, "Torna all'app", tasto indietro del telefono/browser o Esc
let setupInStoria = false;
function closeSetup() {
  if ($('setup').classList.contains('hidden') || !store.get('cfg', null)) return;
  $('setup').classList.add('hidden'); $('app').classList.remove('hidden');
  if (['and', 'cmp', 'pat'].indexOf(S.view) >= 0) renderStatsViews();
}
function tornaIndietro() { if (setupInStoria) history.back(); else closeSetup(); }
$('cfgCancel').onclick = tornaIndietro;
$('setupBack').onclick = tornaIndietro;
window.addEventListener('popstate', () => {
  if (setupInStoria) { setupInStoria = false; closeSetup(); return; }
  if (S.view && VISTE_RADICE.indexOf(S.view) < 0) tornaAlGenitore();
  else if (history.state && history.state.vista) history.back(); // voci rimaste da pagine interne già chiuse
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('setup').classList.contains('hidden')) tornaIndietro(); });
// foglio aperto su schermo largo: Esc o clic sul velo lo chiudono come il tasto Indietro
document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('con-foglio') && $('setup').classList.contains('hidden') && (!$('preferiti') || $('preferiti').classList.contains('hidden'))) indietro(); });
$('foglioVelo').onclick = () => indietro();
/* 10/12/2026: messaggi sotto i campi, come nei moduli classici: bordo rosso + testo dell'errore,
   bordo verde quando il valore va bene, suggerimento grigio quando non c'è niente da segnalare */
function msgCampo(inp) {
  let m = inp.nextElementSibling;
  if (!m || !m.classList.contains('campo-msg')) {
    m = document.createElement('p'); m.className = 'campo-msg'; m.id = inp.id + 'Msg'; m.setAttribute('aria-live', 'polite');
    inp.insertAdjacentElement('afterend', m); inp.setAttribute('aria-describedby', m.id);
  }
  return m;
}
function statoCampo(inp, stato, testo) { // stato: 'errore' | 'ok' | null
  const m = msgCampo(inp);
  // 10/12/2026: la prima volta che compare l'errore il campo fa un piccolo scuotimento (non a ogni tasto)
  if (stato === 'errore' && !inp.classList.contains('f--errore') && moto()) {
    inp.classList.remove('f--scuoti'); void inp.offsetWidth; inp.classList.add('f--scuoti');
    inp.addEventListener('animationend', () => inp.classList.remove('f--scuoti'), { once: true });
  }
  inp.classList.toggle('f--errore', stato === 'errore'); inp.classList.toggle('f--ok', stato === 'ok');
  if (stato === 'errore') inp.setAttribute('aria-invalid', 'true'); else inp.removeAttribute('aria-invalid');
  m.className = 'campo-msg' + (stato ? ' campo-msg--' + stato : '');
  m.textContent = testo || inp.dataset.aiuto || '';
}
// regole: funzione che dà il testo dell'errore ('' = va bene). L'errore compare quando lasci il campo o premi il pulsante,
// poi si aggiorna mentre scrivi; okTesto (facoltativo) è il messaggio verde quando il valore va bene.
function regolaCampo(inp, regola, okTesto) {
  inp._regola = regola; inp._ok = okTesto;
  const verifica = () => { const e = regola(inp.value); statoCampo(inp, e ? 'errore' : inp.value ? 'ok' : null, e || (inp.value && okTesto ? (typeof okTesto === 'function' ? okTesto(inp.value) : okTesto) : '')); return !e; };
  inp._verifica = verifica;
  inp.addEventListener('blur', () => { if (inp.value || inp._toccato) verifica(); inp._toccato = true; });
  inp.addEventListener('input', () => { if (inp.classList.contains('f--errore') || inp.classList.contains('f--ok')) verifica(); });
  statoCampo(inp, null);
}
// verifica tutti i campi e porta il cursore sul primo sbagliato
function verificaCampi(...ids) {
  let primo = null;
  ids.forEach(id => { const i = $(id); if (i && i._verifica && !i._verifica() && !primo) primo = i; });
  if (primo) primo.focus();
  return !primo;
}
function azzeraCampi(...ids) { ids.forEach(id => { const i = $(id); if (i) { i._toccato = false; statoCampo(i, null); } }); }
const URL_APP = /^https:\/\/script\.google\.com\/macros\/s\/[^/\s]+\/exec$/;
// 10/12/2026: aiuti passo per passo (prima dicevano solo "il testo che compare eseguendo creaChiave()")
$('cfgUrl').dataset.aiuto = 'Dove trovarlo: in Apps Script premi Esegui il deployment › Gestisci deployment e copia l\'URL sotto "App web". Inizia con https://script.google.com/macros/s/ e finisce con /exec.';
$('cfgKey').dataset.aiuto = 'Dove trovarla: in Apps Script scegli la funzione creaChiave nel menu in alto e premi Esegui. La chiave compare nel Registro di esecuzione in basso: copiala tutta.';
regolaCampo($('cfgUrl'), v => { v = v.trim(); if (!v) return 'Incolla l\'indirizzo dello script.';
  if (!/^https:\/\/script\.google\.com\/macros\/s\//.test(v)) return 'Deve iniziare con https://script.google.com/macros/s/';
  if (!/\/exec$/.test(v)) return v.endsWith('/dev') ? 'Questo è l\'indirizzo di prova (/dev): usa quello che finisce con /exec.' : 'Deve finire con /exec.';
  return URL_APP.test(v) ? '' : 'L\'indirizzo non è valido: copialo di nuovo dalla pagina del deployment.'; }, 'Indirizzo corretto.');
regolaCampo($('cfgKey'), v => v.trim() ? (v.trim().length < 16 ? 'La chiave sembra troppo corta: copiala tutta.' : '') : 'Incolla la chiave dello script.');
/* 10/12/2026: modalità prova con i dati inventati di demo.js, senza collegare il foglio */
const inProva = () => { const c = store.get('cfg', null); return !!(c && c.url === 'demo'); };
const CHIAVI_PROVA = ['cfg', 'init', 'stats', 'queue', 'tok', 'auth', 'lastSync', 'an', 'cat', 'cc', 'gc', 'rend', 'st1', 'st2', 'impDraft'];
function entraInProva() {
  const es = window.DEMO.esempi(), seminati = [];
  if (!store.get('finanziamenti', null)) { store.set('finanziamenti', es.finanziamenti); seminati.push('finanziamenti'); }
  if (!store.get('beni', null)) { store.set('beni', es.beni); seminati.push('beni'); }
  ['chiusure', 'chiusuraSaldi'].forEach(k => { if (!store.get(k, null)) seminati.push(k); }); // create durante la prova: via all'uscita
  store.set('provaSeminati', seminati);
  store.set('cfg', { url: 'demo', key: 'demo' });
  location.reload();
}
function esciDallaProva() {
  CHIAVI_PROVA.concat(store.get('provaSeminati', []), ['provaSeminati']).forEach(store.del);
  location.reload();
}
$('cfgProva').onclick = entraInProva;
$('provaEsci').onclick = esciDallaProva;
$('provaBarra').classList.toggle('hidden', !inProva());
$('cfgSave').onclick = async () => {
  const url = $('cfgUrl').value.trim(), key = $('cfgKey').value.trim();
  // svuotare i due campi scollega l'app, ma solo se era collegata: al primo avvio mostro cosa manca (10/12/2026)
  if (!url && !key && store.get('cfg', null)) {
    if (NELL_APP) { await invoke('archivio_elimina'); location.reload(); return; } // nell'app: via tutto l'archivio
    ['cfg', 'init', 'stats', 'queue', 'tok', 'auth'].forEach(store.del); location.reload(); return;
  }
  if (!verificaCampi('cfgUrl', 'cfgKey')) { $('cfgMsg').textContent = ''; return; }
  $('cfgSave').disabled = true; $('cfgMsg').className = 'note'; $('cfgMsg').textContent = 'Verifica in corso…';
  const prev = store.get('cfg', null);
  store.set('cfg', { url, key });
  try {
    await api('ping');
    if (setupInStoria) { setupInStoria = false; history.back(); }
    $('setup').classList.add('hidden');
    $('app').classList.remove('hidden');
    if (avviato) start(); else avviaConAccesso();
  } catch (e) {
    if (prev) store.set('cfg', prev); else store.del('cfg');
    $('cfgMsg').className = 'note campo-msg campo-msg--errore';
    $('cfgMsg').textContent = 'Collegamento non riuscito: ' + e.message;
    // chiave sbagliata o indirizzo che non risponde: lo segno sul campo giusto
    if (/chiave|key|autoriz|401|403/i.test(e.message)) statoCampo($('cfgKey'), 'errore', 'Lo script non accetta questa chiave: controlla di averla copiata tutta.');
    else if (e instanceof NetError || /404|html|json/i.test(e.message)) statoCampo($('cfgUrl'), 'errore', 'Questo indirizzo non risponde come lo script di Finanze: controlla il deployment.');
  } finally { $('cfgSave').disabled = false; }
};
// 10/12/2026: aggiorna i dati della pagina aperta; manual = l'hai chiesto tu (tasto o trascinando), altrimenti in silenzio
function aggiornaVista(manual) { const m = !!manual; if (S.view === 'cat') loadCategorie(true); else if (S.view === 'cc') loadConti(true, m); else if (S.view === 'gc') loadGc(true, m); else if (S.view.indexOf('an-') === 0) loadAn(true, m); else if (S.view === 'st1') loadSt1(true, m); else if (S.view === 'st2') loadSt2(true, m); else if (/^st[34567]$/.test(S.view)) loadRend(true, m); else if (S.view === 'sd') loadSalute(true, m); else if (S.view === 'cerca') loadCerca(true, m); else refreshAll(m); }
$('btnRefresh').onclick = () => aggiornaVista(true);
if (window.MutationObserver) new MutationObserver(renderAggiornato).observe($('btnRefresh'), { attributes: true, attributeFilter: ['class'] });

function boot() {
  if (!store.get('cfg', null)) { showSetup(false); return; }
  $('app').classList.remove('hidden');
  avviaConAccesso(); // schermata di accesso (08/12/2026): start() parte dopo lo sblocco
}
function start() {
  if (S.cfg) applyCfg();
  if (S.stats) renderStatsViews();
  refreshAll(false);
  flushQueue();
  fileCondiviso();
  scorciatoiaIcona();
}

/* ---- Scorciatoie dell'icona (10/12/2026) ----
   Tenendo premuta l'icona: "Nuova spesa", "Nuova entrata", "Movimenti".
   Sito installato: il manifest apre ./?azione=…  App Android: l'icona apre finanze://… (plugin deep-link).
   L'azione aspetta lo sblocco: se l'app è bloccata parte subito dopo l'accesso. */
let azioneIcona = null;
const leggiAzione = u => { const m = /(?:[?&]azione=|^finanze:\/\/)(spesa|entrata|movimenti)\b/.exec(u || ''); return m ? m[1] : null; };
function eseguiAzioneIcona() {
  const a = azioneIcona;
  if (!a || !accessoOk || !avviato) return;
  azioneIcona = null;
  if (a === 'movimenti') { go('mov'); return; }
  nuovoRapido(); S.rap.sign = a === 'entrata' ? 1 : -1; renderRapido();
}
function scorciatoiaIcona() {
  if (scorciatoiaIcona.fatto) { eseguiAzioneIcona(); return; }
  scorciatoiaIcona.fatto = true;
  const a = leggiAzione(location.search);
  if (a) { azioneIcona = a; history.replaceState(null, '', location.pathname); }
  const dl = NELL_APP && window.__TAURI__.deepLink;
  if (dl) {
    const ricevi = urls => { const x = (urls || []).map(leggiAzione).filter(Boolean)[0]; if (x) { azioneIcona = x; eseguiAzioneIcona(); } };
    Promise.resolve(dl.getCurrent && dl.getCurrent()).then(urls => { // dopo un nuovo blocco la pagina si ricarica: non ripeto l'azione già fatta
      const k = (urls || []).join(' ');
      if (!k || sessionStorage.getItem('fin_azioneFatta') === k) return;
      sessionStorage.setItem('fin_azioneFatta', k); ricevi(urls);
    }).catch(() => {});
    if (dl.onOpenUrl) dl.onOpenUrl(ricevi).catch(() => {}); // app già aperta in sottofondo
  }
  eseguiAzioneIcona();
}

/* ---- File ricevuto con "Condividi → Finanze" (08/12/2026) ----
   Il service worker salva il file condiviso nella cache "finanze-condivisi" e apre l'app con ?condiviso=1:
   qui lo passo all'Importa. Il file resta in cache finché l'anteprima non riesce (per esempio se sei offline). */
const CACHE_CONDIVISI = 'finanze-condivisi';
async function fileCondiviso() {
  if (!('caches' in window)) return;
  const qs = new URLSearchParams(location.search);
  if (qs.has('condiviso')) history.replaceState(null, '', location.pathname); // l'indirizzo torna pulito
  let res;
  try { res = await (await caches.open(CACHE_CONDIVISI)).match('condiviso'); } catch (e) { return; }
  if (!res) return;
  const nome = decodeURIComponent(res.headers.get('X-Nome') || 'estratto-conto.xlsx');
  const file = new File([await res.blob()], nome, { type: res.headers.get('Content-Type') || '' });
  go('imp');
  toast('File ricevuto: ' + nome);
  try {
    await caricaFileImport(file);
    await (await caches.open(CACHE_CONDIVISI)).delete('condiviso'); // letto (o non valido): non serve più
  } catch (e) {
    if (e instanceof NetError) window.addEventListener('online', fileCondiviso, { once: true }); // riprovo quando torna la rete
  }
}
async function refreshAll(manual) {
  const b = $('btnRefresh');
  b.classList.add('spin');
  try {
    // 08/12/2026: dati di partenza e statistiche chiesti insieme (prima uno dopo l'altro);
    // Aggiorna (manual) chiede allo script di ricalcolare le statistiche invece di usare la sua memoria
    const pStats = api('stats', manual ? { forza: true } : {});
    pStats.catch(() => {}); // l'errore lo gestisce l'await qui sotto
    const init = await api('init');
    S.cfg = { conti: init.conti, categorie: init.categorie, frequenti: init.frequenti, suggestions: init.suggestions, regole: init.regole || [], recent: init.recent };
    store.set('init', S.cfg);
    applyCfg();
    const st = await pStats;
    S.stats = { aggregati: st.aggregati, patrimonio: st.patrimonio, fonte: st.fonte, avvisi: st.avvisi || [], ts: Date.now() };
    store.set('stats', S.stats);
    renderStatsViews();
    if (manual) toast('Dati aggiornati');
  } catch (e) {
    if (e instanceof NetError) toast(S.cfg ? 'Sei offline: mostro gli ultimi dati salvati' : 'Nessuna connessione', !S.cfg);
    else toast('Errore: ' + e.message, true);
  } finally { b.classList.remove('spin'); }
}

/* ======================= Navigazione ======================= */
const TITLES = { conto: 'Conto', chiusura: 'Chiusura del mese', chiusa: 'Mese chiuso', carte: 'Controlli', det: 'Movimento', profilo: 'Profilo', home: 'Home', analisi: 'Analisi', mov: 'Movimenti', rapido: 'Nuova operazione', mese: 'Il mese', ins: 'Nuova operazione', and: 'Andamento', cmp: 'Confronto periodi', imp: 'Importa movimenti', cat: 'Categorie', cc: 'Conti correnti', gc: 'Controlli', sd: 'Controlli', cerca: 'Ricerca', st1: 'Investimenti',
  'an-cf': 'Cash flow per conto', 'an-saldo': 'Saldo dei conti', 'an-fisse': 'Spese fisse e variabili', 'an-ric': 'Spese ricorrenti', 'an-cat': 'Andamento categoria',
  'an-yoy': 'Anno su anno', 'an-stag': 'Stagionalità', 'an-tasso': 'Tasso di risparmio', 'an-budget': 'Budget', 'an-proj': 'Proiezione del mese', 'an-730': 'Spese per il 730', st2: 'Investimenti', st3: 'Investimenti', st4: 'Investimenti', st5: 'Investimenti', st6: 'Investimenti', st7: 'Titolo', pat: 'Patrimonio',
  fin: 'Finanziamenti', 'fin-det': 'Finanziamento', 'fin-piano': 'Piano delle rate', 'fin-est': 'Estingui prima', 'fin-nuovo': 'Nuovo finanziamento' };
document.querySelectorAll('#nav button').forEach(b => b.onclick = () => b.dataset.view === 'rapido' ? nuovoRapido() : b.dataset.view === 'profilo' ? apriProfilo() : go(b.dataset.view));
// 09/12/2026: a quale scheda della barra in basso appartiene ogni vista
function schedaDi(v) {
  if (v === 'home' || v === 'mese') return 'home';
  if (v === 'mov' || v === 'cerca' || v === 'imp' || v === 'det') return 'mov';
  if (v === 'ins' || v === 'rapido') return 'rapido';
  if (v === 'analisi' || v === 'and' || v === 'cmp' || v.indexOf('an-') === 0) return v === 'an-cf' || v === 'an-saldo' ? 'pat' : 'analisi';
  if (v === 'pat' || v === 'cc' || v === 'conto' || v.indexOf('st') === 0 || v.indexOf('fin') === 0) return 'pat';
  if (v === 'profilo' || v === 'cat' || v === 'sd' || v === 'gc') return 'profilo';
  return null;
}
// 09/12/2026: le viste interne hanno il tasto Indietro al posto dell'avatar; torna da dove eri venuto
const VISTE_RADICE = ['home', 'mov', 'analisi', 'pat'];
S.da = {};
function genitore(v) {
  if (S.da[v]) return S.da[v];
  if (v === 'and' || v === 'cmp' || (v.indexOf('an-') === 0 && v !== 'an-cf' && v !== 'an-saldo')) return 'analisi';
  if (v === 'st7' || v === 'st1' || v === 'st2') return 'st6';
  if (v === 'an-cf' || v === 'an-saldo' || v === 'conto' || /^st\d$/.test(v)) return 'pat';
  if (['cat', 'cc', 'gc', 'sd'].indexOf(v) >= 0) return 'profilo';
  if (v === 'imp' || v === 'cerca' || v === 'det') return 'mov';
  if (v === 'fin') return 'pat';
  if (v === 'fin-det' || v === 'fin-nuovo') return 'fin';
  if (v === 'fin-piano' || v === 'fin-est') return 'fin-det';
  return 'home';
}
function tornaAlGenitore() { const g = genitore(S.view); delete S.da[S.view]; go(g, true); }
// 09/12/2026: il tasto Indietro del telefono (e del browser) fa come la freccia: ogni pagina interna è una voce
// della cronologia; le schede in basso la sostituiscono, così dalla Home "indietro" esce dall'app come prima.
function indietro() { if (history.state && history.state.vista === S.view) history.back(); else tornaAlGenitore(); }
/* 09/12/2026: su schermo largo alcune viste si aprono sopra la pagina invece di sostituirla:
   un pannello a destra (dettaglio) o un popup centrato (profilo, nuova operazione, chiusura, controlli). */
const FOGLI = { profilo: 'popup', det: 'pannello', rapido: 'popup', chiusura: 'popup', chiusa: 'popup', carte: 'popup', 'fin-nuovo': 'popup', 'fin-est': 'popup' };
const largo = () => window.matchMedia && window.matchMedia('(min-width:1024px)').matches;
// 10/12/2026: gli strumenti aperti dal Profilo restano nel popup del Profilo (con la freccia per tornarci)
const DA_PROFILO = ['cat', 'sd', 'gc', 'cc', 'imp'];
function foglioDi(v) {
  if (FOGLI[v]) return FOGLI[v];
  if (DA_PROFILO.indexOf(v) < 0) return '';
  for (let x = S.da[v], i = 0; x && i < 6; x = S.da[x], i++) { if (x === 'profilo') return 'popup'; if (DA_PROFILO.indexOf(x) < 0) return ''; }
  return '';
}
// intestazione dentro il popup per le viste che usano quella in cima alla pagina
function testaFoglio(sez, v) {
  let t = sez.querySelector(':scope > .foglio-testa');
  if (!t) {
    t = el('div', { class: 'foglio-testa' },
      el('button', { type: 'button', class: 'tasto-tondo', 'aria-label': 'Indietro', onclick: () => indietro() }, svgIco('<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>')),
      el('h2', { class: 'foglio-testa__titolo' }),
      el('button', { type: 'button', class: 'tasto-tondo', 'aria-label': 'Aggiorna dati', onclick: () => $('btnRefresh').click() }, svgIco('<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 4v5h-5"/></svg>')));
    sez.insertBefore(t, sez.firstChild);
  }
  t.querySelector('h2').textContent = TITLES[v] || '';
}
function go(v, tornando) {
  const prima = S.view, eraFoglio = document.body.classList.contains('con-foglio');
  if (!tornando && S.view && S.view !== v && VISTE_RADICE.indexOf(v) < 0) S.da[v] = S.view;
  // la pagina che resta visibile sotto il foglio: quella da cui lo si apre (o quella sotto il foglio precedente)
  const foglio = largo() ? foglioDi(v) : '';
  if (foglio) { const d = S.da[v]; S.sottoFoglio = d && !foglioDi(d) ? d : (S.sottoFoglio || 'home'); }
  const sotto = foglio ? S.sottoFoglio : v;
  try {
    if (VISTE_RADICE.indexOf(v) >= 0 || tornando) { if (history.state && history.state.vista) history.replaceState({ vista: v }, ''); }
    else if (S.view !== v) history.pushState({ vista: v }, '');
  } catch (e) { /* cronologia non disponibile: la navigazione funziona lo stesso */ }
  S.view = v;
  const radice = VISTE_RADICE.indexOf(v) >= 0;
  $('btnBack').classList.toggle('hidden', radice); $('btnMenu').classList.toggle('hidden', !radice);
  const scheda = schedaDi(sotto);
  document.querySelectorAll('#nav button').forEach(b => { if (b.dataset.view === scheda) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  document.querySelectorAll('.drawer-item[data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === v));
  document.body.classList.toggle('in-home', (['home', 'mov', 'rapido', 'pat', 'profilo', 'det', 'chiusura', 'chiusa', 'carte', 'cat', 'conto'].indexOf(sotto) >= 0 || sotto.indexOf('fin') === 0)); // pagine con la propria intestazione
  document.body.classList.toggle('senza-barra', ['rapido', 'profilo', 'chiusura', 'chiusa', 'carte'].indexOf(sotto) >= 0);
  document.body.classList.toggle('con-foglio', !!foglio);
  if (foglio) { $('btnBack').classList.toggle('hidden', VISTE_RADICE.indexOf(sotto) >= 0); $('btnMenu').classList.toggle('hidden', VISTE_RADICE.indexOf(sotto) < 0); }
  if (v !== 'mov' && S.elim) confermaEliminazione();
  if ($('preferiti')) $('preferiti').classList.add('hidden'); // uscendo da Movimenti l'eliminazione parte subito
  const n = nomeUtente(); if (n) $('btnMenu').textContent = $('navAvatar').textContent = n[0];
  const sezDi = x => x.indexOf('an-') === 0 ? 'an' : x === 'fin-nuovo' || x === 'fin-est' ? x : x.indexOf('fin') === 0 ? 'fin' : x; // le analisi (e i finanziamenti) condividono una sola sezione
  const sezione = sezDi(v), sezSotto = sezDi(sotto);
  // 10/12/2026: passando da un popup all'altro la cornice resta ferma e scorre solo il contenuto
  const popupPrima = document.querySelector('section.view.foglio[data-foglio="popup"]:not(.hidden)');
  if (eraFoglio && !foglio && prima !== v) esceFoglio();
  ['home', 'analisi', 'mov', 'rapido', 'profilo', 'det', 'chiusura', 'chiusa', 'carte', 'conto', 'fin', 'fin-nuovo', 'fin-est', 'mese', 'ins', 'and', 'cmp', 'imp', 'cat', 'cc', 'gc', 'sd', 'cerca', 'an', 'st1', 'st2', 'st3', 'st4', 'st5', 'st6', 'st7', 'pat'].forEach(k => {
    const sez = $('v-' + k); sez.classList.toggle('hidden', k !== sezione && k !== sezSotto);
    sez.classList.toggle('foglio', !!foglio && k === sezione); if (foglio && k === sezione) sez.dataset.foglio = foglio;
    // 10/12/2026: il primo popup aperto dalla pagina si chiude con la X; dentro il popup le pagine successive hanno la freccia
    if (foglio && k === sezione && !(S.da[v] && foglioDi(S.da[v]))) sez.dataset.primo = '1'; else delete sez.dataset.primo;
    if (k === sezione && foglio) { sez.setAttribute('role', 'dialog'); sez.setAttribute('aria-modal', 'true'); } else { sez.removeAttribute('role'); sez.removeAttribute('aria-modal'); }
    if (k === sezione && foglio && DA_PROFILO.indexOf(v) >= 0 && !sez.querySelector('.intestazione')) testaFoglio(sez, v);
  });
  const sezNuova = $('v-' + sezione), resta = foglio === 'popup' && popupPrima && popupPrima !== sezNuova;
  // 10/12/2026: come entra la nuova schermata (i popup hanno le loro animazioni in ds/app.css)
  if (prima && prima !== v) {
    nuovaVisita(sezione);
    const rad = x => VISTE_RADICE.indexOf(x) >= 0, modale = x => FOGLI[x] === 'popup';
    if (!foglio && !eraFoglio) entraVista(sezNuova, rad(v) && rad(prima) ? 'scheda' : modale(v) && !modale(prima) ? 'sale' : modale(prima) && !modale(v) ? 'scheda' : tornando ? 'indietro' : 'avanti');
  }
  document.querySelectorAll('section.view.foglio--resta').forEach(x => { if (x !== sezNuova || !resta) x.classList.remove('foglio--resta'); });
  if (resta) {
    sezNuova.classList.remove('foglio--resta'); void sezNuova.offsetWidth; // riparte l'animazione anche tornando su una vista già vista
    sezNuova.dataset.dir = tornando ? 'indietro' : 'avanti'; sezNuova.classList.add('foglio--resta');
    if (!tornando) sezNuova.scrollTop = 0;
  }
  $('foglioVelo').classList.toggle('hidden', !foglio);
  $('title').textContent = TITLES[sotto] || TITLES[v];
  if (v === 'imp') renderImport();
  else if (v === 'cat') loadCategorie(false);
  else if (v === 'cc') loadConti(true);
  else if (v === 'gc') loadGc(true);
  else if (v === 'st1') loadSt1(false);
  else if (v === 'st2') loadSt2(true);
  if (sezione === 'an') { setAnOpen(true); loadAn(false); }
  if (/^st\d$/.test(v)) setInvOpen(true);
  if (/^st\d$/.test(v)) invSchede(v);
  if (/^st[34567]$/.test(v)) loadRend(false);
  if (v === 'gc' || v === 'sd') setCtrlOpen(true);
  if (v === 'gc') { const b = $('gcSchede'); if (b) fill(b, [ctrlSchede('gc')]); }
  if (v === 'sd') loadSalute(false);
  if (v === 'mov') apriMovimenti();
  else if (v === 'rapido') renderRapido();
  else if (v === 'profilo') renderProfilo();
  else if (v === 'det') renderDettaglio();
  else if (v === 'chiusura') renderChiusura();
  else if (v === 'chiusa') renderChiusa();
  else if (v === 'carte') renderCarte();
  else if (v === 'conto') renderConto();
  else if (sezione.indexOf('fin') === 0) renderFin();
  if (v === 'cerca') { loadCerca(false); setTimeout(() => { const q = $('cerQ'); if (q && matchMedia('(min-width:900px)').matches) q.focus(); }, 50); }
  else if (['ins', 'mov', 'rapido', 'profilo', 'det', 'chiusura', 'chiusa', 'carte', 'conto'].indexOf(v) < 0 && sezione.indexOf('fin') !== 0) renderStatsViews();
  window.scrollTo(0, 0);
  etichettaChiudi(sezNuova);
}


/* --- Menu laterale (Importa, Categorie, Impostazioni) --- */
function openDrawer(open) {
  const d = $('drawer');
  d.classList.toggle('open', open);
  d.setAttribute('aria-hidden', open ? 'false' : 'true');
  $('btnMenu').setAttribute('aria-expanded', open ? 'true' : 'false');
  document.documentElement.classList.toggle('no-scroll', open); // la pagina sotto non scorre col menu aperto
  if (open) renderNet();
  if (open) { const f = d.querySelector('.drawer-item'); if (f) f.focus(); }
}
$('btnBack').onclick = indietro;
$('btnMenu').onclick = () => apriProfilo(); // 09/12/2026: l'avatar apre il Profilo (il menu laterale non si usa più)
$('drawerBackdrop').onclick = () => openDrawer(false);
document.addEventListener('keydown', e => { if (e.key === 'Escape') openDrawer(false); });
document.querySelectorAll('.drawer-item[data-view]').forEach(b => b.onclick = () => { openDrawer(false); go(b.dataset.view); });
$('drawerSettings').onclick = () => { openDrawer(false); showSetup(true); };
function setInvOpen(open) {
  $('drawerInv').classList.toggle('hidden', !open);
  $('drawerInvBtn').setAttribute('aria-expanded', open ? 'true' : 'false');
}
$('drawerInvBtn').onclick = () => setInvOpen($('drawerInv').classList.contains('hidden'));
function setAnOpen(open) {
  $('drawerAn').classList.toggle('hidden', !open);
  $('drawerAnBtn').setAttribute('aria-expanded', open ? 'true' : 'false');
}
$('drawerAnBtn').onclick = () => setAnOpen($('drawerAn').classList.contains('hidden'));
function setCtrlOpen(open) {
  $('drawerCtrl').classList.toggle('hidden', !open);
  $('drawerCtrlBtn').setAttribute('aria-expanded', open ? 'true' : 'false');
}
$('drawerCtrlBtn').onclick = () => setCtrlOpen($('drawerCtrl').classList.contains('hidden'));

/* ======================= INSERISCI ======================= */
const INCOME = /( IN$|^Stipendio$|^Mensilità Extra$|^Dividenti$)/i;
function applyCfg() {
  padreOf = {};
  S.cfg.categorie.forEach(c => c.figli.forEach(f => { padreOf[f] = c.padre; }));
  const F = S.form;
  if (!F.conto || S.cfg.conti.indexOf(F.conto) < 0) F.conto = store.get('conto', null);
  if (S.cfg.conti.indexOf(F.conto) < 0) F.conto = S.cfg.conti[0];
  renderConti(); renderCats(); renderRecent(); validate();
  costruisciIndiceCat();
}
function setSign(s, manual) {
  S.form.sign = s;
  if (manual) S.form.signTouched = true;
  $('sOut').classList.toggle('on', s < 0);
  $('sIn').classList.toggle('on', s > 0);
  // categorie, conto e Salva prendono il colore di Uscita (arancione) o Entrata (verde)
  $('v-ins').classList.toggle('mode-out', s < 0);
  $('v-ins').classList.toggle('mode-in', s > 0);
  renderFrase();
}
$('sOut').onclick = () => setSign(-1, true);
$('sIn').onclick = () => setSign(1, true);

function setCategory(name, auto) {
  if (!padreOf[name]) return;
  S.form.cat = name; S.form.padre = padreOf[name];
  S.form.catAuto = !!auto; // scelta dall'app (suggerita) oppure dall'utente
  if (!auto) S.form.catManuale = true;
  renderCatSugg();
  if (!S.form.signTouched) setSign(INCOME.test(name) ? 1 : -1, false);
  renderCats(); validate();
}
function renderCats() {
  const F = S.form;
  fill($('catSel'), F.cat ? [F.padre + ' › ' + F.cat, F.catAuto ? el('span', { class: 'auto-tag' }, 'suggerita') : null] : []);
  fill($('freq'), S.cfg.frequenti.map(f => chip(f, f === F.cat, () => setCategory(f))));
  fill($('padri'), S.cfg.categorie.map(c => chip(c.padre, c.padre === F.padre, () => { F.padre = c.padre; renderCats(); }, 'sm')));
  const p = S.cfg.categorie.find(c => c.padre === F.padre);
  fill($('figli'), p ? p.figli.map(f => chip(f, f === F.cat, () => setCategory(f))) : []);
}
function setConto(c) { if (S.cfg.conti.indexOf(c) < 0) return; S.form.conto = c; renderConti(); validate(); }
function renderConti() { fill($('conti'), S.cfg.conti.map(c => chip(c, c === S.form.conto, () => setConto(c)))); }

function setDate(offset) { const d = new Date(); d.setDate(d.getDate() + offset); $('date').value = iso(d); renderDateChips(); }
function renderDateChips() {
  const t = new Date(), y = new Date(); y.setDate(y.getDate() - 1);
  $('dToday').classList.toggle('on', $('date').value === iso(t));
  $('dYest').classList.toggle('on', $('date').value === iso(y));
  validate();
}
$('dToday').onclick = () => setDate(0);
$('dYest').onclick = () => setDate(-1);
$('date').onchange = renderDateChips;
$('amount').oninput = validate;

$('desc').oninput = () => {
  validate(); suggerisciCategoria();
  const q = $('desc').value.trim().toLowerCase(), box = $('sugg');
  if (q.length < 2 || !S.cfg) { box.classList.add('hidden'); return; }
  const hits = S.cfg.suggestions.filter(s => s.d.toLowerCase().indexOf(q) >= 0).slice(0, 6);
  if (!hits.length) { box.classList.add('hidden'); return; }
  fill(box, hits.map(h => el('button', { type: 'button', onmousedown: e => e.preventDefault(), onclick: () => pickSugg(h) },
    h.d, el('small', null, [h.g, h.c].filter(Boolean).join(' · ')))));
  box.classList.remove('hidden');
};
$('desc').onblur = () => { S.form.descToccata = true; validate(); setTimeout(() => $('sugg').classList.add('hidden'), 150); };
/* ---- Categoria suggerita dalla descrizione (07/12/2026) ----
   Fonti: descrizioni già usate (storico) e regole imparate dagli import (IM01).
   Ogni parola della descrizione vota per le categorie in cui compare; le parole comuni a tante
   categorie (es. "spesa") pesano meno. */
const STOP = new Set('di da del della dello dei degli delle per con il lo la le gli un una uno e a in su al alla allo ai agli alle the and of to'.split(' '));
const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const parole = t => norm(t).split(' ').filter(w => w.length >= 2 && !STOP.has(w) && !/^\d+$/.test(w));
let indiceCat = { esatte: {}, token: {}, regole: [] };
function costruisciIndiceCat() {
  const esatte = {}, token = {};
  (S.cfg.suggestions || []).forEach(x => {
    if (!x.g || !padreOf[x.g]) return;
    const n = x.n || 1, k = norm(x.d);
    if (k) esatte[k] = x.g;
    new Set(parole(x.d)).forEach(w => { const t = token[w] || (token[w] = {}); t[x.g] = (t[x.g] || 0) + n; });
  });
  const regole = (S.cfg.regole || []).filter(r => padreOf[r[1]]).map(r => ({ k: norm(r[0]), g: r[1], n: r[2] })).filter(r => r.k.length >= 3);
  indiceCat = { esatte, token, regole };
}
function categorieSuggerite(testo) {
  const k = norm(testo), ws = parole(testo);
  if (k.length < 3) return [];
  const punti = {}, motivo = {};
  const add = (g, v, m) => { punti[g] = (punti[g] || 0) + v; if (!motivo[g]) motivo[g] = m; };
  if (indiceCat.esatte[k]) add(indiceCat.esatte[k], 1000, 'già usata');
  indiceCat.regole.forEach(r => { // regola IM01 contenuta nella descrizione (o viceversa, se scritta per intero)
    if ((' ' + k + ' ').indexOf(' ' + r.k + ' ') >= 0 || (k.length >= 4 && r.k.indexOf(k) === 0)) add(r.g, 40 + Math.min(r.n, 20), 'regola import');
  });
  ws.forEach(w => {
    let t = indiceCat.token[w];
    if (!t && w.length >= 4) { // parola ancora incompleta: prefisso
      const piena = Object.keys(indiceCat.token).find(x => x.indexOf(w) === 0);
      t = piena ? indiceCat.token[piena] : null;
    }
    if (!t) return;
    const cats = Object.keys(t), tot = cats.reduce((a, g) => a + t[g], 0);
    cats.forEach(g => add(g, t[g] / tot * 10 / cats.length, 'storico'));
  });
  const ord = Object.keys(punti).sort((a, b) => punti[b] - punti[a]);
  const tot = ord.reduce((a, g) => a + punti[g], 0);
  return ord.slice(0, 3).map(g => ({ g, quota: punti[g] / tot, punti: punti[g], motivo: motivo[g] }));
}
function suggerisciCategoria() {
  const F = S.form;
  if (!S.cfg) return;
  F.catSugg = categorieSuggerite($('desc').value);
  const top = F.catSugg[0];
  const sicura = top && (top.punti >= 40 || (top.quota >= 0.6 && top.punti >= 3));
  if (!F.catManuale) {
    if (sicura && F.cat !== top.g) setCategory(top.g, true);
    else if (!sicura && F.catAuto) { F.cat = null; F.padre = null; F.catAuto = false; renderCats(); validate(); }
  }
  renderCatSugg();
}
function renderCatSugg() {
  const F = S.form, box = $('catSugg'), lista = (F.catSugg || []);
  // descrizione scritta ma mai vista prima: lo dico, così è chiaro che non è un errore
  const nuova = !lista.length && norm($('desc').value).length >= 3 && !S.edit;
  box.classList.toggle('hidden', !lista.length && !nuova);
  if (nuova) { fill(box, [el('span', { class: 'cs-none' }, 'Nessun suggerimento: dopo il salvataggio la ricorderò')]); return; }
  if (!lista.length) return;
  fill(box, [el('span', { class: 'cs-l' }, 'Categoria suggerita')].concat(lista.map(x =>
    el('button', { type: 'button', class: 'chip sm' + (x.g === F.cat ? ' on' : ''), title: padreOf[x.g] + ' › ' + x.g + ' (' + x.motivo + ')',
      onclick: () => { setCategory(x.g); validate(); } }, x.g))));
}

function pickSugg(h) {
  $('desc').value = h.d;
  $('sugg').classList.add('hidden');
  if (h.g) setCategory(h.g);
  if (h.c) setConto(h.c);
  if (!S.form.signTouched && h.s) setSign(h.s, false);
  validate();
}
function validate() {
  const F = S.form;
  const descOk = $('desc').value.trim().length > 0; // descrizione obbligatoria
  const ok = !!(S.cfg && parseAmount($('amount').value) > 0 && F.cat && F.conto && $('date').value && descOk && !F.busy);
  $('save').disabled = !ok;
  // la segnalazione compare solo quando il resto è compilato o dopo aver toccato il campo
  const avvisa = !descOk && (S.form.descToccata || (parseAmount($('amount').value) > 0 && F.cat));
  $('desc').classList.toggle('missing', !!avvisa);
  $('descMsg').classList.toggle('hidden', !avvisa);
  renderFrase();
  return ok;
}
/* 09/12/2026: la frase che riassume l'operazione ("Oggi ho speso 3,80 € per Caffè, con Carta.") */
function renderFrase() {
  const F = S.form, imp = parseAmount($('amount').value), d = $('date').value;
  const tk = (testo, vuoto, cls) => el('span', { class: 'tk' + (vuoto ? ' vuoto' : '') + (cls ? ' ' + cls : '') }, testo);
  const oggi = new Date(), ieri = new Date(); ieri.setDate(ieri.getDate() - 1);
  const quando = !d || d === iso(oggi) ? 'Oggi' : d === iso(ieri) ? 'Ieri' : 'Il ' + fmtD(d);
  fill($('frase'), [quando + (F.sign < 0 ? ' ho speso ' : ' ho ricevuto '), imp > 0 ? tk(eur(imp)) : tk('quanto?', true), ' per ',
    F.cat ? tk(F.cat, false, 'cat') : tk('cosa?', true, 'cat'), F.conto ? ', con ' : '', F.conto ? tk(F.conto) : null, '.']);
}
$('save').onclick = async () => {
  if (!validate()) return;
  const F = S.form;
  const payload = {
    data: $('date').value, conto: F.conto, importo: F.sign * parseAmount($('amount').value),
    categoria: F.cat, descrizione: $('desc').value.trim(), extra: $('extra').value.trim()
  };
  F.busy = true; $('save').textContent = 'Salvataggio…'; validate();
  if (S.edit) { await salvaModifica(payload); return; }
  const cid = nuovoCid();
  try {
    if (codaAttiva()) throw new NetError('in coda'); // c'è già qualcosa in attesa: mantengo l'ordine
    const r = await api('add', { data: payload, cid });
    toast('Salvata #' + r.id + ' · ' + eur(payload.importo));
    avvisoBudget(payload);
    S.cfg.recent = r.recent;
    afterSave(payload);
    datiCambiati();
  } catch (e) {
    if (e instanceof NetError) {
      accoda({ t: 'add', cid, data: payload });
      toast(msgCoda(e, 'Salvata'));
      avvisoBudget(payload);
      afterSave(payload);
    } else toast('Errore: ' + e.message, true);
  } finally {
    F.busy = false; $('save').textContent = 'Salva operazione'; validate();
  }
  // 10/12/2026: nel modulo completo la conferma è la spunta sul pulsante (dall'inserimento rapido la mostra il suo pulsante)
  if (S.voceNuova && Date.now() - S.voceNuova.t < 3000 && S.view === 'ins' && !$('v-ins').classList.contains('hidden')) {
    const b = $('save'); await spuntaSalvato(b, 700); b.classList.remove('bottone--fatto'); b.removeAttribute('aria-label'); b.textContent = 'Salva operazione'; validate();
  }
};
/* ---- Avviso budget (09/12/2026) ----
   Dopo un'uscita controllo il budget della categoria nel mese dell'operazione (budget e operazioni di Analisi,
   se già scaricate): avviso quando si passa l'80% e quando si supera il tetto. */
function avvisoBudget(op) {
  if (!S.an) return;
  // l'operazione appena salvata entra subito nell'elenco (fino al prossimo scaricamento): due spese di fila contano entrambe
  const prima0 = op.importo < 0 ? anOps() : null;
  S.an.ops.push([op.data, op.conto, op.importo, op.categoria, padreOf[op.categoria] || '', op.descrizione]);
  anCache.ops = null;
  if (!prima0) return;
  const padre = padreOf[op.categoria], tetto = (S.an.imp.budget || {})[padre];
  if (!padre || !(tetto > 0) || escluse().has(padre)) return;
  const k = mk(Number(op.data.slice(0, 4)), Number(op.data.slice(5, 7)));
  const prima = prima0.filter(o => o.k === k && o.pad === padre && o.imp < 0 && spesa(o)).reduce((t, o) => t - o.imp, 0);
  const dopo = prima - op.importo, mese = MESI_LUNGHI[k % 12].toLowerCase();
  let msg = '';
  if (prima <= tetto && dopo > tetto) msg = '⚠ Budget di ' + padre + ' superato: ' + eur0(dopo) + ' su ' + eur0(tetto) + ' a ' + mese;
  else if (prima < tetto * 0.8 && dopo >= tetto * 0.8) msg = 'Hai usato il ' + Math.round(dopo / tetto * 100) + '% del budget di ' + padre + ' (' + eur0(dopo) + ' su ' + eur0(tetto) + ')';
  if (msg) setTimeout(() => toast(msg, dopo > tetto), 2700); // dopo il messaggio "Salvata"
}
/* ---- Modifica di un'operazione ---- */
S.edit = null; // { row, id } dell'operazione in modifica
function datiCambiati() { // grafici e analisi si ricaricano alla prossima apertura
  S.stats = null; store.del('stats'); loadStatsSoon();
  if (S.an) S.an.ts = 0;
}
const isoDa = r => r.iso || (/^(\d{2})\/(\d{2})\/(\d{4})$/.test(r.data) ? r.data.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, '$3-$2-$1') : '');
function startEdit(r) {
  S.editDa = S.view === 'mov' || S.view === 'det' ? 'mov' : null; // dopo il salvataggio si torna a Movimenti
  if (S.view !== 'ins') go('ins');
  S.edit = r.cid ? { cid: r.cid } : { row: r.row, id: r.id };
  S.editR = r; $('title').textContent = 'Modifica';
  const F = S.form;
  setSign(r.importo < 0 ? -1 : 1, true);
  $('amount').value = Math.abs(r.importo).toFixed(2).replace('.', ',');
  $('desc').value = r.desc || '';
  $('extra').value = r.extra || '';
  if (r.extra) $('extra').closest('details').open = true;
  F.catSugg = []; renderCatSugg();
  if (padreOf[r.cat]) setCategory(r.cat); else { F.cat = r.cat; F.padre = r.padre || padreOf[r.cat] || ''; renderCats(); }
  if (S.cfg.conti.indexOf(r.conto) >= 0) setConto(r.conto);
  const d = isoDa(r); if (d) { $('date').value = d; renderDateChips(); }
  F.descToccata = true;
  $('editTxt').textContent = r.cid ? 'Stai modificando un\'operazione non ancora inviata' : 'Stai modificando l\'operazione #' + r.id;
  $('editBar').classList.remove('hidden');
  $('insRecenti').classList.add('hidden'); // 09/12/2026: in Modifica solo il modulo, come H-Modifica
  $('save').textContent = 'Salva modifiche';
  renderRecent(); validate();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function endEdit(reset) {
  S.edit = null; S.editR = null;
  if (S.view === 'ins') $('title').textContent = TITLES.ins;
  $('editBar').classList.add('hidden');
  $('insRecenti').classList.remove('hidden');
  $('save').textContent = 'Salva operazione';
  if (reset) {
    $('amount').value = ''; $('desc').value = ''; $('extra').value = '';
    S.form.cat = null; S.form.padre = null; S.form.signTouched = false; S.form.descToccata = false;
    S.form.catManuale = false; S.form.catAuto = false; S.form.catSugg = []; renderCatSugg();
    setSign(-1, false); setDate(0); renderCats();
  }
  renderRecent(); validate();
}
$('editCancel').onclick = () => { const da = S.editDa; endEdit(true); S.editDa = null; if (da) go(da); };
// 09/12/2026: Elimina dalla modifica passa da Movimenti, con Annulla per 5 secondi
$('editDel').onclick = () => { const r = S.editR; if (!r) return; endEdit(true); S.editDa = null; go('mov'); eliminaConAnnulla(r); };
async function salvaModifica(payload) {
  const F = S.form, ed = S.edit;
  const fine = msg => { toast(msg); F.busy = false; endEdit(true); renderPending(); window.scrollTo({ top: 0, behavior: 'smooth' }); if (S.editDa) { go(S.editDa); S.editDa = null; } };
  if (ed.cid) { // operazione nuova non ancora inviata: cambio direttamente quella in coda
    const q = leggiCoda(), it = q.find(x => x.t === 'add' && x.cid === ed.cid);
    if (it) { it.data = payload; it.err = null; scriviCoda(q); }
    fine('Modificata sul telefono · ' + eur(payload.importo)); return;
  }
  try {
    if (codaAttiva()) throw new NetError('in coda');
    const r = await api('update', { row: ed.row, id: ed.id, data: payload });
    S.cfg.recent = r.recent; store.set('init', S.cfg);
    fine('Modificata #' + ed.id + ' · ' + eur(payload.importo));
    datiCambiati();
  } catch (e) {
    if (e instanceof NetError) {
      accoda({ t: 'update', id: ed.id, row: ed.row, data: payload });
      fine(msgCoda(e, 'Modifica di #' + ed.id + ' salvata'));
    } else { toast('Errore: ' + e.message, true); F.busy = false; $('save').textContent = 'Salva modifiche'; validate(); }
  }
}

function afterSave(p) {
  store.set('conto', p.conto);
  S.voceNuova = { desc: p.descrizione, importo: p.importo, t: Date.now() }; // la riga nuova apre lo spazio in Home e Movimenti
  if (p.descrizione && !S.cfg.suggestions.some(s => s.d.toLowerCase() === p.descrizione.toLowerCase())) {
    S.cfg.suggestions.unshift({ d: p.descrizione, c: p.conto, g: p.categoria, s: Math.sign(p.importo) });
  }
  store.set('init', S.cfg);
  renderRecent();
  $('amount').value = ''; $('desc').value = ''; $('extra').value = '';
  S.form.cat = null; S.form.padre = null; S.form.signTouched = false; S.form.descToccata = false;
  S.form.catManuale = false; S.form.catAuto = false; S.form.catSugg = []; renderCatSugg();
  setSign(-1, false); renderCats(); validate();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
let statsTimer;
function loadStatsSoon() {
  clearTimeout(statsTimer);
  statsTimer = setTimeout(async () => {
    try {
      const st = await api('stats');
      S.stats = { aggregati: st.aggregati, patrimonio: st.patrimonio, fonte: st.fonte, avvisi: st.avvisi || [], ts: Date.now() };
      store.set('stats', S.stats);
      if (S.view !== 'ins') renderStatsViews();
    } catch (e) { /* riprova al prossimo aggiornamento */ }
  }, 1500);
}

/* ---- Coda offline (07/12/2026) ----
   Una sola coda, inviata in ordine: { t:'add', cid, data } · { t:'update', id, row, data } · { t:'delete', id, row }.
   Le vecchie voci (solo i dati di un'operazione nuova) vengono convertite. */
const nuovoCid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
function leggiCoda() {
  const raw = store.get('queue', []);
  if (!raw.some(x => !(x && x.t))) return raw;
  const q = raw.map(x => x && x.t ? x : { t: 'add', cid: nuovoCid(), data: x });
  store.set('queue', q); // salvo subito: il codice anti-doppioni non deve cambiare tra un tentativo e l'altro
  return q;
}
function scriviCoda(q) { store.set('queue', q); }
const codaAttiva = () => leggiCoda().length > 0;
function accoda(voce) {
  let q = leggiCoda();
  if (voce.t === 'update') q = q.filter(x => !(x.t === 'update' && String(x.id) === String(voce.id))); // vale l'ultima modifica
  if (voce.t === 'delete') q = q.filter(x => !(x.t === 'update' && String(x.id) === String(voce.id))); // inutile modificarla prima
  q.push(voce); scriviCoda(q); renderPending(); renderRecent();
  if (navigator.onLine) setTimeout(flushQueue, 0); // online ma con altre voci in attesa: prova subito
}
// messaggio quando un'azione finisce in coda: offline, oppure online ma dietro ad altre voci in attesa
const msgCoda = (e, cosa) => e.message === 'in coda' ? cosa + ': parte subito dopo le altre in attesa' : 'Sei offline: ' + cosa.toLowerCase() + ' sul telefono, la invio appena torna la rete';
function renderPending() {
  aggiornaMovPresto();
  const q = leggiCoda(), p = $('pending');
  p.classList.toggle('hidden', !q.length);
  if (!q.length) return;
  const n = t => q.filter(x => x.t === t).length, parti = [];
  if (n('add')) parti.push(n('add') + (n('add') === 1 ? ' nuova' : ' nuove'));
  if (n('update')) parti.push(n('update') + (n('update') === 1 ? ' modifica' : ' modifiche'));
  if (n('delete')) parti.push(n('delete') + (n('delete') === 1 ? ' eliminazione' : ' eliminazioni'));
  const err = q[0].err;
  fill(p, [
    el('span', null, el('b', null, 'In attesa di invio: '), parti.join(', ')),
    el('button', { class: 'link', onclick: flushQueue }, 'Invia ora'),
    err ? el('div', { class: 'pending-err' }, 'Invio bloccato: ' + err + ' ',
      el('button', { class: 'link', onclick: scartaPrima }, 'Scarta questa voce')) : null
  ]);
}
function scartaPrima() {
  const q = leggiCoda(); q.shift(); scriviCoda(q);
  toast('Voce scartata'); renderPending(); renderRecent(); flushQueue();
}
let flushing = false;
async function flushQueue() {
  renderPending();
  if (flushing || !navigator.onLine) return;
  let q = leggiCoda();
  if (!q.length) return;
  flushing = true;
  let sent = 0;
  try {
    while (q.length) {
      const v = q[0];
      let r;
      try {
        if (v.t === 'add') r = await api('add', { data: v.data, cid: v.cid });
        else if (v.t === 'update') r = await api('update', { row: v.row, id: v.id, data: v.data });
        else r = await api('delete', { row: v.row, id: v.id });
      } catch (e) {
        if (e instanceof NetError) break;
        v.err = e.message; scriviCoda(q); toast('Invio in coda bloccato: ' + e.message, true); break;
      }
      q.shift(); scriviCoda(q); sent++;
      if (S.cfg && r.recent) { S.cfg.recent = r.recent; store.set('init', S.cfg); }
    }
  } finally {
    flushing = false; renderPending(); renderRecent();
    if (sent) { toast(sent === 1 ? 'Inviata 1 voce che era in attesa' : 'Inviate ' + sent + ' voci che erano in attesa'); datiCambiati(); }
  }
}
window.addEventListener('online', flushQueue);
document.addEventListener('visibilitychange', () => { if (!document.hidden) flushQueue(); }); // al ritorno nell'app

// Ultime operazioni come appariranno dopo l'invio della coda (con l'etichetta "in attesa")
function conCoda(recent) {
  const q = leggiCoda();
  const giorno = d => d.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3/$2/$1');
  const daDati = (d, base) => Object.assign({}, base, { data: giorno(d.data), iso: d.data, conto: d.conto, importo: d.importo,
    cat: d.categoria, padre: padreOf[d.categoria] || '', desc: d.descrizione, extra: d.extra });
  const eliminati = new Set(q.filter(x => x.t === 'delete').map(x => String(x.id)));
  const mod = {}; q.filter(x => x.t === 'update').forEach(x => { mod[String(x.id)] = x; });
  const nuove = q.filter(x => x.t === 'add').reverse().map(x => daDati(x.data, { cid: x.cid, attesa: 'nuova, in attesa' }));
  const server = recent.filter(r => !eliminati.has(String(r.id)))
    .map(r => mod[String(r.id)] ? daDati(mod[String(r.id)].data, { row: r.row, id: r.id, attesa: 'modifica in attesa' }) : r);
  return nuove.concat(server);
}

// Filtri delle ultime operazioni: di default Hype e 5 (non vengono ricordati, si riparte sempre da qui)
S.recentF = { conto: null, n: 5 };
function renderRecent() {
  aggiornaMovPresto();
  const box = $('recent');
  if (!S.cfg) return;
  const F = S.recentF;
  if (F.conto === null) {
    const hype = S.cfg.conti.find(c => /hype/i.test(c));
    F.conto = hype || 'tutti';
  }
  const sel = $('recentConto');
  fill(sel, [el('option', { value: 'tutti' }, 'Tutti i conti')].concat(S.cfg.conti.map(c => el('option', { value: c }, c))));
  if (F.conto !== 'tutti' && S.cfg.conti.indexOf(F.conto) < 0) F.conto = 'tutti';
  sel.value = F.conto;
  sel.onchange = () => { F.conto = sel.value; renderRecent(); };
  $('recentN').value = String(F.n);
  $('recentN').onchange = () => { F.n = Number($('recentN').value); renderRecent(); };
  const lista = conCoda(S.cfg.recent || []).filter(r => F.conto === 'tutti' || r.conto === F.conto).slice(0, F.n);
  if (!lista.length) { fill(box, [el('div', { class: 'note' }, F.conto === 'tutti' ? 'Nessuna operazione' : 'Nessuna operazione recente su ' + F.conto)]); return; }
  fill(box, lista.map(r => {
    const del = el('button', { class: 'del' }, 'Elimina');
    del.onclick = e => { e.stopPropagation(); askDelete(del, r); };
    const ed = el('button', { class: 'edit-btn', title: 'Modifica', 'aria-label': 'Modifica operazione' + (r.id ? ' #' + r.id : '') });
    ed.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>';
    ed.onclick = e => { e.stopPropagation(); startEdit(r); };
    const inModifica = S.edit && (r.cid ? S.edit.cid === r.cid : String(S.edit.id) === String(r.id));
    const it = el('div', { class: 'item click' + (inModifica ? ' editing' : ''), title: 'Tocca per modificare' },
      el('span', { class: 'dot', style: 'background:' + (r.importo < 0 ? 'var(--s2)' : 'var(--in)') }),
      el('div', { class: 'm' }, el('div', { class: 'd' }, r.desc || r.cat), el('div', { class: 's' }, r.attesa ? el('span', { class: 'tag-attesa' }, r.attesa) : null, r.data + ' · ' + r.cat + ' · ' + r.conto)),
      el('div', { class: 'a' }, eur(r.importo)), ed, del);
    it.onclick = () => startEdit(r);
    return it;
  }));
}
async function askDelete(btn, r) {
  if (!btn.classList.contains('confirm')) {
    btn.classList.add('confirm'); btn.textContent = 'Conferma';
    setTimeout(() => { if (btn.isConnected) { btn.classList.remove('confirm'); btn.textContent = 'Elimina'; } }, 3000);
    return;
  }
  const staModificando = S.edit && (r.cid ? S.edit.cid === r.cid : String(S.edit.id) === String(r.id));
  if (r.cid) { // non ancora inviata: basta toglierla dalla coda
    scriviCoda(leggiCoda().filter(x => x.cid !== r.cid));
    if (staModificando) endEdit(true);
    renderPending(); renderRecent(); toast('Operazione non inviata eliminata dal telefono'); return;
  }
  btn.disabled = true; btn.textContent = '…';
  try {
    if (codaAttiva()) throw new NetError('in coda');
    const res = await api('delete', { row: r.row, id: r.id });
    S.cfg.recent = res.recent; store.set('init', S.cfg);
    if (staModificando) endEdit(true);
    renderRecent();
    toast('Eliminata #' + r.id); datiCambiati();
  } catch (e) {
    if (e instanceof NetError) {
      if (staModificando) endEdit(true);
      accoda({ t: 'delete', id: r.id, row: r.row });
      toast(msgCoda(e, 'Eliminazione di #' + r.id + ' salvata'));
    } else { toast('Errore: ' + e.message, true); renderRecent(); }
  }
}

/* ======================= DATI STATISTICHE ======================= */
// aggregati: [anno, mese, padre, figlio, entrate, uscite, n]
function aggRows() { return (S.stats && S.stats.aggregati) || []; }
function padriInDati() {
  const set = new Set(aggRows().map(r => r[2]));
  if (S.cfg) S.cfg.categorie.forEach(c => set.add(c.padre));
  return [...set].sort((a, b) => a.localeCompare(b));
}
function filtered() { const ex = new Set(S.excl); return aggRows().filter(r => !ex.has(r[2])); }
function lastMonth() {
  let best = null;
  aggRows().forEach(r => { const k = r[0] * 12 + r[1] - 1; if (r[5] + r[4] > 0 && (best === null || k > best)) best = k; });
  const now = new Date();
  if (best === null) best = now.getFullYear() * 12 + now.getMonth();
  return { y: Math.floor(best / 12), m: (best % 12) + 1 };
}
function years() { return [...new Set(aggRows().map(r => r[0]))].filter(Boolean).sort((a, b) => b - a); }
const mk = (y, m) => y * 12 + m - 1;

/* ======================= Grafici (Chart.js) ======================= */
const crosshair = {
  id: 'crosshair',
  afterDatasetsDraw(chart) {
    const a = chart.tooltip && chart.tooltip.getActiveElements();
    if (!a || !a.length || chart.config.type !== 'line') return;
    const x = a[0].element.x, { top, bottom } = chart.chartArea, ctx = chart.ctx;
    ctx.save(); ctx.strokeStyle = css('--muted'); ctx.globalAlpha = .5; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bottom); ctx.stroke(); ctx.restore();
  }
};
function chartDefaults() {
  if (!window.Chart) return;
  Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  Chart.defaults.font.size = 12;
  Chart.defaults.color = css('--muted');
  Chart.defaults.borderColor = css('--grid');
  Chart.defaults.maintainAspectRatio = false;
  Chart.defaults.animation.duration = 350;
  Chart.defaults.plugins.legend.display = false;
  const tt = Chart.defaults.plugins.tooltip;
  tt.backgroundColor = css('--card'); tt.titleColor = css('--text'); tt.bodyColor = css('--text'); tt.footerColor = css('--muted');
  tt.borderColor = css('--line'); tt.borderWidth = 1; tt.padding = 10; tt.cornerRadius = 10; tt.boxPadding = 4; tt.usePointStyle = true;
  tt.titleFont = { weight: '600' }; tt.footerFont = { weight: '500' };
}
/* 08/12/2026: la libreria dei grafici (210 KB) si carica solo al primo grafico, non a ogni avvio. */
let graficiInCaricamento = null;
function caricaGrafici() {
  if (window.Chart) return Promise.resolve();
  if (!graficiInCaricamento) graficiInCaricamento = new Promise((ok, ko) => {
    const sc = document.createElement('script');
    sc.src = 'vendor/chart.umd.min.js';
    sc.onload = () => { chartDefaults(); ok(); };
    sc.onerror = () => { graficiInCaricamento = null; ko(new Error('grafici non disponibili')); };
    document.head.appendChild(sc);
  });
  return graficiInCaricamento;
}
function makeChart(id, config) {
  if (!window.Chart) { // primo grafico: carico la libreria e poi disegno (se il grafico è ancora sulla pagina)
    caricaGrafici().then(() => { if ($(id) && $(id).isConnected) makeChart(id, config); }).catch(() => {});
    return;
  }
  // 08/12/2026: libero i grafici rimasti in memoria delle pagine che non sono più visibili
  Object.keys(S.charts).forEach(k => { const c = S.charts[k]; if (c && (!c.canvas || !c.canvas.isConnected)) { c.destroy(); delete S.charts[k]; } });
  if (S.charts[id]) S.charts[id].destroy();
  config.plugins = (config.plugins || []).concat(crosshair);
  // 10/12/2026: il grafico si anima solo la prima volta che compare nella visita, mai cambiando filtro o periodo:
  // le barre crescono dalla base (animazione di Chart.js), le linee si scoprono da sinistra (clip-path sul canvas)
  const cv = $(id), vista = cv.closest('.view'), k = (vista ? vista.id : '') + ':chart:' + id, prima = !entrateViste.has(k) && moto();
  entrateViste.set(k, performance.now());
  const barre = config.type === 'bar' || ((config.data && config.data.datasets) || []).some(d => d.type === 'bar');
  config.options = Object.assign({}, config.options, { animation: prima && barre ? { duration: 500, easing: 'easeOutCubic' } : false });
  cv.classList.remove('grafico--svela');
  if (prima && !barre) { void cv.offsetWidth; cv.classList.add('grafico--svela'); }
  S.charts[id] = new Chart(cv, config);
}
/* 09/12/2026: senza dati (tutto a zero) Chart.js disegna un asse -1…1 a passi di 0,2 e le etichette
   arrotondate si ripetono ("1 €, 1 €"): do un intervallo minimo all'asse e tolgo i valori con la stessa etichetta. */
function assePulito(fmt, vuoto) {
  return {
    afterDataLimits: ax => { const d = ax.getMinMax(false); if ((!isFinite(d.min) || !isFinite(d.max) || (Math.abs(d.min) < 1e-9 && Math.abs(d.max) < 1e-9)) && ax.options.min === undefined && ax.options.max === undefined) { ax.min = 0; ax.max = vuoto; } },
    afterBuildTicks: ax => { const visti = new Set(); ax.ticks = ax.ticks.filter(t => { const l = fmt(t.value); if (visti.has(l)) return false; visti.add(l); return true; }); }
  };
}
function yEuro(extra) {
  return Object.assign({ grid: { color: css('--grid'), drawTicks: false }, border: { display: false },
    ticks: { padding: 8, maxTicksLimit: 6, callback: v => eurShort(v) } }, assePulito(eurShort, 100), extra || {});
}
const xCat = () => ({ grid: { display: false }, border: { color: css('--line') }, ticks: { maxRotation: 0, autoSkipPadding: 12 } });
const ttEur = { callbacks: { label: c => ' ' + c.dataset.label + ': ' + eur(c.parsed.y) } };

function renderStatsViews() {
  if (!S.stats) {
    ['andKpis', 'cmpKpis'].forEach(k => fill($(k), [el('div', { class: 'kpi span2', style: 'grid-column:1/-1' }, el('div', { class: 'k' }, 'Caricamento dati…'))]));
    fill($('mese'), [el('div', { class: 'note' }, 'Caricamento del capitolo…')]);
    if (S.view === 'home') renderHome();
    if (S.view === 'pat') renderPatrimonio();
    return;
  }
  chartDefaults();
  if (S.view === 'home') renderHome();
  if (S.view === 'analisi') renderAnalisiHub();
  if (S.view === 'mese') renderMese();
  if (S.view === 'and') renderAndamento();
  if (S.view === 'cmp') renderConfronto();
  if (S.view === 'pat') renderPatrimonio();
}
function warnBox(target, keys) {
  const av = (S.stats.avvisi || []).filter(a => keys.some(k => a.indexOf(k) === 0));
  fill($(target), av.length ? [el('div', { class: 'warn', style: 'margin-bottom:12px' }, av.join(' '))] : []);
}
function kpi(label, value, sub, swatch) {
  return el('div', { class: 'kpi' },
    el('div', { class: 'k' }, (window.Icone && Icone.perEtichetta(label, 18)) ? svgIco(Icone.perEtichetta(label, 18)) : swatch ? el('span', { class: 'sw', style: 'background:' + swatch }) : null, label),
    el('div', { class: 'v' }, value), sub ? el('div', { class: 'dlt' }, sub) : null);
}

/* ======================= HOME e ANALISI (09/12/2026, design scuro caldo) =======================
   Le pagine nuove usano solo le classi di ds/ds.css e le icone di ds/icone.js (window.Icone). */
const svgIco = html => { const sp = el('span', { class: 'ico', 'aria-hidden': 'true', style: 'display:contents' }); sp.innerHTML = html; return sp; };
const frecciaDs = () => svgIco('<svg class="freccia" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M9 6l6 6-6 6"/></svg>');
const tesseraDs = (titolo, corpo, destra, sotto) => el('section', { class: 'tessera' },
  el('div', { class: 'tessera__testa' }, el('span', { class: 'tessera__titolo' }, titolo), destra || null),
  sotto ? el('div', { class: 'tessera__sotto' }, sotto) : null, el('div', { class: 'tessera__corpo' }, corpo));
const linkDs = (testo, vista) => el('a', { class: 'collegamento', href: '#', onclick: e => { e.preventDefault(); go(vista); } }, testo);
const rigaLinkDs = (distintivo, classe, titolo, sotto, azione) => el('a', { class: 'tessera riga-link', href: '#', onclick: e => { e.preventDefault(); azione(); } },
  el('span', { class: 'distintivo distintivo--grande ' + classe }, distintivo),
  el('div', { class: 'riga-link__testi' }, el('div', { class: 'riga-link__titolo' }, titolo), el('div', { class: 'sotto' }, sotto)), frecciaDs());
const icoCategoria = (...testi) => { const k = window.Icone && Icone.chiaveCategoria(...testi); return k ? svgIco(Icone.categoria(k, 20)) : null; };
// nome dell'utente per avatar e saluto (dall'accesso, se c'è)
function nomeUtente() { const u = (($('lockUser') || {}).value || '').trim(); return u ? u[0].toUpperCase() + u.slice(1) : ''; }

function renderHome() {
  const box = $('home'); if (!box) return;
  const oggi = new Date(), kOra = mk(oggi.getFullYear(), oggi.getMonth() + 1), nome = nomeUtente();
  const giorno = oggi.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
  const avatar = el('button', { type: 'button', class: 'avatar', 'aria-label': 'Profilo e strumenti', onclick: () => apriProfilo() }, (nome || 'F')[0]);
  const cerca = el('button', { type: 'button', class: 'tasto-tondo', 'aria-label': 'Cerca', onclick: () => { go('mov'); setTimeout(() => { const q = $('movQ'); if (q) q.focus(); }, 50); } },
    svgIco('<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>'));
  const parti = [el('div', { class: 'intestazione' }, avatar,
    el('div', { class: 'intestazione__testi' }, el('div', { class: 'etichetta' }, giorno[0].toUpperCase() + giorno.slice(1)), el('div', { style: 'font-size:20px;font-weight:900' }, nome ? 'Ciao ' + nome : 'Le tue finanze')), cerca)];
  if (!S.stats) { parti.push(sagome(3)); fill(box, parti); return; }

  // il mese in corso: speso finora, stima a fine mese e media (dalle operazioni, se già caricate)
  const tot = totaliMese(filtered()), nomeMeseOra = MESI_LUNGHI[kOra % 12];
  const P = S.an && S.an.ops && S.an.ops.length ? calcolaProiezione() : null;
  const speso = P ? P.finora : (tot[kOra] ? tot[kOra].u : 0), giorniMese = new Date(oggi.getFullYear(), oggi.getMonth() + 1, 0).getDate();
  const stima = P ? P.proiezione : null, media = P && P.mesiMedia ? P.mediaFine : null;
  const pctBarra = stima ? Math.min(100, speso / stima * 100) : Math.min(100, oggi.getDate() / giorniMese * 100);
  parti.push(el('section', { class: 'tessera' },
    el('div', { class: 'tessera__testa', style: 'align-items:center' }, el('span', { class: 'etichetta' }, nomeMeseOra + ' finora'), el('span', { class: 'pillola' }, 'giorno ' + oggi.getDate() + ' di ' + giorniMese)),
    el('div', { class: 'cifra cifra--grande', style: 'margin-top:2px' }, numeroConta('home-speso', speso, x => Math.round(x) ? '−' + eur0(x) : eur0(0))),
    el('div', { class: 'etichetta', style: 'font-size:13px' }, 'uscite', stima !== null ? [' · stima a fine mese ', el('span', { class: 't-testo' }, eur0(stima))] : '', media !== null ? ' · media ' + eur0(media) : ''),
    el('div', { class: 'barra barra--alta barra--giallo', style: 'margin-top:10px' }, el('span', { style: 'width:' + pctBarra.toFixed(1) + '%' })),
    el('div', { class: 'scala' }, el('span', null, 'speso'), el('span', null, stima !== null ? 'stima' : 'fine mese'))));

  // cose da controllare (Salute dei dati), solo quelle non ignorate
  if (S.an && S.an.ops && S.an.ops.length > 0 && S.an.ops[0].length > 6) {
    try {
      const ign = (S.an.imp && S.an.imp.ignora) || {};
      const att = controlliOperazioni().map(c => ({ t: c.titolo, n: c.voci.filter(v => !ign[v.key]).length })).filter(c => c.n);
      const n = att.reduce((t, c) => t + c.n, 0);
      if (n) parti.push(rigaLinkDs(String(n), 'distintivo--rosso', n === 1 ? '1 cosa da controllare' : n + ' cose da controllare',
        att.slice(0, 3).map(c => c.n + ' ' + c.t.toLowerCase()).join(' · '), () => go('carte')));
    } catch (e) { /* i controlli restano disponibili dal profilo */ }
  }
  // il mese appena concluso: nei primi giorni la proposta di chiuderlo, poi il riepilogo
  const daChiudere = meseDaChiudere();
  if (daChiudere !== null) parti.splice(1, 0, tesseraChiusura(daChiudere));
  const prec = tot[kOra - 1];
  if (daChiudere === null && prec && (prec.e || prec.u)) {
    const r = prec.e - prec.u;
    parti.push(rigaLinkDs(r >= 0 ? '!!' : '?!', r >= 0 ? 'distintivo--teal' : 'distintivo--giallo', MESI_LUNGHI[(kOra - 1) % 12] + ': ' + signed(r),
      'entrate ' + eur0(prec.e) + ' · uscite ' + eur0(prec.u), () => go('and')));
  }
  // finanziamenti: la prossima rata se scade entro una settimana
  try { const pr = finProssima(); if (pr && pr.giorni <= 7) parti.push(rigaLinkDs(String(Number(pr.r.d.slice(8))), 'distintivo--giallo',
    (pr.giorni <= 0 ? 'Rata ' : 'Rata tra ' + pr.giorni + (pr.giorni === 1 ? ' giorno' : ' giorni') + ' · ') + eur(pr.r.rata), pr.f.nome + ' · ' + giornoBreve(pr.r.d) + (pr.f.conto ? ' · ' + pr.f.conto : ''), () => apriFin(pr.f.id))); } catch (e) { /* nessun finanziamento */ }
  // budget del mese: le tre categorie più vicine al tetto
  const bud = S.an && S.an.imp && S.an.imp.budget || {};
  if (S.an && Object.keys(bud).length) {
    const spesoCat = {};
    anOps().filter(o => o.k === kOra && o.imp < 0 && spesa(o)).forEach(o => { spesoCat[o.pad] = (spesoCat[o.pad] || 0) - o.imp; });
    const righe = Object.keys(bud).filter(p => bud[p] > 0).map(p => ({ p, s: spesoCat[p] || 0, b: bud[p] })).sort((a, b) => b.s / b.b - a.s / a.b).slice(0, 3);
    parti.push(tesseraDs('Budget di ' + nomeMeseOra.toLowerCase(), righe.map(x => {
      const pct = x.s / x.b * 100, col = pct > 100 ? 'rosso' : pct >= 80 ? 'giallo' : 'verde';
      return el('div', { class: 'riga-budget', style: 'cursor:pointer', onclick: () => vediMovimenti({ titolo: x.p + ' · ' + nomeMeseOra.toLowerCase(), padre: x.p, dal: iso(oggi).slice(0, 8) + '01', al: iso(oggi), tipo: 'uscite' }) }, el('span', { class: 'riga-budget__nome' }, icoCategoria(x.p), x.p),
        el('div', { class: 'barra barra--' + col }, barraSpan(pct)),
        el('span', { class: 'riga-budget__valore' }, Math.round(x.s) + ' / ' + Math.round(x.b)));
    }), linkDs('Tutti', 'an-budget')));
  }
  // 10/12/2026: investimenti, con la variazione dall'ultimo prezzo salvato e il titolo che si è mosso di più
  { const t = tesseraInvestimenti(); if (t) parti.push(t); }
  // ultime operazioni (comprese quelle in coda)
  if (S.cfg) {
    const ult = conCoda(S.cfg.recent || []).slice(0, 3);
    parti.push(tesseraDs('Ultime operazioni', ult.length ? ult.map(r => el('div', { class: 'voce', 'data-nuova': voceNuova(r) ? '1' : null, style: 'cursor:pointer', onclick: () => apriDettaglio(r) },
      el('span', { class: 'icona-tessera icona-tessera--piccola' }, icoCategoria(r.cat, r.padre, r.desc)),
      el('div', { class: 'voce__testi' }, el('div', { class: 'voce__titolo' }, r.desc || r.cat), el('div', { class: 'voce__sotto' }, (r.attesa ? r.attesa + ' · ' : '') + r.data + ' · ' + r.cat + ' · ' + r.conto)),
      el('span', { class: 'voce__valore' + (r.importo > 0 ? ' t-verde' : '') }, (r.importo > 0 ? '+' : '') + eur(r.importo)))) : [el('div', { class: 'home-vuota' }, 'Nessuna operazione')],
      linkDs('Movimenti', 'mov')));
  }
  const last = store.get('lastSync', null), on = netOnline && navigator.onLine;
  parti.push(el('div', { class: 'stato-sync' }, el('span', { class: 'pallino', style: on ? '' : 'background:var(--muto)' }),
    (on ? 'Online' : 'Offline') + (last ? ' · aggiornato ' + quandoFa(last) : '') + (matchMedia('(pointer: coarse)').matches ? ' · trascina giù per aggiornare' : '')));
  fill(box, parti);
  // le operazioni servono a stima, controlli e budget: se mancano o sono vecchie le carico e ridisegno
  if (!S.an || Date.now() - (S.an.ts || 0) > 3 * 60e3) caricaOperazioni(false).then(() => { if (S.view === 'home') renderHome(); }).catch(() => {});
}

function renderAnalisiHub() {
  const box = $('analisi'); if (!box || !S.stats) return;
  const tot = totaliMese(filtered()), ora = new Date(), kOra = mk(ora.getFullYear(), ora.getMonth() + 1);
  const mesi = Array.from({ length: 12 }, (_, i) => kOra - 12 + i), dati = mesi.map(k => tot[k] || { e: 0, u: 0 });
  const E = dati.reduce((t, m) => t + m.e, 0), U = dati.reduce((t, m) => t + m.u, 0);
  const ris = dati.map(m => m.e - m.u), maxR = Math.max(1, ...ris.map(Math.abs));
  const ord = ris.slice().sort((a, b) => a - b), mediana = ord[6] || 0;
  const w = 300, h = 90, bw = (w - 10) / 12;
  let barre = '';
  ris.forEach((r, i) => { const hh = Math.max(2, Math.abs(r) / maxR * (h - 24)), x = 5 + i * bw + bw * .15;
    barre += '<rect' + (r < 0 ? ' class="giu"' : '') + ' x="' + x.toFixed(1) + '" y="' + (r >= 0 ? h - 18 - hh : h - 18).toFixed(1) + '" width="' + (bw * .7).toFixed(1) + '" height="' + hh.toFixed(1) + '" rx="3" style="fill:var(--' + (r < 0 ? 'rosso' : r > mediana * 1.5 && r > 0 ? 'giallo' : 'verde') + ')"/>' +
      '<text x="' + (x + bw * .35).toFixed(1) + '" y="' + (h - 4) + '" text-anchor="middle">' + MESI[mesi[i] % 12][0] + '</text>'; });
  const grafico = svgIco('<svg class="grafico" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="Risparmio mensile negli ultimi 12 mesi">' + barre + '</svg>');
  const val = (l, v, c) => el('div', null, el('div', { class: 'etichetta' }, l), el('div', { style: 'font-size:17px;font-weight:900', class: c || '' }, v));
  const andamento = el('a', { class: 'tessera', href: '#', onclick: e => { e.preventDefault(); go('and'); } },
    el('div', { class: 'tessera__testa', style: 'align-items:center' }, el('span', { class: 'tessera__titolo' }, 'Andamento'), frecciaDs()),
    el('div', { style: 'display:flex;gap:16px;margin:6px 0 8px' }, val('Entrate', eur0(E), 't-verde'), val('Uscite', eur0(U), 't-arancio'), val('Tasso', E ? ((E - U) / E * 100).toLocaleString('it-IT', { maximumFractionDigits: 1 }) + '%' : '—')), grafico);
  const a = tot[kOra - 1] || { u: 0 }, b = tot[kOra - 2] || { u: 0 }, d = a.u - b.u;
  const confronto = rigaLinkDs('▲', 'distintivo--giallo', 'Confronto periodi',
    MESI_LUNGHI[(kOra - 1) % 12] + ' vs ' + MESI_LUNGHI[(kOra - 2) % 12].toLowerCase() + ': uscite ' + signed(d) + (b.u ? ' (' + pct(d / b.u * 100, 1) + ')' : ''), () => go('cmp'));
  const strumento = (k, t, sotto, vista) => el('a', { class: 'strumento', href: '#', onclick: e => { e.preventDefault(); go(vista); } },
    svgIco(Icone.strumento(k, 32)), el('div', null, el('div', { class: 'strumento__titolo' }, t), el('div', { class: 'strumento__sotto' }, sotto)));
  fill(box, [el('div', { class: 'etichetta' }, 'Ultimi 12 mesi'), andamento, confronto,
    el('div', { class: 'sezione' }, 'Spese'),
    el('div', { class: 'griglia' }, strumento('budget', 'Budget', 'Tetto mensile per categoria', 'an-budget'), strumento('proj', 'Proiezione del mese', 'Stima delle spese a fine mese', 'an-proj'),
      strumento('fisse', 'Fisse e variabili', 'Quanto costa vivere ogni mese', 'an-fisse'), strumento('ric', 'Ricorrenti', 'Abbonamenti e spese che si ripetono', 'an-ric'),
      strumento('ancat', 'Una categoria', 'Segui una voce nel tempo', 'an-cat'), strumento('cf', 'Cash flow per conto', 'Entrate e uscite di un conto', 'an-cf')),
    el('div', { class: 'sezione' }, 'Nel tempo'),
    el('div', { class: 'griglia' }, strumento('yoy', 'Anno su anno', 'Dall\'inizio dell\'anno contro l\'anno prima', 'an-yoy'), strumento('stag', 'Stagionalità', 'I mesi in cui spendi di più', 'an-stag'),
      strumento('tasso', 'Tasso di risparmio', 'Percentuale mese per mese', 'an-tasso'), strumento('730', 'Spese per il 730', 'Spese detraibili dell\'anno', 'an-730'))]);
}
// icone della barra in basso e iniziale dell'avatar
function preparaBarra() {
  if (!window.Icone) return;
  document.querySelectorAll('#nav [data-icona]').forEach(sp => { sp.innerHTML = Icone.scheda(sp.dataset.icona); });
  const n = nomeUtente(); $('btnMenu').textContent = $('navAvatar').textContent = (n || 'F')[0];
  const b = document.querySelector('#nav [data-view="' + schedaDi(S.view) + '"]'); if (b) b.setAttribute('aria-current', 'page');
}
preparaBarra();

/* ======================= MOVIMENTI (09/12/2026, design scuro caldo) =======================
   Ricerca veloce, coda offline, operazioni raggruppate per giorno. Tocca per modificare,
   scorri a sinistra per eliminare: l'eliminazione parte dopo 5 secondi e si può annullare. */
const lenteSvg = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';
const indietroSvg = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg>';
S.movF = { q: '', mese: false, tipo: 'tutte', conto: 'tutti', n: 60 };
S.movNascoste = new Set(); // eliminate in attesa dei 5 secondi
S.elim = null;
const chiaveOp = r => r.cid ? 'c:' + r.cid : 'i:' + r.id;

// tutte le operazioni conosciute: quelle di Analisi (se scaricate) più le ultime dall'avvio, poi la coda sopra
function movBase() {
  const rec = (S.cfg && S.cfg.recent) || [];
  if (!S.an || !S.an.ops || !S.an.ops.some(o => o[6] !== undefined && o[6] !== null && o[6] !== '')) return rec;
  const perId = {}; rec.forEach(r => { perId[String(r.id)] = r; });
  const visti = new Set(), out = [];
  sdOps().forEach(o => {
    if (o.id === undefined || o.id === null || o.id === '') return; // copia locale di una appena salvata: c'è già tra le ultime
    const k = String(o.id); visti.add(k);
    out.push(perId[k] || { id: o.id, row: 0, iso: o.d, data: fmtD(o.d), conto: o.conto, importo: o.imp, cat: o.fig, padre: o.pad, desc: o.desc, extra: o.extra });
  });
  rec.forEach(r => { if (!visti.has(String(r.id))) out.push(r); });
  return out.sort((a, b) => isoDa(b).localeCompare(isoDa(a)) || (Number(b.id) || 0) - (Number(a.id) || 0));
}
function movLista() {
  const F = S.movF, parole = norm(F.q).split(' ').filter(Boolean), oggi = iso(new Date());
  return conCoda(movBase()).filter(r => {
    if (S.movNascoste.has(chiaveOp(r))) return false;
    const d = isoDa(r), D = F.drill;
    if (D && ((D.padre && (r.padre || padreOf[r.cat]) !== D.padre) || (D.fig && r.cat !== D.fig) || (D.dal && d < D.dal) || (D.al && d > D.al))) return false;
    if (F.mese && d.slice(0, 7) !== oggi.slice(0, 7)) return false;
    if (F.tipo === 'uscite' && r.importo >= 0) return false;
    if (F.tipo === 'entrate' && r.importo <= 0) return false;
    if (F.conto !== 'tutti' && r.conto !== F.conto) return false;
    if (parole.length) { const t = norm([r.desc, r.extra, r.cat, r.padre, r.conto].join(' ')); if (!parole.every(w => t.indexOf(w) >= 0)) return false; }
    return true;
  });
}
let movTimer = null;
function aggiornaMovPresto() { if (S.view !== 'mov') return; clearTimeout(movTimer); movTimer = setTimeout(renderMovimenti, 0); }
function apriMovimenti() {
  renderMovimenti();
  if (!S.an || Date.now() - (S.an.ts || 0) > 3 * 60e3) caricaOperazioni(false).then(() => { if (S.view === 'mov') renderMovimenti(); }).catch(() => { /* restano le ultime dall'avvio */ });
}
function giornoLeggibile(d) {
  const o = new Date(), ie = new Date(); ie.setDate(ie.getDate() - 1);
  const [y, m, g] = d.split('-').map(Number), lungo = g + ' ' + MESI_LUNGHI[m - 1].toLowerCase() + (y !== o.getFullYear() ? ' ' + y : '');
  return d === iso(o) ? 'Oggi' : d === iso(ie) ? 'Ieri · ' + lungo : lungo;
}
const conSegno = v => (v > 0 ? '+' : '') + eur(v);

function renderMovimenti() {
  const box = $('mov'); if (!box || !S.cfg) return;
  const F = S.movF;
  if (!$('movQ')) { // intestazione e ricerca create una volta sola: la casella non perde il fuoco mentre scrivi
    const q = el('input', { id: 'movQ', type: 'search', placeholder: 'Cerca: amazon, pizza, bolletta…', 'aria-label': 'Cerca tra i movimenti', autocomplete: 'off', value: F.q });
    q.oninput = () => { clearTimeout(movTimer); movTimer = setTimeout(() => { F.q = q.value; F.n = 60; renderMovimenti(); }, 150); };
    const importa = el('button', { type: 'button', class: 'tasto-testo', onclick: () => go('imp') }, window.Icone ? svgIco(Icone.strumento('imp', 18)) : null, 'Importa');
    fill(box, [el('div', { class: 'intestazione' }, el('div', { class: 'intestazione__testi' }, el('h1', null, 'Movimenti')), importa),
      el('label', { class: 'cerca' }, svgIco(lenteSvg), q), el('div', { id: 'movFiltri', class: 'fila fila--scorre' }), el('aside', { id: 'movLato', class: 'mov-lato' }), el('div', { id: 'movCorpo', class: 'mov-corpo' })]);
  }
  const chip = (testo, on, azione, extra) => el('button', { type: 'button', class: 'chip chip--piccola chip--blu', 'aria-pressed': on ? 'true' : 'false', onclick: azione }, testo, extra || null);
  const conti = S.cfg.conti || [];
  fill($('movFiltri'), [
    chip('Filtri', false, () => { S.cerUi.q = F.q; S.cerUi.pannello = true; const c = $('cerQ'); if (c) c.value = F.q; go('cerca'); }),
    chip('Questo mese', F.mese, () => { F.mese = !F.mese; renderMovimenti(); }),
    chip(F.conto === 'tutti' ? 'Tutti i conti' : F.conto, F.conto !== 'tutti', () => { // ogni tocco passa al conto successivo
      const i = conti.indexOf(F.conto); F.conto = i + 1 < conti.length ? conti[i + 1] : 'tutti'; renderMovimenti(); }),
    chip('Solo uscite', F.tipo === 'uscite', () => { F.tipo = F.tipo === 'uscite' ? 'tutte' : 'uscite'; renderMovimenti(); }),
    chip('Solo entrate', F.tipo === 'entrate', () => { F.tipo = F.tipo === 'entrate' ? 'tutte' : 'entrate'; renderMovimenti(); })]);

  const parti = [], q = leggiCoda();
  if (F.drill) parti.push(el('section', { class: 'tessera tessera--filtro' }, el('div', { class: 'fila', style: 'flex-wrap:nowrap;gap:10px' },
    el('div', { style: 'flex:1;min-width:0' }, el('div', { class: 'etichetta' }, 'Filtrato dal grafico'), el('div', { class: 'riga-link__titolo' }, F.drill.titolo)),
    F.drill.da && F.drill.da !== 'mov' ? el('button', { type: 'button', class: 'bottone-piccolo bottone-piccolo--blu', onclick: () => { const da = F.drill.da; F.drill = null; go(da, true); } }, 'Torna al grafico') : null,
    el('button', { type: 'button', class: 'tasto-tondo', 'aria-label': 'Togli il filtro', onclick: () => { F.drill = null; renderMovimenti(); } }, '✕'))));
  if (q.length) { // coda offline
    const n = t => q.filter(x => x.t === t).length, cosa = [];
    if (n('add')) cosa.push(n('add') + (n('add') === 1 ? ' nuova' : ' nuove'));
    if (n('update')) cosa.push(n('update') + (n('update') === 1 ? ' modifica' : ' modifiche'));
    if (n('delete')) cosa.push(n('delete') + (n('delete') === 1 ? ' eliminazione' : ' eliminazioni'));
    const err = q[0].err;
    parti.push(el('section', { class: 'tessera tessera--attesa' }, el('div', { class: 'fila', style: 'flex-wrap:nowrap;gap:12px' },
      el('span', { class: 'distintivo distintivo--giallo' }, String(q.length)),
      el('div', { style: 'flex:1;min-width:0' }, el('div', { class: 'riga-link__titolo' }, q.length === 1 ? '1 in attesa di invio' : q.length + ' in attesa di invio'),
        el('div', { class: 'sotto' }, err ? 'Invio bloccato: ' + err : cosa.join(', ') + ' · partono quando torna la rete')),
      err ? el('button', { type: 'button', class: 'bottone-piccolo bottone-piccolo--rosso', onclick: scartaPrima }, 'Scarta')
        : el('button', { type: 'button', class: 'bottone-piccolo', onclick: flushQueue }, 'Invia ora'))));
  }
  const lista = movLista();
  const filtri = F.q || F.mese || F.tipo !== 'tutte' || F.conto !== 'tutti' || F.drill;
  // senza filtri i totali sono quelli del mese in corso
  const kOra = iso(new Date()).slice(0, 7), perTot = filtri ? lista : lista.filter(r => isoDa(r).slice(0, 7) === kOra);
  const ent = perTot.filter(r => r.importo > 0), usc = perTot.filter(r => r.importo < 0);
  const somma = a => a.reduce((t, r) => t + r.importo, 0), quante = a => a.length === 1 ? '1 operazione' : a.length + ' operazioni';
  const dove = filtri ? '' : ' a ' + MESI_LUNGHI[new Date().getMonth()].toLowerCase();
  const kpiDs = (et, v, nota, cl) => el('div', { class: 'tessera kpi' },
    el('div', { class: 'kpi__testa' }, window.Icone ? svgIco(Icone.perEtichetta(et, 20)) : null, el('span', { class: 'etichetta' }, et)),
    el('div', { class: 'cifra ' + cl }, v), el('div', { class: 'kpi__nota' }, nota));
  const lato = parti.splice(0); // filtro dal grafico, coda e totali: su schermo largo vanno nella colonna a destra
  lato.push(el('div', { class: 'griglia' }, kpiDs('Entrate', conSegno(somma(ent)), quante(ent) + dove, 't-verde'), kpiDs('Uscite', conSegno(somma(usc)), quante(usc) + dove, '')));
  // 10/12/2026: solo su schermo largo, dove vanno le uscite del periodo (tocca una categoria per vederne i movimenti)
  const perCat = {}; usc.filter(r => S.excl.indexOf(r.padre || padreOf[r.cat]) < 0).forEach(r => { const c = r.cat || 'Senza categoria'; perCat[c] = (perCat[c] || 0) - r.importo; });
  const cats = Object.entries(perCat).sort((a, b) => b[1] - a[1]), totUsc = cats.reduce((t, c) => t + c[1], 0);
  if (cats.length) lato.push(el('section', { class: 'tessera mov-cat' }, el('div', { class: 'etichetta' }, 'Dove vanno le uscite' + dove),
    el('div', { class: 'bars' }, barList(cats.slice(0, 6), totUsc, c => { if (!filtri) F.mese = true; F.drill = { titolo: c, fig: c, da: 'mov' }; F.n = 60; renderMovimenti(); }, null, 'out'))));
  fill($('movLato'), lato);

  if (!lista.length) parti.push(el('div', { class: 'tessera home-vuota' }, filtri ? 'Nessun movimento trovato: prova a togliere qualche filtro.' : 'Nessun movimento'));
  const giorni = [];
  lista.slice(0, F.n).forEach(r => { const d = isoDa(r), g = giorni[giorni.length - 1]; if (g && g.d === d) g.v.push(r); else giorni.push({ d, v: [r] }); });
  giorni.forEach(g => {
    parti.push(el('div', { class: 'gruppo' }, el('span', null, giornoLeggibile(g.d)), el('span', null, conSegno(somma(g.v)))));
    parti.push(el('div', { class: 'tessera tessera--stretta mov-lista' }, g.v.map(rigaMovimento)));
  });
  if (lista.length > F.n) parti.push(el('button', { type: 'button', class: 'bottone bottone--fantasma', onclick: () => { F.n += 100; renderMovimenti(); } }, 'Mostra altri ' + Math.min(100, lista.length - F.n)));
  if (lista.length) parti.push(el('div', { class: 'mov-nota' }, 'Tocca un movimento per aprirlo · scorri a sinistra per eliminarlo (puoi annullare)'));
  if (!S.an) parti.push(el('div', { class: 'mov-nota' }, 'Sto scaricando lo storico: per ora vedi le ultime operazioni.'));
  fill($('movCorpo'), parti);
}

function rigaMovimento(r) {
  const voce = el('div', { class: 'voce', tabindex: '0', role: 'button', 'aria-label': (r.desc || r.cat) + ', ' + eur(r.importo) + '. Invio per modificare, Canc per eliminare' },
    el('span', { class: 'icona-tessera icona-tessera--piccola' }, icoCategoria(r.cat, r.padre, r.desc)),
    el('div', { class: 'voce__testi' }, el('div', { class: 'voce__titolo' }, r.desc || r.cat || '(senza descrizione)'),
      el('div', { class: 'voce__sotto' }, [r.cat, r.conto].filter(Boolean).join(' · '), r.attesa ? [' · ', el('span', { class: 'pillola pillola--giallo' }, 'in attesa')] : null)),
    el('span', { class: 'voce__valore' + (r.importo > 0 ? ' t-verde' : '') }, conSegno(r.importo)));
  voce.onclick = () => { if (!voce._scorsa) apriDettaglio(r); };
  voce.onkeydown = e => { if (e.key === 'Enter') apriDettaglio(r); else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); eliminaConAnnulla(r); } };
  scorriPerEliminare(voce, r);
  return el('div', { class: 'scorri', 'data-nuova': voceNuova(r) ? '1' : null }, el('span', { class: 'scorri__fondo', 'aria-hidden': 'true' }, svgIco(CESTINO), 'Elimina'), voce);
}

const CESTINO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>';
// trascinamento orizzontale con il dito (o il mouse): oltre un terzo della riga l'operazione viene eliminata
function scorriPerEliminare(voce, r) {
  let x0 = null, y0 = 0, dx = 0, attivo = false;
  voce.addEventListener('pointerdown', e => { if (e.button) return; x0 = e.clientX; y0 = e.clientY; dx = 0; attivo = false; });
  voce.addEventListener('pointermove', e => {
    if (x0 === null) return;
    const mx = e.clientX - x0, my = e.clientY - y0;
    if (!attivo) {
      if (Math.abs(my) > 12) { x0 = null; return; } // sta scorrendo la pagina
      if (mx > -12) return;
      attivo = true; voce.setPointerCapture(e.pointerId); voce.parentNode.classList.add('scorri--attivo');
    }
    dx = Math.min(0, mx); voce.style.transform = 'translateX(' + dx + 'px)';
  });
  const fine = () => {
    if (x0 === null) return; x0 = null;
    if (!attivo) return;
    voce._scorsa = true; setTimeout(() => { voce._scorsa = false; }, 250);
    voce.style.transition = 'transform .18s ease-out';
    if (dx < -Math.min(120, voce.offsetWidth * 0.33)) { // 10/12/2026: la riga esce a sinistra, poi si chiude in altezza
      voce.style.transform = 'translateX(-105%)';
      setTimeout(() => { if (!moto()) { eliminaConAnnulla(r); return; } voce.parentNode.classList.add('scorri--chiude'); setTimeout(() => eliminaConAnnulla(r), 200); }, 170);
    }
    else { voce.style.transform = ''; setTimeout(() => { voce.style.transition = ''; voce.parentNode.classList.remove('scorri--attivo'); }, 200); }
  };
  voce.addEventListener('pointerup', fine);
  voce.addEventListener('pointercancel', fine);
}

/* ---- Annulla invece della doppia conferma (09/12/2026) ---- */
function mostraAvviso(testo, azione, alClic, durata) {
  const a = $('avviso');
  clearTimeout(mostraAvviso.t);
  $('avvisoTesto').textContent = testo;
  $('avvisoAzione').textContent = azione;
  $('avvisoAzione').onclick = alClic;
  a.classList.remove('hidden', 'avviso--esce', 'avviso--tempo'); void a.offsetWidth; // riparte l'animazione anche se era già visibile
  if (durata) { a.style.setProperty('--durata', durata + 'ms'); a.classList.add('avviso--tempo'); } // 10/12/2026: si vede quanto tempo resta per annullare
}
// 10/12/2026: l'avviso esce sfumando invece di sparire di colpo
function nascondiAvviso() {
  const a = $('avviso'); if (a.classList.contains('hidden')) return;
  clearTimeout(mostraAvviso.t);
  if (!moto()) { a.classList.add('hidden'); return; }
  a.classList.add('avviso--esce');
  mostraAvviso.t = setTimeout(() => a.classList.add('hidden'), 160);
}
function eliminaConAnnulla(r) {
  if (S.elim) confermaEliminazione(); // una alla volta: la precedente parte subito
  S.movNascoste.add(chiaveOp(r));
  S.elim = { r, timer: setTimeout(confermaEliminazione, 5000) };
  mostraAvviso((r.desc || r.cat) + ' ' + eur(r.importo) + ' eliminata', 'Annulla', annullaEliminazione, 5000);
  renderMovimenti();
}
function annullaEliminazione() {
  const e = S.elim; if (!e) return;
  clearTimeout(e.timer); S.elim = null;
  S.voceNuova = { chiave: chiaveOp(e.r), t: Date.now() }; // la riga torna al suo posto aprendo lo spazio
  S.movNascoste.delete(chiaveOp(e.r));
  nascondiAvviso(); renderMovimenti();
}
function confermaEliminazione() {
  const e = S.elim; if (!e) return;
  clearTimeout(e.timer); S.elim = null; nascondiAvviso();
  eliminaOperazione(e.r).finally(() => { S.movNascoste.delete(chiaveOp(e.r)); aggiornaMovPresto(); if (S.view === 'home') renderHome(); });
}
// chiudendo o nascondendo l'app l'eliminazione non va persa
window.addEventListener('pagehide', confermaEliminazione);
document.addEventListener('visibilitychange', () => { if (document.hidden) confermaEliminazione(); });

async function eliminaOperazione(r) {
  const staModificando = S.edit && (r.cid ? S.edit.cid === r.cid : String(S.edit.id) === String(r.id));
  if (r.cid) { // non ancora inviata: basta toglierla dalla coda
    scriviCoda(leggiCoda().filter(x => x.cid !== r.cid));
    if (staModificando) endEdit(true);
    renderPending(); renderRecent(); return;
  }
  try {
    if (codaAttiva()) throw new NetError('in coda');
    const res = await api('delete', { row: r.row || 0, id: r.id });
    if (res.recent) { S.cfg.recent = res.recent; store.set('init', S.cfg); }
    if (S.an) { S.an.ops = S.an.ops.filter(x => String(x[6]) !== String(r.id)); store.set('an', S.an); anCache.ops = null; }
    if (staModificando) endEdit(true);
    renderRecent(); datiCambiati();
  } catch (e) {
    if (e instanceof NetError) {
      if (staModificando) endEdit(true);
      accoda({ t: 'delete', id: r.id, row: r.row || 0 });
      toast(msgCoda(e, 'Eliminazione di #' + r.id + ' salvata'));
    } else { toast('Errore: ' + e.message + ' (l\'operazione non è stata eliminata)', true); renderRecent(); }
  }
}

/* ======================= INSERIMENTO RAPIDO (09/12/2026) =======================
   Il + apre il tastierino: passo 1 importo, data e conto; passo 2 descrizione con i suggerimenti
   (descrizioni già usate e categoria suggerita). Il salvataggio passa dal modulo completo, così
   coda offline, avviso budget e suggerimenti funzionano come prima. "Tutti i campi" apre il modulo. */
S.rap = null;
function nuovoRapido() {
  S.rap = { passo: 1, sign: -1, cifre: '', giorno: 0, conto: S.form.conto || (S.cfg && S.cfg.conti[0]) || '', desc: '', cat: null, catAuto: false, scelta: null,
    da: S.view === 'rapido' || S.view === 'ins' ? 'home' : S.view };
  go('rapido');
}
const rapImporto = () => parseAmount(S.rap.cifre) || 0;
function rapCifre() { // "1234,5" → "1.234,5"
  const c = S.rap.cifre || '0', [i, d] = c.split(',');
  return i.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (d !== undefined ? ',' + d : '');
}
// 10/12/2026: la cifra appena scritta entra dal basso (le altre restano ferme)
function rapCifreAnimate() {
  const t = rapCifre(), k = S.rap.ultimo;
  if (!k || k === '⌫' || !S.rap.cifre || !moto()) return t;
  return [t.slice(0, -1), el('span', { class: 'cifra-nuova' }, t.slice(-1))];
}
function rapTasto(k) {
  const R = S.rap; let c = R.cifre;
  if (k === '⌫') c = c.slice(0, -1);
  else if (k === ',') { if (c.indexOf(',') < 0) c = (c || '0') + ','; }
  else if (/^\d$/.test(k)) {
    if (/,\d\d$/.test(c) || (c.indexOf(',') < 0 && c.length >= 7)) return;
    c = (c === '0' ? '' : c) + k;
  } else return;
  R.cifre = c; R.ultimo = k; renderRapido(); R.ultimo = null;
}
document.addEventListener('keydown', e => { // tastiera fisica sul passo 1
  if (S.view !== 'rapido' || !S.rap || S.rap.passo !== 1 || e.ctrlKey || e.metaKey || e.altKey) return;
  if (/^\d$/.test(e.key)) rapTasto(e.key);
  else if (e.key === ',' || e.key === '.') rapTasto(',');
  else if (e.key === 'Backspace') rapTasto('⌫');
  else if (e.key === 'Enter') { S.rap.riga = !(rapImporto() > 0); S.rap.passo = 2; renderRapido(); }
  else if (/^[a-zà-ü+]$/i.test(e.key) && !(rapImporto() > 0)) { S.rap.riga = true; S.rap.testo = e.key; S.rap.passo = 2; renderRapido(); } // scrivi direttamente: si passa alla riga
  else return;
  e.preventDefault();
});
const rapGiorno = () => { const d = new Date(); d.setDate(d.getDate() + S.rap.giorno); return iso(d); };
const rapTitolo = () => S.rap.sign < 0 ? 'Nuova uscita' : 'Nuova entrata';
const rapTesta = (passo, indietro) => el('div', { class: 'intestazione' },
  el('button', { type: 'button', class: 'tasto-tondo', 'aria-label': 'Indietro', onclick: indietro }, svgIco(indietroSvg)),
  el('div', { class: 'intestazione__testi' }, el('div', { class: 'etichetta' }, 'Passo ' + passo + ' di 2'), el('h1', null, rapTitolo())));

function renderRapido() {
  const box = $('rapido'); if (!box) return;
  if (!S.rap) { nuovoRapido(); return; }
  const R = S.rap, col = R.sign < 0 ? 'arancio' : 'verde';
  box.dataset.tono = col;
  if (R.passo === 2) { renderRapido2(); return; }
  const chip = (t, on, az) => el('button', { type: 'button', class: 'chip chip--piccola' + (col === 'arancio' ? ' chip--arancio' : ''), 'aria-pressed': on ? 'true' : 'false', onclick: az }, t);
  const conti = (S.cfg && S.cfg.conti) || [];
  const seg = (t, s) => el('button', { type: 'button', 'aria-pressed': R.sign === s ? 'true' : 'false', onclick: () => { R.sign = s; renderRapido(); } }, t);
  fill(box, [
    rapTesta(1, () => { delete S.da.rapido; go(R.da || 'home', true); }),
    el('div', { class: 'segmenti' + (col === 'arancio' ? ' segmenti--arancio' : '') }, seg('Uscita', -1), seg('Entrata', 1)),
    el('div', { class: 'importo', 'aria-live': 'polite' }, el('span', { class: 'importo__valuta' }, '€'),
      el('span', { class: 'importo__cifra' + (R.cifre ? '' : ' t-muto') }, rapCifreAnimate()), el('span', { class: 'importo__cursore' })),
    el('div', { class: 'fila', style: 'justify-content:center' },
      chip('Oggi', R.giorno === 0, () => { R.giorno = 0; renderRapido(); }),
      chip('Ieri', R.giorno === -1, () => { R.giorno = -1; renderRapido(); }),
      conti.length ? chip(R.conto || 'Conto', true, () => { const i = conti.indexOf(R.conto); R.conto = conti[(i + 1) % conti.length]; renderRapido(); }) : null),
    el('div', { class: 'riempi' }),
    el('div', { class: 'tastierino' }, [...'123456789', ',', '0', '⌫'].map(k => el('button', { type: 'button', class: 'tasto' + (R.ultimo === k && moto() ? ' tasto--acceso' : ''), 'aria-label': k === '⌫' ? 'Cancella' : k === ',' ? 'Virgola' : k, onclick: () => rapTasto(k) }, k))),
    el('button', { type: 'button', class: 'bottone', onclick: () => { R.passo = 2; R.riga = !(rapImporto() > 0); renderRapido(); } }, 'Avanti')]);
}

// suggerimenti: descrizioni già usate che contengono il testo, poi le categorie suggerite dalle parole
function rapSuggerimenti() {
  const R = S.rap, t = norm(R.desc);
  if (!S.cfg) return [];
  const usate = (S.cfg.suggestions || []).filter(x => x.d && padreOf[x.g] && (!t || norm(x.d).indexOf(t) >= 0) && (!x.s || x.s === R.sign))
    .sort((a, b) => (norm(b.d).indexOf(t) === 0) - (norm(a.d).indexOf(t) === 0) || (b.n || 0) - (a.n || 0)).slice(0, 3)
    .map(x => ({ d: x.d, g: x.g, c: x.c, sotto: padreOf[x.g] + ' › ' + x.g + (x.n > 1 ? ' · usata ' + x.n + ' volte' : '') }));
  if (!t) return usate;
  const gia = new Set(usate.map(x => x.g));
  const cat = categorieSuggerite(R.desc).filter(x => !gia.has(x.g)).map(x => ({ g: x.g, sotto: padreOf[x.g] + ' › ' + x.g + ' · categoria suggerita', soloCat: true, punti: x.punti, quota: x.quota }));
  return usate.concat(cat).slice(0, 4);
}
/* 10/12/2026: scrivere tutto in una riga ("pizza 18 ristoranti ieri carta"), senza interfaccia nuova.
   Funziona quando arrivi alla descrizione senza importo (o scrivi lettere sul tastierino da computer):
   il numero è l'importo ("+" davanti = entrata), oggi/ieri/un giorno della settimana/3/12 la data,
   il nome di un conto il conto, il nome di una categoria la categoria; il resto è la descrizione.
   Niente machine learning: solo confronti con i tuoi conti, le tue categorie e le descrizioni già usate. */
const GIORNI_SETT = ['domenica', 'lunedi', 'martedi', 'mercoledi', 'giovedi', 'venerdi', 'sabato'];
function rapRiga(testo, ctx) {
  const tok = String(testo || '').trim().split(/\s+/).filter(Boolean), usato = tok.map(() => false), oggi = ctx.oggi || new Date();
  const out = { importo: null, segno: null, giorno: null, conto: null, cat: null, desc: '' };
  const n = t => norm(t);
  // importo: il primo numero (1.234,56 · 18,5 · 18€ · +200)
  for (let i = 0; i < tok.length && out.importo === null; i++) {
    const m = tok[i].match(/^([+-])?(?:€)?(\d{1,3}(?:\.\d{3})+|\d+)(?:[.,](\d{1,2}))?(?:€|eur|euro)?$/i);
    if (!m) continue;
    out.importo = Number(m[2].replace(/\./g, '') + (m[3] ? '.' + m[3] : ''));
    if (m[1] === '+') out.segno = 1; else if (m[1] === '-') out.segno = -1;
    usato[i] = true;
    if (tok[i + 1] && /^(€|eur|euro)$/i.test(tok[i + 1])) usato[i + 1] = true;
  }
  // data
  const offset = d => { const a = new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate()); return Math.round((d - a) / 864e5); };
  for (let i = 0; i < tok.length; i++) {
    if (usato[i]) continue;
    const t = n(tok[i]), t2 = i + 1 < tok.length ? t + ' ' + n(tok[i + 1]) : '';
    if (t2 === 'l altro ieri' || t2 === 'altro ieri') { out.giorno = -2; usato[i] = usato[i + 1] = true; continue; }
    if (t === 'l altroieri' || t === 'altroieri') { out.giorno = -2; usato[i] = true; continue; }
    if (t === 'oggi' || t === 'ieri') { out.giorno = t === 'oggi' ? 0 : -1; usato[i] = true; continue; }
    const g = GIORNI_SETT.indexOf(t);
    if (g >= 0) { out.giorno = -((oggi.getDay() - g + 7) % 7); usato[i] = true; continue; }
    const md = tok[i].match(/^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?$/);
    if (md) {
      let y = md[3] ? Number(md[3].length === 2 ? '20' + md[3] : md[3]) : oggi.getFullYear();
      let d = new Date(y, Number(md[2]) - 1, Number(md[1]));
      if (!md[3] && d > oggi) d = new Date(y - 1, Number(md[2]) - 1, Number(md[1]));
      if (d.getDate() === Number(md[1]) && offset(d) <= 0) { out.giorno = offset(d); usato[i] = true; }
    }
  }
  // nomi (conti, categorie): il gruppo di parole più lungo che corrisponde, tra quelle non ancora usate
  const cerca = nomi => {
    for (let len = 3; len >= 1; len--) for (let i = 0; i + len <= tok.length; i++) {
      if (usato.slice(i, i + len).some(Boolean)) continue;
      const fr = n(tok.slice(i, i + len).join(' '));
      if (fr.length < 3) continue;
      const trovato = nomi.find(x => n(x) === fr);
      if (trovato) return { nome: trovato, i, len };
    }
    return null;
  };
  const c = cerca(ctx.conti || []);
  if (c) { out.conto = c.nome; for (let k = 0; k < c.len; k++) usato[c.i + k] = true; }
  // descrizione già usata che inizia con quello che resta: la tengo intera (la categoria la propone il suggerimento)
  const resto = () => tok.filter((_, i) => !usato[i]).join(' ');
  const r0 = n(resto());
  const nota = r0.length >= 3 && (ctx.suggestions || []).some(x => x.d && n(x.d).indexOf(r0) === 0);
  if (!nota) {
    const figli = [], padri = {};
    (ctx.categorie || []).forEach(cp => { padri[cp.padre] = cp.figli; cp.figli.forEach(f => figli.push(f)); });
    let k = cerca(figli), cat = k ? k.nome : null;
    if (!k) {
      k = cerca(Object.keys(padri));
      if (k) { // categoria principale: la sottocategoria che usi di più, altrimenti la prima
        const fs = padri[k.nome] || [], uso = {};
        (ctx.suggestions || []).forEach(x => { if (fs.indexOf(x.g) >= 0) uso[x.g] = (uso[x.g] || 0) + (x.n || 1); });
        cat = fs.slice().sort((a, b) => (uso[b] || 0) - (uso[a] || 0))[0] || null;
      }
    }
    if (k && cat) {
      out.cat = cat;
      const senza = tok.filter((_, i) => !usato[i] && (i < k.i || i >= k.i + k.len)).join(' ');
      if (senza.trim()) for (let j = 0; j < k.len; j++) usato[k.i + j] = true; // se restasse vuota, il nome fa anche da descrizione
    }
  }
  out.desc = resto();
  return out;
}
function renderRapido2() {
  const R = S.rap, box = $('rapido');
  if (R.riga && R.base === undefined) R.base = { giorno: R.giorno, conto: R.conto, sign: R.sign };
  const inp = el('input', { id: 'rapDesc', class: 'input', value: R.riga ? (R.testo || '') : R.desc, autocomplete: 'off', placeholder: R.sign < 0 ? 'Es. Caffè e brioche' : 'Es. Rimborso cena', 'aria-label': 'Descrizione' });
  inp.oninput = () => {
    let catRiga = null;
    if (R.riga) { // 10/12/2026: una riga sola: importo, data, conto e categoria dal testo
      R.testo = inp.value;
      const P = rapRiga(inp.value, { conti: (S.cfg && S.cfg.conti) || [], categorie: (S.cfg && S.cfg.categorie) || [], suggestions: (S.cfg && S.cfg.suggestions) || [] });
      R.cifre = P.importo ? String(Math.round(P.importo * 100) / 100).replace('.', ',') : '';
      R.sign = P.segno || R.base.sign; R.giorno = P.giorno !== null ? P.giorno : R.base.giorno; R.conto = P.conto || R.base.conto;
      R.desc = P.desc ? P.desc[0].toUpperCase() + P.desc.slice(1) : ''; catRiga = P.cat; // come le altre descrizioni: maiuscola iniziale
      rapAggiornaTesta();
    } else R.desc = inp.value;
    if (R.catAuto) { R.cat = null; R.scelta = null; R.catAuto = false; } // la scelta automatica si rifà a ogni lettera
    else if (R.scelta && R.scelta.d && norm(R.scelta.d) !== norm(R.desc)) { R.scelta = null; R.cat = null; R.catManuale = false; }
    if (catRiga && !R.catManuale && padreOf[catRiga]) { R.cat = catRiga; R.catAuto = true; }
    renderRapidoSugg();
  };
  inp.onkeydown = e => { if (e.key === 'Enter' && rapDescrizione() && R.cat) salvaRapido(); };
  fill(box, [
    rapTesta(2, () => { R.passo = 1; renderRapido(); }),
    el('section', { class: 'tessera' }, el('div', { class: 'tessera__testa', style: 'align-items:center' },
      el('span', { id: 'rapImp', class: 'cifra', style: 'font-size:30px' }, (R.sign > 0 ? '+' : '') + eur(rapImporto())), el('span', { id: 'rapPill', class: 'pillola' }, rapPillola()))),
    el('label', { class: 'campo' }, el('span', { class: 'etichetta' }, R.sign < 0 ? 'Cosa hai pagato?' : 'Da dove arriva?'), inp),
    el('div', { id: 'rapSugg', class: 'rap-sugg' }),
    el('div', { id: 'rapFine', class: 'rap-fine' })]);
  if (R.riga && R.testo) { inp.oninput(); inp.focus(); const l = inp.value.length; inp.setSelectionRange(l, l); } else renderRapidoSugg(); // subito: le lettere successive vanno nel campo
  setTimeout(() => { if (document.activeElement !== inp) { inp.focus(); const l = inp.value.length; try { inp.setSelectionRange(l, l); } catch (e) { /* tipo senza cursore */ } } }, 30);
}
const rapPillola = () => (S.rap.giorno === 0 ? 'oggi' : S.rap.giorno === -1 ? 'ieri' : giornoBreve(rapGiorno())) + ' · ' + S.rap.conto;
function rapAggiornaTesta() {
  const R = S.rap, a = $('rapImp'), b = $('rapPill'), box = $('rapido');
  if (a) a.textContent = (R.sign > 0 ? '+' : '') + eur(rapImporto());
  if (b) b.textContent = rapPillola();
  if (box) box.dataset.tono = R.sign < 0 ? 'arancio' : 'verde';
}
function renderRapidoSugg() {
  const R = S.rap, lista = rapSuggerimenti();
  // la prima categoria suggerita, se sicura, è già scelta (come nel modulo completo)
  if (!R.cat && !R.catManuale && R.desc.trim()) {
    const top = lista.find(x => x.soloCat);
    // descrizione già usata che inizia con quello che hai scritto: la propongo già scelta
    const usata = lista.find(x => x.d && norm(x.d).indexOf(norm(R.desc)) === 0 && norm(R.desc).length >= 3);
    if (usata) { R.cat = usata.g; R.scelta = usata; R.catAuto = true; }
    else if (top && (top.punti >= 40 || (top.quota >= 0.6 && top.punti >= 3))) { R.cat = top.g; R.catAuto = true; }
  }
  const scegli = x => {
    R.cat = x.g; R.catManuale = true; R.catAuto = false;
    if (x.d) { R.desc = x.d; R.scelta = x; R.riga = false; $('rapDesc').value = x.d; if (x.c && S.cfg.conti.indexOf(x.c) >= 0) R.conto = x.c; }
    renderRapido2();
  };
  const scheda = x => {
    const on = x.g === R.cat && (x.d ? !!(R.scelta && R.scelta.d === x.d) : !(R.scelta && R.scelta.d));
    return el('button', { type: 'button', class: 'tessera rap-scelta', 'aria-pressed': on ? 'true' : 'false', onclick: () => scegli(x) },
      el('span', { class: 'icona-tessera' }, icoCategoria(x.g, padreOf[x.g], x.d)),
      el('span', { class: 'voce__testi' }, el('span', { class: 'voce__titolo' }, x.d || x.g), el('span', { class: 'voce__sotto' }, x.sotto)),
      on ? el('span', { class: 'distintivo distintivo--verde' }, '✓') : null);
  };
  const parti = lista.map(scheda);
  // categoria scelta a mano o non tra i suggerimenti: chip delle frequenti
  const freq = ((S.cfg && S.cfg.frequenti) || []).filter(f => padreOf[f]);
  if (R.cat && !lista.some(x => x.g === R.cat) && freq.indexOf(R.cat) < 0) freq.unshift(R.cat);
  parti.push(el('div', { class: 'etichetta', style: 'margin-top:4px' }, 'Categoria'),
    el('div', { class: 'fila' }, freq.slice(0, 8).map(f => el('button', { type: 'button', class: 'chip chip--piccola', 'aria-pressed': f === R.cat ? 'true' : 'false', onclick: () => { R.cat = f; R.catManuale = true; renderRapidoSugg(); } }, f))));
  fill($('rapSugg'), parti);

  // budget della categoria e salvataggio
  const fine = [], imp = rapImporto(), padre = R.cat ? padreOf[R.cat] : null;
  const tetto = padre && S.an && S.an.imp && (S.an.imp.budget || {})[padre];
  if (R.sign < 0 && tetto > 0) {
    const k = rapGiorno().slice(0, 7), prima = anOps().filter(o => o.d.slice(0, 7) === k && o.pad === padre && o.imp < 0 && spesa(o)).reduce((t, o) => t - o.imp, 0);
    const dopo = prima + imp, pct = dopo / tetto * 100;
    fine.push(el('section', { class: 'tessera' }, el('div', { class: 'fila', style: 'flex-wrap:nowrap;gap:12px' }, icoCategoria(padre),
      el('div', { style: 'flex:1' }, el('div', { style: 'font-size:13px;font-weight:800' }, 'Budget ' + padre + ': ' + eur(prima) + ' → ' + eur(dopo) + ' di ' + eur0(tetto)),
        el('div', { class: 'barra barra--' + (pct > 100 ? 'rosso' : pct >= 80 ? 'giallo' : 'verde'), style: 'margin-top:6px' }, barraSpan(pct))))));
  }
  const ok = rapDescrizione() && R.cat && imp > 0;
  fine.push(el('button', { type: 'button', id: 'rapSalva', class: 'bottone', disabled: ok ? null : '', onclick: salvaRapido },
    ok ? 'Salva · ' + R.cat + ' ' + eur(imp) : !rapDescrizione() ? 'Scrivi una descrizione' : !R.cat ? 'Scegli una categoria' : 'Manca l\'importo'));
  fine.push(el('div', { class: 'mov-nota' }, 'Vuoi cambiare data o aggiungere una nota? ', el('a', { href: '#', class: 'collegamento', onclick: e => { e.preventDefault(); compilaModulo(); go('ins'); } }, 'Tutti i campi')));
  fill($('rapFine'), fine);
}
// descrizione da salvare: quella suggerita e scelta (anche se hai scritto solo l'inizio) o il testo scritto
function rapDescrizione() { const R = S.rap; return (R.scelta && R.scelta.d ? R.scelta.d : R.desc).trim(); }
// porta i dati del rapido nel modulo completo (che fa il salvataggio vero)
function compilaModulo() {
  const R = S.rap;
  if (S.edit) endEdit(true);
  setSign(R.sign, true);
  $('amount').value = R.cifre;
  $('desc').value = rapDescrizione();
  S.form.catSugg = []; S.form.catManuale = false; S.form.catAuto = false; renderCatSugg();
  if (R.cat && padreOf[R.cat]) setCategory(R.cat); else { S.form.cat = null; S.form.padre = null; renderCats(); }
  setConto(R.conto); setDate(R.giorno);
  S.form.descToccata = !!rapDescrizione();
  validate();
}
async function salvaRapido() {
  const R = S.rap, b = $('rapSalva');
  compilaModulo();
  if (!validate()) { go('ins'); return; }
  if (b) { b.disabled = true; b.textContent = 'Salvataggio…'; }
  await $('save').onclick();
  if ($('desc').value) { go('ins'); return; } // errore: il modulo resta compilato per riprovare
  await spuntaSalvato($('rapSalva'), 320); // 10/12/2026: la spunta verde, poi il foglio si chiude
  S.rap = null;
  delete S.da.rapido; go(R.da || 'home', true);
}

/* ======================= PROFILO (09/12/2026) =======================
   Si apre dall'avatar e prende il posto del menu laterale: dati, sicurezza, aspetto, backup, collegamento. */
S.prof = { backup: null };
function rigaProfilo(icona, titolo, sotto, azione, destra) {
  const r = el(azione ? 'a' : 'div', { class: 'riga-profilo', href: azione ? '#' : null, onclick: azione ? e => { e.preventDefault(); azione(); } : null },
    window.Icone && icona ? svgIco(Icone.strumento(icona, 28)) : null,
    el('div', { class: 'riga-profilo__testi' }, el('div', { class: 'voce__titolo' }, titolo), sotto ? el('div', { class: 'voce__sotto' }, sotto) : null),
    destra !== undefined ? destra : frecciaDs());
  return r;
}
async function renderProfilo() {
  const box = $('profilo'); if (!box) return;
  if (box.contains($('pwdForm'))) $('accBox').appendChild($('pwdForm')); // il modulo password torna al suo posto prima di ridisegnare
  const nome = nomeUtente(), a = accLocale(), cfg = store.get('cfg', null);
  const last = store.get('lastSync', null), on = netOnline && navigator.onLine;
  const ign = (S.an && S.an.imp && S.an.imp.ignora) || {};
  let nCtrl = 0;
  try { if (S.an && S.an.ops && S.an.ops.length && S.an.ops[0].length > 6) nCtrl = controlliOperazioni().reduce((t, c) => t + c.voci.filter(v => !ign[v.key]).length, 0); } catch (e) { /* controlli non disponibili */ }
  const nCat = S.cfg ? S.cfg.categorie.length : 0, nSub = S.cfg ? S.cfg.categorie.reduce((t, c) => t + c.figli.length, 0) : 0;
  const tema = store.get('theme', 'auto');
  const sezione = t => el('div', { class: 'sezione' }, t);
  const gruppo = righe => el('section', { class: 'tessera tessera--stretta' }, righe.filter(Boolean));
  const bioOk = a ? await bioDisponibile() : false;
  const interruttore = el('button', { type: 'button', class: 'interruttore', role: 'switch', 'aria-checked': a && a.bio ? 'true' : 'false', 'aria-label': 'Sblocco con l\'impronta',
    disabled: a && (a.bio || bioOk) ? null : '', onclick: async () => {
      if (a.bio) {
        if (NELL_APP) try { await invoke('archivio_impronta', { attiva: false }); } catch (e) { toast('Errore: ' + e, true); return; }
        store.set('auth', Object.assign({}, a, { bio: null, bioNo: true })); toast('Impronta disattivata');
      } else { try { await attivaImpronta(); toast('Impronta attivata'); } catch (e) { toast('Impronta non attivata', true); } }
      renderProfilo();
    } });
  const esci = el('button', { type: 'button', class: 'bottone-piccolo bottone-piccolo--rosso' }, 'Esci');
  esci.onclick = async () => {
    if (!confirmTwice(esci, 'Sicuro?')) return;
    try { await api('logoutTutti'); } catch (e) { toast('Errore: ' + e.message, true); return; }
    store.del('tok'); accessoOk = false; go('home'); mostraBlocco('accedi', 'Sei uscito da tutti i dispositivi: entra di nuovo con la password.');
  };
  const bk = S.prof.backup;
  const bkSotto = !bk ? 'Caricamento…' : bk.errore ? bk.errore
    : (bk.automatico ? 'Ogni ' + (GIORNI_IT[bk.giorno] || bk.giorno) + ' alle ' + bk.ora + ':00' : 'Automatico non attivo') +
      ' · ultimo ' + (bk.ultimo ? fmtDataOra(Date.parse(bk.ultimo.quando)) : 'mai') + (bk.daTenere ? ' · ' + bk.daTenere + ' copie' : '');
  const fondo = (S.cfg && S.cfg.utente) || nome;
  fill(box, [
    el('div', { class: 'intestazione' }, el('button', { type: 'button', class: 'tasto-tondo', 'aria-label': 'Indietro', onclick: indietro }, svgIco(indietroSvg)),
      el('div', { class: 'intestazione__testi' }, el('h1', null, 'Profilo'))),
    el('section', { class: 'tessera' }, el('div', { class: 'fila', style: 'flex-wrap:nowrap;gap:14px' },
      el('span', { class: 'avatar avatar--grande' }, (nome || 'F')[0]),
      el('div', { style: 'flex:1;min-width:0' }, el('div', { style: 'font-size:18px;font-weight:900' }, (a && a.utente) || fondo || 'Finanze'),
        el('div', { class: 'stato-sync' }, el('span', { class: 'pallino', style: on ? '' : 'background:var(--muto)' }),
          (on ? 'Online' : 'Offline') + (last ? ' · sincronizzato alle ' + new Date(last).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : ''))))),
    sezione('Dati'),
    gruppo([
      rigaProfilo('cat', 'Categorie', nCat ? nCat + ' padri · ' + nSub + ' sottocategorie' : 'Padri, sottocategorie e nuove voci', () => go('cat')),
      rigaProfilo('ctrl', 'Controlli', 'Salute dei dati e quadratura giroconti', () => go('sd'), nCtrl ? el('span', { class: 'distintivo distintivo--rosso' }, String(nCtrl)) : undefined),
      rigaProfilo('imp', 'Importa movimenti', 'Da estratto conto .xlsx', () => go('imp')),
      rigaProfilo('cc', 'Conti correnti', 'IBAN, ultima operazione e ultimo import', () => go('cc'))]),
    sezione('Sicurezza'),
    a ? gruppo([
      rigaProfilo('lock', 'Cambia password', 'Almeno ' + PWD_MIN + ' caratteri', () => { const f = $('pwdForm'); $('profPwd').appendChild(f); f.classList.toggle('hidden'); if (!f.classList.contains('hidden')) $('pwdOld').focus(); }),
      el('div', { id: 'profPwd' }),
      rigaProfilo('finger', 'Sblocco con l\'impronta', a.bio ? 'Attivo su questo dispositivo' : bioOk ? 'Non attivo' : 'Non disponibile su questo dispositivo', null, interruttore),
      rigaProfilo('lock', 'Blocca ora', 'Si blocca da solo dopo 5 minuti in background', () => blocca()),
      rigaProfilo('logout', 'Esci da tutti i dispositivi', 'Chiede conferma due volte', null, esci)])
      : gruppo([rigaProfilo('lock', 'Accesso non attivo', 'Aggiorna Code.gs e riapri l\'app per creare utente e password', null, null)]),
    sezione('Aspetto'),
    el('div', { class: 'segmenti segmenti--viola' }, [['auto', 'Automatico'], ['light', 'Chiaro'], ['dark', 'Scuro']].map(([v, t]) =>
      el('button', { type: 'button', 'aria-pressed': tema === v ? 'true' : 'false', onclick: () => { applyTheme(v, true); renderProfilo(); } }, t))),
    tabellaPalette(),
    sezione('Backup'),
    gruppo([rigaProfilo('cloud', 'Backup automatico', bkSotto, null, null),
      el('div', { class: 'fila', style: 'padding:0 0 12px' },
        el('button', { type: 'button', class: 'bottone-piccolo', id: 'profBk', onclick: backupOraProfilo }, 'Fai un backup ora'),
        bk && bk.cartella ? el('a', { class: 'chip chip--piccola', href: bk.cartella, target: '_blank', rel: 'noopener' }, 'Apri su Drive') : null)]),
    sezione('Collegamento'),
    gruppo([rigaProfilo('foglio', 'Script e chiave', cfg ? cfg.url.replace(/^https?:\/\//, '').replace(/\/macros\/s\/[^/]+\//, '/…/') + ' · chiave salvata' : 'Non collegato', () => showSetup(true))]),
    el('div', { class: 'mov-nota', style: 'font-weight:600' }, 'Finanze · i dati restano sul tuo foglio Google')]);
  if (!S.prof.backup) caricaBackupProfilo();
}
async function caricaBackupProfilo() {
  try { S.prof.backup = await api('backupInfo'); }
  catch (e) { S.prof.backup = { errore: e instanceof NetError ? 'Sei offline: stato non disponibile' : /sconosciuta|unknown|non valida/i.test(e.message) ? 'Aggiorna Code.gs per usare il backup' : 'Errore: ' + e.message }; }
  if (S.view === 'profilo') renderProfilo();
}
async function backupOraProfilo() {
  const b = $('profBk'); b.disabled = true; b.textContent = 'Backup in corso…';
  try {
    const r = await api('backupOra'); S.prof.backup = r;
    toast(r.appena.errori.length ? 'Backup fatto, ma con ' + r.appena.errori.length + ' file non salvati' : 'Backup fatto: ' + r.appena.salvati.length + ' file in ' + r.appena.nomeCartella, !!r.appena.errori.length);
  } catch (e) { toast((e instanceof NetError ? 'Sei offline: ' : 'Errore: ') + e.message, true); }
  if (S.view === 'profilo') renderProfilo();
}
function apriProfilo() { go('profilo'); }

// Budget proposti (tavola I-Budget-Proposti): media degli ultimi 6 mesi meno uno sconto, ritoccabile con − e +
function budgetProposti(padri, bud, media6) {
  const U = S.anUi, P = U.budProp;
  const cand = padri.filter(p => (media6[p] || 0) >= 5);
  const valore = p => P.val[p] !== undefined ? P.val[p] : bud[p] !== undefined ? bud[p] : Math.max(5, Math.round((media6[p] || 0) * (1 - P.sconto / 100) / 5) * 5);
  const tot = cand.reduce((t, p) => t + valore(p), 0), totMedia = cand.reduce((t, p) => t + (media6[p] || 0), 0);
  const chip = (t, sc) => el('button', { type: 'button', class: 'chip chip--piccola chip--arancio', 'aria-pressed': P.sconto === sc ? 'true' : 'false', onclick: () => { P.sconto = sc; P.val = {}; renderAn(); } }, t);
  const passo = (p, d) => { P.val[p] = Math.max(0, valore(p) + d); renderAn(); };
  fill($('anFiltri'), [el('button', { type: 'button', class: 'tasto-testo', onclick: () => { U.budProp = null; renderAn(); } }, 'Annulla')]);
  fill($('anBody'), [
    el('section', { class: 'tessera' }, el('div', { class: 'fila', style: 'flex-wrap:nowrap;gap:12px;align-items:flex-start' }, window.Icone ? svgIco(Icone.strumento('budget', 36)) : null,
      el('div', null, el('div', { style: 'font-size:16px;font-weight:900' }, 'Ti propongo dei tetti'),
        el('div', { class: 'voce__sotto', style: 'font-size:13px;line-height:1.45' }, 'Calcolati sulla media degli ultimi 6 mesi, arrotondati per stare un po\' sotto. Cambiali con − e +.')))),
    el('div', { class: 'fila', style: 'margin-top:14px' }, chip('Come la media', 0), chip('−5%', 5), chip('−10%', 10)),
    ...cand.map(p => { const k = window.Icone && Icone.chiaveCategoria(p);
      return el('section', { class: 'tessera' }, el('div', { class: 'fila', style: 'flex-wrap:nowrap;gap:12px' }, k ? svgIco(Icone.categoria(k, 30)) : null,
        el('div', { style: 'flex:1;min-width:0' }, el('div', { style: 'font-size:14.5px;font-weight:900' }, p), el('div', { class: 'voce__sotto' }, 'media 6 mesi ' + eur0(media6[p] || 0) + (bud[p] !== undefined ? ' · già impostato' : ''))),
        el('div', { class: 'passi' }, el('button', { type: 'button', 'aria-label': 'Meno ' + p, onclick: () => passo(p, -5) }, '−'), el('span', null, eur0(valore(p))), el('button', { type: 'button', 'aria-label': 'Più ' + p, onclick: () => passo(p, 5) }, '+')))); }),
    el('section', { class: 'tessera' }, el('div', { class: 'fila', style: 'justify-content:space-between' }, el('span', { class: 'voce__sotto', style: 'font-size:13px' }, 'Totale al mese'), el('span', { class: 'cifra', style: 'font-size:22px' }, eur0(tot))),
      el('div', { style: 'font-size:12px;font-weight:700;color:var(--' + (tot <= totMedia ? 'verde' : 'arancio') + '-testo)' }, signed(tot - totMedia).replace(/,\d+/, '') + ' rispetto a quanto spendi di solito')),
    el('button', { type: 'button', class: 'bottone', style: 'margin-top:14px', onclick: async e => {
      const b = e.currentTarget; b.disabled = true; b.textContent = 'Salvataggio…';
      try { for (const p of cand) if (bud[p] !== valore(p)) await anSalva('budget', p, valore(p)); toast('Budget salvati: ' + cand.length + ' categorie'); U.budProp = null; }
      catch (err) { toast('Errore: ' + err.message, true); }
      renderAn();
    } }, 'Usa questi budget')]);
}

/* ======================= FLUSSI DELLA RIGA I (09/12/2026) =======================
   Dettaglio movimento con Ripeti, pressione lunga sul + con le più frequenti,
   dal grafico ai movimenti già filtrati. */

// ---- Dettaglio movimento ----
function apriDettaglio(r) { S.det = r; go('det'); }
const azioneSvg = (p, col) => svgIco('<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" style="stroke:' + (col === 'corrente' ? 'currentColor' : 'var(--' + col + ')') + '">' + p + '</svg>');
function renderDettaglio() {
  const box = $('det'), r = S.det; if (!box) return;
  if (!r) { go('mov', true); return; }
  const k = norm(r.desc), altre = k ? movBase().filter(x => norm(x.desc) === k && chiaveOp(x) !== chiaveOp(r)).slice(0, 5) : [];
  let nota = '';
  if (altre.length >= 2) {
    const tutte = [r].concat(altre), media = tutte.reduce((t, x) => t + Math.abs(x.importo), 0) / tutte.length;
    const date = tutte.map(isoDa).sort(), giorni = Math.round((new Date(date[date.length - 1]) - new Date(date[0])) / 864e5 / (tutte.length - 1));
    nota = 'In media ' + eur0(media) + (giorni > 0 ? ' ogni ' + giorni + (giorni === 1 ? ' giorno' : ' giorni') : '');
  }
  const d = isoDa(r), [y, m, g] = d.split('-').map(Number);
  const azione = (svg, testo, cl, fn) => el('button', { type: 'button', class: 'azione' + (cl ? ' ' + cl : ''), onclick: fn }, svg, testo);
  fill(box, [
    el('div', { class: 'intestazione' }, el('button', { type: 'button', class: 'tasto-tondo', 'aria-label': 'Indietro', onclick: indietro }, svgIco(indietroSvg)),
      el('div', { class: 'intestazione__testi' }, el('div', { class: 'etichetta' }, r.cid ? 'Non ancora inviato' : 'Movimento #' + r.id), el('h1', null, r.desc || r.cat))),
    el('section', { class: 'tessera' }, el('div', { class: 'fila', style: 'flex-wrap:nowrap;gap:14px' },
      el('span', { class: 'icona-tessera' }, icoCategoria(r.cat, r.padre, r.desc)),
      el('div', { style: 'flex:1;min-width:0' }, el('div', { class: 'cifra' + (r.importo > 0 ? ' t-verde' : ''), style: 'font-size:30px' }, conSegno(r.importo)),
        el('div', { class: 'voce__sotto', style: 'font-size:13px' }, [r.padre && r.padre !== r.cat ? r.padre + ' › ' + r.cat : r.cat, r.conto, g + ' ' + MESI[m - 1].toLowerCase() + ' ' + y].filter(Boolean).join(' · ')),
        r.attesa ? el('span', { class: 'pillola pillola--giallo', style: 'margin-top:6px;display:inline-block' }, r.attesa) : null,
        r.extra ? el('div', { class: 'voce__sotto' }, 'Note: ' + r.extra) : null))),
    el('div', { class: 'fila azioni' },
      azione(azioneSvg('<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>', 'verde'), 'Ripeti oggi', 't-verde', () => ripeti(r)),
      azione(azioneSvg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>', 'blu'), 'Modifica', '', () => startEdit(r)),
      azione(azioneSvg('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', 'rosso'), 'Elimina', 't-rosso', () => { go('mov', true); eliminaConAnnulla(r); })),
    altre.length ? tesseraDs('Altre volte', altre.map(x => el('div', { class: 'voce', style: 'cursor:pointer', onclick: () => apriDettaglio(x) },
      el('span', { class: 'icona-tessera icona-tessera--mini' }, icoCategoria(x.cat, x.padre, x.desc)),
      el('div', { class: 'voce__testi' }, el('div', { class: 'voce__titolo' }, x.desc || x.cat), el('div', { class: 'voce__sotto' }, giornoLeggibile(isoDa(x)) + ' · ' + x.conto)),
      el('span', { class: 'voce__valore' + (x.importo > 0 ? ' t-verde' : '') }, conSegno(x.importo)))), null, nota) : null,
    el('div', { class: 'mov-nota' }, 'Ripeti crea lo stesso movimento con la data di oggi: cambi solo l\'importo se serve.')]);
}
// Ripeti: il tastierino parte con importo, descrizione, categoria e conto già scelti
function ripeti(r, salvaSubito) {
  const da = S.view === 'det' ? 'mov' : S.view;
  nuovoRapido();
  const R = S.rap;
  Object.assign(R, { da, sign: r.importo < 0 ? -1 : 1, cifre: r.importo ? Math.abs(r.importo).toFixed(2).replace('.', ',').replace(/,00$/, '') : '',
    desc: r.desc || '', cat: padreOf[r.cat] ? r.cat : null, catManuale: !!padreOf[r.cat], scelta: r.desc ? { d: r.desc, g: r.cat } : null,
    conto: S.cfg.conti.indexOf(r.conto) >= 0 ? r.conto : R.conto });
  if (salvaSubito && R.cifre && R.cat) { salvaRapido(); return; }
  renderRapido();
}

// ---- Pressione lunga sul +: le più frequenti ----
function frequenti() {
  const limite = iso(new Date(Date.now() - 120 * 864e5)), gruppi = {};
  movBase().forEach(r => {
    const k = norm(r.desc); if (!k || isoDa(r) < limite || !padreOf[r.cat]) return;
    (gruppi[k] = gruppi[k] || []).push(r);
  });
  return Object.values(gruppi).filter(g => g.length >= 2).sort((a, b) => b.length - a.length).slice(0, 4).map(g => {
    const ultimi = g.slice(0, 3).map(x => x.importo), fisso = ultimi.length >= 2 && ultimi.every(v => v === ultimi[0]);
    return { r: Object.assign({}, g[0], { importo: fisso ? g[0].importo : (g[0].importo < 0 ? -0 : 0) }), fisso, segno: g[0].importo < 0 ? -1 : 1, n: g.length };
  });
}
function apriPreferiti() {
  const lista = frequenti(), box = $('preferiti');
  if (!lista.length) { toast('Ancora nessuna operazione frequente: tocca + per inserirne una'); return; }
  fill($('preferitiLista'), [el('div', { class: 'preferiti__titolo' }, 'Le più frequenti · un tocco e salvi')].concat(lista.map(f => el('button', { type: 'button', class: 'tessera rap-scelta', onclick: () => {
      chiudiPreferiti();
      if (f.fisso) ripeti(f.r, true); else { ripeti(f.r); S.rap.cifre = ''; S.rap.segnoFisso = f.segno; S.rap.sign = f.segno; renderRapido(); }
    } },
    el('span', { class: 'icona-tessera' }, icoCategoria(f.r.cat, f.r.padre, f.r.desc)),
    el('span', { class: 'voce__testi' }, el('span', { class: 'voce__titolo' }, f.r.desc), el('span', { class: 'voce__sotto' }, f.r.cat + ' · ' + f.r.conto + (f.fisso ? '' : ' · importo da scrivere'))),
    el('span', { class: 'voce__valore' }, f.fisso ? eur(Math.abs(f.r.importo)) : '…')))));
  box.classList.remove('hidden');
}
function chiudiPreferiti() { $('preferiti').classList.add('hidden'); }
(function () {
  const piu = document.querySelector('#nav .scheda-piu'); if (!piu) return;
  let t = null, lunga = false;
  piu.addEventListener('pointerdown', () => { lunga = false; t = setTimeout(() => { lunga = true; apriPreferiti(); }, 450); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => piu.addEventListener(ev, () => clearTimeout(t)));
  piu.addEventListener('contextmenu', e => e.preventDefault());
  piu.addEventListener('click', e => { if (lunga) { e.stopImmediatePropagation(); e.preventDefault(); lunga = false; } }, true);
  $('preferitiFondo').onclick = chiudiPreferiti;
  document.addEventListener('keydown', e => { if (e.key === 'Escape') chiudiPreferiti(); });
})();


/* ======================= CHIUSURA DEL MESE (09/12/2026, tavole I-Home-Chiusura, I-Chiusura, I-Chiusura-Fatta) =======================
   Nei primi giorni del mese la Home propone di chiudere il mese appena finito: movimenti importati,
   controlli risolti, saldi verificati con la banca. Le chiusure restano su questo dispositivo. */
const fineMese = k => iso(new Date(Math.floor(k / 12), k % 12 + 1, 0));
const nomeMeseK = k => MESI_LUNGHI[k % 12];
function chiusure() { return store.get('chiusure', {}); }
function meseDaChiudere() {
  const o = new Date(), K = mk(o.getFullYear(), o.getMonth() + 1) - 1;
  if (o.getDate() > 10 || chiusure()[K] || !S.an || !S.an.ops || !anOps().some(x => x.k === K)) return null;
  return K;
}
function controlliAperti() {
  try {
    if (!S.an || !S.an.ops.length || S.an.ops[0].length <= 6) return [];
    const ign = (S.an.imp && S.an.imp.ignora) || {}, ord = { alto: 0, medio: 1, basso: 2 };
    return controlliOperazioni().flatMap(c => c.voci.filter(v => !ign[v.key]).map(v => ({ c, v }))).sort((a, b) => ord[a.c.liv] - ord[b.c.liv]);
  } catch (e) { return []; }
}
// conti con l'ultimo movimento importato prima della fine del mese (servono i dati di Conti correnti)
function contiDaImportare(K) {
  if (!S.cc || !S.cc.conti) return null;
  const fine = fineMese(K);
  return S.cc.conti.filter(c => c.ultimoImport && (c.ultimoImportAl || '') < fine)
    .map(c => ({ nome: c.nome, giorni: Math.round((Date.now() - new Date((c.ultimoImportAl || c.ultimoImport.slice(0, 10)) + 'T12:00')) / 864e5) }));
}
function saldiAFine(K) {
  const ini = (S.an.imp && S.an.imp.saldo_iniziale) || {}, fine = fineMese(K);
  return S.an.conti.map(c => ({ c, calc: (Number(ini[c]) || 0) + anOps().filter(o => o.conto === c && o.d <= fine).reduce((t, o) => t + o.imp, 0) }));
}
function passiChiusura(K) {
  const imp = contiDaImportare(K), ctrl = controlliAperti(), saldi = (store.get('chiusuraSaldi', {})[K]) || {};
  const nSaldi = S.an.conti.length, okSaldi = Object.keys(saldi).filter(c => saldi[c].ok).length;
  return [
    { fatto: imp !== null && !imp.length, titolo: imp && imp.length ? 'Importa l\'estratto di ' + imp[0].nome : 'Movimenti importati',
      sotto: imp === null ? 'controllo gli ultimi import…' : imp.length ? 'ultimo import ' + imp[0].giorni + ' giorni fa' + (imp.length > 1 ? ' · e altri ' + (imp.length - 1) : '') : 'tutti i conti fino a fine ' + nomeMeseK(K).toLowerCase(),
      azione: imp && imp.length ? ['Importa', () => go('imp')] : null },
    { fatto: !ctrl.length, titolo: ctrl.length ? 'Risolvi ' + (ctrl.length === 1 ? '1 controllo' : ctrl.length + ' controlli') : 'Controlli risolti',
      sotto: ctrl.length ? [...new Set(ctrl.map(x => x.c.titolo.toLowerCase()))].slice(0, 2).join(' · ') : 'nessuna cosa da controllare', azione: ctrl.length ? ['Rivedi', () => go('carte')] : null },
    { fatto: nSaldi > 0 && okSaldi === nSaldi, titolo: 'Verifica i saldi con la banca', sotto: okSaldi ? okSaldi + ' di ' + nSaldi + ' conti tornano' : nSaldi + (nSaldi === 1 ? ' conto' : ' conti') }];
}
// 10/12/2026: un passo appena completato si spunta con un tratto che si disegna (solo nel momento in cui cambia)
const spunteViste = {};
function spunta(fatto, n, chiave) {
  const prima = chiave ? spunteViste[chiave] : undefined; if (chiave) spunteViste[chiave] = fatto;
  if (!fatto) return el('span', { class: 'spunta' }, String(n));
  return el('span', { class: 'spunta spunta--fatta' + (prima === false && moto() ? ' spunta--disegna' : ''), 'aria-label': 'fatto' },
    svgIco('<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" pathLength="24"/></svg>'));
}
// a mese chiuso: il distintivo cresce e cadono pochi coriandoli, una volta sola per ogni mese
function coriandoli() {
  const col = ['verde', 'giallo', 'blu', 'arancio', 'viola', 'teal', 'rosso'];
  return el('span', { class: 'coriandoli', 'aria-hidden': 'true' }, Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * Math.PI * 2 + Math.random() * .4, d = 70 + Math.random() * 60;
    return el('i', { style: 'background:var(--' + col[i % col.length] + ');--x:' + Math.round(Math.cos(a) * d) + 'px;--y:' + Math.round(Math.sin(a) * d * .7 + 40) + 'px;--r:' + Math.round(Math.random() * 540 - 270) + 'deg' });
  }));
}
// tessera della Home
function tesseraChiusura(K) {
  if (!S.cc && !tesseraChiusura.carico) { tesseraChiusura.carico = true; api('conti').then(r => { S.cc = { conti: r.conti, oggi: r.oggi, ts: Date.now() }; store.set('cc', S.cc); if (S.view === 'home') renderHome(); }).catch(() => {}); }
  const P = passiChiusura(K), fatti = P.filter(p => p.fatto).length;
  return el('section', { class: 'tessera tessera--chiusura' },
    el('div', { class: 'fila', style: 'flex-wrap:nowrap;gap:14px' }, window.Icone ? svgIco(Icone.indicatore('mese-chiuso', 44)) : null,
      el('div', { style: 'flex:1' }, el('div', { class: 'etichetta' }, nomeMeseK(K) + ' è finito'), el('div', { style: 'font-size:21px;font-weight:900' }, 'Chiudi il mese')),
      el('span', { style: 'font-size:22px;font-weight:900;color:var(--giallo-testo)' }, fatti + '/' + (P.length + 1))),
    el('div', { class: 'barra barra--giallo', style: 'margin:12px 0 2px;height:12px' }, el('span', { style: 'width:' + (fatti / (P.length + 1) * 100) + '%' })),
    P.map((p, i) => el('div', { class: 'passo' }, spunta(p.fatto, i + 1, K + ':' + i),
      el('div', { style: 'flex:1;min-width:0' }, el('div', { class: 'passo__titolo' }, p.titolo), el('div', { class: 'voce__sotto' }, p.sotto)),
      p.azione ? el('button', { type: 'button', class: 'bottone-piccolo', onclick: p.azione[1] }, p.azione[0]) : null)),
    el('button', { type: 'button', class: 'bottone', style: 'margin-top:12px', onclick: () => { S.chiudiK = K; go('chiusura'); } }, 'Continua'));
}
// ultimo passo: i saldi
function renderChiusura() {
  const box = $('chiusura'), K = S.chiudiK; if (!box) return;
  if (K === undefined || !S.an) { go('home', true); return; }
  const tutti = store.get('chiusuraSaldi', {}), sal = tutti[K] || (tutti[K] = {}), nome = nomeMeseK(K);
  const fine = fineMese(K), giorno = Number(fine.slice(8));
  const righe = saldiAFine(K).map((x, i) => {
    const s = sal[x.c] || {}, diff = s.banca !== undefined ? Math.round((s.banca - x.calc) * 100) / 100 : null;
    const inp = el('input', { class: 'input', inputmode: 'decimal', placeholder: 'Saldo in banca', value: s.banca !== undefined ? String(s.banca).replace('.', ',') : '', 'aria-label': 'Saldo in banca di ' + x.c });
    const controlla = () => { const n = parseNum(inp.value); if (!isFinite(n)) { delete sal[x.c]; } else sal[x.c] = { banca: n, ok: Math.abs(n - x.calc) < 0.01 }; store.set('chiusuraSaldi', tutti); renderChiusura(); };
    inp.onchange = controlla; inp.onkeydown = e => { if (e.key === 'Enter') inp.blur(); };
    return el('section', { class: 'tessera' + (diff ? ' tessera--errore' : '') },
      el('div', { class: 'fila', style: 'flex-wrap:nowrap;gap:12px' }, el('span', { class: 'icona-tessera' }, icoConto(x.c, i)),
        el('div', { style: 'flex:1;min-width:0' }, el('div', { style: 'font-size:14.5px;font-weight:900' }, x.c), el('div', { class: 'voce__sotto' }, 'calcolato ' + eur(x.calc))),
        diff === null ? null : el('span', { class: 'distintivo distintivo--' + (diff ? 'rosso' : 'verde') }, diff ? '!' : '✓')),
      el('div', { class: 'fila', style: 'flex-wrap:nowrap;margin-top:10px' }, inp, el('button', { type: 'button', class: 'bottone-piccolo', onclick: controlla }, 'Controlla')),
      diff ? el('div', { class: 'chiusura-diff' }, (diff < 0 ? 'Mancano ' + eur(-diff) : 'Ci sono ' + eur(diff) + ' in più') + ': forse un movimento non registrato. ',
        el('a', { href: '#', class: 'collegamento', onclick: e => { e.preventDefault(); vediMovimenti({ titolo: x.c + ' · ' + nome.toLowerCase(), dal: fine.slice(0, 8) + '01', al: fine }); S.movF.conto = x.c; renderMovimenti(); } }, 'Vedi i movimenti di ' + nome.toLowerCase())) : null);
  });
  fill(box, [
    el('div', { class: 'intestazione' }, el('button', { type: 'button', class: 'tasto-tondo', 'aria-label': 'Indietro', onclick: indietro }, svgIco(indietroSvg)),
      el('div', { class: 'intestazione__testi' }, el('div', { class: 'etichetta' }, 'Ultimo passo'), el('h1', null, 'Chiudi ' + nome.toLowerCase()))),
    el('div', { style: 'font-size:22px;font-weight:900;line-height:1.2' }, 'I saldi tornano con la banca?'),
    el('div', { class: 'voce__sotto', style: 'font-size:13.5px;margin-top:-6px' }, 'Scrivi il saldo al ' + giorno + ' ' + nome.toLowerCase() + ' che vedi nell\'app di ogni banca.'),
    ...righe,
    el('button', { type: 'button', class: 'bottone', onclick: () => chiudiMese(K) }, 'Chiudi ' + nome.toLowerCase()),
    el('div', { class: 'mov-nota' }, 'Puoi chiudere anche con una differenza: resta segnata nella revisione.')]);
}
function chiudiMese(K) {
  const tot = S.stats ? totaliMese(filtered())[K] : null, sal = (store.get('chiusuraSaldi', {})[K]) || {};
  const c = chiusure(); c[K] = { quando: new Date().toISOString(), e: tot ? tot.e : null, u: tot ? tot.u : null, differenze: Object.keys(sal).filter(x => !sal[x].ok).length };
  store.set('chiusure', c);
  go('chiusa');
}
function serieChiusure(fino) { const c = chiusure(); let n = 0; for (let k = fino; c[k]; k--) n++; return n; }
function renderChiusa() {
  const box = $('chiusa'), K = S.chiudiK, c = chiusure(), x = c[K]; if (!box) return;
  if (!x) { go('home', true); return; }
  const ris = x.e !== null ? x.e - x.u : null, serie = serieChiusure(K);
  const ks = Object.keys(c).map(Number).sort((a, b) => a - b); let record = 0, cur = 0, prev = null;
  ks.forEach(k => { cur = prev === k - 1 ? cur + 1 : 1; prev = k; record = Math.max(record, cur); });
  const festa = store.get('festaChiusa', null) !== K; if (festa) store.set('festaChiusa', K);
  fill(box, [
    el('div', { class: 'chiusa-testa' + (festa && moto() ? ' festa' : '') }, festa && moto() ? coriandoli() : null, el('span', { class: 'distintivo distintivo--grande distintivo--teal', style: 'width:72px;height:72px;font-size:28px' }, '!!'),
      el('h1', null, nomeMeseK(K) + ' è chiuso'), el('div', { class: 'voce__sotto', style: 'font-size:14px' }, x.differenze ? 'con ' + x.differenze + (x.differenze === 1 ? ' saldo che non torna' : ' saldi che non tornano') : 'tutto torna con la banca')),
    el('div', { class: 'griglia' },
      el('div', { class: 'tessera kpi' }, el('div', { class: 'kpi__testa' }, svgIco(Icone.perEtichetta('Risparmio', 20)), el('span', { class: 'etichetta' }, 'Risparmiati')),
        el('div', { class: 'cifra' + (ris >= 0 ? ' t-verde' : ' t-rosso') }, ris === null ? '—' : signed(ris).replace(/,\d+/, '')), el('div', { class: 'kpi__nota' }, ris !== null && x.e ? (ris / x.e * 100).toLocaleString('it-IT', { maximumFractionDigits: 1 }) + '% delle entrate' : '')),
      el('div', { class: 'tessera kpi' }, el('div', { class: 'kpi__testa' }, svgIco(Icone.indicatore('mese-chiuso', 20)), el('span', { class: 'etichetta' }, 'Mesi chiusi di fila')),
        el('div', { class: 'cifra t-giallo' }, String(serie)), el('div', { class: 'kpi__nota' }, 'record: ' + record))),
    el('section', { class: 'tessera' }, el('div', { class: 'serie' }, Array.from({ length: 8 }, (_, i) => K - 7 + i).map(k =>
      el('div', { class: 'serie__mese' }, el('span', { class: 'serie__pallino' + (c[k] ? ' serie__pallino--fatto' : '') }, c[k] ? '✓' : ''), el('span', null, MESI_LUNGHI[k % 12][0]))))),
    el('button', { type: 'button', class: 'bottone', onclick: () => { S.meseK = K; go('mese'); } }, 'Leggi la revisione'),
    el('button', { type: 'button', class: 'bottone bottone--fantasma t-muto', onclick: () => go('home') }, 'Torna alla Home')]);
}

/* ======================= CONTROLLI COME CARTE (09/12/2026, tavola I-Carte) =======================
   Una decisione alla volta: è corretto, elimina uno dei doppioni, modifica, oppure salta. */
S.carte = { saltate: new Set() };
const LIVELLI = { alto: ['??', 'rosso', 'Importante'], medio: ['?!', 'giallo', 'Da verificare'], basso: ['!', 'blu', 'Suggerimento'] };
function renderCarte() {
  const box = $('carte'); if (!box) return;
  if (!S.an) { fill(box, [sagome(2)]); caricaOperazioni(false).then(() => { if (S.view === 'carte') renderCarte(); }).catch(e => { if (S.view === 'carte') fill(box, [el('div', { class: 'tessera home-vuota' }, (e instanceof NetError ? 'Sei offline: ' : 'Errore: ') + e.message + '. Riprova quando torna la rete.')]); }); return; }
  const tutte = controlliAperti(), lista = tutte.filter(x => !S.carte.saltate.has(x.v.key));
  const testa = el('div', { class: 'intestazione' }, el('button', { type: 'button', class: 'tasto-tondo', 'aria-label': 'Indietro', onclick: indietro }, svgIco(indietroSvg)),
    el('div', { class: 'intestazione__testi' }, el('div', { class: 'etichetta' }, lista.length ? '1 di ' + lista.length : 'Finito'), el('h1', null, 'Controlli')),
    el('button', { type: 'button', class: 'tasto-testo', onclick: () => go('sd') }, 'Elenco'));
  if (!lista.length) {
    fill(box, [testa, el('section', { class: 'tessera', style: 'text-align:center;padding:28px 16px' }, el('span', { class: 'distintivo distintivo--grande distintivo--verde', style: 'width:64px;height:64px;font-size:26px;margin:0 auto 10px' }, '✓'),
      el('div', { style: 'font-size:19px;font-weight:900' }, tutte.length ? 'Hai visto tutto' : 'Tutto controllato'),
      el('div', { class: 'voce__sotto', style: 'font-size:13px;margin-top:4px' }, tutte.length ? tutte.length + ' saltati per ora: li ritrovi la prossima volta' : 'Nessuna cosa da controllare nelle operazioni')),
      tutte.length ? el('button', { type: 'button', class: 'bottone bottone--fantasma', onclick: () => { S.carte.saltate.clear(); renderCarte(); } }, 'Rivedi i saltati') : null,
      el('button', { type: 'button', class: 'bottone', onclick: indietro }, 'Fatto')]);
    return;
  }
  const { c, v } = lista[0], [badge, col, liv] = LIVELLI[c.liv] || LIVELLI.basso;
  const opR = o => ({ id: o.id, row: 0, iso: o.d, data: fmtD(o.d), conto: o.conto, importo: o.imp, cat: o.fig, padre: o.pad, desc: o.desc, extra: o.extra });
  const decidi = async (valore, msg) => { try { await anSalva('ignora', v.key, valore); toast(msg); } catch (e) { toast((e instanceof NetError ? 'Sei offline: ' : 'Errore: ') + e.message, true); } renderCarte(); };
  const tasto = (svg, t, cl, fn) => el('button', { type: 'button', class: 'carta-tasto carta-tasto--' + cl, onclick: fn }, svg, t);
  const tasti = [];
  if (v.ops && v.ops.length > 1) tasti.push(tasto(azioneSvg('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', 'corrente'), 'Elimina uno', 'rosso', async () => {
    const o = v.ops[v.ops.length - 1]; await eliminaOperazione(opR(o)); toast('Eliminata #' + o.id); renderCarte(); }));
  if (v.ops && v.ops.length) tasti.push(tasto(azioneSvg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>', 'corrente'), 'Modifica', 'blu', () => { S.editDa = 'carte'; sdModifica(v.ops[0]); S.editDa = 'carte'; }));
  tasti.push(tasto(azioneSvg('<path d="M5 12l5 5 9-10"/>', 'corrente'), c.soloFoglio ? 'Ignora' : 'È corretto', 'verde', () => c.soloFoglio ? decidi(1, 'Avviso ignorato') : decidi(2, 'Confermato: è corretto')));
  fill(box, [testa,
    el('div', { class: 'carte-avanzamento' }, Array.from({ length: Math.min(lista.length, 12) }, (_, i) => el('span', { class: i === 0 ? 'attivo' : '' }))),
    el('div', { class: 'carte-mazzo' }, el('div', { class: 'carta-dietro carta-dietro--2' }), el('div', { class: 'carta-dietro carta-dietro--1' }),
      el('section', { class: 'carta' },
        el('div', { class: 'fila', style: 'flex-wrap:nowrap;gap:12px' }, el('span', { class: 'distintivo distintivo--grande distintivo--' + col }, badge),
          el('div', null, el('div', { class: 'carta__livello t-' + col }, liv), el('div', { style: 'font-size:19px;font-weight:900' }, c.titolo))),
        el('div', { class: 'voce__sotto', style: 'font-size:13.5px;line-height:1.45' }, c.desc),
        v.ops ? v.ops.map(o => el('div', { class: 'carta__op' }, el('span', { class: 'icona-tessera icona-tessera--piccola' }, icoCategoria(o.fig, o.pad, o.desc)),
          el('div', { style: 'flex:1;min-width:0' }, el('div', { class: 'voce__titolo' }, o.desc || '(senza descrizione)'), el('div', { class: 'voce__sotto' }, fmtD(o.d) + ' · ' + o.conto + ' · #' + o.id + (o.fig ? ' · ' + o.fig : ''))),
          el('span', { class: 'voce__valore' }, conSegno(o.imp)))) : el('div', { class: 'carta__op' }, el('div', null, el('div', { class: 'voce__titolo' }, v.testo), el('div', { class: 'voce__sotto' }, v.sotto))),
        v.nota ? el('div', { class: 'voce__sotto' }, v.nota) : null)),
    el('div', { class: 'fila carta-tasti' }, tasti),
    el('button', { type: 'button', class: 'bottone bottone--fantasma t-muto', onclick: () => { S.carte.saltate.add(v.key); renderCarte(); } }, 'Salta per ora')]);
}

// ---- Dal grafico ai movimenti ----
// filtro { titolo, padre, fig, dal, al, tipo, da } applicato sopra agli altri filtri di Movimenti
function vediMovimenti(f) {
  S.movF = { q: '', mese: false, tipo: f.tipo || 'tutte', conto: 'tutti', n: 60, drill: Object.assign({ da: S.view }, f) };
  const q = $('movQ'); if (q) q.value = '';
  go('mov');
}

/* ======================= IL MESE (09/12/2026) =======================
   Ogni mese è un capitolo: titolo, illustrazione della stagione, due righe di racconto e le voci
   che lo hanno segnato. Usa gli stessi aggregati di Andamento, con le stesse categorie escluse. */
function totaliMese(rows) {
  const t = {};
  rows.forEach(r => { const k = mk(r[0], r[1]); const o = t[k] || (t[k] = { e: 0, u: 0, cat: {} }); o.e += r[4]; o.u += r[5]; if (r[5]) o.cat[r[2]] = (o.cat[r[2]] || 0) + r[5]; });
  return t;
}
function nomeMese(k) { return MESI_LUNGHI[k % 12] + ' ' + Math.floor(k / 12); }
function renderMese() {
  const box = $('mese'), tot = totaliMese(filtered());
  const mesi = Object.keys(tot).map(Number).filter(k => tot[k].e || tot[k].u).sort((a, b) => a - b);
  if (!mesi.length) { fill(box, [el('div', { class: 'note' }, 'Nessun dato: il primo capitolo si scrive con la prima operazione.')]); return; }
  // di base l'ultimo mese concluso: quello in corso è ancora da scrivere
  const ora = new Date(), kOra = mk(ora.getFullYear(), ora.getMonth() + 1);
  const conclusi = mesi.filter(k => k < kOra);
  if (S.meseK === null || mesi.indexOf(S.meseK) < 0) S.meseK = (conclusi.length ? conclusi : mesi).slice(-1)[0];
  const k = S.meseK, i = mesi.indexOf(k), m = tot[k], ris = m.e - m.u, tasso = m.e ? ris / m.e : (ris < 0 ? -1 : 0);
  const vai = kk => { S.meseK = kk; renderMese(); };

  // confronto con la media dei 6 mesi precedenti (solo quelli con dati)
  const prima = mesi.filter(x => x < k).slice(-6), media = {};
  prima.forEach(x => Object.entries(tot[x].cat).forEach(([c, v]) => { media[c] = (media[c] || 0) + v / prima.length; }));
  const voci = Object.entries(m.cat).map(([c, v]) => ({ c, v, med: media[c] || 0 })).sort((a, b) => b.v - a.v);
  const sorpresa = prima.length ? voci.filter(x => x.med > 0 && x.v - x.med >= Math.max(20, x.med * .15)).sort((a, b) => (b.v - b.med) - (a.v - a.med))[0] : null;
  const costante = voci.find(x => x !== sorpresa && x.med > 0 && Math.abs(x.v - x.med) <= x.med * .1) || voci.find(x => x !== sorpresa);

  const titolo = !m.e && !m.u ? ['Una pagina ancora bianca.']
    : ris < 0 ? ['Un mese in salita: hai speso ', el('mark', { class: 'neg' }, eur0(-ris)), ' più di quanto è entrato.']
    : [tasso >= .4 ? 'Un gran mese: hai messo da parte ' : tasso >= .2 ? 'Un mese tranquillo: hai messo da parte ' : 'Un mese tirato: hai messo da parte ', el('mark', null, eur0(ris)), '.'];
  const prec = i > 0 ? tot[mesi[i - 1]] : null, dPrec = prec ? ris - (prec.e - prec.u) : 0;
  const testo = ['Sono entrati ', el('b', null, eur0(m.e)), ' e ne sono usciti ', el('b', null, eur0(m.u)), '. ',
    sorpresa ? 'La voce cresciuta di più è ' + sorpresa.c + '. ' : prima.length ? 'Nessuna sorpresa nelle spese: tutto in linea con i mesi scorsi. ' : '',
    prec && Math.abs(dPrec) >= 10 ? 'Rispetto a ' + MESI_LUNGHI[mesi[i - 1] % 12].toLowerCase() + ' hai risparmiato ' + eur0(Math.abs(dPrec)) + (dPrec > 0 ? ' in più.' : ' in meno.') : ''];

  const carte = [];
  if (sorpresa) carte.push(el('div', { class: 'carta tinta' }, el('div', { class: 'k' }, 'La sorpresa'), el('div', { class: 't' }, sorpresa.c),
    el('div', { class: 's' }, pct((sorpresa.v - sorpresa.med) / sorpresa.med * 100) + ' sul solito')));
  if (costante) carte.push(el('div', { class: 'carta' }, el('div', { class: 'k' }, costante.med && Math.abs(costante.v - costante.med) <= costante.med * .1 ? 'La costante' : 'La voce più grande'),
    el('div', { class: 't' }, costante.c), el('div', { class: 's' }, eur0(costante.v) + (costante.med ? ', media ' + eur0(costante.med) : ''))));
  const ps = patSeries();
  if (ps && ps.tot) {
    const j = ps.date.findIndex(d => { const [y, mm] = d.split('-').map(Number); return mk(y, mm) === k; });
    if (j >= 0 && ps.tot[j] !== null) {
      const d = j > 0 && ps.tot[j - 1] !== null ? ps.tot[j] - ps.tot[j - 1] : null;
      carte.push(el('div', { class: 'carta tinta salvia larga' }, el('div', { class: 'k' }, 'Il patrimonio a fine mese'),
        el('div', { class: 't' }, eur0(ps.tot[j])), d !== null ? el('div', { class: 's' }, signed(d) + ' rispetto al mese prima') : null));
    }
  }
  if (carte.length % 2 && !carte[carte.length - 1].classList.contains('larga')) carte[carte.length - 1].classList.add('larga');

  // i capitoli dell'anno: risparmio degli ultimi 12 mesi, tocca una barra per aprirlo
  const ultimo = mesi[mesi.length - 1], fine = k >= ultimo - 11 ? ultimo : Math.min(ultimo, k + 6); // 12 mesi che contengono il capitolo
  const anno = Array.from({ length: 12 }, (_, x) => fine - 11 + x);
  const maxR = Math.max(1, ...anno.map(x => tot[x] ? Math.abs(tot[x].e - tot[x].u) : 0));
  const barre = anno.map(x => {
    const r = tot[x] ? tot[x].e - tot[x].u : 0;
    return el('button', { type: 'button', class: (x === k ? 'on' : '') + (r < 0 ? ' neg' : ''), style: 'height:' + Math.max(6, Math.abs(r) / maxR * 100) + '%',
      disabled: tot[x] ? null : '', title: nomeMese(x) + ': ' + signed(r), 'aria-label': nomeMese(x) + ', risparmio ' + signed(r), onclick: () => vai(x) });
  });
  const freccia = (dir, kk, lbl) => {
    const b = el('button', { type: 'button', 'aria-label': lbl, disabled: kk === undefined ? '' : null, onclick: () => vai(kk) });
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="' + (dir < 0 ? 'M15 6l-6 6 6 6' : 'M9 6l6 6-6 6') + '"/></svg>';
    return b;
  };
  const scena = el('div', { class: 'mese-scena', role: 'img', 'aria-label': 'Illustrazione di ' + MESI_LUNGHI[k % 12].toLowerCase() });
  scena.innerHTML = scenaMese(k % 12 + 1, ris);

  fill(box, [
    el('div', { class: 'mese-cap' }, el('span', null, 'Capitolo ' + (i + 1) + ' · ' + nomeMese(k)), freccia(-1, mesi[i - 1], 'Capitolo precedente'), freccia(1, mesi[i + 1], 'Capitolo successivo')),
    el('h2', null, ...titolo),
    scena,
    el('p', { class: 'mese-testo' }, ...testo),
    carte.length ? el('div', { class: 'mese-carte' }, carte) : null,
    el('div', { class: 'mese-anno' }, el('div', { class: 'k' }, el('span', null, 'I capitoli dell\'anno'), el('span', null, 'risparmio')),
      el('div', { class: 'capitoli' }, barre),
      el('div', { class: 'capitoli-mesi' }, el('span', null, MESI[anno[0] % 12] + ' ' + String(Math.floor(anno[0] / 12)).slice(2)), el('span', null, MESI[fine % 12] + ' ' + String(Math.floor(fine / 12)).slice(2)))),
    el('button', { type: 'button', class: 'btn mese-cta', onclick: () => go('ins') }, 'Scrivi la pagina di oggi', el('span', { 'aria-hidden': 'true' }, '→'))
  ]);
}
/* Illustrazione del mese: paesaggio della stagione; con un mese in rosso arriva una nuvola.
   Colori dalle variabili CSS, così segue il tema chiaro o scuro. */
function scenaMese(mese, ris) {
  const st = mese === 12 || mese <= 2 ? 'inverno' : mese <= 5 ? 'primavera' : mese <= 8 ? 'estate' : 'autunno';
  const cielo = { inverno: '--p-blu', primavera: '--p-salvia', estate: '--p-giallo', autunno: '--p-arancio' }[st];
  const f = v => 'style="fill:var(' + v + ');stroke:var(--p-ink)" stroke-width="2.5" stroke-linejoin="round"';
  const ink = 'style="fill:none;stroke:var(--p-ink)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"';
  const astro = st === 'estate' || st === 'primavera'
    ? '<circle cx="280" cy="44" r="20" ' + f('--p-luna') + '/>' + (st === 'estate' ? '<path d="M280 12v-6M280 82v-6M248 44h-6M318 44h-6M257 21l-4-4M307 71l-4-4M303 21l4-4M253 71l-4-4" ' + ink + '/>' : '')
    : '<circle cx="280" cy="44" r="20" style="fill:var(--p-luna)"/><circle cx="290" cy="38" r="18" style="fill:var(' + cielo + ')"/>';
  const extra = {
    inverno: '<circle cx="60" cy="30" r="2.4" style="fill:var(--p-ink)"/><circle cx="120" cy="54" r="2" style="fill:var(--p-ink)"/><circle cx="196" cy="24" r="2.4" style="fill:var(--p-ink)"/><circle cx="232" cy="66" r="2" style="fill:var(--p-ink)"/>',
    primavera: '<path d="M236 116v-16M256 120v-12" ' + ink + '/><circle cx="236" cy="96" r="5" ' + f('--p-arancio') + '/><circle cx="256" cy="104" r="5" ' + f('--p-giallo') + '/>',
    estate: '<path d="M40 40c8-9 24-9 30 0 9-2 16 5 13 12H34c-6-5 0-12 6-12z" ' + f('--p-luna') + '/>',
    autunno: '<path d="M246 118V92" ' + ink + '/><circle cx="246" cy="84" r="14" ' + f('--p-giallo') + '/><ellipse cx="70" cy="46" rx="7" ry="3.5" transform="rotate(-30 70 46)" ' + f('--p-giallo') + '/><ellipse cx="204" cy="34" rx="7" ry="3.5" transform="rotate(25 204 34)" ' + f('--p-salvia') + '/>'
  }[st];
  const nuvola = ris < 0 ? '<path d="M178 58c4-12 22-14 28-4 12-2 20 8 16 18h-50c-8-2-8-12 6-14z" ' + f('--card') + '/><path d="M186 84l-4 8M200 84l-4 8M214 84l-4 8" ' + ink + '/>' : '';
  return '<svg viewBox="0 0 350 150" aria-hidden="true"><rect width="350" height="150" style="fill:var(' + cielo + ')"/>' + astro + extra + nuvola +
    '<path d="M0 112c50-40 110-40 160-8s90 24 190-14v60H0z" ' + f('--p-salvia') + '/>' +
    '<path d="M0 132c70-20 150-14 220 0s100 4 130-6v24H0z" ' + f('--p-salvia2') + '/>' +
    '<path d="M96 104V78l24-18 24 18v26z" ' + f('--p-arancio') + '/><rect x="112" y="84" width="16" height="20" rx="2" ' + f(st === 'inverno' || st === 'autunno' ? '--p-giallo' : '--p-luna') + '/></svg>';
}

/* ======================= ANDAMENTO ======================= */
function periodMonths(p) {
  const lm = lastMonth();
  if (p === 'last12') { const e = mk(lm.y, lm.m); return Array.from({ length: 12 }, (_, i) => e - 11 + i); }
  if (p === 'all') {
    const ks = aggRows().map(r => mk(r[0], r[1]));
    if (!ks.length) return [];
    const a = Math.min(...ks), b = Math.max(...ks);
    return Array.from({ length: b - a + 1 }, (_, i) => a + i);
  }
  const y = Number(p);
  return Array.from({ length: 12 }, (_, i) => mk(y, i + 1));
}
function renderAndamento() {
  warnBox('andWarn', ['Entrate/uscite']);
  // filtro periodo
  const sel = $('andYear');
  const opts = [['last12', 'Ultimi 12 mesi']].concat(years().map(y => [String(y), String(y)]), [['all', 'Tutto']]);
  if (!opts.some(o => o[0] === S.andPeriod)) S.andPeriod = 'last12';
  fill(sel, opts.map(o => el('option', { value: o[0] }, o[1])));
  sel.value = S.andPeriod;
  sel.onchange = () => { S.andPeriod = sel.value; store.set('andPeriod', S.andPeriod); S.andCat = null; renderAndamento(); };
  renderExcl('andExclBtn', 'andExcl', 'andExclChips', renderAndamento);

  const months = periodMonths(S.andPeriod), set = new Set(months);
  const rows = filtered().filter(r => set.has(mk(r[0], r[1])));
  const byM = {}; months.forEach(k => { byM[k] = { e: 0, u: 0 }; });
  rows.forEach(r => { const o = byM[mk(r[0], r[1])]; o.e += r[4]; o.u += r[5]; });
  const totE = rows.reduce((t, r) => t + r[4], 0), totU = rows.reduce((t, r) => t + r[5], 0), ris = totE - totU;
  const conDati = months.filter(k => byM[k].e || byM[k].u).length || 1;
  fill($('andKpis'), [
    kpi('Entrate', eur0(totE), 'Media ' + eur0(totE / conDati) + '/mese', 'var(--in)'),
    kpi('Uscite', eur0(totU), 'Media ' + eur0(totU / conDati) + '/mese', 'var(--s2)'),
    kpi('Risparmio', eur0(ris), 'Media ' + eur0(ris / conDati) + '/mese'),
    kpi('Tasso di risparmio', totE ? pct(ris / totE * 100, 1).replace('+', '') : '—', 'Quota delle entrate messa da parte')
  ]);

  const isYear = /^\d{4}$/.test(S.andPeriod);
  const labels = months.map(k => isYear ? MESI[k % 12] : MESI[k % 12] + ' ' + String(Math.floor(k / 12)).slice(2));
  $('andSub1').textContent = isYear ? 'Per mese, ' + S.andPeriod : 'Per mese';
  const sE = months.map(k => Math.round(byM[k].e * 100) / 100), sU = months.map(k => Math.round(byM[k].u * 100) / 100);
  makeChart('chFlows', {
    type: 'bar',
    data: { labels, datasets: [
      { label: 'Entrate', data: sE, backgroundColor: css('--in'), borderRadius: 4, borderSkipped: 'start', categoryPercentage: .72, barPercentage: .88 },
      { label: 'Uscite', data: sU, backgroundColor: css('--s2'), borderRadius: 4, borderSkipped: 'start', categoryPercentage: .72, barPercentage: .88 }
    ] },
    options: { interaction: { mode: 'index', intersect: false }, scales: { x: xCat(), y: yEuro({ beginAtZero: true }) },
      // 09/12/2026: tocco su un mese → i movimenti di quel mese
      onClick: (ev, el0) => { if (!el0.length) return; const k = months[el0[0].index], y = Math.floor(k / 12), m = k % 12 + 1;
        vediMovimenti({ titolo: MESI_LUNGHI[m - 1] + ' ' + y, dal: y + '-' + String(m).padStart(2, '0') + '-01', al: iso(new Date(y, m, 0)) }); },
      plugins: { tooltip: { callbacks: { label: ttEur.callbacks.label, footer: it => 'Risparmio: ' + eur(it[0].parsed.y - (it[1] ? it[1].parsed.y : 0)) } } } }
  });
  const sR = months.map((k, i) => Math.round((sE[i] - sU[i]) * 100) / 100);
  makeChart('chSave', {
    type: 'bar',
    data: { labels, datasets: [{ label: 'Risparmio', data: sR, backgroundColor: sR.map(v => v < 0 ? css('--s2') : css('--in')), borderRadius: 4, borderSkipped: 'start', categoryPercentage: .8, barPercentage: .9 }] },
    options: { scales: { x: xCat(), y: yEuro() }, plugins: { tooltip: ttEur } }
  });

  // liquidità accumulata (vista VW_Andamento_Patrimonio), mesi del periodo scelto
  const ps = patSeries();
  if (ps && ps.liq) {
    const liqDi = {};
    ps.date.forEach((d, i) => { const [y, m] = d.split('-').map(Number); liqDi[mk(y, m)] = ps.liq[i]; });
    const sL = months.map(k => (liqDi[k] === undefined ? null : liqDi[k]));
    const ultimo = sL.filter(v => v !== null).slice(-1)[0];
    $('andLiqSub').textContent = 'Valore a fine mese' + (ultimo !== undefined ? ' · ultimo ' + eur0(ultimo) : '');
    $('andLiqNote').textContent = 'Dalla vista patrimonio: somma dei risparmi di tutti i conti e di tutte le categorie, senza le esclusioni scelte sopra.';
    makeChart('chLiq', {
      type: 'line',
      data: { labels, datasets: [{ label: 'Liquidità', data: sL, borderColor: css('--cmpB'), backgroundColor: css('--cmpB'), borderWidth: 2, pointRadius: 0, pointHoverRadius: 5,
        pointHoverBorderWidth: 2, pointHoverBorderColor: css('--card'), tension: .25, spanGaps: true }] },
      options: { interaction: { mode: 'index', intersect: false }, scales: { x: xCat(), y: yEuro() }, plugins: { tooltip: ttEur } }
    });
  } else {
    $('andLiqSub').textContent = 'Valore a fine mese';
    $('andLiqNote').textContent = 'Dati della liquidità non disponibili: controlla la vista VW_Andamento_Patrimonio.';
  }

  // categorie uscite (padre) con dettaglio
  const byP = {};
  rows.forEach(r => { if (r[5]) byP[r[2]] = (byP[r[2]] || 0) + r[5]; });
  const listP = Object.entries(byP).sort((a, b) => b[1] - a[1]);
  if (S.andCat && !byP[S.andCat]) S.andCat = null;
  fill($('andCats'), barList(listP, totU, name => { S.andCat = S.andCat === name ? null : name; renderAndamento(); }, S.andCat, 'out'));
  const det = $('andCatDetail');
  if (S.andCat) {
    const byF = {};
    rows.filter(r => r[2] === S.andCat).forEach(r => { if (r[5]) byF[r[3]] = (byF[r[3]] || 0) + r[5]; });
    const lf = Object.entries(byF).sort((a, b) => b[1] - a[1]);
    const [dal, al] = [months[0], months[months.length - 1]].map((k, i) => { const y = Math.floor(k / 12), m = k % 12 + 1; return i ? iso(new Date(y, m, 0)) : y + '-' + String(m).padStart(2, '0') + '-01'; });
    const periodo = MESI[months[0] % 12] + ' ' + String(Math.floor(months[0] / 12)).slice(2) + ' – ' + MESI[months[months.length - 1] % 12] + ' ' + String(Math.floor(months[months.length - 1] / 12)).slice(2);
    fill(det, [el('div', { class: 'l' }, 'Dettaglio ' + S.andCat, el('button', { class: 'link', onclick: () => { S.andCat = null; renderAndamento(); } }, 'Chiudi')),
      el('div', { class: 'bars' }, barList(lf, byP[S.andCat], f => vediMovimenti({ titolo: S.andCat + ' › ' + f + ' · ' + periodo, padre: S.andCat, fig: f, dal, al, tipo: 'uscite' }), null, 'out')),
      el('button', { type: 'button', class: 'bottone-piccolo bottone-piccolo--blu', style: 'margin-top:10px', onclick: () => vediMovimenti({ titolo: S.andCat + ' · ' + periodo, padre: S.andCat, dal, al, tipo: 'uscite' }) }, 'Vedi i movimenti')]);
    det.classList.remove('hidden');
  } else det.classList.add('hidden');

  // entrate per sottocategoria
  const byIn = {};
  rows.forEach(r => { if (r[4]) byIn[r[3]] = (byIn[r[3]] || 0) + r[4]; });
  const li = Object.entries(byIn).sort((a, b) => b[1] - a[1]);
  $('andSubIn').textContent = 'Per sottocategoria · totale ' + eur0(totE);
  fill($('andCatsIn'), barList(li, totE, null, null, 'in'));
}
function barList(list, total, onClick, selected, colore) {
  if (!list.length) return [el('div', { class: 'note' }, 'Nessun dato nel periodo')];
  const max = list[0][1] || 1;
  return list.map(([name, v]) => el('div', {
    class: 'bar-row' + (onClick ? ' click' : '') + (selected === name ? ' sel' : ''),
    onclick: onClick ? () => onClick(name) : null, title: name + ': ' + eur(v)
  },
  el('div', { class: 'n' }, name),
  el('div', { class: 'v' }, eur0(v), el('small', null, total ? Math.round(v / total * 100) + '%' : '')),
  el('div', { class: 'track' }, el('div', { class: 'fill' + (colore ? ' ' + colore : ''), style: 'width:' + Math.max(.5, v / max * 100) + '%' }))));
}
function renderExcl(btnId, boxId, chipsId, rerender) {
  const btn = $(btnId), box = $(boxId);
  btn.textContent = S.excl.length ? 'Escluse: ' + S.excl.join(', ') : 'Nessuna categoria esclusa';
  btn.onclick = () => box.classList.toggle('hidden');
  const close = box.querySelector('.link'); if (close) close.onclick = () => box.classList.add('hidden');
  fill($(chipsId), padriInDati().map(p => {
    const off = S.excl.indexOf(p) >= 0;
    return chip(p, false, () => {
      S.excl = off ? S.excl.filter(x => x !== p) : S.excl.concat(p);
      store.set('excl', S.excl); rerender();
    }, 'sm' + (off ? ' off' : ''));
  }));
}

/* ======================= CONFRONTO ======================= */
function periodLabel(p) { return p.m ? MESI_LUNGHI[p.m - 1] + ' ' + p.y : 'Anno ' + p.y; }
function cmpPresets() {
  const lm = lastMonth();
  const prev = mk(lm.y, lm.m) - 1;
  return [
    ['Ultimo mese vs precedente', { a: { y: lm.y, m: lm.m }, b: { y: Math.floor(prev / 12), m: prev % 12 + 1 } }],
    ['Ultimo mese vs un anno prima', { a: { y: lm.y, m: lm.m }, b: { y: lm.y - 1, m: lm.m } }],
    [lm.y + ' vs ' + (lm.y - 1), { a: { y: lm.y, m: 0 }, b: { y: lm.y - 1, m: 0 } }]
  ];
}
function renderConfronto() {
  const ys = years();
  if (!S.cmp) S.cmp = cmpPresets()[0][1];
  const setupSel = (yId, mId, key) => {
    const ySel = $(yId), mSel = $(mId);
    fill(ySel, ys.map(y => el('option', { value: y }, String(y))));
    fill(mSel, [el('option', { value: 0 }, 'Tutto l\'anno')].concat(MESI_LUNGHI.map((n, i) => el('option', { value: i + 1 }, n))));
    ySel.value = S.cmp[key].y; mSel.value = S.cmp[key].m;
    ySel.onchange = mSel.onchange = () => { S.cmp[key] = { y: Number(ySel.value), m: Number(mSel.value) }; store.set('cmp', S.cmp); renderConfronto(); };
  };
  setupSel('aY', 'aM', 'a'); setupSel('bY', 'bM', 'b');
  fill($('cmpPresets'), cmpPresets().map(([label, v]) => chip(label,
    JSON.stringify(v) === JSON.stringify(S.cmp), () => { S.cmp = JSON.parse(JSON.stringify(v)); store.set('cmp', S.cmp); renderConfronto(); }, 'sm')));
  segBind('cmpType', 'cmpType', renderConfronto);
  segBind('cmpLevel', 'cmpLevel', renderConfronto);

  const col = S.cmpType === 'uscite' ? 5 : 4, lvl = S.cmpLevel === 'padre' ? 2 : 3;
  const inP = (r, p) => r[0] === p.y && (!p.m || r[1] === p.m);
  const A = {}, B = {};
  filtered().forEach(r => {
    if (!r[col]) return;
    if (inP(r, S.cmp.a)) A[r[lvl]] = (A[r[lvl]] || 0) + r[col];
    if (inP(r, S.cmp.b)) B[r[lvl]] = (B[r[lvl]] || 0) + r[col];
  });
  const keys = [...new Set(Object.keys(A).concat(Object.keys(B)))]
    .map(k => ({ k, a: A[k] || 0, b: B[k] || 0 }))
    .sort((x, y) => Math.max(y.a, y.b) - Math.max(x.a, x.b));
  const tA = keys.reduce((t, x) => t + x.a, 0), tB = keys.reduce((t, x) => t + x.b, 0), d = tA - tB;
  const word = S.cmpType === 'uscite' ? 'Uscite' : 'Entrate';
  fill($('cmpKpis'), [
    kpi(word + ' A', eur0(tA), periodLabel(S.cmp.a), 'var(--s1)'),
    kpi(word + ' B', eur0(tB), periodLabel(S.cmp.b), 'var(--cmpB)'),
    kpi('Differenza A − B', signed(d), d === 0 ? 'Invariato' : (d > 0 ? '▲ A più alto di B' : '▼ A più basso di B')),
    kpi('Variazione', tB ? pct(d / tB * 100, 1) : '—', 'Rispetto al periodo B')
  ]);
  fill($('cmpLegend'), [
    el('span', null, el('i', { class: 'bar', style: 'background:var(--s1)' }), 'A · ' + periodLabel(S.cmp.a)),
    el('span', null, el('i', { class: 'bar', style: 'background:var(--cmpB)' }), 'B · ' + periodLabel(S.cmp.b))
  ]);
  const max = Math.max(1, ...keys.map(x => Math.max(x.a, x.b)));
  fill($('cmpBars'), keys.length ? keys.map(x => {
    const dd = x.a - x.b, p = x.b ? ' (' + pct(dd / x.b * 100) + ')' : (x.a ? ' (nuova)' : '');
    return el('div', { class: 'bar-row', title: x.k },
      el('div', { class: 'n' }, x.k),
      el('div', { class: 'delta' }, (dd > 0 ? '▲ ' : dd < 0 ? '▼ ' : '') + signed(dd) + p),
      el('div', { class: 'track' },
        el('div', { class: 'fill', style: 'width:' + (x.a / max * 100) + '%' + (x.a ? '' : ';min-width:0') }),
        el('div', { class: 'fill b', style: 'width:' + (x.b / max * 100) + '%' + (x.b ? '' : ';min-width:0') })),
      el('div', { class: 'cmp-v', style: 'grid-column:1/-1' }, el('span', null, 'A ' + eur0(x.a)), el('span', null, 'B ' + eur0(x.b))));
  }) : [el('div', { class: 'note' }, 'Nessun dato per i periodi scelti')]);
  fill($('cmpTable'), [el('table', { class: 'tbl' },
    el('thead', null, el('tr', null, el('th', null, S.cmpLevel === 'padre' ? 'Categoria' : 'Sottocategoria'), el('th', null, 'A'), el('th', null, 'B'), el('th', null, 'A − B'), el('th', null, 'Var.'))),
    el('tbody', null, keys.map(x => el('tr', null, el('td', null, x.k), el('td', null, eur(x.a)), el('td', null, eur(x.b)), el('td', null, signed(x.a - x.b)), el('td', null, x.b ? pct((x.a - x.b) / x.b * 100) : '—'))),
      el('tr', null, el('td', null, el('b', null, 'Totale')), el('td', null, el('b', null, eur(tA))), el('td', null, el('b', null, eur(tB))), el('td', null, el('b', null, signed(d))), el('td', null, tB ? pct(d / tB * 100) : '—'))))]);
}
function segBind(id, key, rerender) {
  document.querySelectorAll('#' + id + ' button').forEach(b => {
    b.classList.toggle('on', String(S[key]) === b.dataset.v);
    b.onclick = () => { S[key] = isNaN(Number(b.dataset.v)) ? b.dataset.v : Number(b.dataset.v); rerender(); };
  });
}

/* ======================= PATRIMONIO ======================= */
function patSeries() {
  const p = S.stats && S.stats.patrimonio;
  if (!p || !p.righe || !p.righe.length) return null;
  const idx = name => p.colonne.findIndex(c => String(c).toLowerCase() === name.toLowerCase());
  const di = p.colonnaData || 0;
  const get = name => { const i = idx(name); return i < 0 ? null : p.righe.map(r => typeof r[i] === 'number' ? r[i] : null); };
  return {
    date: p.righe.map(r => r[di]),
    tot: get('Patrimonio_Totale'), liq: get('Liquidita_Accumulata'), port: get('Valore_Portafoglio_Attuale'),
    inv: get('Capitale_Investito_Cumulativo'), entr: get('Entrate_Nel_Mese'), usc: get('Uscite_Nel_Mese')
  };
}
/* 09/12/2026: Patrimonio nel design scuro caldo: totale con la linea nel tempo, divisione liquidità/investimenti,
   i conti con il saldo calcolato (apribili), gli strumenti degli investimenti e gli ultimi mesi. */
function lineaSvg(valori, etichette, colore, titolo) {
  const W = 330, H = 140, sx = 6, dx = 6, sy = 10, gy = 22;
  const v = valori.map(x => x === null ? NaN : x), ok = v.filter(isFinite);
  if (ok.length < 2) return null;
  const min = Math.min(...ok), max = Math.max(...ok), sp = max - min || 1;
  const X = i => sx + i * (W - sx - dx) / (v.length - 1), Y = x => sy + (1 - (x - min) / sp) * (H - sy - gy);
  const pts = v.map((x, i) => isFinite(x) ? X(i).toFixed(1) + ',' + Y(x).toFixed(1) : null).filter(Boolean);
  const passo = Math.max(1, Math.ceil(v.length / 5));
  const tacche = etichette.map((t, i) => (i % passo === 0 || i === v.length - 1) && !(i !== v.length - 1 && v.length - 1 - i < passo * .8)
    ? '<text x="' + X(i).toFixed(1) + '" y="' + (H - 4) + '" text-anchor="' + (i === 0 ? 'start' : i === v.length - 1 ? 'end' : 'middle') + '">' + t + '</text>' : '').join('');
  const id = 'g' + Math.random().toString(36).slice(2, 7);
  const sp2 = el('div', { class: 'grafico', role: 'img', 'aria-label': titolo });
  sp2.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" preserveAspectRatio="none" style="display:block;height:auto">' +
    '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + colore + '" stop-opacity=".35"/><stop offset="1" stop-color="' + colore + '" stop-opacity="0"/></linearGradient></defs>' +
    '<polygon points="' + pts[0].split(',')[0] + ',' + (H - gy) + ' ' + pts.join(' ') + ' ' + pts[pts.length - 1].split(',')[0] + ',' + (H - gy) + '" fill="url(#' + id + ')"/>' +
    '<polyline points="' + pts.join(' ') + '" fill="none" stroke="' + colore + '" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>' +
    '<circle cx="' + pts[pts.length - 1].split(',')[0] + '" cy="' + pts[pts.length - 1].split(',')[1] + '" r="4.5" fill="' + colore + '"/>' + tacche + '</svg>';
  return sp2;
}
// saldo di ogni conto: saldo iniziale (Analisi › Saldo dei conti) più tutti i movimenti
function saldiConti() {
  if (!S.an || !S.an.ops) return null;
  const ini = (S.an.imp && S.an.imp.saldo_iniziale) || {};
  return (S.an.conti || []).map(c => {
    const mine = anOps().filter(o => o.conto === c);
    return { c, saldo: (Number(ini[c]) || 0) + mine.reduce((t, o) => t + o.imp, 0), conIni: ini[c] !== undefined,
      ultima: mine.reduce((m, o) => (!m || o.d > m ? o.d : m), null) };
  });
}
const COLORI_CONTO = ['viola', 'blu', 'rosso', 'verde', 'arancio', 'teal', 'giallo'];
function icoConto(nome, i) {
  const col = 'var(--' + COLORI_CONTO[i % COLORI_CONTO.length] + ')';
  return svgIco(/contant|cash/i.test(nome)
    ? '<svg width="24" height="24" viewBox="0 0 32 32"><rect x="3" y="9" width="26" height="15" rx="3" style="fill:var(--verde)"/><circle cx="16" cy="16.5" r="4" style="fill:var(--ico-buco)"/></svg>'
    : '<svg width="24" height="24" viewBox="0 0 32 32"><rect x="3" y="7" width="26" height="19" rx="4" style="fill:' + col + '"/><rect x="3" y="11" width="26" height="4" style="fill:var(--ico-buco)"/></svg>');
}
/* ---- Dettaglio conto (09/12/2026, tavola H-Conto) ----
   Unisce saldo calcolato, controllo con la banca, flussi dell'anno, saldo a fine mese e i dati del foglio
   ContiCorrenti (IBAN, ultimo import, prossimo estratto conto). */
function apriConto(c) { S.conto = c; S.contoCtrl = ''; go('conto'); }
// barre entrate/uscite per mese con la linea del risparmio netto
function barreSvg(mesi, titolo) {
  const W = 330, H = 140, gy = 20, sy = 8, n = mesi.length;
  const max = Math.max(1, ...mesi.map(m => Math.max(m.e, m.u)));
  const passo = (W - 12) / n, bw = Math.max(3, passo / 2 - 3);
  const Y = v => sy + (1 - v / max) * (H - sy - gy);
  let b = '';
  mesi.forEach((m, i) => {
    const x = 6 + i * passo + passo / 2;
    b += '<rect x="' + (x - bw - 1).toFixed(1) + '" y="' + Y(m.e).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + (H - gy - Y(m.e)).toFixed(1) + '" rx="2" style="fill:var(--verde)"/>';
    b += '<rect x="' + (x + 1).toFixed(1) + '" y="' + Y(m.u).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + (H - gy - Y(m.u)).toFixed(1) + '" rx="2" style="fill:var(--arancio)"/>';
    b += '<text x="' + x.toFixed(1) + '" y="' + (H - 4) + '" text-anchor="middle">' + m.t + '</text>';
  });
  const pts = mesi.map((m, i) => (6 + i * passo + passo / 2).toFixed(1) + ',' + Y(Math.max(0, m.e - m.u)).toFixed(1)).join(' ');
  b += '<polyline points="' + pts + '" fill="none" style="stroke:var(--giallo)" stroke-width="2.5" stroke-dasharray="5 4" stroke-linejoin="round"/>';
  const box = el('div', { class: 'grafico', role: 'img', 'aria-label': titolo });
  box.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" style="display:block;height:auto">' + b + '</svg>';
  return box;
}
function renderConto() {
  const box = $('conto'); if (!box) return;
  const c = S.conto;
  const testa = el('div', { class: 'intestazione' }, el('button', { type: 'button', class: 'tasto-tondo', 'aria-label': 'Indietro', onclick: indietro }, svgIco(indietroSvg)),
    el('div', { class: 'intestazione__testi' }, el('div', { class: 'etichetta' }, 'Conto'), el('h1', null, c || 'Conto')));
  if (!S.an) { fill(box, [testa, sagome(2)]); caricaOperazioni(false).then(() => { if (S.view === 'conto') renderConto(); }).catch(e => { if (S.view === 'conto') fill(box, [el('div', { class: 'tessera home-vuota' }, (e instanceof NetError ? 'Sei offline: ' : 'Errore: ') + e.message + '. Riprova quando torna la rete.')]); }); return; }
  if (!S.cc && !S.contoCcChiesto) { S.contoCcChiesto = true; api('conti').then(r => { S.cc = Object.assign(r, { ts: Date.now() }); store.set('cc', S.cc); if (S.view === 'conto') renderConto(); }).catch(() => {}); }
  const i = Math.max(0, (S.an.conti || []).indexOf(c));
  const ini = (S.an.imp && S.an.imp.saldo_iniziale) || {}, mine = anOps().filter(o => o.conto === c);
  const saldo = (Number(ini[c]) || 0) + mine.reduce((t, o) => t + o.imp, 0);
  const cc = S.cc && S.cc.conti ? S.cc.conti.find(x => x.nome === c) : null;
  const parti = [testa];
  // saldo e IBAN
  const iban = cc && cc.iban ? cc.iban.replace(/\s/g, '') : '';
  parti.push(el('section', { class: 'tessera conto-saldo' },
    el('div', { class: 'fila', style: 'flex-wrap:nowrap;gap:14px' }, el('span', { class: 'conto-saldo__ico' }, icoConto(c, i)),
      el('div', null, el('div', { class: 'etichetta' }, 'Saldo calcolato'), el('div', { class: 'cifra cifra--grande' }, numeroConta('conto-' + c, saldo, eur)))),
    iban ? el('div', { class: 'tessera--incavo conto-iban' }, el('span', null, iban.replace(/(.{4})/g, '$1 ').trim()),
      el('button', { type: 'button', class: 'bottone-piccolo bottone-piccolo--blu', onclick: async () => { try { await navigator.clipboard.writeText(iban); toast('IBAN copiato'); } catch (e) { toast('Copia non riuscita', true); } } }, 'Copia')) : null));
  // controllo con la banca (non viene salvato)
  const ctrl = el('input', { class: 'input', inputmode: 'decimal', value: S.contoCtrl || '', placeholder: 'Saldo in banca', 'aria-label': 'Saldo che vedi in banca' });
  const reale = parseNum(S.contoCtrl || ''), diff = isFinite(reale) ? Math.round((saldo - reale) * 100) / 100 : null;
  const controlla = () => { S.contoCtrl = ctrl.value; renderConto(); };
  ctrl.onkeydown = e => { if (e.key === 'Enter') controlla(); };
  parti.push(el('section', { class: 'tessera' },
    el('div', { class: 'tessera__titolo' }, 'Controllo con la banca'), el('div', { class: 'tessera__sotto' }, 'Scrivi il saldo che vedi oggi nell\'app della banca'),
    el('div', { class: 'fila conto-ctrl' }, ctrl, el('button', { type: 'button', class: 'bottone-piccolo', onclick: controlla }, 'Controlla')),
    diff === null ? null : Math.abs(diff) < 0.01
      ? el('div', { class: 'fila conto-esito' }, el('span', { class: 'distintivo distintivo--verde' }, '✓'), el('span', { class: 't-verde' }, 'Torna al centesimo'))
      : el('div', { class: 'fila conto-esito', style: 'flex-wrap:nowrap' }, el('span', { class: 'distintivo distintivo--rosso' }, '!'),
        el('div', null, el('div', { class: 't-rosso' }, 'Differenza ' + conSegno(diff)), el('div', { class: 'voce__sotto' }, diff > 0 ? 'Il saldo calcolato è più alto: forse manca qualche uscita, o il saldo iniziale è troppo alto.' : 'Il saldo calcolato è più basso: forse manca qualche entrata, o il saldo iniziale è troppo basso.')))));
  // flussi dell'anno in corso
  const y = anOggi().y, anno = mine.filter(o => o.y === y);
  let e = 0, u = 0, gi = 0, go_ = 0;
  anno.forEach(o => { if (isGiro(o)) { if (o.imp > 0) gi += o.imp; else go_ -= o.imp; } else if (o.imp > 0) e += o.imp; else u -= o.imp; });
  parti.push(el('div', { class: 'griglia' }, kpi('Entrate ' + y, eur0(e)), kpi('Uscite ' + y, eur0(u)),
    kpi('Risparmio netto', (e - u > 0 ? '+' : '') + eur0(e - u), 'senza giroconti'), kpi('Variazione', (e - u + gi - go_ > 0 ? '+' : '') + eur0(e - u + gi - go_), 'con giroconti')));
  const rn = parti[parti.length - 1].children[2]; if (rn) { const d = rn.querySelector('.dlt'); if (d) d.classList.add('t-verde'); }
  // ultimi 12 mesi
  const kO = anOggi().k, mesi = [];
  for (let k = kO - 11; k <= kO; k++) {
    const m = { t: MESI[k % 12][0], e: 0, u: 0 };
    mine.forEach(o => { if (o.k === k && !isGiro(o)) { if (o.imp > 0) m.e += o.imp; else m.u -= o.imp; } });
    mesi.push(m);
  }
  parti.push(el('section', { class: 'tessera' }, el('div', { class: 'tessera__testa' }, el('span', { class: 'tessera__titolo' }, 'Cash flow'),
    el('span', { class: 'legenda' }, el('span', { class: 't-verde' }, '■ entrate'), ' ', el('span', { class: 't-arancio' }, '■ uscite'), ' ', el('span', { class: 't-giallo' }, '– saldo'))),
    barreSvg(mesi, 'Entrate e uscite degli ultimi 12 mesi')));
  const perMese = {}; mine.forEach(o => { perMese[o.k] = (perMese[o.k] || 0) + o.imp; });
  let acc = Number(ini[c]) || 0; const ks = Object.keys(perMese).map(Number), inizio = ks.length ? Math.min(...ks) : kO;
  const serie = []; for (let k = inizio; k <= kO; k++) { acc += perMese[k] || 0; serie.push({ k, s: acc }); }
  const vis = serie.slice(-12);
  const linea = lineaSvg(vis.map(x => x.s), vis.map(x => MESI[x.k % 12][0]), 'var(--viola)', 'Saldo a fine mese');
  if (linea) parti.push(el('section', { class: 'tessera' }, el('div', { class: 'tessera__titolo' }, 'Saldo a fine mese'), el('div', { class: 'tessera__sotto' }, 'ricostruito dal saldo iniziale e dai movimenti'), linea));
  // dati del conto
  const ultima = mine.reduce((m, o) => (!m || o.d > m.d ? o : m), null);
  const rif = cc && (cc.ultimoImportAl || cc.lastUpdate || cc.ultimaOperazione);
  const riga = (ico, t, sotto, destra, fn) => el(fn ? 'a' : 'div', Object.assign({ class: 'voce' }, fn ? { href: '#', onclick: ev => { ev.preventDefault(); fn(); } } : {}),
    el('span', { class: 'conto-info__ico' }, ico), el('div', { class: 'voce__testi' }, el('div', { class: 'voce__titolo' }, t), el('div', { class: 'voce__sotto' }, sotto)), destra || null);
  const ico = k => window.Icone ? svgIco(Icone.strumento(k, 24)) : null;
  const righe = [
    riga(window.Icone && Icone.perEtichetta('Ultima transazione', 24) ? svgIco(Icone.perEtichetta('Ultima transazione', 24)) : null, 'Ultima operazione', ultima ? ultimaVolta(ultima.d) + ' · ' + (ultima.desc || ultima.fig) : 'nessuna'),
    cc ? riga(ico('imp'), 'Ultimo import da file', cc.ultimoImport ? giornoBreve(cc.ultimoImport.slice(0, 10)) + ' alle ' + cc.ultimoImport.slice(11, 16) : 'mai', null, () => go('imp')) : null,
    rif ? riga(ico('cerca'), 'Prossimo estratto conto', 'scarica i movimenti dal ' + giornoBreve(giornoDopo(rif))) : null,
    S.contoIni ? el('div', { class: 'voce conto-ini' }, el('span', { class: 'conto-info__ico' }, ico('saldo')), (() => {
      const inp = el('input', { class: 'input', inputmode: 'decimal', value: ini[c] !== undefined ? String(ini[c]).replace('.', ',') : '', placeholder: '0,00', 'aria-label': 'Saldo iniziale' });
      const salva = async () => { const t = inp.value.trim(), n = t === '' ? '' : parseNum(t); if (t !== '' && !isFinite(n)) { toast('Importo non valido', true); return; }
        try { await anSalva('saldo_iniziale', c, n); toast('Saldo iniziale di ' + c + ' salvato'); S.contoIni = false; renderConto(); } catch (er) { toast('Errore: ' + er.message, true); } };
      return el('div', { class: 'fila', style: 'flex:1;flex-wrap:nowrap' }, inp, el('button', { type: 'button', class: 'bottone-piccolo', onclick: salva }, 'Salva'));
    })())
      : riga(ico('saldo'), 'Saldo iniziale', ini[c] !== undefined ? eur(Number(ini[c])) + (mine.length ? ' prima del ' + giornoAnno(mine.reduce((m, o) => (!m || o.d < m ? o.d : m), null)) : '') : 'non impostato',
        el('span', { class: 'pillola pillola--verde' }, 'modifica'), () => { S.contoIni = true; renderConto(); })
  ];
  parti.push(el('section', { class: 'tessera tessera--stretta' }, ...righe.filter(Boolean)));
  parti.push(el('div', { class: 'griglia' }, el('a', { href: '#', class: 'tasto-testo', onclick: ev => { ev.preventDefault(); S.anUi.conto = c; go('an-cf'); } }, 'Cash flow per mese'),
    el('a', { href: '#', class: 'tasto-testo', onclick: ev => { ev.preventDefault(); S.anUi.conto = c; go('an-saldo'); } }, 'Saldo nel tempo')));
  fill(box, parti);
}
function tesseraNetto(s, T, beni, totBeni) {
  const n = s.date.length, liq = s.liq ? s.liq[n - 1] : 0, port = s.port ? s.port[n - 1] : 0, att = s.tot[n - 1] + totBeni, netto = att - T.debito;
  const parti = [el('div', { class: 'tessera__testa' }, el('span', { class: 'etichetta' }, 'Patrimonio netto'), el('button', { type: 'button', class: 'link', onclick: () => { S.patBeni = !S.patBeni; renderPatrimonio(); } }, S.patBeni ? 'Fatto' : (beni.length ? 'Modifica beni' : '+ Casa, auto…'))),
    el('div', { class: 'cifra cifra--grande' }, numeroConta('pat-netto', netto, eur0)),
    el('div', { class: 'pat-divisione', style: 'margin-top:10px' }, el('span', { style: 'flex:' + Math.max(0, liq) + ';background:var(--giallo)' }), el('span', { style: 'flex:' + Math.max(0, port) + ';background:var(--teal)' }), totBeni ? el('span', { style: 'flex:' + totBeni + ';background:var(--viola)' }) : null),
    el('div', { class: 'pat-netto-leg' }, el('span', null, el('i', { style: 'color:var(--giallo)' }, '■'), ' Conti', el('b', null, eur0(liq))), el('span', null, el('i', { style: 'color:var(--teal)' }, '■'), ' Investimenti', el('b', null, eur0(port))),
      beni.map(b => el('span', null, el('i', { style: 'color:var(--viola)' }, '■'), ' ' + b.nome, el('b', null, eur0(Number(b.valore) || 0)))))];
  if (T.debito) parti.push(el('a', { href: '#', class: 'pat-debiti', onclick: e => { e.preventDefault(); go('fin'); } }, el('span', null, '− Debiti'), el('b', null, eur0(-T.debito))));
  if (S.patBeni) {
    const righe = beni.concat([{ nome: '', valore: '' }]).map((b, i) => {
      const nome = el('input', { class: 'input', value: b.nome, placeholder: i === beni.length ? 'Casa (stima)' : '', 'aria-label': 'Nome del bene' });
      const val = el('input', { class: 'input', inputmode: 'decimal', value: b.valore === '' ? '' : String(b.valore).replace('.', ','), placeholder: 'valore €', 'aria-label': 'Valore' });
      const salva = () => { const l = beniLista(), v = parseNum(val.value), nm = nome.value.trim();
        if (!nm || !isFinite(v)) { if (i < l.length && !nm) { l.splice(i, 1); store.set('beni', l); renderPatrimonio(); } return; }
        l[i] = { nome: nm, valore: v }; store.set('beni', l); renderPatrimonio(); };
      nome.onchange = salva; val.onchange = salva;
      return el('div', { class: 'fila pat-bene', style: 'flex-wrap:nowrap' }, nome, val);
    });
    parti.push(el('div', { class: 'pat-beni' }, el('div', { class: 'tessera__sotto' }, 'Beni che non sono conti né investimenti: li sommo al patrimonio netto. Restano su questo dispositivo.'), righe));
  }
  return el('section', { class: 'tessera' }, parti);
}
function renderPatrimonio() {
  const box = $('pat'); if (!box) return;
  const s = patSeries();
  const parti = [el('div', { class: 'intestazione' }, el('div', { class: 'intestazione__testi' }, el('h1', null, 'Patrimonio'))), el('div', { id: 'patWarn' })];
  if (!S.stats) { parti.push(sagome(3)); fill(box, parti); return; }
  if (!s || !s.tot) parti.push(el('div', { class: 'tessera home-vuota' }, 'Nessun dato patrimonio: controlla la vista VW_Andamento_Patrimonio in BigQuery'));
  else {
    const n = s.date.length, from = S.patRange ? Math.max(0, n - S.patRange) : 0;
    const last = k => (s[k] ? s[k][n - 1] : null), tot = last('tot'), tot12 = n > 12 ? s.tot[n - 13] : null;
    const etichette = s.date.slice(from).map(d => { const [y, m] = d.split('-'); return MESI[Number(m) - 1] + ' ' + y.slice(2); });
    parti.push(el('section', { class: 'tessera' },
      el('span', { class: 'etichetta' }, 'Patrimonio totale'),
      el('div', { class: 'cifra cifra--grande' }, numeroConta('pat-tot', tot, eur0)),
      tot12 !== null ? el('div', { class: 'fila', style: 'margin:4px 0 10px' },
        el('span', { class: 'pillola pillola--' + (tot >= tot12 ? 'verde' : 'rosso') }, (tot >= tot12 ? '↑ ' : '↓ ') + eur0(Math.abs(tot - tot12)) + ' in 12 mesi'),
        tot12 ? el('span', { class: 'pillola' }, pct((tot - tot12) / tot12 * 100, 1)) : null) : null,
      lineaSvg(s.tot.slice(from), etichette, 'var(--teal)', 'Patrimonio totale nel tempo')));
    parti.push(el('div', { class: 'segmenti segmenti--teal' }, [[12, '1 anno'], [24, '2 anni'], [0, 'Tutto']].map(([v, t]) =>
      el('button', { type: 'button', 'aria-pressed': S.patRange === v ? 'true' : 'false', onclick: () => { S.patRange = v; store.set('patRange', v); renderPatrimonio(); } }, t))));
    const liq = last('liq'), port = last('port');
    if (liq !== null && port !== null) parti.push(el('section', { class: 'tessera' },
      el('div', { class: 'pat-divisione' }, el('span', { style: 'flex:' + Math.max(0, liq) + ';background:var(--giallo)' }), el('span', { style: 'flex:' + Math.max(0, port) + ';background:var(--teal)' })),
      el('div', { class: 'fila', style: 'justify-content:space-between;margin-top:10px' },
        el('div', null, el('div', { class: 'etichetta' }, 'Liquidità sui conti'), el('div', { class: 'cifra t-giallo', style: 'font-size:19px' }, eur0(liq))),
        el('div', { style: 'text-align:right' }, el('div', { class: 'etichetta' }, 'Investimenti'), el('div', { class: 'cifra', style: 'font-size:19px;color:var(--teal-testo)' }, eur0(port))))));
  }
  // conti
  const saldi = saldiConti();
  parti.push(el('div', { class: 'gruppo sezione-pat' }, el('span', null, 'Conti'), el('span', null, 'saldo calcolato')));
  if (!saldi) parti.push(el('div', { class: 'tessera home-vuota' }, 'Sto scaricando le operazioni per calcolare i saldi…'));
  else parti.push(el('div', { class: 'tessera tessera--stretta' }, saldi.map((x, i) => el('a', { href: '#', class: 'voce', onclick: e => { e.preventDefault(); apriConto(x.c); } },
    el('span', { class: 'icona-tessera' }, icoConto(x.c, i)),
    el('div', { class: 'voce__testi' }, el('div', { class: 'voce__titolo' }, x.c),
      el('div', { class: 'voce__sotto' }, x.ultima ? 'ultima ' + giorniFa(x.ultima, S.an.oggi) : 'nessuna operazione'),
      x.conIni ? null : el('span', { class: 'pillola pillola--giallo', style: 'display:inline-block;margin-top:3px' }, 'senza saldo iniziale')),
    el('span', { class: 'voce__valore' }, eur0(x.saldo)), frecciaDs()))));
  // patrimonio netto: quello di prima più gli altri beni, meno i debiti dei finanziamenti (09/12/2026)
  const T = finTotali(), beni = beniLista(), totBeni = beni.reduce((t, b) => t + (Number(b.valore) || 0), 0);
  if (s && s.tot && (T.l.length || beni.length || S.patBeni)) parti.splice(2, 0, tesseraNetto(s, T, beni, totBeni));
  // investimenti
  parti.push(el('div', { class: 'sezione' }, 'Investimenti'));
  if (s && s.port) {
    const port = s.port[s.port.length - 1], inv = s.inv ? s.inv[s.inv.length - 1] : null, g = inv ? port - inv : null;
    parti.push(el('a', { href: '#', class: 'tessera riga-link', onclick: e => { e.preventDefault(); go('st3'); } },
      window.Icone ? svgIco(Icone.strumento('st3', 36)) : null,
      el('div', { class: 'riga-link__testi' }, el('div', { class: 'riga-link__titolo' }, 'Rendimento'), el('div', { class: 'sotto' }, inv ? 'versati ' + eur0(inv) + ' · valore ' + eur0(port) : 'valore ' + eur0(port))),
      g !== null ? el('div', { style: 'text-align:right' }, el('div', { class: 'cifra ' + (g >= 0 ? 't-verde' : 't-rosso'), style: 'font-size:15px' }, signed(g)), el('div', { class: 'kpi__nota' }, pct(g / inv * 100, 1))) : null, frecciaDs()));
  }
  const strumentoDs = (k, t, sotto, v) => el('a', { href: '#', class: 'strumento', onclick: e => { e.preventDefault(); go(v); } },
    window.Icone ? svgIco(Icone.strumento(k, 28)) : null, el('div', null, el('div', { class: 'strumento__titolo' }, t), el('div', { class: 'strumento__sotto' }, sotto)));
  parti.push(el('div', { class: 'griglia' }, strumentoDs('st2', 'Titoli', 'Ogni titolo: prezzo, guadagno, vendita', 'st6'), strumentoDs('st1', 'Transazioni', 'Consulta, inserisci, duplica', 'st1')));
  // finanziamenti
  parti.push(el('div', { class: 'gruppo sezione-pat' }, el('span', null, 'Finanziamenti'), finLista().length ? el('a', { href: '#', class: 'link', onclick: e => { e.preventDefault(); go('fin'); } }, 'Tutti') : el('span', null, '')));
  if (!T.l.length) parti.push(el('a', { href: '#', class: 'tessera riga-link', onclick: e => { e.preventDefault(); go(finLista().length ? 'fin' : 'fin-nuovo'); } }, finIco('mutuo', 32),
    el('div', { class: 'riga-link__testi' }, el('div', { class: 'riga-link__titolo' }, finLista().length ? 'Nessun finanziamento in corso' : 'Aggiungi un mutuo o un prestito'), el('div', { class: 'sotto' }, 'piano delle rate, debito residuo e patrimonio netto')), frecciaDs()));
  else parti.push(el('div', { class: 'tessera tessera--stretta' }, T.l.map(x => el('a', { href: '#', class: 'voce', onclick: e => { e.preventDefault(); S.da['fin-det'] = 'pat'; apriFin(x.f.id); } },
    el('span', { class: 'icona-tessera' }, finIco(x.f.tipo, 26)), el('div', { class: 'voce__testi' }, el('div', { class: 'voce__titolo' }, x.f.nome),
      el('div', { class: 'voce__sotto' }, x.C.pagate + '/' + x.C.n + ' rate' + (x.C.prossima ? ' · prossima il ' + giornoBreve(x.C.prossima.d) : ''))), el('span', { class: 'voce__valore' }, eur0(-x.C.residuo)), frecciaDs()))));
  // ultimi mesi
  if (s && s.tot) {
    const n = s.date.length, righe = [];
    for (let i = n - 1; i >= Math.max(0, n - 6); i--) {
      const [y, m] = s.date[i].split('-');
      righe.push(el('tr', null, el('td', null, MESI[Number(m) - 1] + ' ' + y.slice(2)), el('td', null, eur0(s.tot[i]).replace(' €', '')),
        el('td', null, s.liq ? eur0(s.liq[i]).replace(' €', '') : '—'), el('td', null, s.port ? eur0(s.port[i]).replace(' €', '') : '—')));
    }
    parti.push(tesseraDs('Ultimi mesi', [el('table', { class: 'tabella' }, el('thead', null, el('tr', null, ['Mese', 'Totale', 'Liquidità', 'Portaf.'].map(t => el('th', null, t)))), el('tbody', null, righe))]));
  }
  parti.push(el('div', { class: 'fonte' }, 'Fonte: ' + (S.stats.fonte || 'BigQuery') + ' · valori di fine mese'));
  fill(box, parti);
  warnBox('patWarn', ['Patrimonio']);
  if (!saldi) caricaOperazioni(false).then(() => { if (S.view === 'pat') renderPatrimonio(); }).catch(() => {});
}


/* ======================= FINANZIAMENTI (09/12/2026, tavole M-*) =======================
   Mutui e prestiti: piano di ammortamento alla francese calcolato qui, debito residuo nel patrimonio netto,
   rate riconosciute tra i movimenti, simulatore di estinzione anticipata.
   I finanziamenti e gli altri beni (casa, auto…) stanno per ora solo su questo dispositivo ('finanziamenti',
   'beni'): per averli anche sugli altri serve un foglio dedicato nello script. */
const FIN_TIPI = { mutuo: 'Mutuo', auto: 'Prestito auto', prestito: 'Prestito', altro: 'Altro' };
const finLista = () => store.get('finanziamenti', []);
const finSalva = l => store.set('finanziamenti', l);
const finOggi = () => (S.an && S.an.oggi) || iso(new Date());
const finRata = (P, tanPct, n) => { const r = tanPct / 1200; return r ? P * r / (1 - Math.pow(1 + r, -n)) : P / n; };
function finAggiungiMesi(d, k) { // stessa data k mesi dopo (31 → ultimo giorno del mese)
  const [y, m, g] = d.split('-').map(Number), t = y * 12 + m - 1 + k, yy = Math.floor(t / 12), mm = t % 12 + 1;
  return yy + '-' + String(mm).padStart(2, '0') + '-' + String(Math.min(g, new Date(yy, mm, 0).getDate())).padStart(2, '0');
}
function finCalcola(f) {
  const P = Number(f.importo) || 0, n = Math.max(1, Math.round(Number(f.mesi) || 1)), tan = Number(f.tan) || 0, r = tan / 1200;
  const R = Number(f.rata) > 0 ? Number(f.rata) : finRata(P, tan, n);
  const righe = []; let res = P;
  for (let k = 1; k <= n && res > 0.005; k++) {
    const i = res * r, c = Math.min(res, R - i); res = Math.max(0, res - c);
    righe.push({ k, d: finAggiungiMesi(f.inizio, k - 1), i, c, rata: c + i, res });
  }
  const oggi = finOggi(), pagate = righe.filter(x => x.d <= oggi).length, residuo = pagate ? righe[pagate - 1].res : P;
  const anno = Number(oggi.slice(0, 4));
  return { P, n: righe.length, tan, R, righe, pagate, residuo, prossima: righe[pagate] || null, fine: righe.length ? righe[righe.length - 1].d : f.inizio,
    intPagati: righe.slice(0, pagate).reduce((t, x) => t + x.i, 0), intResidui: righe.slice(pagate).reduce((t, x) => t + x.i, 0),
    intAnno: y => righe.filter(x => Number(x.d.slice(0, 4)) === y).reduce((t, x) => t + x.i, 0), anno, finito: pagate >= righe.length };
}
// rate già scadute confrontate con i movimenti: ✓ trovata uguale, ! trovata con importo diverso, ? non trovata
function finRateNeiMovimenti(f, C, quante) {
  if (!S.an || !S.an.ops) return null;
  const ops = anOps().filter(o => o.imp < 0 && (!f.conto || o.conto === f.conto) && (!f.cat || o.fig === f.cat || o.pad === f.cat)), usate = new Set();
  const giorni = (a, b) => Math.abs((new Date(a) - new Date(b)) / 864e5);
  return C.righe.slice(0, C.pagate).slice(-(quante || 1e9)).reverse().map(x => {
    let best = null;
    ops.forEach(o => { if (usate.has(o) || giorni(o.d, x.d) > 6) return; const diff = Math.abs(-o.imp - x.rata);
      if (diff <= Math.max(3, x.rata * 0.1) && (!best || diff < best.diff)) best = { o, diff }; });
    if (best) usate.add(best.o);
    return { x, o: best ? best.o : null, stato: !best ? 'manca' : best.diff < 0.01 ? 'ok' : 'diff' };
  });
}
function finEstinzione(C, V, modo) {
  const r = C.tan / 1200, res = Math.max(0, C.residuo - V), resto = C.n - C.pagate;
  if (res <= 0) return { res: 0, n: 0, R: 0, interessi: 0, risparmio: C.intResidui, mesiPrima: resto };
  if (modo === 'rata') { const R2 = finRata(res, C.tan, resto); const int2 = R2 * resto - res; return { res, n: resto, R: R2, interessi: int2, risparmio: C.intResidui - int2, mesiPrima: 0 }; }
  const n2 = r ? Math.ceil(-Math.log(1 - res * r / C.R) / Math.log(1 + r)) : Math.ceil(res / C.R);
  const int2 = Math.max(0, C.R * n2 - res); return { res, n: n2, R: C.R, interessi: int2, risparmio: C.intResidui - int2, mesiPrima: resto - n2 };
}
const finMese = d => MESI_LUNGHI[Number(d.slice(5, 7)) - 1].toLowerCase() + ' ' + d.slice(0, 4);
const finIco = (tipo, px) => svgIco(tipo === 'mutuo'
  ? '<svg width="' + px + '" height="' + px + '" viewBox="0 0 32 32"><path d="M4 15L16 5l12 10v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z" style="fill:var(--teal)"/><rect x="13" y="19" width="6" height="9" rx="1" style="fill:var(--ico-buco)"/><path d="M2 16L16 4l14 12" fill="none" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" style="stroke:var(--teal-scuro)"/></svg>'
  : tipo === 'auto'
    ? '<svg width="' + px + '" height="' + px + '" viewBox="0 0 32 32"><rect x="4" y="13" width="24" height="9" rx="3" style="fill:var(--blu)"/><path d="M8 13l3-5h10l3 5" style="fill:var(--blu)"/><circle cx="10" cy="23" r="3" style="fill:var(--testo)"/><circle cx="22" cy="23" r="3" style="fill:var(--testo)"/></svg>'
    : '<svg width="' + px + '" height="' + px + '" viewBox="0 0 32 32"><rect x="3" y="8" width="26" height="17" rx="4" style="fill:var(--viola)"/><circle cx="16" cy="16.5" r="4.5" style="fill:var(--ico-buco)"/><path d="M16 14v5" stroke-width="2" stroke-linecap="round" style="stroke:var(--viola)"/></svg>');
const finTesta = (sopra, titolo, destra) => el('div', { class: 'intestazione' },
  el('button', { type: 'button', class: 'tasto-tondo', 'aria-label': 'Indietro', onclick: indietro }, svgIco(indietroSvg)),
  el('div', { class: 'intestazione__testi' }, sopra ? el('div', { class: 'etichetta' }, sopra) : null, el('h1', null, titolo)), destra || null);
function finTotali() {
  const l = finLista().filter(f => !f.chiuso).map(f => ({ f, C: finCalcola(f) })).filter(x => !x.C.finito);
  return { l, debito: l.reduce((t, x) => t + x.C.residuo, 0), rate: l.reduce((t, x) => t + x.C.R, 0), intResidui: l.reduce((t, x) => t + x.C.intResidui, 0), originario: l.reduce((t, x) => t + x.C.P, 0) };
}
function finProssima() { // la rata più vicina tra quelle in corso
  return finTotali().l.filter(x => x.C.prossima).map(x => ({ f: x.f, r: x.C.prossima, giorni: Math.round((new Date(x.C.prossima.d) - new Date(finOggi())) / 864e5) })).sort((a, b) => a.giorni - b.giorni)[0] || null;
}
function apriFin(id) { S.finId = id; go('fin-det'); }
function renderFin() {
  const v = S.view;
  if (v === 'fin') return renderFinLista();
  if (v === 'fin-nuovo') return renderFinNuovo();
  const f = finLista().find(x => x.id === S.finId);
  if (!f) { go('fin', true); return; }
  if (v === 'fin-det') renderFinDettaglio(f); else if (v === 'fin-piano') renderFinPiano(f); else if (v === 'fin-est') renderFinEst(f);
}
function rigaFin(f) {
  const C = finCalcola(f), fr = C.pagate / C.n;
  return el('a', { href: '#', class: 'tessera fin-riga', onclick: e => { e.preventDefault(); apriFin(f.id); } },
    el('div', { class: 'fila', style: 'flex-wrap:nowrap;gap:12px' }, el('span', { class: 'icona-tessera' }, finIco(f.tipo, 28)),
      el('div', { class: 'voce__testi' }, el('div', { class: 'voce__titolo' }, f.nome), el('div', { class: 'voce__sotto' }, 'rata ' + eur(C.R) + ' · il ' + Number(f.inizio.slice(8)) + ' del mese')),
      el('div', { style: 'text-align:right' }, el('div', { class: 'cifra', style: 'font-size:17px' }, eur0(C.residuo)), el('div', { class: 'kpi__nota' }, 'da restituire'))),
    el('div', { class: 'barra barra--teal', style: 'margin-top:12px' }, el('span', { style: 'width:' + (fr * 100).toFixed(1) + '%' })),
    el('div', { class: 'scala' }, el('span', null, C.pagate + ' di ' + C.n + ' rate · ' + Math.round(fr * 100) + '%'), el('span', null, 'fine ' + MESI[Number(C.fine.slice(5, 7)) - 1].toLowerCase() + ' ' + C.fine.slice(0, 4))));
}
function renderFinLista() {
  const box = $('fin'); if (!box) return;
  const T = finTotali(), tutti = finLista(), conclusi = tutti.filter(f => f.chiuso || finCalcola(f).finito);
  const parti = [finTesta('Patrimonio', 'Finanziamenti', el('button', { type: 'button', class: 'tasto-testo', onclick: () => { S.finModifica = null; go('fin-nuovo'); } }, '+ Nuovo'))];
  if (!tutti.length) {
    parti.push(el('section', { class: 'tessera fin-vuoto' }, finIco('mutuo', 48), el('div', { class: 'tessera__titolo' }, 'Nessun finanziamento'),
      el('div', { class: 'tessera__sotto' }, 'Aggiungi un mutuo o un prestito: calcolo il piano delle rate, il debito che resta e lo tolgo dal patrimonio netto. Le rate le ritrovo da solo tra i movimenti.'),
      el('button', { type: 'button', class: 'bottone', onclick: () => { S.finModifica = null; go('fin-nuovo'); } }, 'Aggiungi un finanziamento')));
    fill(box, parti); return;
  }
  if (T.l.length) {
    const restituito = T.originario ? 1 - T.debito / T.originario : 0;
    const anno = T.l.reduce((t, x) => t + x.C.righe.slice(x.C.pagate, x.C.pagate + 12).reduce((s, r) => s + r.c, 0), 0);
    parti.push(el('section', { class: 'tessera' }, el('div', { class: 'etichetta' }, 'Debito residuo'), el('div', { class: 'cifra cifra--grande' }, numeroConta('fin-debito', T.debito, eur0)),
      el('div', { class: 'fila', style: 'margin:4px 0 10px' }, el('span', { class: 'pillola pillola--verde' }, '↓ ' + eur0(anno) + ' nei prossimi 12 mesi'), el('span', { class: 'pillola' }, 'restituito ' + Math.round(restituito * 100) + '%')),
      el('div', { class: 'barra barra--alta barra--teal' }, el('span', { style: 'width:' + (restituito * 100).toFixed(1) + '%' })),
      el('div', { class: 'fila', style: 'justify-content:space-between;margin-top:10px;flex-wrap:nowrap' },
        el('div', null, el('div', { class: 'etichetta' }, 'Rate al mese'), el('div', { class: 'cifra', style: 'font-size:18px' }, eur(T.rate))),
        el('div', { style: 'text-align:right' }, el('div', { class: 'etichetta' }, 'Interessi ancora da pagare'), el('div', { class: 'cifra t-arancio', style: 'font-size:18px' }, eur0(T.intResidui))))));
    const p = finProssima();
    if (p) parti.push(el('section', { class: 'tessera' }, el('div', { class: 'fila', style: 'flex-wrap:nowrap;gap:12px' }, el('span', { class: 'distintivo distintivo--giallo distintivo--grande' }, String(Number(p.r.d.slice(8)))),
      el('div', { class: 'voce__testi' }, el('div', { class: 'voce__titolo' }, p.giorni <= 0 ? 'Rata in scadenza oggi' : 'Prossima rata tra ' + p.giorni + (p.giorni === 1 ? ' giorno' : ' giorni')),
        el('div', { class: 'voce__sotto' }, p.f.nome + ' · ' + giornoBreve(p.r.d) + (p.f.conto ? ' · ' + p.f.conto : ''))), el('span', { class: 'voce__valore' }, eur(p.r.rata)))));
    parti.push(el('div', { class: 'gruppo sezione-pat' }, el('span', null, 'In corso'), el('span', null, T.l.length === 1 ? '1 finanziamento' : T.l.length + ' finanziamenti')));
    T.l.forEach(x => parti.push(rigaFin(x.f)));
  }
  if (conclusi.length) {
    parti.push(el('div', { class: 'sezione' }, 'Conclusi'));
    parti.push(el('div', { class: 'tessera tessera--stretta' }, conclusi.map(f => { const C = finCalcola(f);
      return el('a', { href: '#', class: 'voce', onclick: e => { e.preventDefault(); apriFin(f.id); } }, el('span', { class: 'distintivo distintivo--verde' }, '✓'),
        el('div', { class: 'voce__testi' }, el('div', { class: 'voce__titolo' }, f.nome), el('div', { class: 'voce__sotto' }, eur0(C.P) + ' in ' + C.n + ' rate · ' + (f.chiuso ? 'chiuso' : 'finito a ' + finMese(C.fine)))), frecciaDs()); })));
  }
  parti.push(el('p', { class: 'fonte' }, 'Salvati su questo dispositivo.'));
  fill(box, parti);
}
function renderFinDettaglio(f) {
  const box = $('fin'); const C = finCalcola(f), fr = C.pagate / C.n, nx = C.prossima;
  const parti = [finTesta(FIN_TIPI[f.tipo] || 'Finanziamento', f.nome, el('button', { type: 'button', class: 'tasto-testo', onclick: () => { S.finModifica = f.id; go('fin-nuovo'); } }, 'Modifica'))];
  parti.push(el('section', { class: 'tessera' },
    el('div', { class: 'fila', style: 'flex-wrap:nowrap;gap:14px' }, finIco(f.tipo, 46), el('div', null, el('div', { class: 'etichetta' }, C.finito ? 'Finito' : 'Da restituire'), el('div', { class: 'cifra cifra--grande' }, numeroConta('fin-' + f.id, C.residuo, eur)))),
    el('div', { class: 'barra barra--alta barra--teal', style: 'margin-top:12px' }, el('span', { style: 'width:' + (fr * 100).toFixed(1) + '%' })),
    el('div', { class: 'scala' }, el('span', null, C.pagate + ' di ' + C.n + ' rate pagate'), el('span', null, 'ultima rata ' + finMese(C.fine))),
    el('div', { class: 'fila', style: 'margin-top:10px' }, el('span', { class: 'pillola' }, eur0(C.P) + ' · TAN ' + String(C.tan).replace('.', ',') + '%'),
      el('span', { class: 'pillola' }, C.n % 12 ? C.n + ' mesi' : C.n / 12 + (C.n === 12 ? ' anno' : ' anni')), f.conto ? el('span', { class: 'pillola' }, f.conto) : null)));
  if (nx) parti.push(el('section', { class: 'tessera' },
    el('div', { class: 'tessera__testa' }, el('span', { class: 'tessera__titolo' }, 'Prossima rata · ' + giornoBreve(nx.d)), el('span', { class: 'cifra', style: 'font-size:18px' }, eur(nx.rata))),
    el('div', { class: 'fin-quote' }, el('span', { style: 'flex:' + nx.c.toFixed(2) + ';background:var(--teal)' }), el('span', { style: 'flex:' + nx.i.toFixed(2) + ';background:var(--arancio)' })),
    el('div', { class: 'fila', style: 'justify-content:space-between' }, el('span', { class: 'fin-leg', style: 'color:var(--teal-testo)' }, '■ capitale ' + eur(nx.c)), el('span', { class: 'fin-leg t-arancio' }, '■ interessi ' + eur(nx.i)))));
  parti.push(el('div', { class: 'griglia' }, kpi('Capitale restituito', eur0(C.P - C.residuo)), kpi('Interessi pagati', eur0(C.intPagati)),
    kpi('Interessi da pagare', eur0(C.intResidui)), kpi('Interessi nel ' + C.anno, eur0(C.intAnno(C.anno)))));
  // rate trovate nei movimenti
  const rate = finRateNeiMovimenti(f, C, S.finTutte ? 0 : 4);
  if (rate === null) { parti.push(el('div', { class: 'tessera home-vuota' }, 'Sto scaricando le operazioni per cercare le rate…')); caricaOperazioni(false).then(() => { if (S.view === 'fin-det') renderFin(); }).catch(() => {}); }
  else if (rate.length) {
    const segno = { ok: ['distintivo--verde', '✓'], diff: ['distintivo--giallo', '!'], manca: ['distintivo--rosso', '?'] };
    parti.push(el('section', { class: 'tessera' }, el('div', { class: 'tessera__testa' }, el('span', { class: 'tessera__titolo' }, 'Rate nei movimenti'),
      C.pagate > 4 ? el('button', { type: 'button', class: 'link', onclick: () => { S.finTutte = !S.finTutte; renderFin(); } }, S.finTutte ? 'Meno' : 'Tutte') : null),
    rate.map(({ x, o, stato }) => el('div', { class: 'voce' }, el('span', { class: 'distintivo ' + segno[stato][0] }, segno[stato][1]),
      el('div', { class: 'voce__testi' }, el('div', { class: 'voce__titolo' }, MESI_LUNGHI[Number(x.d.slice(5, 7)) - 1] + ' ' + x.d.slice(0, 4)),
        el('div', { class: 'voce__sotto' }, !o ? 'Non trovata tra i movimenti (' + giornoBreve(x.d) + ')' : giornoBreve(o.d) + ' · ' + o.conto + (o.desc ? ' · ' + o.desc : '') + (stato === 'diff' ? ' · ' + eur(Math.abs(-o.imp - x.rata)) + (-o.imp > x.rata ? ' in più' : ' in meno') + ' del piano' : ''))),
      el('span', { class: 'voce__valore' }, o ? eur(o.imp) : '−' + eur(x.rata))))));
  }
  parti.push(el('div', { class: 'griglia' }, el('a', { href: '#', class: 'tasto-testo', onclick: e => { e.preventDefault(); go('fin-piano'); } }, 'Piano delle rate'),
    C.finito ? null : el('a', { href: '#', class: 'tasto-testo tasto-testo--blu', onclick: e => { e.preventDefault(); S.finEst = { v: '', modo: 'durata' }; go('fin-est'); } }, 'Estingui prima')));
  fill(box, parti);
}
function renderFinPiano(f) {
  const box = $('fin'); const C = finCalcola(f);
  const anni = {}; C.righe.forEach(x => { const y = Number(x.d.slice(0, 4)); const a = anni[y] || (anni[y] = { c: 0, i: 0, res: 0 }); a.c += x.c; a.i += x.i; a.res = x.res; });
  const ys = Object.keys(anni).map(Number).sort((a, b) => a - b), W = 330, H = 150, bw = W / ys.length, mx = Math.max(...ys.map(y => anni[y].c + anni[y].i));
  let b = '';
  ys.forEach((y, j) => { const a = anni[y], hc = a.c / mx * (H - 22), hi = a.i / mx * (H - 22), x = j * bw + 1, op = y >= C.anno ? '1' : '.45';
    b += '<rect x="' + x.toFixed(1) + '" y="' + (H - 22 - hc - hi).toFixed(1) + '" width="' + Math.max(1, bw - 2).toFixed(1) + '" height="' + hi.toFixed(1) + '" rx="2" opacity="' + op + '" style="fill:var(--arancio)"/>';
    b += '<rect x="' + x.toFixed(1) + '" y="' + (H - 22 - hc).toFixed(1) + '" width="' + Math.max(1, bw - 2).toFixed(1) + '" height="' + hc.toFixed(1) + '" rx="2" opacity="' + op + '" style="fill:var(--teal)"/>';
    const passo = Math.max(1, Math.ceil(ys.length / 5));
    if ((j % passo === 0 && ys.length - 1 - j >= passo / 2) || j === ys.length - 1) b += '<text x="' + (j === ys.length - 1 ? x + bw - 2 : j === 0 ? x : x + bw / 2).toFixed(1) + '" y="' + (H - 5) + '" text-anchor="' + (j === ys.length - 1 ? 'end' : j === 0 ? 'start' : 'middle') + '">' + y + '</text>'; });
  const jo = ys.indexOf(C.anno);
  if (jo > 0) b += '<line x1="' + (jo * bw).toFixed(1) + '" x2="' + (jo * bw).toFixed(1) + '" y1="0" y2="' + (H - 22) + '" stroke-width="1.5" stroke-dasharray="3 3" style="stroke:var(--testo)"/><text x="' + (jo * bw + 4).toFixed(1) + '" y="11" style="fill:var(--testo);font-weight:800">oggi</text>';
  const graf = el('div', { class: 'grafico', role: 'img', 'aria-label': 'Capitale e interessi per anno' }); graf.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" style="display:block;height:auto">' + b + '</svg>';
  const tutte = !!S.finPianoTutto, vis = tutte ? ys : ys.filter(y => y >= C.anno - 1).slice(0, 6);
  const parti = [finTesta(f.nome, 'Piano delle rate'),
    el('section', { class: 'tessera' }, el('div', { class: 'tessera__titolo' }, 'Ogni anno'), el('div', { class: 'tessera__sotto' }, 'Gli interessi pesano all\'inizio, poi la rata diventa quasi tutta capitale'),
      el('div', { class: 'legenda', style: 'margin:8px 0 4px' }, el('span', { style: 'color:var(--teal-testo)' }, '■ capitale'), ' ', el('span', { class: 't-arancio' }, '■ interessi')), graf),
    el('section', { class: 'tessera' }, el('table', { class: 'tabella fin-tabella' }, el('thead', null, el('tr', null, ['Anno', 'Capitale', 'Interessi', 'Residuo'].map(t => el('th', null, t)))),
      el('tbody', null, vis.map(y => el('tr', { class: y === C.anno ? 'fin-ora' : null }, el('td', null, String(y)), el('td', { style: 'color:var(--teal-testo)' }, eur0(anni[y].c)), el('td', { class: 't-arancio' }, eur0(anni[y].i)), el('td', null, eur0(anni[y].res)))))),
      ys.length > vis.length || tutte ? el('button', { type: 'button', class: 'link', style: 'display:block;margin:10px auto 0', onclick: () => { S.finPianoTutto = !tutte; renderFin(); } }, tutte ? 'Mostra meno' : 'Mostra tutti i ' + ys.length + ' anni') : null)];
  const i730 = C.intAnno(C.anno - 1);
  if (i730 > 0) parti.push(el('section', { class: 'tessera' }, el('div', { class: 'fila', style: 'flex-wrap:nowrap;gap:12px' }, window.Icone ? svgIco(Icone.strumento('730', 32)) : null,
    el('div', { class: 'voce__testi' }, el('div', { class: 'voce__titolo' }, 'Interessi per il 730'), el('div', { class: 'voce__sotto' }, eur(i730) + ' pagati nel ' + (C.anno - 1) + (f.tipo === 'mutuo' ? ' · gli interessi del mutuo per la prima casa sono detraibili' : ''))))));
  fill(box, parti);
}
function renderFinEst(f) {
  const box = $('finEst'); if (!box) return;
  const C = finCalcola(f), U = S.finEst || (S.finEst = { v: '', modo: 'durata' });
  const V = Math.min(C.residuo, parseNum(U.v) || 0), E = finEstinzione(C, V, U.modo), E2 = finEstinzione(C, V, U.modo === 'rata' ? 'durata' : 'rata');
  const inp = el('input', { class: 'fin-importo', inputmode: 'decimal', value: U.v, placeholder: '0', 'aria-label': 'Quanto vuoi versare oggi' });
  inp.oninput = () => { U.v = inp.value; clearTimeout(S.finEstT); S.finEstT = setTimeout(() => { renderFin(); const i = $('finEst').querySelector('.fin-importo'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 350); };
  const scelte = [5000, 10000, 20000].filter(x => x < C.residuo).map(x => chip(eur0(x).replace(' €', ''), V === x, () => { U.v = String(x); renderFin(); }));
  scelte.push(chip('Tutto', V >= C.residuo - 0.005 && V > 0, () => { U.v = C.residuo.toFixed(2).replace('.', ','); renderFin(); }));
  const nuovaFine = E.n ? finAggiungiMesi(C.prossima ? C.prossima.d : finOggi(), E.n - 1) : finOggi();
  const parti = [finTesta(f.nome, 'Estingui prima'),
    el('section', { class: 'tessera' }, el('div', { class: 'etichetta' }, 'Quanto vuoi versare oggi?'), el('div', { class: 'fila fin-importo-riga', style: 'flex-wrap:nowrap' }, el('span', null, '€'), inp), el('div', { class: 'fila' }, scelte)),
    el('div', { class: 'segmenti segmenti--blu' }, [['durata', 'Accorcia la durata'], ['rata', 'Abbassa la rata']].map(([k, t]) => el('button', { type: 'button', 'aria-pressed': U.modo === k ? 'true' : 'false', onclick: () => { U.modo = k; renderFin(); } }, t)))];
  if (!V) parti.push(el('div', { class: 'tessera home-vuota' }, 'Scrivi una somma per vedere quanto risparmi.'));
  else {
    const anni = Math.floor(E.mesiPrima / 12), mesi = E.mesiPrima % 12;
    const prima = E.res <= 0 ? 'Chiudi il finanziamento oggi: niente più rate.' : U.modo === 'rata' ? 'La rata scende da ' + eur(C.R) + ' a ' + eur(E.R) + ', fino a ' + finMese(C.fine) + '.'
      : 'Finisci ' + (anni ? anni + (anni === 1 ? ' anno' : ' anni') + (mesi ? ' e ' : '') : '') + (mesi ? mesi + (mesi === 1 ? ' mese' : ' mesi') : '') + ' prima, con la stessa rata di ' + eur(C.R) + '.';
    parti.push(el('section', { class: 'tessera fin-risparmio' }, el('div', { class: 'fila', style: 'flex-wrap:nowrap;gap:12px' }, el('span', { class: 'distintivo distintivo--verde distintivo--grande' }, '€'),
      el('div', null, el('div', { class: 'etichetta' }, 'Risparmi di interessi'), el('div', { class: 'cifra cifra--grande t-verde' }, eur0(E.risparmio)))), el('p', { class: 'fin-frase' }, prima)));
    const barra = (t, val, frac, col) => el('div', { class: 'fin-confronto' }, el('div', { class: 'fila', style: 'justify-content:space-between' }, el('span', null, t), el('span', null, val)),
      el('div', { class: 'barra barra--alta', style: 'margin-top:5px' }, el('span', { style: 'width:' + (Math.max(0, Math.min(1, frac)) * 100).toFixed(1) + '%;background:' + col })));
    parti.push(el('section', { class: 'tessera' }, el('div', { class: 'tessera__titolo' }, 'Prima e dopo'),
      U.modo === 'rata' ? [barra('Rata oggi', eur(C.R), 1, 'var(--spento)'), barra('Rata dopo', eur(E.R), E.R / C.R, 'var(--teal)')]
        : [barra('Ultima rata oggi', finMese(C.fine), 1, 'var(--spento)'), barra('Ultima rata dopo', E.res <= 0 ? 'oggi' : finMese(nuovaFine), E.n / Math.max(1, C.n - C.pagate), 'var(--teal)')],
      barra('Interessi da pagare oggi', eur0(C.intResidui), 1, 'var(--spento)'), barra('Interessi da pagare dopo', eur0(E.interessi), C.intResidui ? E.interessi / C.intResidui : 0, 'var(--arancio)')));
    if (E.res > 0) parti.push(el('section', { class: 'tessera' }, el('div', { class: 'etichetta' }, U.modo === 'rata' ? 'Con «Accorcia la durata»' : 'Con «Abbassa la rata»'),
      el('div', { class: 'fin-frase' }, U.modo === 'rata' ? 'Finisci ' + E2.mesiPrima + ' mesi prima · risparmi ' + eur0(E2.risparmio) + ' di interessi' : 'Rata da ' + eur(C.R) + ' a ' + eur(E2.R) + ' · risparmi ' + eur0(E2.risparmio) + ' di interessi')));
  }
  parti.push(el('p', { class: 'fonte', style: 'text-align:center' }, 'Simulazione a tasso fisso e senza penali: la banca può applicare spese di estinzione.'));
  fill(box, parti);
}
function renderFinNuovo() {
  const box = $('finNuovo'); if (!box) return;
  const esistente = S.finModifica ? finLista().find(x => x.id === S.finModifica) : null;
  if (!S.finBozza || S.finBozza.per !== (S.finModifica || 'nuovo'))
    S.finBozza = Object.assign({ per: S.finModifica || 'nuovo', tipo: 'mutuo', nome: '', importo: '', tan: '', durata: '', unita: 'anni', inizio: iso(new Date()), conto: '', cat: '', rata: '' },
      esistente ? { tipo: esistente.tipo, nome: esistente.nome, importo: String(esistente.importo).replace('.', ','), tan: String(esistente.tan).replace('.', ','), durata: String(esistente.mesi % 12 ? esistente.mesi : esistente.mesi / 12), unita: esistente.mesi % 12 ? 'mesi' : 'anni', inizio: esistente.inizio, conto: esistente.conto || '', cat: esistente.cat || '', rata: esistente.rata ? String(esistente.rata).replace('.', ',') : '' } : {});
  const B = S.finBozza;
  const campo = (etichetta, k, attrs) => { const i = el('input', Object.assign({ class: 'input', value: B[k] || '', 'aria-label': etichetta }, attrs || {}));
    i.oninput = () => { B[k] = i.value; clearTimeout(S.finNuovoT); S.finNuovoT = setTimeout(aggiornaCalcolo, 250); }; return el('label', { class: 'campo' }, el('span', { class: 'etichetta' }, etichetta), i); };
  const scelta = (etichetta, k, opzioni) => { const s = el('select', { 'aria-label': etichetta, onchange: e => { B[k] = e.target.value; aggiornaCalcolo(); } }, el('option', { value: '' }, '—'),
      opzioni.map(o => el('option', Object.assign({ value: o }, B[k] === o ? { selected: 'selected' } : {}), o)));
    return el('label', { class: 'campo' }, el('span', { class: 'etichetta' }, etichetta), s); };
  const conti = (S.an && S.an.conti) || (S.cfg && S.cfg.conti) || [];
  const cats = (S.cfg && S.cfg.categorie ? S.cfg.categorie.flatMap(c => c.figli.map(x => x)) : []).sort();
  const calcolo = el('div'), trovate = el('div');
  const dati = () => { const mesi = Math.round((parseNum(B.durata) || 0) * (B.unita === 'anni' ? 12 : 1));
    return { tipo: B.tipo, nome: B.nome.trim() || FIN_TIPI[B.tipo], importo: parseNum(B.importo), tan: parseNum(B.tan) || 0, mesi, inizio: B.inizio, conto: B.conto, cat: B.cat, rata: parseNum(B.rata) > 0 ? parseNum(B.rata) : null }; };
  function aggiornaCalcolo() {
    const d = dati(), ok = d.importo > 0 && d.mesi > 0 && /^\d{4}-\d\d-\d\d$/.test(d.inizio || '');
    if (!ok) { fill(calcolo, [el('div', { class: 'tessera__sotto' }, 'Scrivi importo, durata e data della prima rata: calcolo io la rata.')]); fill(trovate, []); return; }
    const C = finCalcola(d), calc = finRata(d.importo, d.tan, d.mesi);
    fill(calcolo, [el('div', { class: 'tessera__testa' }, el('span', { class: 'tessera__titolo' }, d.rata ? 'Rata della banca' : 'Rata calcolata'), el('span', { class: 'cifra', style: 'font-size:22px' }, eur(C.R))),
      el('div', { class: 'tessera__sotto' }, d.rata ? 'Il calcolo con ammortamento alla francese darebbe ' + eur(calc) + '.' : 'Ammortamento alla francese: la rata resta uguale. Se la banca dice un altro importo, scrivilo qui sotto e uso quello.'),
      el('div', { class: 'tessera__sotto', style: 'margin-top:6px' }, 'Interessi totali ' + eur0(C.righe.reduce((t, x) => t + x.i, 0)) + ' · ultima rata ' + finMese(C.fine))]);
    const r = finRateNeiMovimenti(d, C, 0);
    if (!r || !C.pagate) { fill(trovate, []); return; }
    const n = r.filter(x => x.o).length, manca = r.filter(x => !x.o);
    fill(trovate, [el('div', { class: 'tessera fin-trovate' + (n ? '' : ' fin-trovate--no') }, el('div', { class: 'fila', style: 'flex-wrap:nowrap;gap:12px' },
      el('span', { class: 'distintivo ' + (n ? 'distintivo--verde' : 'distintivo--giallo') }, n ? '✓' : '!'),
      el('div', { class: 'voce__testi' }, el('div', { class: 'voce__titolo' }, n ? 'Trovate ' + n + (n === 1 ? ' rata' : ' rate') + ' nei movimenti' : 'Nessuna rata trovata nei movimenti'),
        el('div', { class: 'voce__sotto' }, n ? 'da ' + eur(C.R) + (d.conto ? ' su ' + d.conto : '') + (manca.length ? ' · ne ' + (manca.length === 1 ? 'manca 1' : 'mancano ' + manca.length) + ' (' + manca.slice(0, 2).map(x => finMese(x.x.d)).join(', ') + ')' : ' · tutte') : 'Controlla conto, categoria e data della prima rata.')))) ]);
  }
  const tipi = el('div', { class: 'fila fila--scorre' }, Object.keys(FIN_TIPI).map(k => el('button', { type: 'button', class: 'chip chip--teal', 'aria-pressed': B.tipo === k ? 'true' : 'false', onclick: () => { B.tipo = k; renderFin(); } }, FIN_TIPI[k])));
  const unita = el('div', { class: 'segmenti segmenti--teal fin-unita' }, ['anni', 'mesi'].map(u => el('button', { type: 'button', 'aria-pressed': B.unita === u ? 'true' : 'false', onclick: () => { B.unita = u; renderFin(); } }, u)));
  const salva = () => {
    const d = dati();
    if (!(d.importo > 0) || !(d.mesi > 0) || !/^\d{4}-\d\d-\d\d$/.test(d.inizio || '')) { toast('Servono importo, durata e data della prima rata', true); return; }
    const l = finLista(), id = esistente ? esistente.id : 'f' + Date.now().toString(36);
    const nuovo = Object.assign({}, esistente || {}, d, { id });
    finSalva(esistente ? l.map(x => x.id === id ? nuovo : x) : l.concat(nuovo));
    S.finBozza = null; S.finId = id; toast(esistente ? 'Finanziamento aggiornato' : 'Finanziamento salvato');
    if (esistente) indietro(); else { S.da['fin-det'] = 'fin'; go('fin-det', true); }
  };
  const elimina = () => {
    const l = finLista(), tolto = l.find(x => x.id === esistente.id);
    finSalva(l.filter(x => x.id !== esistente.id)); S.finBozza = null; go('fin', true);
    mostraAvviso('Finanziamento eliminato', 'Annulla', () => { finSalva(finLista().concat(tolto)); nascondiAvviso(); renderFin(); }, 5000);
    clearTimeout(S.finAvvisoT); S.finAvvisoT = setTimeout(nascondiAvviso, 5000);
  };
  fill(box, [finTesta('', esistente ? 'Modifica finanziamento' : 'Nuovo finanziamento'), tipi,
    el('section', { class: 'tessera fin-modulo' }, campo('Nome', 'nome', { placeholder: FIN_TIPI[B.tipo] }),
      el('div', { class: 'griglia' }, campo('Importo', 'importo', { inputmode: 'decimal', placeholder: '180.000' }), campo('TAN %', 'tan', { inputmode: 'decimal', placeholder: '3,1' })),
      el('div', { class: 'campo' }, el('span', { class: 'etichetta' }, 'Durata'), el('div', { class: 'fila', style: 'flex-wrap:nowrap;gap:8px' }, campo('Durata', 'durata', { inputmode: 'numeric', placeholder: '25' }).lastChild, unita)),
      campo('Prima rata', 'inizio', { type: 'date' })),
    el('section', { class: 'tessera' }, calcolo, el('div', { style: 'margin-top:10px' }, campo('Rata della banca (facoltativa)', 'rata', { inputmode: 'decimal', placeholder: 'uguale al calcolo' }))),
    el('section', { class: 'tessera fin-modulo' }, scelta('Addebitata su', 'conto', conti), scelta('Categoria della rata', 'cat', cats)),
    trovate,
    el('button', { type: 'button', class: 'bottone', onclick: salva }, esistente ? 'Salva modifiche' : 'Salva finanziamento'),
    esistente ? el('div', { class: 'griglia' }, el('button', { type: 'button', class: 'tasto-testo', onclick: () => { const l = finLista(); finSalva(l.map(x => x.id === esistente.id ? Object.assign({}, x, { chiuso: !x.chiuso }) : x)); S.finBozza = null; toast(esistente.chiuso ? 'Riaperto' : 'Segnato come chiuso'); go('fin', true); } }, esistente.chiuso ? 'Riapri' : 'Segna come chiuso'),
      el('button', { type: 'button', class: 'tasto-testo t-rosso', onclick: elimina }, 'Elimina')) : null]);
  aggiornaCalcolo();
  if (!S.an) caricaOperazioni(false).then(() => { if (S.view === 'fin-nuovo') aggiornaCalcolo(); }).catch(() => {});
}
// beni che non sono né conti né investimenti (casa, auto…), solo per il patrimonio netto
const beniLista = () => store.get('beni', []);


/* ======================= IMPORTA ======================= */
// Flusso: file .xlsx letto sul dispositivo -> anteprima dal server (conto da CC01, doppioni, categorie
// suggerite) -> revisione -> conferma esplicita -> scrittura nel foglio.
S.imp = store.get('impDraft', null); // { file, iban, conto, rows: [...], filter }
let impConfirmTimer = null;

function loadXLSX() {
  if (window.XLSX) return Promise.resolve();
  return new Promise((ok, ko) => {
    const sc = document.createElement('script');
    sc.src = 'vendor/xlsx.mini.min.js';
    sc.onload = ok;
    sc.onerror = () => ko(new Error('Impossibile caricare il lettore Excel (sei offline?)'));
    document.head.appendChild(sc);
  });
}
function cellToIso(v) {
  if (v instanceof Date) { const d = new Date(v.getTime() + 12 * 3600e3); return iso(d); }
  if (typeof v === 'number' && v > 20000 && v < 80000) { const d = new Date(Math.round((v - 25569) * 864e5) + 12 * 3600e3); return d.toISOString().slice(0, 10); }
  const t = String(v || '').trim();
  let m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/.exec(t);
  if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return y + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0'); }
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  return m ? m[0] : null;
}
function cellToNum(v) {
  if (typeof v === 'number') return Math.round(v * 100) / 100;
  let t = String(v || '').replace(/[€\s]/g, '');
  if (!t) return NaN;
  if (t.indexOf(',') >= 0) t = t.replace(/\./g, '').replace(',', '.');
  const n = Number(t);
  return isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}
/** Riconosce le colonne dall'intestazione (Hype; tollera anche altri estratti conto simili). */
function parseMovimenti(buf) {
  const wb = XLSX.read(buf, { type: 'array', cellDates: true });
  for (const name of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: '' });
    const h = rows.findIndex(r => r.some(c => /importo|entrate|uscite|addebit|accredit/i.test(String(c))));
    if (h < 0) continue;
    const head = rows[h].map(c => String(c).toLowerCase().trim());
    const col = (re, not) => head.findIndex(c => re.test(c) && !(not && not.test(c)));
    let iData = col(/data operazione|data op/);
    if (iData < 0) iData = col(/^data/, /contabil|valuta/);
    if (iData < 0) iData = col(/data/);
    const iImp = col(/importo/), iEnt = col(/entrate|accredit|avere/), iUsc = col(/uscite|addebit|dare/);
    const iNome = col(/^nome|beneficiario|esercente|controparte/), iDesc = col(/descrizione|causale|dettagli/);
    const iTipo = col(/tipologia|^tipo/), iIban = col(/iban/);
    if (iData < 0 || (iImp < 0 && iEnt < 0 && iUsc < 0)) continue;
    let iban = '';
    const out = [];
    rows.slice(h + 1).forEach(r => {
      const data = cellToIso(r[iData]);
      let imp = iImp >= 0 ? cellToNum(r[iImp]) : (Math.abs(cellToNum(r[iEnt]) || 0) - Math.abs(cellToNum(r[iUsc]) || 0));
      if (!data || !isFinite(imp) || imp === 0) return;
      if (iIban >= 0 && !iban && r[iIban]) iban = String(r[iIban]).trim();
      out.push({
        data, importo: imp,
        nome: iNome >= 0 ? String(r[iNome]).trim() : '',
        descrizione: iDesc >= 0 ? String(r[iDesc]).trim() : '',
        tipologia: iTipo >= 0 ? String(r[iTipo]).trim() : ''
      });
    });
    if (out.length) return { iban, rows: out };
  }
  throw new Error('Non trovo i movimenti nel file: servono almeno le colonne Data e Importo');
}

$('impFile').onchange = e => {
  const f = e.target.files && e.target.files[0];
  e.target.value = '';
  if (f) caricaFileImport(f).catch(() => {}); // offline: il messaggio è già nel riquadro
};
/** Legge un estratto conto (.xlsx) e prepara l'anteprima. Usata dal pulsante e dalla condivisione. Restituisce true se è andata. */
async function caricaFileImport(f) {
  const msg = $('impMsg');
  msg.textContent = 'Lettura del file…';
  try {
    await loadXLSX();
    const parsed = parseMovimenti(await f.arrayBuffer());
    msg.textContent = 'Trovati ' + parsed.rows.length + ' movimenti: controllo conto, doppioni e categorie…';
    const pv = await api('importPreview', { iban: parsed.iban, righe: parsed.rows });
    S.imp = {
      file: f.name, iban: parsed.iban, conto: pv.conto, filter: 'all',
      rows: parsed.rows.map((r, i) => {
        const p = pv.righe[i] || {};
        const nuovo = p.stato === 'nuovo';
        return Object.assign({}, r, p, { desc: r.descrizione || r.nome, sel: nuovo, fonte: p.fonte || null });
      }).sort((a, b) => b.data.localeCompare(a.data))
    };
    impCategorieSicure(S.imp);
    saveImpDraft();
    msg.textContent = 'Il file viene letto sul tuo dispositivo: al foglio arrivano solo i movimenti che confermi.';
    renderImport();
    return true;
  } catch (err) {
    msg.textContent = (err instanceof NetError ? 'Sei offline: il file è stato ricevuto, l\'anteprima parte quando torna la rete. ' : 'Errore: ') + err.message;
    if (err instanceof NetError) throw err;
    toast('Errore: ' + err.message, true);
  }
}
function saveImpDraft() { store.set('impDraft', S.imp); }
function confirmTwice(btn, text) {
  if (btn.dataset.armed) { delete btn.dataset.armed; return true; }
  const orig = btn.textContent;
  btn.dataset.armed = '1'; btn.textContent = text;
  setTimeout(() => { delete btn.dataset.armed; btn.textContent = orig; }, 3000);
  return false;
}

/* ---- Import più automatico (09/12/2026) ----
   Le categorie sicure (proposte dal server o riconosciute dalle descrizioni già usate) sono già pronte;
   si sceglie solo il resto, con le proposte come chip. Il modulo completo di ogni riga resta a un tocco. */
function impSicura(testo) {
  const t = categorieSuggerite(testo)[0];
  return t && padreOf[t.g] && (t.punti >= 40 || (t.quota >= 0.6 && t.punti >= 3)) ? t : null;
}
function impCategorieSicure(I) {
  I.rows.forEach(r => {
    if (r.stato === 'nuovo' && !r.figlio) {
      const t = impSicura(r.desc) || impSicura(r.nome || '');
      if (t) { r.figlio = t.g; r.padre = padreOf[t.g]; r.fonte = t.motivo; }
    }
    if (r.daScegliere === undefined) r.daScegliere = r.stato === 'nuovo' && !r.figlio;
  });
}
// proposte per una riga: suggerite dalle parole, poi le categorie più usate con lo stesso segno
function impProposte(r) {
  const out = [];
  const add = g => { if (g && padreOf[g] && out.indexOf(g) < 0) out.push(g); };
  categorieSuggerite(r.desc).forEach(x => add(x.g));
  if (r.nome) categorieSuggerite(r.nome).forEach(x => add(x.g));
  if (out.length < 3) {
    const n = {};
    (S.cfg.suggestions || []).forEach(x => { if (x.g && (!x.s || x.s === Math.sign(r.importo))) n[x.g] = (n[x.g] || 0) + 1; });
    Object.keys(n).sort((a, b) => n[b] - n[a]).forEach(g => { if (out.length < 3) add(g); });
  }
  if (r.figlio && out.indexOf(r.figlio) < 0) out.unshift(r.figlio);
  return out.slice(0, 4);
}
function impScegli(r, g) {
  const I = S.imp;
  r.figlio = g; r.padre = padreOf[g]; r.fonte = 'manuale'; r.sel = true;
  // stesso esercente nello stesso file: stessa categoria, dove non l'hai già scelta tu
  let n = 0;
  if (!r.solo) I.rows.forEach(o => {
    if (o !== r && !o.solo && o.chiave && o.chiave === r.chiave && o.fonte !== 'manuale') { o.figlio = g; o.padre = r.padre; o.fonte = 'come ' + (r.nome || 'sopra'); n++; }
  });
  if (n) toast(n === 1 ? 'Applicata anche a un altro movimento dello stesso esercente' : 'Applicata anche ad altri ' + n + ' movimenti dello stesso esercente');
  saveImpDraft(); renderImport();
}
const giornoBreve = d => { const [, m, g] = d.split('-').map(Number); return g + ' ' + MESI[m - 1].slice(0, 3).toLowerCase(); };
function impTitolo(r) { return r.nome || r.descrizione || r.desc || '(senza descrizione)'; }
function impDaScegliere(r) {
  const apri = el('button', { type: 'button', class: 'chip chip--piccola', 'aria-expanded': r.aperta ? 'true' : 'false', onclick: () => { r.aperta = !r.aperta; renderImport(); } }, r.aperta ? 'Chiudi' : 'Altra…');
  return el('section', { class: 'tessera imp-scegli' + (r.figlio ? ' imp-scegli--fatto' : '') + (r.sel ? '' : ' imp-off') },
    el('div', { class: 'fila', style: 'flex-wrap:nowrap;gap:12px' },
      el('div', { class: 'voce__testi' }, el('div', { class: 'voce__titolo', style: 'font-size:14.5px;font-weight:900' }, impTitolo(r)),
        el('div', { class: 'voce__sotto' }, giornoBreve(r.data) + (r.descrizione && r.nome ? ' · ' + r.descrizione : ''))),
      el('span', { class: 'voce__valore', style: 'font-size:15px' }, conSegno(r.importo))),
    el('div', { class: 'imp-chips' }, ...impProposte(r).map(g => el('button', { type: 'button', class: 'chip chip--piccola chip--giallo', 'aria-pressed': r.figlio === g ? 'true' : 'false', onclick: () => impScegli(r, g) }, padreOf[g] === g ? g : padreOf[g] + ' › ' + g)), apri),
    r.aperta ? impRowEl(r) : null);
}
function impPronto(r) {
  const ok = r.sel && r.figlio;
  return el('div', { class: 'imp-pronto' },
    el('button', { type: 'button', class: 'voce imp-pronto__riga', onclick: () => { r.aperta = !r.aperta; renderImport(); } },
      el('span', { class: 'distintivo' + (ok ? '' : ' distintivo--spento') }, ok ? '✓' : '–'),
      el('div', { class: 'voce__testi' }, el('div', { class: 'voce__titolo' }, impTitolo(r)),
        el('div', { class: 'voce__sotto' }, r.sel ? (r.padre && r.padre !== r.figlio ? r.padre + ' › ' : '') + (r.figlio || 'senza categoria') + (r.fonte && r.fonte !== 'manuale' ? ' · ' + r.fonte : r.fonte ? ' · scelta da te' : '') : 'Non verrà importato')),
      el('span', { class: 'voce__valore' }, conSegno(r.importo))),
    r.aperta ? impRowEl(r) : null);
}
function renderImport() {
  const has = !!(S.imp && S.imp.rows && S.imp.rows.length);
  $('impStart').classList.toggle('hidden', has);
  $('impReview').classList.toggle('hidden', !has);
  $('impDone').classList.add('hidden');
  if (!has || !S.cfg) return;
  const I = S.imp;
  impCategorieSicure(I); // bozze salvate prima di questa versione
  const nuovi = I.rows.filter(r => r.stato === 'nuovo'), presenti = I.rows.filter(r => r.stato !== 'nuovo');
  const scegliere = nuovi.filter(r => r.daScegliere || (r.sel && !r.figlio)), pronti = nuovi.filter(r => scegliere.indexOf(r) < 0);
  const mancano = nuovi.filter(r => r.sel && !r.figlio).length;
  const sicure = nuovi.length - mancano;
  const periodo = periodoBreve(I.rows[I.rows.length - 1].data, I.rows[0].data);
  const annulla = el('button', { type: 'button', class: 'tasto-testo t-muto', id: 'impCancel' }, 'Annulla');
  annulla.onclick = () => { if (!confirmTwice(annulla, 'Sicuro?')) return; S.imp = null; store.del('impDraft'); renderImport(); };
  const testa = el('section', { class: 'tessera' },
    el('div', { class: 'fila', style: 'flex-wrap:nowrap;gap:12px' }, el('span', { class: 'icona-tessera' }, window.Icone ? svgIco(Icone.strumento('imp', 26)) : null),
      el('div', { class: 'voce__testi' }, el('div', { style: 'font-size:15px;font-weight:900' }, I.rows.length + (I.rows.length === 1 ? ' movimento, ' : ' movimenti, ') + periodo),
        el('div', { class: 'voce__sotto', style: 'font-size:12.5px' }, (presenti.length ? presenti.length + (presenti.length === 1 ? ' già presente, saltato da solo' : ' già presenti, saltati da soli') : 'Nessun doppione') + ' · ' + I.conto.nome)),
      annulla),
    el('div', { class: 'imp-barra' }, sicure ? el('span', { class: 'imp-barra--verde', style: 'flex:' + sicure }) : null, mancano ? el('span', { class: 'imp-barra--giallo', style: 'flex:' + mancano }) : null),
    el('div', { class: 'gruppo', style: 'padding:6px 0 0' }, el('span', { class: 't-verde' }, sicure + (sicure === 1 ? ' categoria sicura' : ' categorie sicure')),
      el('span', { class: mancano ? 't-giallo' : 't-verde' }, mancano ? mancano + ' da scegliere' : 'tutto pronto')));
  const N = 3, vediTutti = I.tutti || pronti.length <= N + 1;
  fill($('impList'), [testa,
    scegliere.length ? el('div', { class: 'sezione' }, 'Da scegliere · ' + (mancano || 'fatto')) : null,
    ...scegliere.map(impDaScegliere),
    pronti.length ? el('div', { class: 'sezione' }, 'Pronti · ' + pronti.length) : null,
    pronti.length ? el('section', { class: 'tessera tessera--stretta' }, ...(vediTutti ? pronti : pronti.slice(0, N)).map(impPronto)) : null,
    pronti.length && !vediTutti ? el('button', { type: 'button', class: 'tasto-testo t-verde imp-tutti', onclick: () => { I.tutti = true; renderImport(); } }, 'Controlla tutti e ' + pronti.length) : null,
    presenti.length ? el('div', { class: 'sezione' }, 'Già nel foglio · ' + presenti.length) : null,
    presenti.length ? (I.dup ? el('div', { class: 'imp-list' }, ...presenti.map(impRowEl))
      : el('button', { type: 'button', class: 'tasto-testo t-muto imp-tutti', onclick: () => { I.dup = true; renderImport(); } }, 'Vedi i doppioni, se vuoi importarli comunque')) : null]);
  renderImpBar();
}
function periodoBreve(a, b) {
  const [, ma, da] = a.split('-').map(Number), [, mb, db] = b.split('-').map(Number);
  return ma === mb ? da + '–' + db + ' ' + MESI[ma - 1].toLowerCase() : da + ' ' + MESI[ma - 1].toLowerCase() + ' – ' + db + ' ' + MESI[mb - 1].toLowerCase();
}
function fmtD(isoD) { const [y, m, d] = isoD.split('-'); return d + '/' + m + '/' + y; }
function impRowEl(r) {
  const I = S.imp;
  const chk = el('input', { type: 'checkbox', 'aria-label': 'Importa questo movimento' });
  chk.checked = !!r.sel;
  chk.disabled = r.stato === 'importato';
  chk.onchange = () => { r.sel = chk.checked; saveImpDraft(); renderImport(); };
  const desc = el('input', { class: 'f', value: r.desc, 'aria-label': 'Descrizione' });
  desc.oninput = () => { r.desc = desc.value; saveImpDraft(); };
  const selP = el('select', { class: 'sel' + (r.sel && !r.figlio ? ' missing' : ''), 'aria-label': 'Categoria' });
  const selF = el('select', { class: 'sel' + (r.sel && !r.figlio ? ' missing' : ''), 'aria-label': 'Sottocategoria' });
  const fillP = () => fill(selP, [el('option', { value: '' }, 'Categoria…')].concat(S.cfg.categorie.map(c => el('option', { value: c.padre }, c.padre))));
  // Tutte le sottocategorie, raggruppate per padre: quella del padre scelto in cima
  const fillF = () => {
    const gruppi = S.cfg.categorie.slice().sort((a, b) =>
      (b.padre === r.padre) - (a.padre === r.padre) || a.padre.localeCompare(b.padre));
    fill(selF, [el('option', { value: '' }, 'Sottocategoria…')].concat(gruppi.map(c =>
      el('optgroup', { label: c.padre }, c.figli.slice().sort((a, b) => a.localeCompare(b)).map(f => el('option', { value: f }, f))))));
    selF.value = r.figlio || '';
  };
  fillP(); selP.value = r.padre || ''; fillF();
  selP.onchange = () => {
    r.padre = selP.value || null;
    const c = S.cfg.categorie.find(c => c.padre === r.padre);
    if (!c || c.figli.indexOf(r.figlio) < 0) r.figlio = c && c.figli.length === 1 ? c.figli[0] : null;
    r.fonte = r.figlio ? 'manuale' : null;
    fillF(); saveImpDraft(); renderImport();
  };
  selF.onchange = () => {
    r.figlio = selF.value || null;
    r.fonte = r.figlio ? 'manuale' : null;
    if (r.figlio && padreOf[r.figlio] && padreOf[r.figlio] !== r.padre) {
      r.padre = padreOf[r.figlio]; // sottocategoria scelta prima: la categoria padre si compila da sola
      selP.value = r.padre; fillF();
    }
    if (r.figlio) {
      r.sel = r.stato === 'nuovo' ? true : r.sel; chk.checked = r.sel; card.classList.toggle('off', !r.sel);
      // Stesso esercente nello stesso file: propongo la stessa categoria dove non l'hai già scelta tu.
      // Non succede se questo movimento è "Solo questo", né sui movimenti segnati "Solo questo".
      let n = 0;
      if (!r.solo) I.rows.forEach(o => {
        if (o !== r && !o.solo && o.chiave && o.chiave === r.chiave && o.fonte !== 'manuale') { o.figlio = r.figlio; o.padre = r.padre; o.fonte = 'come ' + (r.nome || 'sopra'); n++; }
      });
      if (n) { toast(n === 1 ? 'Applicata anche a un altro movimento dello stesso esercente' : 'Applicata anche ad altri ' + n + ' movimenti dello stesso esercente'); saveImpDraft(); renderImport(); return; }
    }
    saveImpDraft(); renderImport();
  };
  const badges = el('div', { class: 'badges' });
  const updateBadges = () => {
    selP.classList.toggle('missing', !!(r.sel && !r.figlio)); selF.classList.toggle('missing', !!(r.sel && !r.figlio));
    const b = [];
    if (r.stato === 'importato') b.push(el('span', { class: 'badge warn' }, 'Già importato (ID ' + r.rif + ')'));
    if (r.stato === 'doppione') b.push(el('span', { class: 'badge warn' }, 'Possibile doppione: stessa data e importo nel foglio (ID ' + r.rif + ')'));
    if (r.figlio && r.fonte && r.fonte !== 'manuale') b.push(el('span', { class: 'badge' }, 'Suggerita: ' + r.fonte));
    if (r.figlio && r.fonte === 'manuale') b.push(el('span', { class: 'badge' }, 'Scelta da te'));
    if (r.tipologia) b.push(el('span', { class: 'badge' }, r.tipologia));
    const simili = I.rows.filter(o => o !== r && o.chiave && o.chiave === r.chiave).length;
    b.push(el('button', {
      type: 'button', class: 'badge solo' + (r.solo ? ' on' : ''), 'aria-pressed': r.solo ? 'true' : 'false',
      title: 'Categoria valida solo per questo movimento: non cambia gli altri dello stesso esercente e non viene ricordata per i prossimi import',
      onclick: () => { r.solo = !r.solo; saveImpDraft(); updateBadges(); toast(r.solo ? 'Solo questo movimento: gli altri non verranno toccati' : 'Di nuovo collegato agli altri movimenti dello stesso esercente'); }
    }, (r.solo ? '✓ Solo questo' : 'Solo questo') + (simili ? ' (' + simili + (simili === 1 ? ' simile)' : ' simili)') : '')));
    fill(badges, b);
  };
  updateBadges();
  const card = el('div', { class: 'imp-row' + (r.sel ? '' : ' off') },
    el('div', { class: 'imp-top' }, chk,
      el('div', { class: 'm' }, el('div', { class: 'nm' }, r.nome || r.descrizione), el('div', { class: 'dt' }, fmtD(r.data))),
      el('div', { class: 'a' }, eur(r.importo))),
    desc, el('div', { class: 'imp-cats' }, selP, selF), badges);
  return card;
}
function renderImpBar() {
  const I = S.imp;
  const sel = I.rows.filter(r => r.sel && r.stato !== 'importato');
  const missing = sel.filter(r => !r.figlio).length;
  const ent = sel.filter(r => r.importo > 0).reduce((t, r) => t + r.importo, 0);
  const usc = sel.filter(r => r.importo < 0).reduce((t, r) => t - r.importo, 0);
  fill($('impSum'), [
    el('div', null, el('b', null, sel.length + (sel.length === 1 ? ' movimento' : ' movimenti'))),
    el('div', null, (ent ? conSegno(ent) : '') + (ent && usc ? ' · ' : '') + (usc ? conSegno(-usc) : ''))
  ]);
  const go = $('impGo');
  go.disabled = !sel.length || missing > 0;
  go.classList.remove('confirm');
  go.textContent = missing ? (missing === 1 ? 'Manca 1 categoria' : 'Mancano ' + missing + ' categorie') : 'Importa ' + sel.length + (sel.length === 1 ? ' movimento' : ' movimenti');
  clearTimeout(impConfirmTimer);
}
$('impGo').onclick = async () => {
  const go = $('impGo'), I = S.imp;
  const sel = I.rows.filter(r => r.sel && r.stato !== 'importato');
  if (!sel.length || sel.some(r => !r.figlio)) return;
  if (!go.classList.contains('confirm')) {
    go.classList.add('confirm');
    go.textContent = 'Confermi? Scrivo ' + sel.length + ' righe';
    impConfirmTimer = setTimeout(renderImpBar, 5000);
    return;
  }
  clearTimeout(impConfirmTimer);
  go.disabled = true; go.textContent = 'Importazione…';
  try {
    const res = await api('importCommit', {
      conto: I.conto.nome, file: I.file,
      righe: sel.map(r => ({ data: r.data, importo: r.importo, descrizione: r.desc, figlio: r.figlio, extra: 'Importato da file', hash: r.hash, chiave: r.solo ? '' : r.chiave }))
    });
    S.cfg.recent = res.recent; store.set('init', S.cfg); renderRecent();
    S.imp = null; store.del('impDraft');
    S.stats = null; store.del('stats'); loadStatsSoon();
    const done = $('impDone');
    $('impStart').classList.add('hidden'); $('impReview').classList.add('hidden');
    fill(done, [
      el('div', { class: 'done-ico' }, '✓'),
      el('p', { class: 'ct' }, res.importate + (res.importate === 1 ? ' operazione importata' : ' operazioni importate')),
      el('p', { class: 'cs' }, (res.primoId ? 'Righe aggiunte al foglio Operazioni con ID da ' + res.primoId + ' a ' + res.ultimoId + '. ' : '') +
        (res.saltate ? res.saltate + ' saltate perché già importate. ' : '') +
        (res.regoleNuove ? 'Ho imparato ' + res.regoleNuove + ' nuovi esercenti per i prossimi import.' : '')),
      el('button', { class: 'btn ghost', onclick: () => { renderImport(); } }, 'Importa un altro file')
    ]);
    done.classList.remove('hidden');
    toast('Import completato');
  } catch (e) {
    toast('Errore: ' + e.message, true);
    renderImpBar();
  }
};


/* ======================= CATEGORIE ======================= */
// Sola consultazione: CA01 (padri), CA02 (figli), associazioni e utilizzo nelle operazioni.
S.cat = store.get('cat', null);
S.catUi = { q: '', filter: 'all', sort: 'nome', closed: {} };
let catLoading = false;
async function loadCategorie(force) {
  if (S.cat) renderCategorie();
  else fill($('catList'), [sagome()]);
  if (catLoading || (!force && S.cat && Date.now() - (S.cat.ts || 0) < 5 * 60e3)) return;
  catLoading = true;
  $('btnRefresh').classList.add('spin');
  try {
    const r = await api('categorie');
    S.cat = { padri: r.padri, figli: r.figli, uso: r.uso, fonte: r.fonte, ts: Date.now() };
    store.set('cat', S.cat);
    if (S.view === 'cat') renderCategorie();
    if (force) toast('Categorie aggiornate');
  } catch (e) {
    toast((e instanceof NetError ? 'Sei offline: ' : 'Errore: ') + e.message, !(e instanceof NetError));
    if (!S.cat) fill($('catList'), [el('div', { class: 'card note' }, 'Categorie non disponibili: ' + e.message)]);
  } finally { catLoading = false; $('btnRefresh').classList.remove('spin'); }
}
function hl(text, q) {
  if (!q) return text;
  const i = text.toLowerCase().indexOf(q);
  if (i < 0) return text;
  return el('span', null, text.slice(0, i), el('mark', null, text.slice(i, i + q.length)), text.slice(i + q.length));
}
// ultima volta usata, in parole: oggi, ieri, 30 nov
function ultimaVolta(d) {
  if (!d) return '';
  const o = new Date(), ie = new Date(); ie.setDate(ie.getDate() - 1);
  return d === iso(o) ? 'oggi' : d === iso(ie) ? 'ieri' : giornoBreve(d) + (d.slice(0, 4) !== String(o.getFullYear()) ? ' ' + d.slice(0, 4) : '');
}
function renderCategorie() {
  const C = S.cat, U = S.catUi;
  if (!C) return;
  const uso = {};
  C.uso.forEach(u => { uso[u.figlio.toLowerCase()] = u; });
  const padreById = {};
  C.padri.forEach(p => { padreById[p.id] = p; });
  const nomiFigli = new Set(C.figli.map(f => f.nome.toLowerCase()));
  const orfani = C.figli.filter(f => !padreById[f.idPadre]);
  const mancanti = C.uso.filter(u => u.figlio && !nomiFigli.has(u.figlio.toLowerCase()));
  const doppi = [...new Set(C.figli.map(f => f.nome.toLowerCase()).filter((n, i, a) => a.indexOf(n) !== i))];
  const maiUsate = C.figli.filter(f => !uso[f.nome.toLowerCase()]).length;

  fill($('catKpis'), [kpi('Padri', String(C.padri.length)), kpi('Sotto', String(C.figli.length)), kpi('Mai usate', String(maiUsate))]);

  // cose da sistemare, in frasi
  const frasi = [];
  mancanti.forEach(u => frasi.push('"' + u.figlio + '" è usata nelle operazioni (' + u.n + ') ma non è in elenco'));
  doppi.forEach(n => { const f = C.figli.filter(x => x.nome.toLowerCase() === n); frasi.push('"' + f[0].nome + '" esiste sotto ' + (f.length === 2 ? 'due' : f.length) + ' padri'); });
  orfani.forEach(f => frasi.push('"' + f.nome + '" non ha una categoria padre (ID ' + (f.idPadre === null ? 'vuoto' : f.idPadre) + ')'));
  fill($('catIssues'), frasi.length ? [el('section', { class: 'tessera cat-sistemare' },
    el('span', { class: 'distintivo distintivo--grande distintivo--giallo' }, '?!'),
    el('div', null, el('div', { class: 'cat-sistemare__titolo' }, frasi.length === 1 ? '1 cosa da sistemare' : frasi.length + ' cose da sistemare'),
      el('div', { class: 'cat-sistemare__testo' }, frasi.join(' · '))))] : []);

  document.querySelectorAll('#catFilter button').forEach(b => {
    b.setAttribute('aria-pressed', b.dataset.v === U.filter ? 'true' : 'false');
    b.onclick = () => { U.filter = b.dataset.v; renderCategorie(); };
  });
  document.querySelectorAll('#catSort button').forEach(b => {
    b.setAttribute('aria-pressed', b.dataset.v === U.sort ? 'true' : 'false');
    b.onclick = () => { U.sort = b.dataset.v; renderCategorie(); };
  });
  $('catBack').onclick = indietro;
  const search = $('catSearch');
  if (search.value !== U.q) search.value = U.q;
  search.oninput = () => { U.q = search.value; renderCategorie(); };
  const q = U.q.trim().toLowerCase();

  const gruppi = C.padri.map(p => ({ p, figli: C.figli.filter(f => f.idPadre === p.id) }));
  if (orfani.length) gruppi.push({ p: { id: null, nome: 'Senza categoria padre' }, figli: orfani });
  const totN = g => g.figli.reduce((t, f) => t + ((uso[f.nome.toLowerCase()] || {}).n || 0), 0);
  const totUscite = g => g.figli.reduce((t, f) => t + ((uso[f.nome.toLowerCase()] || {}).uscite || 0), 0);
  const totEntrate = g => g.figli.reduce((t, f) => t + ((uso[f.nome.toLowerCase()] || {}).entrate || 0), 0);
  renderCatAdd();
  const cards = gruppi.map(g => {
    const matchP = q && g.p.nome.toLowerCase().indexOf(q) >= 0;
    let figli = g.figli.filter(f => {
      const u = uso[f.nome.toLowerCase()];
      if (U.filter === 'used' && !u) return false;
      if (U.filter === 'unused' && u) return false;
      return !q || matchP || f.nome.toLowerCase().indexOf(q) >= 0;
    });
    if (!figli.length && !(matchP && U.filter === 'all' && !g.figli.length) && !(U.filter === 'all' && !q && !g.figli.length)) return null;
    figli = figli.sort((a, b) => U.sort === 'uso'
      ? ((uso[b.nome.toLowerCase()] || {}).n || 0) - ((uso[a.nome.toLowerCase()] || {}).n || 0)
      : a.nome.localeCompare(b.nome));
    const n = totN(g), usc = totUscite(g), ent = totEntrate(g);
    const key = String(g.p.id);
    // aperte: quella cercata o aperta a mano; di base solo la prima
    const aperta = !!q || (U.aperte ? !!U.aperte[key] : false);
    const sotto = g.figli.length + (g.figli.length === 1 ? ' sottocategoria' : ' sottocategorie') + (usc ? ' · uscite ' + eur0(usc) : ent ? ' · entrate ' + eur0(ent) : n ? '' : ' · mai usate');
    const testa = el('button', { type: 'button', class: 'cat-testa', 'aria-expanded': aperta ? 'true' : 'false', onclick: () => { U.aperte = U.aperte || {}; U.aperte[key] = !aperta; renderCategorie(); } },
      el('span', { class: 'cat-ico' }, icoCategoria(g.p.nome)),
      el('div', { class: 'voce__testi' }, el('div', { class: 'voce__titolo' }, hl(g.p.nome, q)), el('div', { class: 'voce__sotto' }, sotto)),
      svgIco('<svg class="freccia" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" style="transform:rotate(' + (aperta ? 90 : 0) + 'deg)"><path d="M9 6l6 6-6 6"/></svg>'));
    const card = el('section', { class: 'tessera cat-gruppo' + (aperta ? ' cat-gruppo--aperto' : '') }, testa,
      aperta ? el('div', { class: 'cat-figli' },
        ...(figli.length ? figli.map(f => {
          const u = uso[f.nome.toLowerCase()];
          return el('div', { class: 'voce cat-figlio' + (S.catUi.nuovo === 'f' + f.id ? ' cat-figlio--nuova' : '') },
            el('span', { class: 'icona-tessera icona-tessera--mini' }, icoCategoria(f.nome, g.p.nome)),
            el('div', { class: 'voce__testi' }, el('div', { class: 'voce__titolo' }, hl(f.nome, q)),
              el('div', { class: 'voce__sotto' }, u ? 'ultima ' + ultimaVolta(u.ultima) + (u.uscite ? ' · ' + eur0(u.uscite) : u.entrate ? ' · +' + eur0(u.entrate) : '') + ' · ' + u.n + ' op.' : 'mai usata')),
            u ? null : el('span', { class: 'pillola pillola--giallo' }, 'mai usata'));
        }) : [el('div', { class: 'voce' }, el('div', { class: 'voce__sotto' }, 'Nessuna sottocategoria'))]),
        g.p.id !== null ? el('button', { type: 'button', class: 'chip chip--piccola cat-aggiungi', onclick: () => openCatAdd('figlio', g.p.id) }, '+ Sottocategoria in ' + g.p.nome) : null) : null);
    return { card, n, nome: g.p.nome, key };
  }).filter(Boolean);
  if (U.sort === 'uso') cards.sort((a, b) => b.n - a.n); else cards.sort((a, b) => a.nome.localeCompare(b.nome));
  // la prima volta si apre la prima categoria, come nella tavola
  if (!U.aperte && cards.length) { U.aperte = { [cards[0].key]: true }; return renderCategorie(); }
  fill($('catList'), cards.length ? cards.map(c => c.card) : [el('div', { class: 'tessera voce__sotto' }, 'Nessuna categoria corrisponde alla ricerca')]);
  $('catSrc').textContent = 'Fonte: ' + C.fonte + ' · aggiornato ' + new Date(C.ts).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }) + '. Le nuove categorie vengono scritte in DB_Dati (CAT_Padre, CAT_Figlio); per rinominarle o eliminarle usa il file.';
}


/* --- Nuova categoria / sottocategoria (scrive in DB_Dati) --- */
S.catAdd = { tipo: 'figlio', idPadre: null };
$('catNew').onclick = () => openCatAdd(S.catAdd.tipo, S.catAdd.idPadre);
$('catAddClose').onclick = () => $('catAdd').classList.add('hidden');
function openCatAdd(tipo, idPadre) {
  S.catAdd.tipo = tipo;
  if (idPadre !== undefined && idPadre !== null) S.catAdd.idPadre = idPadre;
  $('catAdd').classList.remove('hidden');
  $('catAddMsg').textContent = '';
  renderCatAdd();
  $('catAdd').scrollIntoView({ behavior: 'smooth', block: 'start' });
  setTimeout(() => $('catAddNome').focus(), 250);
}
function renderCatAdd() {
  const C = S.cat, A = S.catAdd;
  if (!C) return;
  document.querySelectorAll('#catAddTipo button').forEach(b => {
    b.setAttribute('aria-pressed', b.dataset.v === A.tipo ? 'true' : 'false');
    b.onclick = () => { A.tipo = b.dataset.v; renderCatAdd(); };
  });
  $('catAddPadreBox').classList.toggle('hidden', A.tipo !== 'figlio');
  const sel = $('catAddPadre');
  const padri = C.padri.slice().sort((a, b) => a.nome.localeCompare(b.nome));
  if (A.idPadre === null && padri.length) A.idPadre = padri[0].id;
  fill(sel, padri.map(p => el('option', { value: p.id }, 'Sotto ' + p.nome)));
  sel.value = A.idPadre;
  sel.onchange = () => { A.idPadre = Number(sel.value); checkCatAdd(); };
  $('catAddNome').placeholder = A.tipo === 'figlio' ? 'Es. Palestra' : 'Es. Salute';
  $('catAddNome').oninput = checkCatAdd;
  checkCatAdd();
}
function checkCatAdd() {
  const C = S.cat, A = S.catAdd;
  const nome = $('catAddNome').value.replace(/\s+/g, ' ').trim();
  const low = nome.toLowerCase();
  let msg = '', ok = nome.length >= 2 && nome.length <= 40;
  if (A.tipo === 'figlio') {
    const dup = C.figli.find(f => f.nome.toLowerCase() === low);
    const p = C.padri.find(p => p.id === A.idPadre);
    if (dup) { ok = false; const dp = C.padri.find(x => x.id === dup.idPadre); msg = 'Esiste già "' + dup.nome + '"' + (dp ? ' sotto ' + dp.nome : '') + '.'; }
    else if (ok && p) msg = 'Verrà aggiunta "' + nome + '" sotto ' + p.nome + '. Subito disponibile in Inserisci e Importa.';
  } else {
    if (C.padri.some(p => p.nome.toLowerCase() === low)) { ok = false; msg = 'Esiste già la categoria padre "' + nome + '".'; }
    else if (ok) msg = 'Verrà aggiunta la categoria padre "' + nome + '" nella scheda CAT_Padre di DB_Dati. Poi potrai aggiungerle le sottocategorie.';
  }
  $('catAddMsg').textContent = msg;
  $('catAddGo').disabled = !ok;
  return ok ? nome : null;
}
$('catAddGo').onclick = async () => {
  const nome = checkCatAdd();
  if (!nome) return;
  const A = S.catAdd, go = $('catAddGo');
  go.disabled = true; go.textContent = 'Salvataggio…';
  try {
    const r = await api('addCategoria', { tipo: A.tipo, nome, idPadre: A.idPadre });
    if (r.tipo === 'padre') {
      S.cat.padri.push({ id: r.id, nome: r.nome });
      S.catAdd = { tipo: 'figlio', idPadre: r.id };
      toast('Categoria padre "' + r.nome + '" creata (ID ' + r.id + '): ora aggiungi le sottocategorie');
    } else {
      S.cat.figli.push({ id: r.id, idPadre: r.idPadre, nome: r.nome });
      S.catUi.nuovo = 'f' + r.id;
      $('catAdd').classList.add('hidden');
      S.catUi.aperte = Object.assign(S.catUi.aperte || {}, { [String(r.idPadre)]: true });
      toast('Sottocategoria "' + r.nome + '" aggiunta a ' + r.padre + ' (ID ' + r.id + ')');
      // subito disponibile anche in Inserisci e Importa
      if (S.cfg) {
        let c = S.cfg.categorie.find(x => x.padre === r.padre);
        if (!c) { c = { padre: r.padre, figli: [], n: 0 }; S.cfg.categorie.push(c); }
        if (c.figli.indexOf(r.nome) < 0) c.figli.push(r.nome);
        store.set('init', S.cfg); padreOf[r.nome] = r.padre; renderCats();
      }
    }
    S.cat.ts = Date.now(); store.set('cat', S.cat);
    $('catAddNome').value = '';
    S.catUi.closed = {};
    renderCategorie();
  } catch (e) {
    toast('Errore: ' + e.message, true);
  } finally { go.textContent = 'Aggiungi'; checkCatAdd(); }
};


/* ======================= CONTI CORRENTI ======================= */
// Sola lettura: foglio ContiCorrenti di DB_Operazioni + ultimo import da IM02.
S.cc = store.get('cc', null);
let ccLoading = false;
async function loadConti(force, manual) {
  if (S.cc) renderConti2(); else fill($('ccList'), [sagome()]);
  if (ccLoading || !force) return;
  ccLoading = true; $('btnRefresh').classList.add('spin');
  try {
    const r = await api('conti');
    S.cc = { conti: r.conti, oggi: r.oggi, ts: Date.now() };
    store.set('cc', S.cc);
    if (S.view === 'cc') renderConti2();
    if (manual) toast('Conti aggiornati');
  } catch (e) {
    toast((e instanceof NetError ? 'Sei offline: ' : 'Errore: ') + e.message, !(e instanceof NetError));
    if (!S.cc) fill($('ccList'), [el('div', { class: 'card note' }, 'Conti non disponibili: ' + e.message)]);
  } finally { ccLoading = false; $('btnRefresh').classList.remove('spin'); }
}
function giorniFa(isoD, oggi) {
  if (!isoD) return '';
  const g = Math.round((new Date(oggi + 'T12:00') - new Date(isoD + 'T12:00')) / 864e5);
  return g <= 0 ? 'oggi' : g === 1 ? 'ieri' : g + ' giorni fa';
}
function giornoDopo(isoD) { const d = new Date(isoD + 'T12:00'); d.setDate(d.getDate() + 1); return iso(d); }
function renderConti2() {
  const C = S.cc;
  if (!C) return;
  fill($('ccList'), C.conti.map(c => {
    const copia = el('button', { class: 'chip sm', onclick: async () => {
      try { await navigator.clipboard.writeText(c.iban); toast('IBAN copiato'); } catch (e) { toast('Copia non riuscita', true); }
    } }, 'Copia');
    const ibanValido = /^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(c.iban.replace(/\s/g, ''));
    const rows = [
      el('div', { class: 'cc-row' }, el('div', { class: 'k' }, 'Ultima operazione (CC01_LastUpdate)'),
        el('div', { class: 'v' }, c.lastUpdate ? fmtD(c.lastUpdate) : (c.ultimaOperazione ? fmtD(c.ultimaOperazione) : '—')),
        el('div', { class: 's' }, c.lastUpdate ? giorniFa(c.lastUpdate, C.oggi) : (c.lastUpdateRaw ? 'Nel foglio: ' + c.lastUpdateRaw : 'Nessuna operazione'))),
      el('div', { class: 'cc-row' }, el('div', { class: 'k' }, 'Ultimo import da file'),
        el('div', { class: 'v' }, c.ultimoImport ? fmtD(c.ultimoImport.slice(0, 10)) + ' alle ' + c.ultimoImport.slice(11, 16) : 'Mai'),
        c.ultimoImport ? el('div', { class: 's' }, c.ultimoImportMovimenti + (c.ultimoImportMovimenti === 1 ? ' movimento' : ' movimenti') +
          (c.ultimoImportDal ? ' dal ' + fmtD(c.ultimoImportDal) + ' al ' + fmtD(c.ultimoImportAl) : '') + (c.ultimoFile ? ' · ' + c.ultimoFile : '')) : null),
      el('div', { class: 'cc-row' }, el('div', { class: 'k' }, 'Operazioni registrate'),
        el('div', { class: 'v' }, String(c.operazioni)),
        el('div', { class: 's' }, c.primaOperazione ? 'dal ' + fmtD(c.primaOperazione) + (c.importateTotale ? ' · ' + c.importateTotale + ' importate da file' : '') : ''))
    ];
    const rif = c.ultimoImportAl || c.lastUpdate || c.ultimaOperazione;
    return el('div', { class: 'cc-card' },
      el('div', { class: 'cc-top' }, el('b', null, c.nome), c.id !== null ? el('span', { class: 'id' }, 'ID ' + c.id) : null),
      c.descrizione ? el('div', { class: 'cc-desc' }, c.descrizione) : null,
      el('div', { class: 'cc-iban' }, el('span', null, c.iban || '—'), ibanValido ? copia : null),
      el('div', { class: 'cc-rows' }, rows),
      rif ? el('div', { class: 'cc-tip' }, 'Prossimo estratto conto: scarica i movimenti dal ', el('b', null, fmtD(giornoDopo(rif))),
        c.ultimoImportAl ? ' (giorno dopo l\'ultimo movimento importato).' : ' (giorno dopo l\'ultima operazione).') : null);
  }));
  $('ccSrc').textContent = 'Fonte: foglio ContiCorrenti di DB_Operazioni (da DB_Dati) e registro IM02_Movimenti_Importati · aggiornato ' +
    new Date(C.ts).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }) + '.';
}



/* ======================= QUADRATURA GIROCONTI ======================= */
// Ogni Giroconto OUT (importo negativo) viene abbinato a un Giroconto IN (positivo) con lo stesso
// importo, su un conto diverso, entro N giorni. Quello che resta scoperto va controllato.
S.gc = store.get('gc', null);
S.gcUi = { periodo: 'last12', tol: 7 };
let gcLoading = false;
async function loadGc(force, manual) {
  if (S.gc) renderGc(); else fill($('gcPairs'), [sagome()]);
  if (gcLoading || !force) return;
  gcLoading = true; $('btnRefresh').classList.add('spin');
  try {
    const r = await api('giroconti');
    S.gc = { righe: r.righe, conti: r.conti, oggi: r.oggi, ts: Date.now() };
    store.set('gc', S.gc);
    if (S.view === 'gc') renderGc();
    if (manual) toast('Giroconti aggiornati');
  } catch (e) {
    toast((e instanceof NetError ? 'Sei offline: ' : 'Errore: ') + e.message, !(e instanceof NetError));
    if (!S.gc) fill($('gcPairs'), [el('div', { class: 'note' }, 'Giroconti non disponibili: ' + e.message)]);
  } finally { gcLoading = false; $('btnRefresh').classList.remove('spin'); }
}
const giorni = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 864e5);
function abbinaGiroconti(righe, tol) {
  const out = righe.filter(r => r.importo < 0).sort((a, b) => a.data.localeCompare(b.data));
  const inn = righe.filter(r => r.importo > 0).sort((a, b) => a.data.localeCompare(b.data));
  const inUsati = new Set(), outUsati = new Set(), coppie = [];
  out.forEach((o, j) => {
    let best = null, bestD = Infinity;
    inn.forEach((i, k) => {
      if (inUsati.has(k) || i.conto === o.conto || Math.abs(i.importo + o.importo) > 0.005) return;
      const d = Math.abs(giorni(o.data, i.data));
      if (d <= tol && d < bestD) { best = k; bestD = d; }
    });
    if (best !== null) { inUsati.add(best); outUsati.add(j); coppie.push({ out: o, in: inn[best], giorni: bestD }); }
  });
  return { coppie, outSoli: out.filter((o, j) => !outUsati.has(j)), inSoli: inn.filter((i, k) => !inUsati.has(k)) };
}
function renderGc() {
  const G = S.gc, U = S.gcUi;
  if (!G) return;
  // periodo
  const anni = [...new Set(G.righe.map(r => r.data.slice(0, 4)))].sort().reverse();
  const opts = [['last12', 'Ultimi 12 mesi']].concat(anni.map(a => [a, a]), [['all', 'Tutto']]);
  if (!opts.some(o => o[0] === U.periodo)) U.periodo = 'last12';
  fill($('gcPeriodo'), opts.map(o => el('option', { value: o[0] }, o[1])));
  $('gcPeriodo').value = U.periodo;
  $('gcPeriodo').onchange = () => { U.periodo = $('gcPeriodo').value; renderGc(); };
  $('gcTol').value = String(U.tol);
  $('gcTol').onchange = () => { U.tol = Number($('gcTol').value); renderGc(); };
  const da = U.periodo === 'last12' ? (() => { const d = new Date(G.oggi + 'T12:00'); d.setMonth(d.getMonth() - 12); return iso(d); })() : null;
  const righe = G.righe.filter(r => U.periodo === 'all' ? true : U.periodo === 'last12' ? r.data >= da : r.data.slice(0, 4) === U.periodo)
    .map(r => Object.assign({}, r));

  const m = abbinaGiroconti(righe, U.tol);
  const anomalie = righe.filter(r => (/\bin$/i.test(r.figlio) && r.importo < 0) || (/\bout$/i.test(r.figlio) && r.importo > 0));
  const totOut = righe.filter(r => r.importo < 0).reduce((t, r) => t - r.importo, 0);
  const totIn = righe.filter(r => r.importo > 0).reduce((t, r) => t + r.importo, 0);
  const diff = Math.round((totIn - totOut) * 100) / 100;
  const idAnom = new Set(anomalie.map(r => r.row));
  m.outSoli = m.outSoli.filter(r => !idAnom.has(r.row)); m.inSoli = m.inSoli.filter(r => !idAnom.has(r.row));
  const scoperti = m.outSoli.length + m.inSoli.length;
  fill($('gcKpis'), [
    kpi('Giroconto OUT', eur(totOut), righe.filter(r => r.importo < 0).length + ' movimenti', 'var(--s2)'),
    kpi('Giroconto IN', eur(totIn), righe.filter(r => r.importo > 0).length + ' movimenti', 'var(--in)'),
    kpi('Differenza IN − OUT', diff === 0 ? '0 €' : signed(diff), diff === 0 ? 'quadra' : 'dovrebbe essere zero'),
    kpi('Da controllare', String(scoperti + anomalie.length), scoperti + anomalie.length ? 'vedi sotto' : 'tutto abbinato')
  ]);

  const riga = (r, motivo) => el('div', { class: 'gc-item' },
    el('div', { class: 'n' }, r.desc || r.figlio),
    el('div', { class: 'v' }, eur(r.importo)),
    el('div', { class: 'd' }, fmtD(r.data) + ' · ' + r.conto + ' · ' + r.figlio + ' · ID ' + r.id + (motivo ? ' — ' + motivo : '')));
  const issues = [];
  m.outSoli.forEach(r => issues.push(riga(r, 'uscita senza l\'entrata corrispondente su un altro conto')));
  m.inSoli.forEach(r => issues.push(riga(r, 'entrata senza l\'uscita corrispondente su un altro conto')));
  anomalie.forEach(r => issues.push(riga(r, /\bin$/i.test(r.figlio) ? 'è un Giroconto IN ma l\'importo è negativo' : 'è un Giroconto OUT ma l\'importo è positivo')));
  fill($('gcIssues'), [el('div', { class: 'card ' + (issues.length ? 'issue' : 'ok-box'), style: 'margin-top:12px' },
    el('p', { class: 'ct' }, issues.length ? 'Da controllare' : 'Tutto quadra'),
    issues.length ? el('p', { class: 'cs' }, 'Movimenti senza la loro controparte entro ' + U.tol + ' giorni (stesso importo, conto diverso), o con il segno sbagliato.') : el('p', { class: 'cs', style: 'margin:0' }, 'Ogni Giroconto OUT ha il suo Giroconto IN.'),
    issues)]);

  // per mese
  const mesi = {};
  righe.forEach(r => { const k = r.data.slice(0, 7), o = mesi[k] || (mesi[k] = { out: 0, in: 0 }); if (r.importo < 0) o.out -= r.importo; else o.in += r.importo; });
  const km = Object.keys(mesi).sort().reverse();
  fill($('gcMesi'), km.length ? [el('table', { class: 'tbl' },
    el('thead', null, el('tr', null, el('th', null, 'Mese'), el('th', null, 'OUT'), el('th', null, 'IN'), el('th', null, 'Diff.'))),
    el('tbody', null, km.map(k => { const o = mesi[k], d = Math.round((o.in - o.out) * 100) / 100, [y, mm] = k.split('-');
      return el('tr', null, el('td', null, MESI[Number(mm) - 1] + ' ' + y), el('td', null, eur(o.out)), el('td', null, eur(o.in)), el('td', { class: d ? 'diff' : '' }, d ? signed(d) : '—')); })))]
    : [el('div', { class: 'note' }, 'Nessun giroconto nel periodo')]);

  // per conto
  const pc = {};
  righe.forEach(r => { const o = pc[r.conto] || (pc[r.conto] = { out: 0, in: 0 }); if (r.importo < 0) o.out -= r.importo; else o.in += r.importo; });
  const kc = Object.keys(pc).sort();
  fill($('gcConti'), kc.length ? [el('table', { class: 'tbl' },
    el('thead', null, el('tr', null, el('th', null, 'Conto'), el('th', null, 'Uscito'), el('th', null, 'Entrato'), el('th', null, 'Netto'))),
    el('tbody', null, kc.map(k => { const o = pc[k], n = o.in - o.out;
      return el('tr', null, el('td', null, k), el('td', null, eur(o.out)), el('td', null, eur(o.in)), el('td', null, signed(n))); })))]
    : [el('div', { class: 'note' }, 'Nessun giroconto nel periodo')]);

  // coppie
  const coppie = m.coppie.sort((a, b) => b.out.data.localeCompare(a.out.data));
  $('gcPairsSub').textContent = coppie.length + (coppie.length === 1 ? ' coppia abbinata' : ' coppie abbinate') + ', dalla più recente';
  fill($('gcPairs'), coppie.length ? coppie.map(c => {
    const cavallo = c.out.data.slice(0, 7) !== c.in.data.slice(0, 7);
    return el('div', { class: 'gc-item' },
      el('div', { class: 'n' }, c.out.conto + ' → ' + c.in.conto),
      el('div', { class: 'v' }, eur(-c.out.importo)),
      el('div', { class: 'd' }, 'Uscita ' + fmtD(c.out.data) + ' (ID ' + c.out.id + ') · entrata ' + fmtD(c.in.data) + ' (ID ' + c.in.id + ')' +
        (c.giorni ? ' · ' + c.giorni + (c.giorni === 1 ? ' giorno' : ' giorni') + ' di distanza' : '') + (cavallo ? ' · a cavallo tra due mesi' : '')));
  }) : [el('div', { class: 'note' }, 'Nessuna coppia abbinata nel periodo')]);
  $('gcSrc').textContent = 'Fonte: foglio Operazioni, categoria padre ' + 'Trasferimenti' + ' · aggiornato ' +
    new Date(G.ts).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }) + '.';
}

/* ======================= INVESTIMENTI (DB_Stock) ======================= */
const fmtNum = (n, d) => n === null || n === undefined ? '—' : Number(n).toLocaleString('it-IT', { maximumFractionDigits: d === undefined ? 4 : d });
function parseNum(v) {
  let t = String(v || '').replace(/[€\s]/g, '');
  if (!t) return NaN;
  if (t.indexOf(',') >= 0) t = t.replace(/\./g, '').replace(',', '.');
  const n = Number(t);
  return isFinite(n) ? n : NaN;
}

/* --- Transazioni (ST01): consultazione, inserimento, duplica --- */
S.st1 = store.get('st1', null);
S.st1Ui = { q: '', isin: 'all', limite: 60, nuovi: [] };
let st1Loading = false;
async function loadSt1(force, manual) {
  if (S.st1) renderSt1(); else fill($('st1List'), [sagome()]);
  if (st1Loading || (!force && S.st1 && Date.now() - (S.st1.ts || 0) < 2 * 60e3)) return;
  st1Loading = true; $('btnRefresh').classList.add('spin');
  try {
    const r = await api('stockInit');
    S.st1 = { transazioni: r.transazioni, liste: r.liste, ts: Date.now() };
    store.set('st1', S.st1);
    if (S.view === 'st1') renderSt1();
    if (manual) toast('Transazioni aggiornate');
  } catch (e) {
    toast((e instanceof NetError ? 'Sei offline: ' : 'Errore: ') + e.message, !(e instanceof NetError));
    if (!S.st1) fill($('st1List'), [el('div', { class: 'card note' }, 'DB_Stock non disponibile: ' + e.message)]);
  } finally { st1Loading = false; $('btnRefresh').classList.remove('spin'); }
}
function titoliSt1() {
  const m = {};
  S.st1.transazioni.forEach(t => {
    const o = m[t.isin] || (m[t.isin] = { isin: t.isin, nome: t.nome, simbolo: t.simbolo, n: 0, ultima: t });
    o.n++;
    if ((t.data || '') >= (o.ultima.data || '')) { o.ultima = t; o.nome = t.nome; o.simbolo = t.simbolo; }
  });
  return Object.values(m).sort((a, b) => b.n - a.n || a.nome.localeCompare(b.nome));
}
// 09/12/2026: le tre pagine degli investimenti hanno le schede in alto, come nella tavola H-Investimenti
function invSchede(v) {
  const box = document.querySelector('#v-' + v + ' .inv-schede'); if (!box) return;
  // 10/12/2026: quattro schede (layout A); Transazioni, Prezzi e la pagina del titolo stanno sotto Titoli
  const attiva = v === 'st1' || v === 'st2' || v === 'st7' ? 'st6' : v;
  fill(box, [el('div', { class: 'segmenti segmenti--teal' }, ...[['st3', 'Rendimento'], ['st6', 'Titoli'], ['st4', 'Tasse'], ['st5', 'Piano']].map(([k, t]) =>
    el('button', { type: 'button', 'aria-pressed': k === attiva ? 'true' : 'false', onclick: () => { if (k !== v) { S.da[k] = S.da[attiva] || S.da[v]; go(k, true); } } }, t)))]);
}
const giornoAnno = d => d ? giornoBreve(d) + ' ' + d.slice(0, 4) : '—';
function renderSt1() {
  const T = S.st1, U = S.st1Ui;
  if (!T) return;
  const tx = T.transazioni;
  const netto = tx.reduce((t, x) => t + (/vendit/i.test(x.tipo) ? -1 : 1) * (x.qta || 0) * (x.prezzo || 0), 0);
  const ult = tx.reduce((m, x) => (x.data && (!m || x.data > m.data) ? x : m), null);
  const tit = titoliSt1();
  fill($('st1Kpis'), [
    kpi('Titoli', String(tit.length), 'ISIN diversi'),
    kpi('Capitale investito', eur0(netto), 'acquisti meno vendite'),
    kpi('Transazioni', String(tx.length), 'in ST01'),
    kpi('Ultima transazione', ult ? giornoBreve(ult.data) : '—', ult ? ult.simbolo || ult.nome : '')
  ]);
  const ch = (t, on, fn) => el('button', { type: 'button', class: 'chip chip--piccola chip--teal', 'aria-pressed': on ? 'true' : 'false', onclick: fn }, t);
  fill($('st1Chips'), [ch('Tutti', U.isin === 'all', () => { U.isin = 'all'; renderSt1(); })]
    .concat(tit.map(t => ch(t.simbolo || t.nome, U.isin === t.isin, () => { U.isin = U.isin === t.isin ? 'all' : t.isin; renderSt1(); }))));
  const search = $('st1Search');
  if (search.value !== U.q) search.value = U.q;
  search.oninput = () => { U.q = search.value; U.limite = 60; renderSt1(); };
  const q = U.q.trim().toLowerCase();
  const lista = tx.filter(t => (U.isin === 'all' || t.isin === U.isin) &&
    (!q || [t.nome, t.isin, t.simbolo].some(x => (x || '').toLowerCase().indexOf(q) >= 0)))
    .sort((a, b) => (b.data || '').localeCompare(a.data || '') || (Number(b.id) || 0) - (Number(a.id) || 0));
  const righe = lista.slice(0, U.limite).map(t => {
    const vendita = /vendit/i.test(t.tipo), aperta = U.aperta === t.id;
    const dettagli = [t.tipologia, t.intermedio, t.mercato, t.valuta, t.commissioni ? 'comm. ' + eur(t.commissioni) : '', t.id !== null ? 'ID ' + t.id : ''].filter(Boolean).join(' · ');
    const apri = () => { U.aperta = aperta ? null : t.id; renderSt1(); };
    return el('section', { class: 'tessera inv-tx' + (U.nuovi.indexOf(t.id) >= 0 ? ' inv-tx--nuova' : '') },
      el('div', { class: 'inv-tx__riga' },
        el('span', { class: 'pillola ' + (vendita ? 'pillola--arancio' : 'pillola--verde'), onclick: apri }, t.tipo || '—'),
        el('div', { class: 'voce__testi', role: 'button', tabindex: '0', 'aria-expanded': aperta ? 'true' : 'false', onclick: apri, onkeydown: e => { if (e.key === 'Enter') apri(); } },
          el('div', { class: 'voce__titolo' }, t.nome || t.isin),
          el('div', { class: 'voce__sotto' }, giornoAnno(t.data) + ' · ' + fmtNum(t.qta) + ' × ' + eur(t.prezzo || 0))),
        el('div', { class: 'inv-tx__destra' }, el('div', { class: 'voce__valore' }, eur((t.qta || 0) * (t.prezzo || 0))),
          el('button', { type: 'button', class: 'inv-tx__duplica', onclick: () => openStForm(t, true) }, 'Duplica'))),
      aperta ? el('div', { class: 'voce__sotto inv-tx__dettagli' }, dettagli) : null);
  });
  if (lista.length > U.limite) righe.push(el('button', { type: 'button', class: 'tasto-testo t-verde', style: 'align-self:center', onclick: () => { U.limite += 60; renderSt1(); } }, 'Mostra altre ' + Math.min(60, lista.length - U.limite)));
  fill($('st1List'), righe.length ? righe : [el('div', { class: 'tessera voce__sotto' }, 'Nessuna transazione trovata')]);
  $('st1Src').textContent = 'Fonte: DB_Stock, scheda ST01_Transazioni · aggiornato ' + new Date(T.ts).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }) +
    '. Le nuove righe vengono aggiunte in fondo a ST01 con ID e Valore calcolati dalle formule del foglio.';
}

/* Modulo nuova / duplica */
const ST_CAMPI = ['isin', 'simbolo', 'nome', 'tipologia', 'area', 'settore', 'mercato', 'intermedio', 'valuta'];
const ST_ID = { isin: 'stIsin', simbolo: 'stSimbolo', nome: 'stNome', tipologia: 'stTipologia', area: 'stArea', settore: 'stSettore', mercato: 'stMercato', intermedio: 'stIntermedio', valuta: 'stValuta' };
const ST_LISTA = { area: 'area', settore: 'settore', mercato: 'mercato', intermedio: 'intermedio', valuta: 'valuta' };
S.stTipo = 'Acquisto';
let stBusy = false;
$('st1New').onclick = () => openStForm(null, false);
$('st1Close').onclick = () => $('st1Form').classList.add('hidden');
function fillSelect(id, values, placeholder) {
  const sel = $(id), cur = sel.value;
  fill(sel, [el('option', { value: '' }, placeholder || 'Scegli…')].concat(values.map(v => el('option', { value: v }, v))));
  sel.value = values.indexOf(cur) >= 0 ? cur : '';
}
function setStTitolo(t) {
  ST_CAMPI.forEach(k => { $(ST_ID[k]).value = t ? (t[k] || '') : ''; });
  // un valore che non è nella scheda Appoggio resta vuoto: va scelto dal menu
  Object.keys(ST_LISTA).forEach(k => { if ($(ST_ID[k]).value !== (t ? t[k] : '')) $(ST_ID[k]).value = ''; });
}
function openStForm(src, duplica) {
  if (!S.st1) return;
  const L = S.st1.liste, tit = titoliSt1();
  Object.keys(ST_LISTA).forEach(k => fillSelect(ST_ID[k], L[ST_LISTA[k]] || []));
  fill($('stTipologie'), [...new Set(S.st1.transazioni.map(t => t.tipologia).filter(Boolean))].map(v => el('option', { value: v })));
  fill($('stTitolo'), [el('option', { value: '' }, '+ Nuovo titolo (compila i campi)')].concat(tit.map(t => el('option', { value: t.isin }, t.nome + ' · ' + t.simbolo + ' (' + t.isin + ')'))));
  const tipi = L.tipo && L.tipo.length ? L.tipo : ['Acquisto', 'Vendita'];
  fill($('stTipo'), tipi.map(v => el('button', { type: 'button', 'data-v': v, class: /vendit/i.test(v) ? 'out' : 'in', onclick: () => { S.stTipo = v; renderStTipo(); checkSt(); } }, v)));
  $('stTitolo').onchange = () => {
    const t = tit.find(x => x.isin === $('stTitolo').value);
    setStTitolo(t ? t.ultima : null);
    checkSt();
  };
  if (src) {
    setStTitolo(src);
    $('stTitolo').value = src.isin;
    S.stTipo = src.tipo || tipi[0];
    $('stQta').value = src.qta ? String(src.qta).replace('.', ',') : '';
    $('stPrezzo').value = src.prezzo ? String(src.prezzo).replace('.', ',') : '';
    $('stComm').value = src.commissioni ? String(src.commissioni).replace('.', ',') : '';
    $('st1FormTitle').textContent = duplica ? 'Duplica transazione' + (src.id !== null ? ' #' + src.id : '') + ': controlla e modifica' : 'Nuova transazione';
  } else {
    setStTitolo(null); $('stTitolo').value = '';
    S.stTipo = tipi[0];
    $('stQta').value = ''; $('stPrezzo').value = ''; $('stComm').value = '';
    $('st1FormTitle').textContent = 'Nuova transazione';
  }
  $('stData').value = iso(new Date());
  renderStTipo();
  ['stIsin', 'stSimbolo', 'stNome', 'stTipologia', 'stQta', 'stPrezzo', 'stComm', 'stData'].forEach(id => { $(id).oninput = checkSt; });
  ['stArea', 'stSettore', 'stMercato', 'stIntermedio', 'stValuta'].forEach(id => { $(id).onchange = checkSt; });
  $('stMsg').textContent = '';
  $('st1Form').classList.remove('hidden');
  checkSt();
  $('st1Form').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function renderStTipo() {
  document.querySelectorAll('#stTipo button').forEach(b => b.classList.toggle('on', b.dataset.v === S.stTipo));
}
function stPayload() {
  const p = { tipo: S.stTipo, data: $('stData').value, qta: parseNum($('stQta').value), prezzo: parseNum($('stPrezzo').value) };
  const c = $('stComm').value.trim();
  p.commissioni = c === '' ? '' : parseNum(c);
  ST_CAMPI.forEach(k => { p[k] = $(ST_ID[k]).value.trim(); });
  p.isin = p.isin.toUpperCase();
  return p;
}
function checkSt() {
  const p = stPayload();
  const manca = [];
  if (!/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(p.isin)) manca.push('ISIN valido (12 caratteri)');
  ['nome', 'simbolo', 'tipologia'].forEach(k => { if (!p[k]) manca.push(k); });
  Object.keys(ST_LISTA).forEach(k => { if (!p[k]) manca.push(k === 'intermedio' ? 'intermediario' : k); });
  if (!p.data) manca.push('data');
  if (!(p.qta > 0)) manca.push('quantità');
  if (!(p.prezzo > 0)) manca.push('prezzo');
  if (p.commissioni !== '' && !(p.commissioni >= 0)) manca.push('commissioni valide');
  $('stValore').textContent = p.qta > 0 && p.prezzo > 0
    ? 'Valore: ' + fmtNum(p.qta) + ' × ' + fmtNum(p.prezzo) + ' = ' + eur(p.qta * p.prezzo) + (p.commissioni > 0 ? ' + commissioni ' + eur(p.commissioni) : '')
    : '';
  $('stMsg').textContent = manca.length ? 'Mancano: ' + manca.join(', ') + '.' : '';
  const ok = !manca.length && !stBusy;
  $('stSave').disabled = !ok; $('stSaveDup').disabled = !ok;
  return manca.length ? null : p;
}
async function saveSt(duplica) {
  const p = checkSt();
  if (!p || stBusy) return;
  stBusy = true; checkSt();
  const btn = duplica ? $('stSaveDup') : $('stSave'), txt = btn.textContent;
  btn.textContent = 'Salvataggio…';
  try {
    const r = await api('stockAdd', { righe: [p] });
    S.st1.transazioni = r.transazioni; S.st1.ts = Date.now(); store.set('st1', S.st1);
    S.st1Ui.nuovi = r.ids; S.st1Ui.isin = 'all'; S.st1Ui.q = '';
    toast('Transazione' + (r.ids[0] ? ' #' + r.ids[0] : '') + ' salvata in ST01');
    S.st2 = null; store.del('st2');
    if (duplica) {
      $('st1FormTitle').textContent = 'Duplica: cambia titolo, quantità o prezzo e salva';
      $('stTitolo').focus();
    } else $('st1Form').classList.add('hidden');
    renderSt1();
  } catch (e) {
    toast('Errore: ' + e.message, true);
  } finally { stBusy = false; btn.textContent = txt; checkSt(); }
}
$('stSave').onclick = () => saveSt(false);
$('stSaveDup').onclick = () => saveSt(true);

/* --- Prezzi e sync (ST02 / ST03) --- */
S.st2 = store.get('st2', null);
S.st2Ui = { filter: 'all' };
let st2Loading = false;
async function loadSt2(force, manual) {
  if (S.st2) renderSt2(); else fill($('st2List'), [sagome()]);
  if (st2Loading || !force) return;
  st2Loading = true; $('btnRefresh').classList.add('spin');
  try {
    const r = await api('stockPrezzi');
    S.st2 = { titoli: r.titoli, ultimaSync: r.ultimaSync, oggi: r.oggi, ts: Date.now() };
    store.set('st2', S.st2);
    if (S.view === 'st2') renderSt2();
    if (manual) toast('Prezzi aggiornati');
  } catch (e) {
    toast((e instanceof NetError ? 'Sei offline: ' : 'Errore: ') + e.message, !(e instanceof NetError));
    if (!S.st2) fill($('st2List'), [el('div', { class: 'card note' }, 'Prezzi non disponibili: ' + e.message)]);
  } finally { st2Loading = false; $('btnRefresh').classList.remove('spin'); }
}
function renderSt2() {
  const P = S.st2, U = S.st2Ui;
  if (!P) return;
  const conLive = P.titoli.filter(t => t.prezzoLive !== null).length, senza = P.titoli.length - conLive;
  let valore = 0;
  P.titoli.forEach(t => { const px = t.prezzoLive !== null ? t.prezzoLive : t.syncPrezzo; if (t.qta > 0 && px !== null) valore += t.qta * px; });
  fill($('st2Kpis'), [
    kpi('Prezzi live', conLive + ' / ' + P.titoli.length, senza ? (senza === 1 ? '1 senza prezzo' : senza + ' senza prezzo') : 'tutti disponibili'),
    kpi('Ultima sync', P.ultimaSync ? giorniFa(P.ultimaSync, P.oggi) : '—', 'ST03 · ' + (P.ultimaSync ? fmtD(P.ultimaSync) : 'mai'))
  ]);
  if (senza) { const n = $('st2Kpis').firstChild.querySelector('.dlt'); if (n) n.classList.add('t-giallo'); }
  document.querySelectorAll('#st2Filter button').forEach(b => {
    b.setAttribute('aria-pressed', b.dataset.v === U.filter ? 'true' : 'false');
    b.onclick = () => { U.filter = b.dataset.v; renderSt2(); };
  });
  const lista = P.titoli.filter(t => U.filter === 'all' || (U.filter === 'pos' ? t.qta > 0 : t.prezzoLive === null))
    .sort((a, b) => (b.qta > 0) - (a.qta > 0) || a.nome.localeCompare(b.nome));
  const riga = t => {
    const live = t.prezzoLive !== null, aperta = U.aperto === t.isin;
    const varSync = live && t.syncPrezzo ? (t.prezzoLive - t.syncPrezzo) / t.syncPrezzo * 100 : null;
    const varPrec = t.syncPrezzo !== null && t.syncPrecPrezzo ? (t.syncPrezzo - t.syncPrecPrezzo) / t.syncPrecPrezzo * 100 : null;
    const px = live ? t.prezzoLive : t.syncPrezzo;
    const pl = t.qta > 0 && t.prezzoMedio && px !== null ? (px - t.prezzoMedio) / t.prezzoMedio * 100 : null;
    return el('div', { class: 'inv-prezzo' },
      el('button', { type: 'button', class: 'voce inv-prezzo__riga', 'aria-expanded': aperta ? 'true' : 'false', onclick: () => { U.aperto = aperta ? null : t.isin; renderSt2(); } },
        el('span', { class: 'distintivo ' + (live ? 'distintivo--verde' : 'distintivo--giallo') }, live ? '✓' : '!'),
        el('div', { class: 'voce__testi' }, el('div', { class: 'voce__titolo' }, t.nome || t.isin),
          el('div', { class: 'voce__sotto' }, (t.simbolo || t.isin) + (t.qta > 0 ? ' · in portafoglio ' + fmtNum(t.qta) : ''))),
        el('div', { class: 'inv-prezzo__px' }, el('div', { class: 'voce__valore' }, px !== null ? eur(px) : '—'),
          el('div', { class: 'voce__sotto' + (live ? '' : ' t-giallo') }, live ? (varSync !== null ? pct(varSync, 2) + ' dalla sync' : 'live') : 'prezzo live mancante'))),
      aperta ? el('div', { class: 'tessera--incavo inv-prezzo__dettagli' },
        el('div', null, [t.isin, t.tipologia, t.mercato, t.area, t.settore].filter(Boolean).join(' · ')),
        el('div', null, 'Ultima sync (ST03): ' + (t.syncPrezzo !== null ? fmtNum(t.syncPrezzo) : '—') + (t.syncData ? ' · ' + fmtD(t.syncData) + ' · ' + giorniFa(t.syncData, P.oggi) : ' · mai sincronizzato') + (varPrec !== null ? ' · ' + pct(varPrec, 2) + ' sulla precedente' : '')),
        !live && t.prezzoLiveRaw ? el('div', null, 'Prezzo live (ST02): ' + t.prezzoLiveRaw) : null,
        t.qta > 0 ? el('div', null, 'Valore ' + (px !== null ? eur(t.qta * px) : '—') + (t.prezzoMedio ? ' · carico medio ' + fmtNum(t.prezzoMedio, 2) : '') + (pl !== null ? ' (' + pct(pl, 1) + ')' : '')) : null) : null);
  };
  fill($('st2List'), lista.length ? [el('section', { class: 'tessera tessera--stretta' }, ...lista.map(riga))] : [el('div', { class: 'tessera voce__sotto' }, 'Nessun titolo in questa vista')]);
  // avviso per i titoli posseduti senza prezzo live: il valore di oggi usa l'ultimo prezzo storicizzato
  const mancanti = P.titoli.filter(t => t.prezzoLive === null && t.qta > 0);
  fill($('st2Avvisi'), mancanti.length ? [el('section', { class: 'tessera inv-avviso' }, el('span', { class: 'distintivo distintivo--grande distintivo--giallo' }, '!'),
    el('div', null, 'Per ' + mancanti.map(t => t.simbolo || t.nome).join(', ') + ' il prezzo live non è disponibile: il valore di oggi usa l\'ultimo prezzo storicizzato' +
      (mancanti[0].syncData ? ' (' + giornoBreve(mancanti[0].syncData) + ')' : '') + '. Valore del portafoglio: ' + eur0(valore) + '.'))] : []);
  $('st2Src').textContent = 'Fonte: DB_Stock, ST02_Prezzi_Live (prezzi letti dal web dal foglio) e ST03_Storicizzazione_Prezzo; quantità e carico medio calcolati da ST01 · aggiornato ' +
    new Date(P.ts).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }) + '.';
}

/* ======================= ANALISI ======================= */
// Tutte le analisi lavorano sulle operazioni (data, conto, importo, sottocategoria, padre, descrizione)
// mandate dallo script; le impostazioni (saldi iniziali, budget, fisse) stanno in AN01_Impostazioni_Analisi.
const TRASF = 'Trasferimenti';
S.an = store.get('an', null);
S.anUi = { conto: null, anno: null, range: 24, metrica: 'uscite', cat: null, mese: null, controllo: '' };
let anLoading = false;

/* 08/12/2026: un solo caricamento condiviso dell'elenco operazioni (azione 'analisi'), usato da
   Analisi, Rendimento, Salute dei dati e Ricerca. Se una richiesta è già in corso la riusa,
   se i dati hanno meno di 3 minuti li riusa (forza = true per ricaricarli comunque). */
let opsInCorso = null;
function caricaOperazioni(forza) {
  if (!forza && S.an && Date.now() - (S.an.ts || 0) < 3 * 60e3) return Promise.resolve(S.an);
  if (opsInCorso) return opsInCorso;
  opsInCorso = api('analisi').then(a => {
    S.an = { ops: a.ops, scartate: a.scartate || [], conti: a.conti, imp: a.impostazioni || { saldo_iniziale: {}, budget: {}, fissa: {}, ignora: {} }, oggi: a.oggi, ts: Date.now() };
    store.set('an', S.an);
    return S.an;
  }).finally(() => { opsInCorso = null; });
  return opsInCorso;
}

async function loadAn(force, manual) {
  if (S.an) renderAn(); else { fill($('anFiltri'), []); fill($('anBody'), [sagome()]); }
  if (anLoading || (!force && S.an && Date.now() - (S.an.ts || 0) < 3 * 60e3)) return;
  anLoading = true; $('btnRefresh').classList.add('spin');
  try {
    await caricaOperazioni(true);
    if (S.view.indexOf('an-') === 0) renderAn();
    if (manual) toast('Dati delle analisi aggiornati');
  } catch (e) {
    toast((e instanceof NetError ? 'Sei offline: ' : 'Errore: ') + e.message, !(e instanceof NetError));
    if (!S.an) fill($('anBody'), [el('div', { class: 'card note' }, 'Analisi non disponibili: ' + e.message)]);
  } finally { anLoading = false; $('btnRefresh').classList.remove('spin'); }
}
async function anSalva(tipo, chiave, valore) {
  const r = await api('anSet', { tipo, chiave, valore });
  if (!S.an.imp[tipo]) S.an.imp[tipo] = {};
  if (r.valore === null) delete S.an.imp[tipo][chiave]; else S.an.imp[tipo][chiave] = r.valore;
  store.set('an', S.an);
  return r;
}

/* --- dati comuni --- */
let anCache = { ts: null, ops: null };
function anOps() {
  if (anCache.ts === S.an.ts && anCache.ops) return anCache.ops;
  const ops = S.an.ops.map(o => {
    const y = Number(o[0].slice(0, 4)), m = Number(o[0].slice(5, 7)), g = Number(o[0].slice(8, 10));
    return { d: o[0], y, m, g, k: mk(y, m), conto: o[1], imp: o[2], fig: o[3], pad: o[4] || '—', desc: o[5] };
  });
  anCache = { ts: S.an.ts, ops };
  return ops;
}
const anOggi = () => { const [y, m, g] = S.an.oggi.split('-').map(Number); return { y, m, g, k: mk(y, m) }; };
function anUltimoMese() { const ops = anOps(); return ops.length ? Math.max(...ops.map(o => o.k)) : anOggi().k; }
// ultimo mese COMPLETO: il mese in corso è parziale e falserebbe medie e confronti
function anMeseCompleto() { return Math.min(anUltimoMese(), anOggi().k - 1); }
const etichettaMese = (k, conAnno) => MESI[k % 12] + (conAnno === false ? '' : ' ' + String(Math.floor(k / 12)).slice(2));
const escluse = () => new Set(S.excl);
const isGiro = o => /^trasferiment/i.test(o.pad) || /^giroconto\s+(in|out)$/i.test(o.fig); // come nella Quadratura
const escluseLower = () => new Set(S.excl.map(x => x.toLowerCase()));
// per le analisi di spesa valgono le esclusioni di Andamento (senza badare a maiuscole) e i giroconti sono sempre fuori
const spesa = o => !isGiro(o) && !escluseLower().has(o.pad.toLowerCase());
const anniDati = () => [...new Set(anOps().map(o => o.y))].sort((a, b) => b - a);
// periodo: 'u12'/'u24' = ultimi N mesi completi, altrimenti un anno (fino all'ultimo mese completo)
function mesiPeriodo(per) {
  const fine = anMeseCompleto();
  if (per[0] === 'u') { const n = Number(per.slice(1)); return Array.from({ length: n }, (_, i) => fine - n + 1 + i); }
  const y = Number(per), a = [];
  for (let k = mk(y, 1); k <= Math.min(mk(y, 12), fine); k++) a.push(k);
  return a.length ? a : [mk(y, 1)];
}
const nomePeriodo = per => per[0] === 'u' ? 'ultimi ' + per.slice(1) + ' mesi completi' : 'anno ' + per + (Number(per) === anOggi().y ? ' (fino a ' + MESI_LUNGHI[anMeseCompleto() % 12].toLowerCase() + ')' : '');
function selPeriodo(chiave, ultimi) {
  const U = S.anUi;
  const opts = ultimi.map(n => ['u' + n, 'Ultimi ' + n + ' mesi']).concat(anniDati().map(y => [String(y), 'Anno ' + y]));
  if (!U[chiave] || !opts.some(o => o[0] === U[chiave])) U[chiave] = opts[0][0];
  return sel('an_' + chiave, opts, U[chiave], x => { U[chiave] = x; renderAn(); }, 'Periodo');
}
function sel(id, opts, value, onchange, label) {
  const s = el('select', { id, class: 'sel', 'aria-label': label || '' }, opts.map(o => el('option', { value: o[0] }, o[1])));
  s.value = value; s.onchange = () => onchange(s.value);
  return s;
}
function segEl(opts, value, onchange) {
  return el('div', { class: 'seg' }, opts.map(o => el('button', { type: 'button', class: o[0] === value ? 'on' : '', onclick: () => onchange(o[0]) }, o[1])));
}
const card = (cls, ...kids) => el('div', { class: 'card' + (cls ? ' ' + cls : '') }, ...kids);
const chartBox = (id, tall) => el('div', { class: 'chart' + (tall ? ' tall' : '') }, el('canvas', { id }));
const legenda = items => el('div', { class: 'legend' }, items.map(i => el('span', null, el('i', { class: i.bar ? 'bar' : '', style: 'background:' + i.col + (i.dash ? ';background:repeating-linear-gradient(90deg,' + i.col + ' 0 4px,transparent 4px 7px)' : '') }), i.t)));
const contoPredefinito = () => S.an.conti.find(c => /hype/i.test(c)) || S.an.conti[0];
const notaEscluse = () => 'Escluse le categorie ' + (S.excl.length ? S.excl.join(', ') : '—') + ' (come in Andamento, dove puoi cambiarle).';
const barOpts = { borderRadius: 4, borderSkipped: 'start', categoryPercentage: .72, barPercentage: .88 };
const lineDs = (label, data, col, extra) => Object.assign({ type: 'line', label, data, borderColor: col, backgroundColor: col, borderWidth: 2, pointRadius: 0, pointHoverRadius: 5,
  pointHoverBorderWidth: 2, pointHoverBorderColor: css('--card'), tension: .25, spanGaps: true }, extra || {});
const optsIndex = (yExtra) => ({ interaction: { mode: 'index', intersect: false }, scales: { x: xCat(), y: yEuro(yExtra) }, plugins: { tooltip: ttEur } });

const AN_DESC = {
  'an-cf': 'Entrate e uscite di un conto mese per mese, con il risparmio netto (entrate − uscite). I giroconti tra i tuoi conti restano fuori; la linea tratteggiata li aggiunge e mostra quanto è cambiato davvero il saldo del conto.',
  'an-saldo': 'Il saldo di ogni conto a fine mese, ricostruito dal saldo iniziale e da tutti i movimenti registrati. Scrivi il saldo che vedi in banca per controllare che non manchi nessuna operazione.',
  'an-fisse': 'Divide le uscite tra fisse (affitto, abbonamenti, bollette…) e variabili, per capire quanto ti costa vivere ogni mese. La classificazione è proposta in automatico e puoi cambiarla per ogni sottocategoria.',
  'an-ric': 'Trova da sola le uscite che si ripetono: stessa descrizione in almeno 3 mesi diversi con importo simile. Utile per scoprire abbonamenti dimenticati e sapere quanto pesano in un anno.',
  'an-cat': 'Segue una categoria o una sottocategoria nel tempo, con la media degli ultimi 3 mesi per vedere la tendenza. La tabella confronta ogni mese con lo stesso mese dell\'anno prima.',
  'an-yoy': 'Confronta due anni sommando mese dopo mese dall\'inizio dell\'anno. Se uno dei due è l\'anno in corso, il confronto è fatto alla stessa data, così capisci subito se stai spendendo o risparmiando di più.',
  'an-stag': 'Mostra quanto spendi (o incassi) in media in ogni mese dell\'anno, per scoprire i mesi più cari e prepararti in anticipo. Puoi scegliere quali anni entrano nella media e quale anno sovrapporre.',
  'an-tasso': 'La percentuale delle entrate che riesci a mettere da parte: (entrate − uscite) / entrate. Le barre sono i singoli mesi, la linea la media degli ultimi 12 mesi, che toglie gli alti e bassi.',
  'an-budget': 'Fissa un tetto di spesa mensile per categoria e controlla quanto ne hai già usato nel mese scelto. Accanto trovi la media degli ultimi 6 mesi per decidere un budget realistico.',
  'an-proj': 'Stima quanto avrai speso a fine mese: alle uscite registrate finora aggiunge quanto spendi di solito nei giorni che restano, calcolato sugli ultimi 6 mesi. Sotto trovi i dati reali e quelli usati per la previsione.',
  'an-730': 'Somma le spese dell\'anno che possono servire per la dichiarazione dei redditi (mediche, farmacia, scuola, sport dei figli, interessi del mutuo…). Scegli tu quali sottocategorie contano: la scelta resta salvata. Il CSV è pronto da dare al CAF o al commercialista.'
};
function renderAn() {
  if (!S.an) return;
  chartDefaults();
  const v = S.view;
  const fn = { 'an-cf': anCashFlow, 'an-saldo': anSaldo, 'an-fisse': anFisse, 'an-ric': anRicorrenti, 'an-cat': anCategoria,
    'an-yoy': anYoY, 'an-stag': anStagionalita, 'an-tasso': anTasso, 'an-budget': anBudget, 'an-proj': anProiezione, 'an-730': an730 }[v];
  $('anDesc').textContent = AN_DESC[v] || '';
  fill($('anFiltri'), []);
  if (fn) fn();
  $('anSrc').textContent = 'Fonte: foglio Operazioni (' + S.an.ops.length + ' operazioni)' +
    (S.an.ts ? ' · aggiornato ' + new Date(S.an.ts).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }) : '') + '.';
}

/* 1 ─ Cash flow per conto ─────────────────────────────────────────── */
function anCashFlow() {
  const U = S.anUi, ops = anOps();
  if (!U.conto || S.an.conti.indexOf(U.conto) < 0) U.conto = contoPredefinito();
  const anni = [...new Set(ops.map(o => o.y))].sort((a, b) => b - a);
  if (!U.anno || anni.indexOf(Number(U.anno)) < 0) U.anno = String(anni[0] || anOggi().y);
  fill($('anFiltri'), [
    sel('anConto', S.an.conti.map(c => [c, c]), U.conto, x => { U.conto = x; renderAn(); }, 'Conto'),
    sel('anAnno', anni.map(a => [String(a), String(a)]), U.anno, x => { U.anno = x; renderAn(); }, 'Anno')
  ]);
  const y = Number(U.anno), mesi = Array.from({ length: 12 }, (_, i) => mk(y, i + 1));
  const M = {}; mesi.forEach(k => { M[k] = { e: 0, u: 0, gi: 0, go: 0 }; });
  ops.filter(o => o.conto === U.conto && o.y === y).forEach(o => {
    const r = M[o.k];
    if (isGiro(o)) { if (o.imp > 0) r.gi += o.imp; else r.go -= o.imp; }
    else if (o.imp > 0) r.e += o.imp; else r.u -= o.imp;
  });
  const tot = mesi.reduce((t, k) => ({ e: t.e + M[k].e, u: t.u + M[k].u, gi: t.gi + M[k].gi, go: t.go + M[k].go }), { e: 0, u: 0, gi: 0, go: 0 });
  const ris = tot.e - tot.u, varz = ris + tot.gi - tot.go, conGiro = tot.gi > 0 || tot.go > 0;
  const r2 = n => Math.round(n * 100) / 100;
  fill($('anBody'), [
    el('div', { class: 'kpis' },
      kpi('Totale entrate', eur0(tot.e), U.conto + ' · ' + y, 'var(--in)'),
      kpi('Totale uscite', eur0(tot.u), U.conto + ' · ' + y, 'var(--s2)'),
      kpi('Risparmio netto', signed(ris), 'entrate − uscite, senza giroconti', 'var(--s1)'),
      kpi('Variazione del conto', signed(varz), 'giroconti: +' + eur0(tot.gi) + ' / −' + eur0(tot.go))),
    el('div', { class: 'an-grid' },
      card('', el('p', { class: 'ct' }, 'Entrate, uscite e risparmio netto'),
        el('p', { class: 'cs' }, U.conto + ', ' + y + (conGiro ? ' · la linea tratteggiata comprende anche i giroconti, cioè quanto è cambiato davvero il saldo del conto'
          : ' · nessun giroconto su questo conto nell\'anno, quindi la variazione del conto coincide con il risparmio netto')),
        legenda([{ t: 'Entrate', col: 'var(--in)', bar: 1 }, { t: 'Uscite', col: 'var(--s2)', bar: 1 }, { t: 'Risparmio netto', col: 'var(--giallo)', dash: 1 }].concat(conGiro ? [{ t: 'Variazione del conto', col: 'var(--muted)', dash: 1 }] : [])),
        chartBox('anCf', true)),
      card('', el('p', { class: 'ct' }, 'Mese per mese'), el('div', { class: 'tbl-wrap' }, el('table', { class: 'tbl' },
        el('thead', null, el('tr', null, ['Mese', 'Entrate', 'Uscite', 'Risparmio', 'Giroconti', 'Variazione'].map(h => el('th', null, h)))),
        el('tbody', null, mesi.filter(k => M[k].e || M[k].u || M[k].gi || M[k].go).map(k => {
          const r = M[k], rs = r.e - r.u, g = r.gi - r.go;
          return el('tr', null, el('td', null, MESI_LUNGHI[k % 12]), el('td', null, eur(r.e)), el('td', null, eur(r.u)), el('td', null, signed(rs)), el('td', null, g ? signed(g) : '—'), el('td', null, signed(rs + g)));
        }))))),
      el('p', { class: 'note' }, 'Entrate e uscite comprendono tutto quello che passa dal conto (anche gli investimenti), tranne i giroconti tra i tuoi conti, mostrati a parte.'))
  ]);
  makeChart('anCf', {
    type: 'bar',
    data: { labels: mesi.map(k => MESI[k % 12]), datasets: [
      Object.assign({ label: 'Entrate', data: mesi.map(k => r2(M[k].e)), backgroundColor: css('--in'), order: 2 }, barOpts),
      Object.assign({ label: 'Uscite', data: mesi.map(k => r2(M[k].u)), backgroundColor: css('--s2'), order: 2 }, barOpts),
      lineDs('Risparmio netto', mesi.map(k => r2(M[k].e - M[k].u)), css('--giallo'), { order: 1, pointRadius: 3, borderDash: [5, 4] }),
      conGiro ? lineDs('Variazione del conto', mesi.map(k => r2(M[k].e - M[k].u + M[k].gi - M[k].go)), css('--muted'), { order: 0, borderDash: [5, 4], pointRadius: 2 }) : null
    ].filter(Boolean) },
    options: optsIndex()
  });
}

/* 2 ─ Saldo dei conti ─────────────────────────────────────────────── */
function anSaldo() {
  const U = S.anUi, ops = anOps(), imp = S.an.imp.saldo_iniziale || {};
  if (!U.conto || S.an.conti.indexOf(U.conto) < 0) U.conto = contoPredefinito();
  fill($('anFiltri'), [
    sel('anConto', S.an.conti.map(c => [c, c]), U.conto, x => { U.conto = x; U.controllo = ''; renderAn(); }, 'Conto'),
    segEl([[12, '1 anno'], [24, '2 anni'], [0, 'Tutto']], U.range, x => { U.range = x; renderAn(); })
  ]);
  const riepilogo = S.an.conti.map(c => {
    const mine = ops.filter(o => o.conto === c);
    const mov = mine.reduce((t, o) => t + o.imp, 0), ini = Number(imp[c]) || 0;
    return { c, n: mine.length, mov, ini, saldo: ini + mov, prima: mine.reduce((m, o) => (!m || o.d < m ? o.d : m), null), ultima: mine.reduce((m, o) => (!m || o.d > m ? o.d : m), null) };
  });
  const R = riepilogo.find(r => r.c === U.conto);
  const mine = ops.filter(o => o.conto === U.conto);
  // saldo a fine mese
  const ks = mine.map(o => o.k);
  const fine = ks.length ? Math.max(Math.max(...ks), anOggi().k) : anOggi().k;
  const inizio = ks.length ? Math.min(...ks) : fine;
  const perMese = {}; mine.forEach(o => { perMese[o.k] = (perMese[o.k] || 0) + o.imp; });
  const tutti = []; let acc = R.ini;
  for (let k = inizio; k <= fine; k++) { acc += perMese[k] || 0; tutti.push({ k, s: Math.round(acc * 100) / 100 }); }
  const vis = U.range ? tutti.slice(-U.range) : tutti;
  const s12 = tutti.length > 12 ? tutti[tutti.length - 13].s : R.ini;
  const reale = parseNum(U.controllo);
  const diffReale = isFinite(reale) ? Math.round((R.saldo - reale) * 100) / 100 : null;
  const inp = el('input', { class: 'f', inputmode: 'decimal', value: imp[U.conto] !== undefined ? String(imp[U.conto]).replace('.', ',') : '', placeholder: '0,00', 'aria-label': 'Saldo iniziale' });
  const btn = el('button', { class: 'btn', onclick: async () => {
    const t = inp.value.trim(), n = t === '' ? '' : parseNum(t);
    if (t !== '' && !isFinite(n)) { toast('Importo non valido', true); return; }
    btn.disabled = true;
    try { await anSalva('saldo_iniziale', U.conto, n); toast('Saldo iniziale di ' + U.conto + ' salvato'); renderAn(); }
    catch (e) { toast('Errore: ' + e.message, true); } finally { btn.disabled = false; }
  } }, 'Salva');
  const ctrl = el('input', { class: 'f', inputmode: 'decimal', value: U.controllo, placeholder: 'Saldo in banca, es. 1250,40', 'aria-label': 'Saldo reale' });
  ctrl.onchange = () => { U.controllo = ctrl.value; renderAn(); };
  fill($('anBody'), [
    el('div', { class: 'kpis' },
      kpi('Saldo calcolato', eur(R.saldo), U.conto + (R.ultima ? ' · ultima operazione ' + fmtD(R.ultima) : ''), 'var(--s1)'),
      kpi('Saldo iniziale', eur(R.ini), R.prima ? 'prima del ' + fmtD(R.prima) : 'nessuna operazione'),
      kpi('Variazione 12 mesi', signed(R.saldo - s12), ''),
      kpi('Operazioni', String(R.n), 'registrate su ' + U.conto)),
    el('div', { class: 'an-grid two' },
      card('span2', el('p', { class: 'ct' }, 'Saldo a fine mese'), el('p', { class: 'cs' }, U.conto + ' · saldo iniziale + tutti i movimenti, giroconti compresi'), chartBox('anSaldo')),
      card('', el('p', { class: 'ct' }, 'Saldo iniziale'),
        el('p', { class: 'cs' }, 'Il saldo di ' + U.conto + ' prima della prima operazione registrata' + (R.prima ? ' (' + fmtD(R.prima) + ')' : '') + '. Viene salvato e vale su tutti i dispositivi.'),
        el('div', { class: 'an-input' }, inp, btn)),
      card(diffReale !== null && Math.abs(diffReale) >= 0.01 ? 'issue' : (diffReale !== null ? 'ok-box' : ''), el('p', { class: 'ct' }, 'Controllo con la banca'),
        el('p', { class: 'cs' }, 'Scrivi il saldo che vedi oggi nell\'app della banca: lo confronto con quello calcolato. Non viene salvato.'),
        el('div', { class: 'an-input' }, ctrl),
        diffReale === null ? null : el('p', { class: 'an-msg' }, Math.abs(diffReale) < 0.01 ? el('b', null, 'Torna al centesimo.') :
          [el('b', null, 'Differenza ' + signed(diffReale) + '. '), diffReale > 0 ? 'Il saldo calcolato è più alto: forse manca qualche uscita, oppure il saldo iniziale è troppo alto.' : 'Il saldo calcolato è più basso: forse manca qualche entrata, oppure il saldo iniziale è troppo basso.'])),
      card('span2', el('p', { class: 'ct' }, 'Tutti i conti'), el('div', { class: 'tbl-wrap' }, el('table', { class: 'tbl' },
        el('thead', null, el('tr', null, ['Conto', 'Saldo iniziale', 'Movimenti', 'Saldo calcolato'].map(h => el('th', null, h)))),
        el('tbody', null, riepilogo.map(r => el('tr', null, el('td', null, r.c), el('td', null, eur(r.ini)), el('td', null, signed(r.mov)), el('td', null, el('b', null, eur(r.saldo))))),
          el('tr', null, el('td', null, el('b', null, 'Totale')), el('td', null, eur(riepilogo.reduce((t, r) => t + r.ini, 0))), el('td', null, signed(riepilogo.reduce((t, r) => t + r.mov, 0))),
            el('td', null, el('b', null, eur(riepilogo.reduce((t, r) => t + r.saldo, 0)))))))),
        el('p', { class: 'note' }, 'Senza saldo iniziale il saldo calcolato parte da zero: impostalo per ogni conto per avere valori confrontabili con la banca.')))
  ]);
  makeChart('anSaldo', { type: 'line', data: { labels: vis.map(x => etichettaMese(x.k)), datasets: [lineDs('Saldo', vis.map(x => x.s), css('--viola'))] }, options: optsIndex() });
}

/* 3 ─ Spese fisse e variabili ─────────────────────────────────────── */
function eFissa(fig, pad) {
  const m = S.an.imp.fissa || {};
  if (m[fig] !== undefined) return { fissa: Number(m[fig]) === 1, auto: false };
  return { fissa: pad === 'Abbonamenti' || /fisso|fissa|canone|affitto|mutuo|assicuraz|bollett|condominio|psicolog|telefon|internet|palestra/i.test(fig), auto: true };
}
function anFisse() {
  fill($('anFiltri'), [selPeriodo('perFisse', [12, 24])]);
  const ops = anOps(), per = S.anUi.perFisse, mesi = mesiPeriodo(per), set = new Set(mesi), np = nomePeriodo(per);
  const usc = ops.filter(o => o.imp < 0 && spesa(o) && set.has(o.k));
  const M = {}; mesi.forEach(k => { M[k] = { f: 0, v: 0 }; });
  const perFig = {};
  usc.forEach(o => {
    const c = eFissa(o.fig, o.pad);
    if (c.fissa) M[o.k].f -= o.imp; else M[o.k].v -= o.imp;
    const p = perFig[o.fig] || (perFig[o.fig] = { fig: o.fig, pad: o.pad, tot: 0 });
    p.tot -= o.imp;
  });
  const totF = mesi.reduce((t, k) => t + M[k].f, 0), totV = mesi.reduce((t, k) => t + M[k].v, 0);
  const attivi = mesi.filter(k => M[k].f || M[k].v).length || 1;
  const righe = Object.values(perFig).sort((a, b) => a.pad.localeCompare(b.pad) || b.tot - a.tot);
  fill($('anBody'), [
    el('div', { class: 'kpis' },
      kpi('Spese fisse', eur0(totF / attivi) + '/mese', eur0(totF) + ' · ' + np, 'var(--s1)'),
      kpi('Spese variabili', eur0(totV / attivi) + '/mese', eur0(totV) + ' · ' + np, 'var(--s2)'),
      kpi('Quota fissa', (totF + totV) ? Math.round(totF / (totF + totV) * 100) + '%' : '—', 'delle uscite'),
      kpi('Costo per vivere', eur0((totF + totV) / attivi) + '/mese', 'media di fisse + variabili')),
    el('div', { class: 'an-grid' },
      card('', el('p', { class: 'ct' }, 'Fisse e variabili, mese per mese'), el('p', { class: 'cs' }, np[0].toUpperCase() + np.slice(1) + ' · ' + notaEscluse()),
        legenda([{ t: 'Fisse', col: 'var(--s1)', bar: 1 }, { t: 'Variabili', col: 'var(--s2)', bar: 1 }]), chartBox('anFisse')),
      card('', el('p', { class: 'ct' }, 'Quali spese sono fisse?'),
        el('p', { class: 'cs' }, 'Proposta automatica per abbonamenti, canoni, affitto, bollette e simili: cambiala toccando Fissa o Variabile. La scelta viene salvata.'),
        righe.length ? righe.map(r => {
          const c = eFissa(r.fig, r.pad);
          const salva = async val => { try { await anSalva('fissa', r.fig, val); renderAn(); } catch (e) { toast('Errore: ' + e.message, true); } };
          return el('div', { class: 'class-row' },
            el('div', { class: 'n' }, r.fig, el('small', null, r.pad + ' · ' + eur0(r.tot) + ' nel periodo' + (c.auto ? ' · proposta automatica' : ''))),
            el('div', { class: 'seg' },
              el('button', { type: 'button', class: 'fx' + (c.fissa ? ' on' : ''), onclick: () => salva(1) }, 'Fissa'),
              el('button', { type: 'button', class: 'vr' + (!c.fissa ? ' on' : ''), onclick: () => salva(0) }, 'Variabile')));
        }) : el('div', { class: 'note' }, 'Nessuna uscita nel periodo')))
  ]);
  makeChart('anFisse', { type: 'bar', data: { labels: mesi.map(k => etichettaMese(k)), datasets: [
    Object.assign({ label: 'Fisse', data: mesi.map(k => Math.round(M[k].f * 100) / 100), backgroundColor: css('--s1') }, barOpts),
    Object.assign({ label: 'Variabili', data: mesi.map(k => Math.round(M[k].v * 100) / 100), backgroundColor: css('--s2') }, barOpts)] }, options: optsIndex({ beginAtZero: true }) });
}

/* 4 ─ Spese ricorrenti ────────────────────────────────────────────── */
const normDesc = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/\b(gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)\b/g, ' ')
  .replace(/[^a-z]+/g, ' ').replace(/\s+/g, ' ').trim();
function anRicorrenti() {
  const ops = anOps(), fine = anMeseCompleto(), da = fine - 11;
  const usc = ops.filter(o => o.imp < 0 && spesa(o) && o.k >= da && o.k <= fine);
  const gruppi = {};
  usc.forEach(o => {
    const key = normDesc(o.desc) || ('cat:' + o.fig);
    const g = gruppi[key] || (gruppi[key] = { key, desc: o.desc || o.fig, fig: o.fig, conto: o.conto, imp: [], mesi: new Set(), ultima: o.d });
    g.imp.push(-o.imp); g.mesi.add(o.k); if (o.d > g.ultima) { g.ultima = o.d; g.desc = o.desc || o.fig; }
  });
  const ric = Object.values(gruppi).map(g => {
    const n = g.imp.length, media = g.imp.reduce((t, x) => t + x, 0) / n;
    const sd = Math.sqrt(g.imp.reduce((t, x) => t + (x - media) * (x - media), 0) / n);
    return Object.assign(g, { n, media, cv: media ? sd / media : 0, nm: g.mesi.size, tot: g.imp.reduce((t, x) => t + x, 0) });
  }).filter(g => g.nm >= 3 && g.cv <= 0.35 && g.n / g.nm <= 1.5)
    .sort((a, b) => b.tot - a.tot);
  const mensile = ric.filter(g => g.nm >= 10).reduce((t, g) => t + g.media, 0);
  const annuo = ric.reduce((t, g) => t + g.tot, 0);
  fill($('anBody'), [
    el('div', { class: 'kpis' },
      kpi('Spese ricorrenti', String(ric.length), 'trovate negli ultimi 12 mesi'),
      kpi('Costo annuo', eur0(annuo), 'somma degli ultimi 12 mesi', 'var(--s2)'),
      kpi('Ogni mese', eur0(mensile), 'quelle presenti in almeno 10 mesi su 12'),
      kpi('Quota sulle uscite', (() => { const t = usc.reduce((s, o) => s - o.imp, 0); return t ? Math.round(annuo / t * 100) + '%' : '—'; })(), 'delle uscite degli ultimi 12 mesi')),
    el('div', { class: 'an-grid' }, card('', el('p', { class: 'ct' }, 'Elenco'),
      el('p', { class: 'cs' }, 'Uscite con la stessa descrizione in almeno 3 mesi diversi e importo simile ogni volta · ' + notaEscluse()),
      ric.length ? ric.map(g => el('div', { class: 'voce' }, // 09/12/2026: righe come la tavola H-Ricorrenti
        el('span', { class: 'icona-tessera' }, icoCategoria(g.fig, padreOf[g.fig], g.desc)),
        el('div', { class: 'voce__testi' }, el('div', { class: 'voce__titolo' }, g.desc),
          el('div', { class: 'voce__sotto' }, 'in ' + g.nm + (g.nm === 1 ? ' mese' : ' mesi') + ' su 12 · ' + g.fig + ' · ' + g.conto + ' · ultima ' + fmtD(g.ultima))),
        el('span', { class: 'voce__valore', style: 'text-align:right' }, eur(g.media), el('div', { class: 'kpi__nota', style: 'font-size:11px' }, eur0(g.tot) + '/anno'))))
        : el('div', { class: 'note' }, 'Nessuna spesa ricorrente trovata negli ultimi 12 mesi.')))
  ]);
}

/* 5 ─ Andamento di una categoria ──────────────────────────────────── */
function anCategoria() {
  const U = S.anUi, ops = anOps(), fineC = anMeseCompleto();
  const padri = {};
  ops.forEach(o => { (padri[o.pad] = padri[o.pad] || new Set()).add(o.fig); });
  const lista = Object.keys(padri).sort((a, b) => a.localeCompare(b));
  if (!U.cat) { // di partenza: la categoria padre con più uscite negli ultimi 12 mesi
    const t = {}; ops.filter(o => o.imp < 0 && spesa(o) && o.k > fineC - 12).forEach(o => { t[o.pad] = (t[o.pad] || 0) - o.imp; });
    U.cat = 'P:' + (Object.keys(t).sort((a, b) => t[b] - t[a])[0] || lista[0]);
  }
  const selCat = el('select', { class: 'sel', 'aria-label': 'Categoria' }, lista.map(p => el('optgroup', { label: p },
    el('option', { value: 'P:' + p }, 'Tutta ' + p), [...padri[p]].sort().map(f => el('option', { value: 'F:' + f }, f)))));
  selCat.value = U.cat; selCat.onchange = () => { U.cat = selCat.value; renderAn(); };
  fill($('anFiltri'), [selCat, selPeriodo('perCat', [24, 12])]);
  const per = U.perCat, anno = per[0] !== 'u';
  const [tipo, nome] = [U.cat.slice(0, 1), U.cat.slice(2)];
  const mine = ops.filter(o => tipo === 'P' ? o.pad === nome : o.fig === nome);
  const entrata = mine.reduce((t, o) => t + o.imp, 0) > 0;
  const M = {}; mine.forEach(o => { M[o.k] = (M[o.k] || 0) + (entrata ? o.imp : -o.imp); });
  const v = k => Math.round((M[k] || 0) * 100) / 100;
  const mesi = mesiPeriodo(per);
  const serie = mesi.map(v), prima = mesi.map(k => v(k - 12));
  const mobile = mesi.map(k => Math.round((v(k) + v(k - 1) + v(k - 2)) / 3 * 100) / 100);
  const tot = serie.reduce((t, x) => t + x, 0), totPrima = prima.reduce((t, x) => t + x, 0);
  const ult = mesi[mesi.length - 1];
  const col = entrata ? css('--in') : css('--s2');
  const np = nomePeriodo(per);
  fill($('anBody'), [
    el('div', { class: 'kpis' },
      kpi('Media mensile', eur0(tot / mesi.length), np, entrata ? 'var(--in)' : 'var(--s2)'),
      kpi('Totale', eur0(tot), totPrima ? pct((tot - totPrima) / totPrima * 100, 0) + ' rispetto agli stessi mesi un anno prima' : np),
      kpi(MESI_LUNGHI[ult % 12] + ' ' + Math.floor(ult / 12), eur0(v(ult)), 'ultimo mese del periodo'),
      kpi('Un anno prima', eur0(v(ult - 12)), v(ult - 12) ? pct((v(ult) - v(ult - 12)) / v(ult - 12) * 100, 0) + ' di variazione' : MESI_LUNGHI[ult % 12] + ' ' + (Math.floor(ult / 12) - 1))),
    el('div', { class: 'an-grid' },
      card('', el('p', { class: 'ct' }, (tipo === 'P' ? 'Categoria ' : 'Sottocategoria ') + nome),
        el('p', { class: 'cs' }, (entrata ? 'Entrate' : 'Uscite') + ' · ' + np + ', con la media degli ultimi 3 mesi' + (anno ? ' e lo stesso mese dell\'anno prima' : '')),
        legenda([{ t: entrata ? 'Entrate del mese' : 'Uscite del mese', col: entrata ? 'var(--in)' : 'var(--s2)', bar: 1 }, { t: 'Media 3 mesi', col: 'var(--giallo)' }]
          .concat(anno ? [{ t: String(Number(per) - 1), col: 'var(--muto)', dash: 1 }] : [])), chartBox('anCat')),
      card('', el('p', { class: 'ct' }, 'Confronto con l\'anno prima'), el('div', { class: 'tbl-wrap' }, el('table', { class: 'tbl' },
        el('thead', null, el('tr', null, ['Mese', 'Importo', 'Anno prima', 'Differenza'].map(h => el('th', null, h)))),
        el('tbody', null, mesi.slice().reverse().map(k => { const a = v(k), b = v(k - 12);
          return el('tr', null, el('td', null, MESI_LUNGHI[k % 12] + ' ' + Math.floor(k / 12)), el('td', null, eur(a)), el('td', null, eur(b)), el('td', null, (a || b) ? signed(a - b) : '—')); }))))))
  ]);
  makeChart('anCat', { type: 'bar', data: { labels: mesi.map(k => anno ? MESI[k % 12] : etichettaMese(k)), datasets: [
    Object.assign({ label: entrata ? 'Entrate' : 'Uscite', data: serie, backgroundColor: col, order: 2 }, barOpts),
    lineDs('Media 3 mesi', mobile, css('--giallo'), { order: 1 }),
    anno ? lineDs(String(Number(per) - 1), prima, css('--muto'), { order: 0, borderDash: [5, 4] }) : null].filter(Boolean) }, options: optsIndex({ beginAtZero: true }) });
}

/* 6 ─ Anno su anno (cumulato) ─────────────────────────────────────── */
function anYoY() {
  const U = S.anUi, ops = anOps(), oggi = anOggi(), anni = anniDati();
  if (!U.yA || anni.indexOf(Number(U.yA)) < 0) U.yA = String(anni[0] || oggi.y);
  if (!U.yB || anni.indexOf(Number(U.yB)) < 0 || U.yB === U.yA) U.yB = String(anni.find(y => y !== Number(U.yA)) || Number(U.yA) - 1);
  const opz = anni.map(y => [String(y), String(y)]);
  fill($('anFiltri'), [
    segEl([['uscite', 'Uscite'], ['entrate', 'Entrate'], ['risparmio', 'Risparmio']], U.metrica, x => { U.metrica = x; renderAn(); }),
    sel('anYA', opz, U.yA, x => { U.yA = x; if (U.yB === x) U.yB = U.yA === String(anni[0]) ? String(anni[1] || '') : String(anni[0]); renderAn(); }, 'Anno'),
    el('span', { class: 'hint' }, 'contro'),
    sel('anYB', opz, U.yB, x => { U.yB = x; renderAn(); }, 'Anno di confronto')
  ]);
  const yA = Number(U.yA), yB = Number(U.yB);
  const inCorso = yA === oggi.y; // anno in corso: confronto alla stessa data
  const mFine = inCorso ? oggi.m - 1 : 11;
  const valore = o => U.metrica === 'uscite' ? (o.imp < 0 ? -o.imp : 0) : U.metrica === 'entrate' ? (o.imp > 0 ? o.imp : 0) : o.imp;
  const taglio = o => !(o.m - 1 > mFine || (o.m - 1 === mFine && inCorso && o.g > oggi.g));
  const mens = (y, cut) => { const a = Array(12).fill(0); ops.filter(o => o.y === y && spesa(o) && (!cut || taglio(o))).forEach(o => { a[o.m - 1] += valore(o); }); return a; };
  const cum = a => a.reduce((r, x, i) => (r.push((r[i - 1] || 0) + x), r), []).map(x => Math.round(x * 100) / 100);
  const cA = cum(mens(yA)), cBdata = cum(mens(yB, true)), cB = cum(mens(yB));
  const totA = cA[mFine], totB = cBdata[mFine], d = totA - totB;
  const nome = { uscite: 'Uscite', entrate: 'Entrate', risparmio: 'Risparmio' }[U.metrica];
  const buono = U.metrica === 'uscite' ? d < 0 : d > 0;
  const periodo = inCorso ? 'dal 1 gennaio al ' + oggi.g + ' ' + MESI_LUNGHI[mFine].toLowerCase() : 'tutto l\'anno';
  const cosa = U.metrica === 'uscite' ? (d < 0 ? 'spesi in meno' : 'spesi in più') : U.metrica === 'entrate' ? (d > 0 ? 'entrati in più' : 'entrati in meno') : (d > 0 ? 'risparmiati in più' : 'risparmiati in meno');
  fill($('anBody'), [
    // 09/12/2026: in cima il risultato in una frase, come nella tavola H-AnnoSuAnno
    totB || totA ? el('section', { class: 'tessera an-eroe' }, el('span', { class: 'an-eroe__segno an-eroe__segno--' + (buono ? 'buono' : 'cattivo') }, d >= 0 ? '▲' : '▼'),
      el('div', null, el('div', { class: 'voce__sotto' }, (inCorso ? 'Al ' + oggi.g + ' ' + MESI_LUNGHI[mFine].toLowerCase() : 'Nel ' + yA) + ', rispetto al ' + yB),
        el('div', { class: 'cifra cifra--grande' }, (d > 0 ? '+' : d < 0 ? '−' : '') + eur0(Math.abs(d))),
        el('div', { class: buono ? 't-verde' : 't-arancio', style: 'font-size:13px;font-weight:800' }, cosa + (totB ? ' · ' + pct(d / Math.abs(totB) * 100, 1) : '')))) : null,
    el('div', { class: 'kpis' },
      kpi(nome + ' ' + yA, eur0(totA), periodo, 'var(--s1)'),
      kpi(nome + ' ' + yB, eur0(totB), inCorso ? 'stesso periodo, stessa data' : 'tutto l\'anno', 'var(--cmpB)'),
      kpi('Differenza', signed(d), totB ? pct(d / Math.abs(totB) * 100, 1) + (buono ? ' · meglio del ' : ' · peggio del ') + yB : ''),
      kpi(nome + ' ' + yB + ' intero', eur0(cB[11]), 'tutto l\'anno')),
    el('div', { class: 'an-grid' },
      card('', el('p', { class: 'ct' }, nome + ' cumulate dall\'inizio dell\'anno'), el('p', { class: 'cs' }, yA + ' contro ' + yB + ' · ' + notaEscluse()),
        legenda([{ t: String(yA), col: 'var(--verde)' }, { t: String(yB), col: 'var(--muto)', dash: 1 }]), chartBox('anYoy', true)),
      card('', el('p', { class: 'ct' }, 'Mese per mese'), el('div', { class: 'tbl-wrap' }, el('table', { class: 'tbl' },
        el('thead', null, el('tr', null, ['Mese', String(yA), String(yB), 'Differenza'].map(h => el('th', null, h)))),
        el('tbody', null, MESI_LUNGHI.map((nm, i) => { const a = i <= mFine ? cA[i] - (cA[i - 1] || 0) : null, b = cB[i] - (cB[i - 1] || 0);
          return el('tr', null, el('td', null, nm), el('td', null, a === null ? '—' : eur(a)), el('td', null, eur(b)), el('td', null, a === null ? '—' : signed(a - b))); }))))))
  ]);
  makeChart('anYoy', { type: 'line', data: { labels: MESI, datasets: [
    lineDs(String(yA), cA.map((x, i) => i <= mFine ? x : null), css('--verde'), { pointRadius: 2 }),
    lineDs(String(yB), cB, css('--muto'), { borderDash: [5, 4] })] }, options: optsIndex() });
}

/* 7 ─ Stagionalità ────────────────────────────────────────────────── */
function anStagionalita() {
  const U = S.anUi, ops = anOps(), fineC = anMeseCompleto(), anni = anniDati();
  if (U.metrica === 'risparmio') U.metrica = 'uscite';
  if (!U.stagAnno || anni.indexOf(Number(U.stagAnno)) < 0) U.stagAnno = String(anni[0]);
  const yC = Number(U.stagAnno);
  if (!U.stagMedia) U.stagMedia = anni.filter(y => y !== yC);
  const media_ = U.stagMedia.filter(y => anni.indexOf(y) >= 0);
  const usc = U.metrica === 'uscite';
  fill($('anFiltri'), [
    segEl([['uscite', 'Uscite'], ['entrate', 'Entrate']], U.metrica, x => { U.metrica = x; renderAn(); }),
    el('span', { class: 'hint' }, 'Anno evidenziato'),
    sel('anStagA', anni.map(y => [String(y), String(y)]), U.stagAnno, x => { U.stagAnno = x; renderAn(); }, 'Anno evidenziato'),
    el('span', { class: 'hint' }, 'Media di'),
    el('div', { class: 'chips' }, anni.slice().sort().map(y => chip(String(y), media_.indexOf(y) >= 0, () => {
      U.stagMedia = media_.indexOf(y) >= 0 ? media_.filter(x => x !== y) : media_.concat(y); renderAn(); })))
  ]);
  const per = {}; // anno -> [12], solo mesi completi
  ops.filter(o => o.k <= fineC && spesa(o) && (usc ? o.imp < 0 : o.imp > 0)).forEach(o => { (per[o.y] = per[o.y] || Array(12).fill(0))[o.m - 1] += Math.abs(o.imp); });
  const media = Array.from({ length: 12 }, (_, i) => { const v = media_.map(y => (per[y] || [])[i] || 0).filter(x => x > 0); return v.length ? Math.round(v.reduce((t, x) => t + x, 0) / v.length * 100) / 100 : null; });
  const ultimoA = Math.min(11, fineC - mk(yC, 1));
  const corr = (per[yC] || Array(12).fill(0)).map((x, i) => i <= ultimoA ? Math.round(x * 100) / 100 : null);
  const valide = media.map((v, i) => [v, i]).filter(x => x[0] !== null).sort((a, b) => b[0] - a[0]);
  const max = valide[0], min = valide[valide.length - 1];
  const mm = valide.length ? valide.reduce((t, x) => t + x[0], 0) / valide.length : 0;
  const totA = corr.reduce((t, x) => t + (x || 0), 0), nA = corr.filter(x => x !== null).length || 1;
  const nomeMedia = media_.length ? media_.slice().sort().join(', ') : 'nessun anno';
  fill($('anBody'), [
    media_.length ? null : el('section', { class: 'tessera inv-avviso', style: 'margin-bottom:12px' }, el('span', { class: 'distintivo distintivo--grande distintivo--giallo' }, '!'),
      el('div', null, 'Nessun anno nella media: scegli almeno un anno in "Media di". La stagionalità diventa utile da quando hai un anno intero di dati.')),
    el('div', { class: 'kpis' },
      kpi('Mese più ' + (usc ? 'caro' : 'ricco'), max ? MESI_LUNGHI[max[1]] : '—', max ? 'in media ' + eur0(max[0]) : ''),
      kpi('Mese più ' + (usc ? 'leggero' : 'povero'), min ? MESI_LUNGHI[min[1]] : '—', min ? 'in media ' + eur0(min[0]) : ''),
      kpi('Media mensile', eur0(mm), 'anni ' + nomeMedia, usc ? 'var(--s2)' : 'var(--in)'),
      kpi('Media ' + yC, eur0(totA / nA), (mm ? pct((totA / nA - mm) / mm * 100, 0) + ' rispetto alla media' : '') , 'var(--s1)')),
    el('div', { class: 'an-grid' },
      card('', el('p', { class: 'ct' }, (usc ? 'Uscite' : 'Entrate') + ' medie per mese dell\'anno'),
        el('p', { class: 'cs' }, 'Media degli anni ' + nomeMedia + ', con il ' + yC + ' sovrapposto · solo mesi completi · ' + notaEscluse()),
        legenda([{ t: 'Media ' + nomeMedia, col: usc ? 'var(--s2)' : 'var(--in)', bar: 1 }, { t: String(yC), col: 'var(--testo)' }]), chartBox('anStag')))
  ]);
  makeChart('anStag', { type: 'bar', data: { labels: MESI, datasets: [
    Object.assign({ label: 'Media', data: media, backgroundColor: usc ? css('--s2') : css('--in'), order: 2 }, barOpts),
    lineDs(String(yC), corr, css('--testo'), { order: 1, pointRadius: 3 })] }, options: optsIndex({ beginAtZero: true }) });
}

/* 8 ─ Tasso di risparmio ──────────────────────────────────────────── */
function anTasso() {
  fill($('anFiltri'), [selPeriodo('perTasso', [24, 12])]);
  const ops = anOps(), per = S.anUi.perTasso;
  const E = {}, Us = {};
  ops.filter(spesa).forEach(o => { if (o.imp > 0) E[o.k] = (E[o.k] || 0) + o.imp; else Us[o.k] = (Us[o.k] || 0) - o.imp; });
  const mesi = mesiPeriodo(per), fine = mesi[mesi.length - 1], anno = per[0] !== 'u';
  const tasso = k => (E[k] ? (E[k] - (Us[k] || 0)) / E[k] * 100 : null);
  const finestra = (k, n) => { let e = 0, u = 0; for (let j = k - n + 1; j <= k; j++) { e += E[j] || 0; u += Us[j] || 0; } return e ? (e - u) / e * 100 : null; };
  const r1 = x => x === null ? null : Math.round(x * 10) / 10;
  const mensile = mesi.map(k => r1(tasso(k))), m12 = mesi.map(k => r1(finestra(k, 12)));
  const valid = mesi.map((k, i) => [mensile[i], k]).filter(x => x[0] !== null);
  const best = valid.slice().sort((a, b) => b[0] - a[0])[0], worst = valid.slice().sort((a, b) => a[0] - b[0])[0];
  const fmtP = x => x === null || x === undefined ? '—' : x.toLocaleString('it-IT', { maximumFractionDigits: 1 }) + '%';
  fill($('anBody'), [
    el('div', { class: 'kpis' },
      kpi(anno ? 'Anno ' + per : etichettaMese(fine), anno ? fmtP(r1(finestra(fine, mesi.length))) : fmtP(mensile[mensile.length - 1]), anno ? 'risparmio sulle entrate dell\'anno' : 'ultimo mese completo'),
      kpi('Ultimi 12 mesi', fmtP(m12[m12.length - 1]), 'risparmio sulle entrate', 'var(--s1)'),
      kpi('Mese migliore', best ? fmtP(best[0]) : '—', best ? MESI_LUNGHI[best[1] % 12] + ' ' + Math.floor(best[1] / 12) : ''),
      kpi('Mese peggiore', worst ? fmtP(worst[0]) : '—', worst ? MESI_LUNGHI[worst[1] % 12] + ' ' + Math.floor(worst[1] / 12) : '')),
    el('div', { class: 'an-grid' },
      card('', el('p', { class: 'ct' }, 'Tasso di risparmio'), el('p', { class: 'cs' }, '(Entrate − uscite) / entrate · ' + nomePeriodo(per) + ' · la linea è calcolata sempre sui 12 mesi precedenti · ' + notaEscluse()),
        legenda([{ t: 'Mese (verde se risparmi, arancione se no)', col: 'var(--in)', bar: 1 }, { t: 'Media 12 mesi', col: 'var(--giallo)' }]), chartBox('anTasso')))
  ]);
  makeChart('anTasso', { type: 'bar', data: { labels: mesi.map(k => anno ? MESI[k % 12] : etichettaMese(k)), datasets: [
    Object.assign({ label: 'Mese', data: mensile, backgroundColor: mensile.map(v => v !== null && v < 0 ? css('--s2') : css('--in')), order: 2 }, barOpts),
    lineDs('Media 12 mesi', m12, css('--giallo'), { order: 1 })] },
    options: { interaction: { mode: 'index', intersect: false }, scales: { x: xCat(), y: { grid: { color: css('--grid'), drawTicks: false }, border: { display: false },
      ticks: { padding: 8, maxTicksLimit: 6, callback: v => v + '%' }, ...assePulito(v => Math.round(v * 10) / 10 + '%', 10) } },
      plugins: { tooltip: { callbacks: { label: c => ' ' + c.dataset.label + ': ' + fmtP(c.parsed.y) } } } } });
}

/* 9 ─ Budget ──────────────────────────────────────────────────────── */
function anBudget() {
  const U = S.anUi, ops = anOps(), oggi = anOggi(), bud = S.an.imp.budget || {};
  const mesiSel = Array.from({ length: 12 }, (_, i) => oggi.k - i);
  if (!U.mese || mesiSel.indexOf(Number(U.mese)) < 0) U.mese = String(oggi.k);
  fill($('anFiltri'), [sel('anMese', mesiSel.map(k => [String(k), MESI_LUNGHI[k % 12] + ' ' + Math.floor(k / 12)]), U.mese, x => { U.mese = x; renderAn(); }, 'Mese'),
    el('button', { type: 'button', class: 'tasto-testo t-verde', onclick: () => { U.budMod = !U.budMod; renderAn(); } }, U.budMod ? 'Fatto' : 'Modifica')]);
  const k = Number(U.mese);
  const usc = ops.filter(o => o.imp < 0 && spesa(o));
  const speso = {}, media6 = {};
  usc.filter(o => o.k === k).forEach(o => { speso[o.pad] = (speso[o.pad] || 0) - o.imp; });
  usc.filter(o => o.k < k && o.k >= k - 6).forEach(o => { media6[o.pad] = (media6[o.pad] || 0) - o.imp / 6; });
  const padri = [...new Set(Object.keys(bud).concat(Object.keys(speso), Object.keys(media6)))].filter(p => !escluse().has(p))
    .sort((a, b) => (bud[b] !== undefined) - (bud[a] !== undefined) || (speso[b] || 0) - (speso[a] || 0));
  const conB = padri.filter(p => bud[p] !== undefined);
  const totB = conB.reduce((t, p) => t + bud[p], 0), totS = conB.reduce((t, p) => t + (speso[p] || 0), 0);
  const oltre = conB.filter(p => (speso[p] || 0) > bud[p]).length;
  const giorniMese = new Date(Math.floor(k / 12), k % 12 + 1, 0).getDate();
  const corrente = k === oggi.k;
  if (U.budProp) { budgetProposti(padri, bud, media6); return; }
  fill($('anBody'), [
    el('div', { class: 'kpis' },
      kpi('Budget del mese', eur0(totB), conB.length + (conB.length === 1 ? ' categoria' : ' categorie') + ' con budget'),
      kpi('Speso', eur0(totS), 'nelle categorie con budget', 'var(--s2)'),
      kpi('Rimane', signed(totB - totS), corrente ? 'giorno ' + oggi.g + ' di ' + giorniMese : MESI_LUNGHI[k % 12]),
      kpi('Oltre il budget', String(oltre), oltre ? '⚠ da tenere d\'occhio' : 'nessuna categoria')),
    // 09/12/2026: una tessera per categoria (tavola H-Budget); "Modifica" mostra i campi per cambiare i tetti
    ...padri.filter(p => bud[p] !== undefined || U.budMod).map(p => {
      const b = bud[p], sp = speso[p] || 0, has = b !== undefined;
      const perc = has && b > 0 ? sp / b * 100 : 0, oltre = has && sp > b;
      const k = window.Icone && Icone.chiaveCategoria(p);
      let inp = null;
      if (U.budMod) {
        const prop = Math.round((media6[p] || 0) / 10) * 10;
        inp = el('input', { class: 'input', inputmode: 'decimal', placeholder: prop ? 'proposta ' + prop + ' €' : 'budget €', value: has ? String(b).replace('.', ',') : '', 'aria-label': 'Budget ' + p, style: 'margin-top:8px' });
        inp.onchange = async () => {
          const t = inp.value.trim(), n = t === '' ? '' : parseNum(t);
          if (t !== '' && !(n >= 0)) { toast('Importo non valido', true); return; }
          if ((t === '' && !has) || (has && n === b)) return;
          try { await anSalva('budget', p, n); toast(t === '' ? 'Budget di ' + p + ' tolto' : 'Budget di ' + p + ' salvato'); renderAn(); }
          catch (e) { toast('Errore: ' + e.message, true); }
        };
        inp.onkeydown = e => { if (e.key === 'Enter') inp.blur(); };
      }
      return el('section', { class: 'tessera' }, el('div', { class: 'fila', style: 'flex-wrap:nowrap;gap:12px;align-items:flex-start' },
        k ? svgIco(Icone.categoria(k, 30)) : null,
        el('div', { style: 'flex:1;min-width:0' },
          el('div', { class: 'fila', style: 'justify-content:space-between;flex-wrap:nowrap' }, el('span', { class: 'voce__titolo', style: 'font-size:14.5px;font-weight:900' }, p),
            el('span', { style: 'font-size:14px;font-weight:900' + (oltre ? ';color:var(--rosso-testo)' : '') }, has ? Math.round(sp) + ' / ' + Math.round(b) + ' €' : eur0(sp))),
          has ? el('div', { class: 'barra barra--' + (perc > 100 ? 'rosso' : perc >= 80 ? 'giallo' : 'verde'), style: 'margin:7px 0 5px;height:10px' }, barraSpan(perc)) : null,
          el('div', { class: 'fila', style: 'justify-content:space-between;font-size:11.5px;font-weight:700;color:var(--muto)' },
            el('span', null, 'media 6 mesi ' + eur0(media6[p] || 0)), el('span', null, !has ? 'nessun budget' : oltre ? 'oltre di ' + eur0(sp - b) : 'restano ' + eur0(b - sp))),
          inp)));
    }),
    (() => {
      const senza = padri.filter(p => bud[p] === undefined && (media6[p] || speso[p]));
      if (U.budMod || !senza.length) return null;
      return el('section', { class: 'tessera budget-nuovo' }, el('div', { class: 'fila', style: 'flex-wrap:nowrap;gap:12px' },
        window.Icone ? svgIco(Icone.strumento('budget', 30)) : null,
        el('div', { style: 'flex:1;min-width:0' }, el('div', { style: 'font-size:14px;font-weight:900' }, 'Imposta un tetto'),
          el('div', { class: 'voce__sotto' }, senza.slice(0, 3).join(', ') + (senza.length > 3 ? ' e altre ' + (senza.length - 3) : '') + (senza.length === 1 ? ' non ha' : ' non hanno') + ' ancora un budget')),
        el('button', { type: 'button', class: 'bottone-piccolo', onclick: () => { U.budProp = { sconto: 5, val: {} }; renderAn(); } }, 'Proponi')));
    })(),
    el('div', { class: 'mov-nota' }, U.budMod ? 'Scrivi un tetto e premi Invio, lascia vuoto per toglierlo. La proposta è la media degli ultimi 6 mesi.' : 'Quando salvi un\'uscita ti avviso all\'80% e quando superi il tetto.'),
    el('p', { class: 'note' }, notaEscluse())
  ]);
}

/* 11 ─ Spese per il 730 (09/12/2026) ─────────────────────────────── */
// proposta iniziale delle sottocategorie detraibili; poi decide l'utente (store 'detraibili')
const DETRAIBILI_RE = /medic|farmac|sanit|salute|dentist|ottic|occhial|visit|esami|analisi clin|psicolog|fisioter|ospedal|veterinar|scuol|universit|asilo|mensa|libri di testo|\bsport|palestr|mutuo|interess|assicuraz|funeral|donazion|abbonamento (bus|treno|tram|metro|atm|trasport)/i;
function an730() {
  const U = S.anUi, ops = anOps();
  const anni = [...new Set(ops.map(o => o.y))].sort((a, b) => b - a);
  // di solito si prepara il 730 dell'anno prima
  if (!U.anno730 || anni.indexOf(Number(U.anno730)) < 0) U.anno730 = String(anni.indexOf(anOggi().y - 1) >= 0 ? anOggi().y - 1 : anni[0] || anOggi().y);
  fill($('anFiltri'), [sel('an730Anno', anni.map(a => [String(a), 'Anno ' + a]), U.anno730, x => { U.anno730 = x; renderAn(); }, 'Anno')]);
  const y = Number(U.anno730);
  const usc = ops.filter(o => o.y === y && o.imp < 0 && spesa(o)); // senza giroconti e categorie escluse (Investimenti…)
  const tot = {};
  usc.forEach(o => { tot[o.fig] = (tot[o.fig] || 0) - o.imp; });
  const scelte = store.get('detraibili', null);
  const det = new Set(scelte || Object.keys(tot).filter(f => DETRAIBILI_RE.test(f) || /salute|sanit|medic/i.test(padreOf[f] || '')));
  const cambia = f => { det.has(f) ? det.delete(f) : det.add(f); store.set('detraibili', [...det]); renderAn(); };
  const voci = Object.keys(tot).sort((a, b) => det.has(b) - det.has(a) || tot[b] - tot[a]);
  const sel730 = usc.filter(o => det.has(o.fig)).sort((a, b) => a.d.localeCompare(b.d));
  const somma = sel730.reduce((t, o) => t - o.imp, 0);
  fill($('anBody'), [
    el('div', { class: 'kpis' },
      kpi('Spese scelte', eur(somma), sel730.length + ' operazioni nel ' + y, 'var(--s2)'),
      kpi('Detrazione indicativa', eur0(somma * 0.19), '19% del totale, senza franchigie né tetti')),
    el('div', { class: 'an-grid' },
      card('', el('p', { class: 'ct' }, 'Sottocategorie'),
        el('p', { class: 'cs' }, 'Tocca una sottocategoria per includerla o toglierla. Le uscite dell\'anno, dalla più alta.'),
        voci.length ? el('div', { class: 'chips' }, voci.map(f => chip(f + ' · ' + eur0(tot[f]), det.has(f), () => cambia(f)))) : el('div', { class: 'note' }, 'Nessuna uscita nel ' + y + '.')),
      card('', el('p', { class: 'ct' }, 'Operazioni incluse'),
        sel730.length ? [
          el('div', { class: 'tbl-wrap' }, el('table', { class: 'tbl' },
            el('thead', null, el('tr', null, el('th', null, 'Data'), el('th', null, 'Sottocategoria'), el('th', null, 'Descrizione'), el('th', { class: 'num' }, 'Importo'))),
            el('tbody', null, sel730.map(o => el('tr', null, el('td', null, fmtD(o.d)), el('td', null, o.fig), el('td', null, o.desc || ''), el('td', { class: 'num' }, eur(-o.imp)))))))
        ] : el('div', { class: 'note' }, 'Nessuna operazione scelta.'))),
    sel730.length ? el('button', { class: 'bottone', type: 'button', style: 'margin-top:12px', onclick: () => esportaCsv(sel730, 'spese-730-' + y) }, 'Esporta CSV per il commercialista') : null,
    el('p', { class: 'note' }, 'Cifre indicative: la detrazione vera dipende dalle regole di ogni voce (per esempio la franchigia di 129,11 € sulle spese sanitarie e i tetti per scuola e sport) e dai pagamenti tracciabili. Controlla sempre con il CAF o con il commercialista.')
  ]);
}

/* 10 ─ Proiezione del mese ────────────────────────────────────────── */
// 09/12/2026: il calcolo della proiezione serve anche alla Home
function calcolaProiezione() {
  const ops = anOps(), oggi = anOggi();
  const usc = ops.filter(o => o.imp < 0 && spesa(o));
  const giorniMese = new Date(oggi.y, oggi.m, 0).getDate();
  const perGiorno = (k, n) => { const a = Array(n).fill(0); usc.filter(o => o.k === k).forEach(o => { a[Math.min(o.g, n) - 1] -= o.imp; }); return a; };
  const cumula = a => a.reduce((r, x, i) => (r.push((r[i - 1] || 0) + x), r), []);
  const questo = cumula(perGiorno(oggi.k, giorniMese));
  const prec = Array.from({ length: 6 }, (_, i) => oggi.k - 1 - i).filter(k => usc.some(o => o.k === k));
  const curve = prec.map(k => { const n = new Date(Math.floor(k / 12), k % 12 + 1, 0).getDate(); const c = cumula(perGiorno(k, n)); return Array.from({ length: giorniMese }, (_, i) => c[Math.min(i, n - 1)]); });
  const media = Array.from({ length: giorniMese }, (_, i) => curve.length ? curve.reduce((t, c) => t + c[i], 0) / curve.length : 0);
  const finora = questo[oggi.g - 1], mediaOggi = media[oggi.g - 1];
  const proiezione = curve.length ? finora + Math.max(0, media[giorniMese - 1] - mediaOggi) : finora / oggi.g * giorniMese;
  return { oggi, giorniMese, finora, proiezione, mediaFine: media[giorniMese - 1], mesiMedia: prec.length };
}
function anProiezione() {
  const ops = anOps(), oggi = anOggi();
  const usc = ops.filter(o => o.imp < 0 && spesa(o));
  const giorniMese = new Date(oggi.y, oggi.m, 0).getDate();
  const r2 = x => Math.round(x * 100) / 100;
  const perGiorno = (k, n) => { const a = Array(n).fill(0); usc.filter(o => o.k === k).forEach(o => { a[Math.min(o.g, n) - 1] -= o.imp; }); return a; };
  const cumula = a => a.reduce((r, x, i) => (r.push((r[i - 1] || 0) + x), r), []);
  const giornoQ = perGiorno(oggi.k, giorniMese), questo = cumula(giornoQ);
  const prec = Array.from({ length: 6 }, (_, i) => oggi.k - 1 - i).filter(k => usc.some(o => o.k === k));
  const curve = prec.map(k => { const n = new Date(Math.floor(k / 12), k % 12 + 1, 0).getDate(); const c = cumula(perGiorno(k, n)); return Array.from({ length: giorniMese }, (_, i) => c[Math.min(i, n - 1)]); });
  const media = Array.from({ length: giorniMese }, (_, i) => curve.length ? curve.reduce((t, c) => t + c[i], 0) / curve.length : 0);
  const finora = questo[oggi.g - 1], mediaOggi = media[oggi.g - 1], mediaFine = media[giorniMese - 1];
  // stima: dopo oggi si aggiunge quanto in media si spende in quei giorni (oppure il ritmo attuale se non ci sono mesi precedenti)
  const stima = Array.from({ length: giorniMese }, (_, i) => i < oggi.g - 1 ? null :
    curve.length ? finora + Math.max(0, media[i] - mediaOggi) : finora / oggi.g * (i + 1));
  const proiezione = stima[giorniMese - 1];
  const entrate = ops.filter(o => o.k === oggi.k && o.imp > 0 && spesa(o)).reduce((t, o) => t + o.imp, 0);
  const opsMese = usc.filter(o => o.k === oggi.k).sort((a, b) => b.d.localeCompare(a.d) || a.imp - b.imp);
  const nomeM = MESI_LUNGHI[oggi.m - 1];
  fill($('anBody'), [
    el('div', { class: 'kpis' },
      kpi('Speso finora', eur0(finora), nomeM + ' · giorno ' + oggi.g + ' di ' + giorniMese, 'var(--s1)'),
      kpi('Stima a fine mese', eur0(proiezione), curve.length ? 'speso finora + quanto spendi di solito nei giorni restanti' : 'al ritmo attuale'),
      kpi('Media mensile', eur0(mediaFine), prec.length ? 'ultimi ' + prec.length + ' mesi' : 'nessun mese precedente', 'var(--cmpB)'),
      kpi('Alla stessa data', mediaOggi ? pct((finora - mediaOggi) / mediaOggi * 100, 0) : '—', 'rispetto alla media al giorno ' + oggi.g)),
    finora === 0 ? el('div', { class: 'warn', style: 'margin-top:12px' }, 'Nessuna uscita registrata finora in ' + nomeM.toLowerCase() + ': la stima diventa utile man mano che inserisci o importi le operazioni del mese.') : null,
    el('div', { class: 'an-grid two' },
      card('span2', el('p', { class: 'ct' }, 'Uscite cumulate nel mese'), el('p', { class: 'cs' }, 'Reale fino a oggi, stima fino a fine mese, contro la media degli ultimi mesi · ' + notaEscluse()),
        legenda([{ t: 'Reale', col: 'var(--arancio)' }, { t: 'Stima', col: 'var(--arancio)', dash: 1 }, { t: 'Media mesi precedenti', col: 'var(--muto)', dash: 1 }]), chartBox('anProj', true),
        entrate ? el('p', { class: 'note' }, 'Entrate del mese finora: ' + eur0(entrate) + ' · risparmio stimato a fine mese: ' + signed(entrate - proiezione) + ' (se non arrivano altre entrate).') : null),
      card('', el('p', { class: 'ct' }, 'Dati reali: uscite di ' + nomeM.toLowerCase()),
        el('p', { class: 'cs' }, opsMese.length + (opsMese.length === 1 ? ' operazione' : ' operazioni') + ' · totale ' + eur(finora)),
        opsMese.length ? opsMese.map(o => el('div', { class: 'gc-item' }, el('div', { class: 'n' }, o.desc || o.fig), el('div', { class: 'v' }, eur(-o.imp)),
          el('div', { class: 'd' }, fmtD(o.d) + ' · ' + o.pad + ' › ' + o.fig + ' · ' + o.conto))) : el('div', { class: 'note' }, 'Nessuna uscita questo mese.')),
      card('', el('p', { class: 'ct' }, 'Dati della previsione: mesi usati per la media'),
        el('p', { class: 'cs' }, 'Per ogni mese: quanto avevi speso entro il giorno ' + oggi.g + ' e in tutto il mese. La stima aggiunge allo speso di oggi la differenza media (' + eur0(Math.max(0, mediaFine - mediaOggi)) + ').'),
        prec.length ? el('div', { class: 'tbl-wrap' }, el('table', { class: 'tbl' },
          el('thead', null, el('tr', null, ['Mese', 'Entro il ' + oggi.g, 'Tutto il mese', 'Resto del mese'].map(h => el('th', null, h)))),
          el('tbody', null, prec.map((k, i) => { const c = curve[i], a = c[oggi.g - 1], b = c[giorniMese - 1];
              return el('tr', null, el('td', null, MESI_LUNGHI[k % 12] + ' ' + Math.floor(k / 12)), el('td', null, eur(a)), el('td', null, eur(b)), el('td', null, eur(b - a))); }),
            el('tr', null, el('td', null, el('b', null, 'Media')), el('td', null, el('b', null, eur(mediaOggi))), el('td', null, el('b', null, eur(mediaFine))), el('td', null, el('b', null, eur(mediaFine - mediaOggi)))))))
          : el('div', { class: 'note' }, 'Nessun mese precedente: la stima usa il ritmo di spesa di questo mese.')),
      card('span2', el('p', { class: 'ct' }, 'Giorno per giorno'), el('div', { class: 'tbl-wrap' }, el('table', { class: 'tbl' },
        el('thead', null, el('tr', null, ['Giorno', 'Speso nel giorno', 'Reale cumulato', 'Stima cumulata', 'Media cumulata'].map(h => el('th', null, h)))),
        el('tbody', null, Array.from({ length: giorniMese }, (_, i) => el('tr', { style: i === oggi.g - 1 ? 'font-weight:700' : '' },
          el('td', null, (i + 1) + (i === oggi.g - 1 ? ' (oggi)' : '')),
          el('td', null, i < oggi.g ? eur(giornoQ[i]) : '—'),
          el('td', null, i < oggi.g ? eur(questo[i]) : '—'),
          el('td', null, stima[i] === null ? '—' : eur(stima[i])),
          el('td', null, eur(media[i])))))))))
  ]);
  makeChart('anProj', { type: 'line', data: { labels: Array.from({ length: giorniMese }, (_, i) => String(i + 1)), datasets: [
    lineDs('Reale', questo.map((x, i) => i < oggi.g ? r2(x) : null), css('--arancio'), { tension: 0, borderWidth: 3 }),
    lineDs('Stima', stima.map(x => x === null ? null : r2(x)), css('--arancio'), { borderDash: [3, 4], tension: 0 }),
    lineDs('Media mesi precedenti', media.map(r2), css('--muto'), { borderDash: [5, 4] })] },
    options: Object.assign(optsIndex({ beginAtZero: true }), { plugins: { tooltip: { callbacks: { title: it => 'Giorno ' + it[0].label, label: ttEur.callbacks.label } } } }) });
}

/* ======================= RENDIMENTO (08/12/2026) ======================= */
// Pagina del gruppo Investimenti: valore del portafoglio contro il versato, rendimento annuo (XIRR),
// guadagno per titolo, allocazione, confronto con MSCI World e patrimonio netto (saldi reali dei conti
// + investimenti). Dati: azione 'rendimento' (DB_Stock) + azione 'analisi' (operazioni e saldi iniziali).
const ISIN_BENCH = 'IE00B4L5Y983'; // iShares Core MSCI World (SWDA)
S.rend = store.get('rend', null);
S.rendUi = { range: 0 };
let rendLoading = false;

// 10/12/2026: Rendimento, Tasse e Piano usano gli stessi dati (azione 'rendimento')
function rendiInvestimenti() { const f = { st3: renderRend, st4: renderTasse, st5: renderPiano, st6: renderTitoli, st7: renderTitolo }[S.view]; if (f) f(); }
async function loadRend(force, manual) {
  if (S.rend) rendiInvestimenti(); else fill($('rendBody'), [sagome()]);
  if (rendLoading || (!force && S.rend && Date.now() - (S.rend.ts || 0) < 5 * 60e3 && S.an)) return;
  rendLoading = true; $('btnRefresh').classList.add('spin');
  try {
    const [r] = await Promise.all([api('rendimento'), caricaOperazioni(force)]);
    S.rend = { transazioni: r.transazioni, titoli: r.titoli, storico: r.storico, oggi: r.oggi, ts: Date.now() };
    store.set('rend', S.rend);
    rendiInvestimenti();
    if (manual) toast('Rendimento aggiornato');
  } catch (e) {
    toast((e instanceof NetError ? 'Sei offline: ' : 'Errore: ') + e.message, !(e instanceof NetError));
    if (!S.rend) fill($({ st4: 'tasseBody', st5: 'pianoBody', st6: 'titBody', st7: 'titoloBody' }[S.view] || 'rendBody'), [el('div', { class: 'card note' }, /sconosciuta/i.test(e.message) ? 'Aggiorna Code.gs per vedere il rendimento.' : 'Rendimento non disponibile: ' + e.message)]);
  } finally { rendLoading = false; $('btnRefresh').classList.remove('spin'); }
}

/* --- calcoli --- */
const ultimoGiorno = k => { const y = Math.floor(k / 12), m = k % 12; return iso(new Date(y, m + 1, 0)); };
const kDi = d => Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7)) - 1;
/** Prezzo di un titolo a una data: ultimo prezzo storicizzato (ST03) fino a quella data; se manca,
 *  l'ultimo prezzo d'acquisto fino a quella data (es. SpaceX, che non ha storico); se è oggi, il prezzo live. */
function prezzoAl(isin, d, live) {
  const R = S.rend;
  if (live && R.titoli[isin] && R.titoli[isin].prezzoLive) return R.titoli[isin].prezzoLive;
  const st = R.storico[isin] || [];
  let p = null;
  for (let i = 0; i < st.length && st[i][0] <= d; i++) p = st[i][1];
  if (p !== null) return p;
  R.transazioni.forEach(t => { if (t[1] === isin && t[0] <= d && t[4]) p = t[4]; });
  if (p !== null) return p;
  if (st.length) return st[0][1]; // prima data utile dopo
  const t = R.transazioni.find(x => x[1] === isin && x[4]);
  return t ? t[4] : null;
}
/** Rendimento annuo con i versamenti nelle loro date (XIRR). flussi: [{d, v}] con v<0 versato, v>0 incassato/valore. */
function xirr(flussi) {
  if (flussi.length < 2 || !flussi.some(f => f.v < 0) || !flussi.some(f => f.v > 0)) return null;
  const t0 = Date.parse(flussi[0].d);
  const anni = flussi.map(f => (Date.parse(f.d) - t0) / (365.25 * 864e5));
  if (anni[anni.length - 1] < 1 / 365) return null;
  const npv = r => flussi.reduce((s, f, i) => s + f.v / Math.pow(1 + r, anni[i]), 0);
  let lo = -0.99, hi = 10, flo = npv(lo), fhi = npv(hi);
  if (flo * fhi > 0) return null;
  for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2, fm = npv(mid); if (Math.abs(fm) < 1e-7) return mid; if (flo * fm < 0) { hi = mid; } else { lo = mid; flo = fm; } }
  return (lo + hi) / 2;
}
function calcolaRend() {
  const R = S.rend, oggi = R.oggi, kOggi = kDi(oggi);
  const tr = R.transazioni.slice().sort((a, b) => a[0] < b[0] ? -1 : 1);
  // posizioni per titolo (costo medio)
  const pos = {};
  let versato = 0, commissioni = 0;
  const vendite = []; // 10/12/2026: ogni vendita con la sua plusvalenza (per realizzato/latente e per la pagina Tasse)
  tr.forEach(([d, isin, seg, q, p, c]) => {
    const o = pos[isin] || (pos[isin] = { isin, qta: 0, costo: 0, flussi: [], realizzato: 0 });
    const importo = q * p;
    commissioni += c;
    if (seg > 0) { o.qta += q; o.costo += importo + c; o.flussi.push({ d, v: -(importo + c) }); versato += importo + c; }
    else {
      const pm = o.qta ? o.costo / o.qta : 0, plus = importo - c - pm * q;
      vendite.push({ d, isin, qta: q, prezzo: p, comm: c, pmc: pm, incasso: importo - c, plus });
      o.realizzato += plus; o.qta -= q; o.costo -= pm * q; o.flussi.push({ d, v: importo - c }); versato -= importo - c;
    }
  });
  const titoli = Object.values(pos).map(o => {
    const a = R.titoli[o.isin] || {};
    const prezzo = prezzoAl(o.isin, oggi, true), live = !!a.prezzoLive;
    const valore = o.qta > 1e-9 ? o.qta * prezzo : 0;
    const g = valore - o.costo + o.realizzato;
    return Object.assign(o, { nome: a.nome || o.isin, simbolo: a.simbolo || '', tipologia: a.tipologia || '—', area: a.area || '—', settore: a.settore || '—',
      prezzo, live, valore, pmc: o.qta > 1e-9 ? o.costo / o.qta : null, guadagno: g, perc: o.costo > 0 ? g / o.costo * 100 : null,
      xirr: xirr(o.flussi.concat(valore > 0 ? [{ d: oggi, v: valore }] : [])), haStorico: !!(R.storico[o.isin] || []).length });
  }).sort((a, b) => b.valore - a.valore);
  const valore = titoli.reduce((s, t) => s + t.valore, 0);
  const realizzato = titoli.reduce((s, t) => s + t.realizzato, 0);
  const latente = titoli.reduce((s, t) => s + (t.qta > 1e-9 ? t.valore - t.costo : 0), 0);
  vendite.forEach(v => { const t = pos[v.isin]; v.nome = t.nome; v.simbolo = t.simbolo; v.tipologia = t.tipologia; });
  const flussiTot = tr.map(([d, , seg, q, p, c]) => ({ d, v: seg > 0 ? -(q * p + c) : q * p - c })).concat([{ d: oggi, v: valore }]);
  // serie mensili: valore, versato, MSCI World, liquidità, patrimonio netto
  const kIni = tr.length ? kDi(tr[0][0]) : kOggi;
  const mesi = []; for (let k = kIni; k <= kOggi; k++) mesi.push(k);
  let quoteBench = 0, i = 0, cum = 0;
  const qta = {};
  const serie = mesi.map(k => {
    const fine = k === kOggi ? oggi : ultimoGiorno(k);
    while (i < tr.length && tr[i][0] <= fine) {
      const [d, isin, seg, q, p, c] = tr[i];
      qta[isin] = (qta[isin] || 0) + seg * q;
      const cassa = seg > 0 ? q * p + c : -(q * p - c);
      cum += cassa;
      const pb = prezzoAl(ISIN_BENCH, d, false);
      if (pb) quoteBench += cassa / pb;
      i++;
    }
    const live = k === kOggi;
    const val = Object.keys(qta).reduce((s, isin) => s + (qta[isin] > 1e-9 ? qta[isin] * (prezzoAl(isin, fine, live) || 0) : 0), 0);
    const pb = prezzoAl(ISIN_BENCH, fine, live);
    return { k, valore: val, versato: cum, bench: pb ? quoteBench * pb : null };
  });
  // liquidità reale: saldi iniziali + movimenti di tutti i conti
  const an = S.an, saldiIni = (an && an.imp && an.imp.saldo_iniziale) || {};
  const contiSenzaSaldo = an ? an.conti.filter(c => saldiIni[c] === undefined) : [];
  if (an) {
    const ini = an.conti.reduce((s, c) => s + (Number(saldiIni[c]) || 0), 0);
    const perMese = {}; let primaK = null;
    an.ops.forEach(o => { const k = kDi(o[0]); perMese[k] = (perMese[k] || 0) + o[2]; if (primaK === null || k < primaK) primaK = k; });
    let liq = ini;
    if (primaK !== null) for (let k = primaK; k < kIni; k++) liq += perMese[k] || 0;
    serie.forEach(x => { liq += perMese[x.k] || 0; x.liq = liq; x.netto = liq + x.valore; });
  }
  const b = serie.length ? serie[serie.length - 1].bench : null;
  return { titoli, valore, versato, commissioni, guadagno: valore - versato, xirr: xirr(flussiTot), serie, bench: b, contiSenzaSaldo, conLiq: !!an,
    realizzato, latente, vendite, oggi };
}

/* --- pagina --- */
// 10/12/2026: layout "A Cruscotto" (tavola Investimenti: opzioni di layout): tessera grande, 4 numeri e il resto
// a richiesta; anno per anno a barre, allocazione a ciambella; da 1024px due colonne (grafici a sinistra, riepilogo a destra).
const fmtPerc = x => x === null || x === undefined || !isFinite(x) ? '—' : (x >= 0 ? '+' : '') + x.toLocaleString('it-IT', { maximumFractionDigits: 1 }) + '%';
const COLORI_ALLOC = ['--teal', '--blu', '--giallo', '--viola', '--arancio', '--verde', '--rosso'];
/** Piccola linea SVG (valore pieno + versato tratteggiato) per le tessere grandi. */
function lineaSvg(serie, serie2, w, h) {
  const tutti = serie.concat(serie2 || []).filter(x => x !== null && isFinite(x));
  const mx = Math.max(1, ...tutti), mn = Math.min(0, ...tutti), n = serie.length;
  const P = arr => arr.map((v, i) => (n > 1 ? i * w / (n - 1) : 0).toFixed(1) + ',' + (h - 3 - ((v || 0) - mn) / (mx - mn || 1) * (h - 6)).toFixed(1)).join(' ');
  const sp = el('span', { class: 'linea-svg', 'aria-hidden': 'true' });
  sp.innerHTML = '<svg width="100%" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none">' +
    (n > 1 ? '<polygon points="0,' + h + ' ' + P(serie) + ' ' + w + ',' + h + '" fill="var(--teal)" opacity=".16"/>' +
      (serie2 ? '<polyline points="' + P(serie2) + '" fill="none" stroke="var(--muto)" stroke-width="1.6" stroke-dasharray="5 4" vector-effect="non-scaling-stroke"/>' : '') +
      '<polyline points="' + P(serie) + '" fill="none" stroke="var(--teal)" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>' : '') + '</svg>';
  return sp;
}
function heroInvestimenti(C, diffBench, vis) {
  return el('section', { class: 'tessera inv-hero' },
    el('div', { class: 'inv-hero__testa' },
      el('div', null, el('div', { class: 'etichetta' }, 'Valore investimenti'),
        el('div', { class: 'cifra inv-hero__cifra' }, numeroConta('inv-valore', C.valore, eur0)),
        el('div', { class: 'inv-hero__sotto ' + (C.guadagno >= 0 ? 't-verde' : 't-arancio') }, signed(C.guadagno) + (C.versato ? ' · ' + fmtPerc(C.guadagno / C.versato * 100) + ' sul versato' : ''))),
      diffBench !== null ? el('span', { class: 'distintivo distintivo--' + (diffBench >= 0 ? 'verde' : 'giallo'), title: diffBench >= 0 ? 'Meglio di MSCI World' : 'Peggio di MSCI World' }, diffBench >= 0 ? '!!' : '?!') : null),
    lineaSvg(vis.map(x => x.valore), vis.map(x => x.versato), 320, 70),
    el('div', { class: 'inv-hero__leg' }, el('span', null, el('b', { class: 't-teal' }, '—'), ' Valore'), el('span', null, el('b', null, '- -'), ' Versato ' + eur0(C.versato)),
      el('span', { class: 'inv-hero__periodo' }, vis.length > 1 ? (vis.length >= 24 ? Math.round(vis.length / 12) + ' anni' : vis.length + ' mesi') : '')));
}
function rigaTitolo(t, C) {
  return el('button', { type: 'button', class: 'voce voce--tocco', onclick: () => apriTitolo(t.isin) },
    el('span', { class: 'rend-peso' }, C.valore && t.valore ? Math.round(t.valore / C.valore * 100) + '%' : '—'),
    el('div', { class: 'voce__testi' }, el('div', { class: 'voce__titolo' }, t.nome),
      el('div', { class: 'voce__sotto' }, t.qta > 1e-9 ? t.qta.toLocaleString('it-IT', { maximumFractionDigits: 4 }) + ' quote' + (t.pmc ? ' · medio ' + eur(t.pmc) : '') + (t.live ? '' : ' · prezzo storicizzato') : 'venduto · realizzato ' + signed(t.realizzato))),
    el('div', { class: 'voce__valore' }, eur0(t.valore), el('div', { class: 'rend-g ' + (t.guadagno >= 0 ? 't-verde' : 't-arancio') }, signed(t.guadagno) + (t.perc !== null ? ' · ' + fmtPerc(t.perc) : ''))),
    frecciaDs());
}
function cardAllocazione(C, U) {
  const campo = U.alloc || 'tipologia', m = {};
  C.titoli.forEach(t => { if (t.valore > 0) m[t[campo]] = (m[t[campo]] || 0) + t.valore; });
  const g = Object.entries(m).sort((a, b) => b[1] - a[1]);
  return card('', el('p', { class: 'ct' }, 'Allocazione'),
    el('div', { class: 'segmenti segmenti--teal', style: 'margin-bottom:12px' }, [['tipologia', 'Tipologia'], ['area', 'Area'], ['settore', 'Settore']].map(([k, t]) =>
      el('button', { type: 'button', 'aria-pressed': campo === k ? 'true' : 'false', onclick: () => { U.alloc = k; renderRend(); } }, t))),
    el('div', { class: 'inv-ciambella' }, el('div', { class: 'inv-ciambella__grafico' }, el('canvas', { id: 'rendAlloc', 'aria-label': 'Allocazione per ' + campo, role: 'img' })),
      el('div', { class: 'inv-ciambella__leg' }, g.map(([n, v], i) => el('div', null, el('i', { style: 'background:var(' + COLORI_ALLOC[i % COLORI_ALLOC.length] + ')' }), el('span', null, n),
        el('b', null, C.valore ? Math.round(v / C.valore * 100) + '%' : '—'), el('small', null, eur0(v)))))));
}
function renderRend() {
  if (!S.rend) return;
  chartDefaults();
  const C = calcolaRend(), U = S.rendUi, AP = annoPerAnno(C);
  const fmtP = fmtPerc;
  const ultimo = C.serie[C.serie.length - 1] || {};
  const vis = U.range ? C.serie.slice(-U.range) : C.serie;
  const labels = vis.map(x => etichettaMese(x.k));
  const r2 = n => n === null || n === undefined ? null : Math.round(n * 100) / 100;
  const diffBench = C.bench !== null ? C.valore - C.bench : null;
  const senzaStorico = C.titoli.filter(t => t.qta > 1e-9 && !t.haStorico).map(t => t.nome);
  fill($('rendFiltri'), []);
  const testa = el('div', { class: 'rend-testa' },
    heroInvestimenti(C, diffBench, C.serie),
    el('div', { class: 'kpis' },
      kpi('Guadagno latente', signed(C.latente), 'sui titoli che hai'),
      kpi('Guadagno realizzato', signed(C.realizzato), C.vendite.length ? (C.vendite.length === 1 ? '1 vendita' : C.vendite.length + ' vendite') : 'nessuna vendita'),
      kpi('Rendimento annuo', fmtP(C.xirr === null ? null : C.xirr * 100), 'con le date dei versamenti'),
      kpi('Contro MSCI World', diffBench !== null ? signed(diffBench) : '—', diffBench === null ? '' : diffBench >= 0 ? 'stai facendo meglio' : 'tutto su SWDA avrebbe reso di più')),
    el('button', { type: 'button', class: 'rend-altri', 'aria-expanded': U.altri ? 'true' : 'false', onclick: () => { U.altri = !U.altri; renderRend(); } },
      U.altri ? 'Meno numeri' : 'Mostra altri numeri'),
    U.altri ? el('div', { class: 'kpis' },
      kpi('Versato netto', eur0(C.versato), C.commissioni ? 'commissioni ' + eur0(C.commissioni) : 'acquisti − vendite'),
      kpi('Se tutto su MSCI World', C.bench !== null ? eur0(C.bench) : '—', 'stessi versamenti, stesse date'),
      kpi('Miglior anno', AP.migliore ? fmtP(AP.migliore.r * 100) : '—', AP.migliore ? String(AP.migliore.anno) : ''),
      kpi('Calo massimo', AP.dd ? fmtP(AP.dd.v * 100) : '—', AP.dd ? etichettaMese(AP.dd.da) + ' → ' + etichettaMese(AP.dd.a) : 'dal punto più alto'),
      kpi('Patrimonio netto', C.conLiq ? eur0(ultimo.netto) : '—', 'liquidità + investimenti'),
      kpi('Liquidità sui conti', C.conLiq ? eur0(ultimo.liq) : '—', C.contiSenzaSaldo.length ? '⚠ manca il saldo iniziale di ' + C.contiSenzaSaldo.join(', ') : 'saldi iniziali + movimenti')) : null);
  const posseduti = C.titoli.filter(t => t.qta > 1e-9);
  const corpo = el('div', { class: 'rend-corpo' },
    card('', el('div', { class: 'card-testa' }, el('p', { class: 'ct' }, 'Valore e versato'), segEl([[12, '1 anno'], [24, '2 anni'], [0, 'Tutto']], U.range, x => { U.range = x; renderRend(); })),
      el('p', { class: 'cs' }, 'A fine mese con i prezzi storicizzati, oggi con i prezzi live · la linea gialla è quanto varrebbero gli stessi versamenti tutti su MSCI World'),
      legenda([{ t: 'Valore', col: 'var(--teal)' }, { t: 'Versato', col: 'var(--muted)', dash: 1 }, { t: 'Tutto su MSCI World', col: 'var(--cmpB)', dash: 1 }]), chartBox('rendVal', true)),
    card('', el('div', { class: 'card-testa' }, el('p', { class: 'ct' }, 'Titoli'), el('a', { href: '#', class: 'link', onclick: e => { e.preventDefault(); S.da.st6 = S.da.st3; go('st6', true); } }, 'Tutti')),
      el('div', { class: 'rend-titoli' }, posseduti.map(t => rigaTitolo(t, C))),
      senzaStorico.length ? el('p', { class: 'note' }, senzaStorico.join(', ') + ' non ha prezzi storicizzati: per i mesi passati uso il prezzo d\'acquisto.') : null),
    AP.anni.length ? card('', el('p', { class: 'ct' }, 'Anno per anno'),
      el('p', { class: 'cs' }, 'Rendimento senza contare i versamenti, contro il prezzo di MSCI World (SWDA)'),
      legenda([{ t: 'Il tuo portafoglio', col: 'var(--teal)', bar: 1 }, { t: 'MSCI World', col: 'var(--giallo)', bar: 1 }]), chartBox('rendAnni'),
      el('div', { class: 'rend-estremi' },
        AP.mMeglio ? el('span', null, 'Mese migliore ', el('b', { class: 't-verde' }, etichettaMese(AP.mMeglio.k) + ' ' + fmtP(AP.mMeglio.r * 100))) : null,
        AP.mPeggio && AP.mPeggio.r < 0 ? el('span', null, 'peggiore ', el('b', { class: 't-arancio' }, etichettaMese(AP.mPeggio.k) + ' ' + fmtP(AP.mPeggio.r * 100))) : null,
        AP.dd ? el('span', null, 'calo massimo ', el('b', { class: 't-arancio' }, fmtP(AP.dd.v * 100))) : null),
      el('details', { class: 'rend-tabella' }, el('summary', null, 'Mostra tabella'), tabellaAnni(AP, fmtP)),
      el('p', { class: 'note' }, 'Con i prezzi di fine mese: un calo durato pochi giorni dentro un mese non si vede. Gli anni incompleti partono dal primo versamento o arrivano a oggi.')) : null,
    cardVendite(C, fmtP),
    C.conLiq ? card('', el('p', { class: 'ct' }, 'Patrimonio netto'),
      el('p', { class: 'cs' }, 'Liquidità reale dei conti più il valore degli investimenti'),
      legenda([{ t: 'Patrimonio netto', col: 'var(--s3)' }, { t: 'Liquidità', col: 'var(--cmpB)' }, { t: 'Investimenti', col: 'var(--s1)' }]), chartBox('rendPat'),
      C.contiSenzaSaldo.length ? el('p', { class: 'note' }, '⚠ Senza saldo iniziale la liquidità di ' + C.contiSenzaSaldo.join(', ') + ' parte da zero: impostalo in Analisi › Saldo dei conti.') : null) : null);
  const lato = el('div', { class: 'rend-lato' }, cardAllocazione(C, U));
  fill($('rendBody'), [el('div', { class: 'inv-layout' }, testa, corpo, lato),
    el('p', { class: 'an-desc' }, 'Quanto valgono oggi i tuoi investimenti rispetto a quanto hai versato, il rendimento annuo reale (che tiene conto di quando hai versato ogni rata), il confronto con un investimento tutto su MSCI World e il patrimonio netto: saldi dei conti più investimenti.')]);
  makeChart('rendVal', { type: 'line', data: { labels, datasets: [
    lineDs('Valore', vis.map(x => r2(x.valore)), css('--teal'), { fill: false }),
    lineDs('Versato', vis.map(x => r2(x.versato)), css('--muted'), { borderDash: [5, 4], stepped: true, tension: 0 }),
    lineDs('Tutto su MSCI World', vis.map(x => r2(x.bench)), css('--cmpB'), { borderDash: [3, 3] })] }, options: optsIndex() });
  if (AP.anni.length) makeChart('rendAnni', { type: 'bar', data: { labels: AP.anni.map(a => a.anno + (a.parziale ? '*' : '')), datasets: [
    Object.assign({ label: 'Il tuo portafoglio', data: AP.anni.map(a => r2(a.r * 100)), backgroundColor: css('--teal') }, barOpts),
    Object.assign({ label: 'MSCI World', data: AP.anni.map(a => a.bench === null ? null : r2(a.bench * 100)), backgroundColor: css('--giallo') }, barOpts)] },
    options: { interaction: { mode: 'index', intersect: false }, scales: { x: xCat(), y: { grid: { color: css('--grid'), drawTicks: false }, border: { display: false }, ticks: { padding: 8, maxTicksLimit: 5, callback: v => v + '%' } } },
      plugins: { tooltip: { callbacks: { label: c => ' ' + c.dataset.label + ': ' + fmtP(c.parsed.y) } } } } });
  { const campo = U.alloc || 'tipologia', m = {}; C.titoli.forEach(t => { if (t.valore > 0) m[t[campo]] = (m[t[campo]] || 0) + t.valore; });
    const g = Object.entries(m).sort((a, b) => b[1] - a[1]);
    makeChart('rendAlloc', { type: 'doughnut', data: { labels: g.map(x => x[0]), datasets: [{ data: g.map(x => r2(x[1])), backgroundColor: g.map((_, i) => css(COLORI_ALLOC[i % COLORI_ALLOC.length])), borderColor: css('--tessera') || css('--card'), borderWidth: 3, hoverOffset: 4 }] },
      options: { cutout: '64%', plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => ' ' + c.label + ': ' + eur0(c.parsed) } } } } }); }
  if (C.conLiq) makeChart('rendPat', { type: 'line', data: { labels, datasets: [
    lineDs('Patrimonio netto', vis.map(x => r2(x.netto)), css('--s3'), { borderWidth: 2.5 }),
    lineDs('Liquidità', vis.map(x => r2(x.liq)), css('--cmpB')),
    lineDs('Investimenti', vis.map(x => r2(x.valore)), css('--s1'))] }, options: optsIndex() });
  const R = S.rend;
  $('rendSrc').textContent = 'Fonte: DB_Stock (ST01 transazioni, ST02 prezzi live, ST03 prezzi storicizzati) e foglio Operazioni · aggiornato ' +
    new Date(R.ts).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }) + '.';
}

/* --- 10/12/2026: tessera Investimenti della Home --- */
let rendHomeChiesto = 0;
function tesseraInvestimenti() {
  // i dati degli investimenti li chiedo in sottofondo (una volta ogni 30 minuti al massimo), senza le operazioni
  if ((!S.rend || Date.now() - (S.rend.ts || 0) > 30 * 60e3) && !rendLoading && Date.now() - rendHomeChiesto > 30 * 60e3) {
    rendHomeChiesto = Date.now();
    api('rendimento').then(r => { S.rend = { transazioni: r.transazioni, titoli: r.titoli, storico: r.storico, oggi: r.oggi, ts: Date.now() }; store.set('rend', S.rend); if (S.view === 'home') renderHome(); }).catch(() => {});
  }
  if (!S.rend || !S.rend.transazioni || !S.rend.transazioni.length) return null;
  let C; try { C = calcolaRend(); } catch (e) { return null; }
  const R = S.rend;
  let delta = 0, base = 0, dataSync = '';
  const mosse = C.titoli.filter(t => t.qta > 1e-9 && t.live).map(t => {
    const st = R.storico[t.isin] || [], u = st[st.length - 1];
    if (!u || !u[1]) return null;
    delta += t.qta * (t.prezzo - u[1]); base += t.qta * u[1]; if (u[0] > dataSync) dataSync = u[0];
    return { t, pct: (t.prezzo - u[1]) / u[1] * 100 };
  }).filter(Boolean).sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct));
  const top = mosse[0];
  return el('section', { class: 'tessera home-inv' },
    el('a', { href: '#', class: 'home-inv__testa', onclick: e => { e.preventDefault(); go('st3'); } },
      el('div', null, el('div', { class: 'etichetta' }, 'Investimenti'), el('div', { class: 'cifra', style: 'font-size:24px' }, numeroConta('home-inv', C.valore, eur0)),
        el('div', { class: 'home-inv__sotto' }, base ? el('b', { class: delta >= 0 ? 't-verde' : 't-arancio' }, signed(delta) + ' (' + fmtPerc(delta / base * 100) + ')') : null,
          base ? ' dall\'ultimo prezzo salvato' + (dataSync ? ' (' + giornoBreve(dataSync) + ')' : '') : el('b', { class: C.guadagno >= 0 ? 't-verde' : 't-arancio' }, signed(C.guadagno) + ' in tutto'))),
      el('div', { class: 'home-inv__linea' }, lineaSvg(C.serie.slice(-12).map(x => x.valore), null, 120, 44)), frecciaDs()),
    top && Math.abs(top.pct) >= 0.05 ? el('button', { type: 'button', class: 'voce voce--tocco home-inv__mossa', onclick: () => apriTitolo(top.t.isin) },
      el('span', { class: 'rend-peso' + (top.pct < 0 ? ' rend-peso--perdita' : '') }, top.pct >= 0 ? '▲' : '▼'),
      el('div', { class: 'voce__testi' }, el('div', { class: 'voce__titolo' }, 'Il più mosso: ' + (top.t.simbolo || top.t.nome)), el('div', { class: 'voce__sotto' }, top.t.nome)),
      el('div', { class: 'voce__valore ' + (top.pct >= 0 ? 't-verde' : 't-arancio') }, fmtPerc(top.pct)), frecciaDs()) : null);
}

/* ======================= TITOLI e PAGINA DEL TITOLO (10/12/2026) ======================= */
// Scheda Titoli: riepilogo, pesi, titoli posseduti e venduti, e le pagine Transazioni e Prezzi.
// Pagina del titolo (st7): prezzo nel tempo con il tuo prezzo medio, guadagno, simulatore di vendita, operazioni.
S.titUi = { filtro: 'pos', isin: null, range: 0, sim: false, simQta: '', simPrezzo: '' };
function apriTitolo(isin) { S.titUi.isin = isin; S.titUi.sim = false; S.titUi.simQta = ''; S.titUi.simPrezzo = ''; S.da.st7 = S.view; go('st7'); }
function renderTitoli() {
  const box = $('titBody'); if (!box) return;
  if (!S.rend) { fill(box, [sagome()]); return; }
  const C = calcolaRend(), U = S.titUi;
  const pos = C.titoli.filter(t => t.qta > 1e-9), venduti = C.titoli.filter(t => t.qta <= 1e-9);
  const lista = U.filtro === 'venduti' ? venduti : pos;
  const ch = (t, k) => el('button', { type: 'button', class: 'chip chip--piccola', 'aria-pressed': U.filtro === k ? 'true' : 'false', onclick: () => { U.filtro = k; renderTitoli(); } }, t);
  const vai = (v, t, sotto, ico) => el('a', { href: '#', class: 'strumento', onclick: e => { e.preventDefault(); S.da[v] = 'st6'; go(v); } },
    window.Icone ? svgIco(Icone.strumento(ico, 28)) : null, el('div', null, el('div', { class: 'strumento__titolo' }, t), el('div', { class: 'strumento__sotto' }, sotto)));
  fill(box, [
    el('section', { class: 'tessera tit-riepilogo' },
      el('div', { class: 'tit-riepilogo__testa' }, el('div', null, el('div', { class: 'etichetta' }, pos.length + (pos.length === 1 ? ' titolo' : ' titoli') + ' · valore'), el('div', { class: 'cifra', style: 'font-size:28px' }, eur0(C.valore))),
        el('div', { class: 'tit-riepilogo__destra' }, el('b', { class: C.latente >= 0 ? 't-verde' : 't-arancio' }, signed(C.latente) + ' latente'), el('div', { class: 'sotto' }, C.titoli.filter(t => t.live && t.qta > 1e-9).length + ' su ' + pos.length + ' con prezzo live'))),
      el('div', { class: 'tit-pesi', 'aria-hidden': 'true' }, pos.map((t, i) => el('span', { style: 'flex:' + Math.max(0.5, t.valore) + ';background:var(' + COLORI_ALLOC[i % COLORI_ALLOC.length] + ')', title: t.nome }))),
      el('div', { class: 'tit-pesi__leg' }, pos.map((t, i) => el('span', null, el('i', { style: 'background:var(' + COLORI_ALLOC[i % COLORI_ALLOC.length] + ')' }), (t.simbolo || t.nome) + ' ' + (C.valore ? Math.round(t.valore / C.valore * 100) : 0) + '%')))),
    el('div', { class: 'fila' }, ch('Posseduti (' + pos.length + ')', 'pos'), venduti.length ? ch('Venduti (' + venduti.length + ')', 'venduti') : null),
    el('section', { class: 'tessera' }, lista.length ? el('div', { class: 'rend-titoli' }, lista.map(t => rigaTitolo(t, C))) : el('p', { class: 'note' }, 'Nessun titolo.')),
    el('div', { class: 'griglia' }, vai('st1', 'Transazioni', 'Consulta, inserisci, duplica', 'st1'), vai('st2', 'Prezzi e sync', 'Prezzi live e ultima sync', 'st2'))
  ]);
}
/** Vendita di prova: plusvalenza, imposta (con lo zainetto di oggi) e peso dopo. */
function simulaVendita(C, F, t, qta, prezzo) {
  const tipo = tipoFiscale(t), plus = (prezzo - (t.pmc || 0)) * qta, imp = tipo === 'stato' ? plus * QUOTA_STATO : plus;
  let tassa = 0, comp = 0, nuovaMinus = 0;
  if (imp < 0) nuovaMinus = -imp;
  else if (tipo === 'fondo') tassa = imp * ALIQ;
  else { let resta = imp; F.zaino.forEach(c => { const u = Math.min(c.residuo, resta); resta -= u; comp += u; }); tassa = resta * ALIQ; }
  const valoreDopo = C.valore - qta * t.prezzo, pesoDopo = valoreDopo > 0 ? (t.valore - qta * t.prezzo) / valoreDopo * 100 : 0;
  return { incasso: qta * prezzo, plus, tassa, comp, nuovaMinus, netto: qta * prezzo - tassa, pesoDopo, tipo };
}
function compraAncora(t) {
  S.da.st1 = 'st7'; go('st1');
  let tentativi = 0;
  const apri = () => {
    if (!S.st1) { if (++tentativi < 40) setTimeout(apri, 250); return; }
    const noto = titoliSt1().find(x => x.isin === t.isin);
    const base = noto ? noto.ultima : { isin: t.isin, nome: t.nome, simbolo: t.simbolo, tipologia: t.tipologia, area: t.area === '—' ? '' : t.area, settore: t.settore === '—' ? '' : t.settore };
    openStForm(Object.assign({}, base, { tipo: 'Acquisto', qta: '', commissioni: '', prezzo: t.prezzo, id: null }), false);
  };
  apri();
}
function renderTitolo() {
  const box = $('titoloBody'); if (!box) return;
  if (!S.rend) { fill(box, [sagome()]); return; }
  chartDefaults();
  const C = calcolaRend(), U = S.titUi, R = S.rend, t = C.titoli.find(x => x.isin === U.isin);
  if (!t) { fill(box, [el('div', { class: 'card note' }, 'Titolo non trovato.')]); return; }
  $('title').textContent = t.simbolo || 'Titolo';
  const F = fiscoSimula(C), posF = F.posizioni.find(p => p.isin === t.isin);
  const st = (R.storico[t.isin] || []).slice();
  const live = R.titoli[t.isin] && R.titoli[t.isin].prezzoLive;
  if (live) st.push([R.oggi, live]);
  if (!st.length) R.transazioni.filter(x => x[1] === t.isin).forEach(x => st.push([x[0], x[4]]));
  const ultimoSt = (R.storico[t.isin] || []).slice(-1)[0];
  const varSync = live && ultimoSt ? (live - ultimoSt[1]) / ultimoSt[1] * 100 : null;
  const da = U.range ? iso(new Date(new Date(R.oggi).setMonth(new Date(R.oggi).getMonth() - U.range))) : '';
  const vis = st.filter(x => x[0] >= da);
  const P = pianoCfg(), gruppo = t[P.campo], obi = (P.pesi[P.campo] || {})[gruppo];
  const ops = R.transazioni.filter(x => x[1] === t.isin).slice().sort((a, b) => a[0] < b[0] ? 1 : -1);
  const tipi = { diversi: 'tassato al 26%, usa lo zainetto', fondo: 'ETF/fondo: 26%, senza zainetto', stato: 'titolo di Stato: 12,5%' };
  // simulatore
  let sim = null;
  if (U.sim && t.qta > 1e-9) {
    const q = Math.min(t.qta, U.simQta === '' ? t.qta : Math.max(0, parseNum(U.simQta) || 0)), pr = U.simPrezzo === '' ? t.prezzo : parseNum(U.simPrezzo) || t.prezzo;
    const r = simulaVendita(C, F, t, q, pr);
    const inQ = el('input', { class: 'input', inputmode: 'decimal', value: U.simQta === '' ? String(+t.qta.toFixed(4)).replace('.', ',') : U.simQta, 'aria-label': 'Quote da vendere', onchange: e => { U.simQta = e.target.value; renderTitolo(); } });
    const inP = el('input', { class: 'input', inputmode: 'decimal', value: U.simPrezzo === '' ? String(t.prezzo).replace('.', ',') : U.simPrezzo, 'aria-label': 'Prezzo di vendita', onchange: e => { U.simPrezzo = e.target.value; renderTitolo(); } });
    sim = el('section', { class: 'tessera tit-sim', id: 'titSim' },
      el('div', { class: 'tessera__testa' }, el('span', { class: 'tessera__titolo' }, 'Simula una vendita')),
      el('div', { class: 'tessera__sotto' }, 'Non registra niente: ti mostra cosa succederebbe vendendo adesso'),
      el('div', { class: 'piano-campi' }, el('label', { class: 'campo' }, el('span', { class: 'etichetta' }, 'Quote (hai ' + t.qta.toLocaleString('it-IT', { maximumFractionDigits: 4 }) + ')'), inQ),
        el('label', { class: 'campo' }, el('span', { class: 'etichetta' }, 'Prezzo (€)'), inP)),
      el('div', { class: 'kpis', style: 'margin-top:12px' },
        kpi('Incasso', eur0(r.incasso), q.toLocaleString('it-IT', { maximumFractionDigits: 4 }) + ' quote'),
        kpi(r.plus >= 0 ? 'Plusvalenza' : 'Minusvalenza', signed(r.plus), r.plus >= 0 ? (r.comp ? eur0(r.comp) + ' compensati dallo zainetto' : FISCO_TIPI[r.tipo]) : 'va nello zainetto (4 anni)'),
        kpi('Tasse stimate', eur0(r.tassa), tipi[r.tipo]),
        kpi('Ti restano', eur0(r.netto), 'peso dopo ' + Math.round(r.pesoDopo) + '%')));
  }
  fill(box, [
    el('section', { class: 'tessera tit-hero' },
      el('div', { class: 'etichetta' }, [t.nome, t.tipologia, t.area].filter(x => x && x !== '—').join(' · ')),
      el('div', { class: 'tit-hero__prezzo' }, el('span', { class: 'cifra' }, t.prezzo ? eur(t.prezzo) : '—'),
        varSync !== null ? el('b', { class: varSync >= 0 ? 't-verde' : 't-arancio' }, fmtPerc(varSync) + ' dall\'ultima sync') : el('b', { class: 't-giallo' }, live ? '' : 'prezzo storicizzato')),
      legenda([{ t: 'Prezzo', col: 'var(--teal)' }].concat(t.pmc ? [{ t: 'Tuo prezzo medio ' + eur(t.pmc), col: 'var(--giallo)', dash: 1 }] : [])),
      chartBox('titChart'),
      el('div', { class: 'fila' }, [[6, '6 mesi'], [12, '1 anno'], [0, 'Tutto']].map(([k, n]) => el('button', { type: 'button', class: 'chip chip--piccola', 'aria-pressed': U.range === k ? 'true' : 'false', onclick: () => { U.range = k; renderTitolo(); } }, n)))),
    el('div', { class: 'kpis' },
      kpi('Valore', eur0(t.valore), t.qta > 1e-9 ? t.qta.toLocaleString('it-IT', { maximumFractionDigits: 4 }) + ' quote' : 'venduto'),
      kpi('Guadagno', signed(t.guadagno), (t.perc !== null ? fmtPerc(t.perc) : '') + (t.xirr !== null ? ' · annuo ' + fmtPerc(t.xirr * 100) : '')),
      kpi('Peso', C.valore ? Math.round(t.valore / C.valore * 100) + '%' : '—', obi !== undefined ? gruppo + ': obiettivo ' + obi + '%' : gruppo),
      kpi('Se vendi tutto oggi', posF ? (posF.lat < 0 ? 'perdita' : '−' + eur0(posF.tassa)) : '—', posF ? (posF.lat < 0 ? signed(posF.lat) + ' nello zainetto' : 'tasse stimate · ' + FISCO_TIPI[posF.tipo]) : '')),
    el('div', { class: 'tit-azioni' },
      el('button', { type: 'button', class: 'bottone', onclick: () => compraAncora(t) }, 'Compra ancora'),
      t.qta > 1e-9 ? el('button', { type: 'button', class: 'bottone bottone--secondario', 'aria-expanded': U.sim ? 'true' : 'false', onclick: () => { U.sim = !U.sim; renderTitolo(); if (U.sim) { const x = $('titSim'); if (x) x.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } } }, U.sim ? 'Chiudi simulazione' : 'Simula vendita') : null),
    sim,
    el('section', { class: 'tessera' }, el('div', { class: 'tessera__testa' }, el('span', { class: 'tessera__titolo' }, 'Le tue operazioni')),
      el('div', { class: 'rend-titoli' }, ops.map(([d, , seg, q, p, c]) => el('div', { class: 'voce' },
        el('div', { class: 'voce__testi' }, el('div', { class: 'voce__titolo' }, seg > 0 ? 'Acquisto' : 'Vendita'), el('div', { class: 'voce__sotto' }, giornoAnno(d) + ' · ' + fmtNum(q) + ' × ' + eur(p) + (c ? ' · comm. ' + eur(c) : ''))),
        el('div', { class: 'voce__valore' + (seg > 0 ? '' : ' t-verde') }, (seg > 0 ? '' : '+') + eur0(q * p)))))),
    el('p', { class: 'note' }, 'ISIN ' + t.isin + (t.haStorico ? '' : ' · senza prezzi storicizzati: il grafico usa i prezzi d\'acquisto') + '. Le tasse sono una stima (vedi la scheda Tasse).')
  ]);
  makeChart('titChart', { type: 'line', data: { labels: vis.map(x => giornoAnno(x[0])), datasets: [
    lineDs('Prezzo', vis.map(x => x[1]), css('--teal'), { fill: { target: 'origin', above: 'rgba(38,168,138,.12)' } })].concat(t.pmc ? [
    lineDs('Tuo prezzo medio', vis.map(() => Math.round(t.pmc * 100) / 100), css('--giallo'), { borderDash: [5, 4], borderWidth: 1.5 })] : []) },
    options: { interaction: { mode: 'index', intersect: false }, scales: { x: xCat(), y: Object.assign(yEuro(), { beginAtZero: false, ticks: { padding: 8, maxTicksLimit: 5, callback: v => eur0(v) } }) }, plugins: { tooltip: ttEur } } });
}

/* --- 10/12/2026: anno per anno, vendite --- */
/** Rendimento mese per mese con il metodo Dietz semplificato (i versamenti del mese pesano metà),
 *  così i versamenti non vengono scambiati per guadagni. Poi anno per anno, calo massimo e mesi estremi. */
function annoPerAnno(C) {
  const se = C.serie, mesi = [];
  for (let i = 0; i < se.length; i++) {
    const v0 = i ? se[i - 1].valore : 0, f = se[i].versato - (i ? se[i - 1].versato : 0), v1 = se[i].valore;
    const base = v0 > 1 ? v0 + f / 2 : f; // il primo mese: il versamento è tutto il capitale
    if (base > 1) mesi.push({ k: se[i].k, r: (v1 - v0 - f) / base, g: v1 - v0 - f });
  }
  const anni = {};
  mesi.forEach(m => { const y = Math.floor(m.k / 12), a = anni[y] || (anni[y] = { anno: y, f: 1, g: 0, mesi: 0, kDa: m.k }); a.f *= 1 + m.r; a.g += m.g; a.mesi++; });
  const R = S.rend, kOggi = kDi(C.oggi);
  const lista = Object.values(anni).sort((a, b) => a.anno - b.anno).map(a => {
    // MSCI World: solo prezzo, dall'inizio dell'anno (o dal primo versamento) alla fine dell'anno (o a oggi)
    const da = a.kDa === a.anno * 12 ? ultimoGiorno(a.anno * 12 - 1) : (R.transazioni.map(t => t[0]).filter(d => kDi(d) === a.kDa).sort()[0] || ultimoGiorno(a.kDa - 1));
    const fineK = Math.min(a.anno * 12 + 11, kOggi), live = fineK === kOggi;
    const p0 = prezzoAl(ISIN_BENCH, da, false), p1 = prezzoAl(ISIN_BENCH, live ? C.oggi : ultimoGiorno(fineK), live);
    return { anno: a.anno, r: a.f - 1, g: a.g, mesi: a.mesi, parziale: a.mesi < 12 || live, bench: p0 && p1 ? p1 / p0 - 1 : null };
  });
  let idx = 1, picco = 1, kPicco = mesi.length ? mesi[0].k - 1 : 0, dd = null;
  mesi.forEach(m => { idx *= 1 + m.r; if (idx > picco) { picco = idx; kPicco = m.k; } const v = idx / picco - 1; if (v < -1e-9 && (!dd || v < dd.v)) dd = { v, da: kPicco, a: m.k }; });
  const ord = mesi.slice().sort((a, b) => b.r - a.r);
  const interi = lista.filter(a => !a.parziale), cand = interi.length ? interi : lista;
  return { anni: lista, mesi, dd, mMeglio: ord[0] || null, mPeggio: ord[ord.length - 1] || null,
    migliore: cand.length ? cand.reduce((a, b) => b.r > a.r ? b : a) : null };
}
function tabellaAnni(AP, fmtP) {
  const kOggiAP = kDi(S.rend.oggi), col = x => x === null ? '' : x >= 0 ? 't-verde' : 't-arancio';
  return el('div', { class: 'tbl-wrap' }, el('table', { class: 'tbl tbl--stretta rend-anni' },
    el('thead', null, el('tr', null, ['Anno', 'Guadagno', 'Tuo', 'MSCI World', 'Scarto'].map(h => el('th', null, h)))),
    el('tbody', null, AP.anni.slice().reverse().map(a => el('tr', null,
      el('td', null, el('b', null, String(a.anno)), a.parziale ? el('div', { class: 'hint' }, a.anno === Math.floor(kOggiAP / 12) ? 'in corso' : a.mesi + (a.mesi === 1 ? ' mese' : ' mesi')) : null),
      el('td', { class: col(a.g) }, signed(a.g)),
      el('td', { class: col(a.r) }, el('b', null, fmtP(a.r * 100))),
      el('td', null, a.bench === null ? '—' : fmtP(a.bench * 100)),
      el('td', { class: a.bench === null ? '' : col(a.r - a.bench) }, a.bench === null ? '—' : (a.r >= a.bench ? '+' : '−') + Math.abs((a.r - a.bench) * 100).toLocaleString('it-IT', { maximumFractionDigits: 1 }) + ' pt'))))));
}
function cardVendite(C, fmtP) {
  const V = C.vendite.slice().reverse();
  return card('', el('p', { class: 'ct' }, 'Vendite'),
    el('p', { class: 'cs' }, 'Ogni vendita con il guadagno o la perdita rispetto al prezzo medio di carico (commissioni comprese)'),
    V.length ? el('div', { class: 'rend-titoli' }, V.map(v => el('div', { class: 'voce' },
      el('span', { class: 'rend-peso' + (v.plus < 0 ? ' rend-peso--perdita' : '') }, v.plus >= 0 ? '+' : '−'),
      el('div', { class: 'voce__testi' }, el('div', { class: 'voce__titolo' }, v.nome),
        el('div', { class: 'voce__sotto' }, giornoAnno(v.d) + ' · ' + fmtNum(v.qta) + ' × ' + eur(v.prezzo) + ' · medio ' + eur(v.pmc))),
      el('div', { class: 'voce__valore' }, eur0(v.incasso), el('div', { class: 'rend-g ' + (v.plus >= 0 ? 't-verde' : 't-arancio') },
        signed(v.plus) + (v.pmc ? ' · ' + fmtP(v.plus / (v.pmc * v.qta) * 100) : '')))))) :
      el('p', { class: 'note' }, 'Non hai ancora venduto niente: tutto il guadagno è latente.'),
    V.length ? el('p', { class: 'note' }, 'Per le tasse su queste vendite apri la scheda Tasse.') : null);
}

/* ======================= TASSE (10/12/2026) ======================= */
// Stima delle tasse italiane sugli investimenti, solo dai dati che ci sono già (vendite di ST01 e prezzi):
// plusvalenze e minusvalenze per anno, zainetto delle minusvalenze (scade il 31/12 del quarto anno dopo),
// bollo 0,2%. ETF e fondi: i guadagni sono redditi di capitale e non si compensano con le minusvalenze;
// titoli di Stato: contano per il 48,08% (così l'imposta è 12,5%). È una stima: il broker fa il conto vero.
const FISCO_TIPI = { diversi: 'Azioni e simili', fondo: 'ETF e fondi', stato: 'Titoli di Stato' };
const ALIQ = 0.26, QUOTA_STATO = 0.4808, BOLLO = 0.002;
function tipoFiscale(t) {
  const sc = store.get('fiscoTipo', {})[t.isin]; if (sc) return sc;
  const x = (t.tipologia || '') + ' ' + (t.nome || '');
  if (/\b(etc|etn)\b/i.test(x)) return 'diversi';
  if (/etf|fond|oicr|sicav|ucits/i.test(x)) return 'fondo';
  if (/stato|btp|\bbot\b|cct|ctz|bund|\boat\b|treasury|govern/i.test(x)) return 'stato';
  return 'diversi';
}
/** Simula le vendite in ordine di data come fa il broker: le minusvalenze vanno nello zainetto e
 *  compensano le plusvalenze successive (non quelle di ETF e fondi) finché non scadono. */
function fiscoSimula(C) {
  const annoOggi = Number(C.oggi.slice(0, 4)), anni = {}, zaino = [];
  const A = y => anni[y] || (anni[y] = { anno: y, plus: 0, plusFondi: 0, minus: 0, comp: 0, imposta: 0, bollo: null });
  const usaZaino = (y, imp, z) => { let resta = imp; z.forEach(c => { if (resta <= 0 || c.residuo <= 0 || c.anno > y || c.anno + 4 < y) return; const u = Math.min(c.residuo, resta); c.residuo -= u; resta -= u; }); return imp - resta; };
  store.get('minusPregresse', []).forEach(m => { zaino.push({ anno: m.anno, residuo: m.importo, fuori: true }); });
  const eventi = C.vendite.map(v => ({ d: v.d, plus: v.plus, tipo: tipoFiscale(v) }));
  eventi.forEach(e => {
    const y = Number(e.d.slice(0, 4)), a = A(y), imp = e.tipo === 'stato' ? e.plus * QUOTA_STATO : e.plus;
    zaino.sort((p, q) => p.anno - q.anno);
    if (imp < 0) { a.minus += -imp; zaino.push({ anno: y, residuo: -imp }); }
    else if (e.tipo === 'fondo') { a.plusFondi += imp; a.imposta += imp * ALIQ; }
    else { a.plus += imp; const c = usaZaino(y, imp, zaino); a.comp += c; a.imposta += (imp - c) * ALIQ; }
  });
  // bollo: 0,2% del valore a fine anno (quest'anno: il valore di oggi)
  C.serie.forEach(x => { const y = Math.floor(x.k / 12); if (x.k % 12 === 11 || x.k === kDi(C.oggi)) A(y).bollo = x.valore * BOLLO; });
  const valido = zaino.filter(c => c.residuo > 0.005 && c.anno + 4 >= annoOggi).sort((p, q) => p.anno - q.anno);
  // se vendessi tutto oggi
  const z2 = valido.map(c => Object.assign({}, c));
  let impOggi = 0, compOggi = 0, plusOggi = 0, minusOggi = 0;
  const posizioni = C.titoli.filter(t => t.qta > 1e-9).map(t => {
    const tipo = tipoFiscale(t), lat = t.valore - t.costo, imp = tipo === 'stato' ? lat * QUOTA_STATO : lat;
    let tassa = 0, comp = 0;
    if (imp < 0) minusOggi += -imp;
    else if (tipo === 'fondo') { tassa = imp * ALIQ; plusOggi += imp; }
    else { plusOggi += imp; z2.sort((p, q) => p.anno - q.anno); comp = usaZaino(annoOggi, imp, z2); tassa = (imp - comp) * ALIQ; }
    impOggi += tassa; compOggi += comp;
    return Object.assign({}, t, { tipo, lat, tassa, comp });
  });
  return { anni: Object.values(anni).sort((a, b) => b.anno - a.anno), zaino: valido, annoOggi, posizioni, impOggi, compOggi, plusOggi, minusOggi,
    zainoTot: valido.reduce((s, c) => s + c.residuo, 0) };
}
function renderTasse() {
  const box = $('tasseBody'); if (!box) return;
  if (!S.rend) { fill(box, [sagome()]); return; }
  const C = calcolaRend(), F = fiscoSimula(C), y = F.annoOggi;
  const qui = F.anni.find(a => a.anno === y) || { plus: 0, plusFondi: 0, minus: 0, comp: 0, imposta: 0, bollo: C.valore * BOLLO };
  const scadeA = c => '31/12/' + (c.anno + 4);
  const pregresse = store.get('minusPregresse', []);
  const nuovoAnno = el('input', { class: 'input', inputmode: 'numeric', placeholder: 'Anno', 'aria-label': 'Anno della minusvalenza', value: String(y - 1) });
  const nuovoImp = el('input', { class: 'input', inputmode: 'decimal', placeholder: 'Importo €', 'aria-label': 'Importo della minusvalenza' });
  const aggiungi = () => {
    const anno = Number(nuovoAnno.value), importo = Math.abs(parseNum(nuovoImp.value));
    if (!(anno >= y - 4 && anno <= y) || !(importo > 0)) { toast('Scrivi un anno tra ' + (y - 4) + ' e ' + y + ' e un importo'); return; }
    store.set('minusPregresse', pregresse.concat([{ anno, importo }])); renderTasse();
  };
  const tipi = Object.entries(FISCO_TIPI);
  const scadenzaVicina = F.zaino.filter(c => c.anno + 4 <= y + 1);
  const recuperabili = F.posizioni.filter(p => p.tipo !== 'fondo' && p.lat > 0);
  const bollo = qui.bollo || 0, totY = qui.imposta + bollo;
  // 10/12/2026: linea del tempo dello zainetto: da 4 anni fa a 4 anni avanti
  const anniTl = []; for (let k = y - 4; k <= y + 4; k++) anniTl.push(k);
  const nate = {}, scade = {}; F.zaino.forEach(c => { nate[c.anno] = (nate[c.anno] || 0) + c.residuo; scade[c.anno + 4] = (scade[c.anno + 4] || 0) + c.residuo; });
  const usate = {}; F.anni.forEach(a => { if (a.minus) usate[a.anno] = a.minus; });
  const linea = el('div', { class: 'zaino-tl', role: 'img', 'aria-label': 'Zainetto: ' + (F.zaino.length ? F.zaino.map(c => eur0(c.residuo) + ' del ' + c.anno + ' scadono il ' + scadeA(c)).join(', ') : 'vuoto') },
    anniTl.map(k => { const tipo = k === y ? 'oggi' : scade[k] ? 'scade' : (nate[k] || usate[k]) ? 'nasce' : '';
      return el('div', { class: 'zaino-tl__anno' + (tipo ? ' zaino-tl__anno--' + tipo : '') }, el('span', { class: 'zaino-tl__punto' }), el('span', { class: 'zaino-tl__y' }, String(k).slice(2)),
        el('span', { class: 'zaino-tl__nota' }, tipo === 'oggi' ? 'oggi' : scade[k] ? 'scade ' + eur0(scade[k]) : nate[k] ? '−' + eur0(nate[k]) : usate[k] ? 'usate' : '')); }));
  fill(box, [
    el('section', { class: 'tessera tasse-hero', style: 'margin-top:12px' },
      el('div', { class: 'etichetta' }, 'Tasse ' + y + ', stimate'),
      el('div', { class: 'cifra inv-hero__cifra' }, eur0(totY)),
      totY > 0 ? el('div', { class: 'tit-pesi', 'aria-hidden': 'true' }, qui.imposta > 0 ? el('span', { style: 'flex:' + qui.imposta + ';background:var(--arancio)' }) : null, bollo > 0 ? el('span', { style: 'flex:' + bollo + ';background:var(--giallo)' }) : null) : null,
      el('div', { class: 'tit-pesi__leg' }, el('span', null, el('i', { style: 'background:var(--arancio)' }), 'sulle plusvalenze ' + eur0(qui.imposta)), el('span', null, el('i', { style: 'background:var(--giallo)' }), 'bollo ' + eur0(bollo)))),
    el('div', { class: 'kpis', style: 'margin-top:12px' },
      kpi('Plusvalenze ' + y, eur0(qui.plus + qui.plusFondi), qui.plusFondi ? 'di cui ETF e fondi ' + eur0(qui.plusFondi) : 'vendite di quest\'anno'),
      kpi('Minusvalenze ' + y, eur0(qui.minus), qui.comp ? 'compensate ' + eur0(qui.comp) : 'vanno nello zainetto'),
      kpi('Zainetto', eur0(F.zainoTot), F.zaino.length ? 'il primo scade il ' + scadeA(F.zaino[0]) : 'nessuna minusvalenza da usare'),
      kpi('Se vendessi tutto', eur0(F.impOggi), 'tasse sui guadagni latenti')),
    el('div', { class: 'an-grid two' },
      card('span2', el('p', { class: 'ct' }, 'Anno per anno'),
        el('p', { class: 'cs' }, 'Dalle vendite registrate nel foglio, in ordine di data, come le conta il broker'),
        F.anni.length ? el('div', { class: 'tbl-wrap' }, el('table', { class: 'tbl tbl--stretta' },
          el('thead', null, el('tr', null, ['Anno', 'Plus', 'Minus', 'Compensate', 'Imposta', 'Bollo'].map(h => el('th', null, h)))),
          el('tbody', null, F.anni.map(a => el('tr', null, el('td', null, el('b', null, String(a.anno)), a.anno === y ? el('div', { class: 'hint' }, 'in corso') : null),
            el('td', { class: a.plus + a.plusFondi > 0 ? 't-verde' : '' }, eur0(a.plus + a.plusFondi)), el('td', { class: a.minus > 0 ? 't-arancio' : '' }, eur0(a.minus)),
            el('td', null, eur0(a.comp)), el('td', null, el('b', null, eur0(a.imposta))), el('td', null, a.bollo === null ? '—' : eur0(a.bollo))))))) :
          el('p', { class: 'note' }, 'Nessuna vendita registrata.')),
      card('', el('p', { class: 'ct' }, 'Zainetto delle minusvalenze'),
        el('p', { class: 'cs' }, 'Le perdite si recuperano con i guadagni di azioni, obbligazioni ed ETC entro il quarto anno dopo. I guadagni di ETF e fondi non le usano.'),
        linea,
        F.zaino.length ? el('div', { class: 'rend-titoli' }, F.zaino.map(c => el('div', { class: 'voce' },
          el('span', { class: 'rend-peso rend-peso--perdita' }, String(c.anno).slice(2)),
          el('div', { class: 'voce__testi' }, el('div', { class: 'voce__titolo' }, 'Minusvalenze ' + c.anno + (c.fuori ? ' (inserite a mano)' : '')),
            el('div', { class: 'voce__sotto' + (c.anno + 4 <= y + 1 ? ' t-giallo' : '') }, 'scade il ' + scadeA(c))),
          el('div', { class: 'voce__valore' }, eur0(c.residuo))))) : el('p', { class: 'note' }, 'Lo zainetto è vuoto.'),
        scadenzaVicina.length ? el('p', { class: 'note t-giallo' }, '⚠ ' + eur0(scadenzaVicina.reduce((s, c) => s + c.residuo, 0)) + (scadenzaVicina.length === 1 ? ' scadono il ' : ' scadono entro il ') + scadeA(scadenzaVicina[scadenzaVicina.length - 1]) + '.' +
          (recuperabili.length ? ' Potresti usarli vendendo in guadagno ' + recuperabili.map(p => p.simbolo || p.nome).join(', ') + ' (e ricomprando, se vuoi tenerli).' : ' Al momento non hai azioni o obbligazioni in guadagno con cui usarli.')) : null),
      card('', el('p', { class: 'ct' }, 'Se vendessi tutto oggi'),
        el('p', { class: 'cs' }, 'Imposta sui guadagni latenti con i prezzi di oggi, usando lo zainetto dove si può'),
        el('div', { class: 'cifra', style: 'font-size:26px' }, eur0(F.impOggi)),
        el('div', { class: 'tessera__sotto' }, 'su ' + eur0(F.plusOggi) + ' di guadagni tassabili' + (F.compOggi ? ' · ' + eur0(F.compOggi) + ' compensati dallo zainetto' : '') + (F.minusOggi ? ' · ' + eur0(F.minusOggi) + ' di nuove minusvalenze' : '')),
        el('div', { class: 'rend-titoli', style: 'margin-top:10px' }, F.posizioni.map(p => el('div', { class: 'voce' },
          el('div', { class: 'voce__testi' }, el('div', { class: 'voce__titolo' }, p.nome), el('div', { class: 'voce__sotto' }, FISCO_TIPI[p.tipo] + ' · ' + signed(p.lat))),
          el('div', { class: 'voce__valore' }, p.lat < 0 ? el('span', { class: 't-arancio' }, 'perdita') : eur0(p.tassa)))))),
      card('', el('p', { class: 'ct' }, 'Come tratto ogni titolo'),
        el('p', { class: 'cs' }, 'Lo deduco dalla tipologia del foglio; cambialo se è sbagliato (resta su questo dispositivo)'),
        el('div', { class: 'rend-titoli' }, C.titoli.map(t => el('div', { class: 'voce fisco-tipo' },
          el('div', { class: 'voce__testi' }, el('div', { class: 'voce__titolo' }, t.nome), el('div', { class: 'voce__sotto' }, t.tipologia)),
          el('select', { class: 'input', 'aria-label': 'Trattamento fiscale di ' + t.nome, onchange: e => { const m = store.get('fiscoTipo', {}); m[t.isin] = e.target.value; store.set('fiscoTipo', m); renderTasse(); } },
            tipi.map(([k, n]) => el('option', { value: k, selected: tipoFiscale(t) === k ? '' : null }, n))))))),
      card('', el('p', { class: 'ct' }, 'Minusvalenze da altri broker'),
        el('p', { class: 'cs' }, 'Perdite degli ultimi 4 anni che non sono nel foglio (per esempio da un altro broker): le aggiungo allo zainetto. Restano su questo dispositivo.'),
        pregresse.length ? el('div', { class: 'rend-titoli' }, pregresse.map((m, i) => el('div', { class: 'voce' },
          el('div', { class: 'voce__testi' }, el('div', { class: 'voce__titolo' }, 'Anno ' + m.anno)),
          el('div', { class: 'voce__valore' }, eur0(m.importo)),
          el('button', { type: 'button', class: 'link', 'aria-label': 'Togli la minusvalenza del ' + m.anno, onclick: () => { pregresse.splice(i, 1); store.set('minusPregresse', pregresse); renderTasse(); } }, 'Togli')))) : null,
        el('div', { class: 'fila tasse-nuova', style: 'flex-wrap:nowrap;margin-top:8px' }, nuovoAnno, nuovoImp, el('button', { type: 'button', class: 'bottone bottone--piccolo', onclick: aggiungi }, 'Aggiungi')))),
    el('p', { class: 'note' }, 'È una stima per controllare i conti, non un calcolo fiscale ufficiale. Aliquota 26%; titoli di Stato al 12,5% (contano per il 48,08%); gli ETF che contengono titoli di Stato in parte pagano meno, qui sono contati al 26%. ' +
      'Con un broker italiano (regime amministrato) le tasse le trattiene già lui; con un broker estero vanno in dichiarazione (quadro RT) e al posto del bollo c\'è l\'IVAFE, sempre 0,2%. Il bollo qui è stimato sul valore a fine anno. Dividendi e cedole non sono ancora registrati.')
  ]);
  $('tasseSrc').textContent = 'Fonte: vendite e prezzi di DB_Stock (ST01, ST02, ST03) · aggiornato ' + new Date(S.rend.ts).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }) + '.';
}

/* ======================= PIANO (10/12/2026) ======================= */
// Ribilanciamento verso pesi obiettivo e proiezione di un piano di accumulo. Le scelte restano sul dispositivo.
function pianoCfg() { return Object.assign({ campo: 'tipologia', pesi: {}, versamento: '', mensile: null, rend: 5, anni: 20, obiettivo: '' }, store.get('pianoInv', {})); }
function salvaPiano(P) { store.set('pianoInv', P); renderPiano(); }
/** Divide un versamento tra i gruppi per avvicinarsi ai pesi obiettivo, senza vendere. */
function dividiVersamento(gruppi, pesi, versamento) {
  const tot = gruppi.reduce((s, g) => s + g.valore, 0) + versamento;
  const manca = gruppi.map(g => Math.max(0, tot * (pesi[g.nome] || 0) / 100 - g.valore));
  const somma = manca.reduce((s, x) => s + x, 0);
  return gruppi.map((g, i) => somma > 0 ? versamento * manca[i] / somma : versamento * (pesi[g.nome] || 0) / 100);
}
function proiezione(v0, mensile, rendAnno, mesi) {
  const i = Math.pow(1 + rendAnno, 1 / 12) - 1, out = [v0];
  let v = v0; for (let m = 1; m <= mesi; m++) { v = v * (1 + i) + mensile; out.push(v); }
  return out;
}
/** Quanto versare al mese per arrivare a obiettivo in n mesi partendo da v0. */
function rataPerObiettivo(v0, obiettivo, rendAnno, n) {
  const i = Math.pow(1 + rendAnno, 1 / 12) - 1, f = Math.pow(1 + i, n);
  return i ? (obiettivo - v0 * f) * i / (f - 1) : (obiettivo - v0) / n;
}
// 10/12/2026: pesi e piano con i cursori: trascinando si aggiornano numeri e grafico, lasciando si salva
function cursore(attr) {
  const r = el('input', Object.assign({ type: 'range', class: 'cursore' }, attr));
  const dipingi = () => { const v = (Number(r.value) - Number(r.min)) / ((Number(r.max) - Number(r.min)) || 1) * 100; r.style.setProperty('--pieno', v + '%'); };
  const su = r.oninput; r.oninput = e => { dipingi(); if (su) su(e); }; dipingi();
  return r;
}
function renderPiano() {
  const box = $('pianoBody'); if (!box) return;
  if (!S.rend) { fill(box, [sagome()]); return; }
  chartDefaults();
  const C = calcolaRend(), P = pianoCfg();
  const campi = [['tipologia', 'Tipologia'], ['area', 'Area'], ['settore', 'Settore']];
  const m = {}; C.titoli.forEach(t => { if (t.valore > 0) m[t[P.campo]] = (m[t[P.campo]] || 0) + t.valore; });
  const gruppi = Object.entries(m).sort((a, b) => b[1] - a[1]).map(([nome, valore]) => ({ nome, valore }));
  const salvati = P.pesi[P.campo] || {}, haPesi = gruppi.some(g => salvati[g.nome] !== undefined);
  const pesi = {}; gruppi.forEach(g => { pesi[g.nome] = haPesi ? Number(salvati[g.nome]) || 0 : (C.valore ? Math.round(g.valore / C.valore * 100) : 0); });
  const versamento = () => parseNum(String(P.versamento || '')) || 0;
  // righe dei pesi: le scritte si aggiornano mentre trascini
  const scritte = gruppi.map(() => ({ val: el('b'), sotto: el('div', { class: 'voce__sotto' }) }));
  const somma = el('div', { class: 'piano-somma' });
  const aggiornaPesi = () => {
    const tot = gruppi.reduce((s, g) => s + pesi[g.nome], 0), ok = tot === 100;
    const div = ok && versamento() > 0 ? dividiVersamento(gruppi, pesi, versamento()) : null;
    gruppi.forEach((g, i) => {
      const ora = C.valore ? g.valore / C.valore * 100 : 0, scarto = C.valore * pesi[g.nome] / 100 - g.valore;
      scritte[i].val.textContent = pesi[g.nome] + '%' + (div ? ' · compra ' + eur0(div[i]) : '');
      scritte[i].sotto.textContent = 'oggi ' + Math.round(ora) + '% · ' + eur0(g.valore) + (ok && Math.abs(scarto) >= 1 ? ' · ' + (scarto > 0 ? 'mancano ' : 'in più ') + eur0(Math.abs(scarto)) : '');
    });
    somma.className = 'piano-somma ' + (ok ? 't-verde' : 't-giallo');
    somma.textContent = 'Totale pesi obiettivo: ' + tot + '%' + (ok ? '' : ' (deve fare 100%)');
  };
  const salvaPesi = () => { P.pesi[P.campo] = Object.assign({}, pesi); salvaPiano(P); };
  const righe = gruppi.map((g, i) => {
    const col = 'var(' + COLORI_ALLOC[i % COLORI_ALLOC.length] + ')';
    return el('div', { class: 'piano-riga', style: '--colore:' + col },
      el('div', { class: 'piano-riga__testa' }, el('span', { class: 'voce__titolo' }, g.nome), scritte[i].val),
      cursore({ min: 0, max: 100, step: 1, value: pesi[g.nome], 'aria-label': 'Peso obiettivo di ' + g.nome,
        oninput: e => { pesi[g.nome] = Number(e.target.value); aggiornaPesi(); }, onchange: salvaPesi }),
      scritte[i].sotto);
  });
  const inVers = el('input', { class: 'input', inputmode: 'decimal', placeholder: 'Es. 500', value: P.versamento ? String(P.versamento).replace('.', ',') : '', 'aria-label': 'Prossimo versamento in euro',
    onchange: e => { P.versamento = parseNum(e.target.value) || ''; salvaPiano(P); } });
  // piano di accumulo
  const se = C.serie, ult = se.slice(-13);
  const mediaMese = ult.length > 1 ? Math.max(0, (ult[ult.length - 1].versato - ult[0].versato) / (ult.length - 1)) : 0;
  const A = { mensile: P.mensile !== null && P.mensile !== '' ? Number(P.mensile) : Math.round(mediaMese / 10) * 10, rend: Number(P.rend), anni: Math.max(1, Math.min(40, Number(P.anni) || 20)), obiettivo: Number(P.obiettivo) || 0 };
  const kOggi = kDi(C.oggi), kpiBox = el('div', { class: 'kpis', style: 'margin:12px 0' });
  const calcola = () => {
    const n = A.anni * 12, r = A.rend / 100;
    const centro = proiezione(C.valore, A.mensile, r, n), basso = proiezione(C.valore, A.mensile, r - 0.02, n), alto = proiezione(C.valore, A.mensile, r + 0.02, n);
    const versati = centro.map((_, k) => C.valore + A.mensile * k);
    const arrivo = A.obiettivo ? centro.findIndex(v => v >= A.obiettivo) : -1, rata = A.obiettivo ? rataPerObiettivo(C.valore, A.obiettivo, r, n) : null;
    const passo = Math.max(1, Math.round(n / 60)), idx = []; for (let k = 0; k <= n; k += passo) idx.push(k); if (idx[idx.length - 1] !== n) idx.push(n);
    return { n, centro, basso, alto, versati, arrivo, rata, idx };
  };
  const dati = X => ({ labels: X.idx.map(k => etichettaMese(kOggi + k)), datasets: [
    lineDs('Fascia alta', X.idx.map(k => Math.round(X.alto[k])), 'transparent', { fill: '+1', backgroundColor: 'rgba(38,168,138,.22)', pointHoverRadius: 0, order: 3 }),
    lineDs('Fascia bassa', X.idx.map(k => Math.round(X.basso[k])), 'transparent', { pointHoverRadius: 0, order: 3 }),
    lineDs('Valore stimato', X.idx.map(k => Math.round(X.centro[k])), css('--teal'), { borderWidth: 3, order: 0 }),
    lineDs('Versato', X.idx.map(k => Math.round(X.versati[k])), css('--muted'), { borderDash: [5, 4] })].concat(A.obiettivo ? [lineDs('Obiettivo', X.idx.map(() => A.obiettivo), css('--giallo'), { borderDash: [3, 3], borderWidth: 1.5 })] : []) });
  const scriviKpi = X => fill(kpiBox, [
    kpi('Tra ' + A.anni + (A.anni === 1 ? ' anno' : ' anni'), eur0(X.centro[X.n]), 'da ' + eur0(X.basso[X.n]) + ' a ' + eur0(X.alto[X.n])),
    kpi('Di cui versato', eur0(X.versati[X.n]), 'valore di oggi + versamenti'),
    A.obiettivo ? kpi('Obiettivo ' + eur0(A.obiettivo), X.arrivo >= 0 ? etichettaMese(kOggi + X.arrivo) : 'non raggiunto', X.arrivo >= 0 ? 'tra ' + (X.arrivo >= 12 ? Math.floor(X.arrivo / 12) + (X.arrivo >= 24 ? ' anni' : ' anno') + (X.arrivo % 12 ? ' e ' + (X.arrivo % 12) + ' mesi' : '') : X.arrivo + ' mesi') : 'in ' + A.anni + ' anni') : null,
    A.obiettivo ? kpi('Per arrivarci in ' + A.anni + ' anni', X.rata > 0 ? eur0(X.rata) + '/mese' : 'ci sei già', X.rata > 0 ? (X.rata > A.mensile ? eur0(X.rata - A.mensile) + ' in più di ora' : 'meno di quanto versi') : '') : null]);
  const aggiornaAccumulo = () => { const X = calcola(); scriviKpi(X); const c = S.charts.pianoChart; if (c) { const d = dati(X); c.data.labels = d.labels; d.datasets.forEach((ds, i) => { if (c.data.datasets[i]) c.data.datasets[i].data = ds.data; }); c.update('none'); } };
  const salvaAccumulo = () => { P.mensile = A.mensile; P.rend = A.rend; P.anni = A.anni; store.set('pianoInv', P); };
  const regola = (k, etichetta, min, max, step, fmt) => {
    const val = el('b', null, fmt(A[k]));
    return el('div', { class: 'piano-riga', style: '--colore:var(--teal)' },
      el('div', { class: 'piano-riga__testa' }, el('span', { class: 'voce__titolo' }, etichetta), val),
      cursore({ min, max, step, value: A[k], 'aria-label': etichetta, oninput: e => { A[k] = Number(e.target.value); val.textContent = fmt(A[k]); aggiornaAccumulo(); }, onchange: salvaAccumulo }));
  };
  const inObi = el('input', { class: 'input', inputmode: 'decimal', placeholder: 'Es. 100000', value: A.obiettivo ? String(A.obiettivo) : '', 'aria-label': 'Obiettivo in euro',
    onchange: e => { const x = parseNum(e.target.value); P.obiettivo = isFinite(x) && x > 0 ? x : ''; salvaAccumulo(); salvaPiano(P); } });
  fill(box, [
    el('div', { class: 'an-grid two' },
      card('', el('p', { class: 'ct' }, 'Ribilanciamento'),
        el('p', { class: 'cs' }, 'Scegli i pesi che vuoi avere: ti dico cosa comprare col prossimo versamento per avvicinarti, senza vendere'),
        el('div', { class: 'segmenti segmenti--teal', style: 'margin-bottom:12px' }, campi.map(([k, t]) =>
          el('button', { type: 'button', 'aria-pressed': P.campo === k ? 'true' : 'false', onclick: () => { P.campo = k; salvaPiano(P); } }, t))),
        gruppi.length ? el('div', { class: 'piano-righe' }, righe) : el('p', { class: 'note' }, 'Nessun titolo in portafoglio.'),
        somma,
        el('label', { class: 'campo', style: 'margin-top:10px' }, el('span', { class: 'etichetta' }, 'Prossimo versamento (€)'), inVers),
        !haPesi ? el('p', { class: 'note' }, 'Ho messo come obiettivo i pesi di oggi: spostali e restano salvati su questo dispositivo.') : null),
      card('', el('p', { class: 'ct' }, 'Piano di accumulo'),
        el('p', { class: 'cs' }, 'Quanto potrebbe valere il portafoglio continuando a versare ogni mese. La fascia va da 2 punti in meno a 2 in più del rendimento scelto.'),
        el('div', { class: 'piano-righe' },
          regola('mensile', 'Al mese', 0, Math.max(3000, Math.ceil(A.mensile * 2 / 100) * 100), 10, v => eur0(v)),
          regola('rend', 'Rendimento annuo', 0, 12, 0.5, v => v.toLocaleString('it-IT') + '%'),
          regola('anni', 'Anni', 1, 40, 1, v => v + (v === 1 ? ' anno' : ' anni'))),
        el('label', { class: 'campo', style: 'margin-top:10px' }, el('span', { class: 'etichetta' }, 'Obiettivo (€, facoltativo)'), inObi),
        kpiBox,
        legenda([{ t: 'Valore stimato', col: 'var(--teal)' }, { t: 'Versato', col: 'var(--muted)', dash: 1 }, { t: 'Fascia ±2 punti', col: 'rgba(38,168,138,.35)', bar: 1 }].concat(A.obiettivo ? [{ t: 'Obiettivo', col: 'var(--giallo)', dash: 1 }] : [])),
        chartBox('pianoChart', true),
        el('p', { class: 'note' }, 'Il rendimento è un\'ipotesi costante, al lordo di tasse e inflazione: i mercati non salgono in linea retta. Per un portafoglio molto azionario il 5% è un\'ipotesi prudente sul lungo periodo, non una promessa.')))
  ]);
  aggiornaPesi();
  const X = calcola(); scriviKpi(X);
  makeChart('pianoChart', { type: 'line', data: dati(X), options: optsIndex() });
}

/* ======================= SALUTE DEI DATI (08/12/2026) ======================= */
// Controlli automatici su operazioni (foglio Operazioni) e investimenti (ST01/ST02/ST03).
// Per le operazioni: Modifica, Elimina, Ignora (i falsi allarmi si salvano in AN01 con tipo "ignora").
let sdLoading = false;
S.sdUi = { aperti: {}, mostraIgnorati: false, mostraConfermati: false };

async function loadSalute(force, manual) {
  if (S.an) renderSalute(); else fill($('sdBody'), [sagome()]);
  const fresco = x => x && Date.now() - (x.ts || 0) < 3 * 60e3;
  if (sdLoading || (!force && fresco(S.an) && S.st1 && S.rend)) return;
  sdLoading = true; $('btnRefresh').classList.add('spin');
  try {
    const [, st, rd] = await Promise.all([
      caricaOperazioni(force),
      api('stockInit').catch(e => { if (e instanceof NetError) throw e; return null; }),
      api('rendimento').catch(e => { if (e instanceof NetError) throw e; return null; })
    ]);
    if (st) { S.st1 = { transazioni: st.transazioni, liste: st.liste, ts: Date.now() }; store.set('st1', S.st1); }
    if (rd) { S.rend = { transazioni: rd.transazioni, titoli: rd.titoli, storico: rd.storico, oggi: rd.oggi, ts: Date.now() }; store.set('rend', S.rend); }
    if (S.view === 'sd') renderSalute();
    if (manual) toast('Controlli aggiornati');
  } catch (e) {
    toast((e instanceof NetError ? 'Sei offline: ' : 'Errore: ') + e.message, !(e instanceof NetError));
    if (!S.an) fill($('sdBody'), [el('div', { class: 'card note' }, 'Controlli non disponibili: ' + e.message)]);
  } finally { sdLoading = false; $('btnRefresh').classList.remove('spin'); }
}

/* --- controlli --- */
const sdOps = () => S.an.ops.map(o => ({ d: o[0], conto: o[1], imp: o[2], fig: o[3], pad: o[4] || '', desc: o[5] || '', id: o[6], extra: o[7] || '' }));
function controlliOperazioni() {
  const ops = sdOps(), oggi = S.an.oggi, conti = new Set(S.an.conti), out = [];
  const giro = o => /^trasferiment/i.test(o.pad) || /^giroconto\s+(in|out)$/i.test(o.fig);
  // 1 doppioni esatti / probabili
  const gEsatti = {}, gSimili = {};
  ops.forEach(o => {
    const k = [o.d, o.conto, o.imp].join('|');
    (gSimili[k] = gSimili[k] || []).push(o);
    (gEsatti[k + '|' + norm(o.desc)] = gEsatti[k + '|' + norm(o.desc)] || []).push(o);
  });
  const esatti = Object.values(gEsatti).filter(g => g.length > 1);
  const giaEsatti = new Set(esatti.flat().map(o => o.id));
  const simili = Object.values(gSimili).filter(g => g.length > 1 && g.some(o => !giaEsatti.has(o.id)));
  out.push({ cod: 'dup', titolo: 'Possibili doppioni', liv: 'alto', gruppi: true,
    desc: 'Stessa data, stesso conto, stesso importo e stessa descrizione: probabilmente inserite due volte (per esempio a mano e poi con l\'import).',
    voci: esatti.map(g => ({ key: 'dup:' + g.map(o => o.id).sort().join(','), ops: g })) });
  out.push({ cod: 'sim', titolo: 'Da verificare: stesso giorno, conto e importo', liv: 'medio', gruppi: true,
    desc: 'Stessa data, conto e importo ma descrizione diversa: può essere un doppione scritto in due modi, oppure due spese uguali vere.',
    voci: simili.map(g => ({ key: 'sim:' + g.map(o => o.id).sort().join(','), ops: g })) });
  // 2 categorie
  out.push({ cod: 'nocat', titolo: 'Senza categoria', liv: 'alto', desc: 'Operazioni senza sottocategoria o senza categoria padre: finiscono fuori da grafici e analisi.',
    voci: ops.filter(o => !o.fig || !o.pad || o.pad === '—').map(o => ({ key: 'nocat:' + o.id, ops: [o] })) });
  if (S.cfg && S.cfg.categorie) out.push({ cod: 'catx', titolo: 'Categoria che non esiste più', liv: 'medio',
    desc: 'La sottocategoria non è tra quelle di DB_Dati (forse rinominata o cancellata).',
    soloFoglio: true,
    voci: (() => { const g = {}; ops.filter(o => o.fig && !padreOf[o.fig]).forEach(o => { (g[o.fig] = g[o.fig] || []).push(o); });
      return Object.keys(g).sort((x, y) => g[y].length - g[x].length).map(f => ({ key: 'catx:' + f, testo: f + ' (' + (g[f][0].pad || 'senza padre') + ')',
        sotto: g[f].length + (g[f].length === 1 ? ' operazione' : ' operazioni') + ' · ultima ' + fmtD(g[f].map(o => o.d).sort().pop()) + ' · rinominala nel foglio o ricreala in Categorie' })); })() });
  // 3 descrizione, date, conti
  out.push({ cod: 'nodesc', titolo: 'Senza descrizione', liv: 'basso', desc: 'Senza descrizione è difficile capire più avanti di cosa si tratta.',
    voci: ops.filter(o => !o.desc.trim()).map(o => ({ key: 'nodesc:' + o.id, ops: [o] })) });
  out.push({ cod: 'fut', titolo: 'Data nel futuro', liv: 'alto', desc: 'La data è successiva a oggi: di solito è un errore di battitura (anno o mese).',
    voci: ops.filter(o => o.d > oggi).map(o => ({ key: 'fut:' + o.id, ops: [o] })) });
  out.push({ cod: 'conto', titolo: 'Conto non in elenco', liv: 'alto', desc: 'Il conto non è nella scheda ContiCorrenti: saldi e cash flow per conto non lo vedono.',
    voci: ops.filter(o => !conti.has(o.conto)).map(o => ({ key: 'conto:' + o.id, ops: [o] })) });
  // 4 importi insoliti per sottocategoria
  const perFig = {};
  ops.filter(o => !giro(o) && o.fig).forEach(o => { (perFig[o.fig] = perFig[o.fig] || []).push(Math.abs(o.imp)); });
  const mediana = a => { const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const med = {}; Object.keys(perFig).forEach(f => { if (perFig[f].length >= 6) med[f] = mediana(perFig[f]); });
  out.push({ cod: 'imp', titolo: 'Importo molto diverso dal solito', liv: 'basso',
    desc: 'Più di 5 volte l\'importo tipico di quella sottocategoria (e oltre 150 € di differenza): può essere una virgola sbagliata, o una spesa davvero eccezionale.',
    voci: ops.filter(o => med[o.fig] && Math.abs(o.imp) > 5 * med[o.fig] && Math.abs(o.imp) - med[o.fig] > 150)
      .map(o => ({ key: 'imp:' + o.id, ops: [o], nota: 'di solito circa ' + eur0(med[o.fig]) })) });
  // 5 righe scartate dallo script
  out.push({ cod: 'scart', titolo: 'Righe con data o importo non validi', liv: 'alto', soloFoglio: true,
    desc: 'Righe del foglio Operazioni che grafici e analisi ignorano perché manca la data o l\'importo (o è zero). Vanno sistemate direttamente nel foglio.',
    voci: (S.an.scartate || []).map(r => ({ key: 'scart:' + r.id + ':' + r.row, testo: (r.desc || r.cat || '(senza descrizione)'),
      sotto: 'riga ' + r.row + (r.id !== '' ? ' · ID ' + r.id : '') + ' · ' + r.motivo + ' · ' + [r.data, r.conto, r.importo].filter(Boolean).join(' · ') })) });
  return out;
}
function controlliInvestimenti() {
  const out = [];
  if (S.st1) {
    const tr = S.st1.transazioni;
    out.push({ cod: 'st-val', titolo: 'Valore diverso da quantità × prezzo', liv: 'alto', soloFoglio: true,
      desc: 'In ST01 la colonna Valore non corrisponde a QTA × Prezzo_Unitario: controlla le due celle (a volte sono scambiate tra due righe).',
      voci: tr.filter(t => t.qta && t.prezzo && t.valore !== null && Math.abs(t.valore - t.qta * t.prezzo) > Math.max(0.05, Math.abs(t.qta * t.prezzo) * 0.005))
        .map(t => ({ key: 'st-val:' + t.id, testo: t.nome + ' · ' + fmtD(t.data), sotto: 'riga ' + t.row + ' · ' + t.qta.toLocaleString('it-IT') + ' × ' + eur(t.prezzo) + ' = ' + eur(t.qta * t.prezzo) + ' ma Valore = ' + eur(t.valore) })) });
    const anag = {};
    tr.forEach(t => { const a = anag[t.isin] || (anag[t.isin] = { nome: t.nome, campi: { Nome: new Set(), Tipologia: new Set(), Area: new Set(), Settore: new Set() } });
      a.campi.Nome.add(t.nome); a.campi.Tipologia.add(t.tipologia); a.campi.Area.add(t.area); a.campi.Settore.add(t.settore); });
    const incoer = [];
    Object.keys(anag).forEach(isin => Object.keys(anag[isin].campi).forEach(c => { const v = [...anag[isin].campi[c]].filter(Boolean);
      if (v.length > 1) incoer.push({ key: 'st-ana:' + isin + ':' + c, testo: anag[isin].nome + ' · ' + c, sotto: isin + ' · valori diversi: ' + v.join(' / ') }); }));
    out.push({ cod: 'st-ana', titolo: 'Stesso titolo descritto in modi diversi', liv: 'medio', soloFoglio: true,
      desc: 'Lo stesso ISIN ha nome, tipologia, area o settore diversi tra una riga e l\'altra di ST01: l\'allocazione lo conta in due gruppi.', voci: incoer });
  }
  if (S.rend) {
    const qta = {}; S.rend.transazioni.forEach(t => { qta[t[1]] = (qta[t[1]] || 0) + t[2] * t[3]; });
    const posseduti = Object.keys(qta).filter(i => qta[i] > 1e-9);
    const nome = i => (S.rend.titoli[i] || {}).nome || i;
    out.push({ cod: 'st-sto', titolo: 'Titolo senza prezzi storicizzati (ST03)', liv: 'medio', soloFoglio: true,
      desc: 'Il titolo è in portafoglio ma in ST03 non ci sono prezzi: la vista del patrimonio in BigQuery lo esclude dal valore. Controlla lo script che storicizza i prezzi.',
      voci: posseduti.filter(i => !(S.rend.storico[i] || []).length).map(i => ({ key: 'st-sto:' + i, testo: nome(i), sotto: i })) });
    out.push({ cod: 'st-live', titolo: 'Titolo senza prezzo live (ST02)', liv: 'medio', soloFoglio: true,
      desc: 'In ST02 manca il prezzo (o la formula dà errore): il valore di oggi usa l\'ultimo prezzo storicizzato.',
      voci: posseduti.filter(i => !(S.rend.titoli[i] || {}).prezzoLive).map(i => ({ key: 'st-live:' + i, testo: nome(i), sotto: i })) });
  }
  return out;
}

/* --- azioni --- */
function sdModifica(o) {
  startEdit({ id: o.id, row: 0, data: fmtD(o.d), iso: o.d, conto: o.conto, importo: o.imp, cat: o.fig, padre: o.pad, desc: o.desc, extra: o.extra });
}
async function sdElimina(btn, o) {
  if (!btn.classList.contains('confirm')) {
    btn.classList.add('confirm'); btn.textContent = 'Conferma';
    setTimeout(() => { if (btn.isConnected) { btn.classList.remove('confirm'); btn.textContent = 'Elimina'; } }, 3000);
    return;
  }
  btn.disabled = true; btn.textContent = '…';
  const ridisegna = () => { if (S.view === 'cerca') renderCerca(); else renderSalute(); };
  const togli = () => { S.an.ops = S.an.ops.filter(x => String(x[6]) !== String(o.id)); store.set('an', S.an); ridisegna(); };
  try {
    if (codaAttiva()) throw new NetError('in coda');
    const r = await api('delete', { row: 0, id: o.id });
    if (S.cfg && r.recent) { S.cfg.recent = r.recent; store.set('init', S.cfg); renderRecent(); }
    toast('Eliminata #' + o.id); datiCambiati(); S.an.ts = Date.now(); togli();
  } catch (e) {
    if (e instanceof NetError) { accoda({ t: 'delete', id: o.id, row: 0 }); toast(msgCoda(e, 'Eliminazione di #' + o.id + ' salvata')); togli(); }
    else { toast('Errore: ' + e.message, true); ridisegna(); }
  }
}
// stato di un avviso in AN01 (tipo "ignora"): 1 = ignorato, 2 = confermato (controllato ed è corretto), vuoto = da controllare
async function sdStato(key, valore) {
  try { await anSalva('ignora', key, valore); renderSalute(); toast(valore === 2 ? 'Confermato: è corretto' : valore === 1 ? 'Avviso ignorato' : 'Avviso di nuovo da controllare'); }
  catch (e) { toast((e instanceof NetError ? 'Sei offline: ' : 'Errore: ') + e.message, true); }
}

/* --- pagina --- */
// 09/12/2026: Salute dei dati e Giroconti sono due schede della stessa pagina Controlli (tavola H-Salute)
function ctrlSchede(v) {
  return el('div', { class: 'segmenti ctrl-schede' }, ...[['sd', 'Salute dei dati'], ['gc', 'Giroconti']].map(([k, t]) =>
    el('button', { type: 'button', 'aria-pressed': k === v ? 'true' : 'false', onclick: () => { if (k !== v) { S.da[k] = S.da[v]; go(k, true); } } }, t)));
}
function renderSalute() {
  if (!S.an) return;
  if (!S.an.imp.ignora) S.an.imp.ignora = {};
  const ign = S.an.imp.ignora, U = S.sdUi;
  const conId = S.an.ops.length && S.an.ops[0].length > 6;
  const sezioni = [{ nome: 'Operazioni', controlli: controlliOperazioni() }, { nome: 'Investimenti', controlli: controlliInvestimenti() }];
  let totale = 0, alti = 0, ignorati = 0, confermati = 0;
  sezioni.forEach(s => s.controlli.forEach(c => {
    c.attive = c.voci.filter(v => !ign[v.key]);
    c.ignorate = c.voci.filter(v => Number(ign[v.key]) === 1); c.confermate = c.voci.filter(v => Number(ign[v.key]) === 2);
    totale += c.attive.length; ignorati += c.ignorate.length; confermati += c.confermate.length; if (c.liv === 'alto') alti += c.attive.length;
  }));
  const rigaOp = (o, conAzioni) => {
    const del = el('button', { class: 'del', type: 'button' }, 'Elimina'); del.onclick = () => sdElimina(del, o);
    return el('div', { class: 'item' },
      el('span', { class: 'dot', style: 'background:' + (o.imp < 0 ? 'var(--s2)' : 'var(--in)') }),
      el('div', { class: 'm' }, el('div', { class: 'd' }, o.desc || '(senza descrizione)'),
        el('div', { class: 's' }, fmtD(o.d) + ' · ' + (o.fig || 'senza categoria') + ' · ' + o.conto + (o.id !== undefined ? ' · #' + o.id : ''))),
      el('div', { class: 'a' }, eur(o.imp)),
      conAzioni && conId ? el('div', { class: 'sd-az' }, el('button', { class: 'edit-btn sd-mod', type: 'button', onclick: () => sdModifica(o) }, 'Modifica'), del) : null);
  };
  const cardControllo = c => {
    const n = c.attive.length, aperto = U.aperti[c.cod], max = aperto ? 1e9 : 5;
    const lista = c.attive.concat(U.mostraConfermati ? c.confermate : [], U.mostraIgnorati ? c.ignorate : []);
    return el('div', { class: 'card sd-card' },
      el('div', { class: 'sd-head' },
        el('div', null, el('p', { class: 'ct' }, c.titolo), el('p', { class: 'cs' }, c.desc)),
        el('span', { class: 'sd-badge ' + (n ? 'ko liv-' + c.liv : 'ok') }, n ? String(n) : '✓')),
      !lista.length ? el('div', { class: 'note' }, 'Tutto in ordine.') :
        el('div', null, lista.slice(0, max).map(v => {
          const stato = Number(ign[v.key]) || 0, ignorata = stato > 0;
          const azIgn = stato ? el('div', { class: 'sd-stato' },
              el('span', { class: 'sd-tag ' + (stato === 2 ? 'conf' : 'ign') }, stato === 2 ? '✓ Confermato' : 'Ignorato'),
              el('button', { class: 'link sd-ign', type: 'button', onclick: () => sdStato(v.key, '') }, 'Annulla'))
            : el('div', { class: 'sd-stato' },
              el('button', { class: 'chip sm sd-conf', type: 'button', title: 'L\'ho controllato ed è corretto', onclick: () => sdStato(v.key, 2) }, '✓ Conferma'),
              el('button', { class: 'link sd-ign', type: 'button', title: 'Nascondi questo avviso', onclick: () => sdStato(v.key, 1) }, 'Ignora'));
          if (v.ops) return el('div', { class: 'sd-voce' + (stato === 1 ? ' ignorata' : stato === 2 ? ' confermata' : '') },
            v.ops.map(o => rigaOp(o, !ignorata)), el('div', { class: 'sd-foot' }, v.nota ? el('span', { class: 'hint' }, v.nota) : el('span'), azIgn));
          return el('div', { class: 'sd-voce' + (stato === 1 ? ' ignorata' : stato === 2 ? ' confermata' : '') },
            el('div', { class: 'item' }, el('div', { class: 'm' }, el('div', { class: 'd' }, v.testo), el('div', { class: 's' }, v.sotto)), azIgn));
        }),
        lista.length > 5 ? el('button', { class: 'link', type: 'button', onclick: () => { U.aperti[c.cod] = !aperto; renderSalute(); } },
          aperto ? 'Mostra meno' : 'Mostra tutti (' + lista.length + ')') : null),
      c.soloFoglio && n ? el('p', { class: 'note' }, 'Da correggere direttamente nel foglio ' + (c.cod.indexOf('st-') === 0 ? 'DB_Stock.' : c.cod === 'catx' ? 'Operazioni (o aggiungendo la sottocategoria in Categorie).' : 'Operazioni.')) : null);
  };
  fill($('sdBody'), [
    ctrlSchede('sd'),
    el('section', { class: 'tessera sd-sintesi' }, el('span', { class: 'sd-sintesi__ico' }, window.Icone ? svgIco(Icone.strumento('sd', 44)) : null),
      el('div', null, el('div', { class: 'sd-sintesi__titolo' }, totale ? totale + ' da controllare' : 'Tutto in ordine'),
        el('div', { class: 'voce__sotto' }, 'su ' + S.an.ops.length + ' operazioni' + (S.st1 ? ' e ' + titoliSt1().length + ' titoli' : '') + (alti ? ' · ' + alti + ' importanti' : '') + ' · aggiornato alle ' + new Date(S.an.ts).toTimeString().slice(0, 5)))),
    totale ? el('button', { type: 'button', class: 'bottone', onclick: () => go('carte') }, 'Risolvi uno alla volta') : null,
    el('div', { class: 'fila' },
      el('button', { class: 'chip chip--piccola', 'aria-pressed': U.mostraConfermati ? 'true' : 'false', type: 'button', onclick: () => { U.mostraConfermati = !U.mostraConfermati; renderSalute(); } }, 'Mostra i confermati · ' + confermati),
      el('button', { class: 'chip chip--piccola', 'aria-pressed': U.mostraIgnorati ? 'true' : 'false', type: 'button', onclick: () => { U.mostraIgnorati = !U.mostraIgnorati; renderSalute(); } }, 'Mostra gli ignorati · ' + ignorati)),
    !conId ? el('div', { class: 'warn', style: 'margin-top:12px' }, 'Aggiorna Code.gs per poter modificare ed eliminare le operazioni da questa pagina.') : null,
    ...sezioni.map(s => el('div', null, el('div', { class: 'sezione sd-sez' }, s.nome),
      s.controlli.length ? el('div', { class: 'an-grid' }, s.controlli.slice().sort((a, b) => (b.attive.length > 0) - (a.attive.length > 0)).map(cardControllo))
        : el('div', { class: 'card note' }, 'Dati degli investimenti non disponibili.')))
  ]);
  $('sdSrc').textContent = 'Fonte: foglio Operazioni e DB_Stock · aggiornato ' + new Date(S.an.ts).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }) + '.';
}

/* ======================= ACCESSO (08/12/2026) ======================= */
// Utente e password verificati dallo script (hash con sale nelle Proprietà dello script) e gettone di sessione.
// La password non viaggia in chiaro: qui diventa "dk" con PBKDF2 (210.000 passaggi).
// Impronta: sblocco rapido su questo dispositivo (WebAuthn, verifica sul telefono).
// Blocco automatico all'apertura e dopo 5 minuti in background.
// 09/12/2026: 600.000 passaggi (indicazione OWASP per PBKDF2-SHA256). Il numero viaggia dentro il sale
// ("i600000$…"): i sali vecchi senza prefisso restano a 210.000 e vengono aggiornati al primo accesso.
const PBKDF2_PASSI = 600000, PBKDF2_VECCHI = 210000, PWD_MIN = 12, BLOCCO_DOPO = 5 * 60e3;
const passiDelSale = sale => { const m = /^i(\d+)\$/.exec(sale || ''); return m ? +m[1] : PBKDF2_VECCHI; };
const nuovoSale = () => 'i' + PBKDF2_PASSI + '$' + b64u(crypto.getRandomValues(new Uint8Array(16)));
let accessoOk = false, avviato = false, nascostaDa = null, modoLock = 'accedi';
const te = new TextEncoder();
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64uDec = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
async function derivaDk(pwd, sale) {
  const k = await crypto.subtle.importKey('raw', te.encode(pwd), 'PBKDF2', false, ['deriveBits']);
  return b64u(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: te.encode(sale), iterations: passiDelSale(sale), hash: 'SHA-256' }, k, 256));
}
const sha256 = async t => b64u(await crypto.subtle.digest('SHA-256', te.encode(t)));
const nomeDispositivo = () => (/Android/i.test(navigator.userAgent) ? 'Android' : /iPhone|iPad/i.test(navigator.userAgent) ? 'iPhone/iPad' : 'Computer') + ' · ' + new Date().toLocaleDateString('it-IT');
const accLocale = () => store.get('auth', null); // { utente, sale, verif, bio, bioNo }

async function bioDisponibile() {
  if (NELL_APP) { try { return await invoke('impronta_disponibile'); } catch (e) { return false; } } // impronta di Android, non WebAuthn
  try { return !!(window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); } catch (e) { return false; }
}

/* --- schermata --- */
function mostraBlocco(modo, msg) {
  modoLock = modo;
  const a = accLocale();
  if (modo === 'crea') S.onb = true;
  const passo = { crea: 1, offerta: 2, aspetto: 3 }[modo], onb = !!S.onb && passo !== undefined;
  $('lockPunti').classList.toggle('hidden', !onb);
  $('lock').classList.toggle('onb', onb);
  fill($('lockPunti'), onb ? [0, 1, 2, 3].map(i => el('span', { class: i <= passo ? 'attivo' : '' })) : []);
  // 10/12/2026: nella schermata di accesso c'è l'icona dell'app; nei passi del primo avvio l'icona del passo
  const conIcona = passo === undefined;
  $('lockIcona').classList.toggle('lock-icona--app', conIcona);
  if (conIcona) $('lockIcona').innerHTML = '<img src="icons/icona.svg" width="96" height="96" alt="">';
  else if (window.Icone) $('lockIcona').innerHTML = Icone.strumento(modo === 'offerta' ? 'finger' : modo === 'aspetto' ? 'moon' : 'lock', 56);
  $('lockTema').classList.toggle('hidden', modo !== 'aspetto');
  $('pwdForza').classList.toggle('hidden', modo !== 'crea');
  if (modo === 'aspetto') aggiornaTemiOnb();
  document.body.classList.add('bloccata');
  $('lock').classList.remove('hidden');
  $('lockForm').classList.toggle('hidden', modo === 'offerta' || modo === 'aspetto');
  $('lockOffer').classList.toggle('hidden', modo !== 'offerta');
  $('lockPwd2Box').classList.toggle('hidden', modo !== 'crea');
  $('lockBio').classList.toggle('hidden', !(modo === 'accedi' && a && a.bio));
  $('lockPwd').autocomplete = modo === 'crea' ? 'new-password' : 'current-password';
  $('lockTitle').textContent = modo === 'crea' ? 'Scegli una password' : modo === 'offerta' ? 'Sblocca con l\'impronta' : modo === 'aspetto' ? 'Chiaro o scuro?' : 'Finanze';
  $('lockSub').textContent = modo === 'crea' ? 'Serve per aprire l\'app su ogni dispositivo. Non viaggia in chiaro: il telefono la trasforma prima di inviarla.'
    : modo === 'offerta' ? 'Così non devi scrivere la password ogni volta. L\'app si blocca da sola dopo 5 minuti in background.'
    : modo === 'aspetto' ? 'Puoi cambiarlo quando vuoi dal profilo.'
    : 'Inserisci utente e password' + (a && a.bio ? ', oppure usa l\'impronta.' : '.');
  $('lockBtn').textContent = modo === 'crea' ? 'Avanti' : 'Accedi';
  if (a && a.utente && !$('lockUser').value) $('lockUser').value = a.utente;
  $('lockPwd').value = ''; $('lockPwd2').value = ''; azzeraCampi('lockUser', 'lockPwd', 'lockPwd2');
  $('lockMsg').textContent = msg || '';
  if (modo === 'accedi' && a && a.bio && !msg) setTimeout(sbloccaConImpronta, 300); // provo subito l'impronta
  else setTimeout(() => ($('lockUser').value ? $('lockPwd') : $('lockUser')).focus(), 100);
}
function sblocca() {
  accessoOk = true;
  document.body.classList.remove('bloccata');
  $('lock').classList.add('hidden');
  $('lockPwd').value = ''; $('lockPwd2').value = ''; azzeraCampi('lockUser', 'lockPwd', 'lockPwd2');
  if (!avviato) { avviato = true; start(); } else { flushQueue(); eseguiAzioneIcona(); }
  renderAccesso();
}
function blocca() {
  if (!accLocale()) return; // accesso non configurato su questo dispositivo
  // nell'app: salvo, tolgo la chiave dalla memoria e riparto da archivio.js (password o impronta)
  if (NELL_APP && window.archivioAperto) { salvaArchivio(true).then(() => invoke('archivio_chiudi')).then(() => location.reload()); return; }
  accessoOk = false;
  mostraBlocco('accedi');
}

/* ======================= GESTI (10/12/2026) =======================
   Trascina verso il basso in cima alla pagina per aggiornare; scorri a destra o a sinistra per cambiare scheda
   (Investimenti, Controlli). Solo con il dito: col mouse restano il tasto Aggiorna e le schede. */
(function gesti() {
  const SOGLIA = 72;
  const ind = el('div', { id: 'trascina', class: 'trascina', 'aria-hidden': 'true' });
  ind.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 4v5h-5"/></svg>';
  document.body.appendChild(ind);
  let x0 = 0, y0 = 0, t0 = 0, modo = null, tira = 0, bersaglio = null;
  const scorreOrizz = n => { for (let e = n; e && e !== document.body; e = e.parentElement) { if (e.scrollWidth > e.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(e).overflowX)) return true; } return false; };
  const evita = n => !n || !n.closest || n.closest('input,textarea,select,canvas,.cursore,.foglio,#lock,.drawer,[data-no-gesti]') || document.body.classList.contains('bloccata');
  const schede = () => { const v = $('v-' + S.view); return v && !v.classList.contains('hidden') ? v.querySelector('.inv-schede .segmenti, .ctrl-schede') : null; };
  document.addEventListener('touchstart', e => {
    if (e.touches.length !== 1 || evita(e.target)) { modo = 'no'; return; }
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = Date.now(); modo = null; tira = 0; bersaglio = e.target;
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (modo === 'no' || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - x0, dy = e.touches[0].clientY - y0;
    if (!modo) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      if (dy > 0 && Math.abs(dy) > Math.abs(dx) * 1.5 && window.scrollY <= 0 && !$('btnRefresh').classList.contains('spin')) modo = 'aggiorna';
      else if (Math.abs(dx) > Math.abs(dy) * 2 && schede() && !scorreOrizz(bersaglio)) modo = 'scheda';
      else { modo = 'no'; return; }
    }
    if (modo === 'aggiorna') {
      tira = Math.min(120, dy * 0.5);
      ind.style.transform = 'translate(-50%,' + (tira - 44) + 'px) rotate(' + (tira * 3) + 'deg)';
      ind.style.opacity = Math.min(1, tira / SOGLIA);
      ind.classList.toggle('trascina--pronto', tira >= SOGLIA);
    }
  }, { passive: true });
  const chiudi = () => { ind.classList.remove('trascina--pronto'); ind.style.transform = ''; ind.style.opacity = ''; };
  document.addEventListener('touchend', e => {
    if (modo === 'aggiorna') {
      if (tira >= SOGLIA) {
        ind.classList.add('trascina--gira'); ind.style.transform = 'translate(-50%,24px)'; ind.style.opacity = 1;
        aggiornaVista(true);
        const fine = () => { if ($('btnRefresh').classList.contains('spin')) return setTimeout(fine, 150); ind.classList.remove('trascina--gira'); chiudi(); };
        setTimeout(fine, 300);
      } else chiudi();
    } else if (modo === 'scheda') {
      const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 2 && Date.now() - t0 < 700) {
        const box = schede(), b = box ? [...box.querySelectorAll('button')] : [], i = b.findIndex(x => x.getAttribute('aria-pressed') === 'true');
        const j = i + (dx < 0 ? 1 : -1);
        if (i >= 0 && j >= 0 && j < b.length) b[j].click();
      }
    }
    modo = null;
  }, { passive: true });
})();

/* --- avvio --- */
async function avviaConAccesso() {
  if (inProva()) { $('lockUser').value = 'Prova'; S.onb = false; sblocca(); return; } // modalità prova: niente password
  if (NELL_APP && window.archivioAperto && accLocale()) { sblocca(); return; } // la password l'ha già chiesta archivio.js
  if (accLocale()) { mostraBlocco('accedi'); return; }
  try {
    const st = await api('authStato');
    if (st.configurato) { if (st.utente) $('lockUser').value = st.utente; mostraBlocco('accedi'); }
    else mostraBlocco('crea');
  } catch (e) {
    // 09/12/2026: senza verifica non si entra (prima offline o con Code.gs vecchio l'app si apriva senza password)
    mostraBlocco('accedi', e instanceof NetError ? 'Sei offline: per il primo accesso serve la rete.'
      : /sconosciuta/i.test(e.message) ? 'Aggiorna Code.gs: questa versione dell\'app richiede l\'accesso con password.' : e.message);
  }
}

/* --- accedi / crea --- */
$('lockForm').onsubmit = async ev => {
  ev.preventDefault();
  const utente = $('lockUser').value.trim(), pwd = $('lockPwd').value, btn = $('lockBtn'), msg = $('lockMsg');
  msg.textContent = '';
  if (!verificaCampi(...(modoLock === 'crea' ? ['lockUser', 'lockPwd', 'lockPwd2'] : ['lockUser', 'lockPwd']))) return;
  btn.disabled = true; msg.textContent = ''; btn.textContent = modoLock === 'crea' ? 'Creazione…' : 'Verifica…';
  try {
    let sale, r;
    if (modoLock === 'crea') {
      sale = nuovoSale();
      const dk = await derivaDk(pwd, sale);
      r = await api('authCrea', { utente, sale, dk, dispositivo: nomeDispositivo() });
      await archivioConPassword(pwd);
      await accessoRiuscito(r, utente, sale, dk);
    } else {
      const loc = accLocale();
      try {
        sale = (await api('authSale', { utente })).sale;
        const dk = await derivaDk(pwd, sale);
        r = await api('login', { utente, dk, dispositivo: nomeDispositivo() });
        if (passiDelSale(sale) < PBKDF2_PASSI) {
          // password con la protezione vecchia: la ricalcolo con più passaggi (stessa password, sale nuovo)
          try {
            const saleNuovo = nuovoSale(), dkNuova = await derivaDk(pwd, saleNuovo);
            store.set('tok', r.token);
            r = await api('cambiaPassword', { dkVecchia: dk, saleNuovo, dkNuova, dispositivo: nomeDispositivo() });
            sale = saleNuovo;
            await archivioConPassword(pwd);
            await accessoRiuscito(r, utente, sale, dkNuova);
            return;
          } catch (e2) { /* aggiornamento non riuscito: entro comunque con la protezione vecchia */ }
        }
        await archivioConPassword(pwd);
        await accessoRiuscito(r, utente, sale, dk);
      } catch (e) {
        // offline: verifico la password con l'impronta locale salvata all'ultimo accesso (il gettone resta quello di prima)
        if (!(e instanceof NetError) || !loc || !loc.verif || loc.utente.toLowerCase() !== utente.toLowerCase()) throw e;
        const dk = await derivaDk(pwd, loc.sale);
        if (await sha256(dk + ':locale') !== loc.verif) throw new Error('Utente o password errati');
        toast('Sei offline: sbloccata con la password salvata su questo telefono');
        sblocca();
      }
    }
  } catch (e) {
    if (!(e instanceof NetError) && /password|utente/i.test(e.message)) { statoCampo($('lockPwd'), 'errore', e.message + '.'); $('lockPwd').focus(); }
    else msg.textContent = e instanceof NetError ? 'Sei offline: per il primo accesso serve la rete.' : e.message;
  } finally {
    btn.disabled = false; btn.textContent = modoLock === 'crea' ? 'Avanti' : 'Accedi';
  }
};
// 09/12/2026: nell'app l'archivio cifrato usa la stessa password dell'accesso. La prima volta lo crea;
// le volte dopo lo riavvolge con la password appena verificata dallo script (anche se cambiata altrove).
async function archivioConPassword(pwd) {
  if (!NELL_APP) return;
  if (window.archivioAperto) { await invoke('archivio_imposta_password', { password: pwd }); return; }
  await invoke('archivio_crea', { password: pwd, dati: JSON.stringify(memoria) });
  window.archivioAperto = true;
}
async function accessoRiuscito(r, utente, sale, dk) {
  store.set('tok', r.token);
  const prima = accLocale() || {};
  store.set('auth', Object.assign({}, prima, { utente: r.utente || utente, sale, verif: await sha256(dk + ':locale') }));
  const a = accLocale();
  if (!a.bio && !a.bioNo && await bioDisponibile()) { mostraBlocco('offerta'); return; }
  dopoImpronta();
}
// primo avvio: dopo l'impronta si sceglie l'aspetto, poi si entra
function dopoImpronta() { if (S.onb) mostraBlocco('aspetto'); else sblocca(); }
function aggiornaTemiOnb() { const t = store.get('theme', 'auto'); document.querySelectorAll('.tema-scelta').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === t ? 'true' : 'false')); }
document.querySelectorAll('.tema-scelta').forEach(b => { b.onclick = () => { applyTheme(b.dataset.v, true); aggiornaTemiOnb(); }; });
$('lockInizia').onclick = () => { S.onb = false; sblocca(); };
// misura della password nuova: lunghezza e varietà dei caratteri
$('lockPwd').addEventListener('input', () => {
  if (modoLock !== 'crea') return;
  const p = $('lockPwd').value, tipi = [/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z\d]/].filter(x => x.test(p)).length;
  const punti = !p ? 0 : p.length < PWD_MIN ? 1 : Math.min(4, 2 + (p.length >= 16) + (tipi >= 3));
  const testi = ['', 'troppo corta', 'sufficiente', 'buona', 'ottima'], col = ['traccia', 'rosso', 'giallo', 'verde', 'verde'][punti];
  $('pwdForza').querySelectorAll('.forza__barre span').forEach((x, i) => { x.style.background = i < punti ? 'var(--' + col + ')' : ''; });
  const t = $('pwdForza').querySelector('.forza__testo'); t.textContent = p ? p.length + ' caratteri · ' + testi[punti] : ''; t.style.color = 'var(--' + col + '-testo, var(--muto))';
});

// 10/12/2026: messaggi sotto i campi dell'accesso (le regole della password nuova valgono solo quando la crei)
regolaCampo($('lockUser'), v => v.trim() ? '' : 'Scrivi il nome utente.');
regolaCampo($('lockPwd'), v => !v ? 'Scrivi la password.' : modoLock === 'crea' && v.length < PWD_MIN ? 'Mancano ' + (PWD_MIN - v.length) + ' caratteri: ne servono almeno ' + PWD_MIN + '.' : '');
regolaCampo($('lockPwd2'), v => !v ? 'Ripeti la password.' : v !== $('lockPwd').value ? 'Le due password non coincidono.' : '', 'Le password coincidono.');
$('lockPwd').addEventListener('input', () => { if ($('lockPwd2').value) $('lockPwd2')._verifica(); });
regolaCampo($('pwdOld'), v => v ? '' : 'Scrivi la password attuale.');
regolaCampo($('pwdNew'), v => !v ? 'Scrivi la nuova password.' : v.length < PWD_MIN ? 'Mancano ' + (PWD_MIN - v.length) + ' caratteri: ne servono almeno ' + PWD_MIN + '.' : '', v => v.length + ' caratteri: va bene.');
regolaCampo($('pwdNew2'), v => !v ? 'Ripeti la nuova password.' : v !== $('pwdNew').value ? 'Le due password non coincidono.' : '', 'Le password coincidono.');
$('pwdNew').addEventListener('input', () => { if ($('pwdNew2').value) $('pwdNew2')._verifica(); });

/* --- impronta --- */
async function attivaImpronta() {
  if (NELL_APP) { await invoke('archivio_impronta', { attiva: true }); store.set('auth', Object.assign({}, accLocale(), { bio: 'app', bioNo: false })); return; }
  const a = accLocale();
  const cred = await navigator.credentials.create({ publicKey: {
    challenge: crypto.getRandomValues(new Uint8Array(32)),
    rp: { name: 'Finanze' },
    user: { id: crypto.getRandomValues(new Uint8Array(16)), name: a.utente, displayName: a.utente },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
    timeout: 60000 } });
  store.set('auth', Object.assign({}, accLocale(), { bio: b64u(cred.rawId), bioNo: false }));
}
async function sbloccaConImpronta() {
  const a = accLocale();
  if (!a || !a.bio || accessoOk) return;
  if (NELL_APP) {
    // sessione scaduta: l'impronta non basta, lo script vuole la password
    if (!store.get('tok', null)) { mostraBlocco('accedi', 'Sessione scaduta: entra con la password.'); return; }
    try { await invoke('archivio_apri_impronta'); sblocca(); } catch (e) { $('lockMsg').textContent = 'Impronta non riuscita: usa la password.'; }
    return;
  }
  try {
    await navigator.credentials.get({ publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      allowCredentials: [{ type: 'public-key', id: b64uDec(a.bio) }],
      userVerification: 'required', timeout: 60000 } });
    if (!store.get('tok', null)) { mostraBlocco('accedi', 'Sessione scaduta: entra con la password.'); return; }
    sblocca();
  } catch (e) {
    $('lockMsg').textContent = e.name === 'NotAllowedError' ? '' : 'Impronta non disponibile: usa la password.';
  }
}
$('lockBio').onclick = sbloccaConImpronta;
$('lockOfferSi').onclick = async () => {
  try { await attivaImpronta(); toast('Impronta attivata su questo telefono'); }
  catch (e) { toast('Impronta non attivata: ' + (e.name === 'NotAllowedError' ? 'annullato' : e.message), true); }
  dopoImpronta();
};
$('lockOfferNo').onclick = () => { store.set('auth', Object.assign({}, accLocale(), { bioNo: true })); dopoImpronta(); };

/* --- blocco automatico dopo 5 minuti in background --- */
document.addEventListener('visibilitychange', () => {
  if (document.hidden) nascostaDa = Date.now();
  else if (accessoOk && nascostaDa && Date.now() - nascostaDa > BLOCCO_DOPO) blocca();
  // 10/12/2026: tornando nell'app dopo un po' i dati si aggiornano da soli, senza toccare niente
  else if (accessoOk && avviato && Date.now() - (store.get('lastSync', 0) || 0) > 5 * 60e3) aggiornaVista(false);
  if (!document.hidden) renderAggiornato();
});

/* --- sessione scaduta (risposta dello script) --- */
function sessioneScaduta(m) {
  store.del('tok');
  if (accessoOk || !$('lock').classList.contains('hidden')) { accessoOk = false; mostraBlocco('accedi', m.replace(/^SESSIONE:\s*/, '').replace(/^./, c => c.toUpperCase())); }
}

/* --- Impostazioni › Accesso --- */
async function renderAccesso() {
  const box = $('accBox'); if (!box) return;
  const a = accLocale();
  const riga = (k, ...v) => el('div', { class: 'riga' }, el('span', { class: 'k' }, k), el('span', null, ...v));
  if (!a) { fill($('accStato'), [riga('Stato', el('span', { class: 'no' }, 'non attivo'), ' · aggiorna Code.gs e riapri l\'app per creare utente e password')]); fill($('accAzioni'), []); return; }
  const bioOk = await bioDisponibile();
  fill($('accStato'), [
    riga('Utente', el('b', null, a.utente)),
    riga('Impronta', a.bio ? el('span', { class: 'ok' }, 'attiva su questo dispositivo') : bioOk ? 'non attiva' : 'non disponibile su questo dispositivo'),
    riga('Blocco', 'all\'apertura e dopo 5 minuti in background')]);
  const esciTutti = el('button', { class: 'btn ghost', type: 'button' }, 'Esci da tutti i dispositivi');
  esciTutti.onclick = async () => {
    if (!confirmTwice(esciTutti, 'Sicuro? Tocca di nuovo')) return;
    try { await api('logoutTutti'); } catch (e) { toast('Errore: ' + e.message, true); return; }
    store.del('tok'); closeSetup(); accessoOk = false; mostraBlocco('accedi', 'Sei uscito da tutti i dispositivi: entra di nuovo con la password.');
  };
  fill($('accAzioni'), [
    el('button', { class: 'btn ghost', type: 'button', onclick: () => { closeSetup(); blocca(); } }, 'Blocca ora'),
    a.bio ? el('button', { class: 'btn ghost', type: 'button', onclick: async () => {
      if (NELL_APP) try { await invoke('archivio_impronta', { attiva: false }); } catch (e) { toast('Errore: ' + e, true); return; }
      store.set('auth', Object.assign({}, a, { bio: null, bioNo: true })); toast('Impronta disattivata'); renderAccesso(); } }, 'Disattiva impronta')
      : bioOk ? el('button', { class: 'btn ghost', type: 'button', onclick: async () => {
        try { await attivaImpronta(); toast('Impronta attivata'); } catch (e) { toast('Impronta non attivata', true); } renderAccesso(); } }, 'Attiva impronta') : null,
    el('button', { class: 'btn ghost', type: 'button', onclick: () => $('pwdForm').classList.toggle('hidden') }, 'Cambia password'),
    esciTutti]);
}
$('pwdForm').onsubmit = async ev => {
  ev.preventDefault();
  const a = accLocale(), vecchia = $('pwdOld').value, nuova = $('pwdNew').value, msg = $('pwdMsg');
  msg.textContent = '';
  if (!verificaCampi('pwdOld', 'pwdNew', 'pwdNew2')) return;
  msg.textContent = 'Aggiornamento…';
  try {
    const sale = (await api('authSale', { utente: a.utente })).sale;
    const dkVecchia = await derivaDk(vecchia, sale);
    const saleNuovo = nuovoSale(), dkNuova = await derivaDk(nuova, saleNuovo);
    const r = await api('cambiaPassword', { dkVecchia, saleNuovo, dkNuova, dispositivo: nomeDispositivo() });
    store.set('tok', r.token);
    store.set('auth', Object.assign({}, accLocale(), { sale: saleNuovo, verif: await sha256(dkNuova + ':locale') }));
    await archivioConPassword(nuova);
    ['pwdOld', 'pwdNew', 'pwdNew2'].forEach(id => { $(id).value = ''; });
    azzeraCampi('pwdOld', 'pwdNew', 'pwdNew2');
    $('pwdForm').classList.add('hidden'); msg.textContent = '';
    toast('Password cambiata: gli altri dispositivi dovranno accedere di nuovo');
  } catch (e) { msg.textContent = (e instanceof NetError ? 'Sei offline: ' : '') + e.message; }
};

/* ======================= RICERCA NELLO STORICO (08/12/2026) ======================= */
// Cerca tra tutte le operazioni (dati dell'azione 'analisi'): testo libero + filtri, totali,
// grafico mese per mese, elenco con Modifica/Elimina ed esportazione CSV.
S.cerUi = { q: '', periodo: 'tutto', dal: '', al: '', conto: 'tutti', cat: 'tutte', tipo: 'tutte', min: '', max: '', ord: 'data', n: 50 };
let cerLoading = false, cerTimer = null;

async function loadCerca(force, manual) {
  if (S.an) renderCerca(); else fill($('cerBody'), [sagome()]);
  if (cerLoading || (!force && S.an && Date.now() - (S.an.ts || 0) < 3 * 60e3)) return;
  cerLoading = true; $('btnRefresh').classList.add('spin');
  try {
    await caricaOperazioni(force);
    if (S.view === 'cerca') renderCerca();
    if (manual) toast('Operazioni aggiornate');
  } catch (e) {
    toast((e instanceof NetError ? 'Sei offline: ' : 'Errore: ') + e.message, !(e instanceof NetError));
    if (!S.an) fill($('cerBody'), [el('div', { class: 'card note' }, 'Ricerca non disponibile: ' + e.message)]);
  } finally { cerLoading = false; $('btnRefresh').classList.remove('spin'); }
}

function filtraCerca() {
  const U = S.cerUi, oggi = S.an.oggi;
  const parole = norm(U.q).split(' ').filter(Boolean);
  let dal = '', al = '';
  if (U.periodo === '12m') { const d = new Date(oggi); d.setFullYear(d.getFullYear() - 1); dal = iso(d); }
  else if (U.periodo === 'mese') dal = oggi.slice(0, 8) + '01';
  else if (/^\d{4}$/.test(U.periodo)) { dal = U.periodo + '-01-01'; al = U.periodo + '-12-31'; }
  else if (U.periodo === 'date') { dal = U.dal; al = U.al; }
  const min = parseNum(U.min), max = parseNum(U.max);
  const [tc, nc] = U.cat === 'tutte' ? [null, null] : [U.cat.slice(0, 1), U.cat.slice(2)];
  return sdOps().filter(o => {
    if (dal && o.d < dal) return false;
    if (al && o.d > al) return false;
    if (U.conto !== 'tutti' && o.conto !== U.conto) return false;
    if (tc === 'P' && o.pad !== nc) return false;
    if (tc === 'F' && o.fig !== nc) return false;
    if (U.tipo === 'uscite' && o.imp >= 0) return false;
    if (U.tipo === 'entrate' && o.imp <= 0) return false;
    if (isFinite(min) && Math.abs(o.imp) < min) return false;
    if (isFinite(max) && Math.abs(o.imp) > max) return false;
    if (parole.length) { const t = norm([o.desc, o.extra, o.fig, o.pad, o.conto].join(' ')); if (!parole.every(w => t.indexOf(w) >= 0)) return false; }
    return true;
  });
}

function esportaCsv(lista, nome) {
  const q = v => '"' + String(v === null || v === undefined ? '' : v).replace(/"/g, '""') + '"';
  // 08/12/2026: un testo che inizia con = + - @ diventerebbe una formula aprendo il file con Excel
  const t = v => { v = String(v === null || v === undefined ? '' : v); return q(/^[=+\-@]/.test(v) ? "'" + v : v); };
  const righe = [['ID', 'Data', 'Conto', 'Importo', 'Categoria', 'Sottocategoria', 'Descrizione', 'Extra'].map(q).join(';')]
    .concat(lista.map(o => [q(o.id), q(fmtD(o.d)), t(o.conto), q(String(o.imp).replace('.', ',')), t(o.pad), t(o.fig), t(o.desc), t(o.extra)].join(';')));
  const blob = new Blob(['﻿' + righe.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = el('a', { href: URL.createObjectURL(blob), download: (nome || 'ricerca-operazioni') + '-' + S.an.oggi + '.csv' });
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  toast('Esportate ' + lista.length + ' operazioni in CSV');
}

// 09/12/2026: Ricerca come la tavola H-Filtri: campo di ricerca, pannello dei filtri a chip, risultati per giorno o per mese
const CER_VUOTO = { q: '', periodo: 'tutto', dal: '', al: '', conto: 'tutti', cat: 'tutte', tipo: 'tutte', min: '', max: '', n: 50 };
function renderCerca() {
  if (!S.an) return;
  chartDefaults();
  const U = S.cerUi, ops = sdOps();
  if (U.raggr === undefined) U.raggr = 'giorno';
  const anni = [...new Set(ops.map(o => o.d.slice(0, 4)))].sort().reverse();
  const padri = {}, nPad = {}; ops.forEach(o => { if (o.pad) { (padri[o.pad] = padri[o.pad] || new Set()).add(o.fig); nPad[o.pad] = (nPad[o.pad] || 0) + 1; } });
  const ch = (k, v) => { U[k] = v; U.n = 50; renderCerca(); };
  const attivi = [U.periodo !== 'tutto', U.conto !== 'tutti', U.cat !== 'tutte', U.tipo !== 'tutte', !!(U.min || U.max)].filter(Boolean).length;
  // il campo di testo si crea una volta sola: non deve perdere il fuoco mentre scrivi
  if (!$('cerQ')) {
    const q = el('input', { id: 'cerQ', type: 'search', placeholder: 'Cerca: amazon, pizza, bolletta…', value: U.q, autocomplete: 'off', 'aria-label': 'Cerca' });
    q.oninput = () => { clearTimeout(cerTimer); cerTimer = setTimeout(() => { U.q = q.value; U.n = 50; renderCerca(); }, 200); };
    fill($('cerFiltri'), [el('label', { class: 'cerca' }, svgIco(lenteSvg), q), el('div', { id: 'cerSel', class: 'fila fila--scorre' })]);
  }
  const chip = (t, on, fn, extra) => el('button', { type: 'button', class: 'chip chip--piccola chip--blu', 'aria-pressed': on ? 'true' : 'false', onclick: fn }, extra || null, t);
  const etPer = { tutto: 'Tutto il periodo', mese: 'Questo mese', '12m': 'Ultimi 12 mesi', date: 'Dal… al…' }[U.periodo] || 'Anno ' + U.periodo;
  const etCat = U.cat === 'tutte' ? null : U.cat.slice(2);
  // riga riassuntiva: Filtri apre il pannello, i filtri attivi si tolgono con un tocco
  fill($('cerSel'), [
    el('button', { type: 'button', class: 'chip chip--piccola', 'aria-expanded': U.pannello ? 'true' : 'false', onclick: () => { U.pannello = !U.pannello; renderCerca(); } },
      svgIco('<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"><path d="M4 6h16M7 12h10M10 18h4"/></svg>'), 'Filtri' + (attivi ? ' · ' + attivi : '')),
    U.periodo !== 'tutto' ? chip(etPer + ' ✕', true, () => ch('periodo', 'tutto')) : null,
    U.tipo !== 'tutte' ? chip((U.tipo === 'uscite' ? 'Uscite' : 'Entrate') + ' ✕', true, () => ch('tipo', 'tutte')) : null,
    U.conto !== 'tutti' ? chip(U.conto + ' ✕', true, () => ch('conto', 'tutti')) : null,
    etCat ? chip(etCat + ' ✕', true, () => ch('cat', 'tutte')) : null,
    U.min || U.max ? chip((U.min ? 'da ' + U.min + ' €' : '') + (U.min && U.max ? ' ' : '') + (U.max ? 'a ' + U.max + ' €' : '') + ' ✕', true, () => { U.min = ''; U.max = ''; ch('n', 50); }) : null]);

  const lista = filtraCerca();
  const usc = lista.filter(o => o.imp < 0).reduce((t, o) => t - o.imp, 0), ent = lista.filter(o => o.imp > 0).reduce((t, o) => t + o.imp, 0);
  const ord = lista.slice().sort(U.ord === 'importo' ? (a, b) => Math.abs(b.imp) - Math.abs(a.imp) : (a, b) => b.d.localeCompare(a.d) || (b.id - a.id));

  // pannello dei filtri (tavola H-Filtri)
  const seg = (k, voci) => el('div', { class: 'segmenti segmenti--blu' }, ...voci.map(([v, t]) => el('button', { type: 'button', 'aria-pressed': U[k] === v ? 'true' : 'false', onclick: () => ch(k, v) }, t)));
  const gruppo = (t, ...c) => el('div', { class: 'cer-gruppo' }, el('div', { class: 'etichetta' }, t), ...c);
  const padriOrd = Object.keys(padri).sort((a, b) => nPad[b] - nPad[a]);
  const padreSel = U.cat.slice(0, 2) === 'P:' ? U.cat.slice(2) : U.cat.slice(0, 2) === 'F:' ? (ops.find(o => o.fig === U.cat.slice(2)) || {}).pad : null;
  const visibili = U.tuttePadri ? padriOrd : padriOrd.slice(0, 4).concat(padreSel && padriOrd.slice(0, 4).indexOf(padreSel) < 0 ? [padreSel] : []);
  const numIn = (k, ph) => { const i = el('input', { class: 'input', inputmode: 'decimal', placeholder: ph, value: U[k], 'aria-label': ph }); i.onchange = () => ch(k, i.value.trim()); return i; };
  const dIn = (k, lab) => { const i = el('input', { class: 'input', type: 'date', value: U[k], 'aria-label': lab }); i.onchange = () => ch(k, i.value); return i; };
  const pannello = U.pannello ? el('section', { class: 'tessera cer-pannello' },
    el('div', { class: 'tessera__testa' }, el('span', { class: 'tessera__titolo', style: 'font-size:20px' }, 'Filtri'),
      el('button', { type: 'button', class: 'cer-azzera', onclick: () => { Object.assign(U, CER_VUOTO, { pannello: true }); $('cerQ').value = ''; renderCerca(); } }, 'Azzera')),
    gruppo('Periodo', el('div', { class: 'fila' }, ...[['tutto', 'Tutto'], ['mese', 'Questo mese'], ['12m', 'Ultimi 12 mesi']].concat(anni.slice(0, 3).map(y => [y, y]), [['date', 'Dal… al…']]).map(([v, t]) => chip(t, U.periodo === v, () => ch('periodo', v)))),
      U.periodo === 'date' ? el('div', { class: 'griglia', style: 'margin-top:8px' }, dIn('dal', 'Dal'), dIn('al', 'Al')) : null),
    gruppo('Tipo', seg('tipo', [['tutte', 'Tutte'], ['uscite', 'Uscite'], ['entrate', 'Entrate']])),
    gruppo('Conto', el('div', { class: 'fila' }, chip('Tutti', U.conto === 'tutti', () => ch('conto', 'tutti')), ...S.an.conti.map(c => chip(c, U.conto === c, () => ch('conto', c))))),
    gruppo('Categoria', el('div', { class: 'fila' }, chip('Tutte', U.cat === 'tutte', () => ch('cat', 'tutte')),
      ...visibili.map(p => chip(p, padreSel === p, () => ch('cat', padreSel === p ? 'tutte' : 'P:' + p), el('span', { class: 'cer-ico' }, icoCategoria(p)))),
      padriOrd.length > 4 ? el('button', { type: 'button', class: 'chip chip--piccola', onclick: () => { U.tuttePadri = !U.tuttePadri; renderCerca(); } }, U.tuttePadri ? 'meno' : '··· + altre') : null),
      padreSel && padri[padreSel] && padri[padreSel].size > 1 ? el('div', { class: 'fila cer-figli' }, ...[...padri[padreSel]].sort().map(f => chip(f, U.cat === 'F:' + f, () => ch('cat', U.cat === 'F:' + f ? 'P:' + padreSel : 'F:' + f)))) : null),
    gruppo('Importo', el('div', { class: 'griglia' }, el('div', { class: 'campo' }, el('span', { class: 'etichetta' }, 'Da'), numIn('min', '0 €')), el('div', { class: 'campo' }, el('span', { class: 'etichetta' }, 'A'), numIn('max', 'nessun limite')))),
    gruppo('Ordina', seg('ord', [['data', 'Più recenti'], ['importo', 'Importo più alto']])),
    gruppo('Raggruppa', seg('raggr', [['giorno', 'Per giorno'], ['mese', 'Mese per mese']])),
    el('button', { type: 'button', class: 'bottone', onclick: () => { U.pannello = false; renderCerca(); } }, lista.length ? 'Mostra ' + lista.length + (lista.length === 1 ? ' movimento' : ' movimenti') : 'Nessun movimento'),
    lista.length ? el('button', { type: 'button', class: 'bottone bottone--fantasma', onclick: () => esportaCsv(ord) }, 'Esporta CSV dei risultati') : null) : null;

  // mesi per il grafico
  const M = {}; lista.forEach(o => { const k = o.d.slice(0, 7); const m = M[k] || (M[k] = { u: 0, e: 0 }); if (o.imp < 0) m.u -= o.imp; else m.e += o.imp; });
  const ks = Object.keys(M).sort(); const mesi = [];
  if (ks.length) { let [y, m] = ks[0].split('-').map(Number); const [y2, m2] = ks[ks.length - 1].split('-').map(Number);
    while (y < y2 || (y === y2 && m <= m2)) { mesi.push(y + '-' + String(m).padStart(2, '0')); m++; if (m > 12) { m = 1; y++; } } }
  const nMesi = mesi.length || 1, conUsc = usc > 0, conEnt = ent > 0, filtrato = attivi || U.q;
  // righe come in Movimenti, raggruppate per giorno o per mese; un tocco apre la modifica
  const riga = o => el('a', { href: '#', class: 'voce', onclick: e => { e.preventDefault(); if (o.id !== undefined) sdModifica(o); } },
    el('span', { class: 'icona-tessera' }, icoCategoria(o.fig, o.pad, o.desc)),
    el('div', { class: 'voce__testi' }, el('div', { class: 'voce__titolo' }, o.desc || o.fig || '(senza descrizione)'), el('div', { class: 'voce__sotto' }, (o.fig || 'senza categoria') + ' · ' + o.conto)),
    el('span', { class: 'voce__valore' + (o.imp > 0 ? ' t-verde' : '') }, conSegno(o.imp)));
  const gruppi = [];
  if (U.ord === 'importo') gruppi.push({ t: 'Per importo', ops: ord.slice(0, U.n) });
  else ord.slice(0, U.n).forEach(o => {
    const k = U.raggr === 'mese' ? o.d.slice(0, 7) : o.d, g = gruppi[gruppi.length - 1];
    if (g && g.k === k) g.ops.push(o); else gruppi.push({ k, t: U.raggr === 'mese' ? MESI_LUNGHI[Number(k.slice(5)) - 1] + ' ' + k.slice(0, 4) : giornoLeggibile(k), ops: [o] });
  });
  fill($('cerBody'), [pannello,
    el('div', { class: 'griglia' },
      kpi('Operazioni', String(lista.length), filtrato ? 'su ' + ops.length + ' in totale' : 'tutte le operazioni'),
      kpi('Uscite', eur0(usc), conUsc ? 'media ' + eur0(usc / Math.max(1, lista.filter(o => o.imp < 0).length)) + ' a operazione' : ''),
      kpi('Entrate', eur0(ent), conEnt ? 'media ' + eur0(ent / Math.max(1, lista.filter(o => o.imp > 0).length)) + ' a operazione' : ''),
      kpi('Saldo', signed(ent - usc), mesi.length ? 'in ' + nMesi + (nMesi === 1 ? ' mese' : ' mesi') + ' · ' + eur0((usc - ent) / nMesi) + ' al mese di spesa netta' : '')),
    lista.length && mesi.length > 1 ? el('section', { class: 'tessera' }, el('div', { class: 'tessera__titolo' }, 'Mese per mese'),
      el('div', { class: 'tessera__sotto' }, filtrato ? 'Solo le operazioni trovate' : 'Tutte le operazioni'),
      legenda([conUsc ? { t: 'Uscite', col: 'var(--s2)', bar: 1 } : null, conEnt ? { t: 'Entrate', col: 'var(--in)', bar: 1 } : null].filter(Boolean)), chartBox('cerChart')) : null,
    lista.length ? null : el('section', { class: 'tessera voce__sotto' }, 'Nessuna operazione trovata. Prova a togliere qualche filtro o a scrivere meno parole.'),
    ...gruppi.flatMap(g => [el('div', { class: 'gruppo' }, el('span', null, g.t), el('span', null, conSegno(Math.round(g.ops.reduce((t, o) => t + o.imp, 0) * 100) / 100))),
      el('section', { class: 'tessera tessera--stretta' }, ...g.ops.map(riga))]),
    ord.length > U.n ? el('button', { type: 'button', class: 'tasto-testo t-verde', style: 'align-self:center', onclick: () => { U.n += 100; renderCerca(); } }, 'Mostra altre ' + Math.min(100, ord.length - U.n)) : null
  ]);
  if (lista.length && mesi.length > 1) makeChart('cerChart', { type: 'bar', data: { labels: mesi.map(k => MESI[Number(k.slice(5)) - 1] + ' ' + k.slice(2, 4)), datasets: [
    conUsc ? Object.assign({ label: 'Uscite', data: mesi.map(k => M[k] ? Math.round(M[k].u * 100) / 100 : 0), backgroundColor: css('--s2') }, barOpts) : null,
    conEnt ? Object.assign({ label: 'Entrate', data: mesi.map(k => M[k] ? Math.round(M[k].e * 100) / 100 : 0), backgroundColor: css('--in') }, barOpts) : null].filter(Boolean) },
    options: optsIndex({ beginAtZero: true }) });
  $('cerSrc').textContent = 'Fonte: foglio Operazioni · aggiornato ' + new Date(S.an.ts).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }) + '.';
}

/* ======================= Tema & avvio ======================= */
/* 10/12/2026: palette di colori (Profilo › Aspetto). I valori stanno in ds/palette.css; qui solo nome e
   campioni per la tabella (fondo, tessera, colore principale) nel tema scuro e nel chiaro. */
const PALETTE = {
  'scuro-caldo': { nome: 'Scuro caldo', scuro: ['#262522', '#312F2C', '#7FBA4E'], chiaro: ['#F7F5F0', '#FFFFFF', '#5E9E34'] },
  ardesia: { nome: 'Ardesia', scuro: ['#1E2329', '#283039', '#5AA6E8'], chiaro: ['#F3F5F8', '#FFFFFF', '#3586D1'] },
  bosco: { nome: 'Bosco', scuro: ['#1F2520', '#29302A', '#26A88A'], chiaro: ['#F3F6F1', '#FFFFFF', '#1A937A'] },
  prugna: { nome: 'Prugna', scuro: ['#25212B', '#302B37', '#A78BFA'], chiaro: ['#F6F4F8', '#FFFFFF', '#8463EA'] },
  terracotta: { nome: 'Terracotta', scuro: ['#262522', '#312F2C', '#E8833A'], chiaro: ['#F7F5F0', '#FFFFFF', '#DE6C1E'] },
  mezzanotte: { nome: 'Mezzanotte', scuro: ['#121212', '#1E1E1E', '#7FBA4E'], chiaro: ['#F7F5F0', '#FFFFFF', '#5E9E34'] }
};
function applyPalette(p, salva) {
  if (!PALETTE[p]) p = 'scuro-caldo';
  if (salva) store.set('palette', p);
  if (salva && document.startViewTransition && !document.hidden && !applyPalette.dentro) { // stessa dissolvenza del tema
    const r = document.documentElement; r.dataset.vt = 'tema';
    const vt = document.startViewTransition(() => { applyPalette.dentro = true; try { applyPalette(p, false); } finally { applyPalette.dentro = false; } });
    vt.finished.finally(() => { delete r.dataset.vt; });
    return;
  }
  if (p === 'scuro-caldo') delete document.documentElement.dataset.palette; else document.documentElement.dataset.palette = p;
  coloreBarra();
  if (salva) applyTheme(store.get('theme', 'auto'), false); // ridisegna i grafici, che leggono i colori al momento
}
// colore della barra del browser/telefono: il fondo della palette e del tema in uso
function coloreBarra() { $('themeColor').setAttribute('content', css('--fondo') || (temaEffettivo() === 'dark' ? '#262522' : '#F7F5F0')); }
function tabellaPalette() {
  const scelta = store.get('palette', 'scuro-caldo'), lato = temaEffettivo() === 'dark' ? 'scuro' : 'chiaro';
  return el('div', { class: 'palette-griglia', role: 'group', 'aria-label': 'Colori dell\'app' }, Object.entries(PALETTE).map(([k, v]) => {
    const [f, t, a] = v[lato];
    return el('button', { type: 'button', class: 'palette-scelta', 'aria-pressed': scelta === k ? 'true' : 'false', onclick: () => { applyPalette(k, true); renderProfilo(); } },
      el('span', { class: 'palette-campione', style: 'background:' + f, 'aria-hidden': 'true' },
        el('span', { style: 'background:' + t }), el('span', { style: 'background:' + a })),
      el('span', { class: 'palette-nome' }, v.nome));
  }));
}
/* Tema: automatico, chiaro o scuro (Impostazioni) */
const mqDark = window.matchMedia('(prefers-color-scheme: dark)');
function temaEffettivo() { const t = store.get('theme', 'auto'); return t === 'auto' ? (mqDark.matches ? 'dark' : 'light') : t; }
function applyTheme(t, salva) {
  if (salva) store.set('theme', t);
  // 10/12/2026: scelto dall'utente, il tema cambia con una dissolvenza incrociata di 200 ms (dove ci sono le View Transitions)
  if (salva && document.startViewTransition && !document.hidden && !applyTheme.dentro) { // è una dissolvenza: resta anche con "Riduci movimento"
    const r = document.documentElement; r.dataset.vt = 'tema';
    const vt = document.startViewTransition(() => { applyTheme.dentro = true; try { applyTheme(t, false); } finally { applyTheme.dentro = false; } });
    vt.finished.finally(() => { delete r.dataset.vt; });
    return;
  }
  if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
  else document.documentElement.removeAttribute('data-theme');
  coloreBarra();
  document.querySelectorAll('#themeSeg button').forEach(b => b.classList.toggle('on', b.dataset.v === t));
  if (S.view.indexOf('an-') === 0) renderAn();
  if (/^st[34567]$/.test(S.view)) rendiInvestimenti();
  if (S.view === 'cerca') renderCerca();
  if (['and', 'cmp', 'pat'].indexOf(S.view) >= 0) renderStatsViews(); // i grafici leggono i colori al momento del disegno
}
document.querySelectorAll('#themeSeg button').forEach(b => b.onclick = () => applyTheme(b.dataset.v, true));
mqDark.addEventListener('change', () => { if (store.get('theme', 'auto') === 'auto') applyTheme('auto', false); });
applyPalette(store.get('palette', 'scuro-caldo'), false);
applyTheme(store.get('theme', 'auto'), false);
setDate(0);
setSign(-1, false);
// 09/12/2026: nell'app Tauri i file sono già sul dispositivo, il service worker non serve
if ('serviceWorker' in navigator && location.protocol === 'https:' && !window.__TAURI_INTERNALS__) {
  // updateViaCache 'none': il service worker stesso viene sempre ricontrollato sul server
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => r.update()).catch(() => {});
  // quando arriva una versione nuova dell'app, ricarica una volta per usarla subito
  // (solo se c'era già una versione attiva: al primo avvio non serve)
  const avevaVersione = !!navigator.serviceWorker.controller;
  let ricaricata = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (avevaVersione && !ricaricata) { ricaricata = true; location.reload(); } });
}
renderNet();
boot();
