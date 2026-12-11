-- 11/12/2026: categorie di partenza per un account nuovo. Aggiunge solo quelle che mancano: si può rieseguire.
create or replace function crea_categorie_base()
returns int language plpgsql security invoker set search_path = public as $$
declare
  base jsonb := '[
    ["Entrate", "entrata", ["Stipendio", "Rimborsi", "Regali ricevuti", "Interessi", "Altre entrate"]],
    ["Casa", "uscita", ["Affitto", "Mutuo", "Bollette luce e gas", "Acqua", "Internet e telefono", "Condominio", "Manutenzione", "Arredamento"]],
    ["Spesa", "uscita", ["Supermercato", "Mercato", "Amazon"]],
    ["Trasporti", "uscita", ["Benzina", "Autostrada", "Parcheggi", "Mezzi pubblici", "Treni", "Assicurazione auto", "Manutenzione auto", "Bollo auto"]],
    ["Ristoranti e bar", "uscita", ["Ristoranti", "Bar", "Cibo a domicilio"]],
    ["Salute", "uscita", ["Farmacia", "Visite mediche", "Dentista", "Sport e palestra"]],
    ["Svago", "uscita", ["Cinema e spettacoli", "Viaggi", "Hobby", "Libri"]],
    ["Abbonamenti", "uscita", ["Streaming", "NowTv", "App e software"]],
    ["Persona", "uscita", ["Abbigliamento", "Cura personale", "Regali"]],
    ["Famiglia", "uscita", ["Figli", "Animali", "Istruzione"]],
    ["Banca e tasse", "uscita", ["Canone ContoCorrente", "Commissioni", "Tasse", "Multe"]],
    ["Investimenti", "trasferimento", ["ETF", "Azioni", "Obbligazioni", "Fondo pensione"]],
    ["Trasferimenti", "trasferimento", ["Giroconto in", "Giroconto out", "Prelievo contanti"]],
    ["Altro", "uscita", ["Varie"]]
  ]';
  p jsonb; f text; pid uuid; n int := 0;
begin
  if not public.mia_riga(auth.uid()) then raise exception 'serve il secondo fattore' using errcode = '42501'; end if;
  for p in select * from jsonb_array_elements(base) loop
    select id into pid from categorie where user_id = auth.uid() and padre_id is null and lower(nome) = lower(p->>0);
    if pid is null then
      insert into categorie (nome, tipo) values (p->>0, p->>1) returning id into pid; n := n + 1;
    end if;
    for f in select jsonb_array_elements_text(p->2) loop
      if not exists (select 1 from categorie where user_id = auth.uid() and padre_id is not null and lower(nome) = lower(f)) then
        insert into categorie (nome, padre_id, tipo) values (f, pid, p->>1); n := n + 1;
      end if;
    end loop;
  end loop;
  return n;
end $$;
revoke execute on function crea_categorie_base() from public, anon;
grant execute on function crea_categorie_base() to authenticated;
