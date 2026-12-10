/* 10/12/2026: modalità prova. Dati inventati (24 mesi fino a oggi) per provare l'app senza collegare il foglio:
   api() risponde da qui invece che dallo script quando l'indirizzo salvato è "demo".
   Le modifiche (nuove operazioni, eliminazioni, budget…) restano in memoria e spariscono ricaricando la pagina. */
(function () {
  'use strict';
  const oggi = new Date(), Y = oggi.getFullYear(), M = oggi.getMonth() + 1, G = oggi.getDate();
  const p2 = n => String(n).padStart(2, '0');
  const iso = (y, m, g) => { const d = new Date(y, m - 1, g); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
  const oggiIso = iso(Y, M, G);
  const meseDa = k => { const t = Y * 12 + (M - 1) - k; return [Math.floor(t / 12), t % 12 + 1]; }; // k mesi fa
  const giorno = (y, m, g) => (y === Y && m === M) ? Math.min(g, G) : g;
  let s = 7; const R = () => (s = (s * 9301 + 49297) % 233280) / 233280;

  const cats = [['Spesa', 'Supermercato', 300], ['Bar', 'Caffè', 45], ['Ristoranti', 'Cene', 120], ['Trasporti', 'Carburante', 140],
    ['Casa', 'Affitto', 650], ['Svago', 'Cinema', 60], ['Abbonamenti', 'Streaming', 30]];
  const conti = ['Conto corrente', 'Carta', 'Contanti'];

  // aggregati mensili e patrimonio (24 mesi, dal più vecchio)
  const agg = [], pat = []; let liq = 10000, inv = 5200;
  for (let k = 23; k >= 0; k--) {
    const [y, m] = meseDa(k), corrente = k === 0;
    const sti = corrente && G < 27 ? 0 : 2300 + (m === 12 || m === 7 ? 1900 : 0);
    if (sti) agg.push([y, m, 'Entrate', 'Stipendio', sti, 0, 1]);
    let u = 0;
    cats.forEach(([pa, fi, b]) => { let v = Math.round(b * (0.8 + R() * 0.4)); if (corrente) v = Math.round(v * Math.min(1, G / 30)); u += v; agg.push([y, m, pa, fi, 0, v, 3]); });
    agg.push([y, m, 'Investimenti', 'ETF', 0, 300, 1]);
    liq += sti - u - 300; inv += 300;
    const port = inv * (1 + 0.002 * (23 - k) + (R() - 0.5) * 0.02);
    pat.push([iso(y, m, 1), Math.round(liq + port), Math.round(liq), Math.round(port), inv, sti, u]);
  }

  // singole operazioni degli ultimi 8 mesi
  const ops = []; let id = 10;
  const op = (d, conto, imp, fi, pa, desc) => ops.push([d, conto, Math.round(imp * 100) / 100, fi, pa, desc, id++]);
  agg.forEach(([y, m, pa, fi, e, u]) => {
    if ((Y * 12 + M) - (y * 12 + m) > 7 || pa === 'Investimenti') return;
    const parti = pa === 'Entrate' ? [[e, 27]] : [[-u * 0.4, 5], [-u * 0.35, 14], [-u * 0.25, 23]];
    parti.forEach(([imp, g]) => { const gg = giorno(y, m, g); if (iso(y, m, gg) <= oggiIso) op(iso(y, m, gg), pa === 'Entrate' ? 'Conto corrente' : 'Carta', imp, fi, pa, (pa === 'Entrate' ? 'Stipendio ' : fi + ' ') + gg); });
  });
  for (let k = 11; k >= 0; k--) {
    const [y, m] = meseDa(k);
    if (iso(y, m, 6) <= oggiIso) op(iso(y, m, 6), 'Carta', -12.99, 'Streaming', 'Abbonamenti', 'Netflix');
    if (iso(y, m, 2) <= oggiIso) op(iso(y, m, 2), 'Carta', -9.99, 'Streaming', 'Abbonamenti', 'Iliad');
  }
  for (let k = 6; k >= 0; k--) {
    const [y, m] = meseDa(k);
    if (iso(y, m, 15) <= oggiIso) op(iso(y, m, 15), 'Conto corrente', k === 2 ? -865.47 : -862.97, 'Mutuo', 'Casa', 'RATA MUTUO');
    if (k !== 3 && iso(y, m, 5) <= oggiIso) op(iso(y, m, 5), 'Carta', -355.57, 'Rata auto', 'Trasporti', 'Finanziamento auto');
  }
  // ogni mese il giroconto che tiene la carta in positivo (Trasferimenti: fuori dalle spese)
  for (let k = 7; k >= 0; k--) {
    const [y, m] = meseDa(k), d = iso(y, m, giorno(y, m, 1));
    if (d <= oggiIso) { op(d, 'Conto corrente', -1800, 'Giroconto OUT', 'Trasferimenti', 'Verso Carta'); op(d, 'Carta', 1800, 'Giroconto IN', 'Trasferimenti', 'Da Conto corrente'); }
  }
  const dEss = iso(Y, M, Math.max(1, G - 1));
  op(dEss, 'Carta', -46.2, 'Supermercato', 'Spesa', 'Esselunga'); op(dEss, 'Carta', -46.2, 'Supermercato', 'Spesa', 'Esselunga'); // un possibile doppione
  op(oggiIso, 'Carta', -3.8, 'Caffè', 'Bar', 'Caffè e brioche');
  ops.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[6] - b[6]);

  const padri = [['Entrate', ['Stipendio']]].concat(cats.map(c => [c[0], [c[1]]])).concat([['Casa', ['Mutuo']], ['Trasporti', ['Rata auto']], ['Investimenti', ['ETF']], ['Trasferimenti', ['Giroconto OUT', 'Giroconto IN']]]);
  const categorie = []; padri.forEach(([p, f]) => { const c = categorie.find(x => x.padre === p); if (c) c.figli.push(...f); else categorie.push({ padre: p, figli: f.slice() }); });
  const fmtIt = d => d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4);
  const recenti = () => ops.slice(-20).reverse().map((o, i) => ({ id: o[6], row: i + 2, data: fmtIt(o[0]), iso: o[0], conto: o[1], importo: o[2], cat: o[3], padre: o[4], desc: o[5] }));
  const padreDi = f => (categorie.find(c => c.figli.indexOf(f) >= 0) || {}).padre || '';

  const init = () => ({ conti, frequenti: ['Supermercato', 'Caffè', 'Cene', 'Carburante'], categorie,
    suggestions: [{ d: 'Spesa Esselunga', g: 'Supermercato', c: 'Carta', n: 31 }, { d: 'Caffè e brioche', g: 'Caffè', c: 'Carta', n: 42 },
      { d: 'Caffè ufficio', g: 'Caffè', c: 'Carta', n: 18 }, { d: 'Benzina', g: 'Carburante', c: 'Carta', n: 24 }, { d: 'Cena fuori', g: 'Cene', c: 'Carta', n: 15 }],
    regole: [], recent: recenti() });
  const imp = { saldo_iniziale: { 'Conto corrente': 8000, 'Carta': 1500, 'Contanti': 120 }, budget: { Spesa: 300, Ristoranti: 120, Svago: 60, Bar: 45 }, fissa: {}, ignora: {} };

  // investimenti: 4 titoli, prezzi mensili, acquisti ogni 3 mesi
  const titoli = { IE00B4L5Y983: { nome: 'iShares Core MSCI World', simbolo: 'SWDA', tipologia: 'ETF azionario', area: 'Mondo', settore: 'Diversificato' },
    IE00BK5BQT80: { nome: 'Vanguard FTSE All-World', simbolo: 'VWCE', tipologia: 'ETF azionario', area: 'Mondo', settore: 'Diversificato' },
    LU0290358497: { nome: 'Xtrackers II EUR Gov Bond', simbolo: 'XGLE', tipologia: 'ETF obbligazionario', area: 'Europa', settore: 'Governativo' },
    IT0003128367: { nome: 'Enel', simbolo: 'ENEL', tipologia: 'Azioni', area: 'Italia', settore: 'Utility' } };
  const base = { IE00B4L5Y983: 82, IE00BK5BQT80: 101, LU0290358497: 214, IT0003128367: 6.6 };
  const tr = [], storico = {};
  for (let k = 23; k >= 0; k--) {
    const [y, m] = meseDa(k), d = iso(y, m, Math.min(5, k === 0 ? G : 5)), n = 23 - k;
    Object.keys(base).forEach((i, j) => {
      const pr = +(base[i] * (1 + n * (j === 2 ? -0.001 : 0.011) + 0.02 * Math.sin(n + j))).toFixed(2);
      (storico[i] = storico[i] || []).push([d, pr]);
      if ((n + j) % 3 === 0 && !(i === 'IT0003128367' && n > 3)) tr.push([d, i, 1, j === 3 ? 45 : j === 2 ? 3 : 6, pr, 1.5]);
    });
  }
  // 10/12/2026: due vendite, per vedere realizzato, zainetto e tasse: una in perdita (ETF obbligazionario) e una in guadagno (Enel)
  [['LU0290358497', 10, 3], ['IT0003128367', 16, 60]].forEach(([i, n, q]) => { const [d, pr] = storico[i][n]; tr.push([d, i, -1, q, pr, 1.5]); });
  tr.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : b[2] - a[2]);
  Object.keys(titoli).forEach((i, j) => { const ult = storico[i][storico[i].length - 1][1]; titoli[i].prezzoLive = j === 3 ? null : +(ult * 1.004).toFixed(2); });
  const qta = {}; tr.forEach(t => { qta[t[1]] = (qta[t[1]] || 0) + t[2] * t[3]; });

  const dGiorniFa = n => { const d = new Date(oggi); d.setDate(d.getDate() - n); return iso(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
  const risposte = {
    init, ping: () => ({}), authStato: () => ({ configurato: true, utente: 'prova' }),
    stats: () => ({ aggregati: agg, patrimonio: { colonne: ['Data', 'Patrimonio_Totale', 'Liquidita_Accumulata', 'Valore_Portafoglio_Attuale', 'Capitale_Investito_Cumulativo', 'Entrate_Nel_Mese', 'Uscite_Nel_Mese'], colonnaData: 0, righe: pat }, fonte: 'dati di prova', avvisi: [] }),
    analisi: () => ({ ops, conti, impostazioni: imp, oggi: oggiIso }),
    categorie: () => ({ padri: categorie.map((c, i) => ({ id: i + 1, nome: c.padre })), figli: categorie.flatMap((c, i) => c.figli.map((f, j) => ({ id: (i + 1) * 10 + j, nome: f, idPadre: i + 1 }))),
      uso: categorie.flatMap(c => c.figli.map(f => { const mie = ops.filter(o => o[3] === f); return { figlio: f, n: mie.length, uscite: -mie.filter(o => o[2] < 0).reduce((t, o) => t + o[2], 0), entrate: mie.filter(o => o[2] > 0).reduce((t, o) => t + o[2], 0), ultima: mie.length ? mie[mie.length - 1][0] : '' }; })), fonte: 'dati di prova' }),
    rendimento: () => ({ transazioni: tr, titoli, storico, oggi: oggiIso }),
    stockInit: () => ({ transazioni: tr.slice(-6).reverse().map((t, i) => ({ id: 40 + i, data: t[0], tipo: 'Acquisto', isin: t[1], nome: titoli[t[1]].nome, simbolo: titoli[t[1]].simbolo, qta: t[3], prezzo: t[4], commissioni: t[5], conto: 'Directa', tipologia: titoli[t[1]].tipologia })), liste: { tipi: ['Acquisto', 'Vendita'], titoli: [] } }),
    stockPrezzi: () => ({ oggi: oggiIso, ultimaSync: dGiorniFa(1), titoli: Object.keys(titoli).map(i => { const st = storico[i]; return { isin: i, nome: titoli[i].nome, simbolo: titoli[i].simbolo, qta: qta[i] || 0, prezzoLive: titoli[i].prezzoLive, syncPrezzo: st[st.length - 1][1], syncPrecPrezzo: st[st.length - 2][1], syncData: dGiorniFa(1), valuta: 'EUR' }; }) }),
    conti: () => ({ oggi: oggiIso, conti: [
      { id: 1, nome: 'Carta', descrizione: 'Carta principale', iban: 'IT00X0000000000000000000001', operazioni: ops.filter(o => o[1] === 'Carta').length, primaOperazione: ops[0][0], ultimaOperazione: oggiIso, lastUpdate: oggiIso, ultimoImport: dGiorniFa(9) + 'T18:20:00', ultimoImportMovimenti: 42, ultimoImportDal: dGiorniFa(40), ultimoImportAl: dGiorniFa(9), ultimoFile: 'estratto-conto.xlsx', importateTotale: 120 },
      { id: 2, nome: 'Conto corrente', descrizione: '', iban: 'IT00X0000000000000000000002', operazioni: ops.filter(o => o[1] === 'Conto corrente').length, primaOperazione: ops[0][0], ultimaOperazione: dGiorniFa(8), lastUpdate: dGiorniFa(8) },
      { id: 3, nome: 'Contanti', descrizione: '', iban: '', operazioni: 0 }] }),
    giroconti: () => ({ oggi: oggiIso, conti: ['Carta', 'Conto corrente'], righe: [
      { id: 501, row: 9, data: dGiorniFa(7), conto: 'Conto corrente', importo: -200, figlio: 'Giroconto OUT', desc: 'Verso Carta' },
      { id: 502, row: 10, data: dGiorniFa(7), conto: 'Carta', importo: 200, figlio: 'Giroconto IN', desc: 'Da conto' },
      { id: 503, row: 11, data: dGiorniFa(19), conto: 'Conto corrente', importo: -150, figlio: 'Giroconto OUT', desc: 'Verso Carta' }] }),
    backupInfo: () => ({ ultimo: null }), backupOra: () => ({ quando: new Date().toISOString() }),
    login: () => ({ token: 'prova', utente: 'prova' }), authSale: () => ({ sale: 'prova' }),
    add: a => { const d = a.data; op(d.data, d.conto, d.importo, d.categoria, padreDi(d.categoria), d.descrizione); ops.sort((x, y) => x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : x[6] - y[6]); return { id: id - 1, recent: recenti() }; },
    update: a => { const o = ops.find(x => x[6] === a.id); const d = a.data; if (o) { o[0] = d.data; o[1] = d.conto; o[2] = d.importo; o[3] = d.categoria; o[4] = padreDi(d.categoria); o[5] = d.descrizione; } return { recent: recenti() }; },
    delete: a => { const i = ops.findIndex(x => x[6] === a.id); if (i >= 0) ops.splice(i, 1); return { recent: recenti() }; },
    anSet: a => { (imp[a.tipo] = imp[a.tipo] || {}); if (a.valore === null || a.valore === '') delete imp[a.tipo][a.chiave]; else imp[a.tipo][a.chiave] = a.valore; return { valore: a.valore === '' ? null : a.valore }; },
    addCategoria: a => { const c = categorie.find(x => x.padre === a.padre) || categorie[0]; c.figli.push(a.nome); return { tipo: 'figlio', id: 900 + c.figli.length, idPadre: 1, nome: a.nome, padre: c.padre }; },
    importPreview: () => { throw new Error('Nella modalità prova l\'import da file non è disponibile.'); },
    stockAdd: () => ({ id: 99 })
  };
  window.DEMO = {
    risposta: (azione, dati) => new Promise((ok, ko) => setTimeout(() => {
      const f = risposte[azione];
      try { ok(Object.assign({ ok: true }, f ? f(dati || {}) : {})); } catch (e) { ko(e); }
    }, 120)),
    // finanziamenti e beni di esempio (l'app li salva solo se non ce ne sono già)
    esempi: () => {
      const a7 = meseDa(84), a3 = meseDa(34);
      return { finanziamenti: [
        { id: 'm1', tipo: 'mutuo', nome: 'Mutuo casa', importo: 180000, tan: 3.1, mesi: 300, inizio: iso(a7[0], a7[1], 15), conto: 'Conto corrente', cat: 'Mutuo' },
        { id: 'a1', tipo: 'auto', nome: 'Prestito auto', importo: 18000, tan: 6.9, mesi: 60, inizio: iso(a3[0], a3[1], 5), conto: 'Carta', cat: 'Rata auto' }],
        beni: [{ nome: 'Casa (stima)', valore: 210000 }] };
    }
  };
})();
