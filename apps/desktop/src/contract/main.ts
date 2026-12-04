import { invoke } from "@tauri-apps/api/core";
import { TauriAssetStore, TauriSqlStore } from "@vnote/platform-tauri";
import { runSqlStoreContract } from "@vnote/modules/content/contract/sqlStore";
import { runAssetStoreContract } from "@vnote/modules/content/contract/assetStore";
import { runAll } from "./vitestShim";

runSqlStoreContract("SQLite nativo (Tauri)", () => TauriSqlStore.open(invoke, ":memory:"));

runAssetStoreContract("carpeta nativa (Tauri)", async () => new TauriAssetStore(invoke, `/tmp/vnote-e2e-assets-${crypto.randomUUID()}`));

runAll().then((results) => {
  (window as unknown as { __contractResult: unknown }).__contractResult = results;
  document.getElementById("out")!.textContent = results.map((r) => `${r.ok ? "✓" : "✗"} ${r.name}${r.error ? " — " + r.error : ""}`).join("\n");
});
