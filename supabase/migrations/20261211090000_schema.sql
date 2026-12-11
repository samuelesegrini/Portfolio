-- 11/12/2026: schema iniziale (fase 1). Ogni riga ha user_id: pronto per più utenti.
-- Importi numeric(12,2): niente arrotondamenti alla JavaScript.

create table conti (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users on delete cascade,
  nome           text not null check (length(nome) between 1 and 100),
  tipo           text not null default 'conto',
  iban           text,
  saldo_iniziale numeric(12,2) not null default 0,
  attivo         boolean not null default true,
  creato_il      timestamptz not null default now(),
  unique (user_id, nome),
  unique (user_id, id)
);

create table categorie (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null default auth.uid() references auth.users on delete cascade,
  nome      text not null check (length(nome) between 1 and 100),
  padre_id  uuid,
  tipo      text not null default 'uscita' check (tipo in ('entrata','uscita','trasferimento')),
  unique (user_id, padre_id, nome),
  unique (user_id, id),
  foreign key (user_id, padre_id) references categorie (user_id, id) on delete cascade
);

-- Le chiavi esterne composte (user_id, id) impediscono di agganciare righe di un altro utente.
create table movimenti (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users on delete cascade,
  data          date not null,
  conto_id      uuid not null,
  importo       numeric(12,2) not null check (importo <> 0),
  categoria_id  uuid,
  descrizione   text not null default '' check (length(descrizione) <= 500),
  extra         text check (length(extra) <= 500),
  origine       text not null default 'app' check (origine in ('app','file','banca')),
  impronta      text,
  rif_banca     text,
  creato_il     timestamptz not null default now(),
  unique (user_id, impronta),
  unique (user_id, rif_banca),
  foreign key (user_id, conto_id) references conti (user_id, id),
  foreign key (user_id, categoria_id) references categorie (user_id, id)
);
create index on movimenti (user_id, conto_id, data desc);
create index on movimenti (user_id, categoria_id, data desc);

create table regole_categorie (
  user_id      uuid not null default auth.uid() references auth.users on delete cascade,
  chiave       text not null check (length(chiave) <= 200),
  categoria_id uuid not null,
  utilizzi     integer not null default 1,
  ultimo_uso   date not null default current_date,
  primary key (user_id, chiave),
  foreign key (user_id, categoria_id) references categorie (user_id, id) on delete cascade
);

-- Scritta solo dalle Edge Functions (service_role): il client legge e basta.
create table banche (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users on delete cascade,
  banca      text not null,
  session_id text not null,
  conti      jsonb not null default '[]',
  stato      text not null default 'attiva' check (stato in ('attiva','da_ricollegare')),
  scade_il   timestamptz,
  letto_il   timestamptz,
  unique (user_id, id)
);

create table movimenti_banca (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users on delete cascade,
  rif_banca   text not null,
  banca_id    uuid,
  conto_id    uuid,
  data        date not null,
  importo     numeric(12,2) not null,
  nome        text,
  descrizione text,
  stato       text not null default 'da_rivedere' check (stato in ('da_rivedere','archiviato','scartato')),
  letto_il    timestamptz not null default now(),
  gestito_il  timestamptz,
  unique (user_id, rif_banca),
  foreign key (user_id, banca_id) references banche (user_id, id) on delete set null (banca_id),
  foreign key (user_id, conto_id) references conti (user_id, id) on delete set null (conto_id)
);

create table titoli (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null default auth.uid() references auth.users on delete cascade,
  isin      text not null check (isin ~ '^[A-Z]{2}[A-Z0-9]{9}[0-9]$'),
  nome      text not null,
  tipologia text,
  area      text,
  settore   text,
  unique (user_id, isin),
  unique (user_id, id)
);

create table transazioni_titoli (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  titolo_id   uuid not null,
  data        date not null,
  tipo        text not null check (tipo in ('acquisto','vendita')),
  qta         numeric(18,6) not null check (qta > 0),
  prezzo      numeric(14,4) not null check (prezzo >= 0),
  commissioni numeric(12,2) not null default 0,
  foreign key (user_id, titolo_id) references titoli (user_id, id) on delete cascade
);

create table prezzi_titoli (
  user_id   uuid not null default auth.uid() references auth.users on delete cascade,
  titolo_id uuid not null,
  data      date not null,
  prezzo    numeric(14,4) not null,
  primary key (user_id, titolo_id, data),
  foreign key (user_id, titolo_id) references titoli (user_id, id) on delete cascade
);

create table impostazioni_analisi (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  tipo    text not null,
  chiave  text not null,
  valore  jsonb,
  primary key (user_id, tipo, chiave)
);

-- Storico mensile del patrimonio (oggi Andamento_Patrimonio): fino alla fase 3 viene dai fogli.
create table patrimonio_mensile (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  mese    date not null check (extract(day from mese) = 1),
  voce    text not null,
  valore  numeric(14,2) not null,
  primary key (user_id, mese, voce)
);
