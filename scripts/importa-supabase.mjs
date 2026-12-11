// 11/12/2026: carica in Supabase i dati esportati dai fogli (esporta-supabase.gs) o quelli di prova
// (esempio-supabase.mjs), poi controlla numero e somme per conto. Rifacibile: con --svuota cancella
// prima i dati dell'utente. Usa la chiave service_role: solo dal tuo computer o da GitHub Actions.
// Uso: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/importa-supabase.mjs dati.json email@utente [--svuota]
import { readFileSync } from 'node:fs';

const [file, email] = process.argv.slice(2).filter(a => !a.startsWith('--'));
const svuota = process.argv.includes('--svuota');
const URL_ = process.env.SUPABASE_URL, KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!file || !email || !URL_ || !KEY) { console.error('Uso: node scripts/importa-supabase.mjs dati.json email [--svuota] (con SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY)'); process.exit(2); }
const H = { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' };
const D = JSON.parse(readFileSync(file, 'utf8'));

async function rest(metodo, percorso, corpo, extra) {
  const r = await fetch(URL_ + '/rest/v1/' + percorso, { method: metodo, headers: Object.assign({}, H, extra), body: corpo && JSON.stringify(corpo) });
  const t = await r.text();
  if (!r.ok) throw new Error(metodo + ' ' + percorso.split('?')[0] + ': ' + r.status + ' ' + t.slice(0, 400));
  return t ? JSON.parse(t) : null;
}
const inserisci = (tab, righe) => rest('POST', tab, righe, { Prefer: 'return=representation' });
async function aBlocchi(tab, righe, n = 1000) { const out = []; for (let i = 0; i < righe.length; i += n) out.push(...await inserisci(tab, righe.slice(i, i + n))); return out; }

// utente
let uid = null;
for (let p = 1; !uid; p++) {
  const r = await fetch(URL_ + '/auth/v1/admin/users?per_page=200&page=' + p, { headers: H }).then(r => r.json());
  if (!r.users || !r.users.length) break;
  const u = r.users.find(u => (u.email || '').toLowerCase() === email.toLowerCase());
  if (u) uid = u.id;
}
if (!uid) { console.error('Utente ' + email + ' non trovato: crea prima l\'account dall\'app.'); process.exit(1); }
const U = o => Object.assign({ user_id: uid }, o);

if (svuota) {
  for (const t of ['prezzi_titoli', 'transazioni_titoli', 'titoli', 'movimenti_banca', 'movimenti', 'regole_categorie', 'impostazioni_analisi', 'patrimonio_mensile', 'categorie', 'conti'])
    await rest('DELETE', t + '?user_id=eq.' + uid);
  console.log('Dati precedenti cancellati.');
}

// conti e categorie
const conti = await inserisci('conti', D.conti.map(c => U({ nome: c.nome, iban: c.iban || null, tipo: c.tipo || 'conto' })));
const contoId = Object.fromEntries(conti.map(c => [c.nome, c.id]));
const padri = await inserisci('categorie', D.categorie.map(c => U({ nome: c.padre, tipo: c.tipo || 'uscita' })));
const padreId = Object.fromEntries(padri.map(c => [c.nome, c.id]));
const figli = await inserisci('categorie', D.categorie.flatMap(c => c.figli.map(f => U({ nome: f, padre_id: padreId[c.padre], tipo: c.tipo || 'uscita' }))));
const figlioId = Object.fromEntries(figli.map(c => [c.nome, c.id]));

// movimenti
const scartate = [];
const mov = D.operazioni.filter(o => {
  const ok = contoId[o.conto] && /^\d{4}-\d{2}-\d{2}$/.test(o.data) && Number(o.importo) !== 0;
  if (!ok) scartate.push(o); return ok;
}).map(o => U({ data: o.data, conto_id: contoId[o.conto], importo: Math.round(Number(o.importo) * 100) / 100, categoria_id: figlioId[o.figlio] || null,
  descrizione: String(o.desc || '').slice(0, 500), extra: String(o.extra || '').slice(0, 500) || null, origine: /import/i.test(o.extra || '') ? 'file' : 'app', impronta: 'id:' + o.id }));
await aBlocchi('movimenti', mov);
console.log('Movimenti: ' + mov.length + ' caricati, ' + scartate.length + ' scartati.');

// regole, impostazioni, patrimonio
const reg = (D.regole || []).filter(r => figlioId[r[1]]).map(r => U({ chiave: String(r[0]).slice(0, 200), categoria_id: figlioId[r[1]], utilizzi: Number(r[2]) || 1 }));
if (reg.length) await aBlocchi('regole_categorie', reg);
const imp = (D.impostazioni || []).map(r => U({ tipo: r[0], chiave: String(r[1]), valore: Number(r[2]) }));
if (imp.length) await inserisci('impostazioni_analisi', imp);
const P = D.patrimonio || { colonne: [], righe: [] }, iM = P.colonnaData || 0;
const pat = P.righe.flatMap(r => P.colonne.map((c, i) => i === iM || r[i] == null || typeof r[i] !== 'number' ? null : U({ mese: r[iM].slice(0, 8) + '01', voce: c, valore: r[i] })).filter(Boolean));
if (pat.length) await aBlocchi('patrimonio_mensile', pat);

// titoli
const tit = D.titoli && D.titoli.length ? await inserisci('titoli', D.titoli.map(t => U({ isin: t.isin, nome: t.nome, simbolo: t.simbolo || null, tipologia: t.tipologia || null,
  area: t.area || null, settore: t.settore || null, mercato: t.mercato || null, valuta: t.valuta || 'EUR' }))) : [];
const titId = Object.fromEntries(tit.map(t => [t.isin, t.id]));
const tr = (D.transazioni || []).filter(t => titId[t.isin]).map(t => U({ titolo_id: titId[t.isin], data: t.data, tipo: t.tipo, qta: t.qta, prezzo: t.prezzo, commissioni: t.commissioni || 0, intermedio: t.intermedio || null }));
if (tr.length) await aBlocchi('transazioni_titoli', tr);
const pr = (D.prezzi || []).filter(p => titId[p[0]]).map(p => U({ titolo_id: titId[p[0]], data: p[1], prezzo: p[2] }));
if (pr.length) await aBlocchi('prezzi_titoli', pr);
console.log('Regole ' + reg.length + ', impostazioni ' + imp.length + ', patrimonio ' + pat.length + ', titoli ' + tit.length + ', transazioni ' + tr.length + ', prezzi ' + pr.length + '.');

// controllo: numero e somma per conto, al centesimo
const attesi = {};
mov.forEach(m => { const a = attesi[m.conto_id] || (attesi[m.conto_id] = { n: 0, s: 0 }); a.n++; a.s += Math.round(m.importo * 100); });
const letti = {};
for (let da = 0; ; da += 1000) {
  const r = await rest('GET', 'movimenti?select=conto_id,importo&user_id=eq.' + uid, null, { Range: da + '-' + (da + 999) });
  r.forEach(m => { const a = letti[m.conto_id] || (letti[m.conto_id] = { n: 0, s: 0 }); a.n++; a.s += Math.round(Number(m.importo) * 100); });
  if (r.length < 1000) break;
}
let errori = 0;
conti.forEach(c => { const a = attesi[c.id] || { n: 0, s: 0 }, l = letti[c.id] || { n: 0, s: 0 };
  const ok = a.n === l.n && a.s === l.s; if (!ok) errori++;
  console.log((ok ? 'OK  ' : 'DIFF') + ' ' + c.nome + ': ' + l.n + '/' + a.n + ' movimenti, ' + (l.s / 100).toFixed(2) + ' / ' + (a.s / 100).toFixed(2) + ' €'); });
if (scartate.length) console.log('Scartati (da sistemare a mano):\n' + scartate.slice(0, 50).map(o => '  ' + JSON.stringify(o)).join('\n'));
process.exit(errori ? 1 : 0);
