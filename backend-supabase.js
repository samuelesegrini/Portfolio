/* 11/12/2026: backend Supabase (fase 2 del piano di migrazione).
 * Stessa firma di api(action, extra) di app.js: risposta(action, extra) restituisce lo stesso JSON di Code.gs.
 * Accesso: email + password, poi codice TOTP (le regole RLS vogliono aal2). Attivo con cfg.url === 'supabase'. */
(function () {
  'use strict';
  const SB_URL = 'https://ybpqztpevisbbuqkyjcm.supabase.co';
  const SB_KEY = 'sb_publishable_hRXX7fT6K55jOuS6cGVb2w_VA5V0f5g'; // chiave publishable (pubblica per progetto): Supabase › Project Settings › API Keys
  const RECENT_N = 20;
  let sb = null;

  // 16/12/2026: la libreria (220 KB) non blocca più l'avvio: si carica quando serve la prima volta,
  // o appena il browser è libero dopo il primo disegno (così al primo tocco è già pronta)
  let libreria = null;
  function caricaLibreria() {
    if (window.supabase) return Promise.resolve();
    return libreria || (libreria = new Promise((ok, ko) => {
      const s = document.createElement('script'); s.src = 'vendor/supabase.umd.min.js';
      s.onload = ok; s.onerror = () => { libreria = null; ko(new Error('Libreria Supabase non caricata')); };
      document.head.appendChild(s);
    }));
  }
  // (chi usa il foglio Google o la modalità prova non la scarica mai: solo al primo avvio o con Supabase)
  const usaSupabase = () => { try { const c = JSON.parse(localStorage.getItem('fin_cfg')); return !c || c.url === 'supabase'; } catch (e) { return true; } };
  window.addEventListener('load', () => { if (usaSupabase()) (window.requestIdleCallback || setTimeout)(() => caricaLibreria().catch(() => {})); });
  async function client() {
    if (sb) return sb;
    await caricaLibreria();
    if (sb) return sb;
    const key = SB_KEY;
    sb = window.supabase.createClient(SB_URL, key, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: 'sb-finanze', storage: window.SB_STORAGE || localStorage }
    });
    return sb;
  }
  const err = (e) => { throw new Error(e && e.message || String(e)); };
  const q = async (p) => { const r = await p; if (r.error) err(r.error); return r.data; };

  /* ---------------- accesso ---------------- */
  async function livello() {
    const r = await (await client()).auth.mfa.getAuthenticatorAssuranceLevel();
    if (r.error) return null;
    return r.data; // { currentLevel, nextLevel }
  }

  function h(tag, attrs, ...figli) {
    const e = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => k === 'on' ? Object.entries(v).forEach(([ev, f]) => e.addEventListener(ev, f)) : e.setAttribute(k, v));
    figli.flat().forEach(f => f != null && e.append(f.nodeType ? f : String(f)));
    return e;
  }

  // Schermata d'accesso propria: risolve quando la sessione è aal2.
  // 14/12/2026: nuovo primo avvio (opz.crea = parte da "Crea account", opz.email = email dall'invito):
  // email + una password, codice a 6 cifre via email (senza uscire dall'app), poi codice TOTP con link diretto all'app.
  const MOBILE = /android|iphone|ipad|ipod/i.test(navigator.userAgent), IOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const STORE = [
    ['2FAS', 'https://play.google.com/store/apps/details?id=com.twofasapp', 'https://apps.apple.com/app/id1217793794'],
    ['Google Authenticator', 'https://play.google.com/store/apps/details?id=com.google.android.apps.authenticator2', 'https://apps.apple.com/app/id388497605'],
    ['Microsoft Authenticator', 'https://play.google.com/store/apps/details?id=com.azure.authenticator', 'https://apps.apple.com/app/id983156458']];
  function forzaPwd(p) {
    let f = 0; if (p.length >= 12) f++; if (p.length >= 16) f++;
    if (/[a-z]/.test(p) && /[A-Z]/.test(p)) f++; if (/\d/.test(p) && /[^a-zA-Z0-9]/.test(p)) f++;
    return p.length < 12 ? 0 : Math.min(3, f);
  }
  function accedi(opz) {
    opz = opz || {};
    return new Promise(fine => {
      const box = h('div', { class: 'sb-accesso', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Accesso' });
      const msg = h('p', { class: 'sb-msg', role: 'alert' });
      document.body.append(box);
      const chiudi = () => { box.remove(); fine(); };
      const passi = n => n ? h('div', { class: 'sb-passi', 'aria-label': 'Passo ' + n + ' di 4' }, h('span', null, 'Passo ' + n + ' di 4'),
        ...[1, 2, 3, 4].map(i => h('i', { class: i < n ? 'fatto' : i === n ? 'ora' : '' }))) : null;
      const schermo = (n, titolo, ...c) => { box.replaceChildren(h('div', { class: 'sb-card' }, passi(n), h('h2', null, titolo), ...c, msg)); msg.textContent = ''; };
      const prova = (btn, f) => async (ev) => {
        ev.preventDefault(); btn.disabled = true; msg.textContent = '';
        try { await f(); } catch (e) { msg.textContent = e.message; } finally { btn.disabled = false; }
      };
      const nota = (...t) => h('p', { class: 'sb-nota' }, ...t);

      async function avanti() {
        const l = await livello();
        if (!l || !l.currentLevel) return opz.crea ? passoCrea() : passo1();
        if (l.currentLevel === 'aal2') return chiudi();
        const f = await q((await client()).auth.mfa.listFactors());
        const totp = (f.totp || []).find(x => x.status === 'verified');
        return totp ? passoCodice(totp.id) : passoAttiva();
      }

      function campoPwd(nuova) {
        const pwd = h('input', { type: 'password', autocomplete: nuova ? 'new-password' : 'current-password', placeholder: nuova ? 'Almeno 12 caratteri' : 'Password', required: '', minlength: '12', 'aria-label': 'Password' });
        const occhio = h('button', { type: 'button', class: 'sb-occhio', 'aria-label': 'Mostra la password', on: { click: () => {
          const v = pwd.type === 'password'; pwd.type = v ? 'text' : 'password'; occhio.setAttribute('aria-label', v ? 'Nascondi la password' : 'Mostra la password'); occhio.textContent = v ? 'Nascondi' : 'Mostra';
        } } }, 'Mostra');
        return { pwd, riga: h('div', { class: 'sb-pwd' }, pwd, occhio) };
      }

      function passo1() {
        const email = h('input', { type: 'email', autocomplete: 'username', placeholder: 'Email', required: '', value: opz.email || '' });
        const { pwd, riga } = campoPwd(false);
        const entra = h('button', { class: 'btn', type: 'submit' }, 'Accedi');
        const crea = h('button', { class: 'btn ghost', type: 'button', on: { click: () => passoCrea(email.value) } }, 'Crea un account');
        const form = h('form', null, email, riga, entra, crea);
        form.addEventListener('submit', prova(entra, async () => {
          const r = await (await client()).auth.signInWithPassword({ email: email.value.trim(), password: pwd.value });
          if (r.error && /confirm/i.test(r.error.message)) { await (await client()).auth.resend({ type: 'signup', email: email.value.trim() }); return passoEmail(email.value.trim(), pwd.value); }
          if (r.error) throw new Error(/invalid/i.test(r.error.message) ? 'Email o password non corrette' : r.error.message);
          await avanti();
        }));
        schermo(0, 'Bentornato', nota('Accedi con email e password.'), form);
      }

      function passoCrea(pre) {
        const email = h('input', { type: 'email', autocomplete: 'username', placeholder: 'nome@esempio.it', required: '', value: pre || opz.email || '' });
        const { pwd, riga } = campoPwd(true);
        const barra = h('div', { class: 'sb-forza', 'data-f': '0' }, h('i'), h('i'), h('i')), testo = h('span', { class: 'sb-nota' }, 'Almeno 12 caratteri. Il telefono può generarla e ricordarla per te.');
        pwd.addEventListener('input', () => { const f = forzaPwd(pwd.value); barra.dataset.f = f;
          testo.textContent = pwd.value.length < 12 ? 'Ancora ' + (12 - pwd.value.length) + ' caratteri' : ['', 'Va bene', 'Buona', 'Ottima'][f] || 'Va bene'; });
        const via = h('button', { class: 'btn', type: 'submit' }, 'Crea l\'account');
        const form = h('form', null, h('label', null, 'Email', email), h('label', null, 'Scegli una password', riga), barra, testo, via);
        form.addEventListener('submit', prova(via, async () => {
          if (pwd.value.length < 12) throw new Error('La password deve avere almeno 12 caratteri');
          const r = await (await client()).auth.signUp({ email: email.value.trim(), password: pwd.value, options: { emailRedirectTo: location.href.split('#')[0].split('?')[0] } });
          if (r.error) throw new Error(/registered|exists/i.test(r.error.message) ? 'Questa email ha già un account: accedi' : r.error.message);
          if (r.data && r.data.session) return avanti(); // conferma email disattivata nel progetto
          passoEmail(email.value.trim(), pwd.value);
        }));
        schermo(1, 'Iniziamo dalla tua email', nota('Ti mandiamo una mail per confermarla. I tuoi dati restano solo tuoi, in Europa.'), form,
          h('button', { class: 'sb-link', type: 'button', on: { click: passo1 } }, 'Ho già un account'));
        email.value ? pwd.focus() : email.focus();
      }

      // 14/12/2026: la mail di conferma ha solo il link (piano Free senza SMTP proprio: niente codice).
      // Questa pagina controlla da sola; "Ho confermato" rientra con la password appena scelta.
      function passoEmail(email, pwd) {
        const entra = h('button', { class: 'btn', type: 'button' }, 'Ho confermato, continua');
        entra.addEventListener('click', prova(entra, async () => {
          const l = await livello().catch(() => null);
          if (l && l.currentLevel) return avanti();
          if (!pwd) return passo1();
          const r = await (await client()).auth.signInWithPassword({ email, password: pwd });
          if (r.error) throw new Error(/confirm/i.test(r.error.message) ? 'L\'email non risulta ancora confermata: apri il link nella mail' : r.error.message);
          await avanti();
        }));
        const rimanda = h('button', { class: 'sb-link', type: 'button' }, 'Rimanda la mail');
        let attesa = 0;
        rimanda.addEventListener('click', prova(rimanda, async () => {
          if (Date.now() < attesa) throw new Error('Aspetta ancora ' + Math.ceil((attesa - Date.now()) / 1000) + ' secondi');
          await q((await client()).auth.resend({ type: 'signup', email })); attesa = Date.now() + 60e3; msg.textContent = 'Mail rimandata.';
        }));
        schermo(2, 'Controlla la posta', nota('Ti abbiamo scritto a ', h('b', null, email), '. Apri il link "Confirm your mail": si apre Finanze e prosegui da lì, oppure torna qui e tocca il pulsante.'),
          h('div', { class: 'sb-due' }, h('a', { class: 'btn ghost', href: 'https://mail.google.com', target: '_blank', rel: 'noopener' }, 'Apri Gmail'),
            h('a', { class: 'btn ghost', href: 'https://outlook.live.com', target: '_blank', rel: 'noopener' }, 'Apri Outlook')),
          entra,
          nota('Non arriva? Guarda nello spam (mittente Supabase). ', rimanda, ' · ', h('button', { class: 'sb-link', type: 'button', on: { click: () => passoCrea(email) } }, 'Email sbagliata')));
        // se conferma col link in un'altra scheda, la sessione arriva qui
        const t = setInterval(async () => { if (!box.isConnected) return clearInterval(t);
          const l = await livello().catch(() => null); if (l && l.currentLevel) { clearInterval(t); avanti(); } }, 4000);
      }

      function campoCodice() {
        return h('input', { inputmode: 'numeric', autocomplete: 'one-time-code', pattern: '[0-9]{6}', maxlength: '6', placeholder: '123456', required: '', class: 'sb-codice', 'aria-label': 'Codice a 6 cifre' });
      }

      function passoCodice(fid) {
        const cod = campoCodice(), ok = h('button', { class: 'btn', type: 'submit' }, 'Verifica');
        const esci = h('button', { class: 'btn ghost', type: 'button', on: { click: async () => { await (await client()).auth.signOut(); passo1(); } } }, 'Cambia account');
        const form = h('form', null, cod, ok, esci);
        form.addEventListener('submit', prova(ok, async () => {
          await q((await client()).auth.mfa.challengeAndVerify({ factorId: fid, code: cod.value.trim() }));
          await avanti();
        }));
        cod.addEventListener('input', () => { if (/^\d{6}$/.test(cod.value.trim())) form.requestSubmit(); });
        schermo(0, 'Codice di sicurezza', nota('Scrivi il codice dell\'app di autenticazione.'), form);
        cod.focus();
      }

      async function passoAttiva() {
        // fattori non verificati rimasti da un tentativo precedente: li tolgo
        const f = await q((await client()).auth.mfa.listFactors());
        for (const x of (f.all || []).filter(x => x.status !== 'verified')) await (await client()).auth.mfa.unenroll({ factorId: x.id });
        const r = await q((await client()).auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Finanze ' + Date.now(), issuer: 'Finanze' }));
        const cod = campoCodice(), ok = h('button', { class: 'btn', type: 'submit' }, 'Attiva');
        const form = h('form', null, cod, ok);
        form.addEventListener('submit', prova(ok, async () => {
          await q((await client()).auth.mfa.challengeAndVerify({ factorId: r.id, code: cod.value.trim() }));
          await avanti();
        }));
        cod.addEventListener('input', () => { if (/^\d{6}$/.test(cod.value.trim())) form.requestSubmit(); });
        const negozi = h('div', { class: 'sb-negozi hidden' }, nota('Installane una gratuita, poi torna qui:'),
          ...STORE.map(([n, a, i]) => h('div', { class: 'sb-negozio' }, h('b', null, n),
            MOBILE ? h('a', { href: IOS ? i : a, target: '_blank', rel: 'noopener' }, 'Installa') :
              h('span', null, h('a', { href: a, target: '_blank', rel: 'noopener' }, 'Android'), ' · ', h('a', { href: i, target: '_blank', rel: 'noopener' }, 'iPhone')))));
        const chip = (t, on, f) => h('button', { type: 'button', class: 'sb-chip' + (on ? ' on' : ''), on: { click: f } }, t);
        const scelta = h('div', { class: 'sb-chips' });
        const imposta = ce => { scelta.replaceChildren(chip('Ho già un\'app', ce, () => imposta(true)), chip('Non ce l\'ho', !ce, () => imposta(false))); negozi.classList.toggle('hidden', ce); };
        imposta(true);
        const qr = h('div', { class: 'sb-qr' + (MOBILE ? ' hidden' : '') }, h('img', { src: r.totp.qr_code, alt: 'Codice QR per l\'app di autenticazione', width: '180', height: '180' }));
        const copia = h('button', { class: 'sb-link', type: 'button', on: { click: async () => { try { await navigator.clipboard.writeText(r.totp.secret); msg.textContent = 'Chiave copiata: incollala nell\'app.'; } catch (e) { msg.textContent = r.totp.secret; } } } }, 'copia la chiave');
        const altro = MOBILE
          ? [h('a', { class: 'btn sb-blu', href: r.totp.uri }, 'Aggiungi all\'app di autenticazione'),
            nota('Non si apre? ', h('button', { class: 'sb-link', type: 'button', on: { click: () => qr.classList.toggle('hidden') } }, 'mostra il QR'), ' oppure ', copia, '.')]
          : [nota('Inquadra il QR con l\'app sul telefono, oppure ', copia, '.')];
        schermo(3, 'Un codice in più, per i tuoi soldi', nota('Come per la banca: oltre alla password serve un codice che cambia ogni 30 secondi.'),
          scelta, negozi, ...altro, qr, h('label', null, 'Poi scrivi qui il codice che vedi', form));
      }

      avanti().catch(e => { passo1(); msg.textContent = e.message; });
    });
  }

  /* ---------------- dati di base ---------------- */
  let cache = null; // { conti: [{id,nome}], cat: [{id,nome,padre_id}] }
  async function basi(forza) {
    if (cache && !forza) return cache;
    const [conti, cat] = await Promise.all([
      q((await client()).from('conti').select('id,nome,attivo').order('nome')),
      q((await client()).from('categorie').select('id,nome,padre_id,tipo').order('nome'))
    ]);
    const byId = Object.fromEntries(cat.map(c => [c.id, c]));
    cache = {
      conti, cat, byId,
      contoId: Object.fromEntries(conti.map(c => [c.nome, c.id])),
      contoNome: Object.fromEntries(conti.map(c => [c.id, c.nome])),
      figlioId: Object.fromEntries(cat.filter(c => c.padre_id).map(c => [c.nome, c.id]))
    };
    return cache;
  }
  const isoIt = d => d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : '';

  function riga(b, m) {
    const f = b.byId[m.categoria_id], p = f && b.byId[f.padre_id];
    return {
      row: 0, id: m.id, data: isoIt(m.data), conto: b.contoNome[m.conto_id] || '', importo: Number(m.importo),
      cat: f ? f.nome : '', desc: m.descrizione || '', iso: m.data, padre: p ? p.nome : '', extra: m.extra || ''
    };
  }

  async function recenti(b) {
    const out = [];
    await Promise.all(b.conti.map(async c => {
      const r = await q((await client()).from('movimenti').select('id,data,conto_id,importo,categoria_id,descrizione,extra')
        .eq('conto_id', c.id).order('creato_il', { ascending: false }).limit(RECENT_N));
      r.forEach(m => out.push(riga(b, m)));
    }));
    return out;
  }

  function payload(b, p) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(p.data || ''))) throw new Error('Data non valida: ' + p.data);
    const importo = Math.round(Number(p.importo) * 100) / 100;
    if (!isFinite(importo) || importo === 0) throw new Error('Importo non valido: ' + p.importo);
    const conto_id = b.contoId[p.conto]; if (!conto_id) throw new Error('Conto non trovato: ' + p.conto);
    const categoria_id = b.figlioId[p.categoria]; if (!categoria_id) throw new Error('Categoria non trovata: ' + p.categoria);
    const descrizione = String(p.descrizione || '').trim().slice(0, 500);
    if (!descrizione) throw new Error('La descrizione è obbligatoria');
    return { data: p.data, conto_id, categoria_id, importo, descrizione, extra: String(p.extra || '').trim().slice(0, 500) || null };
  }

  const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
  const oggi = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
  // tutte le righe (PostgREST restituisce al massimo max_rows per richiesta: si legge a pagine)
  async function tuttiMov(col) {
    const out = [], pag = 1000;
    for (let da = 0; ; da += pag) {
      const r = await q((await client()).from('movimenti').select(col).order('data').range(da, da + pag - 1));
      out.push(...r); if (r.length < pag) return out;
    }
  }

  // 11/12/2026: come normTesto_, chiaveMovimento_ e impronta_ di Code.gs (stessi risultati per non perdere i doppioni)
  function normTesto(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/\b(gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)\b/g, ' ')
      .replace(/[^a-z]+/g, ' ')
      .replace(/\b(srl|snc|sas|spa|di|del|della|e|il|la|lo|le|per|mese|www|it|com)\b/g, ' ')
      .replace(/\b[a-z]\b/g, ' ').replace(/\s+/g, ' ').trim();
  }
  // 11/12/2026: la chiave della regola è l'esercente, non il testo fisso della banca
  // ("pagamento pos effettuato il ... mediante la carta ... presso ESERCENTE"), altrimenti tutti i POS finiscono insieme
  const FISSE = /\b(pagamento|pagam|pos|effettuato|effettuata|alle|ore|mediante|carta|xxxx|xx|presso|cless|contactless|operazione|tramite|acquisto|addebito|disposizione|sdd|ricarica|prelievo|bancomat|circuito|debit|visa|mastercard|maestro)\b/g;
  function esercente(t) {
    let n = normTesto(t);
    const i = n.lastIndexOf(' presso ');
    if (i >= 0) n = n.slice(i + 8);
    return n.replace(FISSE, ' ').replace(/\s+/g, ' ').trim();
  }
  function chiaveMovimento(r) {
    const bonifico = /bonific|giroconto|sepa|addebito/i.test(r.tipologia || '');
    return esercente(bonifico ? (r.descrizione || r.nome) : (r.nome || r.descrizione)).split(' ').slice(0, 4).join(' ');
  }
  async function impronta(conto, data, importo, testo) {
    const raw = [String(conto).toLowerCase(), data, Number(importo).toFixed(2), normTesto(testo)].join('|');
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw)));
    return btoa(String.fromCharCode(...h)).replace(/\+/g, '-').replace(/\//g, '_').slice(0, 22);
  }
  async function banca(corpo) {
    const r = await (await client()).functions.invoke('banca', { body: corpo });
    if (r.error) { let m = r.error.message; try { m = (await r.error.context.json()).error || m; } catch (e) { /* risposta non JSON */ } throw new Error(m); }
    if (!r.data.ok) throw new Error(r.data.error || 'Errore');
    return r.data;
  }
  const r4 = n => Math.round((Number(n) || 0) * 10000) / 10000;
  async function transazioni() {
    const r = await q((await client()).from('transazioni_titoli').select('id,data,tipo,qta,prezzo,commissioni,intermedio,titoli(isin,nome,simbolo,tipologia,area,settore,mercato,valuta)').order('data'));
    return r.map((x, i) => { const t = x.titoli || {}; return { row: i + 2, id: x.id, isin: t.isin, nome: t.nome, simbolo: t.simbolo || '', tipologia: t.tipologia || '',
      area: t.area || '', settore: t.settore || '', tipo: x.tipo, intermedio: x.intermedio || '', mercato: t.mercato || '', valuta: t.valuta || '',
      data: x.data, qta: Number(x.qta), prezzo: Number(x.prezzo), valore: r2(x.qta * x.prezzo), commissioni: Number(x.commissioni) }; });
  }
  async function prezzi() { // { titolo_id: [[data, prezzo], ...] } in ordine di data
    const out = {};
    for (let da = 0; ; da += 1000) {
      const r = await q((await client()).from('prezzi_titoli').select('titolo_id,data,prezzo').order('data').range(da, da + 999));
      r.forEach(p => (out[p.titolo_id] = out[p.titolo_id] || []).push([p.data, r4(p.prezzo)]));
      if (r.length < 1000) return out;
    }
  }
  function posizioni(tr) { // prezzo medio di carico come in stockPrezzi_ di Code.gs
    const pos = {};
    tr.forEach(t => { const o = pos[t.isin] || (pos[t.isin] = { qta: 0, costo: 0 });
      if (/vendit/i.test(t.tipo)) { const pm = o.qta ? o.costo / o.qta : 0; o.qta -= t.qta; o.costo -= pm * t.qta; } else { o.qta += t.qta; o.costo += t.qta * t.prezzo; } });
    return pos;
  }

  /* ---------------- azioni ---------------- */
  const azioni = {
    ping: async () => ({}),

    async init() {
      let b = await basi(true);
      // 11/12/2026: account nuovo senza categorie: si parte da un elenco di base (modificabile da Profilo › Categorie)
      if (!b.cat.length) { await q((await client()).rpc('crea_categorie_base')); b = await basi(true); }
      const tutti = await q((await client()).from('movimenti').select('conto_id,categoria_id,importo,descrizione,creato_il')
        .order('creato_il', { ascending: false }).limit(5000));
      const useCat = {}, useConto = {}, sugg = {};
      tutti.forEach((m, i) => {
        const g = (b.byId[m.categoria_id] || {}).nome || '', c = b.contoNome[m.conto_id] || '';
        if (g) useCat[g] = (useCat[g] || 0) + 1;
        if (c) useConto[c] = (useConto[c] || 0) + 1;
        const d = (m.descrizione || '').trim(); if (!d) return;
        const k = d.toLowerCase(), o = sugg[k] || { d, n: 0, c, g, s: Number(m.importo) >= 0 ? 1 : -1, i: -i };
        o.n++; sugg[k] = o;
      });
      const padri = b.cat.filter(c => !c.padre_id);
      const categorie = padri.map(p => {
        const figli = b.cat.filter(f => f.padre_id === p.id).map(f => f.nome)
          .sort((x, y) => (useCat[y] || 0) - (useCat[x] || 0) || x.localeCompare(y));
        return { padre: p.nome, figli, n: figli.reduce((t, f) => t + (useCat[f] || 0), 0) };
      }).filter(c => c.figli.length).sort((x, y) => y.n - x.n || x.padre.localeCompare(y.padre));
      const frequenti = categorie.flatMap(c => c.figli).filter(f => useCat[f]).sort((x, y) => useCat[y] - useCat[x]).slice(0, 8);
      const conti = b.conti.filter(c => c.attivo).map(c => c.nome).sort((x, y) => (useConto[y] || 0) - (useConto[x] || 0));
      const suggestions = Object.values(sugg).sort((x, y) => y.n - x.n || y.i - x.i).slice(0, 400)
        .map(o => ({ d: o.d, c: o.c, g: o.g, s: o.s, n: o.n }));
      const reg = await q((await client()).from('regole_categorie').select('chiave,categoria_id,utilizzi').order('utilizzi', { ascending: false }).limit(600));
      const regole = reg.filter(r => b.byId[r.categoria_id]).map(r => [r.chiave, b.byId[r.categoria_id].nome, r.utilizzi]);
      return { conti, categorie, frequenti, suggestions, regole, recent: await recenti(b) };
    },

    async add(x) {
      const b = await basi(), riga = payload(b, x.data || {});
      if (x.cid) riga.impronta = 'cid:' + String(x.cid).slice(0, 60);
      const r = await (await client()).from('movimenti').insert(riga).select('id').single();
      if (r.error && r.error.code === '23505' && riga.impronta) { // già arrivata (coda offline)
        const g = await q((await client()).from('movimenti').select('id').eq('impronta', riga.impronta).single());
        return { id: g.id, duplicato: true, recent: await recenti(b) };
      }
      if (r.error) err(r.error);
      return { id: r.data.id, recent: await recenti(b) };
    },

    async update(x) {
      const b = await basi(), r = await q((await client()).from('movimenti').update(payload(b, x.data || {})).eq('id', x.id).select('id'));
      if (!r.length) throw new Error('Operazione non trovata: forse è stata eliminata');
      return { id: x.id, recent: await recenti(b) };
    },

    async delete(x) {
      const b = await basi(), r = await q((await client()).from('movimenti').delete().eq('id', x.id).select('id'));
      return { recent: await recenti(b), giaEliminata: !r.length, im02Rimossi: 0 };
    },

    async stats() {
      const b = await basi(true);
      const [m, p] = await Promise.all([
        q((await client()).from('v_mensile').select('mese,padre_id,categoria_id,entrate,uscite,n').limit(100000)),
        q((await client()).from('patrimonio_mensile').select('mese,voce,valore').order('mese').limit(100000))
      ]);
      const aggregati = m.map(r => [Number(r.mese.slice(0, 4)), Number(r.mese.slice(5, 7)),
        (b.byId[r.padre_id] || {}).nome || '—', (b.byId[r.categoria_id] || {}).nome || '—',
        Number(r.entrate), Number(r.uscite), Number(r.n)]);
      const voci = [...new Set(p.map(r => r.voce))], perMese = {};
      p.forEach(r => { (perMese[r.mese] = perMese[r.mese] || {})[r.voce] = Number(r.valore); });
      const righe = Object.keys(perMese).sort().map(k => [k, ...voci.map(v => perMese[k][v] ?? null)]);
      return {
        aggregati, patrimonio: { colonne: ['Mese', ...voci], righe, colonnaData: 0 },
        fonte: { aggregati: 'supabase', patrimonio: 'supabase' }, avvisi: [], calcolato: new Date().toISOString()
      };
    },

    async addCategoria(x) {
      const nome = String(x.nome || '').trim();
      if (!nome) throw new Error('Nome mancante');
      const b = await basi();
      const padre_id = x.tipo === 'figlio' ? x.idPadre : null;
      if (x.tipo === 'figlio' && !b.byId[padre_id]) throw new Error('Categoria padre non trovata');
      const r = await q((await client()).from('categorie').insert({ nome, padre_id, tipo: x.tipoMov || 'uscita' }).select('id').single());
      cache = null;
      return { tipo: x.tipo, id: r.id, nome };
    },

    // 11/12/2026: nuovo conto dall'app (prima solo dal Table Editor di Supabase)
    async addConto(x) {
      const nome = String(x.nome || '').trim().slice(0, 100);
      if (!nome) throw new Error('Nome mancante');
      const iban = String(x.iban || '').replace(/\s/g, '').toUpperCase();
      if (iban && !/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(iban)) throw new Error('IBAN non valido');
      const saldo = Math.round(Number(String(x.saldo || '0').replace(/\./g, '').replace(',', '.')) * 100) / 100;
      if (!isFinite(saldo)) throw new Error('Saldo iniziale non valido');
      const { error } = await (await client()).from('conti').insert({ nome, iban: iban || null, tipo: String(x.descrizione || '').trim().slice(0, 100) || 'conto', saldo_iniziale: saldo });
      if (error) throw new Error(/duplicate|unique/i.test(error.message) ? 'Hai già un conto con questo nome' : error.message);
      cache = null;
      return { ok: true };
    },

    async conti() {
      const b = await basi(true);
      const m = await tuttiMov('data,conto_id,origine');
      const op = {};
      m.forEach(r => { const o = op[r.conto_id] || (op[r.conto_id] = { n: 0, prima: r.data, ultima: r.data, imp: 0 });
        o.n++; if (r.data < o.prima) o.prima = r.data; if (r.data > o.ultima) o.ultima = r.data; if (r.origine !== 'app') o.imp++; });
      const det = await q((await client()).from('conti').select('id,nome,iban,tipo'));
      return {
        conti: det.map(c => { const o = op[c.id]; return {
          id: c.id, iban: c.iban || '', nome: c.nome, descrizione: c.tipo || '', lastUpdate: o ? o.ultima : null, lastUpdateRaw: '',
          operazioni: o ? o.n : 0, primaOperazione: o ? o.prima : null, ultimaOperazione: o ? o.ultima : null, importateTotale: o ? o.imp : 0,
          ultimoImport: null, ultimoFile: '', ultimoImportDal: null, ultimoImportAl: null, ultimoImportMovimenti: 0 }; }),
        oggi: oggi()
      };
    },

    async categorie() {
      let b0 = await basi(true);
      if (!b0.cat.length) await q((await client()).rpc('crea_categorie_base')); // anche se la pagina Categorie si apre prima della Home
      const b = await basi(true), m = await tuttiMov('data,categoria_id,importo'), uso = {};
      m.forEach(r => { const f = (b.byId[r.categoria_id] || {}).nome; if (!f) return;
        const o = uso[f] || (uso[f] = { figlio: f, n: 0, entrate: 0, uscite: 0, ultima: '' });
        const imp = Number(r.importo); o.n++; if (imp > 0) o.entrate += imp; else o.uscite -= imp; if (r.data > o.ultima) o.ultima = r.data; });
      return {
        padri: b.cat.filter(c => !c.padre_id).map(c => ({ id: c.id, nome: c.nome })),
        figli: b.cat.filter(c => c.padre_id).map(c => ({ id: c.id, idPadre: c.padre_id, nome: c.nome })),
        uso: Object.values(uso).map(o => (o.entrate = r2(o.entrate), o.uscite = r2(o.uscite), o)), fonte: 'Supabase'
      };
    },

    async giroconti() {
      const b = await basi(true), m = await tuttiMov('id,data,conto_id,importo,categoria_id,descrizione');
      const righe = m.filter(r => { const f = b.byId[r.categoria_id], p = f && b.byId[f.padre_id];
        return (p && p.nome.toLowerCase() === 'trasferimenti') || (f && /^giroconto\s+(in|out)$/i.test(f.nome)); })
        .map(r => ({ row: 0, id: r.id, data: r.data, conto: b.contoNome[r.conto_id] || '', importo: Number(r.importo),
          figlio: (b.byId[r.categoria_id] || {}).nome || '', desc: r.descrizione || '' }));
      return { righe, conti: b.conti.map(c => c.nome), oggi: oggi() };
    },

    async analisi() {
      const b = await basi(true), m = await tuttiMov('id,data,conto_id,importo,categoria_id,descrizione,extra');
      const ops = m.map(r => { const f = b.byId[r.categoria_id], p = f && b.byId[f.padre_id];
        return [r.data, b.contoNome[r.conto_id] || '', Number(r.importo), f ? f.nome : '', p ? p.nome : '', r.descrizione || '', r.id, r.extra || '']; });
      const imp = { saldo_iniziale: {}, budget: {}, fissa: {}, ignora: {} };
      (await q((await client()).from('impostazioni_analisi').select('tipo,chiave,valore'))).forEach(r => { if (imp[r.tipo]) imp[r.tipo][r.chiave] = Number(r.valore); });
      return { ops, scartate: [], conti: b.conti.map(c => c.nome), impostazioni: imp, oggi: oggi() };
    },

    async anSet(x) {
      const tipo = String(x.tipo || ''), chiave = String(x.chiave || '').trim().slice(0, 80);
      if (!['saldo_iniziale', 'budget', 'fissa', 'ignora'].includes(tipo)) throw new Error('Tipo di impostazione non valido');
      if (!chiave) throw new Error('Chiave mancante');
      const vuoto = x.valore === '' || x.valore == null, valore = vuoto ? null : Number(x.valore);
      if (!vuoto && !isFinite(valore)) throw new Error('Valore non valido');
      if (vuoto) await q((await client()).from('impostazioni_analisi').delete().match({ tipo, chiave }));
      else await q((await client()).from('impostazioni_analisi').upsert({ tipo, chiave, valore }));
      return { tipo, chiave, valore };
    },

    /* ---- investimenti (11/12/2026): ST01 -> titoli + transazioni_titoli, ST03 -> prezzi_titoli ---- */
    async stockInit() {
      const tr = await transazioni();
      const base = { area: [], settore: [], tipo: ['Acquisto', 'Vendita'], intermedio: [], mercato: [], valuta: ['EUR', 'USD'] };
      tr.forEach(t => Object.keys(base).forEach(k => { if (t[k] && !base[k].includes(t[k])) base[k].push(t[k]); }));
      return { transazioni: tr, liste: base };
    },

    async stockAdd(x) {
      const righe = (x.righe || []).slice(0, 50);
      if (!righe.length) throw new Error('Nessuna transazione da inserire');
      const testo = (v, campo, max) => { const t = String(v || '').trim(); if (!t) throw new Error('Campo obbligatorio mancante: ' + campo); return t.slice(0, max || 120); };
      const tit = await q((await client()).from('titoli').select('id,isin'));
      const idDi = Object.fromEntries(tit.map(t => [t.isin, t.id]));
      for (const r of righe) {
        const isin = testo(r.isin, 'ISIN', 12).toUpperCase();
        if (!/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(isin)) throw new Error('ISIN non valido: ' + isin);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(r.data || ''))) throw new Error('Data non valida');
        if (!(Number(r.qta) > 0)) throw new Error('Quantità non valida');
        if (!(Number(r.prezzo) > 0)) throw new Error('Prezzo unitario non valido');
        const anag = { isin, nome: testo(r.nome, 'Nome'), simbolo: testo(r.simbolo, 'Simbolo', 30), tipologia: testo(r.tipologia, 'Tipologia', 40),
          area: r.area || null, settore: r.settore || null, mercato: r.mercato || null, valuta: r.valuta || 'EUR' };
        if (!idDi[isin]) idDi[isin] = (await q((await client()).from('titoli').insert(anag).select('id').single())).id;
        else await q((await client()).from('titoli').update(anag).eq('id', idDi[isin]));
        r._riga = { titolo_id: idDi[isin], data: r.data, tipo: testo(r.tipo, 'Tipo operazione', 40), qta: Number(r.qta), prezzo: Number(r.prezzo),
          commissioni: r.commissioni === '' || r.commissioni == null ? 0 : Number(r.commissioni), intermedio: r.intermedio || null };
      }
      const ins = await q((await client()).from('transazioni_titoli').insert(righe.map(r => r._riga)).select('id'));
      return { inserite: ins.length, ids: ins.map(r => r.id), transazioni: await transazioni() };
    },

    async stockPrezzi() {
      const agg = await (await client()).functions.invoke('prezzi-titoli'); // aggiorna i prezzi di oggi (se la rete di Yahoo risponde)
      const [tr, tit, pr] = await Promise.all([transazioni(), q((await client()).from('titoli').select('*')), prezzi()]);
      const pos = posizioni(tr);
      let ultimaSync = null;
      const titoli = tit.map(t => {
        const s = pr[t.id] || [], u = s[s.length - 1], pp = s[s.length - 2], p = pos[t.isin];
        if (u && (!ultimaSync || u[0] > ultimaSync)) ultimaSync = u[0];
        return { isin: t.isin, nome: t.nome, simbolo: t.simbolo || '', mercato: t.mercato || '', tipologia: t.tipologia || '', area: t.area || '', settore: t.settore || '',
          prezzoLive: u ? u[1] : null, prezzoLiveRaw: u ? '' : (agg.error ? 'prezzo non disponibile' : 'nessun prezzo'),
          syncData: u ? u[0] : null, syncPrezzo: u ? u[1] : null, syncPrecData: pp ? pp[0] : null, syncPrecPrezzo: pp ? pp[1] : null, syncNumero: s.length,
          qta: p ? r4(p.qta) : 0, prezzoMedio: p && p.qta > 0 ? r4(p.costo / p.qta) : null };
      });
      return { titoli, ultimaSync, oggi: oggi() };
    },

    async rendimento() {
      const [tr, tit, pr] = await Promise.all([transazioni(), q((await client()).from('titoli').select('*')), prezzi()]);
      const titoli = {}, storico = {};
      tit.forEach(t => {
        const s = pr[t.id] || [];
        titoli[t.isin] = { nome: t.nome, simbolo: t.simbolo || '', tipologia: t.tipologia || '', area: t.area || '', settore: t.settore || '', valuta: t.valuta,
          prezzoLive: s.length ? s[s.length - 1][1] : null };
        if (s.length) storico[t.isin] = s;
      });
      return { transazioni: tr.map(t => [t.data, t.isin, /vendit/i.test(t.tipo) ? -1 : 1, r4(t.qta), r4(t.prezzo), r4(t.commissioni)]), titoli, storico, oggi: oggi() };
    },

    /* ---- banche (11/12/2026): Edge Function "banca", movimenti in movimenti_banca ---- */
    bancaStato: () => banca({ azione: 'stato' }),
    bancaElenco: () => banca({ azione: 'elenco' }),
    // 14/12/2026: la tua app Enable Banking
    bancaChiaveStato: () => banca({ azione: 'chiave_stato' }),
    bancaChiavePrepara: x => banca({ azione: 'chiave_prepara', nuova: !!(x && x.nuova) }),
    bancaChiaveSalva: x => banca({ azione: 'chiave_salva', appId: x.appId, pem: x.pem || undefined }),
    bancaChiaveTogli: () => banca({ azione: 'chiave_togli' }),
    bancaCollega: (x) => banca({ azione: 'collega', banca: x.banca }),
    bancaScollega: (x) => banca({ azione: 'scollega', banca: x.banca }),
    bancaSincronizza: () => banca({ azione: 'sincronizza' }),
    async bancaAnnulla(x) { await q((await client()).rpc('annulla_automatico', { id_banca: x.id })); return banca({ azione: 'stato' }); },
    async bancaDaRivedere(x) {
      const b = await basi(), id = b.contoId[x.conto];
      const r = id ? await q((await client()).from('movimenti_banca').select('id,data,importo,nome,descrizione,tipologia')
        .eq('conto_id', id).eq('stato', 'da_rivedere').order('data').limit(1000)) : [];
      return { conto: x.conto, righe: r.map(m => ({ data: m.data, importo: Number(m.importo), nome: m.nome || '', descrizione: m.descrizione || '', tipologia: m.tipologia || '', bancaRif: m.id })) };
    },

    async logoutTutti() { await (await client()).auth.signOut({ scope: 'global' }); return {}; },

    async importPreview(x) {
      const righe = (x.righe || []).slice(0, 1000);
      if (!righe.length) throw new Error('Nessun movimento nel file');
      const b = await basi(true);
      let conto;
      if (x.banca) {
        if (!b.contoId[x.conto]) throw new Error('Conto non trovato: ' + x.conto);
        conto = { nome: x.conto, fonte: 'banca', come: 'collegamento con la banca' };
      } else {
        const iban = String(x.iban || '').replace(/\s/g, '').toUpperCase();
        const det = await q((await client()).from('conti').select('nome,iban'));
        let hit = iban && det.find(c => String(c.iban || '').replace(/\s/g, '').toUpperCase() === iban), come = 'IBAN ' + iban;
        if (!hit) { hit = det.find(c => /hype/i.test(c.nome)); come = iban ? 'IBAN non trovato, uso il conto predefinito' : 'conto predefinito'; }
        if (!hit) throw new Error('IBAN non presente nei conti: aggiungilo al conto giusto');
        conto = { nome: hit.nome, fonte: 'Supabase', come };
      }
      const padreDi = {};
      b.cat.filter(c => c.padre_id).forEach(f => { padreDi[f.nome] = (b.byId[f.padre_id] || {}).nome; });
      const regole = {};
      (await q((await client()).from('regole_categorie').select('chiave,categoria_id'))).forEach(r => { const f = b.byId[r.categoria_id]; if (f) regole[r.chiave] = f.nome; });
      const storia = await tuttiMov('data,conto_id,importo,categoria_id,descrizione,impronta');
      const importati = {}, stessi = {}, storico = [];
      storia.forEach(m => {
        if (m.impronta) importati[m.impronta] = true;
        const k = (b.contoNome[m.conto_id] || '').toLowerCase() + '|' + m.data + '|' + Number(m.importo).toFixed(2);
        stessi[k] = true;
        const f = b.byId[m.categoria_id], t = normTesto(m.descrizione);
        if (t && f && f.padre_id) storico.push([t, f.nome]);
      });
      const nomiCat = Object.keys(padreDi).map(f => [normTesto(f), f]).filter(z => z[0].length >= 4);
      const SINONIMI = [[/retribuz|stipendio|cedolino/, 'Stipendio'], [/canone/, 'Canone ContoCorrente'], [/amzn|amazon/, 'Amazon'],
        [/autostrad|telepass/, 'Autostrada'], [/parchegg|easypark|telepark/, 'Parcheggi'], [/farmaci/, 'Farmacia'],
        [/\b(eni|esso|q8|tamoil|ip|carburant|benzin)\b/, 'Benzina'], [/now tv|nowtv/, 'NowTv']].filter(z => padreDi[z[1]]);
      const out = [];
      for (const r of righe) {
        const importo = Math.round(Number(r.importo) * 100) / 100, testo = [r.nome, r.descrizione].filter(Boolean).join(' ');
        const chiave = chiaveMovimento(r), hash = await impronta(conto.nome, String(r.data || ''), importo, testo);
        let stato = 'nuovo';
        if (importati[hash]) stato = 'importato';
        else if (stessi[conto.nome.toLowerCase() + '|' + r.data + '|' + importo.toFixed(2)]) stato = 'doppione';
        let figlio = null, fonte = null;
        if (chiave && regole[chiave]) { figlio = regole[chiave]; fonte = 'regola'; }
        if (!figlio && chiave) {
          const conta = {};
          storico.forEach(h => { if (h[0].indexOf(chiave) >= 0) conta[h[1]] = (conta[h[1]] || 0) + 1; });
          const best = Object.keys(conta).sort((p, s) => conta[s] - conta[p])[0];
          if (best) { figlio = best; fonte = 'storico'; }
        }
        const nt = normTesto(testo);
        if (!figlio) { const sy = SINONIMI.find(z => z[0].test(nt)); if (sy) { figlio = sy[1]; fonte = 'parola chiave'; } }
        if (!figlio) { const nc = nomiCat.find(z => (' ' + nt + ' ').indexOf(' ' + z[0] + ' ') >= 0); if (nc) { figlio = nc[1]; fonte = 'parola chiave'; } }
        out.push({ hash, chiave, stato, rif: null, figlio, padre: figlio ? padreDi[figlio] : null, fonte });
      }
      // 11/12/2026: classificatore (Naive Bayes sul tuo storico) per i testi senza regola né somiglianza
      const senza = out.map((o, k) => o.figlio ? -1 : k).filter(k => k >= 0);
      if (senza.length) {
        try {
          const cl = await q((await client()).rpc('suggerisci_categorie', { testi: senza.map(k => [righe[k].nome, righe[k].descrizione].filter(Boolean).join(' ')) }));
          cl.forEach(c => { const o = out[senza[c.i - 1]], f = b.byId[c.categoria_id];
            if (o && f && Number(c.probabilita) >= 0.6) { o.figlio = f.nome; o.padre = padreDi[f.nome]; o.fonte = 'classificatore ' + Math.round(c.probabilita * 100) + '%'; } });
        } catch (e) { /* senza classificatore restano da scegliere a mano */ }
      }
      return { conto, righe: out };
    },

    async importCommit(x) {
      const b = await basi();
      const righe = (x.righe || []).slice(0, 1000).map(o => Object.assign(
        payload(b, { data: o.data, importo: o.importo, conto: x.conto, categoria: o.figlio, descrizione: o.descrizione, extra: o.extra }),
        { impronta: o.hash || null }));
      if (!righe.length && !x.banca) throw new Error('Nessun movimento da importare');
      const r = righe.length ? (await q((await client()).rpc('importa_movimenti', { righe })))[0] : { inseriti: 0, doppioni: 0 };
      if (x.banca && (x.bancaVisti || []).length) await q((await client()).rpc('segna_movimenti_banca', { ids: x.bancaVisti }));
      // regole apprese (come IM01): chiave dell'esercente -> ultima categoria scelta
      const reg = {};
      (x.righe || []).forEach(o => { if (o.chiave && b.figlioId[o.figlio]) reg[o.chiave] = b.figlioId[o.figlio]; });
      const prima = new Set((await q((await client()).from('regole_categorie').select('chiave'))).map(z => z.chiave));
      const nuove = Object.entries(reg).map(([chiave, categoria_id]) => ({ chiave, categoria_id }));
      if (nuove.length) await q((await client()).rpc('impara_regole', { regole: nuove })); // utilizzi + 1 se la categoria è la stessa
      return { importate: r.inseriti, saltate: r.doppioni, regoleNuove: nuove.filter(z => !prima.has(z.chiave)).length, recent: await recenti(b) };
    }
  };

  async function risposta(action, extra) {
    const f = azioni[action];
    if (!f) throw new Error('"' + action + '" non è ancora disponibile con Supabase');
    const l = await livello();
    if (!l || l.currentLevel !== 'aal2') { await accedi(); }
    try {
      return Object.assign({ ok: true }, await f(extra || {}));
    } catch (e) {
      if (/JWT|42501|permission denied/i.test(e.message)) { await accedi(); return Object.assign({ ok: true }, await f(extra || {})); }
      throw e;
    }
  }

  // 11/12/2026: dati dell'account per Impostazioni › Accesso
  async function info() {
    const u = (await (await client()).auth.getUser()).data.user, l = await livello();
    const f = u ? await q((await client()).auth.mfa.listFactors()) : { totp: [] };
    return { email: u && u.email, creato: u && u.created_at, ultimoAccesso: u && u.last_sign_in_at,
      livello: l && l.currentLevel, totp: (f.totp || []).filter(x => x.status === 'verified').length };
  }
  async function cambiaPassword(pwd) {
    if (String(pwd || '').length < 12) throw new Error('La password deve avere almeno 12 caratteri');
    await q((await client()).auth.updateUser({ password: pwd }));
  }

  window.SB = { info, cambiaPassword, accedi, risposta, esci: async () => (await client()).auth.signOut() };
})();
