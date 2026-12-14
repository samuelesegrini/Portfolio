-- 14/12/2026: le chiavi Enable Banking degli utenti non sono leggibili dall'app, nemmeno dal proprietario.
begin;
create extension if not exists pgtap with schema extensions;
select plan(2);
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000e1', 'e@prova.local');
insert into banca_credenziali (user_id, chiave, certificato) values ('00000000-0000-0000-0000-0000000000e1', 'x', 'y');
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000e1', 'role', 'authenticated', 'aal', 'aal2')::text, true);
set local role authenticated;
select throws_ok('select * from banca_credenziali', '42501', null, 'authenticated non legge le credenziali');
select throws_ok($$insert into banca_credenziali (user_id, chiave, certificato) values ('00000000-0000-0000-0000-0000000000e1', 'a', 'b')$$, '42501', null, 'né le scrive');
select * from finish();
rollback;
