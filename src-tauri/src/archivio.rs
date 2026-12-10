// Archivio cifrato (09/12/2026): i dati che il sito tiene in localStorage, nell'app stanno in un file cifrato.
// - chiave dei dati: 32 byte casuali, mai scritti in chiaro
// - la chiave è salvata "avvolta" due volte: con la password (Argon2id) e, su Android, con l'impronta
//   (chiave dell'Android Keystore che si usa solo dopo il riconoscimento, plugin ufficiale biometric)
// - AES-256-GCM: se la password è sbagliata o il file è stato toccato, la lettura fallisce
use aes_gcm::aead::{Aead, AeadCore, KeyInit, OsRng, Payload};
use aes_gcm::{Aes256Gcm, Key, Nonce};
use argon2::{Algorithm, Argon2, Params, Version};
use base64::{engine::general_purpose::STANDARD as B64, Engine};
use rand::RngCore;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{AppHandle, Manager, State};
use zeroize::Zeroizing;

const NOME_FILE: &str = "archivio.json";
const AAD_CHIAVE: &[u8] = b"finanze-chiave";
const AAD_DATI: &[u8] = b"finanze-dati";

type Chiave = Zeroizing<[u8; 32]>;

#[derive(Serialize, Deserialize, Clone)]
pub struct File {
  versione: u32,
  kdf: String,                // parametri di Argon2id, per poterli alzare in futuro
  sale: String,               // base64
  chiave_pwd: String,         // chiave dei dati cifrata con la password
  chiave_bio: Option<String>, // chiave dei dati cifrata con l'impronta (solo Android)
  dati: String,               // JSON dei dati cifrato con la chiave dei dati
}

/// Stato in memoria: la chiave c'è solo mentre l'app è sbloccata.
#[derive(Default)]
pub struct Archivio(Mutex<Option<Chiave>>);

#[derive(Serialize)]
pub struct Stato { esiste: bool, impronta: bool, aperto: bool }

/* ---------- cifratura ---------- */
fn cifra(k: &[u8; 32], aad: &[u8], testo: &[u8]) -> Result<String, String> {
  let c = Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(k));
  let nonce = Aes256Gcm::generate_nonce(&mut OsRng);
  let mut out = nonce.to_vec();
  out.extend(c.encrypt(&nonce, Payload { msg: testo, aad }).map_err(|_| "Cifratura non riuscita".to_string())?);
  Ok(B64.encode(out))
}
fn decifra(k: &[u8; 32], aad: &[u8], b64: &str) -> Result<Zeroizing<Vec<u8>>, String> {
  let raw = B64.decode(b64).map_err(|_| "Archivio danneggiato".to_string())?;
  if raw.len() < 12 { return Err("Archivio danneggiato".into()); }
  let c = Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(k));
  c.decrypt(Nonce::from_slice(&raw[..12]), Payload { msg: &raw[12..], aad }).map(Zeroizing::new).map_err(|_| "Password errata".to_string())
}
// 10/12/2026: i parametri si leggono dal campo kdf dell'archivio ("argon2id-memoria-passaggi-paralleli"),
// così in futuro si possono alzare senza rendere illeggibili gli archivi vecchi
fn argon(kdf: &str) -> Result<Argon2<'static>, String> {
  let n: Vec<u32> = kdf.strip_prefix("argon2id-").ok_or("Archivio danneggiato")?
    .split('-').map(|x| x.parse::<u32>()).collect::<Result<_, _>>().map_err(|_| "Archivio danneggiato".to_string())?;
  if n.len() != 3 { return Err("Archivio danneggiato".into()); }
  let p = Params::new(n[0], n[1], n[2], Some(32)).map_err(|_| "Archivio danneggiato".to_string())?;
  Ok(Argon2::new(Algorithm::Argon2id, Version::V0x13, p))
}
fn deriva(password: &str, sale: &[u8], kdf: &str) -> Result<Chiave, String> {
  let mut k = Zeroizing::new([0u8; 32]);
  argon(kdf)?.hash_password_into(password.as_bytes(), sale, &mut *k).map_err(|e| e.to_string())?;
  Ok(k)
}
fn in_chiave(v: &[u8]) -> Result<Chiave, String> {
  let a: [u8; 32] = v.try_into().map_err(|_| "Archivio danneggiato".to_string())?;
  Ok(Zeroizing::new(a))
}
const KDF: &str = "argon2id-19456-2-1"; // valori predefiniti del crate (indicazione OWASP)

