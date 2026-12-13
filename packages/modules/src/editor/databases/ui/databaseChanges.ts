const listeners = new Set<() => void>();
/** Avisa que cambió algún dato de una base de datos (para que las gráficas ligadas se recalculen, RF-4.5). */
export const emitDatabaseChanged = (): void => listeners.forEach((l) => l());
export const onDatabaseChanged = (fn: () => void): (() => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
