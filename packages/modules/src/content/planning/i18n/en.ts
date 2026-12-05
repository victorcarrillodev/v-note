/** Textos de planning (en). */
export const planningEn = {
  schedule: {
    title: "New scheduled task", titleLabel: "Title", date: "Date", start: "Start time", end: "End time", duration: "Duration", remind: "Reminder", repeat: "Repeat",
    pickTime: "Pick a time", minutes: "Minutes", pickDate: "Pick a date", pickStart: "Pick start time", pickEnd: "Pick end time", hours: "Hours",
    minutes_one: "{{count}} minute", minutes_other: "{{count}} minutes",
    remindOption: { none: "No reminder", at_start: "At start", "10m": "10 minutes before", "1h": "1 hour before", "1d": "1 day before" },
    invalidTime: "Enter a valid time, for example 09:30.", invalidDate: "Enter a valid date, for example 2026-03-05.",
    endBeforeStart: "The end time cannot be before the start.", zeroDuration: "The event cannot last zero minutes.",
    needTitle: "Enter a title to save.", cannotSave: "Cannot save:",
    pastReminder: "The reminder time has already passed. You can save it as overdue or change the time.", saveOverdue: "Save as overdue", changeTime: "Change the time",
    save: "Save", cancel: "Cancel", pastGroup: "Reminder in the past",
  },
} as const;
