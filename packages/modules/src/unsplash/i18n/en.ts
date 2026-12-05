/** Textos de Unsplash (en). */
export const unsplashEn = {
  unsplash: { keyRegistered: "Key registered. Type another to replace it, or delete it.",
    tab: "Unsplash", settingsTitle: "Unsplash photos", enable: "Turn on Unsplash",
    explain: "When on, what you type to search photos and your access key are sent to Unsplash (api.unsplash.com), and thumbnails and the chosen photo are downloaded from images.unsplash.com. The content of your pages is never sent. With Unsplash off, no request leaves your device.",
    keyLabel: "Unsplash access key", keyHint: "It is kept in the system keychain.",
    keyHintWeb: "In the web version the key only lasts while the page is open: you need to type it again after reloading.",
    saveKey: "Save key", clearKey: "Delete key", keySaved: "Key saved", keyNotPersisted: "It could not be saved to the keychain: the key will only be used in this session.",
    keyCleared: "Key deleted", keyInvalid: "Enter the key without spaces.", getKey: "Get a key on the Unsplash developers page",
    needKey: "Enter your Unsplash access key to search photos.", needKeyAgain: "Unsplash did not accept the key. Enter it again.",
    searchLabel: "Search Unsplash", searchButton: "Search", noResults: "No photos for that search.", results: "Unsplash results",
    photoOf: "Photo by {{author}}", more: "More results", downloading: "Downloading the photo…", attribution: "Photos from Unsplash",
    errors: {
      offline: "There is no connection to Unsplash. Check your network and try again.",
      unauthorized: "Unsplash did not accept the access key.",
      rateLimited: "The Unsplash search limit was reached. Wait a while and try again.",
      server: "Unsplash did not respond as expected. Try again later.",
    },
  },
} as const;
