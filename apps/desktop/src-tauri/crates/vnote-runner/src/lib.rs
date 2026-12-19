//! Ejecuta código con las herramientas instaladas en el equipo (Bash, Rust, Go, Java, C++, PHP).
use serde::{Deserialize, Serialize};
use std::io::Read;
use std::path::Path;
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Deserialize)]
pub struct Request { pub lang: String, pub code: String, pub timeout_ms: u64, pub max_output: usize }

#[derive(Debug, Clone, Default, Serialize)]
pub struct Outcome {
    pub ok: bool,
    pub stdout: String,
    pub stderr: String,
    pub exit_code: Option<i32>,
    pub timed_out: bool,
    pub cancelled: bool,
    pub truncated: bool,
    /// Herramienta que falta en el equipo (p. ej. `go`), para decir qué instalar.
    pub missing_tool: Option<String>,
    pub ms: u64,
}

/// Una orden: programa (nombre en el PATH, o `./main` en la carpeta temporal) y sus argumentos.
struct Step { program: &'static str, args: &'static [&'static str], local: bool }

/// Archivo de entrada y pasos de cada lenguaje. `None` = lenguaje que no se ejecuta con herramientas locales.
fn recipe(lang: &str) -> Option<(&'static str, Vec<Step>)> {
    Some(match lang {
        "bash" => ("main.sh", vec![Step { program: "bash", args: &["main.sh"], local: false }]),
        "rust" => ("main.rs", vec![Step { program: "rustc", args: &["-o", "main", "main.rs"], local: false }, Step { program: "./main", args: &[], local: true }]),
        "cpp" => ("main.cpp", vec![Step { program: "g++", args: &["-std=c++17", "-o", "main", "main.cpp"], local: false }, Step { program: "./main", args: &[], local: true }]),
        "go" => ("main.go", vec![Step { program: "go", args: &["run", "main.go"], local: false }]),
        "java" => ("Main.java", vec![Step { program: "java", args: &["Main.java"], local: false }]),
        "php" => ("main.php", vec![Step { program: "php", args: &["main.php"], local: false }]),
        _ => return None,
    })
}

fn find_tool(tool: &str, path: &str) -> Option<std::path::PathBuf> {
    let exts: &[&str] = if cfg!(windows) { &["", ".exe", ".cmd", ".bat"] } else { &[""] };
    std::env::split_paths(path).flat_map(|d| exts.iter().map(move |e| d.join(format!("{tool}{e}")))).find(|p| p.is_file())
}

/// Entorno mínimo: solo lo que las herramientas necesitan para funcionar. Nada de variables de la persona (tokens, claves…).
fn clean_env(cmd: &mut Command, path: &str, dir: &Path) {
    cmd.env_clear().env("PATH", path).env("LANG", "C.UTF-8").env("TMPDIR", dir).env("TEMP", dir).env("TMP", dir);
    for k in ["HOME", "USERPROFILE", "SYSTEMROOT", "SYSTEMDRIVE", "WINDIR", "COMSPEC", "PATHEXT", "LOCALAPPDATA", "APPDATA", "PROGRAMDATA", "PROGRAMFILES", "PROGRAMFILES(X86)", "GOCACHE", "GOPATH", "CARGO_HOME", "RUSTUP_HOME", "JAVA_HOME"] {
        if let Some(v) = std::env::var_os(k) { cmd.env(k, v); }
    }
}

/// Carpeta nueva, solo accesible por quien ejecuta (0700 en Unix) y que no debe existir antes (no sigue enlaces ajenos).
fn make_private_dir(dir: &Path) -> std::io::Result<()> {
    let mut b = std::fs::DirBuilder::new();
    #[cfg(unix)]
    { use std::os::unix::fs::DirBuilderExt; b.mode(0o700); }
    b.create(dir)
}

/// La app no tiene consola en Windows: sin esta marca, cada proceso hijo abriría su propia ventana.
fn hide_console(_cmd: &mut Command) {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        _cmd.creation_flags(CREATE_NO_WINDOW);
    }
}

fn kill_tree(child: &mut Child) {
    #[cfg(unix)]
    unsafe { libc::kill(-(child.id() as i32), libc::SIGKILL); }
    #[cfg(windows)]
    {
        let mut kill = Command::new("taskkill");
        hide_console(&mut kill);
        let _ = kill.args(["/T", "/F", "/PID", &child.id().to_string()]).output();
    }
    let _ = child.kill();
}

/// Lee un flujo hasta el tope y sigue vaciándolo (sin guardarlo) para no bloquear al proceso.
fn drain<R: Read + Send + 'static>(mut r: R, cap: usize, over: Arc<AtomicBool>) -> std::thread::JoinHandle<Vec<u8>> {
    std::thread::spawn(move || {
        let mut out = Vec::new();
        let mut buf = [0u8; 8192];
        loop {
            match r.read(&mut buf) {
                Ok(0) | Err(_) => break,
                Ok(n) => {
                    let room = cap.saturating_sub(out.len());
                    if n > room { out.extend_from_slice(&buf[..room]); over.store(true, Ordering::SeqCst); } else { out.extend_from_slice(&buf[..n]); }
                }
            }
        }
        out
    })
}

