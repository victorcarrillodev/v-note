/** Textos del módulo de corrector ortográfico (es-MX). */
export const spellcheckEsMX = {
  spell: {
    menu: { label: "Corrector ortográfico: {{word}}", none: "Sin sugerencias", add: "Agregar al diccionario", ignore: "Ignorar", ignoreAll: "Ignorar todas en la página" },
    panel: { close: "Cerrar", open: "Revisar la ortografía de la página", title: "Revisión ortográfica", empty: "No hay errores ortográficos.", count_one: "{{count}} error", count_other: "{{count}} errores", next: "Siguiente error", prev: "Error anterior", goTo: "Ir al error «{{word}}»" },
    settings: { title: "Corrector ortográfico", enabled: "Activar el corrector ortográfico", languages: "Idiomas de corrección", atLeastOne: "Debe quedar al menos un idioma." },
    lang: { esMX: "Español (México)", esES: "Español (España)", enUS: "Inglés (EE. UU.)", enGB: "Inglés (Reino Unido)" },
    page: { label: "Idioma del corrector en esta página", global: "Usar el ajuste global", es: "Español", en: "Inglés", both: "Español e inglés" },
    dict: { title: "Diccionario personal", search: "Buscar palabra", empty: "Aún no hay palabras en tu diccionario.", noMatch: "Ninguna palabra coincide.", remove: "Quitar «{{word}}»", import: "Importar lista (.txt)", export: "Exportar lista (.txt)", count_one: "{{count}} palabra", count_other: "{{count}} palabras" },
  },
} as const;
