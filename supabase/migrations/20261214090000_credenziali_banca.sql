-- 14/12/2026: ognuno può usare la propria app Enable Banking (modalità restricted, gratuita, fino a 5 conti).
-- La chiave privata è cifrata dalle Edge Functions (AES-GCM) e la tabella non è leggibile dall'app: solo service_role.
create table banca_credenziali (
  user_id      uuid primary key references auth.users on delete cascade,
  app_id       text,                    -- Application ID del pannello Enable Banking (null finché non lo incolla)
  chiave       text not null,           -- chiave privata PKCS8 cifrata (base64 di iv + testo cifrato)
  certificato  text not null,           -- certificato autofirmato da caricare nel pannello (pubblico)
  verificata   boolean not null default false,
  nome_app     text,
  creato_il    timestamptz not null default now(),
  aggiornato_il timestamptz not null default now()
);
alter table banca_credenziali enable row level security; -- nessuna regola: solo service_role
revoke all on banca_credenziali from anon, authenticated;
