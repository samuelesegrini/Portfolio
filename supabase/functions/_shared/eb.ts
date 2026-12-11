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
  const auto = await automatizza(sb, uid);
  if (auto.archiviati) await sb.from('letture_banca').insert({ user_id: uid, banca: 'automatico', letti: 0, archiviati: auto.archiviati });
  return { nuovi, esiti, ...auto };
}

export async function stato(sb: SupabaseClient, uid: string) {
  const { data: banche } = await sb.from('banche').select('banca,scade_il,ultima,stato,conti').eq('user_id', uid).order('banca');
  const { data: dr } = await sb.from('movimenti_banca').select('conto_id,conti(nome)').eq('user_id', uid).eq('stato', 'da_rivedere');
  const conteggio: Record<string, number> = {};
  // deno-lint-ignore no-explicit-any
  (dr || []).forEach((r: any) => { const n = r.conti?.nome || '?'; conteggio[n] = (conteggio[n] || 0) + 1; });
  const settimana = new Date(Date.now() - 7 * 864e5).toISOString();
  const { data: auto } = await sb.from('movimenti_banca').select('id,data,importo,nome,descrizione,automatico,gestito_il,conti(nome),movimenti(categorie(nome))')
    .eq('user_id', uid).not('automatico', 'is', null).gte('gestito_il', settimana).order('gestito_il', { ascending: false }).limit(30);
  const corto = (i: string) => i ? i.slice(0, 2) + '…' + i.slice(-4) : '';
  return {
    configurata: configurata(), automatica: true,
    // deno-lint-ignore no-explicit-any
    banche: (banche || []).map((b: any) => ({ nome: b.banca, scade: b.scade_il, ultima: b.ultima, daRicollegare: b.stato === 'da_ricollegare',
      // deno-lint-ignore no-explicit-any
      conti: (b.conti || []).map((c: any) => ({ conto: c.conto || '', iban: corto(c.iban), errore: c.errore || '' })) })),
    // deno-lint-ignore no-explicit-any
    automatici: (auto || []).map((a: any) => ({ id: a.id, data: a.data, importo: Number(a.importo), testo: a.nome || a.descrizione || '',
      conto: a.conti?.nome || '', categoria: a.movimenti?.categorie?.nome || '', come: a.automatico })),
    daRivedere: Object.keys(conteggio).sort().map((k) => ({ conto: k, n: conteggio[k] })),
  };
}

// ---- 11/12/2026: automazione (come normTesto_/chiaveMovimento_/impronta_ di Code.gs e dell'app) ----
export function normTesto(s: string) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\b(gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)\b/g, ' ')
    .replace(/[^a-z]+/g, ' ')
    .replace(/\b(srl|snc|sas|spa|di|del|della|e|il|la|lo|le|per|mese|www|it|com)\b/g, ' ')
    .replace(/\b[a-z]\b/g, ' ').replace(/\s+/g, ' ').trim();
}
// 11/12/2026: chiave = esercente, senza il testo fisso della banca (come backend-supabase.js)
const FISSE = /\b(pagamento|pagam|pos|effettuato|effettuata|alle|ore|mediante|carta|xxxx|xx|presso|cless|contactless|operazione|tramite|acquisto|addebito|disposizione|sdd|ricarica|prelievo|bancomat|circuito|debit|visa|mastercard|maestro)\b/g;
export function esercente(t: string) {
  let n = normTesto(t);
  const i = n.lastIndexOf(' presso ');
  if (i >= 0) n = n.slice(i + 8);
  return n.replace(FISSE, ' ').replace(/\s+/g, ' ').trim();
}
export function chiaveMovimento(r: { nome?: string; descrizione?: string; tipologia?: string }) {
  const bonifico = /bonific|giroconto|sepa|addebito/i.test(r.tipologia || '');
  return esercente((bonifico ? (r.descrizione || r.nome) : (r.nome || r.descrizione)) || '').split(' ').slice(0, 4).join(' ');
}
export async function impronta(conto: string, data: string, importo: number, testo: string) {
  const raw = [conto.toLowerCase(), data, Number(importo).toFixed(2), normTesto(testo)].join('|');
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw)));
  return btoa(String.fromCharCode(...h)).replace(/\+/g, '-').replace(/\//g, '_').slice(0, 22);
}

