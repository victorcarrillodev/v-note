# Especificación 007 — Sincronización entre equipos, respaldos y restauración

> **Estado:** implementada (ver informe-cierre.md; pendiente solo T-083 verificación manual en dos equipos reales) · **Séptima parte de v-note** (specs 001 MVP, 002 interfaz, 003 diagramas, 004 pulido de diagramas y mapas, 005 estilo de páginas, 006 temas).
> **Alcance de este documento:** el QUÉ y el POR QUÉ. No define detalles de implementación ni archivos concretos: eso va en el plan técnico (`plan.md`).
> **Relación con otras specs y documentos:**
> - Evoluciona el respaldo unificado unidireccional actual a un sistema de **sincronización bidireccional + respaldo + restauración** sobre el mismo destino elegido por la persona usuaria.
> - **Actualiza D-6 de la spec 006 y RF-10.2 de la spec 002** (así como la regla de ajustes en `docs/backup-format.md`): las preferencias portables de la aplicación (tema, acento, idioma, tipografía, densidad, preferencias del editor y activación de Unsplash) pasan a sincronizarse entre equipos. Las credenciales, tokens, configuración del destino y estado de ventana siguen siendo estrictamente locales.
> - Respeta los principios de la Constitución: **SQLite local es la fuente de verdad**, funcionamiento completo sin internet, escrituras atómicas, papelera antes del borrado definitivo, y ninguna operación destructiva sobrescribe datos sin confirmación explícita.
> **Notación:** los criterios usan EARS en español (*Cuando… el sistema deberá…*, *Mientras…*, *Si… entonces…*, *Donde…*).

---

## 1. Contexto y objetivo

### Contexto
Hoy v-note cuenta con un sistema de respaldo unificado que exporta todos los espacios de trabajo y archivos de forma determinista e incremental hacia un destino elegido (Google Drive, GitHub, Dropbox o carpeta local), además de una restauración manual. Sin embargo, el flujo actual es **unidireccional** (solo sube cambios desde un equipo):

1. Si una persona instala v-note en un segundo equipo y conecta la misma cuenta de Google Drive o GitHub, la aplicación no detecta automáticamente si ya existe información respaldada ni ofrece traerla antes de empezar a sincronizar.
2. Los cambios hechos en documentos, bases de datos, etiquetas, tareas o ajustes en el Equipo A no se descargan ni se reflejan automáticamente en el Equipo B.
3. Si ambos equipos editan sin conexión o de forma concurrente, no existe un protocolo de detección de cambios remotos, resolución de conflictos sin pérdida ni propagación segura de borrados (lápidas).

### Objetivo
Permitir que una persona use v-note en **dos o más equipos** conectados a la misma cuenta o destino de respaldo unificado, de modo que:
- Al conectar un equipo nuevo o no sincronizado, detecte los datos existentes en la cuenta y pregunte cómo proceder sin sobrescribir nada a ciegas.
- Cualquier cambio en documentos, estructura, información o preferencias portables hecho en un equipo se sincronice y se refleje en los demás equipos de forma automática y segura.
- La sincronización conviva con respaldos confiables, restauración a puntos anteriores (donde el proveedor lo soporte), paquetes manuales locales y puntos de seguridad (rollback) ante restauraciones destructivas.

### Por qué
- Quien estudia o trabaja suele alternar entre al menos dos equipos (por ejemplo, laptop y escritorio) y espera continuidad sin pasos manuales repetitivos.
- Mantener la propiedad de los datos en el destino elegido por la persona (Drive, GitHub, Dropbox o carpeta local) conserva la filosofía *local-first* y sin servidores propios ni telemetría.
- Proteger contra pérdida de datos ante conflictos, borrados offline y errores de red es indispensable para confiar apuntes de largo plazo a la aplicación.

### Decisiones ya tomadas (con la persona responsable del producto)

