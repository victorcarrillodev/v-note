/** Textos del módulo de recordatorios. */
export const remindersEn = {
  reminders: {
    popupFailed: "The action could not be completed. Try again.",
    title: "Reminders", overdue: "Overdue", today: "Today", agenda: "Agenda", nothing: "You have no overdue reminders or tasks for today.",
    open: "Open {{title}}", openShort: "Open", markDone: "Mark {{title}} as done", done: "Done", snooze: "Snooze {{title}}", snoozeLabel: "Snooze…",
    snooze10: "10 minutes", snooze1h: "1 hour", snoozeTomorrow: "Until tomorrow", dismiss: "Dismiss {{title}}", dismissShort: "Dismiss", missed: "{{count}} earlier repetitions unattended",
    permissionDenied: "System notifications are blocked. Enable them in your system settings to get alerts; meanwhile, reminders will show up here as overdue.",
    dismissWarning: "Got it",
  },
} as const;
