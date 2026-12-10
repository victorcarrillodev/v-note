import { MemoryRollbackStore } from "./memoryRollbackStore";
import { runRollbackStoreContract } from "./rollbackStore.contract";

runRollbackStoreContract("MemoryRollbackStore", async () => new MemoryRollbackStore());
