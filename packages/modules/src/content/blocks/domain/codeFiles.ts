import { inlineToText, type Block } from "./types";

export type CodePart = { id: string; text: string; /** posición 1-based y total del archivo */ index: number; total: number; /** línea (1-based) donde empieza en el archivo completo */ startLine: number };
export type CodeFile = { name: string; /** lenguaje del primer fragmento; los demás lo heredan */ language: string; parts: CodePart[] };

const textOf = (b: Block): string => (Array.isArray(b.content) ? inlineToText(b.content) : "");
const fileNameOf = (b: Block): string => (typeof b.props.file === "string" ? b.props.file.trim() : "");
const languageOf = (b: Block): string => String(b.props.language ?? "text");

/** Todos los bloques en orden de lectura, hijos y columnas incluidos. */
function* allBlocks(blocks: Block[]): Generator<Block> {
  for (const b of blocks) { yield b; yield* allBlocks(b.children); }
}

/** Archivos formados por bloques `codeBlock` con la misma prop `file` en la página (en orden de aparición, hijos incluidos). Sin `file` = independiente. */
export function groupCodeFiles(blocks: Block[]): Map<string, CodeFile> {
  const files = new Map<string, CodeFile>();
  for (const b of allBlocks(blocks)) {
    const name = fileNameOf(b);
    if (b.type !== "codeBlock" || !name) continue;
    const f = files.get(name) ?? { name, language: languageOf(b), parts: [] };
    const prev = f.parts.at(-1);
    const startLine = prev ? prev.startLine + prev.text.split("\n").length : 1;
    f.parts.push({ id: b.id, text: textOf(b), index: f.parts.length + 1, total: 0, startLine });
    files.set(name, f);
  }
  for (const f of files.values()) for (const p of f.parts) p.total = f.parts.length;
  return files;
}

/** Archivo al que pertenece un bloque de código; uno independiente es un archivo sin nombre (`name: ""`) de un solo fragmento (RF-45). */
export function codeFileOf(blocks: Block[], blockId: string): CodeFile | undefined {
  for (const b of allBlocks(blocks)) {
    if (b.id !== blockId || b.type !== "codeBlock") continue;
    return groupCodeFiles(blocks).get(fileNameOf(b)) ?? { name: "", language: languageOf(b), parts: [{ id: b.id, text: textOf(b), index: 1, total: 1, startLine: 1 }] };
  }
  return undefined;
}

/** Texto del archivo completo: los fragmentos unidos con salto de línea. */
export const joinFile = (f: { parts: readonly { text: string }[] }): string => f.parts.map((p) => p.text).join("\n");

/**
 * Por qué no vale un nombre de archivo (RF-40), o `null` si vale. `current` es el nombre actual al renombrar.
 * No distingue mayúsculas: en Windows `Main.py` y `main.py` son el mismo archivo.
 */
export function fileNameError(name: string, names: Iterable<string>, current?: string): "empty" | "duplicate" | null {
  const wanted = name.trim();
  const own = current?.trim();
  if (!wanted) return "empty";
  const taken = [...names].some((n) => n.trim() !== own && n.trim().toLowerCase() === wanted.toLowerCase());
  return taken && wanted !== own ? "duplicate" : null;
}

/** Fragmento en edición: `id` del bloque, o `null` si todavía no existe en la página. */
export type CodeFragment = { id: string | null; text: string };

/**
 * Cómo dividir un texto con el cursor en `offset`: se borra `[from, to)` y se parte en `from`.
 * El límite entre fragmentos equivale a un salto de línea (`joinFile`): si hay uno junto al cursor, ese se vuelve el límite y el archivo no cambia;
 * a media línea no se borra nada y el límite añade el salto que la persona pidió.
 */
export function splitRange(text: string, offset: number): { from: number; to: number } {
  if (text[offset] === "\n") return { from: offset, to: offset + 1 };
  return { from: text[offset - 1] === "\n" ? offset - 1 : offset, to: offset };
}

/** Divide el fragmento `index` en el cursor. El bloque se queda con la primera mitad, salvo que esté vacía y la segunda no: entonces el nuevo es el vacío. */
export function splitFragment(fragments: readonly CodeFragment[], index: number, offset: number): CodeFragment[] {
  const f = fragments[index];
  if (!f) return [...fragments];
  const { from, to } = splitRange(f.text, offset);
  const [head, tail] = [f.text.slice(0, from), f.text.slice(to)];
  const newFirst = head === "" && tail !== "";
  return fragments.toSpliced(index, 1, { id: newFirst ? null : f.id, text: head }, { id: newFirst ? f.id : null, text: tail });
}

