/** Textos de importación (en). */
export const importEn = {
  import: {
    title: "Import", intro: "Bring in notes from another tool. Everything is saved in a new page; existing content is never modified.",
    source: "Source", sources: { folder: "Folder of Markdown files", obsidian: "Obsidian vault (folder)", notion: "Notion export (Markdown and CSV ZIP)" },
    zip: "ZIP file", folder: "Folder", containerName: "Name of the container page", defaultName: "Import", start: "Import", cancel: "Cancel",
    reading: "Reading files…", analyzing: "Analyzing… {{done}} of {{total}}", saving: "Saving… {{done}} of {{total}}", progress: "Import progress",
    cancelled: "Import cancelled: nothing was saved.", open: "Open imported content",
    report: { title: "Import report", imported: "Imported", approximated: "Approximated", omitted: "Omitted", broken: "Broken links" },
  },
} as const;
