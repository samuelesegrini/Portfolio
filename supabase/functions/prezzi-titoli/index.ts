// 11/12/2026: prezzi dei titoli al posto delle formule IMPORTXML.
// Chiamata dall'app con la sessione dell'utente: legge i suoi titoli (RLS) e salva il prezzo di oggi
// in prezzi_titoli. Fonte: Yahoo Finance (campo "simbolo", per esempio SWDA.MI). Nessuna chiave da custodire.
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

async function prezzo(simbolo: string): Promise<number | null> {
  const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(simbolo)}?range=1d&interval=1d`,
    { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!r.ok) return null;
  const j = await r.json();
  const p = j?.chart?.result?.[0]?.meta?.regularMarketPrice;
  return typeof p === 'number' && isFinite(p) ? p : null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: titoli, error } = await sb.from('titoli').select('id,isin,simbolo');
  if (error) return Response.json({ ok: false, error: error.message }, { status: 401, headers: CORS });

  const oggi = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
  const esiti = await Promise.all((titoli ?? []).filter((t) => t.simbolo).map(async (t) => {
    try { return { t, p: await prezzo(t.simbolo!) }; } catch { return { t, p: null }; }
  }));
  const righe = esiti.filter((e) => e.p !== null).map((e) => ({ titolo_id: e.t.id, data: oggi, prezzo: e.p }));
  if (righe.length) {
    const { error: e2 } = await sb.from('prezzi_titoli').upsert(righe);
    if (e2) return Response.json({ ok: false, error: e2.message }, { status: 400, headers: CORS });
  }
  return Response.json({
    ok: true, aggiornati: righe.length,
    mancanti: esiti.filter((e) => e.p === null).map((e) => e.t.isin),
  }, { headers: CORS });
});