/** Une el fragmento `index` con el siguiente: el límite vuelve a ser un salto de línea. `null` si es el último. */
export function mergeWithNext(fragments: readonly CodeFragment[], index: number): CodeFragment[] | null {
  const a = fragments[index];
  const b = fragments[index + 1];
  return a && b ? fragments.toSpliced(index, 2, { id: a.id ?? b.id, text: joinFile({ parts: [a, b] }) }) : null;
}

/** Mueve el fragmento `from` a la posición final `to`. */
export function moveFragment(fragments: readonly CodeFragment[], from: number, to: number): CodeFragment[] {
  const f = fragments[from];
  return f ? fragments.toSpliced(from, 1).toSpliced(to, 0, f) : [...fragments];
}

/** Línea y columna (1-based) en el archivo completo de una posición dentro del fragmento `index`. */
export function positionInFile(fragments: readonly { text: string }[], index: number, offset: number): { line: number; column: number } {
  const lines = joinFile({ parts: [...fragments.slice(0, index), { text: fragments[index]?.text.slice(0, offset) ?? "" }] }).split("\n");
  return { line: lines.length, column: lines.at(-1)!.length + 1 };
}

/** ¿El archivo tiene el mismo contenido (nombre, lenguaje, fragmentos, orden y texto)? Para detectar cambios externos (RF-60). */
export function sameCodeFile(a: CodeFile | undefined, b: CodeFile | undefined): boolean {
  const key = (f: CodeFile | undefined) => JSON.stringify(f && [f.name, f.language, f.parts.map((p) => [p.id, p.text])]);
  return key(a) === key(b);
}

/**
 * Cambios mínimos para llevar a la página el resultado de editar un archivo. Todos los ids se refieren a la página ANTES de aplicar;
 * se aplican en este orden, en una sola transacción: `updates`, `inserts`, `removes` y `moves`.
 */
export type CodeFilePlan = {
  /** Fragmentos que cambian de texto, de archivo (al renombrarlo) o de lenguaje (al cambiarlo, o si el que queda primero no tenía el del archivo). */
  updates: { id: string; text?: string; file?: string; language?: string }[];
  /** Bloques `codeBlock` nuevos, seguidos, junto al bloque `anchor` (como hermanos); `anchor: null` = al final de la página. */
  inserts: { anchor: string | null; placement: "before" | "after"; props: { file: string; language: string }; texts: string[] }[];
  /** Bloques que se eliminan. Si tienen hijos, estos suben al lugar del bloque: no son parte del fragmento y no se borran. */
  removes: string[];
  /** Permutación: en el lugar que ocupaba `slot` queda el bloque `id` con sus props y su texto. Los hijos se quedan en el lugar, no viajan. */
  moves: { slot: string; id: string }[];
};

/** Lo que la persona hizo con un archivo en la vista, para aplicarlo a la página o guardarlo como borrador. */
export interface CodeFileChange {
  /** El archivo al abrir la vista o al recargar; para un archivo nuevo, `parts: []`. */
  readonly opened: CodeFile;
  /** Lista final de fragmentos. */
  readonly fragments: readonly CodeFragment[];
  /** Nombre y lenguaje finales; sin ellos, los de `opened`. */
  readonly name?: string;
  readonly language?: string;
}

/**
 * Cómo está ahora en la página un archivo abierto en la vista; sin fragmentos si ya no existe.
 * Los bloques se siguen por id: si el archivo se renombró en otro lugar, los fragmentos son los mismos con otro nombre.
 * Uno nuevo coincide con el que se haya creado fuera con su nombre, pero no con los fragmentos de `others` (los demás archivos abiertos en la vista):
 * si ahí se renombró uno, la página aún lo tiene con el nombre anterior, que ya puede ser de otro (RF-59).
 */
export function currentCodeFile(blocks: Block[], opened: CodeFile, others: readonly CodeFile[] = []): CodeFile {
  const named = groupCodeFiles(blocks).get(opened.name);
  const shares = (f: CodeFile) => f.parts.some((p) => named?.parts.some((n) => n.id === p.id));
  if (named && shares(opened)) return named;
  return opened.parts.map((p) => codeFileOf(blocks, p.id)).find(Boolean) ?? (named && !others.some(shares) ? named : { ...opened, parts: [] });
}

