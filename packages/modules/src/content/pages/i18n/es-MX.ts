/** Textos de las opciones de página (es-MX). */
export const pagesEsMX = {
  pageOptions: {
    open: "Opciones de la página", title: "Opciones de la página", close: "Cerrar",
    sections: { typography: "Tipografía", spacing: "Espaciado", header: "Cabecera y portada", toc: "Índice", page: "Página" },
    header: {
      titleOverCover: "Título sobre la portada", description: "Descripción", tag: "Etiqueta", tagText: "Texto de la etiqueta", tagTextHint: "Vacío = nombre del espacio",
      updated: "Fecha de actualización", iconOverlap: "Ícono sobre el borde", iconColor: "Color del cuadro del ícono", gradient: "Degradado bajo el texto",
      changeCover: "Cambiar portada…", adjustCover: "Ajustes de la portada…",
    },
    changed: "Opción de la página cambiada", undo: "Deshacer",
    default: "Predeterminado",
    accent: {
      tabs: { vivid: "Vivos", pastel: "Pastel", gradient: "Degradados", mine: "Míos" },
      vivid: "Vivo", pastel: "Pastel", gradient: "Degradado", mine: "Color propio",
      noneSaved: "Aún no tienes colores propios. Crea uno y guárdalo.", color1: "Color", color2: "Segundo color", gradientOn: "Degradado", save: "Guardar y usar", remove: "Eliminar este color",
    },
    typography: { body: "Fuente del texto", headings: "Fuente de los títulos" },
    spacing: {
      width: "Ancho de la página", widths: { narrow: "Estrecho", normal: "Normal", wide: "Amplio", full: "Completo" },
      textSize: "Tamaño del texto", textSizes: { small: "Pequeño", normal: "Normal", large: "Grande" },
      leading: "Interlineado", leadings: { compact: "Compacto", normal: "Normal", relaxed: "Amplio" },
    },
    toc: { floating: "Índice flotante", levels: "Niveles del índice", levelOptions: { "1": "Hasta H1", "2": "Hasta H2", "3": "Hasta H3" } },
    page: {
      lock: "Bloquear página", accent: "Color de acento", stats: "Estadísticas", words: "Palabras", characters: "Caracteres", reading: "Tiempo de lectura",
      readingMinutes: "{{count}} min", readingNone: "—", created: "Creada", updated: "Modificada",
      reset: "Restablecer estilo", resetDone: "Estilo restablecido", setDefault: "Usar como predeterminado", defaultSaved: "Estilo guardado como predeterminado de las páginas nuevas",
    },
  },
  sidebar: {
    newPage: "Nueva página",
    newDatabase: "Nueva base de datos",
    newBoard: "Nuevo tablero",
    newSubpage: "Nueva subpágina",
    newSubpageIn: "Nueva subpágina en {{title}}",
    manageWorkspaces: "Gestionar espacios",
    pages: "Páginas",
    closeNotice: "Cerrar aviso",
    toggleSubpages: "Alternar subpáginas de {{title}}",
    empty: "Aún no hay páginas. Crea la primera.",
  },
} as const;
