# Spec 015: Plataforma, confiabilidad, estudio y flujo de desarrollo con IA

Requisitos en notación **EARS** (*Easy Approach to Requirements Syntax*):
- **Ubicuo:** «El sistema deberá…»
- **Por evento:** «Cuando <disparador>, el sistema deberá…»
- **Por estado:** «Mientras <estado>, el sistema deberá…»
- **Opcional:** «Donde <característica esté habilitada>, el sistema deberá…»
- **No deseado:** «Si <condición indeseada>, entonces el sistema deberá…»

## 1. Objetivo

Cerrar las incompatibilidades de plataforma detectadas en Windows y Linux. Después, sumar las funciones de confiabilidad y estudio que más aportan (historial, respaldo cifrado, diagnóstico, plantillas, índice, Anki y asistente opcional). Por último, institucionalizar con *skills* y *hooks* de Claude Code un flujo que garantice que cada parte creada con IA respete la arquitectura, la coherencia de UI, la i18n y las pruebas.

Origen: revisión del 2026-12-19 (arrastre de bloques en Windows, AltGr, runner nativo, ventana en Linux Wayland + NVIDIA) y recomendaciones de mejora aprobadas ese mismo día.

---

## 2. Requisitos funcionales

### A. Compatibilidad de plataforma
- **RF-1 AltGr:** Si la persona pulsa una combinación con AltGr (que Windows reporta como Ctrl+Alt), entonces el sistema deberá tratarla como escritura de un carácter y no como atajo.
- **RF-2 Runner en Windows:** Cuando se ejecute un bloque Rust o C++ en Windows, el sistema deberá lanzar el ejecutable compilado `main.exe`.
- **RF-3 Entorno del runner:** El sistema deberá pasar al proceso hijo las variables de sistema que necesitan las herramientas en Windows (`LOCALAPPDATA`, `APPDATA`, `PATHEXT`, `COMSPEC`, `PROGRAMFILES`, `WINDIR`, `SYSTEMDRIVE`, `PROGRAMDATA`) sin pasar variables personales.
- **RF-4 Abrir carpeta:** Cuando la persona pida abrir la carpeta de un espacio en Windows, el sistema deberá entregar al explorador una ruta con separadores `\`.
- **RF-5 Ventana en Linux:** Mientras la app corra en Linux sin `WEBKIT_DISABLE_DMABUF_RENDERER` definido, el sistema deberá desactivar el renderizador DMABUF de WebKitGTK para evitar ventanas en blanco.
- **RF-6 Estado de ventana:** Cuando la app se abra por primera vez, el sistema deberá mostrar la ventana principal maximizada. En aperturas posteriores deberá restaurar el tamaño, la posición y el estado de maximizado guardados.
- **RF-7 Reordenar bloques por punteros:** Cuando la persona arrastre el asa de un bloque, el sistema deberá moverlo con eventos de puntero, sin depender del arrastre HTML5, para que funcione igual en WebView2, WebKitGTK y navegador.
- **RF-8 Indicador de destino:** Mientras se arrastra un bloque, el sistema deberá mostrar una línea indicadora en la posición de destino.
- **RF-9 Cancelar arrastre:** Si la persona pulsa Escape o suelta fuera del editor durante el arrastre, entonces el sistema deberá cancelar el movimiento sin cambiar el documento.

### B. Confiabilidad
- **RF-10 Diagnóstico:** Cuando la persona abra «Ayuda → Informe del sistema», el sistema deberá mostrar SO, versión de la app, motor web, sesión gráfica (Wayland/X11) y banderas de renderizado, sin datos del usuario.
- **RF-11 Copiar informe:** Cuando la persona pulse «Copiar informe», el sistema deberá copiar el diagnóstico como texto plano al portapapeles.
- **RF-12 Instantáneas de página:** Cuando el contenido de una página cambie y hayan pasado al menos 10 minutos desde la última instantánea, el sistema deberá guardar una instantánea nueva de esa página.
- **RF-13 Retención:** El sistema deberá conservar como máximo 50 instantáneas por página y descartar primero las más antiguas.
- **RF-14 Panel de versiones:** Cuando la persona abra «Versiones» de una página, el sistema deberá listar sus instantáneas con fecha y permitir la vista previa de solo lectura.
- **RF-15 Restaurar versión:** Cuando la persona confirme «Restaurar», el sistema deberá guardar primero una instantánea del estado actual y después reemplazar el contenido por el de la versión elegida.
- **RF-16 Respaldo cifrado:** Donde el cifrado del respaldo esté habilitado, el sistema deberá cifrar cada archivo exportado con AES-GCM y una clave derivada de la contraseña con PBKDF2 (≥ 600 000 iteraciones, sal aleatoria por respaldo).
- **RF-17 Custodia de la contraseña:** El sistema deberá guardar la contraseña del respaldo solo en el llavero del sistema y nunca en archivos, registros ni respaldos.
- **RF-18 Contraseña incorrecta:** Si la contraseña no descifra un respaldo, entonces el sistema deberá avisar sin modificar ningún dato local.

### C. Estudio y uso diario
- **RF-19 Plantillas:** Cuando la persona cree una página desde plantilla, el sistema deberá ofrecer al menos «Apuntes de clase», «Método Cornell», «Resumen de paper» y «Ejercicio de algoritmos».
- **RF-20 Nota diaria:** Cuando la persona pulse el atajo de nota diaria, el sistema deberá abrir la página del día y crearla si no existe, con título en formato de fecha local.
- **RF-21 Índice lateral:** *Ya cubierto* por `editor/page/ui/TableOfContents.tsx` (sin trabajo en esta spec).
- **RF-22 Modo enfoque:** Cuando la persona active el modo enfoque, el sistema deberá ocultar barra lateral, cabeceras y paneles hasta que lo desactive o pulse Escape.
- **RF-23 Tarjetas desde texto:** *Ya cubierto* por `flashcards/domain/generate.ts` (`término :: definición`; sin trabajo en esta spec).
- **RF-24 Exportar a Anki:** Cuando la persona exporte un mazo a Anki, el sistema deberá generar un CSV compatible (frente, reverso, etiquetas) en la carpeta de descargas sin sobrescribir archivos.
- **RF-25 Asistente opcional:** Donde la persona haya configurado un proveedor de IA (local u otro con clave en el llavero), el sistema deberá ofrecer resumir una página, generar tarjetas y explicar un bloque de código.
- **RF-26 Privacidad del asistente:** Mientras no haya proveedor configurado, el sistema no deberá enviar contenido a ningún servicio externo ni mostrar acciones del asistente.

### D. Flujo de desarrollo con IA (Claude Code)
- **RF-27 Arquitectura al editar:** Cuando el agente edite un `.ts`/`.tsx` de `packages/` o `apps/`, el hook deberá correr las pruebas de arquitectura y devolverle el error si fallan.
- **RF-28 Paridad i18n:** Cuando el agente edite un archivo dentro de `i18n/`, el hook deberá verificar la paridad de claves es/en.
- **RF-29 Líneas base:** Si una edición hace crecer `architecture.legacy.json`, `coherence.baseline.json`, `looseValues.baseline.json` o `cssAllowlist.json`, entonces el hook deberá bloquearla.
- **RF-30 Cierre de tarea:** Cuando el agente vaya a terminar con archivos TS cambiados, el hook deberá correr `typecheck` y las pruebas relacionadas, y bloquear el cierre una vez si fallan.
- **RF-31 Contexto inicial:** Cuando empiece una sesión, el hook deberá mostrar los pendientes abiertos de `odd/backlog.md`.
- **RF-32 Skill de plataforma:** Cuando el agente toque `platform-*`, `src-tauri`, atajos o arrastre, deberá disponer de la skill `vnote-platform` con la lista de diferencias entre Windows, Linux y macOS.
- **RF-33 Skill de funcionalidad:** Cuando el agente empiece una funcionalidad nueva, deberá disponer de la skill `vnote-feature` con el flujo ODD (ficha, estructura del módulo, puertos y adaptadores, pruebas, cierre).
- **RF-34 Skill de i18n:** El sistema deberá incluir la skill `vnote-i18n` con las reglas de claves, paridad y registro de textos.
- **RF-35 Skill de verificación:** El sistema deberá incluir la skill `vnote-verify-desktop` con los pasos para construir, lanzar y comprobar la app de escritorio.

---

## 3. Requisitos no funcionales
- **RNF-1 Dependencias:** El sistema deberá usar solo WebCrypto, APIs de Tauri existentes y el plugin oficial `tauri-plugin-window-state` (única dependencia nueva, justificada en la ficha ODD).
- **RNF-2 Arquitectura:** `domain/` y `application/` deberán seguir libres de React, DOM y Tauri; todo lo de plataforma irá en puertos con adaptadores en `platform-tauri` y `platform-web`.
- **RNF-3 Coherencia UI:** Toda la UI deberá usar `@vnote/shared/design` (skill `vnote-ui`) sin ampliar líneas base.
- **RNF-4 i18n y accesibilidad:** Todos los textos nuevos deberán existir en `es-MX` y `en`, y todo deberá poder operarse por teclado.
- **RNF-5 Hooks rápidos:** Los hooks de edición deberán terminar en menos de 3 s en un equipo de desarrollo típico.
- **RNF-6 Privacidad:** Ningún diagnóstico, instantánea ni llamada del asistente deberá salir del equipo salvo al destino que configure la persona.

## 4. Fuera de alcance
- Firma de código de los instaladores (B-2).
- Colaboración en tiempo real.
- Formato `.apkg` binario de Anki (solo CSV en v1).
