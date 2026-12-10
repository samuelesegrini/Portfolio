// Genera i PNG sorgente dell'icona "Moneta in salita" con Chromium
const {chromium}=require('playwright');const fs=require('fs');
const FONDO='#262522';
// moneta centrata in un riquadro 512, con fattore s e spostamento verticale per centrare lo spessore
const moneta=(s)=>{const t=`translate(256 256) scale(${s}) translate(-256 -257)`;
 return `<g transform="${t}"><circle cx="256" cy="268" r="168" fill="#C99A2E"/><circle cx="256" cy="246" r="168" fill="#F2C14E"/><circle cx="256" cy="246" r="134" fill="none" stroke="#C99A2E" stroke-width="10"/><g fill="none" stroke="#262522" stroke-width="34" stroke-linecap="round" stroke-linejoin="round"><polyline points="166,300 226,238 270,272 344,196"/><polyline points="290,190 348,190 348,248"/></g></g>`};
const mono=(s)=>`<defs><mask id="m"><rect width="512" height="512" fill="#fff"/><g transform="translate(256 256) scale(${s}) translate(-256 -257)" fill="none" stroke="#000" stroke-width="34" stroke-linecap="round" stroke-linejoin="round"><polyline points="166,300 226,238 270,272 344,196"/><polyline points="290,190 348,190 348,248"/></g></mask></defs><g mask="url(#m)"><circle cx="256" cy="${256+(-11)*s}" r="${168*s}" fill="#fff" transform=""/></g>`;
const S={
 // intera, angoli arrotondati trasparenti (desktop, PWA "any")
 'tonda':`<rect width="512" height="512" rx="115" fill="${FONDO}"/>${moneta(1)}`,
 // a tutto campo (iOS, apple-touch, favicon piena)
 'piena':`<rect width="512" height="512" fill="${FONDO}"/>${moneta(1)}`,
 // maskable PWA: contenuto nel cerchio sicuro dell'80%
 'maskable':`<rect width="512" height="512" fill="${FONDO}"/>${moneta(.8)}`,
 // Android adattiva: primo piano trasparente (zona sicura 66/108), sfondo pieno, monocromatica
 'android-fg':moneta(.72),
 'android-bg':`<rect width="512" height="512" fill="${FONDO}"/>`,
 'android-mono':mono(.72),
 // favicon piccola: moneta più grande, senza anello interno che a 16 px diventa rumore
 'favicon':`<rect width="512" height="512" rx="96" fill="${FONDO}"/>${moneta(1.18).replace(/<circle cx="256" cy="246" r="134"[^>]*\/>/,'')}`
};
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1024,height:1024}});
for(const [n,c] of Object.entries(S)){const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="1024" height="1024">${c}</svg>`;
 const path=require('path');const D=path.join(__dirname,'out');fs.mkdirSync(D,{recursive:true});fs.writeFileSync(`${D}/${n}.svg`,svg.replace(' width="1024" height="1024"',''));
 await p.setContent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`);
 await p.locator('svg').screenshot({path:`${D}/${n}.png`,omitBackground:true});}
await b.close()})();
