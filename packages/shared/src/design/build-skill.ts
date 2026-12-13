import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildComponentMap } from "./skillMap";

writeFileSync(resolve(__dirname, "../../../../.claude/skills/vnote-ui/references/componentes.md"), buildComponentMap());
console.log("mapa de componentes actualizado");
