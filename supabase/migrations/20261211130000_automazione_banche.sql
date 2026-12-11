-- 11/12/2026: automazione di banche e import (fase 4).

-- regole apprese: stessa categoria di prima -> utilizzi + 1, categoria diversa -> si riparte da 1
create or replace function impara_regole(regole jsonb)
returns int language plpgsql security invoker set search_path = public as $$
declare n int;
begin
  insert into regole_categorie (chiave, categoria_id, utilizzi, ultimo_uso)
  select left(r.chiave, 200), r.categoria_id, 1, current_date
  from jsonb_to_recordset(regole) as r(chiave text, categoria_id uuid)
  where coalesce(r.chiave, '') <> ''
  on conflict (user_id, chiave) do update
    set utilizzi = case when regole_categorie.categoria_id = excluded.categoria_id then regole_categorie.utilizzi + 1 else 1 end,
        categoria_id = excluded.categoria_id, ultimo_uso = current_date;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function impara_regole(jsonb) from public, anon;
grant execute on function impara_regole(jsonb) to authenticated;

-- movimenti archiviati da soli: si possono annullare dall'app
alter table movimenti_banca add column movimento_id uuid references movimenti on delete set null,
  add column automatico text check (automatico in ('regola','giroconto'));
alter table letture_banca add column archiviati int not null default 0;

create or replace function annulla_automatico(id_banca uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.mia_riga(auth.uid()) then raise exception 'serve il secondo fattore' using errcode = '42501'; end if;
  delete from movimenti where id = (select movimento_id from movimenti_banca where id = id_banca and user_id = auth.uid() and automatico is not null);
  update movimenti_banca set stato = 'da_rivedere', gestito_il = null, automatico = null, movimento_id = null
  where id = id_banca and user_id = auth.uid();
end $$;
revoke execute on function annulla_automatico(uuid) from public, anon;
grant execute on function annulla_automatico(uuid) to authenticated;
