-- 11/12/2026: RLS. Una sola regola: vedi e modifichi le tue righe solo con il secondo fattore (aal2).
create or replace function public.mia_riga(uid uuid) returns boolean
language sql stable set search_path = '' as $$
  select uid = (select auth.uid()) and coalesce((select auth.jwt()->>'aal'), '') = 'aal2'
$$;

do $$
declare t text;
begin
  foreach t in array array['conti','categorie','movimenti','regole_categorie','titoli',
                           'transazioni_titoli','prezzi_titoli','impostazioni_analisi','patrimonio_mensile']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon', t);
    execute format($p$create policy "solo i miei, con 2FA" on %I for all to authenticated
                     using (public.mia_riga(user_id)) with check (public.mia_riga(user_id))$p$, t);
  end loop;

  -- Tabelle scritte solo dalle Edge Functions: il client può solo leggere.
  foreach t in array array['banche','movimenti_banca']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon', t);
    execute format('revoke insert, update, delete, truncate on %I from authenticated', t);
    execute format($p$create policy "leggo le mie" on %I for select to authenticated
                     using (public.mia_riga(user_id))$p$, t);
  end loop;
end $$;

-- session_id della banca: solo le Edge Functions lo leggono.
revoke select on banche from authenticated;
grant select (id, user_id, banca, conti, stato, scade_il, letto_il) on banche to authenticated;
