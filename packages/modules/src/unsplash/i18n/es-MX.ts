/** Textos de Unsplash (es-MX). */
export const unsplashEsMX = {
  unsplash: { keyRegistered: "Clave registrada. Escribe otra para reemplazarla o bórrala.",
    tab: "Unsplash", settingsTitle: "Fotos de Unsplash", enable: "Activar Unsplash",
    explain: "Al activarlo, lo que escribas al buscar fotos y tu clave de acceso se envían a Unsplash (api.unsplash.com), y las miniaturas y la foto elegida se descargan de images.unsplash.com. El contenido de tus páginas nunca se envía. Con Unsplash apagado no sale ninguna petición.",
    keyLabel: "Clave de acceso de Unsplash", keyHint: "Se guarda en el llavero del sistema.",
    keyHintWeb: "En la versión web la clave solo vive mientras la página está abierta: al recargarla hay que escribirla otra vez.",
    saveKey: "Guardar clave", clearKey: "Borrar clave", keySaved: "Clave guardada", keyNotPersisted: "No se pudo guardar en el llavero: la clave solo se usará en esta sesión.",
    keyCleared: "Clave borrada", keyInvalid: "Escribe la clave sin espacios.", getKey: "Obtener una clave en la página de desarrolladores de Unsplash",
    needKey: "Escribe tu clave de acceso de Unsplash para buscar fotos.", needKeyAgain: "Unsplash no aceptó la clave. Escríbela de nuevo.",
    searchLabel: "Buscar en Unsplash", searchButton: "Buscar", noResults: "No hay fotos para esa búsqueda.", results: "Resultados de Unsplash",
    photoOf: "Foto de {{author}}", more: "Más resultados", downloading: "Descargando la foto…", attribution: "Fotos de Unsplash",
    errors: {
      offline: "No hay conexión con Unsplash. Revisa tu red e inténtalo de nuevo.",
      unauthorized: "Unsplash no aceptó la clave de acceso.",
      rateLimited: "Se alcanzó el límite de búsquedas de Unsplash. Espera un rato e inténtalo de nuevo.",
      server: "Unsplash no respondió como se esperaba. Inténtalo más tarde.",
    },
  },
} as const;
