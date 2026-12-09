import { brand } from '@vnote/shared';
import { VNoteFileService, NoteData } from '../domain/services/vnote-file.service';

export class GitHubAutoBackup {
  private readonly fileService = new VNoteFileService();

  /**
   * Genera el archivo de respaldo y sube a GitHub Releases
   * Requiere que exista un release creado (ej. por el workflow de release.yml)
   */
  async createBackupAndUpload(
    notes: NoteData[],
    deviceId: string,
    githubToken: string,
    repoOwner: string,
    repoName: string,
    releaseTag: string
  ): Promise<{
    success: boolean;
    assetUrl?: string;
    error?: string;
  }> {
    try {
      // 1. Generar archivo empaquetado (un solo archivo)
      const blob = await this.fileService.exportNotes(notes, deviceId);
      const fileName = `${brand.name}-backup-${Date.now()}${this.fileService.getExtension()}`;

      // 2. Subir como asset al release existente usando GitHub API
      const uploadUrl = `https://uploads.github.com/repos/${repoOwner}/${repoName}/releases/tags/${releaseTag}/assets?name=${encodeURIComponent(fileName)}`;

      const response = await fetch(uploadUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${githubToken}`,
          Accept: 'application/vnd.github.manifold-preview',
          'Content-Type': 'application/zip',
        },
        body: blob,
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`GitHub API error: ${response.status} - ${errorText}`);
      }

      const result = await response.json();

      return {
        success: true,
        assetUrl: result.browser_download_url,
      };
    } catch (error) {
      console.error('Error en backup a GitHub:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Error desconocido',
      };
    }
  }
}