| ID | Decisión |
|---|---|
| D-1 | **Destinos soportados:** todos los destinos unificados soportados por la app (**Google Drive, GitHub, Dropbox y carpeta local**) operan sobre el mismo protocolo lógico de sincronización bidireccional. |
| D-2 | **Conexión inicial en equipo no sincronizado:** al conectar un destino que ya contiene datos de la app, siempre se muestra un diálogo con el resumen del respaldo remoto (espacios, páginas, última fecha). Si hay datos locales, ofrece **3 opciones**: *«Traer de la nube (reemplaza lo local)»*, *«Fusionar ambos»* o *«Subir lo local (sobrescribe la nube)»*. Si el equipo está vacío o recién instalado, ofrece *«Traer de la nube»* como acción principal (o empezar de cero). |
| D-3 | **Resolución de conflictos sin pérdida:** en páginas y notas se conserva la versión más reciente como principal y la otra se guarda como **copia de conflicto visible** (p. ej. `Título (conflicto - Equipo B, fecha)`) con aviso a la persona usuaria. En preferencias y metadatos escalares gana el cambio más reciente (*Last-Write-Wins*, LWW). |
| D-4 | **Frecuencia y detección de cambios remotos:** sincronización automática en eventos clave (al abrir la app, al recuperar foco de ventana, tras pausas al editar y mediante sondeo periódico ligero cuando la app está activa) más botón manual *«Sincronizar ahora»*. Si llega un cambio remoto en la página que se está editando activamente, no interrumpe ni sobrescribe el cursor: se aplica al terminar/guardar o crea copia de conflicto si ambos lados cambiaron. |
| D-5 | **Alcance de datos y ajustes sincronizados:** se sincronizan todos los documentos, espacios, bases de datos, etiquetas, notas de adjuntos, tareas/recordatorios, papelera, adjuntos, estilos predeterminados y **preferencias portables** (tema, acento, idioma, tipografía, densidad, preferencias del editor y activación de Unsplash). Quedan **estrictamente locales**: credenciales/tokens OAuth, configuración del destino de respaldo, rutas locales de disco y estado de ventana/sesión (posición, pestaña abierta, caché). |
| D-6 | **Borrados y papelera entre equipos:** la papelera y los borrados definitivos (de páginas y espacios) se propagan mediante **lápidas (tombstones)** con fecha/versión para evitar que un equipo desactualizado «resucite» elementos borrados. Si un equipo editó offline una página que otro equipo borró, **gana la conservación**: la edición se preserva como copia/conflicto y no se pierde. |
| D-7 | **Relación sincronización / respaldos / restauración:** un único destino unificado sirve tanto para sincronización continua como para respaldo. Además: (1) antes de cualquier restauración destructiva se guarda un **punto de seguridad local automático (rollback)**, (2) en proveedores con historial (como GitHub y donde el proveedor lo soporte) se puede restaurar a un **punto anterior en el tiempo**, y (3) se puede **exportar e importar un paquete de respaldo manual (snapshot)** local en cualquier momento sin desconectar la cuenta. |
| D-8 | **Errores, offline y versiones distintas:** degradación segura sin bloquear el trabajo local. Sin internet acumula cambios y reintenta con *backoff* exponencial; token expirado o cuota llena pausa sync con acción directa; archivo individual dañado se omite con aviso sin dañar SQLite; un `formatVersion` remoto superior al soportado pausa sync y pide actualizar la app sin sobrescribir el remoto; adjuntos mayores al límite del proveedor se omiten con aviso claro y se sincroniza el resto. |
| D-9 | **Fuera de alcance explícito:** edición colaborativa simultánea en tiempo real entre varias personas, cifrado de extremo a extremo (E2EE) propio, múltiples destinos/cuentas sincronizados simultáneamente, sincronización P2P por red local y sincronización selectiva por espacio. |

---

## 2. Usuarios

- **Persona usuaria multi-equipo:** usa v-note en dos o más dispositivos (p. ej. PC de escritorio en casa y laptop portátil, o escritorio + web) con la misma cuenta personal de Google Drive, GitHub, Dropbox o carpeta sincronizada; espera que sus apuntes, bases de datos y preferencias estén al día sin perder trabajo aunque edite sin internet.

---

## 3. Historias de usuario

