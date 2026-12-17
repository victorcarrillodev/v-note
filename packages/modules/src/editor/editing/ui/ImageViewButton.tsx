import { useTranslation } from "react-i18next";
import { useBlockNoteEditor, useComponentsContext, useEditorState } from "@blocknote/react";

type ImageLike = { id: string; type: string; props: { url?: string; name?: string; caption?: string } };

/** En la barra de formato de una imagen: la abre a pantalla completa. */
export function ImageViewButton({ onView }: { onView: (url: string, alt: string, caption: string) => void }) {
  const { t } = useTranslation();
  const editor = useBlockNoteEditor<any, any, any>();
  const Components = useComponentsContext()!;
  const image = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const blocks = (e.getSelection()?.blocks ?? [e.getTextCursorPosition().block]) as unknown as ImageLike[];
      const b = blocks.length === 1 ? blocks[0]! : null;
      return b && b.type === "image" && b.props.url ? b : null;
    },
  });
  if (!image) return null;
  const open = async () => {
    const url = image.props.url!;
    const src = editor.resolveFileUrl ? await editor.resolveFileUrl(url) : url;
    onView(src, image.props.caption || image.props.name || t("gallery.image"), image.props.caption ?? "");
  };
  return (
    <Components.FormattingToolbar.Button className="bn-button" label={t("imageView.open")} mainTooltip={t("imageView.open")} onClick={() => void open()}>
      {t("imageView.short")}
    </Components.FormattingToolbar.Button>
  );
}
