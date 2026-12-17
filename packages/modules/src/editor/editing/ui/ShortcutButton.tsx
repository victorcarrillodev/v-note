import { useBlockNoteEditor, useComponentsContext } from "@blocknote/react";
import { useTranslation } from "react-i18next";
import { Icon } from "@vnote/shared/design";

/** Botón de la barra de formato: convierte el texto seleccionado en atajo o inserta uno editable. */
export function ShortcutButton() {
  const { t } = useTranslation();
  const Components = useComponentsContext()!;
  const editor = useBlockNoteEditor<any, any, any>();

  const onClick = () => {
    const selected = editor.getSelectedText().trim();
    editor.insertInlineContent([{ type: "shortcut", props: { keys: selected } }, " "] as never);
  };

  return (
    <Components.FormattingToolbar.Button className="bn-button vn-tool-shortcut"
      mainTooltip={t("editor.shortcut.toolbar")}
      label={t("editor.shortcut.toolbar")}
      icon={<Icon name="keyboard" size={16} />}
      onClick={onClick}
    />
  );
}
