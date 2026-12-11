/**
 * 11/12/2026: esportazione per Supabase (fase 3 del piano). Va incollato come file in più nello stesso progetto
 * Apps Script di Code.gs (usa le sue funzioni) ed eseguito una volta da chi può aprire DB_Operazioni:
 * scegli esportaPerSupabase nel menu in alto e premi Esegui. Salva su Drive "finanze-supabase-AAAAMMGG.json"
 * e scrive il link nel registro. Non modifica nessun foglio.
 */
function esportaPerSupabase() {
  const s = ss_(), tz = s.getSpreadsheetTimeZone();
  const iso = d => d instanceof Date ? Utilities.formatDate(d, tz, 'yyyy-MM-dd') : null;

  const conti = foglio_(s, SHEET_CC).getRange(2, 1, Math.max(1, foglio_(s, SHEET_CC).getLastRow() - 1), 4).getValues()
    .filter(r => String(r[2]).trim()).map(r => ({ nome: String(r[2]).trim(), iban: String(r[1]).trim(), tipo: String(r[3]).trim() || 'conto' }));

  const cat = categorie_();
  const nomePadre = {}; cat.padri.forEach(p => { nomePadre[p.id] = p.nome; });
  const perPadre = {};
  cat.padri.forEach(p => { perPadre[p.nome] = []; });
  cat.figli.forEach(f => { const p = nomePadre[f.idPadre] || 'Altro'; (perPadre[p] = perPadre[p] || []).push(f.nome); });
  const tipoDi = p => /entrat/i.test(p) ? 'entrata' : p.toLowerCase() === PADRE_TRASFERIMENTI.toLowerCase() ? 'trasferimento' : 'uscita';
  const categorie = Object.keys(perPadre).map(p => ({ padre: p, tipo: tipoDi(p), figli: [...new Set(perPadre[p])] }));

  const operazioni = readOperazioni_(foglio_(s, SHEET_OP)).filter(r => r[1] instanceof Date && r[5] !== '').map(r => ({
    id: String(r[0]), data: iso(r[1]), conto: String(r[4]).trim(), importo: Number(r[5]), figlio: String(r[6]).trim(),
    desc: String(r[8]).trim(), extra: String(r[9]).trim() }));

  let regole = [], impostazioni = [];
  try { regole = readIM_(SHEET_IM01, IM01_HEAD).rows.filter(r => r[0]).map(r => [String(r[0]), String(r[1]), Number(r[3]) || 1]); } catch (e) {}
  try { impostazioni = readIM_(SHEET_AN01, AN01_HEAD).rows.filter(r => r[0] && r[1]).map(r => [String(r[0]), String(r[1]), Number(r[2])]); } catch (e) {}

  let titoli = [], transazioni = [], prezzi = [];
  try {
    const ss = stockSS_(), st = leggiST01_(ss), visti = {};
    st.forEach(t => { if (!visti[t.isin]) visti[t.isin] = { isin: t.isin, nome: t.nome, simbolo: t.simbolo, tipologia: t.tipologia, area: t.area, settore: t.settore, mercato: t.mercato, valuta: t.valuta || 'EUR' }; });
    titoli = Object.values(visti);
    transazioni = st.filter(t => t.data && t.qta).map(t => ({ isin: t.isin, data: t.data, tipo: t.tipo, qta: t.qta, prezzo: t.prezzo || 0, commissioni: t.commissioni || 0, intermedio: t.intermedio }));
    const r = rendimento_();
    Object.keys(r.storico).forEach(isin => r.storico[isin].forEach(p => prezzi.push([isin, p[0], p[1]])));
  } catch (e) { console.warn('Titoli non esportati: ' + e.message); }

  let patrimonio = { colonne: [], righe: [], colonnaData: 0 };
  try { patrimonio = patrimonio_(); } catch (e) { console.warn('Patrimonio non esportato: ' + e.message); }

  const out = { origine: 'fogli', esportato: new Date().toISOString(), conti, categorie, operazioni, regole, impostazioni, titoli, transazioni, prezzi, patrimonio };
  const f = DriveApp.createFile('finanze-supabase-' + Utilities.formatDate(new Date(), tz, 'yyyyMMdd') + '.json', JSON.stringify(out), 'application/json');
  Logger.log('Esportati ' + operazioni.length + ' movimenti, ' + conti.length + ' conti, ' + titoli.length + ' titoli. File: ' + f.getUrl());
}
