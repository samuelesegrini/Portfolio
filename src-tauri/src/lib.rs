// Finanze come app (Tauri 2): la finestra mostra gli stessi file del sito, copiati in dist/.
// 09/12/2026: i dati stanno nell'archivio cifrato (archivio.rs), non in localStorage.
mod archivio;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  // 10/12/2026: scorciatoie dell'icona (finanze://spesa…): l'indirizzo arriva alla pagina con getCurrent/onOpenUrl
  let b = tauri::Builder::default().plugin(tauri_plugin_deep_link::init());
  #[cfg(target_os = "android")]
  let b = b.plugin(tauri_plugin_biometric::init());
  b.manage(archivio::Archivio::default())
    .invoke_handler(tauri::generate_handler![
      archivio::archivio_stato, archivio::archivio_crea, archivio::archivio_apri, archivio::archivio_salva,
      archivio::archivio_chiudi, archivio::archivio_imposta_password, archivio::archivio_elimina,
      archivio::impronta_disponibile, archivio::archivio_impronta, archivio::archivio_apri_impronta
    ])
    .setup(|app| {
      // registro dei messaggi solo durante lo sviluppo
      if cfg!(debug_assertions) {
        app.handle().plugin(tauri_plugin_log::Builder::default().level(log::LevelFilter::Info).build())?;
      }
      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("impossibile avviare Finanze");
}
