import { useTranslation } from "react-i18next";
import { useBlockNoteEditor, useComponentsContext, useEditorState } from "@blocknote/react";

export type PdfViewerTarget = { url: string; name: string; caption?: string };

type FileLike = { id: string; type: string; props: { url?: string; name?: string; caption?: string } };

/** Verdadero si el archivo tiene extensión .pdf por nombre o por URL. */
export function isPdfFile(name?: string, url?: string): boolean {
  return /\.pdf$/i.test(name ?? "") || /\.pdf($|\?)/i.test(url ?? "");
}

/** En la barra de formato de un bloque de archivo PDF: lo abre a pantalla completa. */
export function PdfViewButton({ onView }: { onView: (target: PdfViewerTarget) => void }) {
  const { t } = useTranslation();
  const editor = useBlockNoteEditor<any, any, any>();
  const Components = useComponentsContext()!;
  const pdf = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const blocks = (e.getSelection()?.blocks ?? [e.getTextCursorPosition().block]) as unknown as FileLike[];
      const b = blocks.length === 1 ? blocks[0]! : null;
      return b && b.type === "file" && b.props.url && isPdfFile(b.props.name, b.props.url) ? b : null;
    },
  });
  if (!pdf) return null;
  const open = () => {
    const caption = pdf.props.caption ?? "";
    onView({
      url: pdf.props.url!,
      name: pdf.props.name || t("pdfView.untitled"),
      ...(caption ? { caption } : {}),
    });
  };
  return (
    <Components.FormattingToolbar.Button className="bn-button" label={t("pdfView.open")} mainTooltip={t("pdfView.open")} onClick={open}>
      {t("pdfView.short")}
    </Components.FormattingToolbar.Button>
  );
}
