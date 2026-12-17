import { useTranslation } from "react-i18next";
import { useBlockNoteEditor, useComponentsContext } from "@blocknote/react";
import { Icon } from "@vnote/shared/design";
import { useCommentsUi } from "./commentsUi";

/** Botón «Comentar» de la barra de formato: guarda el rango elegido y abre el panel con el cuadro para escribir. */
export function CommentButton() {
  const { t } = useTranslation();
  const editor = useBlockNoteEditor<any, any, any>();
  const Components = useComponentsContext();
  const startDraft = useCommentsUi((s) => s.startDraft);
  if (!Components || !editor.isEditable) return null;
  const comment = () => {
    const { from, to } = editor.prosemirrorState.selection;
    if (from === to) return;
    startDraft({ from, to, quote: editor.getSelectedText() });
  };
  return <Components.FormattingToolbar.Button className="bn-button vn-tool-comment" label={t("comments.add")} mainTooltip={t("comments.add")} icon={<Icon name="comment" size={16} />} onClick={comment} />;
}
