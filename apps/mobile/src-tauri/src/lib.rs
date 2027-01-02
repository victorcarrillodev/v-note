use vnote_commands::{assets, db, storage};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(db::Dbs::default())
        .invoke_handler(tauri::generate_handler![
            db::db_open,
            db::db_exec,
            db::db_query,
            db::db_begin,
            db::db_commit,
            db::db_rollback,
            db::db_close,
            assets::asset_put,
            assets::asset_get,
            assets::asset_has,
            assets::asset_delete,
            assets::asset_list,
            storage::app_dirs,
            storage::config_read,
            storage::config_write,
            storage::path_exists,
            storage::workspace_remove,
            storage::state_fs_read,
            storage::state_fs_write,
            storage::state_fs_rename,
            storage::state_fs_remove,
        ])
        .run(tauri::generate_context!())
        .expect("error al iniciar la aplicación");
}