- **HU-1.** Como persona usuaria que instala v-note en una segunda máquina y conecta su cuenta de Google Drive o GitHub, quiero que la app detecte que ya hay información mía respaldada y me pregunte si quiero traerla (o fusionarla si ya creé notas aquí), para no perder nada ni sobrescribir mi respaldo por accidente.
- **HU-2.** Como persona usuaria, quiero que cuando cree, edite o reorganice páginas, bloques, diagramas, bases de datos, etiquetas o tareas en un equipo, el otro equipo reciba y refleje esos cambios automáticamente, para retomar mi estudio donde lo dejé.
- **HU-3.** Como persona usuaria, quiero que cuando cambie mis preferencias portables (tema, idioma, tipografía, densidad, preferencias del editor), el otro equipo adopte esos ajustes automáticamente sin afectar mis credenciales ni el tamaño de mi ventana.
- **HU-4.** Como persona usuaria que edita sin internet en un equipo mientras ya había cambios en el otro, quiero que al reconectar nunca se borre silenciosamente ninguno de los dos trabajos y que pueda ver claramente la copia de conflicto si ambos editamos la misma página.
- **HU-5.** Como persona usuaria, quiero que si envío una página a la papelera o elimino un espacio en un equipo, ese borrado se refleje en el otro y no reaparezca días después cuando reconecte una laptop que estuvo apagada.
- **HU-6.** Como persona usuaria, quiero poder restaurar toda mi aplicación desde la nube, volver a un punto anterior en el tiempo cuando el proveedor conserve historial, o guardar/cargar un paquete de respaldo manual en disco, teniendo siempre un punto de seguridad local por si necesito revertir.
- **HU-7.** Como persona usuaria, quiero ver de un vistazo el estado de sincronización y recibir avisos claros con acciones concretas cuando falle la red, expire mi sesión, se llene la cuota o un equipo tenga una versión más nueva de la app.

---

## 4. Requisitos funcionales

### RF-1 Destinos y protocolo unificado de sincronización

- **RF-1.1** El sistema deberá soportar sincronización bidireccional sobre los cuatro destinos unificados actuales: **Google Drive**, **GitHub**, **Dropbox** y **carpeta local** (D-1).
- **RF-1.2** El sistema deberá mantener **SQLite local como única fuente de verdad**: todas las operaciones de lectura y escritura de la interfaz operarán sobre la base local y funcionarán sin conexión a internet.
- **RF-1.3** El sistema deberá identificar cada instalación con un **identificador de dispositivo** persistente y un **nombre legible del equipo** (editable en Ajustes) para etiquetar copias de conflicto y trazas de sincronización.
- **RF-1.4** El sistema deberá serializar el estado sincronizado de forma **determinista e incremental**, subiendo y descargando únicamente los archivos que cambiaron desde la última sincronización exitosa y actualizando *in-place* sin generar archivos duplicados.
- **RF-1.5** El sistema deberá conservar en el estado remoto un **manifiesto de sincronización** con versión de formato (`formatVersion`), revisión/marca de actualización, hashes por archivo y registro de lápidas (tombstones), de modo que cualquier equipo pueda determinar en una sola lectura ligera si existen cambios remotos.

### RF-2 Conexión inicial y detección de datos remotos

- **RF-2.1** Cuando la persona conecte un destino de sincronización (por primera vez o al cambiar de cuenta/destino), el sistema deberá inspeccionar el destino **antes** de subir o modificar ningún archivo remoto.
- **RF-2.2** Si el destino ya contiene datos válidos de v-note, entonces el sistema deberá mostrar un diálogo de **datos existentes detectados** con un resumen legible: número de espacios, número de páginas, fecha de la última actualización remota y proveedor/ubicación (D-2).
- **RF-2.3** Si el destino contiene datos válidos y la instalación local está vacía o solo contiene el estado inicial sin editar por la persona, entonces el sistema deberá ofrecer **«Traer datos de mi cuenta»** como acción principal y **«Empezar desde cero (mantener vacío y no sobrescribir aún)»** como acción secundaria, sin sobrescribir la nube automáticamente (D-2).
- **RF-2.4** Si el destino contiene datos válidos y la instalación local ya tiene contenido creado por la persona, entonces el sistema deberá ofrecer explícitamente tres opciones (D-2):
  1. **Traer de la nube (reemplazar lo local):** guarda primero un punto de seguridad local (RF-7.2) y reemplaza el estado local con el remoto.
  2. **Fusionar ambos:** combina espacios, páginas y datos locales y remotos; si un mismo identificador existe en ambos lados con contenido distinto, resuelve sin pérdida conforme a RF-5.
  3. **Subir lo local (sobrescribir la nube):** requiere confirmación explícita adicional indicando que reemplazará el respaldo existente en la cuenta.
