# Finanze

App/sito personale per inserire le operazioni nel foglio **DB_Operazioni** e vedere i grafici
(andamento entrate/uscite, confronto periodi, patrimonio) letti da BigQuery.

Questo repository contiene solo l'interfaccia: **nessun dato e nessuna chiave**.
I dati restano nel foglio Google / BigQuery; l'indirizzo dello script e la chiave si inseriscono
nell'app al primo avvio e restano salvati solo sul dispositivo.

## Struttura
- `index.html`, `styles.css`, `app.js` – l'app
- `manifest.webmanifest`, `sw.js`, `icons/` – installazione come app (PWA)
- `vendor/chart.umd.min.js` – Chart.js 4.6.2 (grafici)
- `vendor/fonts/` – Inter e Fraunces (licenza SIL OFL, file OFL-*.txt), caricati dal dispositivo
- `vendor/xlsx.mini.min.js` – SheetJS 0.20.3 (lettura degli estratti conto), scaricato da cdn.sheetjs.com:
  la versione su npm (0.18.5) ha due vulnerabilità note (CVE-2023-30533, CVE-2024-22363)

Il servizio dati (Apps Script) è nella cartella `apps-script/` del pacchetto originale e va incollato
nell'editor Apps Script del foglio, non qui.

Sito Attivo

## Come installare l'app

Puoi usare Finanze in due modi. In tutti e due i casi i dati restano nel tuo foglio Google:
cambiare modo o dispositivo non fa perdere niente.

| | **App dal sito** (consigliata per iniziare) | **App da scaricare** |
|---|---|---|
| Cos'è | Il sito aggiunto alla schermata Home o al Dock, si apre come un'app | Un programma vero da installare |
| Su quali sistemi | Tutti, anche iPhone e iPad | Android, Windows, Mac, Linux |
| Aggiornamenti | Da soli | Scarichi e installi la nuova versione |
| In più | — | Dati cifrati sul dispositivo; su Android sblocco con l'impronta |

**Indirizzo del sito:** https://clmb01.github.io/Portfolio/

**Pagina dei download:** [Releases → ultima versione](../../releases/latest).
In fondo alla pagina, sotto *Assets*, ci sono i file per ogni sistema:

| Sistema | File da scaricare |
|---|---|
| Android | `Finanze-Android.apk` |
| Windows | `Finanze-Windows-setup.exe` |
| Mac | `Finanze-macOS.dmg` |
| Linux | `Finanze-Linux.AppImage` (oppure `Finanze-Linux.deb` su Ubuntu e Debian) |

---

### iPhone e iPad
Su iPhone e iPad c'è solo l'app dal sito (per l'app da scaricare servirebbe l'App Store).
1. Apri **Safari** (deve essere Safari, non Chrome).
2. Vai su **https://clmb01.github.io/Portfolio/**.
3. Tocca il pulsante **Condividi**: il quadrato con la freccia verso l'alto, in basso al centro
   (su iPad in alto a destra).
4. Scorri il menu e tocca **Aggiungi alla schermata Home**, poi **Aggiungi** in alto a destra.
5. Sulla schermata Home compare l'icona **Finanze**: aprila da lì, non da Safari.

### Android
**App dal sito (più semplice)**
1. Apri **Chrome** e vai su **https://clmb01.github.io/Portfolio/**.
2. Tocca i **tre puntini ⋮** in alto a destra.
3. Tocca **Installa app** (su alcuni telefoni si chiama **Aggiungi a schermata Home**) e conferma.
4. L'icona **Finanze** compare tra le app.

