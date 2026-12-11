-- 11/12/2026: fase 4, banche. Le Edge Functions (service_role) scrivono; il client legge e conferma.
alter table banche add column ultima timestamptz, add column letto jsonb not null default '{}';
alter table banche add constraint banche_user_banca unique (user_id, banca);
alter table movimenti_banca add column iban text, add column tipologia text;

-- state del consenso (30 minuti): lega il ritorno dalla banca all'utente che l'ha chiesto
create table banca_consensi (
  state     text primary key,
  user_id   uuid not null references auth.users on delete cascade,
  banca     text not null,
  creato_il timestamptz not null default now()
);
alter table banca_consensi enable row level security; -- nessuna regola: solo service_role
revoke all on banca_consensi from anon, authenticated;

-- registro delle letture (Profilo › Banche)
create table letture_banca (
  id        bigint generated always as identity primary key,
  user_id   uuid not null references auth.users on delete cascade,
  quando    timestamptz not null default now(),
  banca     text not null,
  conto     text,
  letti     int not null default 0,
  errore    text
);
create index on letture_banca (user_id, quando desc);
alter table letture_banca enable row level security;
revoke all on letture_banca from anon;
revoke insert, update, delete, truncate on letture_banca from authenticated;
create policy "leggo le mie" on letture_banca for select to authenticated using (public.mia_riga(user_id));

-- l'app segna come gestiti i movimenti mostrati nell'anteprima (importati o scartati)
create or replace function segna_movimenti_banca(ids uuid[])
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.mia_riga(auth.uid()) then raise exception 'serve il secondo fattore' using errcode = '42501'; end if;
  update movimenti_banca set stato = 'archiviato', gestito_il = now()
  where user_id = auth.uid() and id = any(ids) and stato = 'da_rivedere';
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function segna_movimenti_banca(uuid[]) from public, anon;
grant execute on function segna_movimenti_banca(uuid[]) to authenticated;
