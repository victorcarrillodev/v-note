import { describe, it, expect, vi } from "vitest";
import { runWindowClosePortContract } from "@vnote/modules/backup/contract/windowClosePort";
import { WebWindowClose, type WebDocumentLike, type WebEventTargetLike } from "./webWindowClose";

function createFakeBrowserEnv() {
  const winListeners = new Map<string, Set<() => void>>();
  const docListeners = new Map<string, Set<() => void>>();
  let visibilityState: DocumentVisibilityState = "visible";

  const makeTarget = (map: Map<string, Set<() => void>>): WebEventTargetLike => ({
    addEventListener(type, listener) {
      let set = map.get(type);
      if (!set) {
        set = new Set();
        map.set(type, set);
      }
      set.add(listener);
    },
    removeEventListener(type, listener) {
      map.get(type)?.delete(listener);
    },
  });

  const emit = (map: Map<string, Set<() => void>>, type: string) => {
    for (const fn of [...(map.get(type) ?? [])]) fn();
  };

  const win = makeTarget(winListeners);
  const doc: WebDocumentLike = {
    ...makeTarget(docListeners),
    get visibilityState() {
      return visibilityState;
    },
  };

  return {
    win,
    doc,
    emitPageHide: () => emit(winListeners, "pagehide"),
    emitPageShow: () => emit(winListeners, "pageshow"),
    setVisibility(state: DocumentVisibilityState) {
      visibilityState = state;
      emit(docListeners, "visibilitychange");
    },
  };
}

runWindowClosePortContract("WebWindowClose", () => {
  const env = createFakeBrowserEnv();
  return {
    port: new WebWindowClose(env.win, env.doc),
    triggerClose: async () => {
      env.emitPageHide();
    },
  };
});

describe("WebWindowClose (deduplicación y ciclo de visibilidad)", () => {
  it("deduplica cuando visibilitychange(hidden) y pagehide llegan seguidos en el mismo cierre", () => {
    const env = createFakeBrowserEnv();
    const port = new WebWindowClose(env.win, env.doc);
    const handler = vi.fn();

    const off = port.onBeforeClose(handler);
    env.setVisibility("hidden");
    env.emitPageHide();

    expect(handler).toHaveBeenCalledTimes(1);
    off();
  });

  it("vuelve a disparar si la pestaña regresa a visible y luego se oculta o cierra de nuevo", () => {
    const env = createFakeBrowserEnv();
    const port = new WebWindowClose(env.win, env.doc);
    const handler = vi.fn();

    const off = port.onBeforeClose(handler);
    env.setVisibility("hidden");
    env.emitPageHide();
    expect(handler).toHaveBeenCalledTimes(1);

    // Usuario vuelve a la pestaña
    env.setVisibility("visible");
    env.emitPageHide();
    expect(handler).toHaveBeenCalledTimes(2);

    // Restaurada desde bfcache y cerrada otra vez
    env.emitPageShow();
    env.setVisibility("hidden");
    expect(handler).toHaveBeenCalledTimes(3);
    off();
  });

  it("tolera errores síncronos sin interrumpir el cierre del navegador", () => {
    const env = createFakeBrowserEnv();
    const port = new WebWindowClose(env.win, env.doc);
    const off = port.onBeforeClose(() => {
      throw new Error("fallo síncrono");
    });

    expect(() => env.emitPageHide()).not.toThrow();
    off();
  });
});
