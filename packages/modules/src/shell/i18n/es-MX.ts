import { editorEsMX } from "@vnote/modules/editor";
import { paletteEsMX } from "@vnote/modules/palette";
import { graphEsMX } from "@vnote/modules/graph";
import { flashcardsReviewEsMX } from "@vnote/modules/flashcards";
import { unsplashEsMX } from "@vnote/modules/unsplash";
import { assistantEsMX } from "@vnote/modules/assistant";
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
import { diagramsEsMX } from "@vnote/modules/diagrams";
import { backupEsMX } from "@vnote/modules/backup";
import { workspacesEsMX } from "@vnote/modules/workspaces";
import { captureEsMX } from "@vnote/modules/capture";
import { pagesEsMX } from "@vnote/modules/content";
import { historyEsMX } from "@vnote/modules/content";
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
    subtitle: "Recorrido interactivo ({{current}} de {{total}})",
    stepBadge: "Paso {{current}} de {{total}}",
    prev: "Anterior",
    next: "Siguiente",
    skip: "Omitir",
    start: "Empezar",
    actionDone: "¡Paso completado!",
    tryIt: "Haz clic en el elemento resaltado o pruébalo ahora",
    step1: {
      title: "1. Tu Espacio de trabajo",
      body: "Cada Espacio es un cuaderno independiente. Ya creamos «Mis apuntes» para ti. Haz clic aquí arriba para cambiar entre tus espacios cuando quieras.",
      tip: "Consejo: prueba abrir el selector de espacios ahora para avanzar.",
    },
    step2: {
      title: "2. Crea una Página",
      body: "Dentro de cada Espacio organizas tus apuntes en Páginas. Pulsa «+ Nueva página» para crear una hoja en blanco al instante.",
      tip: "Consejo: haz clic en «Nueva página» para probarlo.",
    },
    step3: {
      title: "3. Escribe / para insertar bloques",
      body: "Cada página se construye con Bloques (títulos, listas, código, diagramas o tarjetas). Escribe «/» en una línea vacía para abrir el menú.",
      tip: "Consejo: escribe / en el editor para ver todas las opciones.",
    },
    step4: {
      title: "4. Encuentra todo al instante",
      body: "Usa el buscador o pulsa Ctrl+K en cualquier momento para saltar a cualquier página, apunte o comando sin soltar el teclado.",
      tip: "Consejo: haz clic en «Buscar» o pulsa Ctrl+K para completar el recorrido.",
    },
  },
  help: {
    label: "Ayuda",
    repeatTour: "Repetir recorrido rápido",
    openGuide: "Abrir Guía interactiva",
  },
  guideInteractive: {
    conceptsTitle: "Cómo funciona en 3 ideas",
    conceptSpaceTitle: "Espacio",
    conceptSpaceDesc: "Tu libreta independiente (ej. Mis apuntes, Universidad).",
    conceptPageTitle: "Página",
    conceptPageDesc: "Cada hoja de apuntes, organizada en árbol dentro del espacio.",
    conceptBlockTitle: "Bloque",
    conceptBlockDesc: "Cada elemento de la página: texto, lista, diagrama o código.",
    challengesTitle: "Retos rápidos para empezar",
    challenge1: "Explora el selector de Espacios arriba a la izquierda",
    challenge2: "Prueba escribir / en una línea vacía del editor",
    challenge3: "Abre el buscador rápido con Ctrl+K",
    celebrationTitle: "¡Listo! Ya dominas lo básico",
    celebrationBody: "Tu cuaderno personal «Mis apuntes» ya tiene ejemplos listos para que empieces.",
    goToPersonal: "Empezar en Mis apuntes",
    showcaseTitle: "Funciones destacadas con vista previa",
    showcaseTry: "Pruébalo aquí",
    showcaseExpand: "Ampliar",
    showcaseClose: "Cerrar",
    useCasesTitle: "Guías por casos de uso",
    features: {
      board: {
        title: "Tablero Kanban",
        desc: "Organiza tareas o entregas por columnas (Por hacer, En progreso, Listo).",
        useCase: "Organizar un proyecto o semestre",
      },
      database: {
        title: "Bases de datos",
        desc: "Tablas con filtros, etiquetas y fechas para tus materias o lecturas.",
        useCase: "Control de materias y lecturas",
      },
      graph: {
        title: "Grafo de ideas",
        desc: "Visualiza cómo se conectan tus apuntes entre sí automáticamente.",
        useCase: "Conectar temas de estudio",
      },
      flashcards: {
        title: "Repaso inteligente",
        desc: "Convierte tus notas en tarjetas de estudio para memorizar mejor.",
        useCase: "Preparar un examen con Repaso",
      },
    },
    starterNotes: {
      sampleTitle: "Apuntes de ejemplo",
      sampleIntro: "Esta es tu primera nota en «Mis apuntes». Puedes editarla, agregar bloques escribiendo / o borrarla cuando quieras.",
      sampleTip: "Tip: usa títulos, listas de verificación o diagramas para estudiar más claro.",
      todoTitle: "Lista de pendientes",
      todo1: "Probar escribir / para agregar un bloque nuevo",
      todo2: "Personalizar el ícono o portada de esta página",
      todo3: "Explorar la Guía de la app si quieres ver más funciones",
    },
  },
  syncNotice: {
    activeWorkspaceDeleted: "El espacio activo fue eliminado en otro equipo; se cambió a otro espacio disponible.",
    activeWorkspaceDeletedEmpty: "El espacio activo fue eliminado en otro equipo y no quedan espacios disponibles.",
    dismiss: "Cerrar aviso",
  },
  ...unsplashEsMX,
  ...assistantEsMX,
  ...pagesEsMX,
  ...historyEsMX,
  ...feedbackEsMX,
  ...planningEsMX,
  ...remindersEsMX,
  ...workspacesEsMX,
  dialog: { discardTitle: "¿Descartar los cambios?", discardBody: "Hay cambios sin guardar que se perderán.", discard: "Descartar cambios", keepEditing: "Seguir editando" },
  color: { open: "Abrir selector de color: {{label}}", hex: "Color en hexadecimal", invalid: "Usa formato #RRGGBB" },
  ...backupEsMX,
  ...tagsEsMX,
  ...spellcheckEsMX,
  ...weblinksEsMX,
  ...chartsEsMX,
  ...diagramsEsMX,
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
    dailyOpen: "Abrir la nota del día",
    focusToggle: "Activar o desactivar el modo enfoque",
  },
  ...paletteEsMX,
  ...importEsMX,
  ...captureEsMX,
  ...graphEsMX,
  ...assetsEsMX,
  ...stickiesEsMX,
  launcher: {
    subtitle: "Busca, crea o retoma una página reciente.",
    searchPlaceholder: "Buscar páginas o comandos…",
    quickActions: "Acciones rápidas",
    newPage: "Nueva página",
    newDatabase: "Nueva base de datos",
    newBoard: "Nuevo tablero",
    newSticky: "Sticky note",
    quickCapture: "Captura rápida",
    recentTitle: "Recientes",
    emptyTitle: "Todavía no hay páginas",
    emptyHint: "Crea tu primera página o usa el buscador para empezar.",
    updated: {
      now: "Ahora mismo",
      minutes: "Hace {{count}} min",
      hours: "Hace {{count}} h",
      days: "Hace {{count}} d",
    },
    shortcutsLabel: "Atajos rápidos",
    shortcutPalette: "Comandos",
    shortcutSearch: "Buscar",
    shortcutNewPage: "Nueva página",
    shortcutCapture: "Captura rápida",
  },
} as const;
