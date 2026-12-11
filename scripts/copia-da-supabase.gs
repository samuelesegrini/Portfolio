/**
 * 11/12/2026: doppio binario (fase 4). Copia nel foglio Operazioni i movimenti nuovi scritti su Supabase,
 * così AppSheet e i fogli restano aggiornati finché Supabase non diventa l'unica fonte (fase 5).
 * Va incollato come file in più nello stesso progetto Apps Script di Code.gs (usa appendOperazioni_ e checkOp_).
 *
 * Da fare UNA VOLTA:
 *  1. Proprietà dello script: SB_URL = https://ybpqztpevisbbuqkyjcm.supabase.co
 *                             SB_CHIAVE = chiave secret (service_role) di Supabase
 *                             SB_UTENTE = il tuo User UID (Supabase › Authentication › Users)
 *  2. Eseguire attivaCopiaDaSupabase() dall'editor: copia ogni 15 minuti.
 *
 * Copia solo le aggiunte. Modifiche ed eliminazioni fatte in Supabase non tornano nel foglio:
 * durante il doppio binario conviene correggere dal foglio o rifare la riga.
 */
function copiaDaSupabase() {
  const p = PropertiesService.getScriptProperties();
  const url = p.getProperty('SB_URL'), chiave = p.getProperty('SB_CHIAVE'), uid = p.getProperty('SB_UTENTE');
  if (!url || !chiave || !uid) throw new Error('Mancano SB_URL, SB_CHIAVE o SB_UTENTE nelle Proprietà dello script');
  const dal = p.getProperty('SB_COPIATO_FINO') || new Date(Date.now() - 864e5).toISOString();
  const h = { apikey: chiave, Authorization: 'Bearer ' + chiave };
  const get = q => {
    const r = UrlFetchApp.fetch(url + '/rest/v1/' + q, { headers: h, muteHttpExceptions: true });
    if (r.getResponseCode() >= 300) throw new Error('Supabase ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 200));
    return JSON.parse(r.getContentText());
  };
  // movimenti nuovi dell'utente, esclusi quelli arrivati dal foglio stesso con l'import iniziale (impronta "id:…")
  const righe = get('movimenti?select=data,importo,descrizione,extra,creato_il,impronta,conti(nome),categorie(nome)' +
    '&user_id=eq.' + encodeURIComponent(uid) + '&creato_il=gt.' + encodeURIComponent(dal) + '&order=creato_il&limit=500')
    .filter(m => !/^id:/.test(m.impronta || ''));
  if (!righe.length) return;

  const s = ss_(), tz = s.getSpreadsheetTimeZone(), op = foglio_(s, SHEET_OP), v = listeValide_(s);
  const pronte = [], scartate = [];
  righe.forEach(m => {
    try {
      pronte.push(checkOp_({ data: m.data, importo: m.importo, conto: m.conti && m.conti.nome, categoria: m.categorie && m.categorie.nome,
        descrizione: m.descrizione, extra: m.extra || 'Da Supabase' }, v.conti, v.figli, tz));
    } catch (e) { scartate.push((m.descrizione || '') + ': ' + e.message); }
  });
  const lock = LockService.getDocumentLock();
  lock.waitLock(20000);
  try {
    appendOperazioni_(op, pronte);
    p.setProperty('SB_COPIATO_FINO', righe[righe.length - 1].creato_il);
  } finally { lock.releaseLock(); }
  try { svuotaStats_(); } catch (e) { /* niente */ }
  if (scartate.length) console.warn('Non copiati nel foglio (conto o categoria assenti):\n' + scartate.join('\n'));
}

function attivaCopiaDaSupabase() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'copiaDaSupabase').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('copiaDaSupabase').timeBased().everyMinutes(15).create();
  copiaDaSupabase();
  Logger.log('Copia da Supabase attiva ogni 15 minuti.');
}
