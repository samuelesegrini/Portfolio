/* Finanze – archivio cifrato anche sul sito (10/12/2026).
   Stessi comandi dell'archivio dell'app Tauri (src-tauri/src/archivio.rs), fatti con WebCrypto:
   - chiave dei dati: 32 byte casuali, mai salvati in chiaro
   - la chiave è salvata "avvolta" con la password: PBKDF2-SHA256 a 600.000 passaggi (Argon2 non c'è in WebCrypto)
   - AES-256-GCM: se la password è sbagliata o i dati sono stati toccati, la lettura fallisce
   Tutto sta in localStorage alla voce fin_archivio; nell'app questo file non viene caricato. */
'use strict';
(function () {
  if (window.__TAURI__) return; // nell'app c'è l'archivio in Rust
  const VOCE = 'fin_archivio', KDF = 'pbkdf2-sha256-600000';
  const te = new TextEncoder(), td = new TextDecoder();
  const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const deB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  let chiave = null; // byte della chiave dei dati, solo mentre è sbloccato

  async function chiaveAes(raw) { return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']); }
  async function cifra(raw, aad, testo) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode(aad) }, await chiaveAes(raw), testo);
    const out = new Uint8Array(12 + c.byteLength); out.set(iv); out.set(new Uint8Array(c), 12);
    return b64(out);
  }
  async function decifra(raw, aad, s, errore) {
    try {
      const b = deB64(s);
      return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12), additionalData: te.encode(aad) }, await chiaveAes(raw), b.slice(12)));
    } catch (e) { throw new Error(errore); }
  }
  async function deriva(password, sale, kdf) {
    const m = /^pbkdf2-sha256-(\d+)$/.exec(kdf || '');
    if (!m) throw new Error('Archivio danneggiato');
    const k = await crypto.subtle.importKey('raw', te.encode(password), 'PBKDF2', false, ['deriveBits']);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: sale, iterations: +m[1], hash: 'SHA-256' }, k, 256));
  }
  const leggi = () => { const v = localStorage.getItem(VOCE); if (!v) throw new Error('Archivio assente'); try { return JSON.parse(v); } catch (e) { throw new Error('Archivio danneggiato'); } };
  const scrivi = f => localStorage.setItem(VOCE, JSON.stringify(f));
  const aperta = () => { if (!chiave) throw new Error('Archivio bloccato'); return chiave; };
  async function avvolgi(f, password) {
    const sale = crypto.getRandomValues(new Uint8Array(16));
    f.kdf = KDF; f.sale = b64(sale);
    f.chiave_pwd = await cifra(await deriva(password, sale, KDF), 'finanze-chiave', aperta());
  }

  const comandi = {
    archivio_stato: () => ({ esiste: !!localStorage.getItem(VOCE), impronta: false, aperto: !!chiave }),
    async archivio_crea({ password, dati }) {
      if (localStorage.getItem(VOCE)) throw new Error('Esiste già un archivio su questo dispositivo');
      chiave = crypto.getRandomValues(new Uint8Array(32));
      const f = { versione: 1 };
      await avvolgi(f, password);
      f.dati = await cifra(chiave, 'finanze-dati', te.encode(dati));
      scrivi(f);
    },
    async archivio_apri({ password }) {
      const f = leggi();
      const k = await decifra(await deriva(password, deB64(f.sale), f.kdf), 'finanze-chiave', f.chiave_pwd, 'Password errata');
      const dati = td.decode(await decifra(k, 'finanze-dati', f.dati, 'Archivio danneggiato'));
      chiave = k;
      return dati;
    },
    async archivio_salva({ dati }) { const f = leggi(); f.dati = await cifra(aperta(), 'finanze-dati', te.encode(dati)); scrivi(f); },
    archivio_chiudi() { if (chiave) chiave.fill(0); chiave = null; },
    async archivio_imposta_password({ password }) { const f = leggi(); await avvolgi(f, password); scrivi(f); },
    archivio_elimina() { if (chiave) chiave.fill(0); chiave = null; localStorage.removeItem(VOCE); },
    impronta_disponibile: () => false
  };
  window.archivioWeb = {
    invoke: (cmd, args) => comandi[cmd] ? Promise.resolve().then(() => comandi[cmd](args || {})) : Promise.reject(new Error('Comando sconosciuto: ' + cmd))
  };
})();
