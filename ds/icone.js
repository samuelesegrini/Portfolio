/* 09/12/2026: icone del design system "scuro caldo" (generate dal set del canvas, tavola J-Icone).
   Disegni 32x32 (schede: 24x24); i colori sono variabili CSS di ds.css, quindi seguono il tema chiaro o scuro. */
(function () {
const D = {
"categorie": {
"spesa": "<path d=\"M6 11h20l-2.5 15h-15z\" style=\"fill:var(--giallo)\"/><path d=\"M11 11c0-4 2-6 5-6s5 2 5 6\" fill=\"none\" stroke-width=\"2.5\" style=\"stroke:var(--giallo-scuro)\"/>",
"bar": "<path d=\"M7 12h16v6a8 8 0 0 1-16 0z\" style=\"fill:var(--arancio)\"/><path d=\"M23 14h2a3 3 0 0 1 0 6h-2\" fill=\"none\" stroke-width=\"2.5\" style=\"stroke:var(--arancio)\"/><path d=\"M12 5c-1 2 1 3 0 5M17 5c-1 2 1 3 0 5\" stroke-width=\"2\" stroke-linecap=\"round\" fill=\"none\" style=\"stroke:var(--muto)\"/>",
"ristoranti": "<rect x=\"14.6\" y=\"7\" width=\"2.8\" height=\"5\" rx=\"1.4\" style=\"fill:var(--rosso)\"/><rect x=\"12\" y=\"6\" width=\"8\" height=\"2.6\" rx=\"1.3\" style=\"fill:var(--rosso)\"/><path d=\"M4.5 22a11.5 11.5 0 0 1 23 0z\" style=\"fill:var(--rosso)\"/><path d=\"M9 18.5a7.5 7.5 0 0 1 4.5-5\" fill=\"none\" stroke-width=\"2.2\" stroke-linecap=\"round\" style=\"stroke:var(--rosso-chiaro)\"/><rect x=\"2.5\" y=\"23\" width=\"27\" height=\"4\" rx=\"2\" style=\"fill:var(--ico-dettaglio)\"/>",
"trasporti": "<rect x=\"4\" y=\"13\" width=\"24\" height=\"9\" rx=\"3\" style=\"fill:var(--blu)\"/><path d=\"M8 13l3-5h10l3 5\" style=\"fill:var(--blu)\"/><circle cx=\"10\" cy=\"23\" r=\"3\" style=\"fill:var(--ico-solo)\"/><circle cx=\"22\" cy=\"23\" r=\"3\" style=\"fill:var(--ico-solo)\"/>",
"carburante": "<rect x=\"7\" y=\"6\" width=\"13\" height=\"21\" rx=\"3\" style=\"fill:var(--blu)\"/><rect x=\"10\" y=\"9\" width=\"7\" height=\"6\" rx=\"1\" style=\"fill:var(--ico-buco)\"/><path d=\"M20 12l4 3v8a2 2 0 0 1-4 0\" fill=\"none\" stroke-width=\"2.5\" style=\"stroke:var(--blu)\"/>",
"casa": "<path d=\"M6.5 15L16 7.5l9.5 7.5v10.5h-19z\" stroke-width=\"3.5\" stroke-linejoin=\"round\" style=\"fill:var(--teal);stroke:var(--teal)\"/><rect x=\"13.5\" y=\"18.5\" width=\"5\" height=\"9\" rx=\"2\" style=\"fill:var(--ico-buco)\"/>",
"affitto": "<circle cx=\"11\" cy=\"16\" r=\"6\" style=\"fill:var(--teal)\"/><circle cx=\"11\" cy=\"16\" r=\"2.4\" style=\"fill:var(--ico-buco)\"/><path d=\"M16 16h12M24 16v4M28 16v3\" stroke-width=\"3.2\" stroke-linecap=\"round\" style=\"stroke:var(--teal)\"/>",
"bollette": "<path d=\"M18 3L7 18h8l-2 11 12-16h-8z\" style=\"fill:var(--giallo)\"/>",
"svago": "<rect x=\"5\" y=\"9\" width=\"22\" height=\"16\" rx=\"3\" style=\"fill:var(--viola)\"/><path d=\"M14 13v8l6-4z\" style=\"fill:var(--ico-buco)\"/>",
"abbonamenti": "<path d=\"M5.5 16v-2.5a4.5 4.5 0 0 1 4.5-4.5h15M21 5l4 4-4 4M26.5 16v2.5a4.5 4.5 0 0 1-4.5 4.5H7M11 19l-4 4 4 4\" fill=\"none\" stroke-width=\"3.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"stroke:var(--viola)\"/>",
"salute": "<rect x=\"4\" y=\"4\" width=\"24\" height=\"24\" rx=\"7\" style=\"fill:var(--ico-solo)\"/><path d=\"M16 9v14M9 16h14\" stroke-width=\"5\" stroke-linecap=\"round\" style=\"stroke:var(--rosso)\"/>",
"regali": "<path d=\"M15.5 10C13 4.5 6.5 5 8 8.5c.9 2 4.5 1.9 7.5 1.5zM16.5 10C19 4.5 25.5 5 24 8.5c-.9 2-4.5 1.9-7.5 1.5z\" style=\"fill:var(--giallo)\"/><rect x=\"6\" y=\"16\" width=\"20\" height=\"12\" rx=\"2.5\" style=\"fill:var(--viola)\"/><rect x=\"4\" y=\"10\" width=\"24\" height=\"7\" rx=\"2.5\" style=\"fill:var(--viola-chiaro)\"/><rect x=\"14\" y=\"10\" width=\"4\" height=\"18\" style=\"fill:var(--giallo)\"/>",
"stipendio": "<rect x=\"3\" y=\"8\" width=\"26\" height=\"16\" rx=\"3\" style=\"fill:var(--verde)\"/><circle cx=\"16\" cy=\"16\" r=\"4.5\" style=\"fill:var(--ico-buco)\"/><circle cx=\"16\" cy=\"16\" r=\"2\" style=\"fill:var(--verde)\"/>",
"entrate": "<path d=\"M16 26V8M9 15l7-7 7 7\" fill=\"none\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"stroke:var(--verde)\"/>",
"trasferimenti": "<path d=\"M5 10h20M21 6l4 4-4 4\" fill=\"none\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"stroke:var(--blu)\"/><path d=\"M27 22H7M11 18l-4 4 4 4\" fill=\"none\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"stroke:var(--arancio)\"/>",
"investimenti": "<path d=\"M4 24l8-8 5 5 11-11\" fill=\"none\" stroke-width=\"4.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"stroke:var(--teal)\"/><path d=\"M20 10h8v8\" fill=\"none\" stroke-width=\"4.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"stroke:var(--teal)\"/>",
"telefono": "<path d=\"M9.2 4.3c1.5-.6 3.1.1 3.7 1.6l1.6 3.9c.5 1.2.1 2.6-1 3.3l-1.7 1.1a14 14 0 0 0 6 6l1.1-1.7c.7-1.1 2.1-1.5 3.3-1l3.9 1.6c1.5.6 2.2 2.2 1.6 3.7l-.8 2c-.6 1.6-2.2 2.7-3.9 2.6C12.6 26.7 5.3 19.4 4.6 9.1c-.1-1.7 1-3.3 2.6-3.9z\" style=\"fill:var(--viola)\"/><path d=\"M19 4.5a8.5 8.5 0 0 1 8.5 8.5M19 9a4 4 0 0 1 4 4\" fill=\"none\" stroke-width=\"2.4\" stroke-linecap=\"round\" style=\"stroke:var(--giallo)\"/>",
"altre": "<circle cx=\"8\" cy=\"16\" r=\"3.5\" style=\"fill:var(--muto)\"/><circle cx=\"16\" cy=\"16\" r=\"3.5\" style=\"fill:var(--muto)\"/><circle cx=\"24\" cy=\"16\" r=\"3.5\" style=\"fill:var(--muto)\"/>"
},
"alias": {
"spesa": "spesa",
"supermercato": "spesa",
"mercato": "spesa",
"online": "spesa",
"esselunga": "spesa",
"caffè in grani": "spesa",
"bar": "bar",
"colazione": "bar",
"caffè": "bar",
"ristoranti": "ristoranti",
"cene": "ristoranti",
"pranzi": "ristoranti",
"asporto": "ristoranti",
"pranzo": "ristoranti",
"osteria": "ristoranti",
"pizzeria": "ristoranti",
"sushi": "ristoranti",
"poke": "ristoranti",
"trasporti": "trasporti",
"assicurazione auto": "trasporti",
"carburante": "carburante",
"q8": "carburante",
"casa": "casa",
"affitto": "affitto",
"bollette": "bollette",
"luce": "bollette",
"svago": "svago",
"netflix": "svago",
"libri": "svago",
"abbonamenti": "abbonamenti",
"spotify": "abbonamenti",
"icloud": "abbonamenti",
"amazon prime": "abbonamenti",
"palestra": "salute",
"salute": "salute",
"farmacia": "salute",
"visite mediche": "salute",
"visita": "salute",
"dentista": "salute",
"dentistico": "salute",
"ottico": "salute",
"regali": "regali",
"stipendio": "stipendio",
"rimborso": "entrate",
"altre entrate": "entrate",
"entrate": "entrate",
"giroconto": "trasferimenti",
"trasferimenti": "trasferimenti",
"investimenti": "investimenti",
"iliad": "telefono",
"telefono": "telefono",
"altre": "altre",
"varie": "altre"
},
"indicatori": {
"fisse": "<rect x=\"6\" y=\"6\" width=\"20\" height=\"20\" rx=\"5\" style=\"fill:var(--blu)\"/>",
"variabili": "<path d=\"M4 20c4-10 8 4 12-4s8 6 12-6\" fill=\"none\" stroke-width=\"4\" stroke-linecap=\"round\" style=\"stroke:var(--arancio)\"/>",
"mese-chiuso": "<path d=\"M16 3l11 5v7c0 7-5 11.5-11 13-6-1.5-11-6-11-13V8z\" style=\"fill:var(--verde)\"/><path d=\"M11 16l3.5 3.5L21 13\" fill=\"none\" stroke-width=\"3.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"stroke:var(--ico-buco)\"/>",
"entrate": "<path d=\"M16 26V8M9 15l7-7 7 7\" fill=\"none\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"stroke:var(--verde)\"/>",
"uscite": "<path d=\"M16 6v18M9 17l7 7 7-7\" fill=\"none\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"stroke:var(--arancio)\"/>",
"risparmio": "<circle cx=\"15\" cy=\"6\" r=\"3.6\" style=\"fill:var(--giallo-scuro)\"/><rect x=\"12.6\" y=\"5.2\" width=\"4.8\" height=\"1.6\" rx=\".8\" style=\"fill:var(--ico-buco)\"/><path d=\"M4.8 17.5C2.5 17.5 1.6 15.6 2.6 14.2\" fill=\"none\" stroke-width=\"2.2\" stroke-linecap=\"round\" style=\"stroke:var(--giallo-scuro)\"/><ellipse cx=\"20.5\" cy=\"11.3\" rx=\"2.8\" ry=\"2.4\" style=\"fill:var(--giallo-scuro)\"/><ellipse cx=\"15\" cy=\"18.5\" rx=\"11\" ry=\"8.5\" style=\"fill:var(--giallo)\"/><rect x=\"24\" y=\"15.5\" width=\"5\" height=\"6\" rx=\"2.5\" style=\"fill:var(--giallo-scuro)\"/><rect x=\"8\" y=\"24\" width=\"4\" height=\"5\" rx=\"1.5\" style=\"fill:var(--giallo)\"/><rect x=\"17\" y=\"24\" width=\"4\" height=\"5\" rx=\"1.5\" style=\"fill:var(--giallo)\"/><circle cx=\"20\" cy=\"15.5\" r=\"1.5\" style=\"fill:var(--ico-buco)\"/><rect x=\"11\" y=\"10.8\" width=\"7\" height=\"2\" rx=\"1\" style=\"fill:var(--giallo-scuro)\"/>",
"tasso": "<circle cx=\"16\" cy=\"16\" r=\"11\" style=\"fill:var(--traccia)\"/><path d=\"M16 5a11 11 0 0 1 10.5 14.3L16 16z\" style=\"fill:var(--blu)\"/>",
"budget": "<rect x=\"3\" y=\"8\" width=\"26\" height=\"19\" rx=\"4.5\" style=\"fill:var(--arancio)\"/><path d=\"M6 8l14-4.5a2 2 0 0 1 2.5 1.4L23.5 8z\" style=\"fill:var(--arancio-chiaro)\"/><rect x=\"18\" y=\"13.5\" width=\"11\" height=\"8\" rx=\"3\" style=\"fill:var(--arancio-scuro)\"/><circle cx=\"22.5\" cy=\"17.5\" r=\"2\" style=\"fill:var(--giallo)\"/>",
"avviso": "<path d=\"M16 5.5L27.5 25.5H4.5z\" stroke-width=\"5\" stroke-linejoin=\"round\" style=\"fill:var(--rosso);stroke:var(--rosso)\"/><path d=\"M16 12.5v6\" stroke-width=\"3.2\" stroke-linecap=\"round\" style=\"stroke:var(--ico-dettaglio)\"/><circle cx=\"16\" cy=\"23\" r=\"1.9\" style=\"fill:var(--ico-solo)\"/>",
"media": "<path d=\"M4 22c4-8 8-8 12-2s8 4 12-6\" fill=\"none\" stroke-width=\"3.5\" stroke-linecap=\"round\" style=\"stroke:var(--giallo)\"/><path d=\"M4 26h24\" stroke-width=\"3\" stroke-linecap=\"round\" style=\"stroke:var(--traccia)\"/>",
"valore": "<path d=\"M4 24l8-8 5 5 11-11\" fill=\"none\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"stroke:var(--teal)\"/>",
"guadagno": "<path d=\"M16 3l4 8.5 9 1.2-6.6 6.2 1.7 9L16 23.6 7.9 28l1.7-9L3 12.7l9-1.2z\" style=\"fill:var(--verde)\"/>",
"peggiore": "<path d=\"M16 26V8M9 19l7 7 7-7\" fill=\"none\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"stroke:var(--rosso)\"/>",
"saldo": "<path d=\"M5 12L16 5l11 7z\" stroke-width=\"3\" stroke-linejoin=\"round\" style=\"fill:var(--giallo);stroke:var(--giallo)\"/><rect x=\"7\" y=\"14.5\" width=\"4\" height=\"9.5\" rx=\"1.6\" style=\"fill:var(--giallo)\"/><rect x=\"14\" y=\"14.5\" width=\"4\" height=\"9.5\" rx=\"1.6\" style=\"fill:var(--giallo)\"/><rect x=\"21\" y=\"14.5\" width=\"4\" height=\"9.5\" rx=\"1.6\" style=\"fill:var(--giallo)\"/><rect x=\"4\" y=\"25\" width=\"24\" height=\"3.5\" rx=\"1.75\" style=\"fill:var(--giallo-scuro)\"/>",
"ricorrenti": "<path d=\"M5.5 16v-2.5a4.5 4.5 0 0 1 4.5-4.5h15M21 5l4 4-4 4M26.5 16v2.5a4.5 4.5 0 0 1-4.5 4.5H7M11 19l-4 4 4 4\" fill=\"none\" stroke-width=\"3.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"stroke:var(--viola)\"/>",
"periodo": "<rect x=\"4\" y=\"6\" width=\"24\" height=\"22\" rx=\"4\" style=\"fill:var(--blu)\"/><rect x=\"4\" y=\"6\" width=\"24\" height=\"7\" rx=\"3\" style=\"fill:var(--blu-bordo)\"/><path d=\"M10 3v6M22 3v6\" stroke-width=\"3\" stroke-linecap=\"round\" style=\"stroke:var(--ico-dettaglio)\"/>",
"prezzi": "<circle cx=\"16\" cy=\"16\" r=\"12\" style=\"fill:var(--giallo)\"/><path d=\"M16 9v7l5 3\" fill=\"none\" stroke-width=\"3.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"stroke:var(--ico-buco)\"/>",
"730": "<path d=\"M6 4a2 2 0 0 1 2-2h14l4 4v22l-2.5-2-2.5 2-2.5-2-2.5 2-2.5-2-2.5 2-2.5-2L6 28z\" style=\"fill:var(--ico-solo)\"/><path d=\"M10 9h9M10 13.5h12M10 18h6\" stroke-width=\"2.4\" stroke-linecap=\"round\" style=\"stroke:var(--muto)\"/><circle cx=\"22.5\" cy=\"21.5\" r=\"6.5\" style=\"fill:var(--rosso)\"/><path d=\"M20 24l5-5\" stroke-width=\"1.9\" stroke-linecap=\"round\" style=\"stroke:var(--ico-dettaglio)\"/><circle cx=\"20.3\" cy=\"19.3\" r=\"1.2\" style=\"fill:var(--ico-dettaglio)\"/><circle cx=\"24.7\" cy=\"23.7\" r=\"1.2\" style=\"fill:var(--ico-dettaglio)\"/>",
"movimenti": "<rect x=\"4\" y=\"5\" width=\"24\" height=\"5\" rx=\"2.5\" style=\"fill:var(--blu)\"/><rect x=\"4\" y=\"13.5\" width=\"24\" height=\"5\" rx=\"2.5\" style=\"fill:var(--blu)\"/><rect x=\"4\" y=\"22\" width=\"15\" height=\"5\" rx=\"2.5\" style=\"fill:var(--blu)\"/>"
},
"paroleIndicatori": [
[
[
"fisse"
],
"fisse"
],
[
[
"variabili"
],
"variabili"
],
[
[
"mesi chiusi"
],
"mese-chiuso"
],
[
[
"entrat",
"giroconto in"
],
"entrate"
],
[
[
"uscit",
"speso",
"spese",
"giroconto out",
"più alto"
],
"uscite"
],
[
[
"risparm",
"rimane",
"liquidit"
],
"risparmio"
],
[
[
"tasso",
"quota",
"sulle uscite"
],
"tasso"
],
[
[
"budget"
],
"budget"
],
[
[
"oltre",
"da controllare",
"differenza",
"già presenti",
"mai usate",
"senza categoria"
],
"avviso"
],
[
[
"media",
"alla stessa data",
"stima",
"ogni mese",
"costo per vivere"
],
"media"
],
[
[
"patrimonio",
"valore",
"portafoglio",
"versato",
"capitale"
],
"valore"
],
[
[
"guadagno",
"rendimento",
"migliore"
],
"guadagno"
],
[
[
"peggiore"
],
"peggiore"
],
[
[
"saldo",
"variazione",
"conto"
],
"saldo"
],
[
[
"ricorrent",
"costo annuo"
],
"ricorrenti"
],
[
[
"mese",
"anno",
"periodo",
"ultima",
"ultimi",
"novembre"
],
"periodo"
],
[
[
"titoli",
"prezzi",
"sync"
],
"prezzi"
],
[
[
"detrazione",
"spese scelte"
],
"730"
],
[
[
"nuovi",
"movimenti",
"operazioni",
"totale",
"padri",
"sotto"
],
"movimenti"
]
],
"strumenti": {
"cerca": "<circle cx=\"14\" cy=\"14\" r=\"9\" style=\"fill:var(--blu)\"/><circle cx=\"14\" cy=\"14\" r=\"4.5\" style=\"fill:var(--ico-buco)\"/><path d=\"M21 21l6 6\" stroke-width=\"5\" stroke-linecap=\"round\" style=\"stroke:var(--blu)\"/>",
"imp": "<rect x=\"5\" y=\"17\" width=\"22\" height=\"11\" rx=\"3\" style=\"fill:var(--teal)\"/><path d=\"M16 4v14M10 12l6 6 6-6\" fill=\"none\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"stroke:var(--verde)\"/>",
"cat": "<rect x=\"4\" y=\"5\" width=\"10\" height=\"10\" rx=\"3\" style=\"fill:var(--giallo)\"/><rect x=\"18\" y=\"5\" width=\"10\" height=\"10\" rx=\"3\" style=\"fill:var(--arancio)\"/><rect x=\"4\" y=\"18\" width=\"10\" height=\"10\" rx=\"3\" style=\"fill:var(--viola)\"/><rect x=\"18\" y=\"18\" width=\"10\" height=\"10\" rx=\"3\" style=\"fill:var(--teal)\"/>",
"cc": "<rect x=\"3\" y=\"7\" width=\"26\" height=\"19\" rx=\"4\" style=\"fill:var(--viola)\"/><rect x=\"3\" y=\"11\" width=\"26\" height=\"4\" style=\"fill:var(--ico-buco)\"/><rect x=\"7\" y=\"19\" width=\"8\" height=\"3\" rx=\"1.5\" style=\"fill:var(--ico-buco)\"/>",
"ctrl": "<path d=\"M16 3l11 5v7c0 7-5 11.5-11 13-6-1.5-11-6-11-13V8z\" style=\"fill:var(--verde)\"/><path d=\"M11 16l3.5 3.5L21 13\" fill=\"none\" stroke-width=\"3.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"stroke:var(--ico-buco)\"/>",
"gc": "<path d=\"M5 10h20M21 6l4 4-4 4\" fill=\"none\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"stroke:var(--blu)\"/><path d=\"M27 22H7M11 18l-4 4 4 4\" fill=\"none\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"stroke:var(--arancio)\"/>",
"sd": "<path d=\"M16 28S4 20 4 12a6 6 0 0 1 12-2 6 6 0 0 1 12 2c0 8-12 16-12 16z\" style=\"fill:var(--rosso)\"/><path d=\"M8 15h5l2-4 3 7 2-3h4\" fill=\"none\" stroke-width=\"2.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"stroke:var(--ico-buco)\"/>",
"an": "<rect x=\"4\" y=\"16\" width=\"6\" height=\"12\" rx=\"2\" style=\"fill:var(--blu)\"/><rect x=\"13\" y=\"9\" width=\"6\" height=\"19\" rx=\"2\" style=\"fill:var(--giallo)\"/><rect x=\"22\" y=\"4\" width=\"6\" height=\"24\" rx=\"2\" style=\"fill:var(--verde)\"/>",
"inv": "<path d=\"M4 24l8-8 5 5 11-11\" fill=\"none\" stroke-width=\"4.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"stroke:var(--teal)\"/><path d=\"M20 10h8v8\" fill=\"none\" stroke-width=\"4.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"stroke:var(--teal)\"/>",
"set": "<circle cx=\"16\" cy=\"16\" r=\"11\" style=\"fill:var(--muto)\"/><circle cx=\"16\" cy=\"16\" r=\"4.5\" style=\"fill:var(--ico-buco)\"/><path d=\"M16 2v5M16 25v5M2 16h5M25 16h5M6 6l3.5 3.5M22.5 22.5L26 26M26 6l-3.5 3.5M9.5 22.5L6 26\" stroke-width=\"4\" stroke-linecap=\"round\" style=\"stroke:var(--muto)\"/>",
"cf": "<rect x=\"3\" y=\"6\" width=\"26\" height=\"20\" rx=\"5\" style=\"fill:var(--ico-scuro)\"/><path d=\"M8 12h13M17 8l4 4-4 4\" fill=\"none\" stroke-width=\"3.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"stroke:var(--verde)\"/><path d=\"M24 21H11M15 17l-4 4 4 4\" fill=\"none\" stroke-width=\"3.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"stroke:var(--arancio)\"/>",
"saldo": "<path d=\"M5 12L16 5l11 7z\" stroke-width=\"3\" stroke-linejoin=\"round\" style=\"fill:var(--giallo);stroke:var(--giallo)\"/><rect x=\"7\" y=\"14.5\" width=\"4\" height=\"9.5\" rx=\"1.6\" style=\"fill:var(--giallo)\"/><rect x=\"14\" y=\"14.5\" width=\"4\" height=\"9.5\" rx=\"1.6\" style=\"fill:var(--giallo)\"/><rect x=\"21\" y=\"14.5\" width=\"4\" height=\"9.5\" rx=\"1.6\" style=\"fill:var(--giallo)\"/><rect x=\"4\" y=\"25\" width=\"24\" height=\"3.5\" rx=\"1.75\" style=\"fill:var(--giallo-scuro)\"/>",
"fisse": "<rect x=\"4\" y=\"4\" width=\"11\" height=\"24\" rx=\"3\" style=\"fill:var(--blu)\"/><rect x=\"17\" y=\"12\" width=\"11\" height=\"16\" rx=\"3\" style=\"fill:var(--arancio)\"/><path d=\"M20 8c2-3 5-3 7 0\" fill=\"none\" stroke-width=\"3\" stroke-linecap=\"round\" style=\"stroke:var(--arancio)\"/>",
"ric": "<path d=\"M5.5 16v-2.5a4.5 4.5 0 0 1 4.5-4.5h15M21 5l4 4-4 4M26.5 16v2.5a4.5 4.5 0 0 1-4.5 4.5H7M11 19l-4 4 4 4\" fill=\"none\" stroke-width=\"3.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"stroke:var(--viola)\"/>",
"ancat": "<rect x=\"3\" y=\"3\" width=\"12\" height=\"12\" rx=\"3\" style=\"fill:var(--arancio)\"/><path d=\"M4 27l7-7 5 4 12-12\" fill=\"none\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"stroke:var(--blu)\"/>",
"yoy": "<rect x=\"4\" y=\"6\" width=\"24\" height=\"22\" rx=\"4\" style=\"fill:var(--teal)\"/><rect x=\"4\" y=\"6\" width=\"24\" height=\"7\" rx=\"3\" style=\"fill:var(--teal-scuro)\"/><path d=\"M10 3v6M22 3v6\" stroke-width=\"3\" stroke-linecap=\"round\" style=\"stroke:var(--ico-dettaglio)\"/><path d=\"M10 21l4-4 3 3 5-5\" fill=\"none\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"stroke:var(--ico-buco)\"/>",
"stag": "<circle cx=\"11\" cy=\"11\" r=\"6\" style=\"fill:var(--giallo)\"/><path d=\"M11 1.5v1.8M2.5 11h-1M4.3 4.3l1.2 1.2M17.7 4.3l-1.2 1.2\" stroke-width=\"2\" stroke-linecap=\"round\" style=\"stroke:var(--giallo)\"/><path d=\"M10.5 27h14a5.5 5.5 0 0 0 .9-10.9A7.5 7.5 0 0 0 11.3 18a4.5 4.5 0 0 0-.8 9z\" style=\"fill:var(--blu)\"/>",
"tasso": "<circle cx=\"16\" cy=\"16\" r=\"12\" style=\"fill:var(--traccia)\"/><path d=\"M16 4a12 12 0 0 1 11.4 15.7L16 16z\" style=\"fill:var(--verde)\"/><circle cx=\"16\" cy=\"16\" r=\"5\" style=\"fill:var(--ico-buco)\"/>",
"budget": "<rect x=\"3\" y=\"8\" width=\"26\" height=\"19\" rx=\"4.5\" style=\"fill:var(--arancio)\"/><path d=\"M6 8l14-4.5a2 2 0 0 1 2.5 1.4L23.5 8z\" style=\"fill:var(--arancio-chiaro)\"/><rect x=\"18\" y=\"13.5\" width=\"11\" height=\"8\" rx=\"3\" style=\"fill:var(--arancio-scuro)\"/><circle cx=\"22.5\" cy=\"17.5\" r=\"2\" style=\"fill:var(--giallo)\"/>",
"proj": "<rect x=\"4\" y=\"18\" width=\"6\" height=\"10\" rx=\"2\" style=\"fill:var(--verde)\"/><rect x=\"12.5\" y=\"12\" width=\"6\" height=\"16\" rx=\"2\" style=\"fill:var(--verde)\"/><rect x=\"22\" y=\"6\" width=\"6\" height=\"22\" rx=\"2\" fill=\"none\" stroke-width=\"1.5\" stroke-dasharray=\"2.6 2\" style=\"stroke:var(--giallo)\"/>",
"730": "<path d=\"M6 4a2 2 0 0 1 2-2h14l4 4v22l-2.5-2-2.5 2-2.5-2-2.5 2-2.5-2-2.5 2-2.5-2L6 28z\" style=\"fill:var(--ico-solo)\"/><path d=\"M10 9h9M10 13.5h12M10 18h6\" stroke-width=\"2.4\" stroke-linecap=\"round\" style=\"stroke:var(--muto)\"/><circle cx=\"22.5\" cy=\"21.5\" r=\"6.5\" style=\"fill:var(--rosso)\"/><path d=\"M20 24l5-5\" stroke-width=\"1.9\" stroke-linecap=\"round\" style=\"stroke:var(--ico-dettaglio)\"/><circle cx=\"20.3\" cy=\"19.3\" r=\"1.2\" style=\"fill:var(--ico-dettaglio)\"/><circle cx=\"24.7\" cy=\"23.7\" r=\"1.2\" style=\"fill:var(--ico-dettaglio)\"/>",
"st1": "<rect x=\"4\" y=\"5\" width=\"24\" height=\"22\" rx=\"4\" style=\"fill:var(--blu)\"/><path d=\"M9 12h14M9 17h14M9 22h8\" stroke-width=\"2.8\" stroke-linecap=\"round\" style=\"stroke:var(--ico-buco)\"/>",
"st2": "<circle cx=\"16\" cy=\"16\" r=\"12\" style=\"fill:var(--giallo)\"/><path d=\"M16 9v7l5 3\" fill=\"none\" stroke-width=\"3.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"stroke:var(--ico-buco)\"/>",
"st3": "<path d=\"M16 3l4 8.5 9 1.2-6.6 6.2 1.7 9L16 23.6 7.9 28l1.7-9L3 12.7l9-1.2z\" style=\"fill:var(--verde)\"/>",
"foglio": "<path d=\"M8 3h11.5L27 10.5V26a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3z\" style=\"fill:var(--verde)\"/><path d=\"M19.5 3v5.5a2 2 0 0 0 2 2H27z\" style=\"fill:var(--verde-bordo)\"/><rect x=\"9.5\" y=\"14\" width=\"13\" height=\"11\" rx=\"2\" style=\"fill:var(--tessera)\"/><path d=\"M9.5 17.7h13M9.5 21.3h13M15 14v11\" stroke-width=\"1.6\" style=\"stroke:var(--verde)\"/>",
"link": "<g transform=\"rotate(-45 16 16)\"><rect x=\"2.5\" y=\"11\" width=\"15\" height=\"10\" rx=\"5\" fill=\"none\" stroke-width=\"3.6\" style=\"stroke:var(--arancio)\"/><rect x=\"14.5\" y=\"11\" width=\"15\" height=\"10\" rx=\"5\" fill=\"none\" stroke-width=\"3.6\" style=\"stroke:var(--arancio-chiaro)\"/><path d=\"M12.5 11h-2.5\" stroke-width=\"3.6\" style=\"stroke:var(--arancio)\"/></g>",
"lock": "<path d=\"M10.5 15v-4a5.5 5.5 0 0 1 11 0v4\" fill=\"none\" stroke-width=\"3.6\" stroke-linecap=\"round\" style=\"stroke:var(--giallo-scuro)\"/><rect x=\"6\" y=\"14\" width=\"20\" height=\"15\" rx=\"4.5\" style=\"fill:var(--giallo)\"/><circle cx=\"16\" cy=\"20\" r=\"2.4\" style=\"fill:var(--ico-buco)\"/><rect x=\"14.8\" y=\"20.5\" width=\"2.4\" height=\"4.5\" rx=\"1.2\" style=\"fill:var(--ico-buco)\"/>",
"finger": "<path d=\"M4.67 9.72A12.5 12.5 0 0 1 27.33 9.72 M6.50 21L6.50 15A9.5 9.5 0 0 1 20.75 6.77M23.06 8.64A9.5 9.5 0 0 1 25.50 15.00L25.50 18 M9.50 25L9.50 15A6.5 6.5 0 0 1 22.50 15.00L22.50 22.5 M12.50 28L12.50 15A3.5 3.5 0 0 1 19.50 15.00L19.50 27 M16 15V24.5\" fill=\"none\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"stroke:var(--teal)\"/>",
"moon": "<path d=\"M14.11 5.53A11.5 11.5 0 1 0 26.16 19.78A9.5 9.5 0 0 1 14.11 5.53z\" stroke-width=\"2\" stroke-linejoin=\"round\" style=\"fill:var(--viola);stroke:var(--viola)\"/><path d=\"M25 3.5l1.1 2.9 2.9 1.1-2.9 1.1L25 11.5l-1.1-2.9-2.9-1.1 2.9-1.1z\" stroke-width=\"1\" stroke-linejoin=\"round\" style=\"fill:var(--giallo);stroke:var(--giallo)\"/>",
"cloud": "<path d=\"M9 25a6 6 0 0 1 0-12 8 8 0 0 1 15 2 5 5 0 0 1-1 10z\" stroke-width=\"2\" stroke-linejoin=\"round\" style=\"fill:var(--blu);stroke:var(--blu)\"/><path d=\"M16 23v-6M13 19.5l3-3 3 3\" fill=\"none\" stroke-width=\"2.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"stroke:var(--ico-buco)\"/>",
"logout": "<rect x=\"4\" y=\"4\" width=\"14\" height=\"24\" rx=\"4\" style=\"fill:var(--rosso)\"/><path d=\"M17 16h10M22.5 11.5L27 16l-4.5 4.5\" fill=\"none\" stroke-width=\"3.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"stroke:var(--rosso)\"/>"
},
"schede": {
"home": "<path d=\"M4.5 11L12 5l7.5 6v8.5a1 1 0 0 1-1 1H15v-5.5H9v5.5H5.5a1 1 0 0 1-1-1z\" stroke-width=\"2.4\" stroke-linejoin=\"round\" style=\"fill:var(--c);stroke:var(--c)\"/>",
"mov": "<rect x=\"3\" y=\"4\" width=\"18\" height=\"4\" rx=\"2\" style=\"fill:var(--c)\"/><rect x=\"3\" y=\"10\" width=\"18\" height=\"4\" rx=\"2\" style=\"fill:var(--c)\"/><rect x=\"3\" y=\"16\" width=\"12\" height=\"4\" rx=\"2\" style=\"fill:var(--c)\"/>",
"an": "<rect x=\"3\" y=\"12\" width=\"4.5\" height=\"8\" rx=\"1.5\" style=\"fill:var(--c)\"/><rect x=\"9.75\" y=\"6\" width=\"4.5\" height=\"14\" rx=\"1.5\" style=\"fill:var(--c)\"/><rect x=\"16.5\" y=\"9\" width=\"4.5\" height=\"11\" rx=\"1.5\" style=\"fill:var(--c)\"/>",
"pat": "<path d=\"M3 17l6-6 4 4 8-8\" fill=\"none\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"stroke:var(--c)\"/><path d=\"M15 7h6v6\" fill=\"none\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"stroke:var(--c)\"/>"
}
};
const re = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const svg = (corpo, px, vb) => '<svg width="' + (px || 26) + '" height="' + (px || 26) + '" viewBox="0 0 ' + (vb || 32) + ' ' + (vb || 32) + '" aria-hidden="true">' + corpo + '</svg>';
// categoria dal testo (descrizione, nome della categoria o del padre): la parola più lunga che combacia vince
function chiaveCategoria(...testi) {
  const parole = Object.keys(D.alias).sort((a, b) => b.length - a.length);
  for (const t of testi) {
    const tl = String(t || '').toLowerCase();
    for (const p of parole) if (new RegExp('(^|[^a-zà-ù])' + re(p) + '($|[^a-zà-ù])').test(tl)) return D.alias[p];
  }
  return null;
}
function chiaveIndicatore(etichetta) {
  const l = String(etichetta || '').toLowerCase();
  for (const [parole, nome] of D.paroleIndicatori) if (parole.some(p => l.includes(p))) return nome;
  return null;
}
window.Icone = {
  dati: D,
  svg,
  categoria: (nome, px) => D.categorie[nome] ? svg(D.categorie[nome], px) : '',
  indicatore: (nome, px) => D.indicatori[nome] ? svg(D.indicatori[nome], px) : '',
  strumento: (nome, px) => D.strumenti[nome] ? svg(D.strumenti[nome], px) : '',
  scheda: (nome, px) => D.schede[nome] ? svg(D.schede[nome], px || 24, 24) : '',
  chiaveCategoria,
  chiaveIndicatore,
  // icona per un'etichetta di KPI: prima gli indicatori, poi la categoria nel nome
  perEtichetta(etichetta, px) {
    const k = chiaveIndicatore(etichetta); if (k) return svg(D.indicatori[k], px);
    const c = chiaveCategoria(etichetta); return c ? svg(D.categorie[c], px) : '';
  },
};
})();
