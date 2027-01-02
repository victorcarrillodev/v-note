# Spec 021 — Versión móvil (Android)

Requisitos en notación **EARS**. Estado: **aprobada (2027-01-01), fase 0 en curso**.

## 1. Objetivo

Entregar v-note para **Android (teléfono y tableta)** con **paridad funcional** con el escritorio, sobre Tauri 2 mobile, reutilizando los mismos módulos y sincronizando mediante el destino de respaldo ya configurado.

Esta spec levanta la exclusión «Aplicación móvil» de la spec 001 §8, solo para Android.

## 2. Alcance y exclusiones

Paridad significa: toda función de escritorio existe en Android, con interacción táctil, salvo las exclusiones por plataforma:

| Función de escritorio | En Android |
|---|---|
| Bandeja, ventanas auxiliares, estado de ventana, instancia única | No aplica |
| Atajo global de captura | Se sustituye por «Compartir → v-note» y acceso directo del ícono (RF-18, RF-19) |
| Ejecución de lenguajes nativos (`vnote-runner`) | Fuera: solo JS y Python (Workers); el resto se muestra y edita sin ejecutar |
| Destino de respaldo «Carpeta local» | Fuera en v1 |
| AnkiConnect | Fuera: exportación `.apkg`/CSV compartida (spec 020) |
| Servidor MCP local | Fuera (spec 020 RF-24: solo escritorio) |
| Ollama en `127.0.0.1` | Fuera; los proveedores remotos del asistente sí |

Fuera de alcance: iOS, PWA, publicación en Google Play, widgets, lápiz/escritura a mano, sincronización en segundo plano con la app cerrada.

## 3. Requisitos funcionales

### §1. Aplicación y datos locales
- **RF-1** El sistema deberá distribuirse como APK firmado para Android 10 (API 29) o superior, `arm64-v8a` (y `x86_64` para emulador).
- **RF-2** El sistema deberá guardar los espacios en SQLite nativo en el almacenamiento privado de la app, con el mismo esquema y migraciones que el escritorio, y funcionar sin conexión.
- **RF-3** El sistema deberá guardar credenciales y contraseñas de cifrado únicamente protegidas por Android Keystore.
- **RF-4** Si el Keystore no está disponible o la clave se invalida, entonces el sistema deberá pedir reconectar sin perder notas.
- **RF-5** Cuando la app pase a segundo plano, el sistema deberá persistir los cambios pendientes antes de que Android pueda terminar el proceso.
- **RF-6** El sistema no deberá incluir los datos del espacio en el respaldo automático de Android (`allowBackup=false`).

### §2. Interfaz adaptable y táctil
- **RF-7** Mientras el ancho sea menor de 600 dp, el sistema deberá usar una columna, con barra lateral como cajón y paneles (`SidePanel`) y diálogos a pantalla completa.
- **RF-8** Mientras el ancho esté entre 600 y 1 039 dp, el sistema deberá usar el diseño estrecho (barra lateral superpuesta); desde 1 040 dp, el diseño de escritorio.
- **RF-9** El sistema deberá ofrecer objetivos táctiles de al menos 48 dp y ninguna acción accesible solo por hover, clic derecho o teclado.
- **RF-10** Cuando la persona mantenga presionado un bloque, página, fila o forma, el sistema deberá abrir su menú contextual.
- **RF-11** Cuando aparezca el teclado virtual, el sistema deberá mantener visible el cursor y mostrar una barra de formato sobre el teclado (formato, insertar bloque, sangría, mover, deshacer).
- **RF-12** Cuando la persona use «Atrás» de Android, el sistema deberá cerrar en orden menú/diálogo, panel, cajón y página anterior; solo en la raíz saldrá de la app.
- **RF-13** El sistema deberá respetar áreas seguras, rotación, tema claro/oscuro del sistema y tamaño de fuente del sistema.

