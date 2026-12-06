---
feature: menu-contextual-arbol
status: done
created: 2026-12-06
updated: 2026-12-06
authorized-by: usuario / 2026-12-06 / eliminar páginas y subpáginas desde la barra lateral con clic derecho
delivery: ask-on-risk
test-runner: bun run typecheck && bun run test
---
## Specs
- S1: "quiero que se puedan eliminar paginas, subpaginas y demas de la barra lateral izquierda haciendo click derecho, quiero que salga un menu en donde de las opciones de eliminar entre otras de tu recomendacion".

## Tareas
- [x] T-1 `ContextMenu` genérico en `shared/design` (Radix `react-context-menu`, mismo aspecto que `Menu`; soporta separadores y ítem peligroso).
- [x] T-2 `PageTree` acepta `contextItems(node)`; cada fila se envuelve con el menú.
- [x] T-3 `Sidebar` arma las opciones: Abrir, Nueva subpágina, Marcar/Quitar favorita, Duplicar, Duplicar con subpáginas (solo con hijos) y **Mover a la papelera** (con aviso «Deshacer»). Textos es/en.

## Decisiones
- «Eliminar» mueve a la papelera (reversible, con deshacer); el borrado definitivo sigue en la vista Papelera.
- Fuera de alcance: renombrar en línea, mover a otro padre desde el menú, menú en la lista de favoritos.

## Evidencia
| Tarea | Comprobación | Resultado | Fecha |
|---|---|---|---|
| T-1..T-3 | pruebas unitarias (`ContextMenu`, `Sidebar`) y e2e `treeContextMenu` en Chrome | typecheck limpio; 3963 tests; e2e verde | 2026-12-06 |
