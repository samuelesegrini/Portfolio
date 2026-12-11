-- 11/12/2026: il classificatore ignora il testo fisso dei pagamenti con carta
-- ("pagamento pos effettuato il ... alle ore ... mediante la carta xxxx ... presso ESERCENTE"): conta solo l'esercente.
create or replace function parole(t text) returns setof text language sql immutable as $$
  select w from regexp_split_to_table(regexp_replace(
           -- se c'è "presso", tengo solo quello che viene dopo (l'esercente)
           regexp_replace(lower(coalesce(t, '')), '^.*\mpresso\M', ''),
           '[^a-zàèéìòù]+', ' ', 'g'), ' ') w
  where length(w) > 2 and w not in ('srl','spa','snc','sas','del','della','per','con','www','com','pagamento','carta','presso','bonifico','addebito','sepa',
    'pos','effettuato','effettuata','alle','ore','mediante','xxxx','cless','contactless','operazione','tramite','acquisto','circuito','visa','mastercard','maestro')
$$;

-- regole imparate con la vecchia chiave (tutti i POS sotto "pagamento pos effettuato alle"): non valgono più
delete from regole_categorie where chiave like 'pagamento pos%' or chiave like 'pos %';
