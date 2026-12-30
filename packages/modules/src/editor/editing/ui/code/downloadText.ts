const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

/** Limpia caracteres prohibidos y nombres reservados de NTFS para descargas seguras en Windows. */
export function safeDownloadName(name: string): string {
  const cleaned = name.replace(/[\\/:*?"<>|]/g, "_").replace(/[. ]+$/, "").trim() || "archivo.txt";
  return WINDOWS_RESERVED.test(cleaned) ? `_${cleaned}` : cleaned;
}

/** Descarga un texto como archivo (compatible con WebView2 en Windows y WebKitGTK en Linux). */
export function downloadText(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = safeDownloadName(name);
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Diferido: revocar síncronamente corta la descarga en WebView2.
  setTimeout(() => URL.revokeObjectURL?.(url), 1000);
}
