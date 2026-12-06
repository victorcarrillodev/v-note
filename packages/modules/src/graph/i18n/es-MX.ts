/** Textos del módulo graph (es-MX). */
export const graphEsMX = {
  graph: {
    legend: { title: "Tipos de elemento", page: "Página", subpage: "Subpágina", board: "Tablero", database: "Base de datos", trashed: "En la papelera" },
    title: "Grafo", filters: "Filtros del grafo", scope: "Alcance", local: "Página actual y vecinas", all: "Todo el espacio", depth: "Profundidad",
    kind: "Tipo", anyKind: "Todos", kinds: { note: "Notas", board: "Tableros", database: "Bases de datos" },
    hideOrphans: "Ocultar páginas sin enlaces", includeTrash: "Incluir papelera", zoom: "Zoom del grafo", zoomIn: "Acercar", zoomOut: "Alejar", fit: "Ajustar a pantalla",
    computing: "Calculando el grafo…", noLinks: "Aún no hay enlaces entre páginas. Escribe @ o [[ dentro de una página para enlazar otra y aparecerá aquí.",
    noMatches: "Ninguna página coincide con estos filtros.", canvas: "Grafo de páginas: {{nodes}} páginas y {{edges}} enlaces", nodeList: "Páginas del grafo",
    selection: "Página seleccionada", connections: "{{count}} conexión(es)", open: "Abrir página", inTrash: "(en la papelera)",
  },
} as const;
