import type { ExportRuntime } from "@vnote/modules/shell/ui";
import type { FileSaver } from "@vnote/modules/charts";

type Invoke = (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;

/**
 * Exportar en escritorio: el HTML se guarda en Descargas (nunca sobrescribe) y se informa la ruta.
 * El PDF usa el diálogo de impresión del sistema («Guardar como PDF»): la impresión directa a archivo no funciona en WebKitGTK (spikes/RESULTS.md, T-023).
 */
export function tauriExportRuntime(invoke: Invoke): ExportRuntime {
  return {
    saveHtml: async (fileName, html) => (await invoke("export_save", { fileName, content: html })) as string,
    printHtml: async (html) => { await invoke("print_html", { html }); },
  };
}

/** Guarda las gráficas exportadas (PNG, SVG, CSV) en Descargas sin sobrescribir; el contenido viaja en base64. */
export function tauriChartSaver(invoke: Invoke): FileSaver {
  return {
    async save(fileName, data) {
      const bytes = new Uint8Array(await data.arrayBuffer());
      let bin = "";
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      await invoke("export_save_file", { fileName, base64: btoa(bin) });
    },
  };
}
