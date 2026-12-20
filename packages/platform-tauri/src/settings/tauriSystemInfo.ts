import type { SystemInfo, SystemInfoPort } from "@vnote/modules/settings";
import type { Invoke } from "../databases/tauriSqlStore";

/** RF-10 en escritorio: el comando `system_info` de Rust da SO, motor, versión, sesión gráfica y banderas; el nombre lo pasa la app. */
export class TauriSystemInfo implements SystemInfoPort {
  constructor(private readonly invoke: Invoke, private readonly app: string) {}

  async read(): Promise<SystemInfo> {
    const r = (await this.invoke("system_info")) as Omit<SystemInfo, "app">;
    return { app: this.app, ...r };
  }
}
