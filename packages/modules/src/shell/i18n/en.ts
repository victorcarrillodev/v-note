import { editorEn } from "@vnote/modules/editor";
import { paletteEn } from "@vnote/modules/palette";
import { graphEn } from "@vnote/modules/graph";
import { flashcardsReviewEn } from "@vnote/modules/flashcards";
import { tagsEn } from "@vnote/modules/tags";
import { spellcheckEn } from "@vnote/modules/spellcheck";
import { weblinksEn } from "@vnote/modules/weblinks";
import { chartsEn } from "@vnote/modules/charts";
import { diagramsEn } from "@vnote/modules/diagrams";
import { backupEn } from "@vnote/modules/backup";
import { workspacesEn } from "@vnote/modules/workspaces";
import { captureEn } from "@vnote/modules/capture";
import { pagesEn } from "@vnote/modules/content";
import { historyEn } from "@vnote/modules/content";
import { settingsEn } from "@vnote/modules/settings";
import { feedbackEn } from "@vnote/shared/feedback";
import { importEn } from "@vnote/modules/import";
import { appEn } from "@vnote/shared/i18n";
import { assetsEn } from "@vnote/modules/content";
import { planningEn } from "@vnote/modules/content";
import { remindersEn } from "@vnote/modules/reminders";
import { unsplashEn } from "@vnote/modules/unsplash";
import { assistantEn } from "@vnote/modules/assistant";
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
    subtitle: "Interactive tour ({{current}} of {{total}})",
    stepBadge: "Step {{current}} of {{total}}",
    prev: "Previous",
    next: "Next",
    skip: "Skip",
    start: "Finish",
    actionDone: "Step completed!",
    tryIt: "Click the highlighted element or try it now",
    step1: {
      title: "1. Your Workspace",
      body: "Each Workspace is an independent notebook. We already created “My notes” for you. Click here at the top left to switch anytime.",
      tip: "Tip: try opening the workspace switcher now to continue.",
    },
    step2: {
      title: "2. Create a Page",
      body: "Inside each Workspace you organize notes into Pages. Click “+ New page” to create a blank sheet right away.",
      tip: "Tip: click “New page” to try it out.",
    },
    step3: {
      title: "3. Type / to insert blocks",
      body: "Every page is built with Blocks (headings, lists, code, diagrams, or study cards). Type “/” on an empty line to open the menu.",
      tip: "Tip: type / in the editor to see all options.",
    },
    step4: {
      title: "4. Find anything instantly",
      body: "Use Search or press Ctrl+K anytime to jump to any page, note, or command without leaving your keyboard.",
      tip: "Tip: click “Search” or press Ctrl+K to finish the tour.",
    },
  },
  help: {
    label: "Help",
    repeatTour: "Replay quick tour",
    openGuide: "Open interactive Guide",
  },
  guideInteractive: {
    conceptsTitle: "How it works in 3 ideas",
    conceptSpaceTitle: "Workspace",
    conceptSpaceDesc: "Your independent notebook (e.g. My notes, University).",
    conceptPageTitle: "Page",
    conceptPageDesc: "Each note sheet, organized as a tree inside the workspace.",
    conceptBlockTitle: "Block",
    conceptBlockDesc: "Every piece on the page: text, list, diagram, or code.",
    challengesTitle: "Quick challenges to start",
    challenge1: "Open the Workspace switcher at the top left",
    challenge2: "Try typing / on an empty line in the editor",
    challenge3: "Open quick search with Ctrl+K",
    celebrationTitle: "All set! You know the basics",
    celebrationBody: "Your personal “My notes” notebook already has starter examples ready for you.",
    goToPersonal: "Start in My notes",
    showcaseTitle: "Featured tools with live preview",
    showcaseTry: "Try it here",
    showcaseExpand: "Expand",
    showcaseClose: "Close",
    useCasesTitle: "Guides by use case",
    features: {
      board: {
        title: "Kanban Board",
        desc: "Organize tasks or assignments into columns (To do, Doing, Done).",
        useCase: "Organize a project or semester",
      },
      database: {
        title: "Databases",
        desc: "Tables with filters, tags, and dates for your courses or readings.",
        useCase: "Track courses and readings",
      },
      graph: {
        title: "Idea Graph",
        desc: "See how your notes connect to each other automatically.",
        useCase: "Connect study topics",
      },
      flashcards: {
        title: "Smart Review",
        desc: "Turn your notes into flashcards to remember key concepts better.",
        useCase: "Prepare for an exam with Review",
      },
    },
    starterNotes: {
      sampleTitle: "Sample notes",
      sampleIntro: "This is your first note in “My notes”. Feel free to edit it, add blocks by typing /, or delete it anytime.",
      sampleTip: "Tip: use headings, checklists, or diagrams to keep your study notes clear.",
      todoTitle: "To-do list",
      todo1: "Try typing / to add a new block",
      todo2: "Customize this page icon or cover",
      todo3: "Explore the App Guide whenever you want to discover more tools",
    },
  },
  syncNotice: {
    activeWorkspaceDeleted: "The active workspace was deleted on another device; switched to another available workspace.",
    activeWorkspaceDeletedEmpty: "The active workspace was deleted on another device and no workspaces remain.",
    dismiss: "Dismiss notice",
  },
  ...unsplashEn,
  ...assistantEn,
  ...pagesEn,
  ...historyEn,
  ...feedbackEn,
  ...planningEn,
  ...remindersEn,
  ...workspacesEn,
  dialog: { discardTitle: "Discard changes?", discardBody: "There are unsaved changes that will be lost.", discard: "Discard changes", keepEditing: "Keep editing" },
  color: { open: "Open color picker: {{label}}", hex: "Hex color", invalid: "Use #RRGGBB format" },
  ...backupEn,
  ...tagsEn,
  ...spellcheckEn,
  ...weblinksEn,
  ...chartsEn,
  ...diagramsEn,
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
    dailyOpen: "Open today's note",
    focusToggle: "Toggle focus mode",
  },
  ...paletteEn,
  ...importEn,
  ...captureEn,
  ...graphEn,
  ...assetsEn,
  ...stickiesEn,
  launcher: {
    subtitle: "Search, create, or pick up a recent page.",
    searchPlaceholder: "Search pages or commands…",
    quickActions: "Quick actions",
    newPage: "New page",
    newDatabase: "New database",
    newBoard: "New board",
    newSticky: "Sticky note",
    quickCapture: "Quick capture",
    recentTitle: "Recent",
    emptyTitle: "No pages yet",
    emptyHint: "Create your first page or use search to get started.",
    updated: {
      now: "Just now",
      minutes: "{{count}} min ago",
      hours: "{{count}} h ago",
      days: "{{count}} d ago",
    },
    shortcutsLabel: "Keyboard shortcuts",
    shortcutPalette: "Commands",
    shortcutSearch: "Search",
    shortcutNewPage: "New page",
    shortcutCapture: "Quick capture",
  },
};
