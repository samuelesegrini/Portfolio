// 11/12/2026: Enable Banking, tradotto dalla sezione BANCHE di Code.gs. Segreti: EB_APP_ID, EB_CHIAVE (file .pem).
import { importPKCS8, SignJWT } from 'npm:jose@5';
import { createClient, SupabaseClient } from 'npm:@supabase/supabase-js@2';

export const EB_API = 'https://api.enablebanking.com';
export const EB_GIORNI_MAX = 180, EB_GIORNI_INDIETRO = 89, EB_SOVRAPPOSIZIONE = 5;
export const RITORNO = Deno.env.get('SUPABASE_URL')! + '/functions/v1/banca-ritorno';
export const APP_URL = Deno.env.get('APP_URL') || 'https://samuelesegrini.github.io/Portfolio/';

export const admin = (): SupabaseClient => createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
export const configurata = () => !!(Deno.env.get('EB_APP_ID') && Deno.env.get('EB_CHIAVE'));

function pem(): string {
  const raw = Deno.env.get('EB_CHIAVE') || '';
  if (!raw) throw new Error('Banche non configurate: manca il segreto EB_CHIAVE');
  const corpo = raw.replace(/-----(BEGIN|END) PRIVATE KEY-----/g, '').replace(/\\n/g, '').replace(/\s+/g, '');
  return '-----BEGIN PRIVATE KEY-----\n' + corpo.match(/.{1,64}/g)!.join('\n') + '\n-----END PRIVATE KEY-----\n';
}

let chiave: CryptoKey | null = null;
async function jwt(): Promise<string> {
  const app = Deno.env.get('EB_APP_ID');
  if (!app) throw new Error('Banche non configurate: manca il segreto EB_APP_ID');
  chiave = chiave || await importPKCS8(pem(), 'RS256');
  const ora = Math.floor(Date.now() / 1000);
  return await new SignJWT({}).setProtectedHeader({ typ: 'JWT', alg: 'RS256', kid: app })
    .setIssuer('enablebanking.com').setAudience('api.enablebanking.com').setIssuedAt(ora).setExpirationTime(ora + 3600).sign(chiave);
}

export class EbErrore extends Error { constructor(m: string, public codice: number, public tipo?: string) { super(m); } }

