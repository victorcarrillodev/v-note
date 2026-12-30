// Paletas del resaltado de sintaxis para `[data-code-block]`. `build-css.ts` las emite en `tokens.css`.
// Sin dependencias de React ni del DOM.

export type CodeThemeVars = {
  bg: string;
  bar: string;
  fg: string;
  muted: string;
  keyword: string;
  string: string;
  number: string;
  fn: string;
  type: string;
  var: string;
  op: string;
  meta: string;
  prop: string;
  const: string;
  tag: string;
  attr: string;
};

/** Tema `auto` (sin atributo `data-code-theme`): toma superficies y texto de los tokens de la app. */
export const codeThemeAuto = {
  light: {
    bg: "var(--c-card)",
    bar: "var(--c-raised)",
    fg: "var(--c-text)",
    muted: "var(--c-text-muted)",
    keyword: "#7c3aed",
    string: "#15803d",
    number: "#b45309",
    fn: "#1d4ed8",
    type: "#0e7490",
    var: "var(--c-text)",
    op: "var(--c-text-muted)",
    meta: "#be185d",
    prop: "#0369a1",
    const: "#c2410c",
    tag: "#be123c",
    attr: "#a16207",
  } satisfies CodeThemeVars,
  dark: {
    keyword: "#c4a1ff",
    string: "#86d9a0",
    number: "#f0b36b",
    fn: "#8ab4ff",
    type: "#67d4e8",
    meta: "#f49ac1",
    prop: "#7dd3fc",
    const: "#fdba74",
    tag: "#fda4af",
    attr: "#fcd34d",
  } satisfies Partial<CodeThemeVars>,
} as const;

