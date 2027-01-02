//! Comandos de Tauri comunes a escritorio y móvil.
pub mod ai;
pub mod assets;
pub mod db;
pub mod storage;

pub fn b64() -> base64::engine::GeneralPurpose { base64::engine::general_purpose::STANDARD }
