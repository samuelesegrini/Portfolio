/* Finanze – app Tauri (09/12/2026) e, dal 10/12/2026, anche sito. Prima di caricare app.js apre l'archivio cifrato
   (password o impronta) e mette i dati in window.archivioDati: app.js li legge da lì invece che da localStorage.
   Nell'app l'archivio è in Rust (archivio.rs), sul sito in archivio-web.js con gli stessi comandi. */
'use strict';
(function () {
  const $ = id => document.getElementById(id);
  const invoke = window.__TAURI__ ? window.__TAURI__.core.invoke : window.archivioWeb.invoke;
  const app = document.currentScript.dataset.app; // "app.js?v=N", scritto da scripts/copia-web.mjs

  function caricaApp(dati, aperto) {
    window.archivioDati = dati;
    window.archivioAperto = aperto;
    // la schermata torna come la vuole app.js
    ['lockUser', 'lockUserLbl'].forEach(id => $(id) && $(id).classList.remove('hidden'));
    $('lockForm').onsubmit = null; $('lockBio').onclick = null;
    $('lock').classList.add('hidden'); document.body.classList.remove('bloccata');
    const s = document.createElement('script');
    s.src = app;
    document.body.appendChild(s);
  }
  function apri(promessa, btn) {
    const msg = $('lockMsg');
    if (btn) btn.disabled = true;
    msg.textContent = '';
    return promessa.then(testo => caricaApp(JSON.parse(testo), true))
      .catch(e => { msg.textContent = e && e.name === 'NotAllowedError' ? '' : String(e).replace(/^Error:\s*/, ''); }) // annullato: resta la password
      .finally(() => { if (btn) btn.disabled = false; });
  }

  invoke('archivio_stato').then(st => {
    if (!st.esiste) { caricaApp({}, false); return; } // primo avvio: l'archivio nasce con la prima password
    document.body.classList.add('bloccata');
    $('lock').classList.remove('hidden');
    $('lockTitle').textContent = 'Finanze';
    $('lockSub').textContent = 'I dati su questo dispositivo sono cifrati: inserisci la password' + (st.impronta ? (window.__TAURI__ ? ' o usa l\'impronta.' : ' o usa lo sblocco rapido.') : '.');
    ['lockUser', 'lockUserLbl'].forEach(id => $(id) && $(id).classList.add('hidden'));
    $('lockBtn').textContent = 'Sblocca';
    $('lockForm').onsubmit = ev => {
      ev.preventDefault();
      const pwd = $('lockPwd').value;
      if (!pwd) { $('lockMsg').textContent = 'Scrivi la password.'; return; }
      $('lockBtn').textContent = 'Verifica…';
      apri(invoke('archivio_apri', { password: pwd }), $('lockBtn')).finally(() => { $('lockBtn').textContent = 'Sblocca'; $('lockPwd').value = ''; });
    };
    $('lockBio').classList.toggle('hidden', !st.impronta);
    if (st.impronta && !window.__TAURI__) $('lockBio').textContent = 'Face ID, Touch ID o impronta'; // sito (10/12/2026)
    if (st.impronta) {
      $('lockBio').onclick = () => apri(invoke('archivio_apri_impronta'), $('lockBio'));
      setTimeout(() => $('lockBio').onclick(), 300); // provo subito l'impronta
    } else setTimeout(() => $('lockPwd').focus(), 100);
  }).catch(e => { $('lock').classList.remove('hidden'); $('lockMsg').textContent = 'Archivio non disponibile: ' + e; });
})();
