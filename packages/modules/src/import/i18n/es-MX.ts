/** Textos de importación (es-MX). */
export const importEsMX = {
  import: {
    title: "Importar", intro: "Trae notas de otra herramienta. Todo se guarda en una página nueva; nunca se modifica lo que ya tienes.",
    source: "Origen", sources: { folder: "Carpeta de archivos Markdown", obsidian: "Bóveda de Obsidian (carpeta)", notion: "Exportación de Notion (ZIP de Markdown y CSV)" },
    zip: "Archivo ZIP", folder: "Carpeta", containerName: "Nombre de la página contenedora", defaultName: "Importación", start: "Importar", cancel: "Cancelar",
    reading: "Leyendo los archivos…", analyzing: "Analizando… {{done}} de {{total}}", saving: "Guardando… {{done}} de {{total}}", progress: "Progreso de la importación",
    cancelled: "Importación cancelada: no se guardó nada.", open: "Abrir lo importado",
    report: { title: "Informe de importación", imported: "Importado", approximated: "Aproximado", omitted: "Omitido", broken: "Enlaces rotos" },
  },
} as const;
