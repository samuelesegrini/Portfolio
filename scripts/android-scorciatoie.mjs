// 10/12/2026: scorciatoie dell'icona su Android (tieni premuta l'icona di Finanze).
// Il progetto Android (src-tauri/gen/android) lo crea "tauri android init" a ogni compilazione e non è in git:
// questo script, lanciato subito dopo, aggiunge le tre voci e le collega all'attività principale.
// Ogni voce apre l'app con un indirizzo finanze://… che arriva alla pagina (plugin deep-link) e app.js apre la schermata.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const radice = join(dirname(fileURLToPath(import.meta.url)), '..');
const conf = JSON.parse(readFileSync(join(radice, 'src-tauri/tauri.conf.json'), 'utf8'));
const pacchetto = conf.identifier; // io.github.clmb01.finanze
const main = join(radice, 'src-tauri/gen/android/app/src/main');
const manifesto = join(main, 'AndroidManifest.xml');
if (!existsSync(manifesto)) throw new Error('Manca ' + manifesto + ': lancia prima "npx tauri android init"');

const VOCI = [ // id, testo breve, testo lungo, indirizzo
  ['spesa', 'Nuova spesa', 'Nuova spesa', 'finanze://spesa'],
  ['entrata', 'Nuova entrata', 'Nuova entrata', 'finanze://entrata'],
  ['movimenti', 'Movimenti', 'Movimenti', 'finanze://movimenti']
];
const xml = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

mkdirSync(join(main, 'res/xml'), { recursive: true });
mkdirSync(join(main, 'res/values'), { recursive: true });
writeFileSync(join(main, 'res/values/scorciatoie.xml'), '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n' +
  VOCI.map(([id, breve, lungo]) => `  <string name="scorciatoia_${id}">${xml(breve)}</string>\n  <string name="scorciatoia_${id}_lunga">${xml(lungo)}</string>\n`).join('') + '</resources>\n');
writeFileSync(join(main, 'res/xml/scorciatoie.xml'), '<?xml version="1.0" encoding="utf-8"?>\n<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">\n' +
  VOCI.map(([id, , , url]) => `  <shortcut android:shortcutId="${id}" android:enabled="true" android:icon="@mipmap/ic_launcher"
    android:shortcutShortLabel="@string/scorciatoia_${id}" android:shortcutLongLabel="@string/scorciatoia_${id}_lunga">
    <intent android:action="android.intent.action.VIEW" android:data="${url}"
      android:targetPackage="${pacchetto}" android:targetClass="${pacchetto}.MainActivity" />
  </shortcut>\n`).join('') + '</shortcuts>\n');

// collego le scorciatoie all'attività che si apre dall'icona (quella con MAIN/LAUNCHER)
let m = readFileSync(manifesto, 'utf8');
if (m.indexOf('android.app.shortcuts') < 0) {
  const re = /(<activity\b[\s\S]*?android\.intent\.category\.LAUNCHER[\s\S]*?<\/intent-filter>)/;
  if (!re.test(m)) throw new Error('AndroidManifest.xml: non trovo l\'attività con LAUNCHER');
  m = m.replace(re, '$1\n            <meta-data android:name="android.app.shortcuts" android:resource="@xml/scorciatoie" />');
  writeFileSync(manifesto, m);
}
console.log('Scorciatoie Android aggiunte: ' + VOCI.map(v => v[1]).join(', '));
