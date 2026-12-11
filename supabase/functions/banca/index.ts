// 11/12/2026: banche dall'app (stato, elenco, collega, scollega, sincronizza) e lettura pianificata.
// Dall'app: sessione dell'utente con secondo fattore (aal2). Pianificata: Authorization: Bearer <CRON_TOKEN>.
import { admin, configurata, ebApi, elenco, EB_GIORNI_MAX, RITORNO, sincronizza, stato } from '../_shared/eb.ts';

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const rispondi = (o: unknown, s = 200) => Response.json(o, { status: s, headers: CORS });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const sb = admin();
  const auth = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  try {
    // lettura ogni 6 ore (GitHub Actions): tutti gli utenti con banche collegate
    const cron = Deno.env.get('CRON_TOKEN');
    if (cron && auth === cron) {
      const { data } = await sb.from('banche').select('user_id');
      const utenti = [...new Set((data || []).map((r) => r.user_id))];
      const esiti = [];
      for (const u of utenti) esiti.push(await sincronizza(sb, u));
      return rispondi({ ok: true, utenti: utenti.length, nuovi: esiti.reduce((t, e) => t + e.nuovi, 0) });
    }

    const { data: u, error } = await sb.auth.getUser(auth);
    if (error || !u.user) return rispondi({ ok: false, error: 'SESSIONE: accedi di nuovo' }, 401);
    const aal = JSON.parse(atob(auth.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).aal;
    if (aal !== 'aal2') return rispondi({ ok: false, error: 'Serve il secondo fattore' }, 403);
    const uid = u.user.id;
    const x = await req.json().catch(() => ({}));

    switch (x.azione) {
      case 'stato': return rispondi({ ok: true, ...(await stato(sb, uid)) });
      case 'elenco': return rispondi({ ok: true, banche: await elenco() });
      case 'collega': {
        if (!configurata()) throw new Error('Banche non configurate: mancano i segreti EB_APP_ID ed EB_CHIAVE');
        const nome = String(x.banca || '').trim(), asp = (await elenco()).find((b: { nome: string }) => b.nome === nome);
        if (!asp) throw new Error('Banca non trovata nell\'elenco di Enable Banking: ' + nome);
        const giorni = Math.max(1, Math.min(EB_GIORNI_MAX, asp.giorni || EB_GIORNI_MAX));
        const state = crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '');
        await sb.from('banca_consensi').delete().lt('creato_il', new Date(Date.now() - 1800e3).toISOString());
        await sb.from('banca_consensi').insert({ state, user_id: uid, banca: nome });
        const j = await ebApi('POST', '/auth', {
          access: { valid_until: new Date(Date.now() + giorni * 864e5 - 6e5).toISOString() },
          aspsp: { name: nome, country: 'IT' }, state, psu_type: 'personal', redirect_url: RITORNO,
        });
        return rispondi({ ok: true, url: j.url, giorni });
      }
      case 'scollega': {
        const { data: b } = await sb.from('banche').select('id,session_id').eq('user_id', uid).eq('banca', String(x.banca || '')).maybeSingle();
        if (!b) throw new Error('Banca non collegata: ' + x.banca);
        try { await ebApi('DELETE', '/sessions/' + encodeURIComponent(b.session_id)); } catch { /* già chiusa */ }
        await sb.from('banche').delete().eq('id', b.id);
        return rispondi({ ok: true, ...(await stato(sb, uid)) });
      }
      case 'sincronizza': {
        const { data: b } = await sb.from('banche').select('ultima').eq('user_id', uid).order('ultima', { ascending: false }).limit(1).maybeSingle();
        // le banche concedono circa 4 letture al giorno: dal pulsante al massimo una all'ora
        if (b?.ultima && Date.now() - Date.parse(b.ultima) < 3600e3 && !x.forza) throw new Error('Ultima lettura meno di un\'ora fa: riprova più tardi');
        const r = await sincronizza(sb, uid);
        return rispondi({ ok: true, ...r, stato: await stato(sb, uid) });
      }
      default: throw new Error('Azione sconosciuta: ' + x.azione);
    }
  } catch (e) {
    return rispondi({ ok: false, error: String((e as Error).message || e) }, 400);
  }
});
