// 09/12/2026: prove dei calcoli che toccano i soldi (node --test prove/)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { caricaApp } from './carica-app.mjs';

const A = caricaApp();
const qui = codice => vm.runInContext(codice, A); // valori creati dentro la pagina finta (Date, Uint8Array…)

test('importi scritti a mano', () => {
  assert.equal(A.parseAmount('12,50'), 12.5);
  assert.equal(A.parseAmount('1.234,56'), 1234.56);
  assert.equal(A.parseAmount('€ 1.000'), 1); // senza virgola il punto è decimale, come nel campo importo
  assert.equal(A.parseAmount('-45,10'), 45.1); // il segno lo decide il pulsante Uscita/Entrata
  assert.equal(A.parseAmount('0,105'), 0.11);
  assert.ok(Number.isNaN(A.parseAmount('')));
  assert.ok(Number.isNaN(A.parseAmount('abc')));
});

test('celle degli estratti conto', () => {
  assert.equal(A.cellToNum(-12.346), -12.35);
  assert.equal(A.cellToNum('-1.234,50 €'), -1234.5);
  assert.equal(A.cellToNum('7,2'), 7.2);
  assert.ok(Number.isNaN(A.cellToNum('')));
  assert.equal(A.cellToIso('05/12/2026'), '2026-12-05');
  assert.equal(A.cellToIso('5.1.26'), '2026-01-05');
  assert.equal(A.cellToIso('2026-03-31T00:00:00'), '2026-03-31');
  assert.equal(A.cellToIso(46361), '2026-12-05'); // numero di serie di Excel
  assert.equal(A.cellToIso(qui('new Date(2026, 11, 5)')), '2026-12-05');
  assert.equal(A.cellToIso('ieri'), null);
});

test('estratto conto .xlsx: colonne riconosciute e righe vuote scartate', () => {
  const buf = qui(`(() => {
    const ws = XLSX.utils.aoa_to_sheet([
      ['Estratto conto'], [],
      ['Data operazione', 'Data contabile', 'Tipologia', 'Nome', 'Descrizione', 'Importo ( € )'],
      ['05/12/2026', '06/12/2026', 'Pagamento', 'Esselunga', 'Spesa', '-64,30'],
      ['01/12/2026', '01/12/2026', 'Bonifico', 'Azienda Srl', 'Stipendio', '2.350,00'],
      ['', '', '', '', 'Saldo', ''],
      ['02/12/2026', '02/12/2026', 'Storno', 'X', 'zero', '0']
    ]);
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Movimenti');
    return XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  })()`);
  const r = A.parseMovimenti(buf);
  assert.equal(r.rows.length, 2);
  assert.deepEqual(JSON.parse(JSON.stringify(r.rows[0])), { data: '2026-12-05', importo: -64.3, nome: 'Esselunga', descrizione: 'Spesa', tipologia: 'Pagamento' });
  assert.equal(r.rows[1].importo, 2350);
});

test('estratto conto con colonne Entrate e Uscite separate', () => {
  const buf = qui(`(() => {
    const ws = XLSX.utils.aoa_to_sheet([['Data', 'Causale', 'Entrate', 'Uscite'], ['03/12/2026', 'Bar', '', '2,40'], ['04/12/2026', 'Rimborso', '15', '']]);
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Foglio1');
    return XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  })()`);
  const r = A.parseMovimenti(buf);
  assert.deepEqual([...r.rows.map(x => x.importo)], [-2.4, 15]);
});

test('file senza movimenti: errore chiaro', () => {
  const buf = qui(`(() => { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['ciao']]), 'A'); return XLSX.write(wb, { type: 'array', bookType: 'xlsx' }); })()`);
  assert.throws(() => A.parseMovimenti(buf), /Non trovo i movimenti/);
});

test('XIRR: rendimento annuo con le date dei versamenti', () => {
  // 1000 versati, 1100 dopo un anno esatto (365,25 giorni nel calcolo) → circa +10%
  const r = A.xirr([{ d: '2025-01-01', v: -1000 }, { d: '2026-01-01T06:00:00Z', v: 1100 }]);
  assert.ok(Math.abs(r - 0.10) < 1e-4, r);
  // due versamenti: il secondo pesa per metà anno
  const r2 = A.xirr([{ d: '2025-01-01', v: -1000 }, { d: '2025-07-02', v: -1000 }, { d: '2026-01-01T06:00:00Z', v: 2100 }]);
  assert.ok(r2 > 0.05 && r2 < 0.08, r2);
  // perdita
  assert.ok(A.xirr([{ d: '2025-01-01', v: -1000 }, { d: '2026-01-01T06:00:00Z', v: 900 }]) < 0);
  // casi senza risposta
  assert.equal(A.xirr([{ d: '2025-01-01', v: -1000 }]), null);
  assert.equal(A.xirr([{ d: '2025-01-01', v: -1000 }, { d: '2025-01-01', v: 1000 }]), null);
  assert.equal(A.xirr([{ d: '2025-01-01', v: 1000 }, { d: '2026-01-01', v: 1000 }]), null);
});

