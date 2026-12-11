// 11/12/2026: dati di prova per Supabase, presi dalla modalità prova (demo.js), nello stesso formato
// dell'esportazione dai fogli (esporta-supabase.gs). Uso: node scripts/esempio-supabase.mjs > esempio.json
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = { window: {}, setTimeout: (f) => f(), console };
vm.runInNewContext(readFileSync(new URL('../demo.js', import.meta.url), 'utf8'), ctx);
const D = ctx.window.DEMO, r = (a) => D.risposta(a);
const [an, init, st, rend, stats] = await Promise.all(['analisi', 'init', 'stockInit', 'rendimento', 'stats'].map(r));

const padri = {};
(init.categorie || []).forEach(c => { padri[c.padre] = new Set(c.figli); });
an.ops.forEach(o => { (padri[o[4] || 'Altro'] = padri[o[4] || 'Altro'] || new Set()).add(o[3]); });
const tit = {};
st.transazioni.forEach(t => { tit[t.isin] = { isin: t.isin, nome: t.nome, simbolo: t.simbolo, tipologia: t.tipologia, area: t.area, settore: t.settore, mercato: t.mercato, valuta: t.valuta || 'EUR' }; });

const out = {
  origine: 'demo.js',
  conti: [...new Set(an.conti.concat(an.ops.map(o => o[1])))].map(nome => ({ nome })),
  categorie: Object.entries(padri).map(([padre, f]) => ({ padre, tipo: /entrat/i.test(padre) ? 'entrata' : /trasfer/i.test(padre) ? 'trasferimento' : 'uscita', figli: [...f] })),
  operazioni: an.ops.map((o, i) => ({ id: 'demo-' + i, data: o[0], conto: o[1], importo: o[2], figlio: o[3], desc: o[5] || o[3], extra: o[7] || '' })),
  regole: (init.regole || []).map(x => [x[0], x[1], x[2]]),
  impostazioni: Object.entries(an.impostazioni || {}).flatMap(([t, o]) => Object.entries(o).map(([k, v]) => [t, k, v])),
  titoli: Object.values(tit),
  transazioni: st.transazioni.map(t => ({ isin: t.isin, data: t.data, tipo: t.tipo, qta: t.qta, prezzo: t.prezzo, commissioni: t.commissioni || 0, intermedio: t.intermedio })),
  prezzi: Object.entries(rend.storico || {}).flatMap(([isin, s]) => s.map(([d, p]) => [isin, d, p])),
  patrimonio: stats.patrimonio
};
process.stdout.write(JSON.stringify(out));