/** Paletas con nombre. Las que solo tienen `light` son oscuras por naturaleza y se ven igual en claro y oscuro. */
export const codeThemes: Record<string, { light: CodeThemeVars; dark?: CodeThemeVars }> = {
  github: {
    light: { bg: "#f6f8fa", bar: "#eaeef2", fg: "#1f2328", muted: "#59636e", keyword: "#cf222e", string: "#0a3069", number: "#0550ae", fn: "#8250df", type: "#953800", var: "#953800", op: "#cf222e", meta: "#116329", prop: "#0550ae", const: "#0550ae", tag: "#116329", attr: "#0550ae" },
    dark: { bg: "#0d1117", bar: "#161b22", fg: "#e6edf3", muted: "#8b949e", keyword: "#ff7b72", string: "#a5d6ff", number: "#79c0ff", fn: "#d2a8ff", type: "#ffa657", var: "#ffa657", op: "#ff7b72", meta: "#7ee787", prop: "#79c0ff", const: "#79c0ff", tag: "#7ee787", attr: "#79c0ff" },
  },
  one: {
    light: { bg: "#fafafa", bar: "#eeeeef", fg: "#383a42", muted: "#686c75", keyword: "#a626a4", string: "#3f7f3a", number: "#986801", fn: "#4078f2", type: "#c18401", var: "#e45649", op: "#0184bc", meta: "#0184bc", prop: "#e45649", const: "#986801", tag: "#e45649", attr: "#986801" },
    dark: { bg: "#282c34", bar: "#21252b", fg: "#abb2bf", muted: "#8b94a4", keyword: "#c678dd", string: "#98c379", number: "#d19a66", fn: "#61afef", type: "#e5c07b", var: "#e06c75", op: "#56b6c2", meta: "#56b6c2", prop: "#e06c75", const: "#d19a66", tag: "#e06c75", attr: "#d19a66" },
  },
  solarized: {
    light: { bg: "#fdf6e3", bar: "#eee8d5", fg: "#556a71", muted: "#596c6d", keyword: "#859900", string: "#2aa198", number: "#cb4b16", fn: "#268bd2", type: "#b58900", var: "#268bd2", op: "#657b83", meta: "#d33682", prop: "#268bd2", const: "#cb4b16", tag: "#268bd2", attr: "#93a1a1" },
    dark: { bg: "#002b36", bar: "#073642", fg: "#93a1a1", muted: "#879c9e", keyword: "#b5c42a", string: "#35b8ae", number: "#e0602a", fn: "#3a9be0", type: "#d0a000", var: "#3a9be0", op: "#93a1a1", meta: "#e0509a", prop: "#3a9be0", const: "#e0602a", tag: "#3a9be0", attr: "#93a1a1" },
  },
  dracula: {
    light: { bg: "#282a36", bar: "#21222c", fg: "#f8f8f2", muted: "#8f9bc7", keyword: "#ff79c6", string: "#f1fa8c", number: "#bd93f9", fn: "#50fa7b", type: "#8be9fd", var: "#ffb86c", op: "#ff79c6", meta: "#ffb86c", prop: "#66d9ef", const: "#bd93f9", tag: "#ff79c6", attr: "#50fa7b" },
  },
  monokai: {
    light: { bg: "#272822", bar: "#1e1f1c", fg: "#f8f8f2", muted: "#9a9684", keyword: "#f92672", string: "#e6db74", number: "#ae81ff", fn: "#a6e22e", type: "#66d9ef", var: "#fd971f", op: "#f92672", meta: "#fd971f", prop: "#f8f8f2", const: "#ae81ff", tag: "#f92672", attr: "#a6e22e" },
  },
  nord: {
    light: { bg: "#2e3440", bar: "#272c36", fg: "#d8dee9", muted: "#8f9db5", keyword: "#81a1c1", string: "#a3be8c", number: "#b48ead", fn: "#88c0d0", type: "#8fbcbb", var: "#d8dee9", op: "#81a1c1", meta: "#d08770", prop: "#88c0d0", const: "#81a1c1", tag: "#81a1c1", attr: "#8fbcbb" },
  },
  tokyo: {
    light: { bg: "#1a1b26", bar: "#16161e", fg: "#c0caf5", muted: "#7a85b6", keyword: "#bb9af7", string: "#9ece6a", number: "#ff9e64", fn: "#7aa2f7", type: "#2ac3de", var: "#c0caf5", op: "#89ddff", meta: "#e0af68", prop: "#73daca", const: "#ff9e64", tag: "#f7768e", attr: "#bb9af7" },
  },
  gruvbox: {
    light: { bg: "#fbf1c7", bar: "#ebdbb2", fg: "#3c3836", muted: "#695f50", keyword: "#9d0006", string: "#79740e", number: "#8f3f71", fn: "#427b58", type: "#b57614", var: "#076678", op: "#af3a03", meta: "#af3a03", prop: "#076678", const: "#8f3f71", tag: "#9d0006", attr: "#b57614" },
    dark: { bg: "#282828", bar: "#1d2021", fg: "#ebdbb2", muted: "#a89984", keyword: "#fb4934", string: "#b8bb26", number: "#d3869b", fn: "#8ec07c", type: "#fabd2f", var: "#83a598", op: "#fe8019", meta: "#fe8019", prop: "#83a598", const: "#d3869b", tag: "#fb4934", attr: "#fabd2f" },
  },
  catppuccin: {
    light: { bg: "#eff1f5", bar: "#e6e9ef", fg: "#4c4f69", muted: "#65687e", keyword: "#8839ef", string: "#40a02b", number: "#fe640b", fn: "#1e66f5", type: "#df8e1d", var: "#e64553", op: "#04a5e5", meta: "#ea76cb", prop: "#179299", const: "#fe640b", tag: "#d20f39", attr: "#df8e1d" },
    dark: { bg: "#1e1e2e", bar: "#181825", fg: "#cdd6f4", muted: "#9399b2", keyword: "#cba6f7", string: "#a6e3a1", number: "#fab387", fn: "#89b4fa", type: "#f9e2af", var: "#eba0ac", op: "#89dceb", meta: "#f5c2e7", prop: "#94e2d5", const: "#fab387", tag: "#f38ba8", attr: "#f9e2af" },
  },
};
