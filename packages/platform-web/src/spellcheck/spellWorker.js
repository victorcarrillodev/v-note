export function serveSpellEngine(engine, port) {
    port.onmessage = async ({ data }) => {
        const req = data;
        try {
            const value = req.op === "load" ? await engine.load(req.lang)
                : req.op === "check" ? await engine.check(req.lang, req.words)
                    : await engine.suggest(req.lang, req.word);
            port.postMessage({ id: req.id, ok: true, value });
        }
        catch (e) {
            port.postMessage({ id: req.id, ok: false, error: e instanceof Error ? e.message : String(e) });
        }
    };
}
export function createRemoteSpellEngine(port) {
    let next = 0;
    const pending = new Map();
    port.onmessage = ({ data }) => {
        const r = data;
        const p = pending.get(r.id);
        if (!p)
            return;
        pending.delete(r.id);
        if (r.ok)
            p.resolve(r.value);
        else
            p.reject(new Error(r.error));
    };
    const call = (req) => new Promise((resolve, reject) => {
        const id = next++;
        pending.set(id, { resolve: resolve, reject });
        port.postMessage({ ...req, id });
    });
    return {
        load: (lang) => call({ op: "load", lang }),
        check: (lang, words) => call({ op: "check", lang, words: [...words] }),
        suggest: (lang, word) => call({ op: "suggest", lang, word }),
    };
}
