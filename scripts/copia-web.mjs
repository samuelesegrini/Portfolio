// 09/12/2026: l'app Tauri usa gli stessi file del sito. Li copio in dist/ (solo quelli dell'app,
// non src-tauri, .git o node_modules) prima di ogni avvio o compilazione.
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const radice = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(radice, 'dist');
const FILE = ['index.html', 'styles.css', 'app.js', 'demo.js', 'archivio.js', 'manifest.webmanifest', 'icons', 'vendor', 'ds'];

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist);
FILE.forEach(f => cpSync(join(radice, f), join(dist, f), { recursive: true }));
// nell'app prima si apre l'archivio cifrato (archivio.js), che poi carica app.js
const pag = join(dist, 'index.html'), html = readFileSync(pag, 'utf8');
// 10/12/2026: il sito carica già archivio.js; nell'app tolgo solo archivio-web.js (l'archivio è in Rust)
const web = /<script src="archivio-web\.js\?v=\d+"><\/script>\n?/, tag = /<script src="archivio\.js\?v=\d+" data-app="app\.js\?v=\d+"><\/script>/;
if (!web.test(html) || !tag.test(html)) throw new Error('index.html: non trovo archivio-web.js e archivio.js');
writeFileSync(pag, html.replace(web, ''));
console.log('Copiati in dist/: ' + FILE.join(', '));