/**
 * Plan para aplicar a los bloques actuales lo que la persona cambió en la vista: la diferencia entre `opened` (el archivo al abrirla o al recargar)
 * y `fragments` (la lista final). Lo que hay entre fragmentos no se mueve, y lo que ella no cambió se queda como esté ahora en la página:
 * un fragmento editado, borrado, agregado o reordenado en otro lugar se respeta (RF-60). Si ambos cambiaron el texto del mismo fragmento, gana la vista;
 * si ella lo unió o lo borró, el bloque cambiado fuera se conserva; si el bloque que ella cambió ya no existe, su texto se inserta como fragmento nuevo en su lugar relativo.
 * `edited`: nombre y lenguaje finales; si difieren de los de `opened`, cambian en todos los fragmentos. `others`: como en `currentCodeFile`.
 */
export function planCodeFile(blocks: Block[], opened: CodeFile, fragments: readonly CodeFragment[], edited: { readonly name?: string | undefined; readonly language?: string | undefined } = {}, others: readonly CodeFile[] = []): CodeFilePlan {
  const onPage = new Map([...allBlocks(blocks)].filter((b) => b.type === "codeBlock").map((b) => [b.id, b]));
  const before = new Map(opened.parts.map((p) => [p.id, p.text]));
  const now = currentCodeFile(blocks, opened, others);
  const file = edited.name === undefined || edited.name === opened.name ? now.name : edited.name;
  const language = edited.language === undefined || edited.language === opened.language ? now.language : edited.language;

  const kept: string[] = []; // fragmentos que ya están en la página, en el orden de la vista
  const added: string[][] = [[]]; // added[k]: textos nuevos detrás del k-ésimo de `kept` (0 = antes del primero)
  const updates: CodeFilePlan["updates"] = [];
  for (const { id, text } of fragments) {
    const changed = id === null || before.get(id) !== text;
    const block = id === null ? undefined : onPage.get(id);
    if (block) {
      if (changed && textOf(block) !== text) updates.push({ id: block.id, text });
      kept.push(block.id);
      added.push([]);
    } else if (changed) added.at(-1)!.push(text);
  }
  // Unido o borrado en la vista. Si su texto cambió fuera, el bloque se queda para no perderlo.
  const removes = opened.parts.filter((p) => { const b = onPage.get(p.id); return b && !kept.includes(p.id) && textOf(b) === p.text; }).map((p) => p.id);

  const slots = [...onPage.keys()].filter((id) => kept.includes(id));
  const openedOrder = opened.parts.map((p) => p.id).filter((id) => kept.includes(id));
  const order = kept.some((id, k) => id !== openedOrder[k]) ? kept : slots; // sin reordenar en la vista, manda el orden de la página
  const slotOf = (id: string) => slots[order.indexOf(id)]!;

  const remaining = now.parts.map((p) => p.id).filter((id) => !removes.includes(id));
  const set = (id: string, props: { file?: string; language?: string }) => {
    const update = updates.find((u) => u.id === id);
    if (update) Object.assign(update, props);
    else updates.push({ id, ...props });
  };
  if (file !== now.name) for (const id of remaining) set(id, { file });
  // El primer fragmento define el lenguaje del archivo: si llega otro a ese lugar, debe llevarlo. Al cambiarlo, lo llevan todos.
  const first = remaining[0] && (order[slots.indexOf(remaining[0])] ?? remaining[0]);
  for (const id of language !== now.language ? new Set([first, ...remaining]) : [first]) {
    if (id && languageOf(onPage.get(id)!) !== language) set(id, { language });
  }

  const anchorAt = (k: number): Pick<CodeFilePlan["inserts"][number], "anchor" | "placement"> => {
    if (k === 0) return { anchor: kept[0] ? slotOf(kept[0]) : now.parts[0]?.id ?? null, placement: "before" };
    const slot = slotOf(kept[k - 1]!);
    const children = onPage.get(slot)!.children;
    // Si dentro de este hay más fragmentos del archivo, ponerlo detrás lo dejaría después de ellos: va como primer hijo.
    const nested = [...allBlocks(children)].some((b) => remaining.includes(b.id));
    return nested ? { anchor: children[0]!.id, placement: "before" } : { anchor: slot, placement: "after" };
  };
  return {
    updates,
    inserts: added.flatMap((texts, k) => (texts.length ? [{ ...anchorAt(k), props: { file, language }, texts }] : [])),
    removes,
    moves: slots.flatMap((slot, k) => (slot === order[k] ? [] : [{ slot, id: order[k]! }])),
  };
}
