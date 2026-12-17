import { editorEn } from "@vnote/modules/editor";
import { paletteEn } from "@vnote/modules/palette";
import { graphEn } from "@vnote/modules/graph";
import { flashcardsReviewEn } from "@vnote/modules/flashcards";
import { tagsEn } from "@vnote/modules/tags";
import { spellcheckEn } from "@vnote/modules/spellcheck";
import { weblinksEn } from "@vnote/modules/weblinks";
import { chartsEn } from "@vnote/modules/charts";
import { backupEn } from "@vnote/modules/backup";
import { workspacesEn } from "@vnote/modules/workspaces";
import { captureEn } from "@vnote/modules/capture";
import { pagesEn } from "@vnote/modules/content";
import { settingsEn } from "@vnote/modules/settings";
import { feedbackEn } from "@vnote/shared/feedback";
import { importEn } from "@vnote/modules/import";
import { appEn } from "@vnote/shared/i18n";
import { assetsEn } from "@vnote/modules/content";
import { planningEn } from "@vnote/modules/content";
import { remindersEn } from "@vnote/modules/reminders";
import { unsplashEn } from "@vnote/modules/unsplash";
import { stickiesEn } from "@vnote/modules/stickies";
import type { esMX } from "./es-MX";

type Widen<T> = { [K in keyof T]: T[K] extends string ? string : Widen<T[K]> };

export const en: Widen<typeof esMX> = {
  ...appEn,
  ...editorEn,
  update: {
    available: "A new version is available: {{version}}.",
    download: "Download",
    dismiss: "Dismiss",
  },
  ...settingsEn,
  guide: {
    open: "Open the welcome guide",
    openModal: "Show welcome steps",
    workspaceName: "App guide",
    personalWorkspaceName: "My notes",
  },
  welcomeModal: {
    title: "Getting started with {{app}}",
    subtitle: "Quick tour ({{current}} of {{total}})",
    stepBadge: "Step {{current}} of {{total}}",
    prev: "Previous",
    next: "Next",
    skip: "Skip",
    start: "Get started",
    step1: {
      title: "Workspaces, pages, and blocks",
      body: "Each workspace is an independent notebook. We already created your personal “My notes” workspace and this Welcome Workspace so you can explore safely.",
      tip: "Tip: switch workspaces from the top-left selector.",
    },
    step2: {
      title: "Fast writing and inline shortcuts",
      body: "Type “/” on any line to insert blocks, “@” to link pages, or “[[kbd:Ctrl+K]]” to document keyboard shortcuts as visual keycaps.",
      tip: "Tip: press Ctrl+K anytime to search pages or run commands.",
    },
    step3: {
      title: "Technical study and spellcheck",
      body: "Combine runnable code blocks, Mermaid/UML diagrams, LaTeX equations, flashcards, and a Word-style Spanish/English spellchecker.",
      tip: "Tip: open “Spelling” in the top bar to review the whole page.",
    },
    step4: {
      title: "Your data, under your control",
      body: "Everything is saved locally first (SQLite) and synced incrementally only to the destination you choose (Google Drive, GitHub, or a local folder).",
      tip: "Tip: you can connect or change your backup anytime in Settings → Backup.",
    },
  },
  syncNotice: {
    activeWorkspaceDeleted: "The active workspace was deleted on another device; switched to another available workspace.",
    activeWorkspaceDeletedEmpty: "The active workspace was deleted on another device and no workspaces remain.",
    dismiss: "Dismiss notice",
  },
  ...unsplashEn,
  ...pagesEn,
  ...feedbackEn,
  ...planningEn,
  ...remindersEn,
  ...workspacesEn,
  dialog: { discardTitle: "Discard changes?", discardBody: "There are unsaved changes that will be lost.", discard: "Discard changes", keepEditing: "Keep editing" },
  color: { open: "Open color picker: {{label}}", hex: "Hex color" },
  ...backupEn,
  ...tagsEn,
  ...spellcheckEn,
  ...weblinksEn,
  ...chartsEn,
  shortcuts: {
    title: "Keyboard shortcuts",
    action: "Action",
    shortcut: "Shortcut",
    change: "Change shortcut for {{action}}",
    press: "Press the new combination (Esc cancels)…",
    none: "No shortcut",
    conflict: "“{{combo}}” is already used by “{{other}}”. Who keeps it?",
    useHere: "Use here",
    keepOther: "Keep the other",
    reset: "Reset shortcuts",
    paletteOpen: "Open the command palette",
    searchOpen: "Search",
    pageNew: "New page",
    captureOpen: "Quick capture",
    undo: "Undo",
    redo: "Redo",
    themeToggle: "Toggle theme",
    cardsGenerate: "Generate review cards",
    sidebarToggle: "Show or hide the sidebar",
  },
  ...paletteEn,
  ...importEn,
  ...captureEn,
  ...graphEn,
  ...assetsEn,
  ...stickiesEn,
};