- **RF-2.5** Si el destino está vacío (sin respaldo previo de v-note), entonces el sistema deberá informar que se iniciará el primer respaldo y subir el estado local actual.
- **RF-2.6** Si la persona cancela el diálogo de conexión inicial, entonces el sistema no deberá modificar ni los datos locales ni los remotos, y deberá dejar la sincronización pausada/desconectada.

### RF-3 Sincronización bidireccional continua y detección de cambios

- **RF-3.1** Mientras la sincronización continua esté activada y exista conexión, el sistema deberá ejecutar un ciclo de sincronización (comprobar cambios remotos → descargar y aplicar → resolver conflictos si los hay → subir cambios locales) en los siguientes eventos (D-4):
  - Al iniciar la aplicación.
  - Al recuperar el foco de la ventana principal (respetando un intervalo mínimo de enfriamiento para evitar consultas excesivas).
  - Tras cambios locales en documentos, estructura o preferencias portables, aplicando agrupamiento (*debounce*) y tiempo máximo de espera.
  - Mediante un **sondeo periódico ligero** (por defecto cada 2–3 minutos mientras la app esté activa y en primer plano) que consulte únicamente el manifiesto/revisión remota.
- **RF-3.2** El sistema deberá ofrecer una acción manual **«Sincronizar ahora»** accesible desde la interfaz (panel de sincronización/respaldo y paleta de comandos) que dispare un ciclo inmediato y muestre progreso y resultado.
- **RF-3.3** Cuando lleguen cambios remotos a espacios, páginas, bases de datos, etiquetas, tareas o preferencias portables, el sistema deberá aplicarlos en SQLite local de forma atómica y **reflejarlos en la interfaz abierta** sin requerir reiniciar la aplicación.
- **RF-3.4** Si llega un cambio remoto para la **página que la persona está editando activamente** en ese instante, entonces el sistema no deberá mover el cursor ni sobrescribir el texto en edición (D-4):
  - Si la página local no tiene cambios sin guardar, podrá refrescarse limpiamente al dejar de escribir o al cambiar de bloque.
  - Si la página local sí tiene cambios en curso, deberá completar la resolución conforme a RF-5 al guardar/cerrar la edición, preservando ambas versiones mediante copia de conflicto y mostrando un aviso no intrusivo.
- **RF-3.5** El sistema deberá garantizar que solo se ejecute **un ciclo de sincronización a la vez** por instalación; las solicitudes concurrentes (p. ej. sondeo + botón manual) se encolarán o compartirán el ciclo en curso sin corrupción.
- **RF-3.6** El sistema deberá mostrar un **indicador de estado de sincronización** siempre comprensible (con icono y texto, no solo color) con al menos los estados: *Desconectado*, *Al día (con hora de última sincronización)*, *Sincronizando*, *Sin conexión (cambios pendientes)*, *Conflicto pendiente de revisión* y *Error (con acción sugerida)*.

### RF-4 Alcance de datos y preferencias sincronizadas

- **RF-4.1** El sistema deberá sincronizar todo el contenido y metadatos de estudio del usuario (D-5):
  - Lista y metadatos de espacios de trabajo (nombre, color/acento, espacio predeterminado de captura).
  - Páginas (vivas y en papelera), bloques canónicos, menciones, diagramas, mapas mentales, organigramas, portadas, iconos, estilos por página, descripciones y estado de bloqueo.
  - Bases de datos (propiedades, vistas, filas, valores editables y relaciones), etiquetas y asignaciones, notas sobre PDF/imágenes, tareas/recordatorios y sus estados, estilos predeterminados de página y de diagramas.
  - Archivos adjuntos referenciados (`assets/<sha256>`).
- **RF-4.2** El sistema deberá sincronizar las **preferencias portables** de la persona usuaria (D-5):
  - Tema de color y color de acento global.
  - Idioma de la interfaz.
  - Tipografía, densidad y preferencias del editor.
  - Activación/desactivación de integraciones opcionales (p. ej. Unsplash).
- **RF-4.3** El sistema **nunca deberá sincronizar ni escribir en el destino remoto** (D-5):
  - Credenciales, tokens OAuth, claves API ni secretos del llavero del sistema.
  - Configuración local del destino de respaldo (rutas absolutas del disco, credenciales locales).
  - Estado efímero de sesión o ventana (tamaño/posición de ventana, página/pestaña abierta actual, historial de deshacer, cachés de búsqueda o texto extraído de PDF).
