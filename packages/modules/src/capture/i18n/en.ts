/** Capture module texts (en). */
export const captureEn = {
  capture: {
    title: "Quick capture", inboxTitle: "Inbox", noteLabel: "Quick note", destination: "It will be saved to the Inbox of “{{space}}”.",
    save: "Save to inbox", cancel: "Cancel", discard: "Discard draft", recovered: "Draft recovered: it was left unsaved last time.",
    saved: "Saved to the Inbox of “{{space}}”.", hint: "Ctrl+Enter saves; Esc closes and keeps the draft.",
    noWorkspaces: "Create a workspace to use quick capture.", chooseWorkspace: "Choose the workspace where quick notes will be saved (the previous one no longer exists).",
    useWorkspace: "Use {{name}} for quick capture", open: "Quick capture", isDefault: "Default for quick capture", makeDefault: "Use for quick capture",
    globalTitle: "Global capture shortcut", globalActive: "The global shortcut is active: it works even when the app is in the background.", globalOff: "No shortcut is assigned to quick capture.",
    globalUnavailable: "The global shortcut is not available on this system or another program is using it",
    globalHowTo: "Assign a shortcut in your system settings that runs this command; if the app is already open, it will open the capture:",
    globalFallback: "Meanwhile, capture remains available from the system tray and from inside the app.",
    triage: "Inbox note", moveTo: "Move to…", moveSearch: "Search destination page", moveRoot: "Move to top level", moveInto: "Move to {{title}}", toCard: "Convert to card", pickBoard: "Destination board", doToCard: "Create card", moved: "The note left the inbox.",
  },
  clipper: {
    title: "Clip from the browser", help: "Create a bookmark in your browser and paste this code as its address. Using it on a page copies the title, link and selection; then paste it here.",
    copy: "Copy bookmark code", copied: "Code copied.", done: "Clip copied: paste it into {{app}} quick capture.", codeLabel: "Bookmark code",
  },
} as const;
