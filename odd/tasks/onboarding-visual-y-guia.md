# Tarea ODD: Mejora integral de bienvenida, tour Spotlight y guía interactiva

- **Clasificación:** Seguimiento
- **Objetivo:** Eliminar tecnicismos en el primer contacto, hacer la bienvenida visual e interactiva (diseño dividido con vista previa animada), reemplazar el modal bloqueante por un tour Spotlight por acción real, añadir botón de ayuda `?`, y enriquecer la guía con tarjetas animadas, retos y páginas de ejemplo en *Mis apuntes*.

## Alcance y cambios
1. **Primera pantalla (`packages/modules/src/settings/ui/identity/WelcomeScreen.tsx` + `WelcomePreview.tsx` + `settings/i18n/*`)**
   - Renderizado a pantalla completa sin barra lateral ni cabecera en `App.tsx` cuando no hay espacios.
   - Diseño en 2 columnas: izquierda simulación animada en bucle suave (*Escribe rápido, organiza sin esfuerzo*); derecha selector rápido de Tema (Claro/Oscuro) e Idioma (ES/EN), más 2 opciones principales (*Guardar solo en este equipo* y *Conectar con la nube*).
   - Sub-flujo *Conectar con la nube* con tarjetas claras (Google Drive recomendado, Dropbox, Carpeta en tu equipo) y bloque desplegable avanzado para GitHub.
2. **Tour Spotlight interactivo y ayuda (`packages/modules/src/guide/ui/SpotlightTour.tsx` + `AppHeader.tsx`)**
   - Tour de 4 pasos reales (`Espacio`, `Nueva página`, `Comando /`, `Búsqueda rápida`) con avance automático al realizar la acción y opción *Siguiente* / *Saltar*.
   - Botón de ayuda `?` en `AppHeader` para repetir el recorrido o abrir la guía.
3. **Guía mejorada y páginas de ejemplo (`packages/modules/src/guide/ui/*` + `PageArea.tsx` + `App.tsx`)**
   - Limpieza de sintaxis cruda (`[[kbd:...]]`) en `quickIntroPage.ts`.
   - `GuideInteractivePanel` para *Introducción rápida* (tarjetas animadas de Espacio/Página/Bloque, retos con micro-celebración y botón *Empezar en Mis apuntes*) y *Guía completa a detalle* (tarjetas con demos en bucle silencioso, vista ampliada, botón *Pruébalo aquí* y casos de uso).
   - Sembrado de 2 páginas de ejemplo (*Apuntes de ejemplo* y *Lista de pendientes*) en *Mis apuntes* en el primer inicio.
4. **Verificación**
   - Cumplimiento de `@vnote/shared/design` (`coherence.test.ts`) y fronteras de módulos (`architecture.test.ts`).
   - `bun run typecheck` y `bun run test`.