- **RF-4.4** Cuando cambie una preferencia portable por sincronización remota (p. ej. el tema o el idioma), el sistema deberá aplicarla en la interfaz (y en ventanas secundarias abiertas) de inmediato, respetando la validación de valores conocidos (un valor desconocido se ignora de forma segura sin fallar).

### RF-5 Resolución de conflictos sin pérdida de datos

- **RF-5.1** El sistema deberá detectar conflictos comparando la versión base de la última sincronización conocida (*ancestro común*) contra el estado local actual y el estado remoto actual (*fusión a tres vías* a nivel de entidad/archivo).
- **RF-5.2** _(Modificado por Spec 018 §8, RF-97 a RF-103):_ cuando una misma **página** haya sido modificada tanto localmente como en remoto desde el último ancestro común con contenido diferente, la respuesta normal deja de crear páginas duplicadas «(conflicto - …)»: se combina por `id` de bloque y por propiedad (ganando la edición sobre el borrado y lo más reciente en el mismo bloque) y la versión desplazada se guarda en «Versiones» de la página con equipo de origen y fecha. Solo se crea copia de conflicto cuando un archivo no puede combinarse con seguridad (p. ej. formato dañado o sin `blocks`), conservando nombre de dispositivo origen y fecha/hora para la pantalla de revisión lado a lado.
- **RF-5.3** Cuando una **base de datos** presente conflictos concurrentes en dos equipos:
  - Cambios en filas distintas o propiedades distintas deberán fusionarse sin conflicto cuando sea posible.
  - _(Modificado por Spec 018 §8, RF-100/RF-102):_ cambios concurrentes sobre la misma fila se resuelven por propiedad/reglas de fusión de página y versión en «Versiones», sin duplicar páginas como respuesta normal.
- **RF-5.4** Cuando una **preferencia portable** o un metadato escalar (p. ej. nombre de espacio o marca de favorito) cambie en dos equipos entre sincronizaciones, el sistema deberá aplicar **Last-Write-Wins (LWW)** por marca de tiempo de modificación (D-3).
- **RF-5.5** Si una página o entidad se modificó en ambos lados produciendo exactamente los mismos bytes/contenido canónico, el sistema no deberá generar copia de conflicto.

### RF-6 Propagación de papelera y borrados definitivos

- **RF-6.1** Cuando una página se envíe a la papelera o se restaure de ella en un equipo, el sistema deberá propagar ese estado a los demás equipos en la siguiente sincronización.
- **RF-6.2** Cuando una página o un espacio de trabajo completo se **elimine definitivamente** en un equipo, el sistema deberá registrar una **lápida (tombstone)** con identificador de la entidad, tipo (`page` o `workspace`), fecha de eliminación y dispositivo origen (D-6).
- **RF-6.3** Cuando un equipo desactualizado sincronice y encuentre una lápida más reciente que su última sincronización para una entidad que no fue modificada localmente, el sistema deberá eliminar esa entidad localmente sin volver a subirla (evitando la «resurrección» de datos borrados) (D-6).
- **RF-6.4** Si un equipo **editó offline** una página (o creó/editó contenido dentro de un espacio) que fue borrada definitivamente en otro equipo, entonces **ganará la conservación** (D-6): la edición local no se descartará, sino que se restaurará/conservará como copia de conflicto visible (o espacio recuperado con sufijo de conflicto) y se avisará a la persona usuaria.
- **RF-6.5** El sistema deberá conservar las lápidas durante un período suficiente (al menos 90 días o mientras queden referencias) y compactarlas solo bajo reglas deterministas que no provoquen resurrecciones en uso habitual.

### RF-7 Respaldos, historial de versiones y restauración segura

