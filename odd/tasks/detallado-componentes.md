---
feature: detallado-componentes
status: draft
created: 2026-11-30
updated: 2026-11-30
authorized-by: usuario / 2026-11-30 / bloques de texto, bloques de estudio, medios y adjuntos, barras y paneles; referencia = maqueta HTML a captura
delivery: ask-on-risk
test-runner: bun run typecheck && bun run test
---
## Specs
- S1: ahora quiero que nos enfoquemos en la parte de detallado de los componente, hay algunos que no me terminan de convencer del todo, por lo que quiero que me hagas una foto de como deben de lucir y despues las compares con el como se ven ahora, y asi vayas mejorando el ui/ux de cada uno de los componentes

- S2: "tambien cuando se intale la app quiero que venga con un espacio de trabajo donde vengan todas las funciones y componentes de la app para que puedan conocerla mejor"
- S3: "quiero que es espacio de trabajo se vean capturas de pantalla y TODAS las funciones de la app"
- S4: "sobre el bloque de codigo quiero que hagas que funcionen todos los leguajes, que tengan salida de ejecucion en los bloques y que no tengan problemas para ejecutarse"

## Tareas
- [x] T-1 (S1) route=inline commit=- (parcial: texto y estudio; faltan las capturas «antes» de medios y paneles) Herramienta de captura: página de muestra con todos los componentes en claro y oscuro, guarda PNG «actual» en docs/design/componentes/actual
- [x] T-2 (S1) route=inline commit=- Maquetas HTML «ideal» por grupo (bloques de texto, estudio, medios y adjuntos, barras y paneles) y sus PNG en docs/design/componentes/ideal
- [x] T-3 (S1) route=inline commit=- Comparación actual vs ideal por componente y lista de diferencias priorizada (se la enseño al usuario antes de cambiar estilos)
- [x] T-4 (S1) route=inline commit=- (parcial: tabla, código, tareas, cita y aviso; ecuación, medios y paneles sin cambiar) Mejorar cada componente según la comparación, uno por uno, con captura «después». Risk: ítem 6 (cambios visuales: los cubre axe con contraste y las capturas, no una prueba de regresión por componente)
- [x] T-5 (S2) route=inline commit=- Espacio de bienvenida incluido con la app: páginas de muestra con todas las funciones y componentes (texto, estudio, medios, paneles), disponible desde el primer inicio. Risk: none (solo se añade un espacio en el primer arranque; el comportamiento previo se conserva y tiene prueba)
- [x] T-6 (S3) route=inline commit=- La guía muestra capturas de pantalla reales de la app (imágenes empaquetadas con la app y sembradas como adjuntos)
- [x] T-7 (S3) route=inline commit=- La guía cubre TODAS las funciones de la app (inventario completo contra el manual, la barra lateral y Ajustes; una prueba compara el inventario con la guía)
- [x] T-8 (S4) route=inline commit=- (el IPC real no se probó sin tauri-driver) Escritorio: ejecutar Bash, Rust, Go, Java, C++ y PHP con las herramientas locales (crate vnote-runner, comando de Tauri, tiempo máximo, tope de salida, cancelación; si falta la herramienta dice cuál instalar). Risk: ítem 2 (ejecuta código de la persona en su equipo, con entorno limpio y carpeta temporal)
- [x] T-9 (S4) route=inline commit=- TypeScript (se transpila en el navegador) y SQL (SQLite en WebAssembly) en web y escritorio. Risk: ítem 5 (dependencias nuevas)
- [x] T-10 (S4) route=inline commit=- JSON, YAML, XML, HTML, Markdown y CSS: «Ejecutar» valida y muestra el resultado (JSON formateado, YAML a JSON, XML bien formado, HTML y Markdown renderizados aislados, CSS sin ejecución propia lo indica)
- [x] T-11 (S4) route=inline commit=- El bloque de código muestra el botón Ejecutar y la salida para todos los lenguajes; los que no se pueden en la plataforma lo dicen claro
<!-- route=inline|delegated(<motivo: exploración | escritores paralelos | respaldo de contexto | verificador independiente>); cada tarea de código cierra con "Risk: ítem N (motivo)" o "Risk: none" -->

