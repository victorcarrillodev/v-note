import { useTranslation } from "react-i18next";
import { useBlockNoteEditor, useComponentsContext, useEditorState } from "@blocknote/react";
import type { ImageWrap } from "./layoutBlocks";

type ImageLike = { id: string; type: string; props: { url?: string; wrap?: ImageWrap; previewWidth?: number } };

/** Ancho inicial al ajustar una imagen sin tamaño propio: a todo lo ancho no dejaría sitio al texto. */
const WRAP_WIDTH = 300;

/** En la barra de formato de una imagen: de qué lado se coloca para que el texto la rodee. Volver a pulsar lo quita. */
export function ImageWrapButtons() {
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
  const toggle = (side: "left" | "right") => {
    const wrap: ImageWrap = image.props.wrap === side ? "none" : side;
    editor.updateBlock(image.id, { props: { wrap, ...(wrap !== "none" && !image.props.previewWidth ? { previewWidth: WRAP_WIDTH } : {}) } } as never);
  };
  return (
    <>
      {(["left", "right"] as const).map((side) => (
        <Components.FormattingToolbar.Button key={side} className="bn-button" label={t(`imageWrap.${side}`)} mainTooltip={t(`imageWrap.${side}`)} isSelected={image.props.wrap === side} onClick={() => toggle(side)}>
          {t(`imageWrap.${side}Short`)}
        </Components.FormattingToolbar.Button>
      ))}
    </>
  );
}
