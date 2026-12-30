use std::sync::Arc;
use tauri::State;

// ---- Ejecución de código con herramientas locales (Bash, Rust, Go, Java, C++, PHP) ----

#[tauri::command]
pub(crate) async fn run_native(runs: State<'_, Arc<vnote_runner::Runs>>, id: u32, lang: String, code: String, timeout_ms: u64, max_output: usize, stdin: Option<String>) -> Result<vnote_runner::Outcome, String> {
    let req = vnote_runner::Request { lang, code, timeout_ms: timeout_ms.clamp(1_000, 120_000), max_output: max_output.clamp(1_000, 1_000_000), stdin };
    let runs = runs.inner().clone();
    tauri::async_runtime::spawn_blocking(move || runs.run(id, &req)).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub(crate) fn run_native_cancel(runs: State<Arc<vnote_runner::Runs>>, id: u32) { runs.cancel(id); }
