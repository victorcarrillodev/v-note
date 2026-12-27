// Anchos y orden de una fila de columnas (spec 018 §5): porcentajes con decimales que siempre suman 100; solo se redondean al mostrarlos.

export const MIN_COLUMN_WIDTH = 15;
export const MIN_COLUMNS = 2;
export const MAX_COLUMNS = 3;

const THIRD = 100 / 3;
/** Proporciones predefinidas, según cuántas columnas hay. */
export const COLUMN_RATIOS: Readonly<Record<number, readonly (readonly number[])[]>> = {
  2: [[50, 50], [THIRD, 2 * THIRD], [2 * THIRD, THIRD], [25, 75], [75, 25]],
  3: [[THIRD, THIRD, THIRD], [50, 25, 25], [25, 50, 25], [25, 25, 50]],
};

/** Los anchos guardados, si todos son válidos y suman 100; si no (documento viejo, cambió el número de columnas), partes iguales. */
export function columnWidths(stored: readonly unknown[]): number[] {
  const valid = stored.every((w): w is number => typeof w === "number" && w >= MIN_COLUMN_WIDTH - 0.01);
  if (valid && Math.abs(stored.reduce((a, b) => a + b, 0) - 100) < 0.5) return [...stored];
  return stored.map(() => 100 / stored.length);
}

/** `33 / 67`. */
export const ratioLabel = (widths: readonly number[]): string => widths.map((w) => Math.round(w)).join(" / ");

/**
 * Lleva a `left` el ancho de la columna `i` a costa de la siguiente; las demás no cambian. Con `tolerance`, se ajusta a una
 * proporción común que quede a esa distancia o menos.
 */
export function resizeColumns(widths: readonly number[], i: number, left: number, tolerance = 0): { widths: number[]; snapped: boolean } {
  const pair = widths[i]! + widths[i + 1]!, max = pair - MIN_COLUMN_WIDTH;
  const wanted = Math.min(max, Math.max(MIN_COLUMN_WIDTH, left));
  const common = widths.length === 2 ? [25, THIRD, 50, 2 * THIRD, 75] : [pair / 2, ...[25, THIRD, 50].flatMap((v) => [v, pair - v])];
  const near = common.filter((v) => v >= MIN_COLUMN_WIDTH && v <= max && Math.abs(v - wanted) <= tolerance)
    .sort((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted))[0];
  const snapped = tolerance > 0 && near !== undefined, next = snapped ? near : wanted;
  return { widths: widths.map((w, k) => (k === i ? next : k === i + 1 ? pair - next : w)), snapped };
}

export const maxColumnWidth = (count: number): number => 100 - MIN_COLUMN_WIDTH * (count - 1);

/** Fija el ancho de una columna; el resto se reparte en la proporción que tenía, sin bajar del mínimo. `null` si `value` no cabe. */
export function setColumnWidth(widths: readonly number[], i: number, value: number): number[] | null {
  if (!(value >= MIN_COLUMN_WIDTH && value <= maxColumnWidth(widths.length))) return null;
  const others = widths.filter((_, k) => k !== i), before = others.reduce((a, b) => a + b, 0), rest = 100 - value;
  const first = others.length === 1 ? rest : Math.min(rest - MIN_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, (others[0]! / before) * rest));
  const shared = [first, rest - first];
  return widths.map((_, k) => (k === i ? value : shared[k < i ? k : k - 1]!));
}

export function moveColumn<C>(columns: readonly C[], from: number, to: number): C[] {
  const rest = columns.filter((_, k) => k !== from);
  return [...rest.slice(0, to), columns[from]!, ...rest.slice(to)];
}

/** Quita la columna `i` (dada por sus bloques); lo que no está en blanco pasa al final de la anterior o, si era la primera, al inicio de la siguiente. */
export function removeColumn<B>(columns: readonly (readonly B[])[], i: number, isBlank: (block: B) => boolean): B[][] {
  const moved = columns[i]!.filter((b) => !isBlank(b));
  return columns.flatMap((c, k) => (k === i ? [] : [k === i - 1 ? [...c, ...moved] : i === 0 && k === 1 ? [...moved, ...c] : [...c]]));
}
