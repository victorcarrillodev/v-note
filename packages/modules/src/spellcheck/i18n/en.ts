/** Spellcheck module texts (en). */
export const spellcheckEn = {
  spell: {
    menu: { label: "Spellcheck: {{word}}", none: "No suggestions", add: "Add to dictionary", ignore: "Ignore", ignoreAll: "Ignore all on this page" },
    panel: { close: "Close", open: "Review spelling on this page", title: "Spelling review", empty: "No spelling errors.", count_one: "{{count}} error", count_other: "{{count}} errors", next: "Next error", prev: "Previous error", goTo: "Go to error “{{word}}”" },
    settings: { title: "Spellcheck", enabled: "Turn on spellcheck", languages: "Spellcheck languages", atLeastOne: "At least one language must stay selected." },
    lang: { esMX: "Spanish (Mexico)", esES: "Spanish (Spain)", enUS: "English (US)", enGB: "English (UK)" },
    page: { label: "Spellcheck language on this page", global: "Use the global setting", es: "Spanish", en: "English", both: "Spanish and English" },
    dict: { title: "Personal dictionary", search: "Search word", empty: "Your dictionary has no words yet.", noMatch: "No word matches.", remove: "Remove “{{word}}”", import: "Import list (.txt)", export: "Export list (.txt)", count_one: "{{count}} word", count_other: "{{count}} words" },
  },
} as const;
