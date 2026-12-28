// T-114 (spec 018, RF-104): suite de contrato de WindowClosePort. La ejecuta todo adaptador de plataforma.
import { describe, it, expect, afterEach } from "vitest";
import type { WindowClosePort } from "./windowClosePort";

export type WindowCloseFixture = {
  port: WindowClosePort;
  /** Dispara un evento de cierre de ventana/pestaña y resuelve cuando el ciclo concluye. */
  triggerClose: () => Promise<void>;
  /** Opcional: comprueba que la ventana procedió a cerrarse (en plataformas que interceptan el cierre). */
  wasClosed?: () => boolean;
  cleanup?: () => void;
};

export function runWindowClosePortContract(name: string, create: () => Promise<WindowCloseFixture> | WindowCloseFixture) {
  describe(`contrato WindowClosePort: ${name}`, () => {
    let cleanup: (() => void) | undefined;

    afterEach(() => {
      cleanup?.();
      cleanup = undefined;
    });

    it("suscribe y dispara el manejador cuando se cierra la ventana", async () => {
      const f = await create();
      cleanup = f.cleanup;
      let calls = 0;
      const off = f.port.onBeforeClose(async () => {
        calls += 1;
      });

      await f.triggerClose();
      expect(calls).toBe(1);
      if (f.wasClosed) expect(f.wasClosed()).toBe(true);
      off();
    });

    it("no bloquea el cierre cuando el manejador excede timeoutMs", async () => {
      const f = await create();
      cleanup = f.cleanup;
      let started = false;
      const off = f.port.onBeforeClose(
        () =>
          new Promise<void>(() => {
            started = true;
            // nunca resuelve
          }),
        { timeoutMs: 40 },
      );

      const t0 = Date.now();
      await f.triggerClose();
      const elapsed = Date.now() - t0;

      expect(started).toBe(true);
      expect(elapsed).toBeLessThan(1_000);
      if (f.wasClosed) expect(f.wasClosed()).toBe(true);
      off();
    });

    it("si el manejador falla con excepción o promesa rechazada, no bloquea el cierre", async () => {
      const f = await create();
      cleanup = f.cleanup;
      const off = f.port.onBeforeClose(async () => {
        throw new Error("fallo de red al cerrar");
      });

      await expect(f.triggerClose()).resolves.toBeUndefined();
      if (f.wasClosed) expect(f.wasClosed()).toBe(true);
      off();
    });

    it("desuscribirse evita que cierres posteriores invoquen al manejador", async () => {
      const f = await create();
      cleanup = f.cleanup;
      let calls = 0;
      const off = f.port.onBeforeClose(() => {
        calls += 1;
      });

      off();
      await f.triggerClose();
      expect(calls).toBe(0);
    });
  });
}
