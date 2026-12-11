-- 11/12/2026: il classificatore impara dallo storico dell'utente e non vede quello degli altri.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c1', 'c@prova.local'), ('00000000-0000-0000-0000-0000000000c2', 'd@prova.local');
create function pg_temp.come(uid text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  select set_config('role', 'authenticated', true);
$$;
select pg_temp.come('00000000-0000-0000-0000-0000000000c1');
insert into conti (id, nome) values ('30000000-0000-0000-0000-000000000001', 'C');
insert into categorie (id, nome) values ('40000000-0000-0000-0000-000000000001', 'Spesa'), ('40000000-0000-0000-0000-000000000002', 'Auto');
insert into categorie (id, nome, padre_id) values
  ('40000000-0000-0000-0000-000000000011', 'Supermercato', '40000000-0000-0000-0000-000000000001'),
  ('40000000-0000-0000-0000-000000000012', 'Benzina', '40000000-0000-0000-0000-000000000002');
insert into movimenti (data, conto_id, importo, categoria_id, descrizione)
select '2026-12-01', '30000000-0000-0000-0000-000000000001', -10, '40000000-0000-0000-0000-000000000011', d
from unnest(array['Esselunga Milano', 'Esselunga via Roma', 'Coop Lombardia', 'Lidl spesa']) d;
insert into movimenti (data, conto_id, importo, categoria_id, descrizione)
select '2026-12-01', '30000000-0000-0000-0000-000000000001', -50, '40000000-0000-0000-0000-000000000012', d
from unnest(array['Eni station Milano', 'Q8 carburante', 'Eni carburante A4']) d;
select is((select categoria_id from suggerisci_categorie(array['PAGAMENTO CARTA ESSELUNGA 1234']) where i = 1),
  '40000000-0000-0000-0000-000000000011'::uuid, 'testo nuovo con Esselunga -> Supermercato');
select is((select categoria_id from suggerisci_categorie(array['ENI 0042 SELF']) where i = 1),
  '40000000-0000-0000-0000-000000000012'::uuid, 'Eni -> Benzina');
insert into movimenti (data, conto_id, importo, categoria_id, descrizione)
select '2026-12-02', '30000000-0000-0000-0000-000000000001', -2, '40000000-0000-0000-0000-000000000012', d
from unnest(array['PAGAMENTO POS EFFETTUATO IL 18/11/2026 ALLE ORE 11:11 MEDIANTE LA CARTA 4234 XXXX XXXX XX30 PRESSO CLESS TICKET ATM MILANO MILANO',
                  'PAGAMENTO POS EFFETTUATO IL 19/11/2026 ALLE ORE 08:02 MEDIANTE LA CARTA 4234 XXXX XXXX XX30 PRESSO CLESS TICKET ATM MILANO MILANO']) d;
select is((select categoria_id from suggerisci_categorie(array['PAGAMENTO POS EFFETTUATO IL 20/11/2026 ALLE ORE 18:30 MEDIANTE LA CARTA 4234 XXXX XXXX XX30 PRESSO ESSELUNGA MILANO']) where i = 1),
  '40000000-0000-0000-0000-000000000011'::uuid, 'POS: conta l''esercente, non il testo fisso della banca');
select pg_temp.come('00000000-0000-0000-0000-0000000000c2');
select is((select count(*)::int from suggerisci_categorie(array['Esselunga'])), 0, 'un altro utente non usa lo storico di C');
select * from finish();
rollback;
