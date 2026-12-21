import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Segmented, TextField } from "@vnote/shared/design";

/** Plantilla de la galería; la miniatura (`svg`) la calcula quien aloja la galería, para no depender de `content`. */
export type GalleryEntry = { id: string; title: string; category: string; keywords?: string[]; svg: string };

const norm = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const thumb = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
const ALL = "all";

/** Galería de plantillas (spec 017, RF-19): miniaturas, buscador, categorías y «Lienzo en blanco». */
export function DiagramGallery({ entries, categories, onPick, onBlank }: { entries: GalleryEntry[]; categories: { id: string; label: string }[]; onPick: (id: string) => void; onBlank: () => void }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState(ALL);
  const shown = useMemo(() => {
    const q = norm(query.trim());
    return entries.filter((e) => (cat === ALL || e.category === cat) && (q === "" || norm([e.title, ...(e.keywords ?? [])].join(" ")).includes(q)));
  }, [entries, query, cat]);

  return (
    <div data-testid="diagram-gallery" role="group" aria-label={t("diagrams.gallery.title")} className="flex flex-col gap-2 rounded-[var(--radius-lg)] border border-[var(--c-border)] bg-[var(--c-card)] p-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-48 flex-1"><TextField label={t("diagrams.gallery.search")} value={query} onChange={setQuery} /></div>
        <Segmented compact label={t("diagrams.gallery.title")} value={cat} onChange={setCat} options={[{ value: ALL, label: t("diagrams.gallery.categories.all") }, ...categories.map((c) => ({ value: c.id, label: c.label }))]} />
      </div>
      <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-2 p-0">
        <li><Button variant="secondary" className="h-full w-full" onClick={onBlank}>{t("diagrams.gallery.blank")}</Button></li>
        {shown.map((e) => (
          <li key={e.id}>
            <Button variant="ghost" className="!h-auto min-h-full w-full !py-2 [&>span]:w-full [&>span]:min-w-0 [&>span]:flex-col" aria-label={e.title} onClick={() => onPick(e.id)}>
              <img src={thumb(e.svg)} alt="" className="h-24 w-full object-contain" />
              <span className="line-clamp-2 w-full whitespace-normal text-center leading-tight">{e.title}</span>
            </Button>
          </li>
        ))}
      </ul>
      {shown.length === 0 && <p role="status" className="m-0 text-[var(--c-text-muted)]">{t("diagrams.gallery.empty")}</p>}
    </div>
  );
}