// deno-lint-ignore no-explicit-any
export async function ebApi(metodo: string, percorso: string, corpo?: unknown): Promise<any> {
  const r = await fetch(EB_API + percorso, {
    method: metodo, headers: { Authorization: 'Bearer ' + await jwt(), ...(corpo ? { 'Content-Type': 'application/json' } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  let j = null; try { j = await r.json(); } catch { /* non JSON */ }
  if (r.status >= 300) throw new EbErrore('Enable Banking ' + r.status + (j && (j.error || j.message) ? ': ' + String(j.error || j.message).slice(0, 160) : ''), r.status, j?.error);
  return j || {};
}

export async function elenco() {
  const j = await ebApi('GET', '/aspsps?country=IT&psu_type=personal');
  // deno-lint-ignore no-explicit-any
  return (j.aspsps || []).map((a: any) => ({ nome: String(a.name), beta: !!a.beta, giorni: a.maximum_consent_validity ? Math.floor(a.maximum_consent_validity / 86400) : null }))
    .sort((a: { nome: string }, b: { nome: string }) => a.nome.localeCompare(b.nome));
}

const giorniPrima = (iso: string, n: number) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };

async function sha(t: string) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return [...new Uint8Array(h)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Movimento di Enable Banking -> riga di movimenti_banca. null = da saltare (solo contabilizzati, BOOK).
// deno-lint-ignore no-explicit-any
export async function riga(t: any) {
  if (t.status && t.status !== 'BOOK') return null;
  const data = String(t.booking_date || t.transaction_date || t.value_date || '').slice(0, 10);
  let importo = Number(t.transaction_amount?.amount);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || !isFinite(importo) || importo === 0) return null;
  if (t.credit_debit_indicator === 'DBIT') importo = -Math.abs(importo);
  else if (t.credit_debit_indicator === 'CRDT') importo = Math.abs(importo);
  importo = Math.round(importo * 100) / 100;
  const contro = importo < 0 ? t.creditor : t.debtor;
  const nome = String(contro?.name || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  const descrizione = [].concat(t.remittance_information || []).join(' ').replace(/\s+/g, ' ').trim().slice(0, 500);
  const tipologia = String(t.bank_transaction_code?.description || t.bank_transaction_code?.code || '').trim().slice(0, 100);
  const rif = String(t.entry_reference || t.transaction_id || '') || 'h:' + await sha(data + '|' + importo + '|' + nome + ' ' + descrizione);
  return { rif, data, importo, nome, descrizione, tipologia };
}

// Legge i movimenti nuovi delle banche di un utente e li salva come da_rivedere (doppioni scartati dal vincolo unique).
export async function sincronizza(sb: SupabaseClient, uid: string) {
  const oggi = new Date().toISOString().slice(0, 10);
  const { data: banche } = await sb.from('banche').select('*').eq('user_id', uid);
  const { data: conti } = await sb.from('conti').select('id,nome,iban').eq('user_id', uid);
  const perIban = Object.fromEntries((conti || []).filter((c) => c.iban).map((c) => [String(c.iban).replace(/\s/g, '').toUpperCase(), c]));
  const esiti: { banca: string; conto?: string; nuovi?: number; errore?: string }[] = [];
  let nuovi = 0;
  for (const b of banche || []) {
    if (b.scade_il && Date.parse(b.scade_il) < Date.now()) {
      esiti.push({ banca: b.banca, errore: 'consenso scaduto: rinnovalo' });
      await sb.from('banche').update({ stato: 'da_ricollegare' }).eq('id', b.id);
      continue;
    }
    const letto = b.letto || {}, contiB = b.conti || [];
    let scaduta = false;
    for (const c of contiB) {
      const conto = perIban[c.iban];
      try {
        if (!conto) throw new Error('nessun conto con IBAN …' + String(c.iban).slice(-4) + ': aggiungi l\'IBAN al conto');
        const da = letto[c.iban] ? giorniPrima(letto[c.iban], EB_SOVRAPPOSIZIONE) : giorniPrima(oggi, EB_GIORNI_INDIETRO);
        const righe = [];
        let k: string | null = null, giri = 0;
        do {
          const j = await ebApi('GET', '/accounts/' + encodeURIComponent(c.uid) + '/transactions?date_from=' + da + (k ? '&continuation_key=' + encodeURIComponent(k) : ''));
          for (const t of j.transactions || []) {
            const r = await riga(t);
            if (r) righe.push({ user_id: uid, rif_banca: c.iban + '|' + r.rif, banca_id: b.id, conto_id: conto.id, iban: c.iban, data: r.data, importo: r.importo, nome: r.nome, descrizione: r.descrizione, tipologia: r.tipologia });
          }
          k = j.continuation_key || null;
        } while (k && ++giri < 20);
        let n = 0;
        if (righe.length) {
          const { data: ins, error } = await sb.from('movimenti_banca').upsert(righe, { onConflict: 'user_id,rif_banca', ignoreDuplicates: true }).select('id');
          if (error) throw new Error(error.message);
          n = ins?.length || 0;
        }
        letto[c.iban] = oggi; c.conto = conto.nome; c.errore = '';
        nuovi += n;
        esiti.push({ banca: b.banca, conto: conto.nome, nuovi: n });
        await sb.from('letture_banca').insert({ user_id: uid, banca: b.banca, conto: conto.nome, letti: n });
      } catch (e) {
        const err = e as EbErrore;
        if (err.codice === 401 || err.codice === 403) scaduta = true;
        c.errore = err.tipo === 'ASPSP_RATE_LIMIT_EXCEEDED' ? 'la banca limita le letture: riprovo più tardi'
          : scaduta ? 'accesso negato dalla banca: rinnova il consenso' : String(err.message).slice(0, 200);
        esiti.push({ banca: b.banca, conto: conto?.nome || '…' + String(c.iban).slice(-4), errore: c.errore });
        await sb.from('letture_banca').insert({ user_id: uid, banca: b.banca, conto: conto?.nome || null, errore: c.errore });
      }
    }
    await sb.from('banche').update({ letto, conti: contiB, ultima: new Date().toISOString(), letto_il: new Date().toISOString(), ...(scaduta ? { stato: 'da_ricollegare' } : {}) }).eq('id', b.id);
  }
  return { nuovi, esiti };
}

export async function stato(sb: SupabaseClient, uid: string) {
  const { data: banche } = await sb.from('banche').select('banca,scade_il,ultima,stato,conti').eq('user_id', uid).order('banca');
  const { data: dr } = await sb.from('movimenti_banca').select('conto_id,conti(nome)').eq('user_id', uid).eq('stato', 'da_rivedere');
  const conteggio: Record<string, number> = {};
  // deno-lint-ignore no-explicit-any
  (dr || []).forEach((r: any) => { const n = r.conti?.nome || '?'; conteggio[n] = (conteggio[n] || 0) + 1; });
  const corto = (i: string) => i ? i.slice(0, 2) + '…' + i.slice(-4) : '';
  return {
    configurata: configurata(), automatica: true,
    // deno-lint-ignore no-explicit-any
    banche: (banche || []).map((b: any) => ({ nome: b.banca, scade: b.scade_il, ultima: b.ultima, daRicollegare: b.stato === 'da_ricollegare',
      // deno-lint-ignore no-explicit-any
      conti: (b.conti || []).map((c: any) => ({ conto: c.conto || '', iban: corto(c.iban), errore: c.errore || '' })) })),
    daRivedere: Object.keys(conteggio).sort().map((k) => ({ conto: k, n: conteggio[k] })),
  };
}
