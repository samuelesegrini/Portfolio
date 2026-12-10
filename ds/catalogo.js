/* 09/12/2026: catalogo del design system. Ricostruisce alcune tavole del canvas (Home, Movimenti, Analisi,
   inserimento rapido, Profilo) usando solo le classi di ds.css e le icone di icone.js, per confrontarle 1:1. */
(function () {
const q = new URLSearchParams(location.search);
if (q.get('tema')) document.documentElement.dataset.tema = q.get('tema');
const I = window.Icone;
const freccia = '<svg class="freccia" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
const frecciaPiccola = freccia.replace(/18/g, '16');
const indietro = '<button class="tasto-tondo" type="button" aria-label="Indietro"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg></button>';
const lente = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';
const spunta = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>';

const testa = (titolo, sopra, conIndietro, destra) => `<div class="intestazione">${conIndietro ? indietro : ''}<div class="intestazione__testi">${sopra ? `<div class="etichetta">${sopra}</div>` : ''}<h1>${titolo}</h1></div>${destra || ''}</div>`;
const tessera = (titolo, corpo, destra, sotto) => `<section class="tessera"><div class="tessera__testa"><span class="tessera__titolo">${titolo}</span>${destra || ''}</div>${sotto ? `<div class="tessera__sotto">${sotto}</div>` : ''}<div class="tessera__corpo">${corpo}</div></section>`;
const kpi = (etichetta, valore, nota, tono) => `<div class="tessera kpi"><div class="kpi__testa">${I.perEtichetta(etichetta, 20)}<span class="etichetta">${etichetta}</span></div><div class="cifra">${valore}</div>${nota ? `<div class="kpi__nota ${tono || ''}">${nota}</div>` : ''}</div>`;
const voce = (titolo, sotto, valore, tono) => { const c = I.chiaveCategoria(titolo, sotto); return `<div class="voce"><span class="icona-tessera icona-tessera--piccola">${c ? I.categoria(c, 20) : ''}</span><div class="voce__testi"><div class="voce__titolo">${titolo}</div><div class="voce__sotto">${sotto}</div></div><span class="voce__valore ${tono || ''}">${valore}</span></div>`; };
const budget = (nome, pct, valore, colore) => `<div class="riga-budget"><span class="riga-budget__nome">${I.categoria(I.chiaveCategoria(nome), 20)}${nome}</span><div class="barra barra--${colore}"><span style="width:${Math.min(pct, 100)}%"></span></div><span class="riga-budget__valore">${valore}</span></div>`;
const barraSchede = attiva => `<nav class="barra-schede" aria-label="Sezioni">${[['home', 'Home', 'home'], ['mov', 'Movimenti', 'movimenti'], ['+'], ['an', 'Analisi', 'analisi'], ['pat', 'Patrimonio', 'patrimonio']].map(([k, nome, cl]) => k === '+'
  ? `<button class="scheda-piu" type="button" aria-label="Nuova operazione"><svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/></svg></button>`
  : `<a class="scheda scheda--${cl}" href="?schermata=${cl}"${attiva === cl ? ' aria-current="page"' : ''}>${I.scheda(k)}${nome}</a>`).join('')}</nav>`;
const sync = '<div class="stato-sync"><span class="pallino"></span> Online · sincronizzato alle 12:14</div>';

const S = {};
S.home = () => `<div class="pagina pagina--con-barra">
<div class="intestazione"><span class="avatar">S</span><div class="intestazione__testi"><div class="etichetta">Mercoledì 9 dicembre</div><div style="font-size:20px;font-weight:900">Ciao Samuele</div></div><button class="tasto-tondo" type="button" aria-label="Cerca">${lente}</button></div>
<section class="tessera"><div class="tessera__testa" style="align-items:center"><span class="etichetta">Dicembre finora</span><span class="pillola">giorno 9 di 31</span></div><div class="cifra cifra--grande" style="margin-top:2px">−412 €</div><div class="etichetta" style="font-size:13px">uscite · stima a fine mese <span class="t-testo">1.310 €</span> · media 1.322 €</div><div class="barra barra--alta barra--giallo" style="margin-top:10px"><span style="width:31%"></span></div><div class="scala"><span>speso</span><span>stima</span></div></section>
<a class="tessera riga-link" href="#"><span class="distintivo distintivo--grande distintivo--rosso">3</span><div class="riga-link__testi"><div class="riga-link__titolo">3 cose da controllare</div><div class="sotto">1 possibile doppione · 1 giroconto scoperto · 1 senza categoria</div></div>${freccia}</a>
<a class="tessera riga-link" href="#"><span class="distintivo distintivo--grande distintivo--teal">!!</span><div class="riga-link__testi"><div class="riga-link__titolo">Novembre è chiuso: +848 €</div><div class="sotto">Apri la revisione del mese</div></div>${freccia}</a>
${tessera('Budget di dicembre', budget('Spesa', 38, '114 / 300', 'verde') + budget('Ristoranti', 71, '85 / 120', 'giallo') + budget('Svago', 104, '83 / 80', 'rosso'), '<a class="collegamento" href="#">Tutti</a>')}
${tessera('Ultime operazioni', voce('Caffè e brioche', 'Oggi · Bar · Hype', '−3,80 €') + voce('Esselunga', 'Ieri · Spesa · Hype', '−46,20 €') + voce('Rimborso Satispay', '7 dic · Altre entrate · Satispay', '+12,00 €', 't-verde'), '<a class="collegamento" href="#">Movimenti</a>')}
${sync}
</div>${barraSchede('home')}`;

S.rapido = () => `<div class="pagina" style="min-height:100vh">
${testa('Nuova uscita', 'Passo 1 di 2', true)}
<div class="segmenti segmenti--arancio"><button type="button" aria-pressed="true">Uscita</button><button type="button" aria-pressed="false">Entrata</button></div>
<div class="importo"><span class="importo__valuta">€</span><span class="importo__cifra">3,80</span><span class="importo__cursore"></span></div>
<div class="fila" style="justify-content:center"><button class="chip chip--piccola chip--arancio" type="button" aria-pressed="true">Oggi</button><button class="chip chip--piccola" type="button" aria-pressed="false">Ieri</button><button class="chip chip--piccola chip--arancio" type="button" aria-pressed="true">Hype</button></div>
<div class="riempi"></div>
<div class="tastierino">${[...'123456789', ',', '0', '⌫'].map(k => `<button class="tasto" type="button">${k}</button>`).join('')}</div>
<button class="bottone" type="button">Avanti</button>
</div>`;

const strumento = (k, t, s) => `<a class="strumento" href="#">${I.strumento(k, 32)}<div><div class="strumento__titolo">${t}</div><div class="strumento__sotto">${s}</div></div></a>`;
S.analisi = () => `<div class="pagina pagina--con-barra">
${testa('Analisi', 'Ultimi 12 mesi')}
<div class="griglia">${kpi('Entrate', '31.400 €', 'media 2.617 €/mese')}${kpi('Uscite', '15.861 €', 'media 1.322 €/mese')}</div>
<div class="sezione">Spese</div>
<div class="griglia">${strumento('budget', 'Budget', '2 categorie oltre il tetto')}${strumento('proj', 'Proiezione del mese', 'Stima 1.310 € a fine dicembre')}${strumento('fisse', 'Fisse e variabili', 'Vivere costa 1.322 € al mese')}${strumento('ric', 'Ricorrenti', '7 abbonamenti, 1.143 € l\'anno')}</div>
</div>${barraSchede('analisi')}`;

S.movimenti = () => `<div class="pagina pagina--con-barra">
${testa('Movimenti')}
<label class="cerca">${lente}<input placeholder="Cerca: amazon, pizza, bolletta…" aria-label="Cerca"></label>
<div class="gruppo"><span>Oggi</span><span>−3,80 €</span></div>
<div class="tessera tessera--stretta">${voce('Caffè e brioche', 'Bar · Hype', '−3,80 €')}</div>
<div class="gruppo"><span>Ieri · 8 dicembre</span><span>−200,00 €</span></div>
<div class="tessera tessera--stretta">${voce('Esselunga', 'Spesa · Hype', '−46,20 €')}${voce('Giroconto OUT verso BPM', 'Trasferimenti · Hype', '−200,00 €')}</div>
</div><div class="avviso" role="status"><span class="avviso__testo">Esselunga −46,20 € eliminata</span><button type="button">Annulla</button></div>${barraSchede('movimenti')}`;

const riga = (icona, t, s, destra) => `<div class="voce"><span class="icona-tessera" style="background:transparent;width:26px">${icona}</span><div class="voce__testi"><div class="voce__titolo" style="font-size:15px;font-weight:900">${t}</div><div class="voce__sotto">${s}</div></div>${destra || frecciaPiccola}</div>`;
S.profilo = () => `<div class="pagina">
${testa('Profilo', '', true)}
<div class="sezione">Sicurezza</div>
<div class="tessera tessera--stretta">${riga(I.strumento('lock', 24), 'Cambia password', 'Almeno 12 caratteri')}${riga(I.strumento('finger', 24), 'Sblocco con l\'impronta', 'Attivo su questo telefono', '<button class="interruttore" role="switch" aria-checked="true" aria-label="Impronta"></button>')}${riga(I.strumento('logout', 24), 'Esci da tutti i dispositivi', 'Chiede conferma due volte')}</div>
<div class="sezione">Aspetto</div>
<div class="tessera" style="padding:10px"><div class="segmenti segmenti--viola"><button type="button" aria-pressed="false">Automatico</button><button type="button" aria-pressed="${document.documentElement.dataset.tema === 'chiaro'}">Chiaro</button><button type="button" aria-pressed="${document.documentElement.dataset.tema !== 'chiaro'}">Scuro</button></div></div>
<label class="campo"><span class="etichetta">URL App web</span><input placeholder="https://script.google.com/macros/s/…/exec"></label>
<div class="descrizione"><span class="distintivo distintivo--blu">?</span><div class="descrizione__testo">Il collegamento resta solo su questo telefono.</div></div>
<div class="fila"><button class="bottone-piccolo" type="button">Fai un backup ora</button><button class="bottone-piccolo bottone-piccolo--neutro" type="button">Apri su Drive</button><button class="bottone-piccolo bottone-piccolo--blu" type="button">Copia</button></div>
<button class="bottone" type="button">${spunta}Salva</button>
<button class="bottone bottone--fantasma t-muto" type="button">Torna alla Home</button>
</div>`;

S.componenti = () => {
  const blocco = (t, h) => `<div class="sezione">${t}</div>${h}`;
  const tutte = (gr, fn) => `<div class="griglia griglia--4">${Object.keys(I.dati[gr]).map(k => `<div class="tessera" style="display:flex;flex-direction:column;align-items:center;gap:8px;padding:12px 6px"><span class="icona-tessera" style="width:52px;height:52px;border-radius:15px">${fn(k, 32)}</span><span style="font-size:12px;font-weight:800;text-align:center">${k}</span></div>`).join('')}</div>`;
  return `<div class="pagina">${testa('Componenti', 'Design system scuro caldo')}
  ${blocco('Categorie', tutte('categorie', I.categoria))}${blocco('Indicatori', tutte('indicatori', I.indicatore))}${blocco('Strumenti', tutte('strumenti', I.strumento))}</div>`;
};
const nome = q.get('schermata') || 'home';
document.getElementById('app').innerHTML = (S[nome] || S.home)();
// interazioni minime per provare i componenti
document.addEventListener('click', e => {
  const b = e.target.closest('.segmenti button'); if (b) b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  const s = e.target.closest('.interruttore'); if (s) s.setAttribute('aria-checked', String(s.getAttribute('aria-checked') !== 'true'));
  const c = e.target.closest('.chip'); if (c) c.setAttribute('aria-pressed', String(c.getAttribute('aria-pressed') !== 'true'));
});
})();