- **RF-7.1** El destino configurado para sincronización deberá seguir siendo un **respaldo completo, legible (Markdown) y restaurable sin pérdida (JSON + assets)** de toda la aplicación (D-7).
- **RF-7.2** Antes de ejecutar cualquier operación de **restauración destructiva** (reemplazar lo local con la nube en conexión inicial, restaurar un punto anterior en el tiempo o importar un paquete de respaldo reemplazando todo), el sistema deberá crear automáticamente un **punto de seguridad local (rollback)** y permitir revertir a él si algo sale mal o si la persona cambia de opinión (D-7).
- **RF-7.3** Donde el proveedor de destino soporte historial de versiones nativo (en particular **GitHub** mediante commits y **Google Drive** mediante revisiones, cuando estén disponibles), el sistema deberá permitir explorar puntos anteriores en el tiempo (fecha y resumen) y **restaurar a un punto específico** previa confirmación explícita (D-7).
- **RF-7.4** Cuando se restaure un punto anterior en el tiempo en un equipo sincronizado, el sistema deberá informar explícitamente si el estado restaurado se sincronizará hacia el destino (convirtiéndose en la nueva versión vigente para los demás equipos) o si la sincronización quedará pausada para inspección previa.
- **RF-7.5** El sistema deberá permitir **exportar un paquete de respaldo manual (snapshot)** a una ubicación local elegida por la persona y **restaurar/importar** desde dicho paquete en cualquier momento, **sin desconectar ni alterar** la configuración de la cuenta sincronizada (D-7).
- **RF-7.6** Toda restauración deberá validar integridad, versión de formato y referencias **antes** de modificar la base de datos SQLite local, aplicando los cambios dentro de una transacción atómica.

### RF-8 Manejo de errores, modo sin conexión y compatibilidad de versiones

- **RF-8.1** **Sin conexión / errores transitorios de red:** el sistema deberá permitir seguir trabajando localmente con normalidad, acumular los cambios pendientes en cola persistente y reintentar automáticamente con *backoff* exponencial (y al detectar recuperación de red), sin mostrar modales intrusivos repetitivos (D-8).
- **RF-8.2** **Token expirado, revocado o permisos insuficientes:** el sistema deberá pausar la sincronización, conservar todos los cambios locales pendientes y mostrar un aviso claro con la acción directa **«Reconectar cuenta»** (D-8).
- **RF-8.3** **Cuota de almacenamiento llena o límite de tasa (*rate limit*):** ante *rate limit* deberá respetar la espera sugerida por el proveedor (`Retry-After` o *backoff*); ante cuota llena deberá pausar las subidas y mostrar un aviso claro indicando liberar espacio en el destino (D-8).
- **RF-8.4** **Archivo individual remoto dañado o JSON inválido:** el sistema deberá omitir el archivo dañado, registrar el incidente, avisar a la persona usuaria qué elemento no pudo leerse y continuar sincronizando el resto sin abortar ni corromper SQLite local (D-8).
- **RF-8.5** **Versión de formato remota superior (`formatVersion` más nueva):** si el Equipo A se actualizó a una versión más nueva de v-note que elevó `formatVersion` y el Equipo B aún corre una versión anterior, el Equipo B deberá **pausar la sincronización automáticamente**, **no sobrescribir el destino remoto** y mostrar un aviso claro indicando actualizar v-note en este equipo (D-8).
- **RF-8.6** **Adjuntos que exceden el límite del proveedor** (p. ej. > 100 MB en GitHub): el sistema deberá omitir esos adjuntos concretos, informar claramente cuáles fueron omitidos y por qué, y sincronizar el resto de páginas y archivos sin bloquear el ciclo (D-8).
- **RF-8.7** **Escritura remota concurrente (*optimistic locking*):** si durante la subida el manifiesto remoto cambió porque otro equipo acaba de subir una actualización, el sistema deberá abortar la escritura ciega, re-descargar la novedad, fusionar y reintentar la subida sin pisar el cambio del otro equipo.

---

## 5. Requisitos no funcionales

