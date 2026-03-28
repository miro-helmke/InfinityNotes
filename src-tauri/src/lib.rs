mod db;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app_state = db::create_app_state();
    if let Err(error) = db::initialize_database(&app_state) {
        panic!("failed to initialize local StudyFlow database: {error}");
    }

    tauri::Builder::default()
        .manage(app_state)
        .invoke_handler(tauri::generate_handler![
            db::bootstrap_local_session,
            db::get_local_db_path,
            db::import_supabase_snapshot,
            db::local_db_execute
        ])
        .run(tauri::generate_context!())
        .expect("error while running StudyFlow");
}