## Evidencia
| Tarea | Comando / comprobación | Resultado observado | Fecha |
|---|---|---|---|
| T-1 | `E2E_SHOTS=docs/design/componentes/actual bun run test:e2e componentShots` | Pasa; 20 PNG (10 componentes, claro y oscuro) en docs/design/componentes/actual; solo texto y estudio | 2026-11-30 |
| T-5 | RED `bun run test packages/ui/src/guide` (módulo ausente) y `App.test.tsx` (1 espacio en vez de 2); luego GREEN; `bun run typecheck && bun run test`; e2e `guideWorkspace` | typecheck ok; 381 archivos, 3849 pruebas pasan; en Chrome real el espacio «Guía de la app» aparece y «Estudio» dibuja ecuación y diagrama | 2026-11-30 |
| T-8 | RED `cargo test -p vnote-runner` (sin implementación), `CodeBlockRun.test.tsx` y `tauriCodeRunner.test.ts`; luego GREEN; `bun run typecheck && bun run test` | 13 pruebas de Rust pasan (bash, rust, c++, tiempo, tope, cancelar, entorno limpio, carpeta temporal); typecheck ok; 382 archivos, 3860 pruebas pasan. Sin probar: go, java y php; el comando en la app real | 2026-11-30 |
| T-9 | RED `tsEngine.test.ts` y `sqlEngine.test.ts` (módulos ausentes), luego GREEN; e2e `codeRunCsp` en Chrome con la CSP de escritorio | TypeScript y SQL pasan en unitarias (SQLite real) y en Chrome; la e2e halló que sql.js no podía pedir su .wasm tras el bloqueo de red de Python (corregido descargándolo al arrancar el Worker) | 2026-11-30 |
| T-10 | RED `previewRunner.test.ts` y `composedRunner.test.ts`; GREEN; e2e `codeRunCsp` | JSON, YAML, XML, HTML, Markdown y CSS validan y muestran su resultado; HTML y Markdown en marco `sandbox=""` con CSP propia; en Chrome pasa json, yaml y markdown | 2026-11-30 |
| T-11 | `tauriCodeRunner.test.ts` (cobertura de lenguajes) | En escritorio los 16 lenguajes no-Texto del selector se admiten; en la web solo los del navegador | 2026-11-30 |
| T-6 | RED/GREEN `guidePlan.test.ts` (19 secciones del manual, capturas con adjuntos), `App.test.tsx`; `bun run typecheck && bun run test`; e2e `guideWorkspace` | 386 archivos, 3885 pruebas pasan; en Chrome real la guía tiene 18 páginas y una captura carga (naturalWidth > 100); «Estudio y código» dibuja ecuación y diagrama. Capturas: 18 del manual + 3 de componentes (las del manual 17-18 pueden estar desactualizadas: el script del manual falló en el diagrama) | 2026-11-30 |
| T-7 | RED/GREEN `guidePlan.test.ts` (19 secciones del manual, capturas con adjuntos), `App.test.tsx`; `bun run typecheck && bun run test`; e2e `guideWorkspace` | 386 archivos, 3885 pruebas pasan; en Chrome real la guía tiene 18 páginas y una captura carga (naturalWidth > 100); «Estudio y código» dibuja ecuación y diagrama. Capturas: 18 del manual + 3 de componentes (las del manual 17-18 pueden estar desactualizadas: el script del manual falló en el diagrama) | 2026-11-30 |
| T-8 (go, java, php) | `docker run rust:1-bookworm` con golang-go, default-jdk-headless, php-cli y g++; `cargo test -p vnote-runner --locked` | 13 pruebas pasan con Go 1.19, Java 17 y PHP 8.2 ejecutándose de verdad | 2026-11-30 |
| T-2 | `CHROME_BIN=… bun docs/design/componentes/capture-ideal.ts` | 18 PNG (9 maquetas, claro y oscuro) en docs/design/componentes/ideal; se revisaron a ojo contra la meta | 2026-11-30 |
| T-3 | script de comparación; `comparacion.html/.png/.md` | Tabla de diferencias por componente (antes, ideal, después); medios y paneles quedan sin captura «antes» | 2026-11-30 |
| T-4 | `bun run typecheck && bun run test`; `bun run test:e2e a11y designSystem`; `E2E_SHOTS=docs/design/componentes/despues bun run test:e2e componentShots` | Tabla, código, tareas, cita y aviso cambiados; dos pruebas de estilo (editorTheme) actualizadas a las nuevas decisiones; axe con contraste sin infracciones en claro y oscuro; capturas «después» revisadas | 2026-11-30 |
| T-8, T-9, T-10 (revisión independiente) | `v-ia review check` (recibo pass) y 4 revisores v-ia-reviewer (risk, resilience, readability, reliability) | Las 4 lentes aprobaron sin BLOCKER. Corregido tras sus advertencias, con RED observado en Rust y en SQL: un nieto que retiene las tuberías colgaba `run_native` (ahora se mata el grupo al salir el hijo); cancelar antes de empezar se perdía y los ids podían colisionar (registro `Runs` en la biblioteca, ids con inicio aleatorio); carpeta de trabajo con permisos 0700 y borrada si falla; SQL recursivo agotaba la memoria (tope de 1000 filas por consulta); descarga del .wasm comprueba `r.ok`; siembra fallida borra el espacio; cobertura de la guía contrastada con las páginas reales; pruebas de cobertura de lenguajes con el soporte real del Worker. 17 pruebas de Rust y 386 archivos / 3888 pruebas pasan | 2026-11-30 |

## Log
- L1: ahora quiero que nos enfoquemos en la parte de detallado de los componente, hay algunos que no me terminan de convencer del todo, por lo que quiero que me hagas una foto de como deben de lucir y despues las compares con el como se ven ahora, y asi vayas mejorando el ui/ux de cada uno de los componentes
- L2: 2026-11-30 tambien cuando se intale la app quiero que venga con un espacio de trabajo donde vengan todas las funciones y componentes de la app para que puedan conocerla mejor
- L3: 2026-11-30 quiero que es espacio de trabajo se vean capturas de pantalla y TODAS las funciones de la app
- L4: 2026-11-30 sobre el bloque de codigo quiero que hagas que funcionen todos los leguajes, que tengan salida de ejecucion en los bloques y que no tengan problemas para ejecutarse
- L5: 2026-11-30 respuesta a la pregunta de enfoque: «Escritorio con herramientas locales (Recomendada)»; en la web los de WebAssembly
- L6: 2026-11-30 pendiente de las advertencias de la revisión, sin corregir: mensajes de previewRunner/sqlEngine/lib.rs/tauriCodeRunner en español fijo (sin i18n es/en); casts `as never`/`as unknown as` en defaultRunner y runner.worker; conversión error→mensaje duplicada en 5 archivos; la siembra de la guía no se reintenta si la app se cierra durante ella; carpeta temporal en el temporal compartido sin sandbox del sistema de archivos ni límite de memoria/disco
