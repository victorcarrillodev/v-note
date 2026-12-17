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
import { stickiesEsMX } from "@vnote/modules/stickies";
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
    openModal: "Ver pasos de bienvenida",
    workspaceName: "Guía de la app",
    personalWorkspaceName: "Mis apuntes",
  },
  welcomeModal: {
    title: "Primeros pasos en {{app}}",
    subtitle: "Recorrido rápido ({{current}} de {{total}})",
    stepBadge: "Paso {{current}} de {{total}}",
    prev: "Anterior",
    next: "Siguiente",
    skip: "Omitir",
    start: "Empezar",
    step1: {
      title: "Espacios, páginas y bloques",
      body: "Cada espacio es un cuaderno independiente. Ya creamos tu espacio personal «Mis apuntes» y este Espacio de Bienvenida para que explores sin miedo.",
      tip: "Consejo: cambia entre espacios desde el selector arriba a la izquierda.",
    },
    step2: {
      title: "Escritura ágil y atajos en texto",
      body: "Escribe «/» en cualquier línea para insertar bloques, «@» para enlazar páginas o «[[kbd:Ctrl+K]]» para anotar atajos de teclado como teclas físicas.",
      tip: "Consejo: pulsa Ctrl+K en cualquier momento para buscar o ejecutar comandos.",
    },
    step3: {
      title: "Estudio técnico y corrector",
      body: "Combina bloques de código ejecutable, diagramas Mermaid/UML, fórmulas LaTeX, tarjetas de repaso y un corrector ortográfico estilo Word para español e inglés.",
      tip: "Consejo: abre «Ortografía» en la barra superior para revisar toda la página.",
    },
    step4: {
      title: "Tus datos, bajo tu control",
      body: "Todo se guarda primero en tu dispositivo (SQLite local) y se sincroniza de forma incremental solo con el destino que elijas (Google Drive, GitHub o carpeta local).",
      tip: "Consejo: puedes conectar o cambiar tu respaldo cuando quieras desde Ajustes → Respaldo.",
    },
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
  ...stickiesEsMX,
} as const;