| ID | Categoría | Criterio |
|---|---|---|
| **RNF-1** | **Offline-first** | El 100 % de las funciones de edición, consulta, búsqueda y organización funcionan sin internet; la sincronización es asíncrona y nunca bloquea la interfaz. |
| **RNF-2** | **Seguridad y privacidad** | Cero telemetría ni servidores propios. Tokens y credenciales viven exclusivamente en el llavero del sistema; nunca aparecen en archivos sincronizados, logs ni exportaciones. |
| **RNF-3** | **Atomicidad e integridad** | Toda aplicación de cambios remotos o restauración sobre SQLite es atómica; un cierre inesperado a mitad de ciclo no puede dejar la base local corrupta ni a medias. |
| **RNF-4** | **Eficiencia e incrementalidad** | El sondeo periódico descarga únicamente metadatos ligeros (manifiesto/revisión), no el respaldo completo. Una sincronización sin cambios transfiere el mínimo posible y no crea commits ni archivos basura. |
| **RNF-5** | **Determinismo** | El mismo estado lógico produce exactamente los mismos bytes en los archivos serializados, independientemente del sistema operativo (Linux, Windows, macOS) o del orden de inserción en SQLite. |
| **RNF-6** | **Accesibilidad** | Todos los diálogos (conexión inicial, conflictos, historial de restauración, errores) son operables con teclado y lector de pantalla, cumplen contrastes mínimos y nunca comunican el estado de sincronización solo mediante color. |
| **RNF-7** | **Idioma** | Todos los textos nuevos, mensajes de error, avisos de conflicto y etiquetas de estado existen en español de México (`es-MX`) e inglés (`en`). |
| **RNF-8** | **Arquitectura modular** | La lógica de sincronización, fusión, conflictos y lápidas vive en `domain/` y `application/` en TypeScript puro (sin React, DOM ni Tauri); las capacidades de plataforma (red, llavero, archivos, OAuth) se consumen exclusivamente vía puertos. |

---

## 6. Casos límite

| ID | Situación | Comportamiento esperado |
|---|---|---|
| CL-1 | Equipo B se instala limpio y conecta una cuenta de Drive/GitHub que ya tiene respaldo de Equipo A | Se muestra diálogo con resumen remoto y «Traer datos de mi cuenta» como acción principal; nunca se sube el estado vacío sobre la nube (RF-2.2, RF-2.3). |
| CL-2 | Equipo B ya tenía notas creadas localmente antes de conectar la cuenta donde también había notas de Equipo A | Se muestran las 3 opciones (Traer reemplazando con rollback previo, Fusionar ambos, o Subir sobrescribiendo con confirmación doble) (RF-2.4). |
| CL-3 | Equipo A y Equipo B editan la misma página estando offline y luego reconectan | _(Modificado por Spec 018 §8):_ los cambios en bloques o propiedades distintas se combinan sin conflicto ni duplicado; en el mismo bloque gana la versión más reciente y la otra se guarda en «Versiones» con equipo y fecha. Solo los casos no combinables con seguridad generan copia visible para la pantalla de revisión. |
| CL-4 | Equipo A y Equipo B tienen relojes desfasados entre sí (p. ej. 10 minutos de diferencia) | El manifiesto detecta cambios por hash/revisión (no solo por reloj). En conflictos de página nunca se pierde contenido (ambas versiones se conservan); en LWW de metadatos se usa la marca más reciente con desempate determinista por id de dispositivo. |
| CL-5 | Llega una actualización remota justo mientras la persona escribe en esa misma página | El editor no pierde foco ni cursor ni sobrescribe lo escrito; al terminar/guardar se resuelve (refresco limpio si no hubo edición local, o copia de conflicto si ambos cambiaron) (RF-3.4). |
| CL-6 | Equipo A borra definitivamente una página y Equipo B estuvo apagado 15 días sin editar esa página | Al encender Equipo B, la lápida indica que fue borrada y Equipo B la elimina localmente sin resucitarla en la nube (RF-6.3). |
| CL-7 | Equipo A borra definitivamente una página (o espacio), pero Equipo B la editó offline antes de enterarse | Gana la conservación: al sincronizar, la edición de Equipo B se preserva como copia/espacio de conflicto y se avisa a la persona (RF-6.4). |
| CL-8 | Equipo A elimina el espacio de trabajo que Equipo B tiene abierto en pantalla en ese momento | Al aplicarse la sincronización en Equipo B, si no hay ediciones locales pendientes, Equipo B cambia limpiamente a otro espacio disponible (o pantalla vacía) y muestra aviso informativo; si había ediciones offline, aplica CL-7. |
| CL-9 | Dos equipos suben cambios exactamente al mismo segundo | El segundo detecta cambio de revisión remota (*optimistic locking*), aborta su escritura ciega, descarga la novedad, fusiona y reintenta sin pisar al primero (RF-8.7). |
| CL-10 | Se corta internet o se cierra la app a mitad de una descarga o subida | Las escrituras locales en SQLite son atómicas (nada queda a medias); el manifiesto remoto solo se actualiza al final del lote; al reabrir con red, el ciclo se retoma limpiamente. |
| CL-11 | Equipo A actualiza a v-note con `formatVersion` superior y sube; Equipo B sigue en versión anterior | Equipo B detecta versión no soportada, pausa sync sin sobrescribir el remoto y muestra aviso para actualizar la app (RF-8.5). |
| CL-12 | Un archivo `data/<id>.json` remoto está corrupto o truncado | Se omite ese archivo con aviso claro a la persona, el resto del espacio se sincroniza normalmente y SQLite local no se daña (RF-8.4). |
| CL-13 | Se adjunta un archivo mayor al límite del proveedor (p. ej. > 100 MB en GitHub) | Ese adjunto se omite con aviso claro indicando archivo y motivo; las notas y demás adjuntos se sincronizan con normalidad (RF-8.6). |
| CL-14 | La persona restaura un punto anterior en el tiempo desde GitHub en el Equipo A | Se crea rollback local automático antes de restaurar, se valida el snapshot y se pregunta si propagar ese estado restaurado al remoto o pausar sync para revisarlo primero (RF-7.2, RF-7.4). |
| CL-15 | La persona exporta o importa un paquete de respaldo manual local mientras tiene Google Drive conectado | La exportación/importación funciona de forma independiente sin desconectar Google Drive; si importa reemplazando lo local, crea rollback previo y confirma si sincronizar el nuevo estado con la cuenta (RF-7.5). |
| CL-16 | La persona cambia de tema o idioma en Equipo A mientras Equipo B tiene abiertas la ventana principal y la de captura rápida | Al sincronizar Equipo B, el tema/idioma se aplica en caliente en todas las ventanas abiertas sin recargar ni perder lo que se escribe (RF-4.4). |

