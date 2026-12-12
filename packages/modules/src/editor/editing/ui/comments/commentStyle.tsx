import { createReactStyleSpec } from "@blocknote/react";
import { COMMENT_STYLE_KEY } from "@vnote/modules/content";

/** Texto con comentario: el valor es el id del hilo. Se resalta en `editor.css`; el panel de comentarios lo encuentra por `data-thread`. */
export const commentStyle = createReactStyleSpec(
  { type: COMMENT_STYLE_KEY, propSchema: "string" },
  { render: ({ value, contentRef }) => <span ref={contentRef} className="vn-comment" data-thread={value} /> },
);
