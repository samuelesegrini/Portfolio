-- 11/12/2026: campi dei titoli usati dall'app (oggi in ST01/ST02 e nella scheda Appoggio).
alter table titoli add column simbolo text, add column mercato text, add column valuta text not null default 'EUR';
alter table transazioni_titoli add column intermedio text;
-- il tipo arriva dalle liste di Appoggio ("Acquisto", "Vendita", ...): basta sapere se è una vendita
alter table transazioni_titoli drop constraint transazioni_titoli_tipo_check;
alter table transazioni_titoli add constraint transazioni_titoli_tipo_check check (length(tipo) between 1 and 40);

create or replace view v_posizioni_titoli with (security_invoker = true) as
select t.user_id, t.id as titolo_id, t.isin, t.nome,
       sum(case when x.tipo ilike 'vendit%' then -x.qta else x.qta end) as qta,
       sum(case when x.tipo ilike 'vendit%' then 0 else x.qta * x.prezzo + x.commissioni end) as investito,
       (select p.prezzo from prezzi_titoli p where p.titolo_id = t.id order by p.data desc limit 1) as ultimo_prezzo
from titoli t join transazioni_titoli x on x.titolo_id = t.id
group by t.id;
