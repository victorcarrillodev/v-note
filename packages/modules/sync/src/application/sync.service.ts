import { VNoteFileService, NoteData } from '../domain/services/vnote-file.service';
import { GoogleDriveSyncService } from './use-cases/sync-with-google-drive';
import { GitHubAutoBackup } from './use-cases/github-auto-backup';
import { GoogleDriveApiInterface } from './use-cases/sync-with-google-drive';

export class SyncService {
  private readonly driveSync: GoogleDriveSyncService;
  private readonly githubBackup: GitHubAutoBackup;

  constructor() {
    // Configurar Google Drive API (implementación real con @googleapis/drive o fetch)
    const driveApi: GoogleDriveApiInterface = {
      uploadFile: async ({ name, mimeType, blob, folderId, token }) => {
        // Implementación real usando Google Drive API v3
        // Puedes usar @googleapis/drive o fetch directo
        const metadata = {
          name,
          parents: [folderId],
        };

        const formData = new FormData();
        formData.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
        formData.append('file', blob);

        const response = await fetch(
          'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart',
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
            },
            body: formData,
          }
        );

        if (!response.ok) {
          throw new Error(`Drive upload failed: ${response.statusText}`);
        }

        return response.json();
      },

      downloadFile: async (fileId, token) => {
        const response = await fetch(
          `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`,
          {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        if (!response.ok) {
          throw new Error(`Drive download failed: ${response.statusText}`);
        }

        return response.blob();
      },
    };

    this.driveSync = new GoogleDriveSyncService(driveApi);
    this.githubBackup = new GitHubAutoBackup();
  }

  /**
   * Sincroniza notas: exporta al paquete de respaldo, sube a Google Drive y opcionalmente a GitHub
   */
  async syncNotes(
    notes: NoteData[],
    deviceId: string,
    options: {
      googleToken?: string;
      githubToken?: string;
      githubRepo?: { owner: string; name: string };
      releaseTag?: string;
    } = {}
  ): Promise<{
    drive?: { success: boolean; fileName?: string; fileId?: string };
    github?: { success: boolean; assetUrl?: string; error?: string };
  }> {
    const results: any = {};

    // 1. Backup a Google Drive (un solo archivo de respaldo)
    if (options.googleToken) {
      results.drive = await this.driveSync.backupToDrive(
        notes,
        deviceId,
        options.googleToken
      );
      if (results.drive.success) {
        console.log('✅ Backup en Google Drive completado:', results.drive.fileName);
      }
    }

    // 2. Backup a GitHub Releases (un solo archivo de respaldo)
    if (
      options.githubToken &&
      options.githubRepo &&
      options.releaseTag
    ) {
      results.github = await this.githubBackup.createBackupAndUpload(
        notes,
        deviceId,
        options.githubToken,
        options.githubRepo.owner,
        options.githubRepo.name,
        options.releaseTag
      );
      if (results.github.success) {
        console.log('✅ Backup en GitHub completado:', results.github.assetUrl);
      }
    }

    return results;
  }

  /**
   * Descarga archivo de respaldo para que el usuario lo guarde manualmente
   */
  async exportForManualBackup(
    notes: NoteData[],
    deviceId: string,
    fileName?: string
  ): Promise<Blob> {
    const fileService = new VNoteFileService();
    const blob = await fileService.exportNotes(notes, deviceId);
    return blob;
  }

  /**
   * Importa notas desde un archivo de respaldo seleccionado por el usuario
   */
  async importFromFile(file: File): Promise<NoteData[]> {
    const fileService = new VNoteFileService();
    const data = await fileService.importNotes(file);
    return data.notes;
  }
}