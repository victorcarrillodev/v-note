import { describe, it, expect, vi } from "vitest";
import { runWindowClosePortContract } from "@vnote/modules/backup/contract/windowClosePort";
import { TauriWindowClose, type TauriCloseEvent, type TauriCloseWindow } from "./tauriWindowClose";

function createFakeTauriWindow() {
  let listener: ((event: TauriCloseEvent) => void | Promise<void>) | null = null;
  let closeInvocations = 0;
  let unlistenCalls = 0;
  let completedCloses = 0;
  let preventedCount = 0;

  const dispatchCloseRequested = async (): Promise<boolean> => {
    let prevented = false;
    const event: TauriCloseEvent = {
      preventDefault() {
        prevented = true;
        preventedCount += 1;
      },
    };
    if (listener) {
      await listener(event);
    }
    if (!prevented) {
      completedCloses += 1;
    }
    return !prevented;
  };

  const win: TauriCloseWindow = {
    async onCloseRequested(cb) {
      listener = cb;
      return () => {
        unlistenCalls += 1;
        if (listener === cb) listener = null;
      };
    },
    async close() {
      closeInvocations += 1;
      // Simula el comportamiento real de Tauri: `win.close()` vuelve a emitir `close-requested`.
      await dispatchCloseRequested();
    },
  };

  return {
    win,
    dispatchCloseRequested,
    get closeInvocations() {
      return closeInvocations;
    },
    get unlistenCalls() {
      return unlistenCalls;
    },
    get completedCloses() {
      return completedCloses;
    },
    get preventedCount() {
      return preventedCount;
    },
  };
}

runWindowClosePortContract("TauriWindowClose", async () => {
  const fake = createFakeTauriWindow();
  return {
    port: new TauriWindowClose(fake.win),
    triggerClose: async () => {
      await Promise.resolve();
      await fake.dispatchCloseRequested();
    },
    wasClosed: () => fake.completedCloses > 0,
  };
});

describe("TauriWindowClose (detalles de escritorio y bandeja)", () => {
  it("handler rápido: previene el primer cierre, termina el handler, llama close() una sola vez y evita bucle infinito", async () => {
    const fake = createFakeTauriWindow();
    const port = new TauriWindowClose(fake.win);
    const events: string[] = [];

    const off = port.onBeforeClose(async () => {
      events.push("start");
      await new Promise((r) => setTimeout(r, 10));
      events.push("end");
    });

    await fake.dispatchCloseRequested();

    expect(events).toEqual(["start", "end"]);
    expect(fake.preventedCount).toBe(1);
    expect(fake.closeInvocations).toBe(1);
    expect(fake.completedCloses).toBe(1);
    off();
  });

  it("permite cerrar de nuevo si la ventana solo se ocultó a la bandeja y se volvió a abrir", async () => {
    const fake = createFakeTauriWindow();
    const port = new TauriWindowClose(fake.win);
    const handler = vi.fn(async () => {});
    const off = port.onBeforeClose(handler);

    await fake.dispatchCloseRequested();
    await fake.dispatchCloseRequested();

    expect(handler).toHaveBeenCalledTimes(2);
    expect(fake.completedCloses).toBe(2);
    off();
  });

  it("handler que excede timeoutMs: corta la espera y procede al cierre igual", async () => {
    const fake = createFakeTauriWindow();
    const port = new TauriWindowClose(fake.win);
    let resolved = false;
    const off = port.onBeforeClose(
      () =>
        new Promise<void>((r) => {
          setTimeout(() => {
            resolved = true;
            r();
          }, 500);
        }),
      { timeoutMs: 30 },
    );

    const t0 = Date.now();
    await fake.dispatchCloseRequested();
    const elapsed = Date.now() - t0;

    expect(resolved).toBe(false);
    expect(elapsed).toBeLessThan(300);
    expect(fake.closeInvocations).toBe(1);
    expect(fake.completedCloses).toBe(1);
    off();
  });

  it("handler que lanza error síncrono: atrapa el error y cierra igual sin bucle", async () => {
    const fake = createFakeTauriWindow();
    const port = new TauriWindowClose(fake.win);
    const off = port.onBeforeClose(() => {
      throw new Error("boom");
    });

    await expect(fake.dispatchCloseRequested()).resolves.toBe(false);
    expect(fake.closeInvocations).toBe(1);
    expect(fake.completedCloses).toBe(1);
    off();
  });

  it("doble petición de cierre mientras el handler está en curso no lo ejecuta dos veces", async () => {
    const fake = createFakeTauriWindow();
    const port = new TauriWindowClose(fake.win);
    let release!: () => void;
    const handler = vi.fn(
      () =>
        new Promise<void>((r) => {
          release = r;
        }),
    );
    const off = port.onBeforeClose(handler, { timeoutMs: 2_000 });

    const first = fake.dispatchCloseRequested();
    await Promise.resolve();
    const second = fake.dispatchCloseRequested();
    release();
    await Promise.all([first, second]);

    expect(handler).toHaveBeenCalledTimes(1);
    expect(fake.completedCloses).toBe(1);
    off();
  });

  it("si se desuscribe antes de que onCloseRequested resuelva, ejecuta unlisten al resolver", async () => {
    let resolveListen!: (fn: () => void) => void;
    const unlisten = vi.fn();
    const win: TauriCloseWindow = {
      onCloseRequested: () =>
        new Promise((r) => {
          resolveListen = r;
        }),
      close: vi.fn(async () => {}),
    };
    const port = new TauriWindowClose(win);
    const off = port.onBeforeClose(() => {});
    off();
    resolveListen(unlisten);
    await Promise.resolve();
    expect(unlisten).toHaveBeenCalledTimes(1);
  });
});
