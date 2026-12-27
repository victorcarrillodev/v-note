import { createBlockSpec, defaultBlockSpecs, type BlockConfig, imageParse, imageRender, imageToExternalHTML } from "@blocknote/core";
import { createReactBlockSpec } from "@blocknote/react";
import { ColumnRow } from "./ColumnRow";

/** Una columna: contiene bloques normales (no otras columnas). Solo existe dentro de `columnList`. `width`: porcentaje; sin él, partes iguales. */
export const columnBlock = createReactBlockSpec(
  { type: "column", propSchema: { width: { default: undefined, type: "number" } }, content: "none", layoutOnly: true, placeable: "namedOnly", children: { exclude: ["columnList"] } },
  { renderFrame: ({ slotRef }) => <div className="vn-column" ref={slotRef} /> },
);

/** Fila de 2 o 3 columnas. Si queda con una sola, se deshace sola. */
export const columnListBlock = createReactBlockSpec(
  { type: "columnList", propSchema: {}, content: "none", layoutOnly: true, children: { allow: ["column"], min: 2 } },
  { renderFrame: ({ block, editor, slotRef }) => <ColumnRow block={block as never} editor={editor} slotRef={slotRef} /> },
);

export const IMAGE_WRAPS = ["none", "left", "right"] as const;
export type ImageWrap = (typeof IMAGE_WRAPS)[number];

const base = defaultBlockSpecs.image;
/** La imagen de BlockNote con un atributo más: `wrap`, el lado en que flota para que el texto la rodee. */
const config: BlockConfig<"image", typeof base.config.propSchema & { wrap: { default: ImageWrap; values: typeof IMAGE_WRAPS } }, "none"> = {
  ...base.config, propSchema: { ...base.config.propSchema, wrap: { default: "none", values: IMAGE_WRAPS } },
};
export const imageBlock = createBlockSpec(
  config,
  { meta: base.implementation.meta!, render: imageRender({}) as never, parse: imageParse({}) as never, toExternalHTML: imageToExternalHTML({}) as never, runsBefore: ["file"] },
  base.extensions as never,
);
