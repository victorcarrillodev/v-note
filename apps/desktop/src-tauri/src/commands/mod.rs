// Comandos de Tauri por área (spec 013, T-012: movidos sin cambios desde main.rs).
pub(crate) mod db;
pub(crate) mod assets;
pub(crate) mod runner;
pub(crate) mod app_fs;
pub(crate) mod keychain;
pub(crate) mod backup_folder;
pub(crate) mod oauth;
pub(crate) mod system;
pub(crate) mod ai;
pub(crate) use db::*;
pub(crate) use app_fs::*;
pub(crate) use backup_folder::*;
pub(crate) use oauth::*;