// Archivia da soli i movimenti sicuri: regola con almeno `soglia` usi uguali, oppure giroconto tra due conti tuoi.
// Gli altri restano da_rivedere. Ogni archiviazione si può annullare dall'app (annulla_automatico).
export async function automatizza(sb: SupabaseClient, uid: string) {
  const [{ data: righe }, { data: conti }, { data: cat }, { data: reg }, { data: imp }] = await Promise.all([
    sb.from('movimenti_banca').select('id,conto_id,data,importo,nome,descrizione,tipologia,rif_banca').eq('user_id', uid).eq('stato', 'da_rivedere').not('conto_id', 'is', null),
    sb.from('conti').select('id,nome').eq('user_id', uid),
    sb.from('categorie').select('id,nome,padre_id').eq('user_id', uid),
    sb.from('regole_categorie').select('chiave,categoria_id,utilizzi').eq('user_id', uid),
    sb.from('impostazioni_analisi').select('valore').eq('user_id', uid).eq('tipo', 'banca').eq('chiave', 'soglia').maybeSingle(),
  ]);
  const soglia = Number(imp?.valore) || 3;
  const nomeConto = Object.fromEntries((conti || []).map((c) => [c.id, c.nome]));
  const regole = Object.fromEntries((reg || []).map((r) => [r.chiave, r]));
  const girIn = (cat || []).find((c) => c.padre_id && /^giroconto\s+in$/i.test(c.nome))?.id;
  const girOut = (cat || []).find((c) => c.padre_id && /^giroconto\s+out$/i.test(c.nome))?.id;
  const scelte: { r: NonNullable<typeof righe>[number]; categoria_id: string; come: string }[] = [];
  const usate = new Set<string>();

  // giroconti: stesso importo con segno opposto su due conti diversi entro 3 giorni
  if (girIn && girOut) {
    const giorno = (d: string) => Date.parse(d + 'T12:00:00Z') / 864e5;
    for (const a of righe || []) {
      if (usate.has(a.id) || Number(a.importo) >= 0) continue;
      const b = (righe || []).find((x) => !usate.has(x.id) && x.id !== a.id && x.conto_id !== a.conto_id &&
        Math.abs(Number(x.importo) + Number(a.importo)) < 0.005 && Math.abs(giorno(x.data) - giorno(a.data)) <= 3);
      if (!b) continue;
      usate.add(a.id); usate.add(b.id);
      scelte.push({ r: a, categoria_id: girOut, come: 'giroconto' }, { r: b, categoria_id: girIn, come: 'giroconto' });
    }
  }
  for (const r of righe || []) {
    if (usate.has(r.id)) continue;
    const g = regole[chiaveMovimento(r)];
    if (g && g.utilizzi >= soglia) { usate.add(r.id); scelte.push({ r, categoria_id: g.categoria_id, come: 'regola' }); }
  }

  let archiviati = 0;
  for (const s of scelte) {
    const r = s.r, testo = [r.nome, r.descrizione].filter(Boolean).join(' ');
    const { data: m, error } = await sb.from('movimenti').upsert({
      user_id: uid, data: r.data, conto_id: r.conto_id, importo: r.importo, categoria_id: s.categoria_id,
      descrizione: (r.nome || r.descrizione || '').slice(0, 500), extra: 'Importato dalla banca', origine: 'banca', rif_banca: r.rif_banca,
      impronta: await impronta(nomeConto[r.conto_id!] || '', r.data, Number(r.importo), testo),
    }, { onConflict: 'user_id,rif_banca', ignoreDuplicates: true }).select('id').maybeSingle();
    if (error) continue; // per esempio già importato dal file: resta da rivedere
    await sb.from('movimenti_banca').update({ stato: 'archiviato', gestito_il: new Date().toISOString(), automatico: s.come, movimento_id: m?.id ?? null }).eq('id', r.id);
    archiviati++;
  }
  return { archiviati, daRivedere: (righe || []).length - archiviati };
}
