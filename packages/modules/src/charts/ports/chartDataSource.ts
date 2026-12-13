import type { Property, QueryRow } from "@vnote/modules/content";

export type ChartDatabase = { id: string; name: string };
export type ChartDatabaseData = { properties: Property[]; rows: QueryRow[] };

/** Bases de datos del espacio que una gráfica puede leer (D-9). El adaptador vive en el ensamblado de la app. */
export type ChartDataSource = {
  list(): Promise<ChartDatabase[]>;
  /** `null` si la base ya no existe. */
  load(databaseId: string): Promise<ChartDatabaseData | null>;
  /** Avisa cuando cambian los datos de alguna base (RF-4.5). Devuelve la función para dejar de escuchar. */
  subscribe?(listener: () => void): () => void;
};

/** Guarda un archivo generado (PNG, SVG, CSV) donde la plataforma lo permita. */
export type FileSaver = { save(name: string, data: Blob): Promise<void> };
