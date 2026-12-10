import { brand } from '@vnote/shared';
import { VNoteFileService, NoteData } from '../domain/services/vnote-file.service';

export interface GoogleDriveApiInterface {
  uploadFile(options: {
    name: string;
    mimeType: string;
    blob: Blob;
    folderId: string;
    token: string;
  }): Promise<{ id: string; name: string }>;

  downloadFile(fileId: string, token: string): Promise<Blob>;
}

export class GoogleDriveSyncService {
  private readonly fileService = new VNoteFileService();

  constructor(private readonly googleDriveApi: GoogleDriveApiInterface) {}

  /**
   * Hace backup completo a Google Drive como archivo de respaldo (un solo archivo)
   */
  async backupToDrive(
    notes: NoteData[],
    deviceId: string,
    userToken: string
  ): Promise<{
    success: boolean;
    fileName: string;
    fileId: string;
  }> {
    try {
      // 1. Generar archivo de respaldo en memoria (un solo archivo ZIP con extensión de la app)
      const blob = await this.fileService.exportNotes(notes, deviceId);

      // 2. Nombre del archivo con fecha actual
      const dateStr = new Date().toISOString().split('T')[0]; // YYYY-MM-DD
      const fileName = `${brand.name}-backup-${dateStr}${this.fileService.getExtension()}`;

      // 3. Subir a Google Drive usando tu implementación de la API
      const driveFile = await this.googleDriveApi.uploadFile({
        name: fileName,
        mimeType: 'application/zip',
        blob,
        folderId: `${brand.name}-backups`,
        token: userToken,
      });

      console.log('Backup subido a Google Drive:', driveFile.id);

      return {
        success: true,
        fileName,
        fileId: driveFile.id,
      };
    } catch (error) {
      console.error('Error al hacer backup a Drive:', error);
      return {
        success: false,
        fileName: '',
        fileId: '',
      };
    }
  }

  /**
   * Restaura notas desde un archivo de respaldo en Google Drive
   */
  async restoreFromDrive(
    fileId: string,
    userToken: string
  ): Promise<{
    success: boolean;
    notes: NoteData[];
    error?: string;
  }> {
    try {
      // 1. Descargar archivo de respaldo desde Drive
      const blob = await this.googleDriveApi.downloadFile(fileId, userToken);

      // 2. Convertir a File para JSZip
      const file = new File([blob], `backup${this.fileService.getExtension()}`, {
        type: 'application/zip',
      });

      // 3. Parsear contenido
      const data = await this.fileService.importNotes(file);

      return {
        success: true,
        notes: data.notes,
      };
    } catch (error) {
      console.error('Error al restaurar desde Drive:', error);
      return {
        success: false,
        notes: [],
        error: error instanceof Error ? error.message : 'Error desconocido',
      };
    }
  }
}