---

## 7. Fuera de alcance

Quedan explícitamente fuera de esta especificación (podrán abordarse en futuras specs):

- **Edición colaborativa simultánea en tiempo real** entre varias personas sobre el mismo documento (cursores compartidos, presencia, CRDT en vivo por WebSockets).
- **Cifrado de extremo a extremo (E2EE)** gestionado por la aplicación con contraseña maestra: en esta spec la privacidad descansa en la cuenta/repositorio privado del usuario.
- **Múltiples cuentas o múltiples destinos sincronizados simultáneamente** en una misma instalación (sigue existiendo un único destino activo por instalación).
- **Sincronización P2P por red local** sin intermediario de almacenamiento.
- **Sincronización selectiva por espacio de trabajo** (elegir qué espacios sincronizar y cuáles excluir): en esta spec se sincroniza toda la aplicación de forma unificada.

---

## 8. Criterios de finalización

1. **Protocolo multi-destino:** Google Drive, GitHub, Dropbox y carpeta local ejecutan sincronización bidireccional sobre el mismo protocolo de manifiesto y lápidas (RF-1).
2. **Conexión inicial segura:** conectar un equipo nuevo o con datos locales ante un destino con respaldo previo muestra el resumen y las opciones correspondientes sin sobrescribir jamás a ciegas (RF-2).
3. **Sincronización automática y en caliente:** cambios en documentos, bases de datos, etiquetas, tareas y preferencias portables hechos en Equipo A se reflejan automáticamente en Equipo B sin reiniciar ni interrumpir la edición activa (RF-3, RF-4).
4. **Conflictos y borrados sin pérdida:** ediciones concurrentes crean copia de conflicto visible; borrados se propagan mediante lápidas sin resurrecciones; edición offline vs. borrado conserva la edición (RF-5, RF-6).
5. **Respaldos y restauración segura:** existe rollback automático antes de restauraciones destructivas, restauración a puntos anteriores donde el proveedor tiene historial, y exportación/importación manual de snapshot sin desconectar la cuenta (RF-7).
6. **Resiliencia:** offline con reintentos, token expirado, cuota llena, archivo corrupto, `formatVersion` superior, adjunto excesivo y escritura concurrente tienen comportamiento verificado por pruebas (RF-8, CL-1 a CL-16).
7. **Calidad:** `bun run typecheck` y `bun run test` pasan en verde, con pruebas automatizadas para fusión a tres vías, conflictos, lápidas, conexión inicial, rollback y casos límite de error, además de cumplimiento de `tests/architecture.test.ts`.

---

## 9. Dudas abiertas

No quedan dudas abiertas. Todas las decisiones de alcance, conflictos, ajustes sincronizados, borrados, respaldos, errores y exclusiones quedaron resueltas con la persona responsable (D-1 a D-9).
