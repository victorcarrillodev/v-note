use std::{collections::HashMap, sync::{Arc, Mutex, atomic::{AtomicU32, Ordering}}};
use tauri::State;
use vnote_db::Database;

/// Conexiones abiertas, por identificador. Una conexión por espacio de trabajo (plan D-1).
#[derive(Default)]
pub(crate) struct Dbs {
    next: AtomicU32,
    map: Mutex<HashMap<u32, Arc<Database>>>,
}

impl Dbs {
    fn get(&self, handle: u32) -> Result<Arc<Database>, String> {
        self.map.lock().unwrap().get(&handle).cloned().ok_or_else(|| "base de datos no abierta".to_string())
    }
}

#[tauri::command]
pub(crate) fn db_open(dbs: State<Dbs>, path: String) -> Result<u32, String> {
    let db = Database::open(&path)?;
    let handle = dbs.next.fetch_add(1, Ordering::SeqCst) + 1;
    dbs.map.lock().unwrap().insert(handle, Arc::new(db));
    Ok(handle)
}

#[tauri::command]
pub(crate) fn db_exec(dbs: State<Dbs>, handle: u32, sql: String, params: Vec<serde_json::Value>) -> Result<(), String> {
    dbs.get(handle)?.exec(&sql, &params)
}

#[tauri::command]
pub(crate) fn db_query(dbs: State<Dbs>, handle: u32, sql: String, params: Vec<serde_json::Value>) -> Result<Vec<serde_json::Value>, String> {
    dbs.get(handle)?.query(&sql, &params)
}

#[tauri::command]
pub(crate) fn db_begin(dbs: State<Dbs>, handle: u32) -> Result<(), String> { dbs.get(handle)?.begin() }
#[tauri::command]
pub(crate) fn db_commit(dbs: State<Dbs>, handle: u32) -> Result<(), String> { dbs.get(handle)?.commit() }
#[tauri::command]
pub(crate) fn db_rollback(dbs: State<Dbs>, handle: u32) -> Result<(), String> { dbs.get(handle)?.rollback() }

#[tauri::command]
pub(crate) fn db_close(dbs: State<Dbs>, handle: u32) -> Result<(), String> {
    dbs.map.lock().unwrap().remove(&handle);
    Ok(())
}
