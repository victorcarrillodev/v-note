import { serveGraphLayout } from "@vnote/modules/content";

// El cálculo de fuerzas corre fuera del hilo de la interfaz (D-31).
serveGraphLayout(self as never);
