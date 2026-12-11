# Database Supabase

Fase 1 del piano di migrazione: schema, RLS e test. I fogli Google restano la fonte ufficiale fino alla fine della fase 4.

- `migrations/`: tabelle, regole RLS (servono login e TOTP, `aal2`), viste che sostituiscono BigQuery, funzioni `importa_movimenti` e `conferma_movimenti_banca`.
- `tests/`: test pgTAP. B non vede nulla di A; senza TOTP non si vede nulla. Girano in GitHub Actions (workflow "Supabase").

## Prove in locale

```sh
supabase start        # serve Docker
supabase test db
```

## Collegare il progetto vero (una volta)

1. Crea il progetto su supabase.com, regione **Frankfurt (eu-central-1)**, piano Free.
2. `supabase login` e `supabase link --project-ref <ref>`.
3. `supabase db push` applica le migrazioni.
4. In Authentication > Sign In / Providers: email con conferma attiva; in MFA: TOTP attivo.

## Backup notturno

Workflow "Backup": nei segreti del repo servono `SUPABASE_DB_URL`, `BACKUP_PASSPHRASE` e `RCLONE_CONF` (remote rclone chiamato `backup`, per esempio Google Drive o un bucket). Senza segreti il workflow non fa nulla.
