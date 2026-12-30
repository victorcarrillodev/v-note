import { BlockColorsItem, DragHandleMenu, RemoveBlockItem, SideMenu, SideMenuController, TableColumnHeaderItem, TableRowHeaderItem, useBlockNoteEditor, useComponentsContext, useExtensionState } from "@blocknote/react";
import type { BlockNoteEditor } from "@blocknote/core";
import { SideMenuExtension } from "@blocknote/core/extensions";
import { useEffect, useRef, type ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import { buildBlockTypeItems } from "./blockTypeItems";
import { blockNameKey } from "./blockLabel";
import { useBlockSpell } from "./BlockSpellContext";
import { selectBlock } from "./blockClipboard";
import { useBlockClipboard } from "./useBlockClipboard";
import { usePointerBlockDrag } from "./usePointerBlockDrag";

/** «Convertir en» del menú del asa: solo en bloques con texto, para no perder contenido. */
function TurnIntoItem() {
  const { t } = useTranslation();
  const Components = useComponentsContext()!;
  const editor = useBlockNoteEditor<any, any, any>();
  const block = useExtensionState(SideMenuExtension, { selector: (state) => state?.block });
  if (!block || editor.schema.blockSchema[block.type]?.content !== "inline") return null;
  return (
    <Components.Generic.Menu.Root position="right-start" sub portalElement={typeof document !== "undefined" ? document.body : null}>
      <Components.Generic.Menu.Trigger sub>
        <Components.Generic.Menu.Item className="bn-menu-item" subTrigger>{t("editor.turnInto")}</Components.Generic.Menu.Item>
      </Components.Generic.Menu.Trigger>
      <Components.Generic.Menu.Dropdown sub className="bn-menu-dropdown">
        {buildBlockTypeItems(editor, t).map((item) => {
          const ItemIcon = item.icon;
          const checked = block.type === item.type && Object.entries(item.props ?? {}).every(([k, v]) => (block.props as Record<string, unknown>)[k] === v);
          return (
            <Components.Generic.Menu.Item
              key={`${item.type}:${JSON.stringify(item.props ?? {})}`}
              className="bn-menu-item"
              icon={<ItemIcon size={16} />}
              checked={checked}
              onClick={() => editor.updateBlock(block, { type: item.type, props: item.props } as never)}
            >
              {item.name}
            </Components.Generic.Menu.Item>
          );
        })}
      </Components.Generic.Menu.Dropdown>
    </Components.Generic.Menu.Root>
  );
}

/** Rótulo con el tipo de bloque; resalta el bloque con color mientras el menú está abierto. */
function BlockHeader() {
  const { t, i18n } = useTranslation();
  const block = useExtensionState(SideMenuExtension, { selector: (state) => state?.block });
  if (!block) return null;
  const key = blockNameKey(block);
  return (
    <div className="px-3 pt-2 pb-1 text-[length:var(--text-note-size)] font-medium text-[var(--c-text-muted)]">
      {/* El resaltado va por hoja de estilo y no por atributo: ProseMirror repinta sus nodos y borraría el atributo. */}
      <style>{`.bn-block-outer[data-id="${CSS.escape(block.id)}"] > .bn-block { background: color-mix(in srgb, var(--c-accent) 16%, transparent); border-radius: var(--radius-md); }`}</style>
      {i18n.exists(key) ? t(key) : block.type}
    </div>
  );
}

/** Mueve el bloque una posición hacia arriba o hacia abajo (alternativa fiable al arrastre en Windows/WebView2). */
function moveBlock(editor: BlockNoteEditor<any, any, any>, id: string, dir: "up" | "down") {
  selectBlock(editor, id);
  editor.focus();
  if (dir === "up") editor.moveBlocksUp();
  else editor.moveBlocksDown();
}

/** Submenú «Corrector del bloque»: fuerza idioma o desactiva revisión en ese bloque. */
function BlockSpellItem() {
  const { t } = useTranslation();
  const spell = useBlockSpell();
  const Components = useComponentsContext()!;
  const block = useExtensionState(SideMenuExtension, { selector: (state) => state?.block });
  if (!spell || !block) return null;
  const current = spell.getMode(block.id);
  const options: Array<{ mode: "es" | "en" | "off" | undefined; label: string }> = [
    { mode: undefined, label: t("spell.block.inherit") },
    { mode: "es", label: t("spell.block.es") },
    { mode: "en", label: t("spell.block.en") },
    { mode: "off", label: t("spell.block.off") },
  ];
  return (
    <Components.Generic.Menu.Root position="right-start" sub portalElement={typeof document !== "undefined" ? document.body : null}>
      <Components.Generic.Menu.Trigger sub>
        <Components.Generic.Menu.Item className="bn-menu-item" subTrigger>{t("spell.block.menu")}</Components.Generic.Menu.Item>
      </Components.Generic.Menu.Trigger>
      <Components.Generic.Menu.Dropdown sub className="bn-menu-dropdown">
        {options.map((opt) => (
          <Components.Generic.Menu.Item
            key={opt.mode ?? "inherit"}
            className="bn-menu-item"
            checked={current === opt.mode}
            onClick={() => spell.setMode(block.id, opt.mode)}
          >
            {opt.label}
          </Components.Generic.Menu.Item>
        ))}
      </Components.Generic.Menu.Dropdown>
    </Components.Generic.Menu.Root>
  );
}

const HINT = "ml-auto text-[length:var(--text-note-size)] text-[var(--c-text-muted)]";

function BlockMenu() {
  const { t } = useTranslation();
  const editor = useBlockNoteEditor<any, any, any>();
  const { copyBlock, duplicateBlock } = useBlockClipboard(editor);
  const block = useExtensionState(SideMenuExtension, { selector: (state) => state?.block });
  const Components = useComponentsContext()!;
  const dict = editor.dictionary.drag_handle;
  const copyHint = useRef<HTMLSpanElement>(null), cutHint = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const hint = { c: copyHint, x: cutHint }[e.key.toLowerCase()];
      if (!hint || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.getModifierState?.("AltGraph")) return;
      e.preventDefault();
      hint.current?.click(); // la opción misma: copiar quita el foco del menú, y si quedara abierto Escape no lo cerraría ni volvería el asa
    };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); };
  }, []);
  return (
    <DragHandleMenu>
      <BlockHeader />
      <TurnIntoItem />
      <BlockSpellItem />
      <BlockColorsItem>{dict.colors_menuitem}</BlockColorsItem>
      <Components.Generic.Menu.Item className="bn-menu-item" onClick={() => block && moveBlock(editor, block.id, "up")}>{t("editor.moveUp")}</Components.Generic.Menu.Item>
      <Components.Generic.Menu.Item className="bn-menu-item" onClick={() => block && moveBlock(editor, block.id, "down")}>{t("editor.moveDown")}</Components.Generic.Menu.Item>
      <Components.Generic.Menu.Item className="bn-menu-item" onClick={() => block && copyBlock(block.id)}>{t("editor.copyBlock")} <span ref={copyHint} className={HINT}>Ctrl+C</span></Components.Generic.Menu.Item>
      <Components.Generic.Menu.Item className="bn-menu-item" onClick={() => block && copyBlock(block.id, true)}>{t("editor.cutBlock")} <span ref={cutHint} className={HINT}>Ctrl+X</span></Components.Generic.Menu.Item>
      <Components.Generic.Menu.Item className="bn-menu-item" onClick={() => block && duplicateBlock(block.id)}>{t("editor.duplicateBlock")}</Components.Generic.Menu.Item>
      <TableRowHeaderItem>{dict.header_row_menuitem}</TableRowHeaderItem>
      <TableColumnHeaderItem>{dict.header_column_menuitem}</TableColumnHeaderItem>
      <RemoveBlockItem><span className="text-[var(--c-danger)]">{dict.delete_menuitem}</span></RemoveBlockItem>
    </DragHandleMenu>
  );
}

