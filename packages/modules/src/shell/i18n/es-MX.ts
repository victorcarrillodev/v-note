import { editorEsMX } from "@vnote/modules/editor";
import { paletteEsMX } from "@vnote/modules/palette";
import { graphEsMX } from "@vnote/modules/graph";
import { flashcardsReviewEsMX } from "@vnote/modules/flashcards";
import { unsplashEsMX } from "@vnote/modules/unsplash";
import { remindersEsMX } from "@vnote/modules/reminders";
import { planningEsMX } from "@vnote/modules/content";
import { assetsEsMX } from "@vnote/modules/content";
import { appEsMX } from "@vnote/shared/i18n";
import { importEsMX } from "@vnote/modules/import";
import { feedbackEsMX } from "@vnote/shared/feedback";
import { tagsEsMX } from "@vnote/modules/tags";
import { spellcheckEsMX } from "@vnote/modules/spellcheck";
import { weblinksEsMX } from "@vnote/modules/weblinks";
import { chartsEsMX } from "@vnote/modules/charts";
import { backupEsMX } from "@vnote/modules/backup";
import { workspacesEsMX } from "@vnote/modules/workspaces";
import { captureEsMX } from "@vnote/modules/capture";
import { pagesEsMX } from "@vnote/modules/content";
import { settingsEsMX } from "@vnote/modules/settings";
export const esMX = {
  ...appEsMX,
  ...editorEsMX,
  update: {
    available: "Hay una versión nueva disponible: {{version}}.",
    download: "Descargar",
    dismiss: "Cerrar aviso",
  },
  ...settingsEsMX,
  guide: {
    open: "Abrir la guía de bienvenida",
    workspaceName: "Guía de la app",
  },
  syncNotice: {
    activeWorkspaceDeleted: "El espacio activo fue eliminado en otro equipo; se cambió a otro espacio disponible.",
    activeWorkspaceDeletedEmpty: "El espacio activo fue eliminado en otro equipo y no quedan espacios disponibles.",
    dismiss: "Cerrar aviso",
  },
  ...unsplashEsMX,
  ...pagesEsMX,
  ...feedbackEsMX,
  ...planningEsMX,
  ...remindersEsMX,
  ...workspacesEsMX,
  dialog: { discardTitle: "¿Descartar los cambios?", discardBody: "Hay cambios sin guardar que se perderán.", discard: "Descartar cambios", keepEditing: "Seguir editando" },
  color: { open: "Abrir selector de color: {{label}}", hex: "Color en hexadecimal" },
  ...backupEsMX,
  ...tagsEsMX,
  ...spellcheckEsMX,
  ...weblinksEsMX,
  ...chartsEsMX,
  shortcuts: {
    title: "Atajos de teclado",
    action: "Acción",
    shortcut: "Atajo",
    change: "Cambiar atajo de {{action}}",
    press: "Pulsa la nueva combinación (Esc cancela)…",
    none: "Sin atajo",
    conflict: "«{{combo}}» ya lo usa «{{other}}». ¿Quién lo conserva?",
    useHere: "Usar aquí",
    keepOther: "Conservar el otro",
    reset: "Restablecer atajos",
    paletteOpen: "Abrir la paleta de comandos",
    searchOpen: "Buscar",
    pageNew: "Crear página",
    captureOpen: "Captura rápida",
    undo: "Deshacer",
    redo: "Rehacer",
    themeToggle: "Cambiar tema",
    cardsGenerate: "Generar tarjetas de repaso",
    sidebarToggle: "Mostrar u ocultar la barra lateral",
  },
  ...paletteEsMX,
  ...importEsMX,
  ...captureEsMX,
  ...graphEsMX,
  ...assetsEsMX,
} as const;
