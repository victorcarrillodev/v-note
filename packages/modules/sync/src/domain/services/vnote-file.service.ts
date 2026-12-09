import JSZip from 'jszip';
import { brand } from '@vnote/shared';

export interface NoteData {
  id: string;
  title: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  tags: string[];
  folderId?: string;
}

export interface VNoteMetadata {
  app: string;
  version: string;
  exportedAt: string;
  deviceId: string;
  totalNotes: number;
}

export interface VNoteExport {
  version: string;
  exportedAt: string;
  deviceId: string;
  notes: NoteData[];
  metadata?: VNoteMetadata;
}

export class VNoteFileService {
  private readonly EXTENSION = `.${brand.name}`;
  private readonly VERSION = '1.0.0';

  /**
   * Exporta todas las notas a un solo archivo empaquetado (ZIP con extensión de la aplicación)
   */
  async exportNotes(notes: NoteData[], deviceId: string): Promise<Blob> {
    const zip = new JSZip();

    // 1. Preparar datos exportados
    const data: VNoteExport = {
      version: this.VERSION,
      exportedAt: new Date().toISOString(),
      deviceId,
      notes,
    };

    // 2. Agregar data.json dentro del ZIP
    zip.file('data.json', JSON.stringify(data, null, 2));

    // 3. Agregar metadatos.json
    const metadata: VNoteMetadata = {
      app: brand.name,
      version: this.VERSION,
      exportedAt: data.exportedAt,
      deviceId,
      totalNotes: notes.length,
    };
    zip.file('metadata.json', JSON.stringify(metadata, null, 2));

    // 4. Agregar notas individuales (opcional, para facilitar lectura manual)
    const notesFolder = zip.folder('notes');
    if (notesFolder) {
      for (const note of notes) {
        notesFolder.file(`${note.id}.md`, note.content);
      }
    }

    // 5. Generar blob con el archivo completo
    const blob = await zip.generateAsync({
      type: 'blob',
      mimeType: 'application/zip',
    });

    return blob;
  }

  /**
   * Importa notas desde un archivo de respaldo empaquetado
   */
  async importNotes(file: File): Promise<VNoteExport> {
    const zip = await JSZip.loadAsync(file);

    // 1. Leer data.json (obligatorio)
    const dataContent = await zip.file('data.json')?.async('text');
    if (!dataContent) {
      throw new Error(`Archivo ${this.EXTENSION} inválido: no contiene data.json`);
    }

    const data: VNoteExport = JSON.parse(dataContent);

    // 2. Validar metadatos (opcional, pero recomendado)
    const metadataContent = await zip.file('metadata.json')?.async('text');
    if (metadataContent) {
      const metadata: VNoteMetadata = JSON.parse(metadataContent);
      if (metadata.app !== brand.name) {
        throw new Error(`Archivo no es un backup válido de ${brand.name}`);
      }
    }

    return data;
  }

  /**
   * Descarga el archivo de respaldo al navegador (Chrome, Edge, Firefox modernos)
   */
  downloadBlob(blob: Blob, fileName: string) {
    // Chrome y Edge usan msSaveOrOpenBlob (compatibilidad con móviles)
    if ((navigator as any).msSaveOrOpenBlob) {
      (navigator as any).msSaveOrOpenBlob(
        blob,
        `${fileName}${this.EXTENSION}`
      );
    } else {
      // Firefox y Chrome estándar
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${fileName}${this.EXTENSION}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }
  }

  getExtension(): string {
    return this.EXTENSION;
  }

  getVersion(): string {
    return this.VERSION;
  }
}