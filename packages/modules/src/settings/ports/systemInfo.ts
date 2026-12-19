import type { SystemInfo } from "../domain/systemReport";

/** RF-10: lo implementa cada plataforma (Tauri con un comando de Rust, web con el navegador). */
export interface SystemInfoPort {
  read(): Promise<SystemInfo>;
}
