import type { SpellEngine } from "@vnote/modules/spellcheck";
export interface PortLike {
    postMessage(m: unknown): void;
    onmessage: ((e: MessageEvent) => void) | null;
}
export declare function serveSpellEngine(engine: SpellEngine, port: PortLike): void;
export declare function createRemoteSpellEngine(port: PortLike): SpellEngine;
