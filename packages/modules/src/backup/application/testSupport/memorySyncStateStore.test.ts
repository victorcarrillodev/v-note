import { MemorySyncStateStore } from "./memorySyncStateStore";
import { runSyncStateStoreContract } from "./syncStateStore.contract";

runSyncStateStoreContract("MemorySyncStateStore", async () => new MemorySyncStateStore());
