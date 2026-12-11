-- 11/12/2026: B non legge, non modifica e non cancella nulla di A; senza TOTP (aal1) non si vede nulla.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@prova.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@prova.local');

create function pg_temp.come(uid text, aal text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, true);
  select set_config('role', 'authenticated', true);
$$;

-- A con 2FA crea i suoi dati
select pg_temp.come('00000000-0000-0000-0000-00000000000a', 'aal2');
insert into conti (id, nome) values ('10000000-0000-0000-0000-000000000001', 'Conto A');
insert into categorie (id, nome) values ('20000000-0000-0000-0000-000000000001', 'Spesa');
insert into movimenti (data, conto_id, importo, categoria_id, descrizione)
values ('2026-12-01', '10000000-0000-0000-0000-000000000001', -12.50, '20000000-0000-0000-0000-000000000001', 'pane');
select is((select count(*)::int from movimenti), 1, 'A vede il suo movimento');
select is((select uscite from v_mensile), 12.50::numeric, 'A vede le sue somme');

-- A senza secondo fattore
select pg_temp.come('00000000-0000-0000-0000-00000000000a', 'aal1');
select is((select count(*)::int from movimenti), 0, 'aal1: nessun movimento');
select is((select count(*)::int from conti), 0, 'aal1: nessun conto');
select throws_ok($$insert into conti (nome) values ('X')$$, '42501', null, 'aal1: non scrive');

-- B con 2FA
select pg_temp.come('00000000-0000-0000-0000-00000000000b', 'aal2');
select is((select count(*)::int from movimenti), 0, 'B non legge i movimenti di A');
select is((select count(*)::int from conti), 0, 'B non legge i conti di A');
select is((select count(*)::int from v_mensile), 0, 'B non vede le somme di A');
update movimenti set importo = 1;
delete from movimenti;
delete from conti;
select throws_ok($$insert into movimenti (data, conto_id, importo) values ('2026-12-01', '10000000-0000-0000-0000-000000000001', 5)$$,
                 '23503', null, 'B non aggancia movimenti al conto di A');
select throws_ok($$insert into conti (user_id, nome) values ('00000000-0000-0000-0000-00000000000a', 'intruso')$$,
                 '42501', null, 'B non scrive righe a nome di A');
select throws_ok($$insert into banche (user_id, banca, session_id) values ('00000000-0000-0000-0000-00000000000b', 'x', 'y')$$,
                 '42501', null, 'il client non scrive in banche');
select throws_ok($$select session_id from banche$$, '42501', null, 'il client non legge session_id');

-- anon non vede nulla
reset role;
set local role anon;
select throws_ok($$select * from movimenti$$, '42501', null, 'anon non legge');

-- A ritrova tutto intatto
select pg_temp.come('00000000-0000-0000-0000-00000000000a', 'aal2');
select is((select importo from movimenti), -12.50::numeric, 'importo di A intatto');
select is((select count(*)::int from conti), 1, 'conto di A intatto');

-- importa_movimenti: doppioni scartati per impronta
select is((select doppioni from importa_movimenti(
  '[{"data":"2026-12-02","conto_id":"10000000-0000-0000-0000-000000000001","importo":-3,"impronta":"x1"},
    {"data":"2026-12-02","conto_id":"10000000-0000-0000-0000-000000000001","importo":-3,"impronta":"x1"}]')),
  1, 'importa_movimenti scarta il doppione');

select * from finish();
rollback;
