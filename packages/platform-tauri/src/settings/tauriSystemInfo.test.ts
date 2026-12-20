import { describe, expect, it } from "vitest";
import { TauriSystemInfo } from "./tauriSystemInfo";
import type { Invoke } from "../databases/tauriSqlStore";

describe("TauriSystemInfo (RF-10)", () => {
  it("pide `system_info` y le añade el nombre de la app", async () => {
    const calls: string[] = [];
    const invoke = (async (cmd: string) => {
      calls.push(cmd);
      return { os: "linux x86_64", engine: "WebKitGTK", version: "1.0.0", session: "wayland", flags: { WEBKIT_DISABLE_DMABUF_RENDERER: "1" } };
    }) as Invoke;
    expect(await new TauriSystemInfo(invoke, "app").read()).toEqual({ app: "app", os: "linux x86_64", engine: "WebKitGTK", version: "1.0.0", session: "wayland", flags: { WEBKIT_DISABLE_DMABUF_RENDERER: "1" } });
    expect(calls).toEqual(["system_info"]);
  });
});
