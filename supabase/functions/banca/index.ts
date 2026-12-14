// 11/12/2026: banche dall'app (stato, elenco, collega, scollega, sincronizza) e lettura pianificata.
// Dall'app: sessione dell'utente con secondo fattore (aal2). Pianificata: Authorization: Bearer <CRON_TOKEN>.
import { admin, cifra, configurata, credenziali, daPem, decifra, ebApi, EbErrore, elenco, EB_GIORNI_MAX, RITORNO, sincronizza, stato } from '../_shared/eb.ts';
import { nuovaChiave } from '../_shared/certificato.ts';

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

    const cred = await credenziali(sb, uid);
    switch (x.azione) {
      case 'stato': return rispondi({ ok: true, ...(await stato(sb, uid)) });
      case 'elenco': return rispondi({ ok: true, banche: await elenco(cred) });

      // ---- 14/12/2026: la tua app Enable Banking ----
      case 'chiave_stato': {
        const { data } = await sb.from('banca_credenziali').select('app_id,certificato,verificata,nome_app').eq('user_id', uid).maybeSingle();
        return rispondi({ ok: true, presente: !!data, appId: data?.app_id || '', certificato: data?.certificato || '', verificata: !!data?.verificata, nomeApp: data?.nome_app || '', redirect: RITORNO, globale: configurata() });
      }
      case 'chiave_prepara': { // crea (una volta) chiave e certificato da caricare nel pannello
        const { data } = await sb.from('banca_credenziali').select('certificato').eq('user_id', uid).maybeSingle();
        if (data && !x.nuova) return rispondi({ ok: true, certificato: data.certificato, redirect: RITORNO });
        const k = nuovaChiave(u.user.email || uid);
        const { error: e } = await sb.from('banca_credenziali').upsert({ user_id: uid, chiave: await cifra(k.chiave), certificato: k.certificato, app_id: null, verificata: false, nome_app: null, aggiornato_il: new Date().toISOString() });
        if (e) throw new Error(e.message);
        return rispondi({ ok: true, certificato: k.certificato, redirect: RITORNO });
      }
      case 'chiave_salva': { // Application ID (+ facoltativo il .pem scaricato dal pannello): verifica in diretta
        const app = String(x.appId || '').trim().toLowerCase();
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(app)) throw new Error('L\'Application ID ha questa forma: aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee');
        const { data: r0 } = await sb.from('banca_credenziali').select('chiave,certificato').eq('user_id', uid).maybeSingle();
        const pemChiave = x.pem ? String(x.pem) : r0 ? await decifra(r0.chiave) : '';
        if (!pemChiave) throw new Error('Manca la chiave: scarica il certificato o carica il file .pem');
        const c = await daPem(app, pemChiave);
        const controlli: { testo: string; ok: boolean; aiuto?: string }[] = [];
        // deno-lint-ignore no-explicit-any
        let info: any = null;
        try { info = await ebApi('GET', '/application', undefined, c); controlli.push({ testo: 'App trovata' + (info.name ? ': "' + info.name + '"' : ''), ok: true }, { testo: 'Chiave e Application ID corrispondono', ok: true }); }
        catch (e) {
          const er = e as EbErrore;
          controlli.push({ testo: 'App non raggiungibile', ok: false, aiuto: er.codice === 401 || er.codice === 403
            ? 'L\'Application ID non corrisponde al certificato caricato: controlla di aver caricato finanze-certificato.pem in questa app.' : er.message });
          return rispondi({ ok: true, verificata: false, controlli });
        }
        const red = [].concat(info.redirect_urls || []).map(String);
        if (red.length) controlli.push(red.includes(RITORNO) ? { testo: 'Redirect URL corretto', ok: true }
          : { testo: 'Redirect URL mancante', ok: false, aiuto: 'Aggiungi esattamente ' + RITORNO + ' (senza spazi) tra gli "Allowed redirect URLs".' });
        if (info.active === false) controlli.push({ testo: 'App non ancora attiva', ok: false, aiuto: 'Nel pannello scegli "Activate by linking accounts" e collega almeno un conto.' });
        else controlli.push({ testo: 'App attiva', ok: true });
        const ok = controlli.every((k) => k.ok);
        const riga = { user_id: uid, app_id: app, verificata: ok, nome_app: String(info.name || '').slice(0, 100) || null, aggiornato_il: new Date().toISOString(),
          ...(x.pem ? { chiave: await cifra(pemChiave), certificato: r0?.certificato || '' } : {}) };
        const { error: e } = r0 ? await sb.from('banca_credenziali').update(riga).eq('user_id', uid) : await sb.from('banca_credenziali').insert(riga);
        if (e) throw new Error(e.message);
        return rispondi({ ok: true, verificata: ok, controlli });
      }
      case 'chiave_togli': {
        await sb.from('banca_credenziali').delete().eq('user_id', uid);
        return rispondi({ ok: true });
      }

      case 'collega': {
        if (!cred && !configurata()) throw new Error('Banche non configurate: collega prima la tua app Enable Banking');
        const nome = String(x.banca || '').trim(), asp = (await elenco(cred)).find((b: { nome: string }) => b.nome === nome);
        if (!asp) throw new Error('Banca non trovata nell\'elenco di Enable Banking: ' + nome);
        const giorni = Math.max(1, Math.min(EB_GIORNI_MAX, asp.giorni || EB_GIORNI_MAX));
        const state = crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '');
        await sb.from('banca_consensi').delete().lt('creato_il', new Date(Date.now() - 1800e3).toISOString());
        await sb.from('banca_consensi').insert({ state, user_id: uid, banca: nome });
        const j = await ebApi('POST', '/auth', {
          access: { valid_until: new Date(Date.now() + giorni * 864e5 - 6e5).toISOString() },
          aspsp: { name: nome, country: 'IT' }, state, psu_type: 'personal', redirect_url: RITORNO,
        }, cred);
        return rispondi({ ok: true, url: j.url, giorni });
      }
      case 'scollega': {
        const { data: b } = await sb.from('banche').select('id,session_id').eq('user_id', uid).eq('banca', String(x.banca || '')).maybeSingle();
        if (!b) throw new Error('Banca non collegata: ' + x.banca);
        try { await ebApi('DELETE', '/sessions/' + encodeURIComponent(b.session_id), undefined, cred); } catch { /* già chiusa */ }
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
