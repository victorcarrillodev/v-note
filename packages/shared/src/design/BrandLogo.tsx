import { brandColors } from "./tokens";

export type BrandName = "google-drive" | "dropbox" | "github";

const PATHS: Record<BrandName, { viewBox: string; paths: { d: string; fill: string }[] }> = {
  "google-drive": {
    viewBox: "0 0 87.3 78",
    paths: [
      { d: "m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z", fill: brandColors.googleDrive.blueDark },
      { d: "m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44a9.06 9.06 0 0 0-1.2 4.5h27.5z", fill: brandColors.googleDrive.green },
      { d: "m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.502l5.852 11.5z", fill: brandColors.googleDrive.red },
      { d: "m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z", fill: brandColors.googleDrive.greenDark },
      { d: "m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z", fill: brandColors.googleDrive.blue },
      { d: "m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z", fill: brandColors.googleDrive.yellow },
    ],
  },
  dropbox: {
    viewBox: "0 0 43 40",
    paths: [{ d: "m12.5 0-12.5 8.1 8.7 7 12.5-7.8zm-12.5 21.9 12.5 8.2 8.7-7.3-12.5-7.7zm21.2.9 8.8 7.3 12.5-8.1-8.6-7zm21.2-14.7-12.5-8.1-8.7 7.2 12.5 7.8zm-21.1 15.8-8.8 7.3-3.7-2.4v2.8l12.5 7.5 12.5-7.5v-2.8l-3.7 2.4z", fill: brandColors.dropbox }],
  },
  github: {
    viewBox: "0 0 16 16",
    paths: [{ d: "M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z", fill: "currentColor" }],
  },
};

/** Logo de marca en SVG en línea (a color; GitHub toma el color del texto). Decorativo salvo que se pase `title`. */
export function BrandLogo({ brand, size = 20, title }: { brand: BrandName; size?: number; title?: string }) {
  const { viewBox, paths } = PATHS[brand];
  return (
    <svg
      viewBox={viewBox}
      width={size}
      height={size}
      {...(title ? { role: "img", "aria-label": title } : { "aria-hidden": true })}
      focusable="false"
      data-brand={brand}
    >
      {paths.map((p, i) => <path key={i} d={p.d} fill={p.fill} />)}
    </svg>
  );
}
