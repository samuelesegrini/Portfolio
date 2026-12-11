-- 11/12/2026: classificatore delle categorie (Naive Bayes multinomiale sulle parole delle tue operazioni).
-- Gira nel database con la RLS dell'utente: impara solo dal tuo storico e si aggiorna a ogni conferma.
create or replace function parole(t text) returns setof text language sql immutable as $$
  select w from regexp_split_to_table(regexp_replace(lower(coalesce(t, '')), '[^a-zàèéìòù]+', ' ', 'g'), ' ') w
  where length(w) > 2 and w not in ('srl','spa','snc','sas','del','della','per','con','www','com','pagamento','carta','presso','bonifico','addebito','sepa')
$$;

-- testi: elenco di descrizioni; per ognuna la categoria più probabile e la sua probabilità (0-1)
create or replace function suggerisci_categorie(testi text[])
returns table (i int, categoria_id uuid, probabilita numeric)
language sql stable security invoker set search_path = public as $$
  with storia as (
    select m.categoria_id, m.descrizione from movimenti m
    join categorie c on c.id = m.categoria_id and c.padre_id is not null
    order by m.data desc limit 20000
  ),
  tok as (select s.categoria_id, w from storia s, parole(s.descrizione) w),
  prior as (select s.categoria_id, count(*)::float8 n from storia s group by 1),
  cw as (select t.categoria_id, t.w, count(*)::float8 c from tok t group by 1, 2),
  tot as (select t.categoria_id, count(*)::float8 t from tok t group by 1),
  voc as (select count(distinct w)::float8 v from tok),
  inp as (select x.i::int as i, w from unnest(testi) with ordinality x(testo, i), parole(x.testo) w
          where w in (select w from cw)),
  punti as (
    select inp.i, p.categoria_id,
           ln(p.n / (select sum(n) from prior)) + sum(ln((coalesce(cw.c, 0) + 1) / (coalesce(tot.t, 0) + (select v from voc)))) as s
    from inp cross join prior p
    left join cw on cw.categoria_id = p.categoria_id and cw.w = inp.w
    left join tot on tot.categoria_id = p.categoria_id
    group by inp.i, p.categoria_id, p.n
  ),
  norm as (select punti.*, exp(s - max(s) over (partition by punti.i)) e from punti)
  select distinct on (n.i) n.i, n.categoria_id, round((n.e / sum(n.e) over (partition by n.i))::numeric, 3)
  from norm n order by n.i, n.e desc
$$;
revoke execute on function suggerisci_categorie(text[]) from public, anon;
grant execute on function suggerisci_categorie(text[]) to authenticated;
