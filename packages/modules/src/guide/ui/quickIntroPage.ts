import { brand, newId } from "@vnote/shared";
import type { Block, Inline } from "@vnote/modules/content";
import type { PlanPage } from "@vnote/modules/import";
import type { GuideLang } from "./guidePlan";

type L = { es: string; en: string };
const text = (t: string, styles: Record<string, true | string> = {}): Inline => ({ type: "text", text: t, styles });
const kbd = (keys: string): Inline => ({ type: "shortcut", keys });
const mk = (type: string, props: Record<string, unknown>, content?: Block["content"]): Block => ({ id: newId(), type, props, content, children: [] });
const base = { textColor: "default", textAlignment: "left", backgroundColor: "default" };

/**
 * Construye la página raíz «Introducción rápida» del Espacio de Bienvenida.
 * Muestra en ~2 minutos la estructura básica, atajos en texto y enlace a la guía detallada.
 */
export function buildQuickIntroPage(lang: GuideLang, detailedGuide: { id: string; title: string }): PlanPage {
  const l = (x: L) => x[lang];
  const h = (level: number, s: L) => mk("heading", { level, isToggleable: false, ...base }, [text(l(s))]);
  const p = (content: Inline[]) => mk("paragraph", { ...base }, content);
  const todo = (s: L) => mk("checkListItem", { checked: false, ...base }, [text(l(s))]);
  const callout = (variant: string, s: L) => mk("callout", { variant }, [text(l(s))]);

  return {
    id: newId(),
    title: l({ es: "Introducción rápida", en: "Quick introduction" }),
    blocks: [
      h(1, { es: `Bienvenido a ${brand.name}`, en: `Welcome to ${brand.name}` }),
      p([
        text(
          l({
            es: "Ya tienes listo tu espacio personal «Mis apuntes» en el selector superior izquierdo. Este Espacio de Bienvenida es tu zona segura para probar todo sin miedo.",
            en: "Your personal workspace “My notes” is already ready in the top-left switcher. This Welcome Workspace is your safe sandbox to try anything.",
          }),
        ),
      ]),
      callout("info", {
        es: "En 3 ideas: 1) Un Espacio es una libreta independiente; 2) Dentro organizas Páginas en árbol; 3) Cada página se construye con Bloques.",
        en: "In 3 ideas: 1) A Workspace is an independent notebook; 2) Inside you organize Pages as a tree; 3) Every page is built from Blocks.",
      }),
      h(2, { es: "Atajos clave para empezar", en: "Key shortcuts to start" }),
      p([
        text(l({ es: "• Escribe ", en: "• Type " })),
        kbd("/"),
        text(l({ es: " en una línea vacía para insertar bloques, listas, código o diagramas.", en: " on an empty line to insert blocks, lists, code, or diagrams." })),
      ]),
      p([
        text(l({ es: "• Pulsa ", en: "• Press " })),
        kbd("Mod+K"),
        text(l({ es: " para buscar páginas o ejecutar cualquier comando.", en: " to search pages or run any command." })),
      ]),
      p([
        text(l({ es: "• Documenta tus propios atajos de teclado escribiendo ", en: "• Document your own keyboard shortcuts by typing " })),
        kbd("[[kbd:Ctrl+Shift+P]]"),
        text(l({ es: " o usando ", en: " or using " })),
        kbd("/atajo"),
        text("."),
      ]),
      h(2, { es: "Tus primeros pasos", en: "Your first steps" }),
      todo({ es: "Marca esta casilla de verificación", en: "Tick this checklist item" }),
      todo({ es: "Prueba escribir /atajo o [[kbd:Ctrl+S]] debajo", en: "Try typing /atajo or [[kbd:Ctrl+S]] below" }),
      todo({ es: "Abre tu espacio «Mis apuntes» cuando quieras comenzar a escribir", en: "Open your “My notes” workspace whenever you are ready to write" }),
      h(2, { es: "¿Quieres ver cada función a profundidad?", en: "Want to explore every feature in depth?" }),
      p([
        text(l({ es: "Consulta la guía completa con capturas, bases de datos, diagramas y respaldo en: ", en: "Check the full guide with screenshots, databases, diagrams, and backup in: " })),
        { type: "mention", pageId: detailedGuide.id, title: detailedGuide.title },
      ]),
    ],
    children: [],
  };
}