/* ---------- file ---------- */
fn leggi(p: &Path) -> Result<File, String> {
  serde_json::from_str(&fs::read_to_string(p).map_err(|e| e.to_string())?).map_err(|_| "Archivio danneggiato".to_string())
}
fn scrivi(p: &Path, f: &File) -> Result<(), String> {
  // prima su un file temporaneo, poi lo sostituisco: un'interruzione non lascia l'archivio a metà
  let tmp = p.with_extension("tmp");
  fs::write(&tmp, serde_json::to_vec(f).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
  fs::rename(&tmp, p).map_err(|e| e.to_string())
}

/// Crea l'archivio: chiave nuova, avvolta con la password. Restituisce la chiave (resta in memoria).
pub fn crea_file(p: &Path, password: &str, dati: &str) -> Result<Chiave, String> {
  let mut k = Zeroizing::new([0u8; 32]);
  OsRng.fill_bytes(&mut *k);
  let mut sale = [0u8; 16];
  OsRng.fill_bytes(&mut sale);
  let kp = deriva(password, &sale, KDF)?;
  scrivi(p, &File { versione: 1, kdf: KDF.into(), sale: B64.encode(sale), chiave_pwd: cifra(&kp, AAD_CHIAVE, &*k)?, chiave_bio: None, dati: cifra(&k, AAD_DATI, dati.as_bytes())? })?;
  Ok(k)
}
/// Apre con la password: restituisce la chiave e i dati in chiaro.
pub fn apri_file(p: &Path, password: &str) -> Result<(Chiave, String), String> {
  let f = leggi(p)?;
  let kp = deriva(password, &B64.decode(&f.sale).map_err(|_| "Archivio danneggiato".to_string())?, &f.kdf)?;
  let k = in_chiave(&decifra(&*kp, AAD_CHIAVE, &f.chiave_pwd)?)?;
  let dati = dati_di(&f, &k)?;
  Ok((k, dati))
}
fn dati_di(f: &File, k: &[u8; 32]) -> Result<String, String> {
  String::from_utf8(decifra(k, AAD_DATI, &f.dati).map_err(|_| "Archivio danneggiato".to_string())?.to_vec()).map_err(|_| "Archivio danneggiato".to_string())
}
pub fn salva_file(p: &Path, k: &[u8; 32], dati: &str) -> Result<(), String> {
  let mut f = leggi(p)?;
  f.dati = cifra(k, AAD_DATI, dati.as_bytes())?;
  scrivi(p, &f)
}
/// Nuova password: la chiave dei dati resta la stessa, cambia solo come è avvolta.
/// Serve l'archivio aperto (chiave in memoria): così segue anche una password cambiata da un altro dispositivo.
pub fn imposta_password_file(p: &Path, k: &[u8; 32], nuova: &str) -> Result<(), String> {
  let mut f = leggi(p)?;
  let mut sale = [0u8; 16];
  OsRng.fill_bytes(&mut sale);
  f.sale = B64.encode(sale);
  f.kdf = KDF.into();
  f.chiave_pwd = cifra(&*deriva(nuova, &sale, KDF)?, AAD_CHIAVE, k)?;
  scrivi(p, &f)
}

/* ---------- comandi per app.js ---------- */
fn percorso(app: &AppHandle) -> Result<PathBuf, String> {
  let d = app.path().app_data_dir().map_err(|e| e.to_string())?;
  fs::create_dir_all(&d).map_err(|e| e.to_string())?;
  Ok(d.join(NOME_FILE))
}
fn chiave_aperta(st: &State<Archivio>) -> Result<Chiave, String> {
  st.0.lock().unwrap().clone().ok_or_else(|| "Archivio bloccato".to_string())
}

#[tauri::command]
pub fn archivio_stato(app: AppHandle, st: State<Archivio>) -> Result<Stato, String> {
  let p = percorso(&app)?;
  let f = if p.exists() { Some(leggi(&p)?) } else { None };
  Ok(Stato { esiste: f.is_some(), impronta: f.map_or(false, |f| f.chiave_bio.is_some()), aperto: st.0.lock().unwrap().is_some() })
}
#[tauri::command]
pub async fn archivio_crea(app: AppHandle, st: State<'_, Archivio>, password: String, dati: String) -> Result<(), String> {
  let p = percorso(&app)?;
  if p.exists() { return Err("Esiste già un archivio su questo dispositivo".into()); }
  *st.0.lock().unwrap() = Some(crea_file(&p, &password, &dati)?);
  Ok(())
}
#[tauri::command]
pub async fn archivio_apri(app: AppHandle, st: State<'_, Archivio>, password: String) -> Result<String, String> {
  let (k, dati) = apri_file(&percorso(&app)?, &password)?;
  *st.0.lock().unwrap() = Some(k);
  Ok(dati)
}
#[tauri::command]
pub fn archivio_salva(app: AppHandle, st: State<Archivio>, dati: String) -> Result<(), String> {
  salva_file(&percorso(&app)?, &*chiave_aperta(&st)?, &dati)
}
#[tauri::command]
pub fn archivio_chiudi(st: State<Archivio>) { *st.0.lock().unwrap() = None; }
#[tauri::command]
pub async fn archivio_imposta_password(app: AppHandle, st: State<'_, Archivio>, password: String) -> Result<(), String> {
  imposta_password_file(&percorso(&app)?, &*chiave_aperta(&st)?, &password)
}
#[tauri::command]
pub fn archivio_elimina(app: AppHandle, st: State<Archivio>) -> Result<(), String> {
  *st.0.lock().unwrap() = None;
  let p = percorso(&app)?;
  if p.exists() { fs::remove_file(p).map_err(|e| e.to_string())?; }
  Ok(())
}

/* ---------- impronta (Android) ---------- */
#[cfg(target_os = "android")]
mod impronta {
  use super::*;
  use tauri_plugin_biometric::{AuthOptions, BiometricExt};
  fn opzioni(cifra: Option<String>, decifra: Option<String>) -> AuthOptions {
    AuthOptions { data_to_encrypt: cifra, data_to_decrypt: decifra, title: Some("Finanze".into()), subtitle: Some("Sblocca con l'impronta".into()), cancel_title: Some("Usa la password".into()), ..Default::default() }
  }
  pub fn disponibile(app: &AppHandle) -> bool { app.biometric().status().map_or(false, |s| s.is_available) }
  pub fn avvolgi(app: &AppHandle, k: &[u8; 32]) -> Result<String, String> {
    let testo = Zeroizing::new(B64.encode(k));
    app.biometric().biometric_cipher("Attiva l'impronta".into(), opzioni(Some(testo.to_string()), None)).map(|r| r.data).map_err(|e| e.to_string())
  }
  pub fn svolgi(app: &AppHandle, avvolta: &str) -> Result<Chiave, String> {
    let r = app.biometric().biometric_cipher("Sblocca Finanze".into(), opzioni(None, Some(avvolta.into()))).map_err(|e| e.to_string())?;
    let raw = Zeroizing::new(B64.decode(r.data).map_err(|_| "Impronta non valida".to_string())?);
    in_chiave(&raw)
  }
}
#[cfg(not(target_os = "android"))]
mod impronta {
  use super::*;
  pub fn disponibile(_: &AppHandle) -> bool { false }
  pub fn avvolgi(_: &AppHandle, _: &[u8; 32]) -> Result<String, String> { Err("Impronta disponibile solo su Android".into()) }
  pub fn svolgi(_: &AppHandle, _: &str) -> Result<Chiave, String> { Err("Impronta disponibile solo su Android".into()) }
}

#[tauri::command]
pub fn impronta_disponibile(app: AppHandle) -> bool { impronta::disponibile(&app) }
/// Attiva o disattiva l'impronta (archivio già aperto).
#[tauri::command]
pub async fn archivio_impronta(app: AppHandle, st: State<'_, Archivio>, attiva: bool) -> Result<(), String> {
  let p = percorso(&app)?;
  let mut f = leggi(&p)?;
  f.chiave_bio = if attiva { Some(impronta::avvolgi(&app, &*chiave_aperta(&st)?)?) } else { None };
  scrivi(&p, &f)
}
#[tauri::command]
pub async fn archivio_apri_impronta(app: AppHandle, st: State<'_, Archivio>) -> Result<String, String> {
  let p = percorso(&app)?;
  let f = leggi(&p)?;
  let k = impronta::svolgi(&app, f.chiave_bio.as_deref().ok_or("Impronta non attiva")?)?;
  let dati = dati_di(&f, &k)?;
  *st.0.lock().unwrap() = Some(k);
  Ok(dati)
}

#[cfg(test)]
mod prove {
  use super::*;
  fn tmp(nome: &str) -> PathBuf { let d = std::env::temp_dir().join("finanze-prove"); fs::create_dir_all(&d).unwrap(); let p = d.join(nome); let _ = fs::remove_file(&p); p }

  #[test]
  fn crea_apri_salva() {
    let p = tmp("a.json");
    let k = crea_file(&p, "una password lunga", "{\"cfg\":1}").unwrap();
    let (k2, dati) = apri_file(&p, "una password lunga").unwrap();
    assert_eq!(*k, *k2);
    assert_eq!(dati, "{\"cfg\":1}");
    salva_file(&p, &k, "{\"cfg\":2}").unwrap();
    assert_eq!(apri_file(&p, "una password lunga").unwrap().1, "{\"cfg\":2}");
    // niente dati in chiaro nel file
    assert!(!fs::read_to_string(&p).unwrap().contains("cfg"));
  }
  #[test]
  fn password_errata() {
    let p = tmp("b.json");
    crea_file(&p, "giusta-giusta", "{}").unwrap();
    assert_eq!(apri_file(&p, "sbagliata").err().unwrap(), "Password errata");
  }
  #[test]
  fn nuova_password_tiene_i_dati() {
    let p = tmp("c.json");
    let k = crea_file(&p, "vecchia-password", "{\"x\":1}").unwrap();
    imposta_password_file(&p, &k, "nuova-password").unwrap();
    assert!(apri_file(&p, "vecchia-password").is_err());
    assert_eq!(apri_file(&p, "nuova-password").unwrap().1, "{\"x\":1}");
  }
  #[test]
  fn parametri_dal_file() {
    assert!(argon(KDF).is_ok());
    assert!(argon("argon2id-x-2-1").is_err());
    assert!(argon("scrypt-1-2-3").is_err());
  }
  #[test]
  fn file_toccato() {
    let p = tmp("d.json");
    crea_file(&p, "password-ok", "{}").unwrap();
    let mut f = leggi(&p).unwrap();
    let mut raw = B64.decode(&f.dati).unwrap();
    let ultimo = raw.len() - 1; raw[ultimo] ^= 1;
    f.dati = B64.encode(raw);
    scrivi(&p, &f).unwrap();
    assert!(apri_file(&p, "password-ok").is_err());
  }
}
