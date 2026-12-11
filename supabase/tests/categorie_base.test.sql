-- 11/12/2026: categorie di partenza create una volta sola, per l'utente che le chiede.
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000e1', 'e@prova.local');
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000e1', 'role', 'authenticated', 'aal', 'aal2')::text, true);
select set_config('role', 'authenticated', true);
select cmp_ok(crea_categorie_base(), '>', 50, 'crea l''elenco di base');
select is(crea_categorie_base(), 0, 'rieseguita non crea doppioni');
select is((select p.nome from categorie f join categorie p on p.id = f.padre_id where f.nome = 'Giroconto in'), 'Trasferimenti', 'giroconti sotto Trasferimenti');
select * from finish();
rollback;