test('numeri delle transazioni (DB_Stock)', () => {
  assert.equal(A.parseNum('12,5'), 12.5);
  assert.equal(A.parseNum('1.234,5678'), 1234.5678); // prezzi con più decimali: niente arrotondamento
  assert.ok(Number.isNaN(A.parseNum('')));
});

// 10/12/2026: tasse sugli investimenti (zainetto, ETF, titoli di Stato) e piano
test('tasse: le minusvalenze compensano le azioni ma non gli ETF, e scadono dopo 4 anni', () => {
  const C = {
    oggi: '2026-06-30', serie: [], titoli: [],
    vendite: [
      { d: '2021-03-01', isin: 'A', tipologia: 'Azioni', plus: -500 },           // scade il 31/12/2025
      { d: '2023-03-01', isin: 'B', tipologia: 'Azioni', plus: -1000 },          // zainetto 2023
      { d: '2024-05-01', isin: 'C', tipologia: 'ETF azionario', plus: 800 },     // ETF: tassato pieno, zainetto intatto
      { d: '2026-02-01', isin: 'D', tipologia: 'Azioni', plus: 600 },            // usa 600 del 2023
      { d: '2026-03-01', isin: 'E', tipologia: 'BTP', plus: 1000 }               // conta per il 48,08%: usa il resto (400)
    ]
  };
  const F = A.fiscoSimula(C), a24 = F.anni.find(a => a.anno === 2024), a26 = F.anni.find(a => a.anno === 2026);
  assert.ok(Math.abs(a24.imposta - 208) < 1e-6, a24.imposta);
  assert.equal(a24.comp, 0);
  assert.ok(Math.abs(a26.comp - 1000) < 1e-6, a26.comp);
  assert.ok(Math.abs(a26.imposta - (480.8 - 400) * 0.26) < 1e-6, a26.imposta);
  assert.equal(F.zainoTot, 0); // il 2021 è scaduto, il 2023 è usato tutto
});

test('piano: versamento diviso verso i pesi, proiezione e rata per l\'obiettivo', () => {
  const g = [{ nome: 'Azioni', valore: 9000 }, { nome: 'Obbligazioni', valore: 1000 }];
  const d = A.dividiVersamento(g, { Azioni: 80, Obbligazioni: 20 }, 1000);
  // totale 11000: obbligazioni dovrebbero essere 2200, ne mancano 1200 > 1000 → tutto alle obbligazioni
  assert.ok(Math.abs(d[1] - 1000) < 1e-6 && Math.abs(d[0]) < 1e-6, d);
  const p = A.proiezione(0, 100, 0, 12);
  assert.ok(Math.abs(p[12] - 1200) < 1e-9);
  const r = A.rataPerObiettivo(1000, 50000, 0.05, 120);
  const fine = A.proiezione(1000, r, 0.05, 120)[120];
  assert.ok(Math.abs(fine - 50000) < 1e-6, fine);
});

// 10/12/2026: scrivere in una riga
test('una riga: importo, data, conto, categoria e descrizione', () => {
  const ctx = { oggi: new Date(2026, 11, 10), conti: ['Conto corrente', 'Carta', 'Contanti'],
    categorie: [{ padre: 'Ristoranti', figli: ['Cene', 'Pranzi'] }, { padre: 'Spesa', figli: ['Supermercato'] }, { padre: 'Entrate', figli: ['Stipendio'] }],
    suggestions: [{ d: 'Spesa Esselunga', g: 'Supermercato', n: 5 }, { d: 'Pranzo', g: 'Pranzi', n: 9 }, { d: 'Cena', g: 'Cene', n: 2 }] };
  let r = A.rapRiga('pizza 18 ristoranti', ctx);
  assert.equal(r.importo, 18); assert.equal(r.cat, 'Pranzi'); assert.equal(r.desc, 'pizza'); assert.equal(r.giorno, null);
  r = A.rapRiga('cena 32,50 ieri carta cene', ctx);
  assert.equal(r.importo, 32.5); assert.equal(r.giorno, -1); assert.equal(r.conto, 'Carta'); assert.equal(r.cat, 'Cene'); assert.equal(r.desc, 'cena');
  r = A.rapRiga('spesa esselunga 45', ctx); // descrizione già usata: resta intera
  assert.equal(r.desc, 'spesa esselunga'); assert.equal(r.cat, null); assert.equal(r.importo, 45);
  r = A.rapRiga('+1.250 stipendio conto corrente', ctx);
  assert.equal(r.importo, 1250); assert.equal(r.segno, 1); assert.equal(r.conto, 'Conto corrente'); assert.equal(r.cat, 'Stipendio'); assert.equal(r.desc, 'stipendio');
  r = A.rapRiga('caffè 1,20€ lunedì', ctx); // 10/12/2026 è giovedì: lunedì = 3 giorni fa
  assert.equal(r.importo, 1.2); assert.equal(r.giorno, -3); assert.equal(r.desc, 'caffè');
  r = A.rapRiga('regalo 3/12 20', ctx);
  assert.equal(r.giorno, -7); assert.equal(r.importo, 20); assert.equal(r.desc, 'regalo');
  r = A.rapRiga('regalo', ctx);
  assert.equal(r.importo, null); assert.equal(r.desc, 'regalo');
});
