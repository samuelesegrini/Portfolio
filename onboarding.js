/* 14/12/2026: primo avvio guidato (Supabase).
 * benvenuto(): prima schermata se il dispositivo non è collegato (anche da link d'invito ?invito=email&da=Nome).
 * primiPassi(): dopo il primo accesso, se non ci sono conti: banca (la tua app Enable Banking), file o a mano.
 * guidaBanca(): la guida Enable Banking in 4 passi, ripresa dal punto in cui eri (anche da un altro dispositivo).
 * Usa le funzioni globali di app.js (store, api, go, toast, bancaApri) al momento della chiamata. */
(function () {
  'use strict';
  const MOBILE = /android|iphone|ipad|ipod/i.test(navigator.userAgent);
  const EB_SITO = 'https://enablebanking.com/cp/applications';

  function h(tag, attrs, ...figli) {
    const e = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => v == null ? null : k === 'on' ? Object.entries(v).forEach(([ev, f]) => e.addEventListener(ev, f)) : e.setAttribute(k, v));
    figli.flat().forEach(f => f != null && f !== false && e.append(f.nodeType ? f : String(f)));
    return e;
  }
  const nota = (...t) => h('p', { class: 'sb-nota' }, ...t);
  const link = (t, u) => h('a', { href: u, target: '_blank', rel: 'noopener' }, t);

  // un solo riquadro a tutto schermo, riusato da tutte le schermate
  let box = null, msg = null;
  function apri() {
    if (!box) { box = h('div', { class: 'sb-accesso onb', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Primo avvio' }); msg = h('p', { class: 'sb-msg', role: 'alert' }); }
    if (!box.isConnected) document.body.append(box);
  }
  function chiudi() { if (box) box.remove(); }
  function schermo(passo, titolo, ...c) {
    apri();
    const passi = passo ? h('div', { class: 'sb-passi', 'aria-label': 'Enable Banking, passo ' + passo + ' di 4' }, h('span', null, 'Enable Banking · ' + passo + ' di 4'),
      ...[1, 2, 3, 4].map(i => h('i', { class: i < passo ? 'fatto' : i === passo ? 'ora' : '' }))) : null;
    box.replaceChildren(h('div', { class: 'sb-card' }, passi, h('h2', null, titolo), ...c, msg));
    msg.textContent = ''; box.scrollTop = 0;
  }
  const prova = (btn, f) => async ev => {
    if (ev) ev.preventDefault();
    btn.disabled = true; msg.textContent = '';
    try { await f(); } catch (e) { msg.textContent = e.message; } finally { btn.disabled = false; }
  };
  const tasto = (t, f, cls) => { const b = h('button', { type: 'button', class: 'btn' + (cls ? ' ' + cls : '') }, t); b.addEventListener('click', prova(b, f)); return b; };
  function copia(etichetta, valore) {
    const b = h('button', { type: 'button', class: 'sb-copia' }, 'Copia');
    b.addEventListener('click', async () => { try { await navigator.clipboard.writeText(valore); b.textContent = 'Copiato'; setTimeout(() => { b.textContent = 'Copia'; }, 1500); } catch (e) { msg.textContent = valore; } });
    return h('div', { class: 'sb-campo' }, h('span', null, etichetta), h('div', null, h('code', null, valore), b));
  }
  const sezione = (n, t, ...c) => h('div', { class: 'sb-tessera' }, h('div', { class: 'sb-num' }, h('i', null, String(n)), h('b', null, t)), ...c);

  /* ---------------- benvenuto ---------------- */
  function benvenuto() {
    const p = new URLSearchParams(location.search), invito = (p.get('invito') || '').trim().slice(0, 200), da = (p.get('da') || '').trim().slice(0, 40);
    const avvia = crea => { store.set('onbAvvio', { crea, email: invito }); store.set('cfg', { url: 'supabase', key: '' }); location.replace(location.pathname); };
    const durata = (t, d) => h('div', { class: 'sb-riga' }, h('span', null, t), h('span', null, d));
    schermo(0, invito ? (da ? da + ' ti ha invitato su Finanze' : 'Sei stato invitato su Finanze') : 'Benvenuto in Finanze',
      nota(invito ? 'Un\'app semplice per sapere dove vanno i tuoi soldi. I tuoi dati restano solo tuoi: ' + (da || 'chi ti ha invitato') + ' non li vede.'
        : 'Tieni traccia di entrate, spese e investimenti. Ti guidiamo passo per passo.'),
      h('div', { class: 'sb-tessera' }, durata('Account', '30 s'), durata('Codice di sicurezza', '1 min'), durata('Banca o estratto conto', '2-10 min')),
      invito && !MOBILE ? null : invito ? nota('Il collegamento con la banca è più comodo dal computer: account e codice puoi farli anche dal telefono.') : null,
      tasto(invito ? 'Accetta e crea l\'account' : 'Inizia', () => avvia(true)),
      tasto('Ho già un account', () => avvia(false), 'ghost'),
      h('div', { class: 'sb-due-link' },
        window.DEMO ? h('button', { type: 'button', class: 'sb-link', on: { click: () => { chiudi(); entraInProva(); } } }, 'Guarda prima una demo') : h('span'),
        h('button', { type: 'button', class: 'sb-link muto', on: { click: () => { chiudi(); showSetup(false); } } }, 'Avanzato: foglio Google')));
  }

  /* ---------------- primi passi (dopo il primo accesso) ---------------- */
  async function primiPassi(forza) {
    const continua = new URLSearchParams(location.search).get('continua') === 'banca';
    if (continua) history.replaceState(null, '', location.pathname);
    if (!forza && !continua && store.get('onbFatto', false)) return;
    let r;
    try { r = await api('conti'); } catch (e) { return; }
    if (!continua && !forza && r.conti.length) { store.set('onbFatto', true); return; }
    if (continua) return guidaBanca();
    const fine = (f) => () => { store.set('onbFatto', true); chiudi(); if (f) f(); };
    const scelta = (titolo, testo, f, cls) => { const b = h('button', { type: 'button', class: 'sb-scelta' + (cls ? ' ' + cls : '') }, h('b', null, titolo), h('span', null, testo)); b.addEventListener('click', f); return b; };
    schermo(0, 'Porta i tuoi movimenti', nota('Ultimo passo. Scegli come iniziare: puoi cambiare idea quando vuoi da Profilo.'),
      scelta('Collega la banca, in automatico', 'Gratis con Enable Banking: una volta sola, circa 10 minuti con la guida. Poi conti e movimenti arrivano da soli ogni 6 ore.', () => guidaBanca(), 'consigliato'),
      scelta('Importa un file', 'Scarichi l\'estratto conto (Excel o CSV) dall\'app della banca e lo carichi qui. 1 minuto ogni volta.', fine(() => { go('cc'); toast('Aggiungi il conto, poi importa il file da Movimenti › Importa'); })),
      scelta('Parto da zero', 'Aggiungi un conto e inserisci tu le spese da oggi in poi.', fine(() => go('cc'))),
      h('button', { type: 'button', class: 'sb-link muto', on: { click: fine() } }, 'Più tardi'));
  }

  /* ---------------- guida Enable Banking ---------------- */
  let stato = null;
  async function guidaBanca(passo) {
    apri();
    if (!stato) { box.replaceChildren(h('div', { class: 'sb-card' }, h('h2', null, 'Un attimo…'))); try { stato = await api('bancaChiaveStato'); } catch (e) { stato = {}; } }
    if (stato.verificata) return sceltaBanca();
    passo = passo || store.get('onbEb', 0) || 0;
    if (!passo && MOBILE) return sulComputer();
    [null, passoAccount, passoApp, passoConti, passoId][Math.max(1, Math.min(4, passo))]();
  }
  const vai = n => { store.set('onbEb', n); guidaBanca(n); };
  const indietro = n => h('button', { type: 'button', class: 'sb-link muto', on: { click: () => n ? vai(n) : primiPassi(true) } }, '← Indietro');

  function sulComputer() {
    const url = location.origin + location.pathname + '?continua=banca';
    const mail = 'mailto:?subject=' + encodeURIComponent('Finanze: collega la banca') + '&body=' + encodeURIComponent('Apri questo link sul computer e accedi:\n' + url);
    schermo(0, 'Questo passo va meglio sul computer', nota('Dovrai copiare alcuni valori da una scheda all\'altra: su uno schermo grande ci metti la metà. Account e codice sono già fatti.'),
      h('div', { class: 'sb-tessera' }, h('b', null, 'Apri Finanze sul computer'), nota('Accedi con la stessa email: riprendi esattamente da qui.'),
        copia('Link', url), h('a', { class: 'btn ghost', href: mail }, 'Mandami il link per email')),
      tasto('No, continuo dal telefono', async () => vai(1), 'ghost'), indietro(0));
  }

  function passoAccount() {
    schermo(1, 'Crea il tuo account Enable Banking', nota('Enable Banking è un servizio europeo autorizzato (PSD2). Ci collegheremo alla tua banca in sola lettura: mai le tue credenziali, e nessun altro usa il tuo collegamento.'),
      sezione(1, 'Registrati con la tua email', nota('Ti arriva un link di accesso, non serve una password.'), h('a', { class: 'btn sb-blu', href: EB_SITO, target: '_blank', rel: 'noopener' }, 'Apri enablebanking.com ↗')),
      sezione(2, 'Accetta i termini ed entra nel pannello', nota('Quando vedi la pagina "Applications" sei pronto.')),
      nota('Puoi chiudere l\'app: riprendi da questo punto.'),
      tasto('Fatto, avanti', async () => vai(2)), indietro(0));
  }

  async function passoApp() {
    const email = (window.SB && SB.info && (await SB.info().catch(() => ({}))).email) || '';
    let cert = stato.certificato || '';
    const scarica = h('button', { type: 'button', class: 'btn sb-blu' }, 'Scarica finanze-certificato.pem');
    scarica.addEventListener('click', prova(scarica, async () => {
      if (!cert) { const r = await api('bancaChiavePrepara'); cert = r.certificato; stato.certificato = cert; stato.presente = true; }
      const a = h('a', { href: URL.createObjectURL(new Blob([cert], { type: 'application/x-pem-file' })), download: 'finanze-certificato.pem' });
      document.body.append(a); a.click(); a.remove();
      msg.textContent = 'Scaricato: caricalo nel pannello come certificato.';
    }));
    schermo(2, 'Registra la tua app', nota('Nel pannello: ', h('b', null, 'Applications › Add a new application'), '. Tocca Copia e incolla ogni valore.'),
      copia('Environment', 'Production'),
      copia('Application name', ('Finanze ' + email).trim()),
      copia('Allowed redirect URLs', stato.redirect || 'https://ybpqztpevisbbuqkyjcm.supabase.co/functions/v1/banca-ritorno'),
      sezione(3, 'Carica il certificato che abbiamo creato per te', nota('Scegli di caricare un certificato invece di generare la chiave nel browser. La parte segreta resta cifrata sul nostro server: tu non devi conservare nulla.'), scarica,
        nota('Hai già generato la chiave nel browser? Va bene lo stesso: al passo 4 caricherai il file .pem scaricato.')),
      tasto('App creata, avanti', async () => vai(3)), indietro(1));
  }

  function passoConti() {
    schermo(3, 'Autorizza i tuoi conti', nota('Sempre nel pannello, nella tua app: ', h('b', null, 'Activate by linking accounts'), '. Così l\'app si attiva gratis, senza contratto.'),
      sezione(1, 'Scegli Italia e la tua banca', nota('Hype, Fineco, Isybank, Intesa, UniCredit…')),
      sezione(2, 'Conferma nell\'app della banca', nota('Come un pagamento online: accesso e notifica sul telefono.')),
      sezione(3, 'Ripeti per ogni banca', nota('Fino a 5 conti in tutto.')),
      nota('L\'autorizzazione è in sola lettura e dura fino a 180 giorni: prima della scadenza te lo ricordiamo in Home.'),
      tasto('Conti autorizzati, avanti', async () => vai(4)), indietro(2));
  }

  function passoId() {
    const id = h('input', { class: 'f', placeholder: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', autocomplete: 'off', spellcheck: 'false', value: stato.appId || '', 'aria-label': 'Application ID' });
    const file = h('input', { type: 'file', accept: '.pem,.key,.txt', 'aria-label': 'File .pem' });
    const esito = h('div', { class: 'sb-controlli', 'aria-live': 'polite' });
    const verifica = h('button', { type: 'button', class: 'btn' }, 'Verifica e collega');
    verifica.addEventListener('click', prova(verifica, async () => {
      const pem = file.files && file.files[0] ? await file.files[0].text() : '';
      if (!pem && !stato.presente) throw new Error('Scarica e carica il certificato al passo 2, oppure scegli qui il file .pem');
      esito.replaceChildren(nota('Controllo in corso…'));
      const r = await api('bancaChiaveSalva', { appId: id.value, pem });
      esito.replaceChildren(...r.controlli.map(k => h('div', { class: 'sb-ok' + (k.ok ? '' : ' no') }, h('i', null, k.ok ? '✓' : '!'), h('span', null, k.testo, k.aiuto ? h('small', null, k.aiuto) : null))));
      if (r.verificata) { stato.verificata = true; stato.appId = id.value.trim(); store.del('onbEb'); setTimeout(sceltaBanca, 1200); }
    }));
    schermo(4, 'Incolla l\'Application ID', nota('Lo trovi in alto nella pagina della tua app. Il resto lo controlliamo noi.'),
      h('label', null, 'Application ID', id),
      h('details', { class: 'sb-dett' }, h('summary', null, 'Ho generato la chiave nel browser'), nota('Scegli il file .pem scaricato dal pannello (di solito in Download). Viene cifrato e legato solo al tuo account.'), file),
      esito, verifica, indietro(3));
    id.focus();
  }

  async function sceltaBanca() {
    schermo(0, 'Qual è la tua banca?', nota('Un attimo, carico l\'elenco…'));
    let elenco = [];
    try { elenco = (await api('bancaElenco')).banche || []; } catch (e) { msg.textContent = e.message; }
    const cerca = h('input', { class: 'f', type: 'search', placeholder: 'Cerca: Hype, Fineco, Intesa…', 'aria-label': 'Cerca la banca' });
    const lista = h('div', { class: 'sb-banche' });
    const PRIMA = ['HYPE', 'FinecoBank', 'Isybank', 'Intesa Sanpaolo', 'UniCredit', 'Revolut'];
    const mostra = () => {
      const t = cerca.value.trim().toLowerCase();
      const v = elenco.filter(b => t ? b.nome.toLowerCase().indexOf(t) >= 0 : PRIMA.indexOf(b.nome) >= 0).slice(0, 30);
      lista.replaceChildren(...v.map(b => { const x = h('button', { type: 'button', class: 'sb-banca' }, b.nome, b.beta ? h('small', null, 'beta') : null);
        x.addEventListener('click', () => { store.set('onbFatto', true); bancaApri(b.nome, x); }); return x; }),
        v.length ? null : nota(t ? 'Nessuna banca trovata.' : 'Cerca la tua banca.'));
    };
    cerca.addEventListener('input', mostra);
    schermo(0, 'Qual è la tua banca?', nota('Confermi nell\'app della banca e torni qui: conti, IBAN e movimenti arrivano da soli.'), cerca, lista,
      nota('Scegli una banca che hai autorizzato nel pannello Enable Banking.'),
      h('button', { type: 'button', class: 'sb-link muto', on: { click: () => { store.set('onbFatto', true); chiudi(); } } }, 'Fatto, chiudi'));
    mostra();
  }

  window.Onb = { benvenuto, primiPassi, guidaBanca: () => { stato = null; return guidaBanca(); }, chiudi };
})();
