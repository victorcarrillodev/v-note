/** Textos del módulo graph (en). */
export const graphEn = {
  graph: {
    legend: { title: "Item types", page: "Page", subpage: "Subpage", board: "Board", database: "Database", trashed: "In trash" },
    title: "Graph", filters: "Graph filters", scope: "Scope", local: "Current page and neighbors", all: "Whole workspace", depth: "Depth",
    kind: "Type", anyKind: "All", kinds: { note: "Notes", board: "Boards", database: "Databases" },
    hideOrphans: "Hide pages without links", includeTrash: "Include trash", zoom: "Graph zoom", zoomIn: "Zoom in", zoomOut: "Zoom out", fit: "Fit to screen",
    computing: "Computing the graph…", noLinks: "There are no links between pages yet. Type @ or [[ inside a page to link another one and it will show up here.",
    noMatches: "No page matches these filters.", canvas: "Page graph: {{nodes}} pages and {{edges}} links", nodeList: "Graph pages",
    selection: "Selected page", connections: "{{count}} connection(s)", open: "Open page", inTrash: "(in the trash)",
  },
} as const;
