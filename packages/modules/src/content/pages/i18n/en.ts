/** Page options texts (en). */
export const pagesEn = {
  pageOptions: {
    open: "Page options", title: "Page options", close: "Close",
    sections: { typography: "Typography", spacing: "Spacing", header: "Header and cover", toc: "Table of contents", page: "Page" },
    header: {
      titleOverCover: "Title over the cover", description: "Description", tag: "Tag", tagText: "Tag text", tagTextHint: "Empty = workspace name",
      updated: "Update date", iconOverlap: "Icon over the edge", iconColor: "Icon box color", gradient: "Gradient under the text",
      changeCover: "Change cover…", adjustCover: "Cover settings…",
    },
    changed: "Page option changed", undo: "Undo",
    default: "Default",
    accent: {
      tabs: { vivid: "Vivid", pastel: "Pastel", gradient: "Gradients", mine: "Mine" },
      vivid: "Vivid", pastel: "Pastel", gradient: "Gradient", mine: "Custom color",
      noneSaved: "You have no custom colors yet. Create one and save it.", color1: "Color", color2: "Second color", gradientOn: "Gradient", save: "Save and use", remove: "Delete this color",
    },
    typography: { body: "Text font", headings: "Heading font" },
    spacing: {
      width: "Page width", widths: { narrow: "Narrow", normal: "Normal", wide: "Wide", full: "Full" },
      textSize: "Text size", textSizes: { small: "Small", normal: "Normal", large: "Large" },
      leading: "Line spacing", leadings: { compact: "Compact", normal: "Normal", relaxed: "Relaxed" },
    },
    toc: { floating: "Floating table of contents", levels: "Table of contents levels", levelOptions: { "1": "Up to H1", "2": "Up to H2", "3": "Up to H3" } },
    page: {
      lock: "Lock page", accent: "Accent color", stats: "Statistics", words: "Words", characters: "Characters", reading: "Reading time",
      readingMinutes: "{{count}} min", readingNone: "—", created: "Created", updated: "Modified",
      reset: "Reset style", resetDone: "Style reset", setDefault: "Use as default", defaultSaved: "Style saved as the default for new pages",
    },
  },
  sidebar: {
    newPage: "New page",
    newDatabase: "New database",
    newBoard: "New board",
    newSubpage: "New subpage",
    newSubpageIn: "New subpage in {{title}}",
    manageWorkspaces: "Manage workspaces",
    pages: "Pages",
    closeNotice: "Close notice",
    toggleSubpages: "Toggle subpages of {{title}}",
    empty: "No pages yet. Create the first one.",
  },
} as const;
