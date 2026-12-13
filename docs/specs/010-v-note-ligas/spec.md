# Spec 010 — Ligas con varias vistas (estilo Notion)

## 1. Objetivo
Una liga web puede mostrarse de cuatro formas y cambiarse de una a otra sin perder la URL: **texto**, **mención**, **tarjeta (marcador)** y **embed**.

## 2. Formas
| Forma | Nivel | Contenido |
|-------|-------|-----------|
| Texto (actual) | en línea | Enlace de BlockNote con texto editable |
| Mención | en línea | Chip con icono (inicial o favicon) y título; el título se puede renombrar |
| Tarjeta | bloque | Imagen, título, descripción y host. Reemplaza al bloque `linkCard` actual (los existentes se migran sin pérdida) |
| Embed | bloque | iframe aislado (`sandbox`), solo sitios de una lista permitida (YouTube, Vimeo, Google Maps, Figma, Loom…); si no está permitido se ofrece la tarjeta |

## 3. Requisitos
- RF-1 Al pegar una URL sola aparece un menú «Pegar como: URL · Mención · Tarjeta · Embed»; Esc o seguir escribiendo deja el texto.
- RF-2 Sobre cualquier liga (texto, mención, tarjeta, embed) un menú flotante permite cambiar de forma, copiar, abrir y quitar la liga. Cambiar de forma conserva la URL y el título editado.
- RF-3 Menú «/»: «Liga», «Tarjeta de liga», «Embed».
- RF-4 Tarjeta y mención sin metadatos muestran host y URL; nunca quedan vacías ni rotas.
- RF-5 **Metadatos opt-in:** ajuste global «Obtener vista previa de ligas» apagado por defecto. Apagado no se hace ninguna petición; el título/descripción/imagen se escriben a mano. Encendido se lee solo la URL pegada, una vez, y el resultado se guarda en el bloque (no se repite).
- RF-6 La lectura de metadatos solo admite `https`, rechaza hosts locales/privados (anti-SSRF), tiene tiempo y tamaño máximos y sigue un número limitado de redirecciones. Si falla, se usa el modo manual.
- RF-7 Las imágenes de vista previa se guardan en el almacén de adjuntos del espacio (no se enlazan en caliente), de modo que la página funciona sin internet y se respalda con el espacio.
- RF-8 Solo `http(s)` se acepta como URL (`safeHttpUrl`); los textos de metadatos se muestran como texto, nunca como HTML.
- RF-9 Exportar (HTML/Markdown) y respaldo: texto → `[t](url)`; mención → igual; tarjeta → enlace con título y descripción; embed → enlace.
- RF-10 Accesibilidad: todo operable con teclado, nombres accesibles iguales al texto visible, contraste AA, `iframe` con `title`.
- RF-11 i18n es/en. Embed requiere `frame-src` en la CSP solo para la lista permitida.

## 4. Fuera de alcance
Mención de páginas internas (ya existe, `mention`), vista previa de archivos locales, actualizar metadatos en segundo plano, proxys de terceros.

## 5. Decisiones
| Tema | Decisión |
|------|----------|
| Metadatos | Opt-in en ajustes (cumple «no contactar servicios no configurados») |
| Formas | Texto, mención, tarjeta, embed |
| Cambio de forma | Menú al pegar + menú flotante sobre la liga |
| Embed | Lista permitida cerrada, `sandbox`, sin cookies de terceros por defecto |

## 6. Criterios de finalización
Pruebas de dominio y de UI para cada RF; axe sin graves; e2e en Chrome (pegar, cambiar de forma, persistir); `typecheck`, `test` y `architecture.test.ts` en verde.
