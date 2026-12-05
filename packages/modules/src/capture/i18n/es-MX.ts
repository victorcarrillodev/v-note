/** Textos del módulo de captura (es-MX). */
export const captureEsMX = {
  capture: {
    title: "Captura rápida", inboxTitle: "Bandeja de entrada", noteLabel: "Nota rápida", destination: "Se guardará en la Bandeja de entrada de «{{space}}».",
    save: "Guardar en la bandeja", cancel: "Cancelar", discard: "Descartar borrador", recovered: "Borrador recuperado: quedó sin guardar la última vez.",
    saved: "Guardada en la Bandeja de entrada de «{{space}}».", hint: "Ctrl+Enter guarda; Esc cierra y conserva el borrador.",
    noWorkspaces: "Crea un espacio de trabajo para poder usar la captura rápida.", chooseWorkspace: "Elige el espacio donde se guardarán las notas rápidas (el anterior ya no existe).",
    useWorkspace: "Usar {{name}} para la captura rápida", open: "Captura rápida", isDefault: "Predeterminado para captura rápida", makeDefault: "Usar para captura rápida",
    globalTitle: "Atajo global de captura", globalActive: "El atajo global está activo: funciona aunque la aplicación esté en segundo plano.", globalOff: "No hay un atajo asignado a la captura rápida.",
    globalUnavailable: "El atajo global no está disponible en este sistema o lo usa otro programa",
    globalHowTo: "Asigna un atajo en la configuración de tu sistema que ejecute esta orden; si la aplicación ya está abierta, abrirá la captura:",
    globalFallback: "Mientras tanto, la captura sigue disponible desde la bandeja del sistema y desde dentro de la aplicación.",
    triage: "Nota de la bandeja", moveTo: "Mover a…", moveSearch: "Buscar página de destino", moveRoot: "Mover al nivel principal", moveInto: "Mover a {{title}}", toCard: "Convertir en tarjeta", pickBoard: "Tablero de destino", doToCard: "Crear tarjeta", moved: "La nota salió de la bandeja.",
  },
  clipper: {
    title: "Recortar desde el navegador", help: "Crea un marcador en tu navegador y pega este código como su dirección. Al usarlo sobre una página copia el título, el enlace y lo seleccionado; luego pégalo aquí.",
    copy: "Copiar código del marcador", copied: "Código copiado.", done: "Recorte copiado: pégalo en la captura rápida de {{app}}.", codeLabel: "Código del marcador",
  },
} as const;
