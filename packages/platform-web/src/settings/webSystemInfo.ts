import type { SystemInfo, SystemInfoPort } from "@vnote/modules/settings";

/** Motor del navegador a partir del user agent; el orden importa (Edge y Chrome también dicen «Safari»). */
export function engineFromUserAgent(ua: string): string {
  if (/Edg\//.test(ua)) return "Edge";
  if (/Firefox\//.test(ua)) return "Firefox";
  if (/Chrome\//.test(ua)) return "Chrome";
  if (/Safari\//.test(ua)) return "Safari";
  return "unknown";
}

/** RF-10 en web: el user agent no trae datos de la persona; nombre y versión los pasa la app. */
export class WebSystemInfo implements SystemInfoPort {
  constructor(private readonly app: string, private readonly version: string, private readonly userAgent = globalThis.navigator?.userAgent ?? "") {}

  async read(): Promise<SystemInfo> {
    return { app: this.app, version: this.version, os: this.userAgent || "web", engine: engineFromUserAgent(this.userAgent), session: null, flags: {} };
  }
}