// Componente estable (fuera del render): si se creara en cada redibujado, el menú abierto se remontaría y se cerraría solo.
const CustomSideMenu = (props: ComponentProps<typeof SideMenu>) => <SideMenu {...props} dragHandleMenu={BlockMenu} />;

/** Arrastre del asa por punteros (RF-7): sustituye al HTML5 de BlockNote, que falla en WebKitGTK y WebView2. */
function PointerBlockDrag() {
  const editor = useBlockNoteEditor<any, any, any>();
  const blockId = useExtensionState(SideMenuExtension, { selector: (state) => state?.block?.id });
  usePointerBlockDrag(editor, blockId);
  return null;
}

/** Centra el asa y el «+» con la primera línea del texto. Mide el interlineado real: vale para cualquier nivel, fuente, zoom y para los desplegables (BlockNote usa un valor fijo de H1 a H3 y ninguno de H4 a H6). */
const FIRST_LINE_POSITION: ComponentProps<typeof SideMenuController>["floatingUIOptions"] = {
  useFloatingOptions: {
    middleware: [{
      name: "firstLine",
      fn: ({ y, rects, elements: { reference } }) => {
        const text = (reference as { contextElement?: Element }).contextElement?.querySelector(".bn-inline-content");
        if (!text) return {};
        const top = text.getBoundingClientRect().top - reference.getBoundingClientRect().top;
        const cs = getComputedStyle(text);
        const lh = parseFloat(cs.lineHeight) || (parseFloat(cs.fontSize) || 16) * 1.2;
        return { y: y + top + (lh - rects.floating.height) / 2 };
      },
    }],
  },
};

export function BlockSideMenu() {
  // También los párrafos: al convertir uno en encabezado, el tipo que guarda BlockNote tarda en cambiar y el asa se quedaría en la posición vieja.
  const text = useExtensionState(SideMenuExtension, { selector: (state) => ["paragraph", "heading"].includes(state?.block?.type ?? "") });
  return (
    <>
      <SideMenuController sideMenu={CustomSideMenu} floatingUIOptions={text ? FIRST_LINE_POSITION : undefined} />
      <PointerBlockDrag />
    </>
  );
}
