import { TEMPLATE_IDS, templatePage, type Block } from "@vnote/modules/content";
import type { PaletteAction } from "./CommandPalette";

/** «Nueva página desde plantilla: …», una acción por plantilla (RF-19); `create` recibe el título y los bloques. */
export const templateActions = (t: (key: string) => string, create: (title: string, blocks: Block[]) => void): PaletteAction[] =>
  TEMPLATE_IDS.map((id) => {
    const title = t(`study.templates.${id}.title`);
    return { id: `page.template.${id}`, label: `${t("palette.fromTemplate")}: ${title}`, run: () => create(title, templatePage(id, t)) };
  });
