// API pública del módulo spellcheck (corrector ortográfico y diccionario personal).
export * from "./domain/languages";
export * from "./domain/tokenize";
export * from "./domain/skip";
export * from "./domain/misspelled";
export * from "./domain/wordList";
export * from "./application/personalDictionary";
export * from "./application/checkText";
export * from "./ports/spellEngine";
export * from "./ports/personalDictionaryStore";
export * from "./application/reviewCache";
export * from "./domain/maskCode";
export * from "./i18n/es-MX";
export * from "./i18n/en";
export * from "./domain/spellSettings";
export * from "./application/spellPrefs";
export * from "./domain/pageChoice";
export * from "./application/spellSession";
