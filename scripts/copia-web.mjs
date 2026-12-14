// 09/12/2026: l'app Tauri usa gli stessi file del sito. Li copio in dist/ (solo quelli dell'app,
// non src-tauri, .git o node_modules) prima di ogni avvio o compilazione.
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const radice = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(radice, 'dist');
const FILE = ['index.html', 'styles.css', 'app.js', 'demo.js', 'backend-supabase.js', 'onboarding.js', 'archivio.js', 'manifest.webmanifest', 'icons', 'vendor', 'ds'];

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist);
FILE.forEach(f => cpSync(join(radice, f), join(dist, f), { recursive: true }));
// nell'app prima si apre l'archivio cifrato (archivio.js), che poi carica app.js
const pag = join(dist, 'index.html'), html = readFileSync(pag, 'utf8');
const tag = /<script src="(app\.js\?v=\d+)"><\/script>/;
if (!tag.test(html)) throw new Error('index.html: non trovo <script src="app.js?v=N">');
writeFileSync(pag, html.replace(tag, '<script src="archivio.js" data-app="$1"></script>'));
console.log('Copiati in dist/: ' + FILE.join(', '));
