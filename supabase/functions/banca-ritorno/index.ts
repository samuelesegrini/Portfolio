// 11/12/2026: ritorno dalla banca dopo il consenso (prima: doGet di Code.gs). Pagina pubblica (verify_jwt = false):
// lo "state" casuale, salvato da banca-collega per 30 minuti, lega il ritorno all'utente.
import { admin, APP_URL, ebApi, sincronizza } from '../_shared/eb.ts';

Deno.serve(async (req) => {
  const p = new URL(req.url).searchParams, sb = admin();
  let esito = 'ok', dettaglio = '';
  try {
    const state = String(p.get('state') || '').slice(0, 80);
    const { data: c } = await sb.from('banca_consensi').delete().eq('state', state).gt('creato_il', new Date(Date.now() - 1800e3).toISOString()).select().maybeSingle();
    if (!c) throw new Error('Link scaduto o non valido: ricomincia dall\'app');
    if (p.get('error')) throw new Error('La banca non ha dato il consenso (' + String(p.get('error')).slice(0, 80) + ')');
    const s = await ebApi('POST', '/sessions', { code: String(p.get('code')) });
    const { data: vecchia } = await sb.from('banche').select('session_id,letto').eq('user_id', c.user_id).eq('banca', c.banca).maybeSingle();
    const { error } = await sb.from('banche').upsert({
      user_id: c.user_id, banca: c.banca, session_id: s.session_id, scade_il: s.access?.valid_until || null, stato: 'attiva', letto: vecchia?.letto || {},
      // deno-lint-ignore no-explicit-any
      conti: (s.accounts || []).map((a: any) => ({ uid: a.uid, iban: String(a.account_id?.iban || '').replace(/\s/g, '').toUpperCase(), nome: String(a.name || a.product || '') })),
    }, { onConflict: 'user_id,banca' });
    if (error) throw new Error(error.message);
    if (vecchia?.session_id && vecchia.session_id !== s.session_id) { try { await ebApi('DELETE', '/sessions/' + encodeURIComponent(vecchia.session_id)); } catch { /* già chiusa */ } }
    try { const r = await sincronizza(sb, c.user_id); dettaglio = String(r.nuovi); } catch { /* si riprova con Leggi ora */ }
  } catch (e) {
    esito = 'errore'; dettaglio = String((e as Error).message || e).slice(0, 200);
  }
  // torna all'app, che mostra l'esito (Profilo › Banche)
  const u = new URL(APP_URL);
  u.searchParams.set('banca', esito); if (dettaglio) u.searchParams.set('dettaglio', dettaglio);
  return Response.redirect(u.toString(), 303);
});
