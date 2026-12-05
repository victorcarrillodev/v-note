/** Textos de planning (es-MX). */
export const planningEsMX = {
  schedule: {
    title: "Nueva tarea con horario", titleLabel: "Título", date: "Fecha", start: "Hora de inicio", end: "Hora de fin", duration: "Duración", remind: "Recordatorio", repeat: "Repetir",
    pickTime: "Elegir hora", minutes: "Minutos", pickDate: "Elegir fecha", pickStart: "Elegir hora de inicio", pickEnd: "Elegir hora de fin", hours: "Horas",
    minutes_one: "{{count}} minuto", minutes_other: "{{count}} minutos",
    remindOption: { none: "Sin recordatorio", at_start: "Al empezar", "10m": "10 minutos antes", "1h": "1 hora antes", "1d": "1 día antes" },
    invalidTime: "Escribe una hora válida, por ejemplo 09:30.", invalidDate: "Escribe una fecha válida, por ejemplo 2026-03-05.",
    endBeforeStart: "La hora de fin no puede ser anterior al inicio.", zeroDuration: "El evento no puede durar cero minutos.",
    needTitle: "Escribe un título para guardar.", cannotSave: "No se puede guardar:",
    pastReminder: "El recordatorio ya pasó. Puedes guardarla como vencida o cambiar la hora.", saveOverdue: "Guardar como vencida", changeTime: "Cambiar la hora",
    save: "Guardar", cancel: "Cancelar", pastGroup: "Recordatorio en el pasado",
  },
} as const;