### §3. Paridad de funciones
- **RF-14** El sistema deberá permitir editar en táctil todos los tipos de bloque, incluidos columnas (apiladas en teléfono, sin alterar el documento), tablas y bases de datos (desplazamiento horizontal).
- **RF-15** El sistema deberá permitir editar diagramas, mapas, lienzo y notas adhesivas con: arrastre con un dedo, desplazamiento y zoom con dos, selección múltiple explícita y deshacer visible.
- **RF-16** El sistema deberá permitir reordenar bloques, páginas, filas y tarjetas de tablero arrastrando desde un asa táctil, sin conflicto con el desplazamiento.
- **RF-17** El sistema deberá conservar búsqueda, grafo, etiquetas, tareas, agenda, repaso de tarjetas, plantillas, versiones, papelera, importar, exportar (vía hoja de compartir/selector del sistema) y ajustes, en es-MX y en.

### §4. Integración con Android
- **RF-18** Cuando la persona comparta texto, enlace, imagen o PDF hacia v-note, el sistema deberá abrir la captura rápida con el contenido y guardar solo al confirmar.
- **RF-19** El sistema deberá ofrecer el acceso directo «Captura rápida» en el ícono de la app.
- **RF-20** Cuando venza un recordatorio con la app cerrada, el sistema deberá notificar (notificación programada) y abrir la tarea al tocarla; el permiso se pedirá al crear el primer recordatorio y, si se niega, se avisará.
- **RF-21** Cuando la persona adjunte un archivo, el sistema deberá usar el selector del sistema, incluidas cámara y galería.

### §5. Sincronización
- **RF-22** El sistema deberá conectar Google Drive, Dropbox y GitHub desde Android con OAuth PKCE por navegador del sistema y retorno por enlace de app, sin puertos loopback ni secretos embebidos.
- **RF-23** Cuando sea el primer arranque, el sistema deberá ofrecer «Traer mis notas» desde un destino o «Empezar de cero».
- **RF-24** El sistema deberá usar el mismo formato de respaldo, cifrado y combinación que el escritorio, sin copias duplicadas.
- **RF-25** Cuando la app se abra, vuelva a primer plano o pase a segundo plano, el sistema deberá sincronizar; si no hay red, deberá dejarlo pendiente sin bloquear.
- **RF-26** Mientras la red sea medida, el sistema deberá permitir posponer la descarga de adjuntos según un ajuste («Solo con Wi-Fi», activado por defecto).
- **RF-27** Si el proceso termina durante una sincronización, entonces el sistema no deberá dejar el espacio ni el destino en estado parcial.

## 4. Requisitos no funcionales
- **RNF-1** Un solo `ui/` por módulo; sin ramas por SO en `packages/modules` (se usan puertos, capacidades y ancho/tipo de puntero). Pruebas de arquitectura y coherencia en verde sin crecer líneas base.
- **RNF-2** El escritorio y la web no cambian de comportamiento.
- **RNF-3** En un equipo de gama media (6 GB): arranque en frío ≤ 3 s y escritura sin retraso perceptible en una página de 500 bloques.
- **RNF-4** APK ≤ 80 MB por ABI.
- **RNF-5** Accesibilidad: TalkBack en navegación y edición básica; contraste AA.
- **RNF-6** Permisos mínimos: red, notificaciones y cámara (solo al usarla).

## 5. Dependencias y riesgos
| Riesgo | Mitigación |
|---|---|
| La sincronización puede perder datos | **Bloqueante:** cerrar spec 019 antes de la fase 3 |
| BlockNote en WebView Android (teclado, selección, IME) | Prueba de concepto en fase 0; si falla, se replantea el alcance |
| Google restringe loopback y esquemas propios en clientes Android | Prueba de concepto de OAuth en fase 0 |
| `keyring` no cubre Android | Plugin Kotlin propio sobre Keystore |
| Paridad completa es muy grande | Entrega por fases, cada una instalable y usable |

## 6. Criterios de finalización
Cada RF con evidencia en emulador y al menos un teléfono y una tableta reales; ida y vuelta escritorio ↔ Android por los tres destinos sin pérdida ni conflictos falsos; `typecheck` y `test` en verde.