**App da scaricare (con sblocco con l'impronta)**
1. Dal telefono apri la [pagina dei download](../../releases/latest) e tocca **Finanze-Android.apk**.
2. A download finito tocca la notifica, oppure apri l'app **File** › **Download** e tocca il file.
3. La prima volta Android dice che per sicurezza non può installare app da questa fonte:
   tocca **Impostazioni**, attiva **Consenti da questa fonte** e torna indietro.
4. Tocca **Installa**. Se compare *Play Protect* tocca **Installa comunque**
   (l'app non viene dal Play Store, per questo lo chiede).
5. Tocca **Apri**.

Per aggiornarla scarica la nuova versione e ripeti dal punto 1. Se Android dice *App non installata*,
disinstalla prima la vecchia (tieni premuta l'icona › **Disinstalla**) e poi installa la nuova:
al primo avvio rimetti indirizzo, chiave e password.

### Windows
**App dal sito**
1. Apri **Edge** o **Chrome** e vai su **https://clmb01.github.io/Portfolio/**.
2. Nella barra degli indirizzi, a destra, clicca l'icona **Installa** (un monitor con una freccia).
   Se non la vedi: menu **⋯** › **App** › **Installa questo sito come app**.
3. Clicca **Installa**. Finanze compare nel menu Start.

**App da scaricare**
1. Apri la [pagina dei download](../../releases/latest) e scarica **Finanze-Windows-setup.exe**.
2. Apri il file dalla cartella **Download**.
3. Se compare la finestra blu *Windows ha protetto il PC*, clicca **Ulteriori informazioni** e poi
   **Esegui comunque**. Succede perché l'installatore non ha una firma a pagamento, non perché sia pericoloso.
4. Segui l'installazione (**Avanti**, **Installa**, **Fine**). Finanze compare nel menu Start.

### Mac
**App dal sito**
- Con **Safari** (macOS Sonoma o più recente): vai su **https://clmb01.github.io/Portfolio/**, poi menu
  **File** › **Aggiungi al Dock** › **Aggiungi**.
- Con **Chrome** o **Edge**: icona **Installa** a destra nella barra degli indirizzi › **Installa**.

**App da scaricare** (funziona sia sui Mac Intel che su quelli con chip Apple)
1. Apri la [pagina dei download](../../releases/latest) e scarica **Finanze-macOS.dmg**.
2. Apri il file: si apre una finestra con l'icona di Finanze e la cartella Applicazioni.
   **Trascina Finanze sulla cartella Applicazioni**, poi chiudi la finestra.
3. Apri **Applicazioni** nel Finder e fai doppio clic su **Finanze**. La prima volta il Mac dice che
   non può verificare lo sviluppatore: clicca **Fine** (o **OK**).
4. Apri **Impostazioni di Sistema** › **Privacy e sicurezza**, scorri in basso fino al messaggio su Finanze
   e clicca **Apri comunque**, poi inserisci la password del Mac.
5. Da qui in poi Finanze si apre normalmente, anche dal Launchpad o dal Dock.

### Linux
**App dal sito:** con **Chrome**, **Chromium** o **Edge** vai su **https://clmb01.github.io/Portfolio/**
e clicca l'icona **Installa** nella barra degli indirizzi (Firefox non permette di installare i siti).

**App da scaricare**
- **Ubuntu, Debian, Mint:** scarica **Finanze-Linux.deb** e aprilo con un doppio clic (si apre il
  Centro software) › **Installa**. Da terminale: `sudo apt install ./Finanze-Linux.deb`
- **Qualsiasi altra distribuzione:** scarica **Finanze-Linux.AppImage**, clic destro › **Proprietà** ›
  **Permessi** › spunta **Consenti l'esecuzione come programma**, poi doppio clic.
  Da terminale: `chmod +x Finanze-Linux.AppImage && ./Finanze-Linux.AppImage`

---

### Primo avvio (uguale ovunque)
1. **Collega il tuo foglio:** incolla l'indirizzo dell'App web di Apps Script (inizia con
   `https://script.google.com/macros/s/`) e la chiave creata nel foglio con `creaChiave()`. Tocca **Avanti**.
2. **Scegli una password** di almeno 12 caratteri: serve per aprire l'app su questo dispositivo.
3. Sul telefono puoi attivare lo **sblocco con l'impronta**.
4. Scegli **chiaro**, **scuro** o **automatico** e tocca **Inizia**.

Indirizzo e chiave restano solo su quel dispositivo: su un telefono o computer nuovo vanno inseriti di nuovo.

### Per chi gestisce il repository: pubblicare una nuova versione
1. Su GitHub apri la scheda **Actions** › **Rilascio** (a sinistra) › **Run workflow**.
2. Scrivi il numero di versione (per esempio `1.0.1`) e clicca **Run workflow**.
3. Dopo circa 20 minuti la nuova versione compare in **Releases** con tutti i file elencati sopra.

### Compilare da soli
Per creare gli installatori sul proprio computer vedi la sezione
[App per telefono e computer (Tauri)](#app-per-telefono-e-computer-tauri) qui sotto.

## App per telefono e computer (Tauri)
Dal 09/12/2026 la stessa interfaccia gira anche come app nativa con [Tauri 2](https://v2.tauri.app):
la finestra mostra i file del sito, copiati in `dist/` da `scripts/copia-web.mjs`. Il codice Rust è in `src-tauri/`.

Serve una volta: [Rust](https://rustup.rs), Node.js e le [dipendenze di sistema](https://v2.tauri.app/start/prerequisites/).
- `npm install` – installa la riga di comando di Tauri
- `npm run tauri dev` – apre l'app sul computer
- `npm run tauri build` – crea l'installatore (Windows, macOS o Linux, a seconda del computer)
- `npm run tauri android init` e poi `npm run tauri android build` – crea l'APK (serve Android Studio)

Il sito su GitHub Pages resta com'era: l'app usa gli stessi file e non li cambia.

### Dati cifrati nell'app (09/12/2026)
Nell'app i dati non stanno in localStorage ma in `archivio.json`, nella cartella dati dell'app, cifrato con AES-256-GCM
(`src-tauri/src/archivio.rs`). La chiave dei dati è casuale e si sblocca con la stessa password dell'accesso
(Argon2id) oppure, su Android, con l'impronta: in quel caso è protetta da una chiave dell'Android Keystore
che il telefono usa solo dopo il riconoscimento (plugin ufficiale `biometric`). Il blocco dopo 5 minuti toglie la chiave
dalla memoria. `archivio.js` apre l'archivio prima di caricare `app.js`.
Prove: `cd src-tauri && cargo test`.

### Dati cifrati anche sul sito (10/12/2026)
Sul sito i dati stanno in localStorage alla voce `fin_archivio`, cifrati con AES-256-GCM (`archivio-web.js`, stessi comandi
dell'archivio dell'app). La chiave dei dati è casuale e si sblocca con la password dell'accesso (PBKDF2-SHA256, 600.000 passaggi).
Al primo accesso dopo l'aggiornamento i dati che erano in chiaro passano nell'archivio e vengono cancellati.
In chiaro restano solo tema e palette.
Sblocco rapido facoltativo, per ogni dispositivo (Face ID, Touch ID, Windows Hello, impronta): una passkey con l'estensione
WebAuthn PRF dà 32 byte segreti solo dopo il riconoscimento, e con quelli è avvolta una seconda copia della chiave dei dati.
Se il browser o il dispositivo non lo supportano, l'opzione non funziona e resta la password.

## Prove e controlli automatici (09/12/2026)
- `npm run prove` – calcoli che toccano i soldi (importi, estratti conto, XIRR), con `app.js` caricato fuori dal browser (`prove/`)
- `vendor/SHA256SUMS` – impronte delle librerie: se un file in `vendor/` cambia, le verifiche falliscono (dopo un aggiornamento voluto: `cd vendor && sha256sum *.js > SHA256SUMS`)
- GitHub Actions: **Verifiche** a ogni push; **App** crea l'APK di prova per Android (scaricabile dalla pagina dell'esecuzione) e, a richiesta, gli installatori per computer; **Rilascio** pubblica una Release con tutti i file da scaricare
