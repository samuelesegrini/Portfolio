# Icona "Moneta in salita"

Sorgenti dell'icona dell'app (10/12/2026).

1. `node scripts/icona/rendi.js` (serve Playwright con Chromium) crea in `scripts/icona/out/` i PNG 1024 px: `tonda` (desktop e PWA), `piena` (iOS), `maskable` (PWA), `android-fg`/`android-bg`/`android-mono` (icona adattiva Android), `favicon` (16-32 px, moneta più grande e senza anello).
2. `npx tauri icon scripts/icona/icona.json` rigenera `src-tauri/icons` (desktop, Android, iOS).
3. Le icone PWA in `icons/` e le misure piccole (32x32.png, icon.ico 16/24/32) si ricavano da `scripts/icona/out/` con ImageMagick, sempre come `PNG32:` (Tauri rifiuta i PNG che non sono RGBA a 8 bit).
