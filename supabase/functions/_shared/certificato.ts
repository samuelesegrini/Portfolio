// 14/12/2026: chiave RSA 2048 + certificato autofirmato per la app Enable Banking dell'utente.
// L'utente carica il certificato nel pannello ("Upload certificate"); la chiave privata non lascia il server (cifrata in banca_credenziali).
import forge from 'npm:node-forge@1.3.1';

export function nuovaChiave(email: string) {
  const kp = forge.pki.rsa.generateKeyPair({ bits: 2048, e: 0x10001 });
  const cert = forge.pki.createCertificate();
  cert.publicKey = kp.publicKey;
  cert.serialNumber = '01' + forge.util.bytesToHex(forge.random.getBytesSync(15));
  cert.validity.notBefore = new Date(Date.now() - 864e5);
  cert.validity.notAfter = new Date(Date.now() + 5 * 365 * 864e5);
  const nome = [{ name: 'commonName', value: ('Finanze ' + email).slice(0, 64) }, { name: 'organizationName', value: 'Finanze (uso personale)' }];
  cert.setSubject(nome); cert.setIssuer(nome);
  cert.sign(kp.privateKey, forge.md.sha256.create());
  const pkcs8 = forge.pki.wrapRsaPrivateKey(forge.pki.privateKeyToAsn1(kp.privateKey));
  return { chiave: forge.pki.privateKeyInfoToPem(pkcs8), certificato: forge.pki.certificateToPem(cert) };
}
