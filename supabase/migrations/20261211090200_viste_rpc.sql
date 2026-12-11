-- 11/12/2026: viste al posto di BigQuery (security_invoker: rispettano la RLS).
-- Versione di partenza: nella fase 3 si allineano al centesimo con VW_Analisi_Spese / VW_Andamento_Patrimonio.

create view v_mensile with (security_invoker = true) as
select m.user_id, date_trunc('month', m.data)::date as mese, c.padre_id, m.categoria_id,
       coalesce(sum(m.importo) filter (where m.importo > 0), 0) as entrate,
       coalesce(-sum(m.importo) filter (where m.importo < 0), 0) as uscite,
       count(*) as n
from movimenti m left join categorie c on c.id = m.categoria_id
group by 1, 2, 3, 4;

create view v_saldi with (security_invoker = true) as
select c.user_id, c.id as conto_id, c.nome,
       c.saldo_iniziale + coalesce(sum(m.importo), 0) as saldo
from conti c left join movimenti m on m.conto_id = c.id
group by c.id;

create view v_posizioni_titoli with (security_invoker = true) as
select t.user_id, t.id as titolo_id, t.isin, t.nome,
       sum(case x.tipo when 'acquisto' then x.qta else -x.qta end) as qta,
       sum(case x.tipo when 'acquisto' then x.qta * x.prezzo + x.commissioni else 0 end) as investito,
       (select p.prezzo from prezzi_titoli p where p.titolo_id = t.id order by p.data desc limit 1) as ultimo_prezzo
from titoli t join transazioni_titoli x on x.titolo_id = t.id
group by t.id;

create view v_patrimonio with (security_invoker = true) as
select user_id, mese, sum(valore) as totale
from patrimonio_mensile group by 1, 2;

-- RPC in transazione: o va tutto o non va niente. security invoker: valgono le regole RLS.
-- righe: [{data, conto_id, importo, categoria_id, descrizione, extra, impronta}]
create or replace function importa_movimenti(righe jsonb)
returns table (inseriti int, doppioni int)
language plpgsql security invoker set search_path = public as $$
declare n int; tot int := jsonb_array_length(righe);
begin
  insert into movimenti (data, conto_id, importo, categoria_id, descrizione, extra, origine, impronta)
  select r.data, r.conto_id, r.importo, r.categoria_id, coalesce(r.descrizione, ''), r.extra, 'file', r.impronta
  from jsonb_to_recordset(righe) as r(data date, conto_id uuid, importo numeric, categoria_id uuid,
                                      descrizione text, extra text, impronta text)
  on conflict (user_id, impronta) do nothing;
  get diagnostics n = row_count;
  return query select n, tot - n;
end $$;

-- Conferma i movimenti letti dalla banca: crea i movimenti, impara la regola, segna come gestiti.
-- scelte: [{id, categoria_id}]
create or replace function conferma_movimenti_banca(scelte jsonb)
returns int
language plpgsql security definer set search_path = public as $$
declare n int; uid uuid := auth.uid();
begin
  if not public.mia_riga(uid) then raise exception 'serve il secondo fattore' using errcode = '42501'; end if;

  with s as (
    select b.*, x.categoria_id
    from jsonb_to_recordset(scelte) as x(id uuid, categoria_id uuid)
    join movimenti_banca b on b.id = x.id and b.user_id = uid and b.stato = 'da_rivedere'
  ), ins as (
    insert into movimenti (user_id, data, conto_id, importo, categoria_id, descrizione, origine, rif_banca)
    select uid, data, conto_id, importo, categoria_id, coalesce(nome, descrizione, ''), 'banca', rif_banca
    from s where conto_id is not null
    on conflict do nothing
    returning rif_banca
  ), reg as (
    insert into regole_categorie (user_id, chiave, categoria_id)
    select distinct on (lower(trim(nome))) uid, lower(trim(nome)), categoria_id
    from s where nome is not null and categoria_id is not null
    on conflict (user_id, chiave) do update
      set utilizzi = case when regole_categorie.categoria_id = excluded.categoria_id
                          then regole_categorie.utilizzi + 1 else 1 end,
          categoria_id = excluded.categoria_id, ultimo_uso = current_date
  )
  update movimenti_banca b set stato = 'archiviato', gestito_il = now()
  from s where b.id = s.id and s.conto_id is not null;
  get diagnostics n = row_count;
  return n;
end $$;

revoke execute on function importa_movimenti(jsonb), conferma_movimenti_banca(jsonb) from public, anon;
grant execute on function importa_movimenti(jsonb), conferma_movimenti_banca(jsonb) to authenticated;