/// Ejecuciones en curso por identificador. Cancelar un id que aún no empezó lo deja marcado: al empezar, termina de inmediato
/// (cierra la carrera entre «Ejecutar» y «Detener»). Cada ejecución limpia su propia entrada al terminar; la marca de un id cancelado
/// que nunca llega a correr se queda (una entrada mínima por id: solo la provoca el propio frontend).
#[derive(Default)]
pub struct Runs(std::sync::Mutex<std::collections::HashMap<u32, Arc<AtomicBool>>>);

impl Runs {
    fn flag(&self, id: u32) -> Arc<AtomicBool> {
        self.0.lock().unwrap().entry(id).or_insert_with(|| Arc::new(AtomicBool::new(false))).clone()
    }
    pub fn cancel(&self, id: u32) { self.flag(id).store(true, Ordering::SeqCst); }
    pub fn run(&self, id: u32, req: &Request) -> Outcome {
        let flag = self.flag(id);
        let outcome = run(req, &flag);
        self.0.lock().unwrap().remove(&id);
        outcome
    }
}

pub fn run(req: &Request, cancel: &AtomicBool) -> Outcome {
    let path = std::env::var("PATH").unwrap_or_default();
    run_with_path(req, cancel, &path)
}

/// Igual que `run`, con el PATH indicado (así se prueba la falta de una herramienta).
pub fn run_with_path(req: &Request, cancel: &AtomicBool, path: &str) -> Outcome {
    let started = Instant::now();
    let finish = |mut o: Outcome| { o.ms = started.elapsed().as_millis() as u64; o };
    if cancel.load(Ordering::SeqCst) { return finish(Outcome { cancelled: true, ..Default::default() }); }
    let Some((file, steps)) = recipe(&req.lang) else {
        return finish(Outcome { stderr: format!("El lenguaje «{}» no se ejecuta con herramientas locales", req.lang), ..Default::default() });
    };
    for s in &steps {
        if !s.local && find_tool(s.program, path).is_none() {
            return finish(Outcome { missing_tool: Some(s.program.to_string()), stderr: format!("No se encontró «{}» en el equipo", s.program), ..Default::default() });
        }
    }
    static SEQ: AtomicU64 = AtomicU64::new(0);
    let dir = std::env::temp_dir().join(format!("vnote-run-{}-{}-{}", std::process::id(), SEQ.fetch_add(1, Ordering::SeqCst), started.elapsed().as_nanos()));
    if let Err(e) = make_private_dir(&dir).and_then(|_| std::fs::write(dir.join(file), &req.code)) {
        let _ = std::fs::remove_dir_all(&dir);
        return finish(Outcome { stderr: format!("No se pudo preparar la ejecución: {e}"), ..Default::default() });
    }
    let deadline = started + Duration::from_millis(req.timeout_ms);
    let over = Arc::new(AtomicBool::new(false));
    let mut out = Outcome::default();
    let last = steps.len() - 1;
    for (i, s) in steps.iter().enumerate() {
        let program = if s.local { dir.join(if cfg!(windows) { "main.exe" } else { "main" }) } else { find_tool(s.program, path).unwrap() };
        let mut cmd = Command::new(&program);
        cmd.args(s.args).current_dir(&dir).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
        clean_env(&mut cmd, path, &dir);
        hide_console(&mut cmd);
        #[cfg(unix)]
        { use std::os::unix::process::CommandExt; cmd.process_group(0); }
        let mut child = match cmd.spawn() { Ok(c) => c, Err(e) => { out.stderr = format!("No se pudo iniciar «{}»: {e}", s.program); break; } };
        let so = drain(child.stdout.take().unwrap(), req.max_output, over.clone());
        let se = drain(child.stderr.take().unwrap(), req.max_output, over.clone());
        let status = loop {
            if let Ok(Some(st)) = child.try_wait() { kill_tree(&mut child); break Some(st); }
            if cancel.load(Ordering::SeqCst) { kill_tree(&mut child); let _ = child.wait(); out.cancelled = true; break None; }
            if Instant::now() >= deadline { kill_tree(&mut child); let _ = child.wait(); out.timed_out = true; break None; }
            if over.load(Ordering::SeqCst) { kill_tree(&mut child); let _ = child.wait(); out.truncated = true; break None; }
            std::thread::sleep(Duration::from_millis(10));
        };
        let (o, e) = (so.join().unwrap_or_default(), se.join().unwrap_or_default());
        out.stdout = String::from_utf8_lossy(&o).into_owned();
        out.stderr = String::from_utf8_lossy(&e).into_owned();
        if over.load(Ordering::SeqCst) { out.truncated = true; }
        match status {
            Some(st) => { out.exit_code = st.code(); if !st.success() { break; } if i == last { out.ok = true; } }
            None => break,
        }
    }
    let _ = std::fs::remove_dir_all(&dir);
    finish(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn req(lang: &str, code: &str) -> Request { Request { lang: lang.into(), code: code.into(), timeout_ms: 20_000, max_output: 10_000 } }
    fn go(lang: &str, code: &str) -> Outcome { run(&req(lang, code), &AtomicBool::new(false)) }
    fn has(tool: &str) -> bool { std::env::var_os("PATH").map(|p| std::env::split_paths(&p).any(|d| d.join(tool).is_file())).unwrap_or(false) }

    #[test]
    fn bash_imprime_y_devuelve_el_codigo_de_salida() {
        let o = go("bash", "echo hola; echo error >&2; exit 3");
        assert_eq!(o.stdout.trim(), "hola");
        assert_eq!(o.stderr.trim(), "error");
        assert_eq!(o.exit_code, Some(3));
        assert!(!o.ok);
    }
    #[test]
    fn bash_correcto_es_ok() {
        let o = go("bash", "echo $((2+3))");
        assert!(o.ok);
        assert_eq!(o.stdout.trim(), "5");
        assert_eq!(o.exit_code, Some(0));
    }
    #[test]
    fn rust_compila_y_ejecuta() {
        if !has("rustc") { eprintln!("OMITIDA: falta rustc"); return; }
        let o = go("rust", "fn main() { println!(\"{}\", 6 * 7); }");
        assert!(o.ok, "{:?}", o);
        assert_eq!(o.stdout.trim(), "42");
    }
    #[test]
    fn rust_con_error_de_compilacion_lo_muestra() {
        if !has("rustc") { eprintln!("OMITIDA: falta rustc"); return; }
        let o = go("rust", "fn main() { let x: i32 = \"a\"; }");
        assert!(!o.ok);
        assert!(o.stderr.contains("mismatched types"), "{}", o.stderr);
    }
    #[test]
    fn cpp_compila_y_ejecuta() {
        if !has("g++") { eprintln!("OMITIDA: falta g++"); return; }
        let o = go("cpp", "#include <iostream>\nint main(){ std::cout << 40 + 2 << std::endl; }");
        assert!(o.ok, "{:?}", o);
        assert_eq!(o.stdout.trim(), "42");
    }
    #[test]
    fn go_java_y_php_si_estan_instalados() {
        if !has("go") { eprintln!("OMITIDA: falta go"); }
        if !has("java") { eprintln!("OMITIDA: falta java"); }
        if !has("php") { eprintln!("OMITIDA: falta php"); }
        if has("go") { assert_eq!(go("go", "package main\nimport \"fmt\"\nfunc main(){ fmt.Println(7) }").stdout.trim(), "7"); }
        if has("java") { assert_eq!(go("java", "public class Main { public static void main(String[] a){ System.out.println(8); } }").stdout.trim(), "8"); }
        if has("php") { assert_eq!(go("php", "<?php echo 9;").stdout.trim(), "9"); }
    }
    #[test]
    fn si_falta_la_herramienta_dice_cual() {
        // Un lenguaje cuyo programa no existe en el PATH vacío.
        let mut r = req("bash", "echo hola");
        r.lang = "bash".into();
        let o = run_with_path(&r, &AtomicBool::new(false), "/nonexistent");
        assert_eq!(o.missing_tool.as_deref(), Some("bash"));
        assert!(!o.ok);
    }
    #[test]
    fn lenguaje_desconocido_no_se_ejecuta() {
        let o = go("cobol", "x");
        assert!(!o.ok);
        assert!(o.stderr.to_lowercase().contains("cobol"));
    }
    #[test]
    fn el_tiempo_maximo_detiene_un_bucle_infinito() {
        let mut r = req("bash", "while true; do :; done");
        r.timeout_ms = 500;
        let o = run(&r, &AtomicBool::new(false));
        assert!(o.timed_out);
        assert!(!o.ok);
        assert!(o.ms < 5_000, "tardó {} ms", o.ms);
    }
    #[test]
    fn el_tope_de_salida_corta_y_avisa() {
        let mut r = req("bash", "yes aaaaaaaaaaaaaaaaaaaaaaaaaaaa");
        r.max_output = 1_000;
        let o = run(&r, &AtomicBool::new(false));
        assert!(o.truncated);
        assert!(o.stdout.len() <= 1_100, "{}", o.stdout.len());
    }
    #[test]
    fn cancelar_detiene_la_ejecucion() {
        let cancel = Arc::new(AtomicBool::new(false));
        let c2 = cancel.clone();
        std::thread::spawn(move || { std::thread::sleep(std::time::Duration::from_millis(300)); c2.store(true, Ordering::SeqCst); });
        let o = run(&req("bash", "sleep 30"), &cancel);
        assert!(o.cancelled);
        assert!(o.ms < 5_000);
    }
    #[test]
    fn el_entorno_no_filtra_variables_de_la_persona() {
        std::env::set_var("VNOTE_SECRETO_DE_PRUEBA", "no-debe-verse");
        let o = go("bash", "echo \"[${VNOTE_SECRETO_DE_PRUEBA}]\"");
        assert_eq!(o.stdout.trim(), "[]");
    }
    #[test]
    fn no_deja_carpetas_temporales() {
        // La carpeta de ESTA ejecución (la imprime el propio script) ya no existe al terminar.
        let o = go("bash", "pwd");
        let dir = std::path::PathBuf::from(o.stdout.trim());
        assert!(dir.to_string_lossy().contains("vnote-run-"), "{}", o.stdout);
        assert!(!dir.exists());
    }

    #[test]
    fn un_proceso_en_segundo_plano_no_cuelga_la_ejecucion() {
        // El hijo termina pero deja un nieto con las tuberías abiertas: debe volver pronto y sin esperar al nieto.
        let o = go("bash", "sleep 300 & echo hola");
        assert!(o.ms < 10_000, "tardó {} ms", o.ms);
        assert_eq!(o.stdout.trim(), "hola");
        assert!(!o.timed_out);
    }
    #[test]
    fn cancelar_antes_de_empezar_no_ejecuta_nada() {
        let runs = Runs::default();
        runs.cancel(7);
        let o = runs.run(7, &req("bash", "sleep 30"));
        assert!(o.cancelled);
        assert!(o.ms < 2_000, "tardó {} ms", o.ms);
    }
    #[test]
    fn el_registro_se_limpia_al_terminar_y_los_ids_no_se_pisan() {
        let runs = Runs::default();
        let a = runs.run(1, &req("bash", "echo a"));
        assert!(a.ok);
        // Un id ya terminado no queda marcado: una nueva ejecución con el mismo id corre normal.
        let b = runs.run(1, &req("bash", "echo b"));
        assert!(b.ok && b.stdout.trim() == "b");
        // Cancelar el id 2 no afecta al 3.
        runs.cancel(2);
        assert!(runs.run(3, &req("bash", "echo c")).ok);
        // Solo queda la marca del id cancelado que nunca corrió; las ejecuciones terminadas no dejan nada.
        let left: Vec<u32> = runs.0.lock().unwrap().keys().copied().collect();
        assert_eq!(left, vec![2]);
    }
    #[cfg(target_os = "linux")] // `stat -c` es de GNU
    #[test]
    fn la_carpeta_de_trabajo_es_privada() {
        let o = go("bash", "stat -c %a .");
        let mode = u32::from_str_radix(o.stdout.trim(), 8).unwrap();
        assert_eq!(mode & 0o077, 0, "permisos {:o}", mode);
    }
}
